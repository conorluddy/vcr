// A reader for the avatar and clip GLB files that shares no code with three.js or rocketbox-threejs:
// accessors, clip sampling, forward kinematics, morphs and linear blend skinning, written from the glTF 2.0 specification.
// Only the meshopt decompression is borrowed, from the `meshoptimizer` package.
import { readFileSync } from "node:fs";
import { MeshoptDecoder } from "meshoptimizer/decoder";

export type Vec3 = [number, number, number];
type Quat = [number, number, number, number];
/** Column-major 4x4, as glTF stores it. */
type Mat4 = number[];

interface MeshoptView { buffer: number; byteOffset?: number; byteLength: number; byteStride: number; count: number; mode: string; filter?: string }
interface BufferView { buffer: number; byteOffset?: number; byteLength: number; byteStride?: number; extensions?: { EXT_meshopt_compression?: MeshoptView } }
interface Sparse { count: number; indices: { bufferView: number; byteOffset?: number; componentType: number }; values: { bufferView: number; byteOffset?: number } }
interface Accessor { bufferView?: number; byteOffset?: number; componentType: number; normalized?: boolean; count: number; type: string; sparse?: Sparse }
interface GltfNode { name?: string; children?: number[]; translation?: Vec3; rotation?: Quat; scale?: Vec3; mesh?: number; skin?: number }
interface Primitive { attributes: Record<string, number>; indices: number; material: number; targets?: Array<Record<string, number>> }
interface Animation {
  name: string;
  channels: Array<{ sampler: number; target: { node: number; path: "translation" | "rotation" | "scale" } }>;
  samplers: Array<{ input: number; output: number; interpolation?: string }>;
}
interface Gltf {
  accessors: Accessor[]; bufferViews: BufferView[]; nodes: GltfNode[];
  meshes?: Array<{ primitives: Primitive[]; extras?: { targetNames?: string[] } }>;
  materials?: Array<{ name: string; alphaMode?: string }>;
  skins?: Array<{ joints: number[]; inverseBindMatrices: number }>;
  animations?: Animation[];
}

export interface Pose { translation: Map<string, Vec3>; rotation: Map<string, Quat> }
export interface Vertex { position: Vec3; headWeight: number; material: string; blended: boolean }

const COMPONENTS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const COMPONENT_BYTES: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

/** "Bip01 L Foot" and three's "Bip01_L_Foot" are the same bone. */
export const boneKey = (name: string): string => name.replaceAll(" ", "_");

const multiply = (a: Mat4, b: Mat4): Mat4 =>
  Array.from({ length: 16 }, (_, i) => {
    const column = Math.floor(i / 4) * 4;
    const row = i % 4;
    return a[row]! * b[column]! + a[row + 4]! * b[column + 1]! + a[row + 8]! * b[column + 2]! + a[row + 12]! * b[column + 3]!;
  });

