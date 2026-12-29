# Assimp conversion check

## Intent and scope

- Tool: `assimp` CLI, tag v6.0.6 (commit a79ff6bbce54d3e01186a918dc6374ed55317426), built from the GitHub source archive with only the OBJ, Collada, FBX, 3DS and PLY importers and the glTF exporter.
- Job and claim: `assimp export model.<obj|dae|fbx|3ds|ply> model.glb`, with no other flags, gives a GLB that a three.js scene can use as it is: right size in metres, Y-up, surfaces, normals, UVs, material colours, names, animation and skin intact, and a failure exit code when it cannot.
- Not covered: binary FBX, real exported files from any application, macOS, morph targets, cameras, lights, PBR materials, normal maps, multiple skins or takes, large files, speed, the other formats and verbs.
- Licence, read from the archive on 2026-12-29: BSD-3-Clause (`LICENSE`), with bundled libraries listed under Observation.
- Input: `make-inputs.ts` writes every model as text or bytes from numbers in that file. Nothing is downloaded but the source archive and npm packages.
- Side effects: everything goes to ignored `output/`. The first run downloads 153 MB and compiles.

## Plan, before running

One prop, written natively in each format, so the truth is known. In glTF terms (metres, Y-up): `Base`, a box from (0.5,0,0.25) to (0.7,0.3,0.35) with a four-colour texture; `Lid`, a child of Base, a box from (0.5,0.3,0.25) to (0.7,0.34,0.35) in sRGB colour (0.8,0.4,0.2); `Wing`, a box mirrored by a scale of -1 on X, from (0.3,0.1,0.25) to (0.4,0.2,0.4). DAE and FBX are in centimetres, Z-up; the lid turns about its corner through 0, 60 and 90 degrees at 0, 0.5 and 2 s. OBJ and PLY are in metres, Y-up. 3DS is in metres, Z-up. `arm` is a skinned two-bone column whose elbow turns 90 degrees in 1 s (DAE in metres, FBX in centimetres).

The judges are three.js 0.186.1's `GLTFLoader` in Chromium (what the production would use), Khronos `gltf-validator`, and hand-written expected numbers in `check.ts`. three.js's own OBJ, Collada, FBX, 3DS and PLY loaders read the same inputs, to show that the inputs are well formed.

Checks, all with the plain command:

1. Every input converts with exit 0 and the validator reports no errors.
2. World bounds match the truth within 0.1 mm, per format. (The source suggests FBX stays in centimetres; the check stays.)
3. Triangle count, surface area and outward-facing winding match, the mirrored part included.
4. On the front face of Base each corner samples the right texture colour, and the GLB is self-contained.
5. Normals are unit length and agree with the faces.
6. Colours mean the same as the source: sRGB 0.8, 0.4, 0.2 is linear 0.604, 0.133, 0.033 in glTF. Material colours for OBJ, DAE, FBX and 3DS, vertex colours for PLY.
7. Part names are kept, and Lid stays a child of Base (DAE, FBX).
8. Animation lasts 2 s, and the lid's far corner is where 30 and 75 degrees put it at 0.25 s and 1.25 s.
9. Skin: at 1 s the elbow and top vertices match hand-computed linear blending. A vertex with five influences ends with weights that add up to 1.
10. A missing, empty, garbage or truncated file, and an output folder that does not exist, give a non-zero exit and no GLB.
11. A node placed at exactly (1,1,1) in an animated file stays there (the exporter source tests translation against ones instead of zeros).
12. `-gs`, the flag for real-world scale, brings an FBX to metres, both when its unit is the centimetre and when it is the metre.

Recorded without a verdict: what `-fglb` writes, and what happens with a missing MTL or texture.

The checker must fail on wrong inputs: it is also given an OBJ with the V coordinate flipped, and must reject it on check 4 and nothing else in checks 2, 3 and 5.

A failed check stays as KNOWN FAIL and the result is partial. Stop if the archive hash or the version differs.

