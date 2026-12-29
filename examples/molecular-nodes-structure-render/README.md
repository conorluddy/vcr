# A structure file as a still and a turntable with Molecular Nodes

## Intent and scope

- **Claim:** Molecular Nodes 520.3.0 turns a protein structure file from the project's own folder into a styled still and a short turntable, from a Python script with no window and no network.
- **Not covered:** a GPU, macOS, EEVEE pictures, surfaces, density maps, molecular-dynamics files, oxDNA, assemblies, annotations, real PDB entries, large structures, the Blender extension's panels, picture quality at delivery size.
- **Licences** (read from the installed packages, 2026-12-29): **Molecular Nodes is GPL-3.0-or-later, and so are nodebpy (which it needs) and Blender's `bpy` (GPL-3.0).** A script that imports them and is distributed falls under those terms; whether a rendered picture carries any obligation is a separate question for a person to judge. LGPL: MDAnalysis (3.0 or later), GridDataFormats (3.0 or later), biotraj (2.1). MPL-2.0: certifi, part of tqdm. databpy ships no licence file and names no licence in its metadata. Cython ships no licence file (metadata: Apache-2.0). The rest are MIT, BSD, Apache, PSF or similar. The SciPy and MDAnalysis wheels bundle GCC runtime libraries (GPL with the runtime exception; libquadmath LGPL). The bundled Inter font comes without a licence file.
- **Environment:** Linux x86_64 cloud VM without a GPU, Python 3.13 venv in `output/venv` (1.6 GB), Cycles on the CPU.
- **Input:** written by `structure.py` from bond lengths, angles and torsions (textbook values, typed from memory). No third-party data. Chain A is a 14-residue helix, chain B a 7-residue strand, chain C a four-atom ligand, a calcium ion and a water: 112 atoms, 107 bonds, 7 elements, 2 models. In model 2 only chain B moves.
- **Side effects:** writes only the ignored `output/`. `HOME` points there, because `Canvas()` installs a Blender template in the user's configuration folder.

## Plan, before running

Short probes came before this plan: they loaded the files and printed atom counts, positions and secondary structure, but rendered nothing. `render.py` is the only file that uses the tool. `judge.py` imports neither it nor Blender: it reads the PDB columns itself and has its own camera maths.

1. **Atoms:** from both PDB and mmCIF, every atom is at file position / 10 within 0.0001 units, axes in file order; elements, chains and secondary structure as written; with `CONECT` the PDB's bonds are exactly the 107 of the chemistry. Both models are there.
2. **Places in the picture:** with every atom a small flat disc in its own colour, at three moments (frames 1 and 8 of the turn, and model 2), each unobstructed disc's centre is within 0.5 px of the judge's own projection at 960 x 540, and at least 90 of 112 atoms can be judged.
3. **Chain colours:** in a flat cartoon with view transform Standard, the hex colours given for chains A and B come out within 2 levels, and at least 97% of each colour's pixels are nearest to an atom of that chain.
4. **Turntable:** 24 PNG frames of 320 x 180, all different, nothing touching the edge; `animation()` writes an MP4 with 24 frames at that size and 24 fps.
5. **Repeats:** a second process rendering the frames in reverse order gives the same pixels for all 24; a third rendering only frame 17 gives the same frame 17; the still repeats.
6. **Offline:** proxies point at a dead port and an audit hook records no connection attempt while loading and rendering.
7. **Control:** the picture made from the file with x and y exchanged must fail check 2, and its positions must fail check 1.
8. **Silent failures, recorded as facts:** altlocs, missing `CONECT`, hydrogens, coordinates in nanometres, a helix id that is not `HELX...`, wrong style, colour and selection names, a selection that matches nothing, model numbering, two snapshots in a row, the default colour transform, `look_at` on every frame, `fetch` without a network, EEVEE without a GPU, and exit codes of failed renders.

Run `./run.sh --record`, open `output/contact.png`, then `./run.sh`, which must print OK.

## Observation, after running

**Pass**, 2026-12-29, on `vm`: molecularnodes 520.3.0, bpy 5.2.6, Python 3.13, Linux x86_64 without a GPU. Measurements are in `output/measured.json`.

