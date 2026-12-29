"""Author and check MaterialX documents (author), then judge the pixels their ESSL gave (judge)."""
import json
import subprocess
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

import MaterialX as mx
import MaterialX.PyMaterialXGenGlsl as gen_glsl
import MaterialX.PyMaterialXGenMdl as gen_mdl
import MaterialX.PyMaterialXGenMsl as gen_msl
import MaterialX.PyMaterialXGenOsl as gen_osl
import MaterialX.PyMaterialXGenShader as gen_shader
import MaterialX.PyMaterialXGenSlang as gen_slang

SIZE = 64
TOLERANCE = 1e-4
TEXELS = [[255, 188, 10], [0, 128, 64], [30, 200, 255], [12, 90, 240]]  # sRGB bytes, in upload order
GENERATORS = {
    "essl": gen_glsl.EsslShaderGenerator, "glsl": gen_glsl.GlslShaderGenerator, "vulkan": gen_glsl.VkShaderGenerator,
    "wgsl": gen_glsl.WgslShaderGenerator, "msl": gen_msl.MslShaderGenerator, "osl": gen_osl.OslShaderGenerator,
    "mdl": gen_mdl.MdlShaderGenerator, "slang": gen_slang.SlangShaderGenerator,
}


def load_library():
    library = mx.createDocument()
    mx.loadLibraries(mx.getDefaultDataLibraryFolders(), mx.getDefaultDataSearchPath(), library)
    return library


LIBRARY = load_library()


def parse(body, root='version="1.39" colorspace="lin_rec709"', library=True):
    doc = mx.createDocument()
    mx.readFromXmlString(doc, f'<?xml version="1.0"?><materialx {root}>{body}</materialx>')
    if library:
        doc.setDataLibrary(LIBRARY)
    return doc


def generate(doc, element, target="essl", colour=True, units=True):
    """Shader for one output or material, with colour and unit conversion switched on."""
    generator = GENERATORS[target].create()
    generator.registerTypeDefs(doc)
    context = gen_shader.GenContext(generator)
    context.registerSourceCodeSearchPath(mx.getDefaultDataSearchPath())
    if colour:
        system = gen_shader.DefaultColorManagementSystem.create(generator.getTarget())
        system.loadLibrary(LIBRARY)
        generator.setColorManagementSystem(system)
    if units:
        registry = mx.UnitConverterRegistry.create()
        for name in ("distance", "angle"):
            unit_type = LIBRARY.getUnitTypeDef(name)
            registry.addUnitConverter(unit_type, mx.LinearUnitConverter.create(unit_type))
        system = gen_shader.UnitSystem.create(generator.getTarget())
        system.loadLibrary(LIBRARY)
        system.setUnitConverterRegistry(registry)
        generator.setUnitSystem(system)
        context.getOptions().targetDistanceUnit = "meter"
    return generator.generate("vcr_graph", doc.getDescendant(element), context)


def uniforms(shader):
    """Values the host has to upload: ESSL uniforms carry no initial value."""
    block = shader.getStage(gen_shader.PIXEL_STAGE).getUniformBlocks()["PublicUniforms"]
    found = []
    for index in range(block.size()):
        port = block[index]
        text = port.getValue().getValueString() if port.getValue() else ""
        kind = port.getType().getName()
        if kind == "string":  # such as an image layer; no ESSL uniform is declared for it
            continue
        if kind != "filename":
            words = {"true": 1.0, "false": 0.0}
            text = [words[part] if part in words else float(part) for part in text.split(",")]
        found.append({"name": port.getVariable(), "type": kind, "value": text})
    return found


def job(name, doc, element, draw=True, **options):
    shader = generate(doc, element, **options)
    return {"name": name, "draw": draw, "uniforms": uniforms(shader) if draw else [], "vertex": shader.getSourceCode(gen_shader.VERTEX_STAGE),
            "pixel": shader.getSourceCode(gen_shader.PIXEL_STAGE), "texels": [c for rgb in TEXELS for c in (*rgb, 255)]}


