// Writes the source models from the numbers below. Geometry is authored in glTF terms (metres, Y-up)
// and converted to each format's own unit and up axis. The expected answers live in check.ts, not here.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync, crc32 } from "node:zlib";

type V3 = [number, number, number];
interface Box { name: string; at: V3; size: V3; material: "Tex" | "Orange"; mirror?: boolean }

const out = process.argv[2]!;
mkdirSync(join(out, "textures"), { recursive: true });
const write = (name: string, data: string | Buffer): void => writeFileSync(join(out, name), data);

const base: Box = { name: "Base", at: [0.5, 0, 0.25], size: [0.2, 0.3, 0.1], material: "Tex" };
const lid: Box = { name: "Lid", at: [0, 0.3, 0], size: [0.2, 0.04, 0.1], material: "Orange" };
const wing: Box = { name: "Wing", at: [0.4, 0.1, 0.25], size: [0.1, 0.1, 0.15], material: "Orange", mirror: true };
const RGB: V3 = [0.8, 0.4, 0.2];
const KEYS = [0, 0.5, 2];
const ANGLES = [0, 60, 90];

// Six quads, counter-clockwise from outside; UVs run left to right and bottom to top on each face.
const FACES: Array<{ n: V3; corners: V3[] }> = [
  { n: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
  { n: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { n: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 1, 0], corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
];
const UV: Array<[number, number]> = [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]];

interface Mesh { p: V3[]; n: V3[]; uv: Array<[number, number]>; quads: number[][] }
function mesh(box: Box): Mesh {
  const m: Mesh = { p: [], n: [], uv: [], quads: [] };
  for (const face of FACES) {
    m.quads.push([0, 1, 2, 3].map((i) => m.p.length + i));
    face.corners.forEach((c, i) => {
      m.p.push([c[0] * box.size[0], c[1] * box.size[1], c[2] * box.size[2]]);
      m.n.push(face.n);
      m.uv.push(UV[i]!);
    });
  }
  return m;
}
/** Vertices baked to world space, for formats without a hierarchy. A mirrored box gets its winding reversed. */
function baked(box: Box, offset: V3 = [0, 0, 0]): Mesh {
  const m = mesh(box);
  const s = box.mirror ? -1 : 1;
  m.p = m.p.map((p) => [p[0] * s + box.at[0] + offset[0], p[1] + box.at[1] + offset[1], p[2] + box.at[2] + offset[2]]);
  m.n = m.n.map((n) => [n[0] * s, n[1], n[2]]);
  if (box.mirror) m.quads = m.quads.map((q) => [...q].reverse());
  return m;
}
const world: Array<[Box, Mesh]> = [[base, baked(base)], [lid, baked(lid, base.at)], [wing, baked(wing)]];
const round = (v: number): number => Number(v.toFixed(6)) + 0;
const zup = (v: V3, scale = 1): V3 => [round(v[0] * scale), round(-v[2] * scale), round(v[1] * scale)];
const yup = (v: V3, scale = 1): V3 => [round(v[0] * scale), round(v[1] * scale), round(v[2] * scale)];

// === TEXTURE: top row red, green; bottom row blue, yellow ===
{
  const size = 32;
  const rows: Buffer[] = [];
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 3);
    for (let x = 0; x < size; x++) {
      const top = y < size / 2, left = x < size / 2;
      const c = top ? (left ? [255, 0, 0] : [0, 255, 0]) : (left ? [0, 0, 255] : [255, 255, 0]);
      row.set(c, 1 + x * 3);
    }
    rows.push(row);
  }
  const chunk = (type: string, data: Buffer): Buffer => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const length = Buffer.alloc(4), crc = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    crc.writeUInt32BE(crc32(body) >>> 0);
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8);
  // three.js's FBXLoader looks for the bare file name next to the model, so it gets a second copy.
  for (const name of ["textures/quad.png", "quad.png"]) write(name, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(Buffer.concat(rows))), chunk("IEND", Buffer.alloc(0))]));
}

