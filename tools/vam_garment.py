"""Read the static DAZMesh and normal DAZSkinWrap from VaM 1.0 VABs."""

from io import BytesIO
from math import isfinite
from struct import Struct


def read_mesh(data: bytes) -> dict:
    """Return local metres, separate UV indices, and one wrap per base vertex.

    Faces use VaM's triangle order. Reverse each triangle if mirroring an axis.
    Wrap rows hold the body triangle, three body vertex IDs in distance order,
    normal and two tangent projections, then their three thickness multipliers.
    """
    stream = BytesIO(data)

    def read(size):
        part = stream.read(size)
        if len(part) != size:
            raise ValueError(f"Truncated garment at byte {stream.tell()}")
        return part

    def string():
        # BinaryWriter prefixes UTF-8 with a 7-bit encoded byte count.
        size = 0
        for shift in range(0, 35, 7):
            byte = read(1)[0]
            size |= (byte & 127) << shift
            if byte < 128:
                return read(size).decode("utf-8")
        raise ValueError("Invalid garment string length")

    def header(name):
        if string() != name or string() != "1.0":
            raise ValueError(f"Expected {name} 1.0")

    def count():
        return int.from_bytes(read(4), "little")

    def records(fmt):
        row = Struct("<" + fmt)
        return list(row.iter_unpack(read(count() * row.size)))

    def polygon():
        material, size = count(), count()
        if material >= len(materials) or size not in (3, 4):
            raise ValueError("Invalid garment polygon")
        return material, tuple(count() for _ in range(size))

    header("DynamicStore")
    header("DAZMesh")
    for _ in range(4):
        string()  # node, scene node, geometry and scene geometry IDs
    positions = records("3f")
    materials = [string() for _ in range(count())]
    polygons = [polygon() for _ in range(count())]
    charts = [polygon() for _ in polygons]
    uv = records("2f")
    seams = records("3I")
    if not positions or not polygons or len(uv) != len(positions) + len(seams):
        raise ValueError("Inconsistent garment mesh counts")

    # UV duplicates are render-only. Keep their shared position for simulation.
    uv_to_vertex = list(range(len(positions))) + [None] * len(seams)
    for base, split, face in seams:
        if (base >= len(positions) or split >= len(uv) or uv_to_vertex[split] is not None
                or face >= len(charts) or split not in charts[face][1]):
            raise ValueError("Invalid garment seam")
        uv_to_vertex[split] = base

    faces = []
    directed = set()
    for (material, vertices), (uv_material, indices) in zip(polygons, charts):
        if (material != uv_material or max(indices) >= len(uv)
                or vertices != tuple(uv_to_vertex[i] for i in indices)
                or len(set(vertices)) != len(vertices)):
            raise ValueError("Inconsistent garment polygon and UV chart")
        # DAZMesh triangulates quads on diagonal 0-2, reversing both cuts.
        cuts = ((2, 1, 0), (0, 3, 2)) if len(vertices) == 4 else ((2, 1, 0),)
        for cut in cuts:
            tri = tuple(vertices[i] for i in cut)
            for edge in zip(tri, tri[1:] + tri[:1]):
                if edge in directed:
                    raise ValueError("Inconsistent garment winding or non-manifold edge")
                directed.add(edge)
            faces.append((material, tri, tuple(indices[i] for i in cut)))

    header("DAZSkinWrap")
    if string() != "Normal":
        raise ValueError("Expected normal garment wrap")
    header("DAZSkinWrapStore")
    wrap = records("4I6f")
    if len(wrap) != len(uv) or any(len(set(row[1:4])) != 3 for row in wrap):
        raise ValueError("Invalid garment binding")
    if any(not isfinite(v) for rows in (positions, uv, wrap) for row in rows for v in row):
        raise ValueError("Non-finite garment data")
    return dict(positions=positions, materials=materials, uv=uv, faces=faces,
                uv_to_vertex=uv_to_vertex, wrap=wrap[:len(positions)])