- **Atoms:** worst position error 0.0000001 units in both formats and both models. One Blender unit is 10 angstrom; the object sits at the origin with the file's axes.
- **Places:** 104, 106 and 104 of 112 discs judged; worst 0.44, 0.39 and 0.47 px, mean 0.17 px or less.
- **Colours:** every sampled pixel of both chain colours is nearest to an atom of its own chain.
- **Turntable:** 12 PNGs and a 12-frame H.264 file, 256 x 144. **Repeats:** all pixels the same in reverse order, for frame 9 alone and for the still.
- **Offline:** no connection attempt outside `fetch`, which failed with `ProxyError`.
- **Control:** with x and y exchanged, all 104 judged discs are more than 0.5 px off, and positions are off by up to 1.4 units.

Silent failures found:

- **Without a GPU the first render aborts the process** (exit code 134, "Couldn't open libEGL.so.1"), even with Cycles on the CPU. `Canvas()` loads a compositor set to the GPU. EEVEE, the default engine, aborts the same way. A machine with a GPU or a software EGL was not tried.
- **That compositor puts one black pixel in the middle of every picture**: its annotation overlay is an opaque 1 x 1 image when there are no annotations. `scene.render.use_compositing = False` cures both.
- **A second `Canvas()` keeps the molecules of the first.** Name the template, or call `clear()`.
- **Scene frame 1 shows model 2** of a file with several models, because models count from 0. The first snapshot after loading shows model 1, and later ones model 2.
- **A misspelt selection styles every atom**, though its warning says nothing will be displayed. A valid one that matches nothing draws nothing, without a warning.
- **mmCIF helices are recognised by an id containing `HELX`**, not by `conf_type_id`. With the id `H1` all 71 helix atoms are drawn as loop, without a warning.
- **Ligand bonds** need `CONECT`: without it, and in this mmCIF, 3 of 107 bonds are missing without a warning.
- **Altlocs:** the first is kept (occupancy 0.30) and not the likelier one (0.70), without a warning.
- **Hydrogens** are never added; one with a non-standard name is loaded but not bonded.
- **Coordinates in nanometres** load ten times too small, without a warning.
- **No HELIX or SHEET records:** the tool works them out, here 61 of 71 helix atoms and 20 of 35 strand atoms.
- **The default colour transform (AgX)** turns `#2F6FDE` into about `#3D7BC1`.
- **`look_at` on every frame** moves the camera: distance 5.4 to 6.1 units over one turn.
- A wrong style, option or file is an exception, and a render without a camera or into a missing folder ends with exit code 1.

Changed after the first run, with reasons:

- The first render aborted before any picture existed. The compositor was moved to the CPU, and later switched off when its black pixel was found.
- The plan's 24 frames of 320 x 180 with denoising had taken over 170 s on a busy machine and were never judged. Now 12 frames of 256 x 144 without denoising, frame 9 alone in place of 17, and moments 1 and 5 in place of 1 and 8 (frame 8 of 24 is not one of the 12).
- The first judged run failed checks 2, 4 and 5. Checks 4 and 5 failed because the second `Canvas()` in one process kept the earlier molecule. Check 2 failed because one disc's grey was also the colour of another disc's soft edge, and because only 88 discs could be judged at the second moment (90 needed). The palette was changed and the discs made smaller, from 0.18 to 0.12 of the atom radius; the limits stayed.
- The second run failed check 2 for model 2: an atom was outside the picture, since the camera had been fitted to model 1 only.
- Added: the check of the picture's middle pixel, and the molecule count after a second `Canvas()`.

The margin on check 2 is thin (0.47 of 0.5 px): the discs are about 3 px in radius and only their full-colour pixels are counted.

Inspected `output/contact.png` and `output/still.png`: a blue helix ribbon and an orange arrow turn together at one size, with a green calcium, a red water and a small ligand. In the flat picture the two colours are solid. Frames are grainy at 16 samples. In the still, the flat cut end of the helix has a **dark smudge**, which stays at 3200 px and with more samples: a shading fault of the cartoon at the chain's end.

`run.sh` took 90 to 110 s with three times more work queued on the machine than it has cores (about two minutes of processor time); an idle machine was not available. The first run also installs, which took about 75 s more. Without a GPU, two of the four runs that are meant to fail also print "Aborted" lines.

The exit codes for the GPU cases go to `output/measured.json`, since another machine may differ.
