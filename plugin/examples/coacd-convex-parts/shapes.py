"""Three concave meshes with inside tests that do not come from CoACD. Metres, z up, outward winding."""
from dataclasses import dataclass
from typing import Callable

import numpy as np

SIDES = 48
CUP_OUTER, CUP_INNER, CUP_HEIGHT, CUP_FLOOR = 0.5, 0.4, 1.0, 0.1
RING_RADIUS, TUBE_RADIUS, TUBE_SIDES = 0.5, 0.12, 24
# Polyhedral ring: every point this close to the tube centre line is inside the mesh too.
TUBE_CORE = 0.117
LETTER_DEPTH, LETTER_BASE, LETTER_HEIGHT = 0.3, 0.2, 0.8

Test = Callable[[np.ndarray], np.ndarray]


@dataclass
class Shape:
    name: str
    vertices: np.ndarray
    faces: np.ndarray
    solid: Test  # certainly inside the mesh
    gap: Test  # certainly outside the mesh, in the space a hull fills

    @property
    def length(self) -> float:
        return float(np.ptp(self.vertices, axis=0).max())


def revolve(profile: list[tuple[float, float]], sides: int) -> tuple[np.ndarray, np.ndarray]:
    """Closed profile of (radius, z); radius 0 becomes a single vertex."""
    vertices: list[tuple[float, float, float]] = []
    rows = []
    for radius, z in profile:
        start = len(vertices)
        if radius == 0:
            vertices.append((0.0, 0.0, z))
            rows.append([start] * sides)
            continue
        for k in range(sides):
            angle = 2 * np.pi * k / sides
            vertices.append((radius * np.cos(angle), radius * np.sin(angle), z))
        rows.append(list(range(start, start + sides)))
    faces = []
    for row, following in zip(rows, rows[1:] + rows[:1]):
        for k in range(sides):
            a, b, c, d = row[k], row[(k + 1) % sides], following[(k + 1) % sides], following[k]
            faces += [t for t in ((a, b, c), (a, c, d)) if len(set(t)) == 3]
    return np.array(vertices), np.array(faces, dtype=np.int32)


def polygon_radius(points: np.ndarray, sides: int) -> np.ndarray:
    """Corner radius of the regular polygon (corner on +x) through each point."""
    step = 2 * np.pi / sides
    angle = np.mod(np.arctan2(points[:, 1], points[:, 0]), step) - step / 2
    return np.hypot(points[:, 0], points[:, 1]) * np.cos(angle) / np.cos(step / 2)


def cup() -> Shape:
    profile = [(0.0, 0.0), (CUP_OUTER, 0.0), (CUP_OUTER, CUP_HEIGHT), (CUP_INNER, CUP_HEIGHT), (CUP_INNER, CUP_FLOOR), (0.0, CUP_FLOOR)]
    vertices, faces = revolve(profile, SIDES)

    def gap(p: np.ndarray) -> np.ndarray:
        return (polygon_radius(p, SIDES) < CUP_INNER) & (p[:, 2] > CUP_FLOOR) & (p[:, 2] < CUP_HEIGHT)

    def solid(p: np.ndarray) -> np.ndarray:
        return (polygon_radius(p, SIDES) < CUP_OUTER) & (p[:, 2] > 0) & (p[:, 2] < CUP_HEIGHT) & ~gap(p)

    return Shape("cup", vertices, faces, solid, gap)


def ring() -> Shape:
    angles = 2 * np.pi * np.arange(TUBE_SIDES) / TUBE_SIDES
    profile = [(RING_RADIUS + TUBE_RADIUS * np.cos(a), TUBE_RADIUS * np.sin(a)) for a in angles]
    vertices, faces = revolve(profile, SIDES)

    def from_tube(p: np.ndarray) -> np.ndarray:
        return np.hypot(np.hypot(p[:, 0], p[:, 1]) - RING_RADIUS, p[:, 2])

    def gap(p: np.ndarray) -> np.ndarray:
        return (np.hypot(p[:, 0], p[:, 1]) < RING_RADIUS) & (np.abs(p[:, 2]) < TUBE_RADIUS) & (from_tube(p) > TUBE_RADIUS)

    return Shape("ring", vertices, faces, lambda p: from_tube(p) < TUBE_CORE, gap)


def comb(name: str, xs: np.ndarray, zs: np.ndarray, depth: float) -> Shape:
    """A base with prongs standing on every other cell, built so that every edge is shared."""
    cells = len(xs) - 1
    filled = {(i, 0) for i in range(cells)} | {(i, 1) for i in range(0, cells, 2)}
    index: dict[tuple[int, int, int], int] = {}
    vertices: list[tuple[float, float, float]] = []

    def corner(i: int, side: int, k: int) -> int:
        if (i, side, k) not in index:
            index[(i, side, k)] = len(vertices)
            vertices.append((xs[i], side * depth, zs[k]))
        return index[(i, side, k)]

    faces: list[tuple[int, int, int]] = []

    def quad(a: int, b: int, c: int, d: int) -> None:
        faces.extend([(a, b, c), (a, c, d)])

    for i, k in sorted(filled):
        front, back = [[corner(i, s, k), corner(i + 1, s, k), corner(i + 1, s, k + 1), corner(i, s, k + 1)] for s in (0, 1)]
        quad(*front)
        quad(*back[::-1])
        neighbours = [(i, k - 1), (i + 1, k), (i, k + 1), (i - 1, k)]
        for edge, neighbour in enumerate(neighbours):
            if neighbour not in filled:
                following = (edge + 1) % 4
                quad(front[following], front[edge], back[edge], back[following])

    def box(p: np.ndarray) -> np.ndarray:
        return ((p > 0) & (p < (xs[-1], depth, zs[-1]))).all(axis=1)

    def gap(p: np.ndarray) -> np.ndarray:
        in_slot = np.any([(p[:, 0] > xs[i]) & (p[:, 0] < xs[i + 1]) for i in range(1, cells, 2)], axis=0)
        return box(p) & in_slot & (p[:, 2] > zs[1])

    return Shape(name, np.array(vertices), np.array(faces, dtype=np.int32), lambda p: box(p) & ~gap(p), gap)


def letter() -> Shape:
    """A letter E on its back, prongs up."""
    return comb("letter", np.linspace(0, 1, 6), np.array([0, LETTER_BASE, LETTER_HEIGHT]), LETTER_DEPTH)


def slotted_block(centre: float = 0.5) -> Shape:
    """A block with one slot, 4% of its length wide and 0.6 deep."""
    return comb("slotted block", np.array([0, centre - 0.02, centre + 0.02, 1]), np.array([0, LETTER_BASE, LETTER_HEIGHT]), 0.1)


def plate() -> Shape:
    """A flat plate 0.01 thick, standing on edge."""
    return comb("plate", np.array([0, 1.0]), np.array([0, 0.3, 0.6]), 0.01)


def all_shapes() -> list[Shape]:
    return [cup(), ring(), letter()]