## Observation, after running

- Run on 2026-12-29, Linux x86_64, host `vm`: CMake 3.28.3, g++ 13.3.0, Node 22.24.0, Chromium 159.0.8154.112, gltf-validator 2.0.0-dev.3.10. `./run.sh --record`, then `./run.sh` from an empty `output/`.
- **Partial.** Checks 1, 3, 4 (texels), 5, 7, 8 and 12 pass, as do 9 for two-bone skins and 10 for six of seven cases. These fail and stay as KNOWN FAIL:
  - **2, FBX size.** The GLB holds file units: the 0.34 m prop came out 34 m tall. OBJ, DAE, 3DS and PLY are right. Z-up was corrected in DAE, FBX and 3DS. With `-gs` both FBX files land in metres.
  - **4, self-contained.** All four textured formats write the texture's relative path into the GLB (`textures\quad.png` from the FBX, backslash kept). It loads only while the folder sits beside the GLB.
  - **6, colour.** Every format copies the source's 0.8 0.4 0.2 unconverted into fields that glTF defines as linear, so solid colours and PLY vertex colours render too light. three.js's own OBJ, Collada, FBX and PLY loaders decode the same files to 0.604 0.133 0.033; its 3DS loader does not. Reading the loaded colour as sRGB in three.js restores it (recorded). Reading the source values as sRGB is this fixture's assumption, and three.js shares it for four of the five formats.
  - **9, five influences.** Only the four largest weights are written and they add up to 0.9. The validator flags the four vertices; GLTFLoader normalises them on load. `-lbw` gives a clean file.
  - **10, truncated OBJ.** Exit 0 and a GLB with 12 of 36 triangles. Missing, empty, garbage and truncated DAE and FBX give exit 10; a missing output folder gives exit 11.
  - **11.** The node at (1,1,1) moved to the origin, with exit 0. The exporter compares translation with (1,1,1) to decide whether it can be left out, and does so only when the file has an animation.
- Recorded without a verdict: `-fglb` writes glTF 1.0, which GLTFLoader refuses; no flag or `-fglb2` writes 2.0. A missing MTL gives exit 0 and grey 0.6 everywhere. A missing texture gives exit 0 and a broken link. Metal, glass and other settings were not in the inputs, yet each GLB declares `KHR_materials_volume` and `KHR_materials_ior`.
- Wrong input: the OBJ with V flipped kept its bounds, surface and normals and failed only the texel check (red green yellow blue).
- Picture (`output/sheet.png`, t = 0.5 s): the source through three.js's own loader on top, the assimp GLB below. Shapes, lid angle, texture quadrants and the bent arm match in each column. The orange parts are brown-orange on top and pale peach below. The plain FBX cell is empty: the camera is inside a prop 100 times too big. The top row's FBX size and 3DS up axis are corrected by the page, not by three.js.
- Changed after the first run, all in the fixture: the validator was given a way to read the texture (without it check 1 failed on four props with IO_ERROR); the DAE writer had scaled some normals and positions to zero; the 3DS gained smoothing groups and the keyframer names that exporters write (without them assimp smooths the box's normals and calls the parts `3DSMesh_0`); the FBX gained tab indentation, which three.js's text parser needs. No threshold changed.
- `assimp version` prints only `6.0`, so the archive hash identifies the release. The CLI does not link without the ASSBIN and ASSXML exporters, so those are built too.
- The download and compile took about two minutes with two jobs; a run after that takes about six seconds.
- Licences in the archive: BSD-3-Clause for assimp; zlib, minizip (zlib), pugixml, OpenDDL parser, Open3DGC and RapidJSON (MIT), clipper and utf8cpp (BSL-1.0), poly2tri (BSD), earcut (ISC), stb (public domain or MIT). No GPL or LGPL code is compiled; one unused zlib Ada binding mentions the GPL. gltf-validator is Apache-2.0.