// === OBJ: metres, Y-up ===
function obj(library: string, flipV: boolean): string {
  const lines = [`mtllib ${library}`];
  let start = 1;
  for (const [box, m] of world) {
    lines.push(`o ${box.name}`, `usemtl ${box.material}`);
    for (const p of m.p) lines.push(`v ${yup(p).join(" ")}`);
    for (const [u, v] of m.uv) lines.push(`vt ${u} ${flipV ? round(1 - v) : v}`);
    for (const n of m.n) lines.push(`vn ${n.join(" ")}`);
    for (const q of m.quads) lines.push(`f ${q.map((i) => `${i + start}/${i + start}/${i + start}`).join(" ")}`);
    start += m.p.length;
  }
  return `${lines.join("\n")}\n`;
}
const mtl = (texture: string): string => `newmtl Tex\nKd 1 1 1\nKs 0 0 0\nmap_Kd ${texture}\n\nnewmtl Orange\nKd ${RGB.join(" ")}\nKs 0 0 0\n`;
write("prop.mtl", mtl("textures/quad.png"));
write("notexture.mtl", mtl("textures/absent.png"));
write("prop.obj", obj("prop.mtl", false));
write("flipped.obj", obj("prop.mtl", true));
write("nomtl.obj", obj("absent.mtl", false));
write("notexture.obj", obj("notexture.mtl", false));
write("truncated.obj", Buffer.from(obj("prop.mtl", false)).subarray(0, 1200));

// === PLY: metres, Y-up, vertex colours ===
{
  const vertices: string[] = [], faces: string[] = [];
  const color = RGB.map((c) => Math.round(c * 255)).join(" ");
  for (const [, m] of world) {
    for (const q of m.quads) faces.push(`4 ${q.map((i) => i + vertices.length).join(" ")}`);
    m.p.forEach((p, i) => vertices.push(`${yup(p).join(" ")} ${m.n[i]!.join(" ")} ${color}`));
  }
  write("prop.ply", `ply\nformat ascii 1.0\nelement vertex ${vertices.length}\n${["x", "y", "z", "nx", "ny", "nz"].map((k) => `property float ${k}\n`).join("")}${["red", "green", "blue"].map((k) => `property uchar ${k}\n`).join("")}element face ${faces.length}\nproperty list uchar int vertex_indices\nend_header\n${[...vertices, ...faces].join("\n")}\n`);
}

// === 3DS: metres, Z-up, world-space vertices, little-endian chunks ===
{
  const chunk = (id: number, ...parts: Buffer[]): Buffer => {
    const head = Buffer.alloc(6);
    head.writeUInt16LE(id, 0);
    head.writeUInt32LE(6 + parts.reduce((sum, p) => sum + p.length, 0), 2);
    return Buffer.concat([head, ...parts]);
  };
  const u16 = (...v: number[]): Buffer => { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeUInt16LE(x, i * 2)); return b; };
  const u32 = (...v: number[]): Buffer => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32LE(x, i * 4)); return b; };
  const f32 = (...v: number[]): Buffer => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeFloatLE(x, i * 4)); return b; };
  const text = (s: string): Buffer => Buffer.from(`${s}\0`);
  const material = (name: string, rgb: number[], texture?: string): Buffer => chunk(0xafff, chunk(0xa000, text(name)),
    chunk(0xa020, chunk(0x0011, Buffer.from(rgb.map((c) => Math.round(c * 255))))),
    ...(texture ? [chunk(0xa200, chunk(0x0030, u16(100)), chunk(0xa300, text(texture)))] : []));
  const objects = world.map(([box, m]) => {
    const triangles = m.quads.flatMap((q) => [[q[0]!, q[1]!, q[2]!], [q[0]!, q[2]!, q[3]!]]);
    return chunk(0x4000, text(box.name), chunk(0x4100,
      chunk(0x4110, u16(m.p.length), f32(...m.p.flatMap((p) => zup(p)))),
      chunk(0x4140, u16(m.uv.length), f32(...m.uv.flat())),
      chunk(0x4160, f32(1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0)),
      chunk(0x4120, u16(triangles.length), u16(...triangles.flatMap((t) => [...t, 7])),
        chunk(0x4130, text(box.material), u16(triangles.length), u16(...triangles.map((_, i) => i))),
        // One smoothing group per side: hard edges.
        chunk(0x4150, u32(...triangles.map((_, i) => 1 << (i >> 1)))))));
  });
  // The keyframer section, which most exporters write, repeats the names as a flat hierarchy.
  const nodes = chunk(0xb000, ...world.map(([box], i) => chunk(0xb002, chunk(0xb030, u16(i)), chunk(0xb010, text(box.name), u16(0, 0, 0xffff)), chunk(0xb013, f32(0, 0, 0)))));
  write("prop.3ds", chunk(0x4d4d, chunk(0x0002, u32(3)), chunk(0x3d3d, chunk(0x3d3e, u32(3)),
    material("Tex", [1, 1, 1], "textures/quad.png"), material("Orange", RGB), chunk(0x0100, f32(1)), ...objects), nodes));
}