def stripes(high=0.7):
    """texcoord x 4 -> modulo 1 -> tent |2x - 1| -> smoothstep -> mix of two colours, on a material."""
    doc = mx.createDocument()
    doc.setDataLibrary(LIBRARY)
    doc.setColorSpace("lin_rec709")
    graph = doc.addNodeGraph("stripes")

    def node(category, name, kind, **inputs):
        made = graph.addNode(category, name, kind)
        for key, value in inputs.items():
            if isinstance(value, mx.Node):
                made.setConnectedNode(key, value)
            else:
                made.setInputValue(key, value)
        return made

    uv = node("texcoord", "uv", "vector2")
    scaled = node("multiply", "scaled", "vector2", in1=uv, in2=mx.Vector2(4.0, 3.0))
    cell = node("modulo", "cell", "vector2", in1=scaled, in2=1.0)
    across = node("extract", "across", "float", **{"in": cell, "index": 0})
    doubled = node("multiply", "doubled", "float", in1=across, in2=2.0)
    centred = node("subtract", "centred", "float", in1=doubled, in2=1.0)
    tent = node("absval", "tent", "float", **{"in": centred})
    edge = node("smoothstep", "edge", "float", **{"in": tent, "low": 0.3, "high": high})
    colour = node("mix", "colour", "color3", fg=mx.Color3(0.8, 0.25, 0.1), bg=mx.Color3(0.05, 0.2, 0.4), mix=edge)
    output = graph.addOutput("out", "color3")
    output.setConnectedNode(colour)
    shader = doc.addNode("standard_surface", "surface", "surfaceshader")
    shader.setConnectedOutput("base_color", output)
    shader.setInputValue("specular_roughness", 0.35)
    doc.addMaterialNode("striped", shader)
    return doc


# What Python's own XML parser has to find: (tag, name, type) and the input lines under it.
AUTHORED = {
    "uv": ("texcoord", "vector2", {}),
    "scaled": ("multiply", "vector2", {"in1": "uv", "in2": [4, 3]}),
    "cell": ("modulo", "vector2", {"in1": "scaled", "in2": [1]}),
    "across": ("extract", "float", {"in": "cell", "index": [0]}),
    "doubled": ("multiply", "float", {"in1": "across", "in2": [2]}),
    "centred": ("subtract", "float", {"in1": "doubled", "in2": [1]}),
    "tent": ("absval", "float", {"in": "centred"}),
    "edge": ("smoothstep", "float", {"in": "tent", "low": [0.3], "high": [0.7]}),
    "colour": ("mix", "color3", {"fg": [0.8, 0.25, 0.1], "bg": [0.05, 0.2, 0.4], "mix": "edge"}),
    "surface": ("standard_surface", "surfaceshader", {"base_color": "stripes.out", "specular_roughness": [0.35]}),
}


def read_plain(path):
    found = {}
    for element in ET.parse(path).getroot().iter():
        if element.tag in ("materialx", "nodegraph", "input", "output", "surfacematerial"):
            continue
        inputs = {}
        for item in element.findall("input"):
            link = item.get("nodename") or (f'{item.get("nodegraph")}.{item.get("output", "out")}' if item.get("nodegraph") else None)
            inputs[item.get("name")] = link or [float(part) for part in item.get("value").split(",")]
        found[element.get("name")] = (element.tag, element.get("type"), inputs)
    return found


def round_trip(out):
    doc = stripes()
    path = out / "stripes.mtlx"
    mx.writeToXmlFile(doc, str(path))
    again = mx.createDocument()
    mx.readFromXmlFile(again, str(path))
    again.setDataLibrary(LIBRARY)
    mx.writeToXmlFile(again, str(out / "again.mtlx"))
    mx.writeToXmlFile(stripes(high=0.8), str(out / "changed.mtlx"))
    return {
        "reopened_equals_authored": again == doc,
        "second_write_same_bytes": path.read_bytes() == (out / "again.mtlx").read_bytes(),
        "xml_parser_finds_authored_nodes": read_plain(path) == AUTHORED,
        "nodes": len(read_plain(path)),
        "wrong_input_changed_value_caught": read_plain(out / "changed.mtlx") != AUTHORED,
    }


def material(inputs="", node="standard_surface", extra=""):
    return (f'{extra}<{node} name="s" type="surfaceshader">{inputs}</{node}><surfacematerial name="m" type="material">'
            '<input name="surfaceshader" type="surfaceshader" nodename="s"/></surfacematerial>')


GOOD = '<input name="base_color" type="color3" value="0.2,0.4,0.6"/>'
FLOAT = '<constant name="c" type="float"><input name="value" type="float" value="0.5"/></constant>'


def image(attributes='colorspace="srgb_texture"', name="missing.png"):
    return f'<image name="i" type="color3"><input name="file" type="filename" value="{name}" {attributes}/></image>'


