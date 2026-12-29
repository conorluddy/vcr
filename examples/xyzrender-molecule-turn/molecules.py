"""Molecules from ideal geometry in angstrom, and what chemistry says their bonds are. Does not use xyzrender."""
import math
from pathlib import Path

R3 = 1 / math.sqrt(3)


def ring(radius, symbol):
    return [(symbol, radius * math.cos(k * math.pi / 3), radius * math.sin(k * math.pi / 3), 0.0) for k in range(6)]


def read_xyz(path):
    rows = [line.split() for line in Path(path).read_text().splitlines()[2:]]
    return [(r[0], *map(float, r[1:4])) for r in rows]


ATOMS = {
    "caffeine": read_xyz("caffeine.xyz"),
    # One carbon with four different neighbours, so a mirror image is a different molecule.
    "CHFClBr": [("C", 0.0, 0.0, 0.0), ("H", 1.09 * R3, 1.09 * R3, 1.09 * R3), ("F", 1.36 * R3, -1.36 * R3, -1.36 * R3),
                ("Cl", -1.76 * R3, 1.76 * R3, -1.76 * R3), ("Br", -1.94 * R3, -1.94 * R3, 1.94 * R3)],
    "benzene": ring(1.397, "C") + ring(2.481, "H"),
    "water": [("O", 0.0, 0.0, 0.0), ("H", 0.7569, 0.5859, 0.0), ("H", -0.7569, 0.5859, 0.0)],
    "ethene": [("C", 0.6695, 0.0, 0.0), ("C", -0.6695, 0.0, 0.0), ("H", 1.2321, 0.9289, 0.0), ("H", 1.2321, -0.9289, 0.0),
               ("H", -1.2321, 0.9289, 0.0), ("H", -1.2321, -0.9289, 0.0)],
    "HCN": [("H", -1.065, 0.0, 0.0), ("C", 0.0, 0.0, 0.0), ("N", 1.156, 0.0, 0.0)],
    "carbon dioxide": [("O", -1.16, 0.0, 0.0), ("C", 0.0, 0.0, 0.0), ("O", 1.16, 0.0, 0.0)],
    "nitrogen": [("N", 0.0, 0.0, 0.0), ("N", 1.0977, 0.0, 0.0)],
}

# (atom, atom, order), numbered from 1. "a" is an aromatic ring bond, drawn as one solid and one dashed line.
# Caffeine is read off its structure formula: an aromatic five-ring fused to a six-ring with two C=O.
FIVE_RING = [(2, 3), (3, 4), (4, 5), (5, 6), (6, 2)]
SIX_RING = [(6, 7), (7, 9), (9, 10), (10, 12), (12, 5)]
BONDS = {
    "caffeine": [(7, 8, 2), (10, 11, 2), (1, 2, 1), (9, 14, 1), (12, 13, 1), (3, 18, 1)]
    + [(1, h, 1) for h in (15, 16, 17)] + [(13, h, 1) for h in (19, 20, 21)] + [(14, h, 1) for h in (22, 23, 24)]
    + [(a, b, "a") for a, b in FIVE_RING] + [(a, b, 1) for a, b in SIX_RING],
    "CHFClBr": [(1, k, 1) for k in (2, 3, 4, 5)],
    "benzene": [(k + 1, (k + 1) % 6 + 1, "a") for k in range(6)] + [(k + 1, k + 7, 1) for k in range(6)],
    "water": [(1, 2, 1), (1, 3, 1)],
    "ethene": [(1, 2, 2), (1, 3, 1), (1, 4, 1), (2, 5, 1), (2, 6, 1)],
    "HCN": [(1, 2, 1), (2, 3, 3)],
    "carbon dioxide": [(1, 2, 2), (2, 3, 2)],
    "nitrogen": [(1, 2, 3)],
}


def to_xyz(atoms, factor=1.0):
    rows = [f"{s} {x * factor:.6f} {y * factor:.6f} {z * factor:.6f}" for s, x, y, z in atoms]
    return "\n".join([str(len(atoms)), "", *rows]) + "\n"


def benzene_sdf(orders):
    rows = [f"{x:10.4f}{y:10.4f}{z:10.4f} {s:3} 0  0  0  0  0  0  0  0  0  0  0  0" for s, x, y, z in ATOMS["benzene"]]
    bonds = [f"{k + 1:3}{(k + 1) % 6 + 1:3}{o:3}  0" for k, o in enumerate(orders)] + [f"{k + 1:3}{k + 7:3}  1  0" for k in range(6)]
    return "\n".join(["benzene", "  fixture", "", " 12 12  0  0  0  0  0  0  0  0999 V2000", *rows, *bonds, "M  END", "$$$$", ""])
