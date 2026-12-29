"""Write the fixture's own structure files from formulas. Uses NumPy only, nothing from the tool.

Chain A: a 14-residue ideal alpha helix. Chain B: a 7-residue extended strand. Chain C: a four-atom ligand
(C, O, P, Cl), a calcium ion and a water. Two models: in the second, chain B is moved by SHIFT.
Backbones are built atom by atom from bond lengths, bond angles and torsions, so all of them are known.
"""

import sys
from pathlib import Path

import numpy as np

LENGTH = {"N-CA": 1.458, "CA-C": 1.525, "C-N": 1.329, "C-O": 1.231, "CA-CB": 1.530, "CB-SG": 1.808}
SHIFT = np.array([0.0, 6.0, 2.0])
LIGAND = [("C1", "C", (0, 0, 0)), ("O1", "O", (1.43, 0, 0)), ("P1", "P", (-0.60, 1.74, 0)), ("CL1", "Cl", (-0.55, -0.80, 1.48))]
LIGAND_BONDS = [("C1", "O1"), ("C1", "P1"), ("C1", "CL1")]


def place(a, b, c, length, angle, torsion):
    """The point `length` from c, with angle b-c-d and torsion a-b-c-d in degrees."""
    angle, torsion = np.radians([angle, torsion])
    bc = (c - b) / np.linalg.norm(c - b)
    n = np.cross(b - a, bc)
    n /= np.linalg.norm(n)
    m = np.cross(n, bc)
    return c + length * (-np.cos(angle) * bc + np.sin(angle) * (np.cos(torsion) * m + np.sin(torsion) * n))


def peptide(names, phi, psi):
    """Atoms of a peptide as (residue number, residue name, atom name, element, position)."""
    n = np.zeros(3)
    ca = np.array([LENGTH["N-CA"], 0, 0])
    c = ca + LENGTH["CA-C"] * np.array([-np.cos(np.radians(111)), np.sin(np.radians(111)), 0])
    atoms = []
    for number, name in enumerate(names, 1):
        following = place(n, ca, c, LENGTH["C-N"], 116.6, psi)
        atoms.append((number, name, "N", "N", n))
        atoms.append((number, name, "CA", "C", ca))
        atoms.append((number, name, "C", "C", c))
        atoms.append((number, name, "O", "O", place(n, ca, c, LENGTH["C-O"], 120.4, psi + 180)))
        cb = place(c, n, ca, LENGTH["CA-CB"], 110.5, phi - 122.6)
        atoms.append((number, name, "CB", "C", cb))
        if name == "CYS":
            atoms.append((number, name, "SG", "S", place(n, ca, cb, LENGTH["CB-SG"], 113.8, -62)))
        n2 = following
        ca2 = place(ca, c, n2, LENGTH["N-CA"], 121.7, 180)
        n, ca, c = n2, ca2, place(c, n2, ca2, LENGTH["CA-C"], 111, phi)
    return atoms


def along(atoms, axis, centre):
    """Turn the longest direction of `atoms` to `axis` and move their mean to `centre`."""
    points = np.array([a[4] for a in atoms])
    points -= points.mean(axis=0)
    u = np.linalg.svd(points, full_matrices=False)[2]
    if np.linalg.det(u) < 0:
        u[2] *= -1
    w = np.asarray(axis, float) / np.linalg.norm(axis)
    side = np.cross(w, [0.3, 1.0, 0.2])
    side /= np.linalg.norm(side)
    points = points @ u.T @ np.array([w, side, np.cross(w, side)]) + centre
    return [(*a[:4], p) for a, p in zip(atoms, points)]