// === COLLADA ===
const daeSource = (id: string, values: number[], names: string[], type = "float"): string => `<source id="${id}"><float_array id="${id}-a" count="${values.length}">${values.map(round).join(" ")}</float_array><technique_common><accessor source="#${id}-a" count="${values.length / (type === "float4x4" ? 16 : names.length)}" stride="${type === "float4x4" ? 16 : names.length}">${names.map((n) => `<param name="${n}" type="${type}"/>`).join("")}</accessor></technique_common></source>`;
const daeNames = (id: string, tag: "Name" | "IDREF", param: string, values: string[]): string => `<source id="${id}"><${tag}_array id="${id}-a" count="${values.length}">${values.join(" ")}</${tag}_array><technique_common><accessor source="#${id}-a" count="${values.length}" stride="1"><param name="${param}" type="${tag === "Name" ? "name" : tag}"/></accessor></technique_common></source>`;
function daeGeometry(id: string, m: Mesh, material: string, convert: (v: V3) => V3, direction: (v: V3) => V3): string {
  return `<geometry id="${id}-mesh" name="${id}"><mesh>${daeSource(`${id}-p`, m.p.flatMap((v) => convert(v)), ["X", "Y", "Z"])}${daeSource(`${id}-n`, m.n.flatMap((v) => direction(v)), ["X", "Y", "Z"])}${daeSource(`${id}-t`, m.uv.flat(), ["S", "T"])}<vertices id="${id}-v"><input semantic="POSITION" source="#${id}-p"/></vertices><polylist material="${material}" count="${m.quads.length}"><input semantic="VERTEX" source="#${id}-v" offset="0"/><input semantic="NORMAL" source="#${id}-n" offset="0"/><input semantic="TEXCOORD" source="#${id}-t" offset="0" set="0"/><vcount>${m.quads.map(() => 4).join(" ")}</vcount><p>${m.quads.flat().join(" ")}</p></polylist></mesh></geometry>`;
}
const daeAnimation = (target: string, times: number[], angles: number[]): string => {
  const id = target.replace(/\W/g, "-");
  return `<animation id="${id}-anim">${daeSource(`${id}-i`, times, ["TIME"])}${daeSource(`${id}-o`, angles, ["ANGLE"])}${daeNames(`${id}-l`, "Name", "INTERPOLATION", times.map(() => "LINEAR"))}<sampler id="${id}-s"><input semantic="INPUT" source="#${id}-i"/><input semantic="OUTPUT" source="#${id}-o"/><input semantic="INTERPOLATION" source="#${id}-l"/></sampler><channel source="#${id}-s" target="${target}"/></animation>`;
};
const daeFile = (unit: number, up: "Z_UP" | "Y_UP", geometries: string, controllers: string, animations: string, nodes: string): string => `<?xml version="1.0" encoding="utf-8"?>
<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">
<asset><created>2026-12-29T00:00:00</created><modified>2026-12-29T00:00:00</modified><unit name="u" meter="${unit}"/><up_axis>${up}</up_axis></asset>
<library_images><image id="quad" name="quad"><init_from>textures/quad.png</init_from></image></library_images>
<library_effects>
<effect id="Tex-fx"><profile_COMMON><newparam sid="surf"><surface type="2D"><init_from>quad</init_from></surface></newparam><newparam sid="samp"><sampler2D><source>surf</source></sampler2D></newparam><technique sid="common"><lambert><diffuse><texture texture="samp" texcoord="UV0"/></diffuse></lambert></technique></profile_COMMON></effect>
<effect id="Orange-fx"><profile_COMMON><technique sid="common"><lambert><diffuse><color>${RGB.join(" ")} 1</color></diffuse></lambert></technique></profile_COMMON></effect>
</library_effects>
<library_materials><material id="Tex" name="Tex"><instance_effect url="#Tex-fx"/></material><material id="Orange" name="Orange"><instance_effect url="#Orange-fx"/></material></library_materials>
<library_geometries>${geometries}</library_geometries>
${controllers ? `<library_controllers>${controllers}</library_controllers>` : ""}
<library_animations>${animations}</library_animations>
<library_visual_scenes><visual_scene id="Scene" name="Scene">${nodes}</visual_scene></library_visual_scenes>
<scene><instance_visual_scene url="#Scene"/></scene>
</COLLADA>
`;
const daeBind = (material: string): string => `<bind_material><technique_common><instance_material symbol="${material}" target="#${material}"><bind_vertex_input semantic="UV0" input_semantic="TEXCOORD" input_set="0"/></instance_material></technique_common></bind_material>`;
const daeInstance = (id: string, material: string): string => `<instance_geometry url="#${id}-mesh">${daeBind(material)}</instance_geometry>`;
write("prop.dae", daeFile(0.01, "Z_UP",
  [base, lid, wing].map((b) => daeGeometry(b.name, mesh(b), b.material, (v) => zup(v, 100), zup)).join(""), "",
  daeAnimation("Lid/spin.ANGLE", KEYS, ANGLES),
  // glTF +Z is -Y in a Z-up file.
  `<node id="Base" name="Base"><translate sid="t">${zup(base.at, 100).join(" ")}</translate>${daeInstance("Base", "Tex")}<node id="Lid" name="Lid"><translate sid="t">${zup(lid.at, 100).join(" ")}</translate><rotate sid="spin">0 -1 0 0</rotate>${daeInstance("Lid", "Orange")}</node></node><node id="Wing" name="Wing"><translate sid="t">${zup(wing.at, 100).join(" ")}</translate><scale sid="s">-1 1 1</scale>${daeInstance("Wing", "Orange")}</node>`));
{
  const cube: Box = { name: "Cube", at: [0, 0, 0], size: [0.1, 0.1, 0.1], material: "Orange" };
  write("ones.dae", daeFile(1, "Y_UP", daeGeometry("Cube", mesh(cube), "Orange", yup, yup), "", daeAnimation("Spinner/spin.ANGLE", [0, 1], [0, 90]),
    `<node id="AtOnes" name="AtOnes"><translate sid="t">1 1 1</translate>${daeInstance("Cube", "Orange")}</node><node id="Spinner" name="Spinner"><rotate sid="spin">0 0 1 0</rotate>${daeInstance("Cube", "Orange")}</node>`));
}