FROM_IMAGE = '<input name="base_color" type="color3" nodename="i"/>'
BROKEN = {
    "misspelt_input_name": material(GOOD.replace("base_color", "base_colour")),
    "wrong_input_type": material('<input name="base_color" type="float" value="0.2"/>'),
    "two_numbers_for_a_colour": material('<input name="base_color" type="color3" value="0.2,0.4"/>'),
    "link_to_missing_node": material(FROM_IMAGE),
    "link_of_wrong_type": material('<input name="base_color" type="color3" nodename="c"/>', extra=FLOAT),
    "value_and_link_together": material('<input name="base_color" type="color3" value="1,0,0" nodename="i"/>', extra=image()),
    "unknown_unit": '<constant name="c" type="float"><input name="value" type="float" value="1" unittype="distance" unit="furlong"/></constant>',
    "loop_in_graph": ('<add name="a" type="float"><input name="in1" type="float" nodename="b"/></add><add name="b" type="float">'
                      '<input name="in1" type="float" nodename="a"/></add><output name="o" type="float" nodename="a"/>'),
    "misspelt_node_name": material(GOOD, node="standard_surfac"),
    "unknown_colour_space": material(FROM_IMAGE, extra=image('colorspace="sRGB"')),
}


def preflight(doc, folder):
    """Mistakes validate() leaves alone. Returns one line per problem."""
    problems = []
    for element in doc.traverseTree():
        if element.isA(mx.Node) and element.getNodeDef() is None:
            problems.append(f"no definition: {element.getCategory()} {element.getName()}")
        if element.hasAttribute("colorspace") and not doc.hasColorSpace():
            problems.append(f"no root colorspace, so {element.getAttribute('colorspace')} is not converted")
        if element.isA(mx.Input) and element.getType() == "filename":
            name = element.getResolvedValueString()
            if name and "<" not in name and not (folder / name).is_file():
                problems.append(f"missing file: {name}")
    for element in gen_shader.findRenderableElements(doc):
        try:
            generate(doc, element.getNamePath())
        except LookupError as error:
            problems.append(str(error))
    return problems


def validation(out):
    results = {name: not parse(body).validate()[0] for name, body in BROKEN.items()}
    bad = out / "bad.mtlx"
    bad.write_text(f'<materialx version="1.39">{BROKEN["misspelt_input_name"]}</materialx>')
    tool = subprocess.run([str(Path(sys.executable).parent / "mxvalidate"), str(bad)], capture_output=True, text=True, timeout=60)
    (out / "exists.png").write_bytes(b"")
    good = parse(material(FROM_IMAGE, extra=image(name="exists.png")))
    return {
        "good_document_accepted": parse(material(GOOD)).validate()[0],
        "rejected": results,
        "facts": {
            "misspelt_input_accepted_without_library": parse(BROKEN["misspelt_input_name"], library=False).validate()[0],
            "missing_texture_file_accepted": parse(material(FROM_IMAGE, extra=image())).validate()[0],
            "metalness_of_5_accepted": parse(material('<input name="metalness" type="float" value="5"/>')).validate()[0],
            "mxvalidate_says_not_valid": "is not a valid" in tool.stdout,
            "mxvalidate_exit_code_on_invalid": tool.returncode,
        },
        "preflight": {
            "good": preflight(good, out),
            "misspelt_node_name": preflight(parse(BROKEN["misspelt_node_name"]), out),
            "unknown_colour_space": preflight(parse(BROKEN["unknown_colour_space"].replace("missing", "exists")), out),
            "missing_file": preflight(parse(material(FROM_IMAGE, extra=image())), out),
            "second_good_name": preflight(parse(material(FROM_IMAGE, extra=image('colorspace="srgb_rec709_scene"', "exists.png"))), out),
            "no_root_colorspace": preflight(parse(material(FROM_IMAGE, extra=image(name="exists.png")), root='version="1.39"'), out),
        },
    }


def graph(body, kind="color3", node="i"):
    return f'<nodegraph name="g">{body}<output name="o" type="{kind}" nodename="{node}"/></nodegraph>'


CONSTANT = graph('<constant name="c" type="color3"><input name="value" type="color3" value="0.5,0.03,0.9" colorspace="srgb_texture"/></constant>', node="c")
LENGTH = graph('<constant name="c" type="float"><input name="value" type="float" value="50" unittype="distance" unit="centimeter"/></constant>', "float", "c")
ROTATE = graph('<texcoord name="uv" type="vector2"/><rotate2d name="r" type="vector2"><input name="in" type="vector2" nodename="uv"/>'
               '<input name="amount" type="float" value="30"/></rotate2d><convert name="c" type="color3"><input name="in" type="vector2" nodename="r"/></convert>', node="c")