def build():
    """Every atom of model 1: dicts with the fields both file formats need."""
    helix = ["ALA"] * 14
    helix[7] = "CYS"
    chains = [
        ("A", False, along(peptide(helix, -57, -47), (0.25, 0.1, 1), (0, 0, 0))),
        ("B", False, along(peptide(["ALA"] * 7, -120, 130), (-0.2, 0.3, 1), (11, 3, 1))),
    ]
    spot = np.array([5.5, -7.0, 4.0])
    others = [(1, "UNL", n, e, spot + p) for n, e, p in LIGAND]
    others.append((2, "CA", "CA", "Ca", np.array([-8.0, 5.0, -6.0])))
    others.append((3, "HOH", "O", "O", np.array([-6.0, -7.0, 8.0])))
    chains.append(("C", True, others))
    out = []
    for chain, hetero, atoms in chains:
        for number, residue, name, element, p in atoms:
            out.append(dict(serial=len(out) + 1, chain=chain, hetero=hetero, resid=number, resname=residue, name=name, element=element, xyz=np.round(p, 3)))
    return out


def model(atoms, which):
    return [{**a, "xyz": a["xyz"] + (SHIFT if which == 2 and a["chain"] == "B" else 0)} for a in atoms]


def bonds(atoms):
    """Bonded pairs of 0-based atom numbers, from the chemistry and not from distances."""
    at = {(a["chain"], a["resid"], a["name"]): i for i, a in enumerate(atoms)}
    pairs = set()
    for (chain, number, name), i in at.items():
        if chain == "C":
            continue
        for first, second in (("N", "CA"), ("CA", "C"), ("C", "O"), ("CA", "CB"), ("CB", "SG")):
            if name == first and (chain, number, second) in at:
                pairs.add((i, at[chain, number, second]))
        if name == "C" and (chain, number + 1, "N") in at:
            pairs.add((i, at[chain, number + 1, "N"]))
    pairs |= {(at["C", 1, a], at["C", 1, b]) for a, b in LIGAND_BONDS}
    return {tuple(sorted(p)) for p in pairs}


def codes(count):
    """Distinct sRGB colours whose brightest channel is 255, so a darkened edge of one disc never looks like another."""
    steps = [3 + 36 * k for k in range(8)]
    return [(x, y, z) for x in steps for y in steps for z in steps if max(x, y, z) == 255][::-1][:count]


def pdb_line(a, altloc=" ", occupancy=1.0):
    name = a["name"] if len(a["name"]) == 4 or len(a["element"]) == 2 else " " + a["name"]
    x, y, z = a["xyz"]
    return (
        f"{'HETATM' if a['hetero'] else 'ATOM  '}{a['serial']:5d} {name:<4s}{altloc}{a['resname']:>3s} {a['chain']}{a['resid']:4d}    "
        f"{x:8.3f}{y:8.3f}{z:8.3f}{occupancy:6.2f}{10.0:6.2f}          {a['element'].upper():>2s}"
    )


def pdb(atoms, models=(1, 2), helix=True, conect=True):
    lines = ["HEADER    VCR FIXTURE, WRITTEN BY FORMULA"]
    if helix:
        lines.append("HELIX    1   1 ALA A    1  ALA A   14  1                                  14")
        lines.append("SHEET    1   A 1 ALA B   1  ALA B   7  0")
    for which in models:
        lines.append(f"MODEL     {which:4d}")
        lines += [pdb_line(a) for a in model(atoms, which)]
        lines.append("ENDMDL")
    if conect:
        at = {a["name"]: a["serial"] for a in atoms if a["resname"] == "UNL"}
        lines.append(f"CONECT{at['C1']:5d}" + "".join(f"{at[b]:5d}" for _, b in LIGAND_BONDS))
    return "\n".join([*lines, "END", ""])