// === ARM: a column of three rings, 1 m tall, bones at y = 0 and y = 0.5 ===
const RING: Array<[number, number]> = [[-0.05, 0.05], [0.05, 0.05], [0.05, -0.05], [-0.05, -0.05]];
const arm: Mesh = { p: [], n: [], uv: [], quads: [] };
for (const y of [0, 0.5, 1]) for (const [x, z] of RING) {
  arm.p.push([x, y, z]);
  arm.n.push([Math.sign(x) * Math.SQRT1_2, 0, Math.sign(z) * Math.SQRT1_2]);
  arm.uv.push([0.5, y]);
}
for (const row of [0, 4]) for (let i = 0; i < 4; i++) arm.quads.push([row + i, row + (i + 1) % 4, row + 4 + (i + 1) % 4, row + 4 + i]);
const matrixDown = (y: number): number[] => [1, 0, 0, 0, 0, 1, 0, -y, 0, 0, 1, 0, 0, 0, 0, 1];
function daeArm(joints: Array<{ name: string; y: number }>, influences: Array<Array<[number, number]>>): string {
  const weights = influences.flat().map(([, w]) => w);
  let next = 0;
  const controller = `<controller id="ArmSkin"><skin source="#Arm-mesh"><bind_shape_matrix>1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1</bind_shape_matrix>${daeNames("Arm-j", "Name", "JOINT", joints.map((j) => j.name))}${daeSource("Arm-b", joints.flatMap((j) => matrixDown(j.y)), ["TRANSFORM"], "float4x4")}${daeSource("Arm-w", weights, ["WEIGHT"])}<joints><input semantic="JOINT" source="#Arm-j"/><input semantic="INV_BIND_MATRIX" source="#Arm-b"/></joints><vertex_weights count="${influences.length}"><input semantic="JOINT" source="#Arm-j" offset="0"/><input semantic="WEIGHT" source="#Arm-w" offset="1"/><vcount>${influences.map((i) => i.length).join(" ")}</vcount><v>${influences.flat().map(([j]) => `${j} ${next++}`).join(" ")}</v></vertex_weights></skin></controller>`;
  const extra = joints.slice(2).map((j) => `<node id="${j.name}" sid="${j.name}" name="${j.name}" type="JOINT"/>`).join("");
  return daeFile(1, "Y_UP", daeGeometry("Arm", arm, "Orange", yup, yup), controller, daeAnimation("Elbow/spin.ANGLE", [0, 1], [0, 90]),
    `<node id="Shoulder" sid="Shoulder" name="Shoulder" type="JOINT"><node id="Elbow" sid="Elbow" name="Elbow" type="JOINT"><translate sid="t">0 0.5 0</translate><rotate sid="spin">0 0 1 0</rotate></node>${extra}</node><node id="ArmMesh" name="ArmMesh"><instance_controller url="#ArmSkin"><skeleton>#Shoulder</skeleton>${daeBind("Orange")}</instance_controller></node>`);
}
const two: Array<Array<[number, number]>> = [0, 0.5, 1].flatMap((b) => RING.map((): Array<[number, number]> => b === 0 ? [[0, 1]] : b === 1 ? [[1, 1]] : [[0, 0.5], [1, 0.5]]));
const bones = [{ name: "Shoulder", y: 0 }, { name: "Elbow", y: 0.5 }];
write("arm.dae", daeArm(bones, two));
write("five.dae", daeArm([...bones, ...["TwistA", "TwistB", "TwistC"].map((name) => ({ name, y: 0 }))],
  two.map((i, index) => index < 8 ? i : [[0, 0.3], [1, 0.25], [2, 0.2], [3, 0.15], [4, 0.1]])));

