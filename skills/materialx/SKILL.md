---
name: materialx
description: Use the MaterialX Python package (PyPI materialx) to write, check and reopen .mtlx material documents and generate shader code from them. Load for .mtlx files or node graphs to ESSL/GLSL/OSL; it draws nothing itself.
---

# MaterialX

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
Partial evidence: 1.39.6, Linux x86_64. Values from generated ESSL matched formulas in Chromium; lit materials were only compiled. For USD scenes use [openusd](../openusd/SKILL.md). Silent failures first:

- **No library, no checking.** Without `setDataLibrary`, `validate()` accepts a misspelt input.
- **With it, `validate()` still accepts** a misspelt node name, an unknown colour space, a missing texture file and metalness 5. Generating the shader raises `LookupError` for the first two.
- **`mxvalidate` exits 0 on an invalid file.** Read its text, or call `validate()`.
- **sRGB stays unconverted, without a warning**, if the root has no `colorspace` or the generator has no colour management system (`MAT-TEXTURE-COLORSPACE`). Working space `acescg` is refused.
- **Units are ignored without a unit system:** 50 cm came out as 50, not 0.5 m.
- **ESSL uniforms have no defaults.** Upload every value or the picture is black.
- **`rotate2d` turns clockwise** for positive degrees; its specification says counter-clockwise.
- A nested `fileprefix` replaces the outer one.
- `<UDIM>` file names are written unescaped: MaterialX rereads them, a strict XML parser fails.
- Floats keep six digits. Reading drops comments and upgrades 1.38 files to 1.39.

## Capability map
Tested: documents, `validate()`, ESSL output. Generated but not run: GLSL, Vulkan, WGSL, MSL, OSL, MDL, Slang. Untested: XInclude, looks, variants, `baketextures` (needs a display on Linux), `translateshader`, `mxdoc`. The wheel has no viewer.

## Install and doctor
```text
python3 -m venv output/venv
output/venv/bin/python -m pip install materialx==1.39.6
output/venv/bin/python -c "import MaterialX"
vcr doctor
```

## Smoke test
```text
cd examples/materialx-graph-check && ./run.sh
# expect: materialx-graph-check: OK
```
It also prints two KNOWN FAIL lines (C3, C5).

## Recipe
```python
import MaterialX as mx
import MaterialX.PyMaterialXGenShader as gs
from MaterialX.PyMaterialXGenGlsl import EsslShaderGenerator

lib = mx.createDocument()
mx.loadLibraries(mx.getDefaultDataLibraryFolders(), mx.getDefaultDataSearchPath(), lib)
doc = mx.createDocument()
mx.readFromXmlFile(doc, "brick.mtlx")
doc.setDataLibrary(lib)
ok, why = doc.validate()
assert ok and doc.hasColorSpace(), why

gen = EsslShaderGenerator.create()
gen.registerTypeDefs(doc)
cms = gs.DefaultColorManagementSystem.create(gen.getTarget())
cms.loadLibrary(lib)
gen.setColorManagementSystem(cms)
ctx = gs.GenContext(gen)
ctx.registerSourceCodeSearchPath(mx.getDefaultDataSearchPath())
for item in gs.findRenderableElements(doc):
    shader = gen.generate(mx.createValidName(item.getNamePath()), item, ctx)
    code = shader.getSourceCode(gs.PIXEL_STAGE)
```
`graph_check.py` in the example has the unit system (`generate`), uniform values (`uniforms`) and checks for what `validate()` misses (`preflight`). Upload textures bottom row first.

## Troubleshooting
- `Could not find a nodedef for node`: misspelt node or input, or no library.
- `Unsupported color space transform`: use a specification name such as `srgb_rec709_scene`.
- `Invalid MDL shader name`: `shader` is reserved.

## Official docs
- [Specification](https://github.com/AcademySoftwareFoundation/MaterialX/tree/v1.39.6/documents/Specification)
- [Developer guide](https://github.com/AcademySoftwareFoundation/MaterialX/tree/v1.39.6/documents/DeveloperGuide)