def cif(atoms, models=(1, 2), helix_id="HELX_P1"):
    out = ["data_FIXTURE", "#", "loop_", "_entity.id", "_entity.type", "_entity.pdbx_description",
           "1 polymer helix", "2 polymer strand", "3 non-polymer ligand", "4 non-polymer calcium", "5 water water", "#"]
    out += ["loop_", *(f"_struct_conf.{k}" for k in ("conf_type_id", "id", "beg_label_asym_id", "beg_label_seq_id", "end_label_asym_id", "end_label_seq_id",
            "beg_auth_asym_id", "beg_auth_seq_id", "end_auth_asym_id", "end_auth_seq_id")), f"HELX_P {helix_id} A 1 A 14 A 1 A 14", "#"]
    out += ["loop_", *(f"_struct_sheet_range.{k}" for k in ("sheet_id", "id", "beg_label_asym_id", "beg_label_seq_id", "end_label_asym_id", "end_label_seq_id",
            "beg_auth_asym_id", "beg_auth_seq_id", "end_auth_asym_id", "end_auth_seq_id")), "S1 1 B 1 B 7 B 1 B 7", "#"]
    keys = ("group_PDB id type_symbol label_atom_id label_alt_id label_comp_id label_asym_id label_entity_id label_seq_id pdbx_PDB_ins_code "
            "Cartn_x Cartn_y Cartn_z occupancy B_iso_or_equiv auth_seq_id auth_comp_id auth_asym_id auth_atom_id pdbx_PDB_model_num").split()
    out += ["loop_", *(f"_atom_site.{k}" for k in keys)]
    for which in models:
        for a in model(atoms, which):
            entity = {"A": 1, "B": 2}.get(a["chain"], a["resid"] + 2)
            x, y, z = a["xyz"]
            out.append(f"{'HETATM' if a['hetero'] else 'ATOM'} {a['serial']} {a['element'].upper()} {a['name']} . {a['resname']} {'ABCDE'[entity - 1]} {entity} "
                       f"{'.' if a['hetero'] else a['resid']} ? {x:.3f} {y:.3f} {z:.3f} 1.00 10.00 {a['resid']} {a['resname']} {a['chain']} {a['name']} {which}")
    return "\n".join([*out, "#", ""])


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    folder.mkdir(parents=True, exist_ok=True)
    atoms = build()
    (folder / "fixture.pdb").write_text(pdb(atoms))
    (folder / "fixture.cif").write_text(cif(atoms))
    # Broken or awkward variants, for the silent-failure checks
    (folder / "bare.pdb").write_text(pdb(atoms, (1,), helix=False, conect=False))
    (folder / "helix-named-h1.cif").write_text(cif(atoms, (1,), "H1"))
    cb = next(i for i, a in enumerate(atoms) if a["chain"] == "A" and a["resid"] == 3 and a["name"] == "CB")
    lines = pdb(atoms, (1,)).splitlines()
    at = lines.index(pdb_line(atoms[cb]))
    second = {**atoms[cb], "xyz": atoms[cb]["xyz"] + [0, 0, 1.2]}
    lines[at : at + 1] = [pdb_line(atoms[cb], "A", 0.30), pdb_line(second, "B", 0.70)]
    (folder / "altloc.pdb").write_text("\n".join(lines) + "\n")
    n5 = next(a for a in atoms if a["chain"] == "A" and a["resid"] == 5 and a["name"] == "N")
    extra = [{**n5, "serial": 900 + k, "name": name, "element": "H", "xyz": n5["xyz"] + 1.01 * np.array(d)} for k, (name, d) in enumerate([("H", (0.6, 0.8, 0)), ("HX", (-0.8, 0.6, 0))])]
    end = 1 + max(i for i, a in enumerate(atoms) if a["chain"] == "A" and a["resid"] == 5)
    (folder / "hydrogens.pdb").write_text(pdb(atoms[:end] + extra + atoms[end:], (1,)))
    small = [{**a, "xyz": a["xyz"] / 10} for a in atoms]
    (folder / "nanometres.pdb").write_text(pdb(small, (1,)))
    (folder / "trace.pdb").write_text(pdb([a for a in atoms if a["name"] == "CA" and a["chain"] != "C"], (1,), conect=False))
    (folder / "broken.pdb").write_text("this is not a structure\n")
    wrong = [{**a, "xyz": a["xyz"][[1, 0, 2]]} for a in atoms]
    (folder / "swapped.pdb").write_text(pdb(wrong))  # x and y exchanged: the main check must reject it
