# Molecule stills and a fixed-canvas turn with xyzrender

## Intent and scope

- **Claim:** xyzrender turns molecule coordinates into a clean SVG or PNG still, and the same molecule can be turned as a frame sequence with a fixed canvas and scale.
- **Not covered:** proteins, crystals, surfaces and orbitals, CIF, PDB, cube and quantum-chemistry files, SMILES input, trajectories, the quality of the built-in GIF, PDF and TIFF, a finished movie, macOS.
- **Licences** (read from the installed wheels, 2026-12-28): [xyzrender](https://github.com/aligfellow/xyzrender) 0.4.1, xyzgraph 1.7.3 and graphRC 1.3.8, MIT, same author. **CairoSVG 2.9.1 is LGPL-3.0**; xyzrender uses it for PDF, and for PNG only when resvg_py is missing. NumPy, SciPy, networkx, cclib, cairocffi, cssselect2, tinycss2, webencodings, pycparser: BSD-3-Clause. resvg_py, pyparsing: MIT. cffi: MIT No Attribution. packaging: Apache-2.0 or BSD. defusedxml: PSF. Pillow: its own permissive licence. periodictable: public domain with BSD-style parts. The NumPy and SciPy wheels bundle GCC's runtime (GPL-3.0 with the runtime exception) and libquadmath (LGPL-2.1-or-later). The RDKit wheel ships only the packager's MIT licence, with none for RDKit itself or the Boost libraries inside it.
- **Pinned one release back:** resvg_py 0.5.0 and NumPy 2.5.5, because 0.6.0 (2026-12-24) and 2.6.0 (2026-12-28) were under a week old.
- **Environment:** Linux x86_64 cloud VM, Python 3.12 venv in `output/venv`, Chromium through Playwright.
- **Input:** `caffeine.xyz` was generated for this fixture with RDKit from a SMILES string (see its second line). The other molecules are ideal geometry written in `molecules.py` from textbook bond lengths. No downloaded data.
- **Side effects:** writes only the ignored `output/` in this directory.

## Plan, before running

Short probes came before this plan, to learn the SVG's structure and which inputs raise errors. Tolerances were fixed before the judge first ran.

`render.py` is the only file that uses xyzrender. `judge.py` does not import it: it has its own rotation, projection, colour table and bond lists. The convention it holds the tool to is x right, y up, z towards the viewer, positive angles anticlockwise seen from the axis tip.

1. **Places:** in 24 frames of caffeine (all 24 atoms) and 24 of CHFClBr, tilted then turned by 15 degrees a frame, every atom's circle is within 0.06 px of the judge's own projection (the SVG rounds to 0.1 px).
2. **Fixed canvas and scale:** with `fixed_span` and `fixed_center`, canvas size and each atom's radius are the same in all frames, and nothing touches the edge.
3. **The plain loop:** the same turn without those settings; the canvas and radius are expected to change.
4. **Colours and depth:** in the PNG, flat style without fog, each atom's centre shows its element's colour (the Jmol table for all but carbon, which the default preset makes grey) wherever nothing nearer covers it. Where discs of different elements overlap, the nearer one's colour shows.
5. **Bonds:** pairs and line counts read from the SVG lines against hand-written lists: caffeine, benzene, water, ethene, HCN, carbon dioxide, nitrogen.
6. **Controls:** a mirrored molecule, a reversed angle and a reversed depth order must each fail checks 1 or 4.
7. **Command line:** three frames made with `--config`, `--no-orient` and `--rot` match the Python ones.
8. **Repeatability and offline:** a second process with another hash seed gives the same PNG bytes, and the same SVG once its random ids are renamed. No Python socket is opened.
9. **Other renderers:** the same SVGs in resvg-py, sharp and Chromium: mean difference under 1% of full range and under 1% of pixels off by more than 64 levels, for the default style, blur, and labels.
10. **Second format:** the same benzene as SDF gives the same picture as XYZ.
11. **Traps, recorded as facts:** auto-orientation, hidden hydrogens, wrong units and `--bohr`, unknown elements, several frames in a file, a wrong atom count, missing hydrogens, stretched bonds, overlapping atoms, wrong bonds in an SDF, a span that is too small, non-GIF animation output, and the PNG's size.

Run `./run.sh --record`, open `output/contact.png`, then `./run.sh`, which must print OK.

## Observation, after running

**Pass**, 2026-12-28, on `vm`: xyzrender 0.4.1, Python 3.12, Chromium 159.0.8154.112, Linux x86_64. Measurements are in `output/measured.json`.

- **Places:** the worst error over 48 flat frames is 0.050 px along either axis, which is the SVG's own rounding. The default look, hydrogens hidden, gives the same.
- **Fixed canvas and scale:** 800 x 800 in all 24 frames, radius change 0. **The plain loop** gave 12 canvas sizes (477 to 800 wide, 681 to 800 high) and a scale that varied by a factor of 1.18.
- **Colours and depth:** none wrong at 580 atom centres and 459 overlap points.
- **Bonds:** all eight molecules as listed.
- **Controls:** the mirrored molecule and the reversed angle no longer match the circles; with the depth order reversed all 154 overlap points of CHFClBr are wrong.
- **Command line, repeats:** the three frames are the same, and so is a second process. Raw SVG text never repeats, since gradient ids are random. No Python socket was opened; by hand, the command line also gave the same frame in a network namespace with no routes.
- **Other renderers:** mean difference at most 0.14% and at most 0.005% of pixels off by more than 64 levels.
- **SDF** gives the same places and bonds as XYZ. Its bond block is trusted.

Traps found:

- `--bohr` and `bohr=True` do nothing for an XYZ file. Without conversion the atoms float with no bonds, and the only sign is a warning about charge.
- Benzene without its hydrogens gets three triple bonds, with no warning at all. Two carbons 1.95 apart get a triple bond, with a charge warning.
- Only the first frame or record of a file is drawn, and a header count that is too low drops atoms, both without a warning.
- Auto-orientation is on by default. It overrides the view even in a fixed canvas, and coordinates turned by 40 degrees come out as the same view after a half turn.
- Hydrogens on carbon are hidden: 14 of caffeine's 24 atoms are drawn.
- A span that is too small cuts atoms off without a warning.
- `cl`, `CL`, `D` and `O1` are errors, not guesses. Animation output other than `.gif` is refused.
- `output="x.png"` renders at 300 dpi: an 800 canvas becomes 2500 x 2500.
- Fog is scaled to each frame's own depth, so the palest outline moved between 43 and 178 of 255 during the turn.
- Nitrate gets one double and two single bonds, a valid drawing but not the averaged one.

Changed after the first run, with reasons:

- Places were judged by straight-line distance, limit 0.06 px, and caffeine failed at 0.063. Rounding x and y to 0.1 allows 0.071 in that measure, so the limit was wrong. Each axis is now judged alone, limit 0.051.
- The bond reader looked for lines within 40 px of the axis and lost the outer lines of triple bonds. The limit is now 0.3 angstrom.
- The turned-coordinates trap now also tries half turns, since the first run said only "different".
- Added: the default look's places, and a transparent background (corner alpha 0, atom alpha 255).

The caffeine bond list was written from the structure formula, but after a probe had shown xyzrender's own answer.

Inspected `output/contact.png`: in the top row caffeine turns in place at one size, far atoms fade, and near atoms cover far ones. In the second row the same turn swells and changes shape. The space-filling, tube and skeletal styles are clean; tube draws every bond as a single stick. The failure tiles show loose atoms, triple-bonded benzene and clipped oxygens. In the label tile, labels of far atoms print over near ones when the molecule is edge-on.
