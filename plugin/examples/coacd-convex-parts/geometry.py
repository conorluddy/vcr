"""Geometry used to judge the parts. NumPy and SciPy only; CoACD is never imported here."""
import numpy as np
from scipy.spatial import ConvexHull

Mesh = tuple[np.ndarray, np.ndarray]


def volume(vertices: np.ndarray, faces: np.ndarray) -> float:
    a, b, c = (vertices[faces[:, k]] - vertices.mean(axis=0) for k in range(3))
    return float(np.einsum("ij,ij->i", a, np.cross(b, c)).sum() / 6)


def edges_closed(faces: np.ndarray) -> bool:
    """Every directed edge appears once and so does its reverse."""
    edges = [(int(t[k]), int(t[(k + 1) % 3])) for t in faces for k in range(3)]
    unique = set(edges)
    return len(unique) == len(edges) and all((b, a) in unique for a, b in unique)


def part_problem(part: Mesh, length: float) -> str | None:
    vertices, faces = part
    if not edges_closed(faces):
        return "open or inconsistent edges"
    size = volume(vertices, faces)
    if size <= 0:
        return "no positive volume"
    a, b, c = (vertices[faces[:, k]] for k in range(3))
    normals = np.cross(b - a, c - a)
    area = np.linalg.norm(normals, axis=1)
    keep = area > 1e-12 * length**2
    normals = normals[keep] / area[keep, None]
    outside = (vertices @ normals.T - np.einsum("ij,ij->i", normals, a[keep])).max()
    if outside > 1e-6 * length:
        return f"not convex: a vertex is {outside / length:.2g} L outside a face"
    if abs(ConvexHull(vertices).volume - size) > 1e-6 * length**3:
        return "volume differs from the hull of its points"
    return None


def planes(points: np.ndarray) -> np.ndarray:
    return ConvexHull(points).equations


def outside_distance(points: np.ndarray, hulls: list[np.ndarray]) -> np.ndarray:
    """Smallest over the hulls of the largest plane distance; at or below 0 means inside a part."""
    best = np.full(len(points), np.inf)
    for equations in hulls:
        best = np.minimum(best, (points @ equations[:, :3].T + equations[:, 3]).max(axis=1))
    return best


def surface_samples(vertices: np.ndarray, faces: np.ndarray, count: int, rng: np.random.Generator) -> np.ndarray:
    a, b, c = (vertices[faces[:, k]] for k in range(3))
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    chosen = rng.choice(len(faces), count, p=area / area.sum())
    u, v = rng.random((2, count, 1))
    flip = u + v > 1
    u, v = np.where(flip, 1 - u, u), np.where(flip, 1 - v, v)
    return a[chosen] + u * (b - a)[chosen] + v * (c - a)[chosen]


def surface_distance(points: np.ndarray, vertices: np.ndarray, faces: np.ndarray) -> np.ndarray:
    """Distance from each point to the nearest triangle (by brute force)."""
    a, b, c = (vertices[faces[:, k]] for k in range(3))
    best = np.full(len(points), np.inf)
    corners = (a, b, c)
    normal = np.cross(b - a, c - a)
    normal /= np.linalg.norm(normal, axis=1)[:, None]
    for start in range(0, len(points), 500):
        p = points[start : start + 500, None, :]
        nearest = np.full((p.shape[0], len(faces)), np.inf)
        over = np.ones_like(nearest, dtype=bool)
        for k in range(3):
            tail, edge = corners[k], corners[(k + 1) % 3] - corners[k]
            offset = p - tail
            along = np.clip((offset * edge).sum(-1) / (edge * edge).sum(-1), 0, 1)
            nearest = np.minimum(nearest, np.linalg.norm(offset - along[..., None] * edge, axis=-1))
            over &= (offset * np.cross(normal, edge)).sum(-1) >= 0
        height = np.abs(((p - a) * normal).sum(-1))
        best[start : start + 500] = np.where(over, height, nearest).min(axis=1)
    return best