const compose = ([tx, ty, tz]: Vec3, [x, y, z, w]: Quat, [sx, sy, sz]: Vec3): Mat4 => [
  (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
  2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
  2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
  tx, ty, tz, 1,
];

const slerp = (a: Quat, b: Quat, t: number): Quat => {
  let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const sign = dot < 0 ? -1 : 1;
  dot *= sign;
  const angle = Math.acos(Math.min(1, dot));
  const [wa, wb] = angle < 1e-6 ? [1 - t, t] : [Math.sin((1 - t) * angle) / Math.sin(angle), Math.sin(t * angle) / Math.sin(angle)];
  const mixed = a.map((v, i) => wa * v + wb * sign * b[i]!) as Quat;
  const length = Math.hypot(...mixed);
  return mixed.map((v) => v / length) as Quat;
};

export class Glb {
  readonly json: Gltf;
  private readonly binary: Buffer;
  private readonly decoded = new Map<number, Uint8Array>();

  private constructor(path: string) {
    const file = readFileSync(path);
    const jsonLength = file.readUInt32LE(12);
    this.json = JSON.parse(file.toString("utf8", 20, 20 + jsonLength)) as Gltf;
    this.binary = file.subarray(20 + jsonLength + 8);
  }

  static async open(path: string): Promise<Glb> {
    await MeshoptDecoder.ready;
    return new Glb(path);
  }

  private view(index: number): { bytes: Uint8Array; stride: number | undefined } {
    const view = this.json.bufferViews[index]!;
    const packed = view.extensions?.EXT_meshopt_compression;
    if (!packed) return { bytes: this.binary.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength), stride: view.byteStride };
    let bytes = this.decoded.get(index);
    if (!bytes) {
      bytes = new Uint8Array(packed.count * packed.byteStride);
      const source = new Uint8Array(this.binary.subarray(packed.byteOffset ?? 0, (packed.byteOffset ?? 0) + packed.byteLength));
      MeshoptDecoder.decodeGltfBuffer(bytes, packed.count, packed.byteStride, source, packed.mode, packed.filter);
      this.decoded.set(index, bytes);
    }
    return { bytes, stride: view.byteStride };
  }

  /** Every element of an accessor as plain numbers, normalised integers converted. */
  read(index: number): number[][] {
    const { sparse, ...dense } = this.json.accessors[index]!;
    const elements = dense.bufferView === undefined ? Array.from({ length: dense.count }, () => Array<number>(COMPONENTS[dense.type]!).fill(0)) : this.elements(dense, dense.bufferView);
    if (sparse) {
      const places = this.elements({ ...sparse.indices, count: sparse.count, type: "SCALAR" }, sparse.indices.bufferView);
      const values = this.elements({ ...dense, ...sparse.values, byteOffset: sparse.values.byteOffset ?? 0, count: sparse.count }, sparse.values.bufferView);
      places.forEach(([place], i) => { elements[place!] = values[i]!; });
    }
    return elements;
  }

  private elements(accessor: Accessor, bufferView: number): number[][] {
    const { bytes, stride } = this.view(bufferView);
    const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const size = COMPONENT_BYTES[accessor.componentType]!;
    const width = COMPONENTS[accessor.type]!;
    const step = stride ?? size * width;
    const component = (at: number): number => {
      switch (accessor.componentType) {
        case 5120: return accessor.normalized ? Math.max(data.getInt8(at) / 127, -1) : data.getInt8(at);
        case 5121: return accessor.normalized ? data.getUint8(at) / 255 : data.getUint8(at);
        case 5122: return accessor.normalized ? Math.max(data.getInt16(at, true) / 32767, -1) : data.getInt16(at, true);
        case 5123: return accessor.normalized ? data.getUint16(at, true) / 65535 : data.getUint16(at, true);
        case 5125: return data.getUint32(at, true);
        default: return data.getFloat32(at, true);
      }
    };
    return Array.from({ length: accessor.count }, (_, i) => Array.from({ length: width }, (_, c) => component((accessor.byteOffset ?? 0) + i * step + c * size)));
  }

  private primitives(): Array<{ primitive: Primitive; skin: number; targetNames: string[] }> {
    return this.json.nodes.flatMap((node) => {
      if (node.mesh === undefined || node.skin === undefined) return [];
      const mesh = this.json.meshes![node.mesh]!;
      return mesh.primitives.map((primitive) => ({ primitive, skin: node.skin!, targetNames: mesh.extras?.targetNames ?? [] }));
    });
  }

  triangles(): number {
    return this.primitives().reduce((sum, { primitive }) => sum + this.json.accessors[primitive.indices]!.count / 3, 0);
  }

  morphNames(): string[] {
    return [...new Set(this.primitives().flatMap((p) => p.targetNames))];
  }

  clip(name: string): Animation {
    const found = this.json.animations?.find((animation) => animation.name === name);
    if (!found) throw new Error(`no clip ${name}`);
    return found;
  }

  clipDuration(name: string): number {
    return Math.max(...this.clip(name).samplers.map((sampler) => this.read(sampler.input).at(-1)![0]!));
  }

  /** The clip's bone transforms at a time, by linear interpolation of positions and slerp of rotations. */
  sample(name: string, seconds: number): Pose {
    const animation = this.clip(name);
    const pose: Pose = { translation: new Map(), rotation: new Map() };
    for (const { sampler: index, target } of animation.channels) {
      const sampler = animation.samplers[index]!;
      if ((sampler.interpolation ?? "LINEAR") !== "LINEAR") throw new Error("only LINEAR samplers are handled");
      const times = this.read(sampler.input).map(([t]) => t!);
      const values = this.read(sampler.output);
      const after = times.findIndex((t) => t > seconds);
      const high = after === -1 ? times.length - 1 : after;
      const low = after === -1 ? high : Math.max(0, high - 1);
      const mix = high === low ? 0 : Math.max(0, (seconds - times[low]!) / (times[high]! - times[low]!));
      const key = boneKey(this.json.nodes[target.node]!.name ?? "");
      if (target.path === "rotation") pose.rotation.set(key, slerp(values[low] as Quat, values[high] as Quat, mix));
      else if (target.path === "translation") pose.translation.set(key, values[low]!.map((v, c) => v + (values[high]![c]! - v) * mix) as Vec3);
    }
    return pose;
  }

  /** World matrices of every node; a pose replaces the rest transforms of the bones it names. */
  worldMatrices(pose?: Pose): Mat4[] {
    const { nodes } = this.json;
    const world: Mat4[] = [];
    const visit = (index: number, parent: Mat4): void => {
      const node = nodes[index]!;
      const key = boneKey(node.name ?? "");
      const local = compose(pose?.translation.get(key) ?? node.translation ?? [0, 0, 0], pose?.rotation.get(key) ?? node.rotation ?? [0, 0, 0, 1], node.scale ?? [1, 1, 1]);
      world[index] = multiply(parent, local);
      for (const child of node.children ?? []) visit(child, world[index]!);
    };
    const children = new Set(nodes.flatMap((node) => node.children ?? []));
    nodes.forEach((_, index) => { if (!children.has(index)) visit(index, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); });
    return world;
  }

  /** Bone positions in metres, by `boneKey`. */
  joints(pose?: Pose): Record<string, Vec3> {
    const world = this.worldMatrices(pose);
    const bones = new Set(this.json.skins?.flatMap((skin) => skin.joints) ?? this.json.nodes.keys());
    return Object.fromEntries([...bones].map((index) => [boneKey(this.json.nodes[index]!.name ?? ""), world[index]!.slice(12, 15) as Vec3]));
  }

  private headNodes(): Set<number> {
    const head = new Set<number>();
    const visit = (index: number): void => { head.add(index); this.json.nodes[index]!.children?.forEach(visit); };
    visit(this.json.nodes.findIndex((node) => node.name === "Bip01 Head"));
    return head;
  }

  /** For each vertex, whether a face shape can change its pixels: it shares a triangle with a vertex whose position or normal the shape changes. */
  touchedBy(shape: string): boolean[] {
    return this.primitives().flatMap(({ primitive, targetNames }) => {
      const target = primitive.targets?.[targetNames.indexOf(shape)] ?? {};
      const touched = Array<boolean>(this.json.accessors[primitive.attributes["POSITION"]!]!.count).fill(false);
      const altered = Object.values(target).map((accessor) => this.read(accessor).map((delta) => delta.some((d) => d !== 0)));
      const corners = this.read(primitive.indices).map(([v]) => v!);
      for (let at = 0; at < corners.length; at += 3) {
        const triangle = corners.slice(at, at + 3);
        if (triangle.some((v) => altered.some((list) => list[v]))) for (const v of triangle) touched[v] = true;
      }
      return touched;
    });
  }

  /** Every vertex skinned to a pose, in file order, with morph weights applied first. */
  vertices(pose?: Pose, morphs: Record<string, number> = {}): Vertex[] {
    const world = this.worldMatrices(pose);
    const head = this.headNodes();
    return this.primitives().flatMap(({ primitive, skin: skinIndex, targetNames }) => {
      const skin = this.json.skins![skinIndex]!;
      const inverse = this.read(skin.inverseBindMatrices);
      const matrices = skin.joints.map((node, i) => multiply(world[node]!, inverse[i]!));
      const joints = this.read(primitive.attributes["JOINTS_0"]!);
      const weights = this.read(primitive.attributes["WEIGHTS_0"]!);
      const positions = this.read(primitive.attributes["POSITION"]!);
      targetNames.forEach((name, target) => {
        const weight = morphs[name];
        if (!weight || !primitive.targets) return;
        this.read(primitive.targets[target]!["POSITION"]!).forEach((delta, i) => delta.forEach((d, c) => { positions[i]![c]! += d * weight; }));
      });
      const { name: material, alphaMode } = this.json.materials![primitive.material]!;
      return positions.map((p, i) => {
        const out: Vec3 = [0, 0, 0];
        let total = 0;
        let headWeight = 0;
        joints[i]!.forEach((joint, slot) => {
          const weight = weights[i]![slot]!;
          const m = matrices[joint]!;
          total += weight;
          if (head.has(skin.joints[joint]!)) headWeight += weight;
          for (let row = 0; row < 3; row += 1) out[row]! += weight * (m[row]! * p[0]! + m[row + 4]! * p[1]! + m[row + 8]! * p[2]! + m[row + 12]!);
        });
        return { position: out.map((v) => v / total) as Vec3, headWeight: headWeight / total, material, blended: alphaMode === "BLEND" };
      });
    });
  }
}