OLD = graph('<!-- note --><constant name="k" type="color3"><input name="value" type="color3" value="0.2,0.4,0.6"/></constant><swizzle name="s" type="float">'
            '<input name="in" type="color3" nodename="k"/><input name="channels" type="string" value="b"/></swizzle>', "float", "s")


def files():
    doc = mx.createDocument()
    doc.setFilePrefix("textures/")
    inner = doc.addNodeGraph("g")
    inner.setFilePrefix("brick/")
    inner.addNode("image", "i", "color3").setInputValue("file", "base_<UDIM>.png", "filename")
    text = mx.writeToXmlString(doc)
    try:
        ET.fromstring(text)
        legal = True
    except ET.ParseError:
        legal = False
    back = mx.createDocument()
    mx.readFromXmlString(back, text)
    long = mx.createDocument()
    long.addNode("constant", "c", "float").setInputValue("value", 0.123456789)
    return {
        "nested_fileprefix_resolves_to": doc.getDescendant("g/i").getInput("file").getResolvedValueString(),
        "written_udim_name_is_legal_xml": legal,
        "materialx_reads_its_own_udim_file": back == doc,
        "0.123456789_is_stored_as": long.getNode("c").getInput("value").getValueString(),
    }


def refuses(doc, element):
    try:
        generate(doc, element)
        return None
    except LookupError as error:
        return str(error)


def author(out):
    old = parse(OLD, root='version="1.38" colorspace="lin_rec709"')
    kept = mx.writeToXmlString(old)
    plain_image = graph(image())
    open_pbr = parse(material(GOOD, node="open_pbr_surface"))
    jobs = [
        job("stripes", stripes(), "stripes/out"),
        job("stripes_changed", stripes(high=0.8), "stripes/out"),
        dict(job("stripes_unset", stripes(), "stripes/out"), uniforms=[]),
        job("rotate", parse(ROTATE), "g/o"),
        job("texture", parse(plain_image), "g/o"),
        job("texture_no_cms", parse(plain_image), "g/o", colour=False),
        job("texture_no_root_space", parse(plain_image, root='version="1.39"'), "g/o"),
        job("constant", parse(CONSTANT), "g/o"),
        job("length", parse(LENGTH), "g/o"),
        job("length_no_units", parse(LENGTH), "g/o", units=False),
        job("old", old, "g/o"),
        job("standard_surface", stripes(), "striped", draw=False),
        job("open_pbr_surface", open_pbr, "m", draw=False),
    ]
    (out / "jobs.json").write_text(json.dumps({"size": SIZE, "jobs": jobs}))
    generated = {}
    for target in GENERATORS:
        code = generate(stripes(), "striped", target=target).getSourceCode(gen_shader.PIXEL_STAGE)
        (out / f"striped.{target}.txt").write_text(code)
        generated[target] = len(code) > 1000
    facts = {
        "version": mx.getVersionString(),
        "C1": round_trip(out),
        "C5": validation(out),
        "generators": generated,
        "C7": {"version_after_read": ".".join(map(str, old.getVersionIntegers())), "swizzle_became": old.getDescendant("g/s").getCategory(),
               "valid": old.validate()[0], "comment_kept_by_default": "note" in kept},
        "files": files(),
        "generation_refuses": {"misspelt_node_name": refuses(parse(BROKEN["misspelt_node_name"]), "m"),
                               "unknown_colour_space": refuses(parse(BROKEN["unknown_colour_space"]), "m"),
                               "acescg_as_working_space": refuses(parse(plain_image, root='version="1.39" colorspace="acescg"'), "g/o")},
    }
    (out / "author.json").write_text(json.dumps(facts, indent=2))