// === FBX: ASCII 7.4 ===
const list = (name: string, values: number[]): string => `${name}: *${values.length} {\na: ${values.map(round).join(",")}\n}\n`;
const fbxGeometry = (id: number, name: string, m: Mesh, convert: (v: V3) => V3, direction: (v: V3) => V3): string => {
  const flat = m.quads.flat();
  return `Geometry: ${id}, "Geometry::${name}", "Mesh" {
${list("Vertices", m.p.flatMap((v) => convert(v)))}${list("PolygonVertexIndex", m.quads.flatMap((q) => [q[0]!, q[1]!, q[2]!, -q[3]! - 1]))}GeometryVersion: 124
LayerElementNormal: 0 {
Version: 101
Name: ""
MappingInformationType: "ByPolygonVertex"
ReferenceInformationType: "Direct"
${list("Normals", flat.flatMap((i) => direction(m.n[i]!)))}}
LayerElementUV: 0 {
Version: 101
Name: "UVMap"
MappingInformationType: "ByPolygonVertex"
ReferenceInformationType: "IndexToDirect"
${list("UV", m.uv.flat())}${list("UVIndex", flat)}}
LayerElementMaterial: 0 {
Version: 101
Name: ""
MappingInformationType: "AllSame"
ReferenceInformationType: "IndexToDirect"
${list("Materials", [0])}}
Layer: 0 {
Version: 100
${["Normal", "UV", "Material"].map((t) => `LayerElement: {\nType: "LayerElement${t}"\nTypedIndex: 0\n}\n`).join("")}}
}
`;
};
const fbxModel = (id: number, name: string, type: "Mesh" | "LimbNode", at: V3, scale: V3 = [1, 1, 1]): string => `Model: ${id}, "Model::${name}", "${type}" {
Version: 232
Properties70: {
P: "Lcl Translation", "Lcl Translation", "", "A",${at.join(",")}
P: "Lcl Rotation", "Lcl Rotation", "", "A",0,0,0
P: "Lcl Scaling", "Lcl Scaling", "", "A",${scale.join(",")}
}
Shading: T
Culling: "CullingOff"
}
`;
const fbxMaterial = (id: number, name: string, rgb: number[]): string => `Material: ${id}, "Material::${name}", "" {
Version: 102
ShadingModel: "lambert"
MultiLayer: 0
Properties70: {
P: "DiffuseColor", "Color", "", "A",${rgb.join(",")}
P: "DiffuseFactor", "Number", "", "A",1
}
}
`;
/** One rotation animation on one axis. KTime runs at 46186158000 ticks a second. */
const fbxSpin = (model: number, axis: 1 | 2, times: number[], angles: number[]): { objects: string; links: string } => {
  const curve = (id: number, values: number[]): string => `AnimationCurve: ${id}, "AnimCurve::", "" {
Default: 0
KeyVer: 4008
KeyTime: *${times.length} {
a: ${times.map((t) => Math.round(t * 46186158000)).join(",")}
}
${list("KeyValueFloat", values)}KeyAttrFlags: *1 {
a: 4
}
KeyAttrDataFloat: *4 {
a: 0,0,0,0
}
KeyAttrRefCount: *1 {
a: ${times.length}
}
}
`;
  return {
    objects: `AnimationStack: 900, "AnimStack::Take 001", "" {
Properties70: {
P: "LocalStop", "KTime", "Time", "",${Math.round(times.at(-1)! * 46186158000)}
P: "ReferenceStop", "KTime", "Time", "",${Math.round(times.at(-1)! * 46186158000)}
}
}
AnimationLayer: 901, "AnimLayer::BaseLayer", "" {
}
AnimationCurveNode: 902, "AnimCurveNode::R", "" {
Properties70: {
P: "d|X", "Number", "", "A",0
P: "d|Y", "Number", "", "A",0
P: "d|Z", "Number", "", "A",0
}
}
${[0, 1, 2].map((a) => curve(910 + a, a === axis ? angles : angles.map(() => 0))).join("")}`,
    links: `C: "OO",901,900\nC: "OO",902,901\nC: "OP",902,${model}, "Lcl Rotation"\n${["X", "Y", "Z"].map((a, i) => `C: "OP",${910 + i},902, "d|${a}"\n`).join("")}`,
  };
};
/** Tabs by brace depth: three.js's text parser reads structure from the indentation. */
function indent(source: string): string {
  let depth = 0;
  return source.split("\n").map((line) => {
    if (line.startsWith("}")) depth--;
    const text = "\t".repeat(depth) + line;
    if (line.endsWith("{")) depth++;
    return text;
  }).join("\n");
}
const fbxFile = (unit: number, up: "Y" | "Z", objects: string, links: string): string => indent(`; FBX 7.4.0 project file
FBXHeaderExtension: {
FBXHeaderVersion: 1003
FBXVersion: 7400
}
GlobalSettings: {
Version: 1000
Properties70: {
P: "UpAxis", "int", "Integer", "",${up === "Z" ? 2 : 1}
P: "UpAxisSign", "int", "Integer", "",1
P: "FrontAxis", "int", "Integer", "",${up === "Z" ? 1 : 2}
P: "FrontAxisSign", "int", "Integer", "",${up === "Z" ? -1 : 1}
P: "CoordAxis", "int", "Integer", "",0
P: "CoordAxisSign", "int", "Integer", "",1
P: "UnitScaleFactor", "double", "Number", "",${unit}
P: "TimeMode", "enum", "", "",11
}
}
Objects: {
${objects}}
Connections: {
${links}}
`);
function fbxProp(unit: number): string {
  const scale = 100 / unit; // UnitScaleFactor is centimetres per file unit.
  const spin = fbxSpin(202, 1, KEYS, ANGLES.map((a) => -a));
  const wrap = (box: Box, geometry: number, model: number): string =>
    fbxGeometry(geometry, box.name, mesh(box), (v) => zup(v, scale), zup) + fbxModel(model, box.name, "Mesh", zup(box.at, scale), [box.mirror ? -1 : 1, 1, 1]);
  return fbxFile(unit, "Z", `${wrap(base, 101, 201)}${wrap(lid, 102, 202)}${wrap(wing, 103, 203)}${fbxMaterial(301, "Tex", [1, 1, 1])}${fbxMaterial(302, "Orange", RGB)}Texture: 401, "Texture::quad", "" {
Type: "TextureVideoClip"
Version: 202
TextureName: "Texture::quad"
FileName: "C:\\art\\prop\\textures\\quad.png"
RelativeFilename: "textures\\quad.png"
}
Video: 402, "Video::quad", "Clip" {
Type: "Clip"
FileName: "C:\\art\\prop\\textures\\quad.png"
RelativeFilename: "textures\\quad.png"
}
${spin.objects}`,
  `C: "OO",201,0\nC: "OO",202,201\nC: "OO",203,0\nC: "OO",101,201\nC: "OO",102,202\nC: "OO",103,203\nC: "OO",301,201\nC: "OO",302,202\nC: "OO",302,203\nC: "OP",401,301, "DiffuseColor"\nC: "OO",402,401\n${spin.links}`);
}
write("prop.fbx", fbxProp(1));
write("metre.fbx", fbxProp(100));
{
  const spin = fbxSpin(502, 2, [0, 1], [0, 90]);
  const cluster = (id: number, name: string, bone: 0 | 1, y: number): string => {
    const used = two.flatMap((inf, vertex) => inf.filter(([j]) => j === bone).map(([, w]) => ({ vertex, w })));
    const at = (v: number): number[] => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, v, 0, 1];
    return `Deformer: ${id}, "SubDeformer::${name}", "Cluster" {
Version: 100
UserData: "", ""
${list("Indexes", used.map((u) => u.vertex))}${list("Weights", used.map((u) => u.w))}${list("Transform", at(-y))}${list("TransformLink", at(y))}}
`;
  };
  write("arm.fbx", fbxFile(1, "Y", `${fbxGeometry(111, "Arm", arm, (v) => yup(v, 100), yup)}${fbxModel(211, "ArmMesh", "Mesh", [0, 0, 0])}${fbxModel(501, "Shoulder", "LimbNode", [0, 0, 0])}${fbxModel(502, "Elbow", "LimbNode", [0, 50, 0])}${fbxMaterial(302, "Orange", RGB)}Deformer: 600, "Deformer::", "Skin" {
Version: 101
Link_DeformAcuracy: 50
}
${cluster(601, "Shoulder", 0, 0)}${cluster(602, "Elbow", 1, 50)}${spin.objects}`,
  `C: "OO",211,0\nC: "OO",501,0\nC: "OO",502,501\nC: "OO",111,211\nC: "OO",302,211\nC: "OO",600,111\nC: "OO",601,600\nC: "OO",602,600\nC: "OO",501,601\nC: "OO",502,602\n${spin.links}`));
}

// === BROKEN ===
write("empty.dae", "");
write("garbage.fbx", Buffer.from(Array.from({ length: 4096 }, (_, i) => (i * 73 + 41) % 251)));
write("truncated.dae", daeArm(bones, two).slice(0, 3000));
write("truncated.fbx", fbxProp(1).slice(0, 3000));