def judge(out):
    import numpy as np
    from PIL import Image

    facts = json.loads((out / "author.json").read_text())
    browser = json.loads((out / "pixels.json").read_text())
    runs = browser["results"]
    pixels = {name: np.array(run["pixels"]).reshape(SIZE, SIZE, 4)[..., :3] for name, run in runs.items() if "pixels" in run}
    assert all(run.get("error", 0) == 0 for run in runs.values()), "WebGL error"
    # Pixel centres; row 0 is v near 0.
    v, u = np.mgrid[0:SIZE, 0:SIZE] / SIZE + 0.5 / SIZE

    def linear(srgb):
        srgb = np.asarray(srgb, float)
        return np.where(srgb <= 0.04045, srgb / 12.92, ((srgb + 0.055) / 1.055) ** 2.4)

    x = np.clip((np.abs(2 * np.mod(4 * u, 1) - 1) - 0.3) / 0.4, 0, 1)
    edge = (x * x * (3 - 2 * x))[..., None]
    wanted = {"stripes": edge * [0.8, 0.25, 0.1] + (1 - edge) * [0.05, 0.2, 0.4]}
    turn = np.radians(30)
    zero = np.zeros_like(u)
    wanted["rotate"] = np.stack([u * np.cos(turn) - v * np.sin(turn), u * np.sin(turn) + v * np.cos(turn), zero], -1)
    clockwise = np.stack([u * np.cos(turn) + v * np.sin(turn), -u * np.sin(turn) + v * np.cos(turn), zero], -1)
    raw = (np.array(TEXELS) / 255)[(v > 0.5) * 2 + (u > 0.5)]
    wanted["texture"] = linear(raw)
    wanted["constant"] = np.broadcast_to(linear([0.5, 0.03, 0.9]), raw.shape)
    wanted["length"] = np.full_like(raw, 0.5)
    wanted["old"] = np.full_like(raw, 0.6)

    errors = {}

    def close(name, target=None):
        gap = float(np.abs(pixels[name] - (wanted[name] if target is None else target)).max())
        errors[f"{name}{'' if target is None else ' vs alternative'}"] = gap
        return gap < TOLERANCE

    c1 = facts["C1"]
    c5 = facts["C5"]
    result = {
        "materialx": facts["version"],
        "checks": {
            "C1_round_trip": c1["reopened_equals_authored"] and c1["second_write_same_bytes"] and c1["xml_parser_finds_authored_nodes"],
            "C2_stripes_match_formula": close("stripes"),
            "C3_rotate2d_positive_is_counter_clockwise": close("rotate"),
            "C4_srgb_texture": close("texture"),
            "C4_srgb_constant": close("constant"),
            "C4_50_cm_is_half_a_metre": close("length"),
            "C5_all_broken_documents_rejected": c5["good_document_accepted"] and all(c5["rejected"].values()),
            "C6_material_shaders_link": runs["standard_surface"]["linked"] and runs["open_pbr_surface"]["linked"],
            "C6_all_generators_return_code": all(facts["generators"].values()),
            "C7_old_document_value_kept": close("old") and facts["C7"]["valid"],
        },
        "wrong_inputs_caught": {
            "C1_changed_value": c1["wrong_input_changed_value_caught"],
            "C2_changed_value": not close("stripes_changed", wanted["stripes"]),
            "C2_uniforms_left_unset": not close("stripes_unset", wanted["stripes"]),
        },
        "silent": {
            "rotate2d_matches_clockwise": close("rotate", clockwise),
            "unset_uniforms_draw_black": bool(np.all(pixels["stripes_unset"] == 0)),
            "texture_unconverted_without_colour_system": close("texture_no_cms", raw),
            "texture_unconverted_without_root_colorspace": close("texture_no_root_space", raw),
            "50_cm_without_unit_system": round(float(pixels["length_no_units"][0, 0, 0]), 4),
        },
        "round_trip": c1, "validation": c5, "files": facts["files"], "old_document": facts["C7"], "generators": facts["generators"],
        "generation_refuses": facts["generation_refuses"],
    }
    (out / "result.json").write_text(json.dumps(result, indent=2) + "\n")
    (out / "measurements.json").write_text(json.dumps({"chromium": browser["chromium"], "max_abs_error": errors}, indent=2) + "\n")

    def tile(values):
        shown = np.where(values <= 0.0031308, values * 12.92, 1.055 * np.maximum(values, 0) ** (1 / 2.4) - 0.055)
        return Image.fromarray((np.clip(shown[::-1], 0, 1) * 255).round().astype("uint8")).resize((192, 192), Image.NEAREST)

    rows = [
        [pixels["stripes"], wanted["stripes"], np.abs(pixels["stripes"] - wanted["stripes"]) * 1e5, pixels["stripes_changed"], pixels["stripes_unset"]],
        [pixels["rotate"], wanted["rotate"], clockwise],
        [pixels["texture"], wanted["texture"], pixels["texture_no_cms"], pixels["texture_no_root_space"], pixels["constant"]],
    ]
    sheet = Image.new("RGB", (5 * 200 + 8, 3 * 200 + 8), (90, 90, 90))
    for row, tiles in enumerate(rows):
        for column, values in enumerate(tiles):
            sheet.paste(tile(values), (8 + 200 * column, 8 + 200 * row))
    sheet.save(out / "sheet.png")

    for name, passed in result["checks"].items():
        print(f"{'pass' if passed else 'KNOWN FAIL'}: {name}")


if __name__ == "__main__":
    {"author": author, "judge": judge}[sys.argv[1]](Path(sys.argv[2]))
