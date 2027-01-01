"""Read the native upper-body control mesh into a local, unposed numeric cache.

Run python -B tools/import-native-torso.py --vam <local VaM folder> after
tools/read-vam-figures.py. Requires NumPy, UnityPy and the original Lox Aofie
V2 cache (CC BY-NC-SA). Preset shapes are from MeshedVR.PresetsPack.2.var.

Geometry and morphs are right-handed centimetres (Unity X reflected). Array
row i always means Genesis2Female base vertex i. Only the polygon selection
is restricted to the upper body. No posing, registration, subdivision,
smoothing, materials or simulation are applied here.
"""
from argparse import ArgumentParser
from pathlib import Path
import json
import runpy

import numpy as np
import UnityPy


ROOT = Path(__file__).resolve().parents[1]
COUNT = 21556
TO_CM = np.array([-100., 100., 100.])
MORPHS = dict(size="PBMBreastsSize", small="PBMBreastsSmall", altSmall="!Small",
              small_stephanie="MCMStephanie6BreastsSmall", small_olympia="MCMOlympiaBreastsSmall")
DRIVERS = dict(small_stephanie="Stephanie6_36Shoulder2-", small_olympia="FBMOlympia")
JOINTS = ("rShldr", "rForeArm", "lShldr", "lForeArm", "abdomen2")


def read_mesh(directory, reference):
    bundle = UnityPy.load(str(directory / "f_c"))
    parts = [obj.read_typetree() for obj in bundle.objects
             if obj.type.name == "MonoBehaviour" and obj.byte_size > 500000]
    mesh = next(p for p in parts if p.get("sceneNodeId") == "Genesis2Female"
                and p.get("_numBaseVertices") == COUNT)
    skin = next(p for p in parts if p.get("sceneGeometryId") == "GenesisFemale" and p.get("nodes"))
    base = np.array([[p[k] for k in "xyz"] for p in mesh["_baseVertices"]]) * TO_CM
    polys = mesh["_basePolyList"]
    with np.load(reference, allow_pickle=False) as ref:
        # Aofie's cache already reflects X. Check all source faces and material
        # assignments, including the order of vertices behind split UV seams.
        v = ref["v"] * 100.
        if (v.shape != base.shape or not np.isfinite(v).all() or
                not np.array_equal(ref["mat"], [p["materialNum"] for p in polys]) or
                not np.array_equal(ref["sizes"], [len(p["vertices"]) for p in polys]) or
                not np.array_equal(ref["uv_map"][ref["flat"]], np.concatenate([p["vertices"] for p in polys]))):
            raise ValueError("Aofie source topology differs from Genesis2Female")
    # Same whole-polygon selection as the prior importer, before its cuts.
    # Never split a boundary edge or create a cap.
    chosen = [i for i, p in enumerate(polys) for f in [p["vertices"]]
              if 17 <= p["materialNum"] <= 22 and v[f, 1].max() > 99 and v[f, 1].min() < 147
              and abs(v[f, 0]).min() < 44]
    fs = [polys[i]["vertices"] for i in chosen]
    sizes = np.array([len(f) for f in fs], dtype=np.uint8)
    flat = np.concatenate(fs).astype(np.int32)
    ids = np.unique(flat)
    # The right-handed representation uses counterclockwise triangles.
    faces = np.array([[f[0], f[j], f[j+1]] for f in fs for j in range(1, len(f)-1)], dtype=np.int32)
    if (len(ids), len(fs), len(faces)) != (4398, 4308, 8610) or not np.isin(sizes, [3, 4]).all():
        raise ValueError("Unexpected upper body selection")
    result = dict(base=base, aofie=v, ids=ids, faces=faces, poly_ids=np.array(chosen, dtype=np.int32),
                  poly_sizes=sizes, poly_flat=flat,
                  poly_mat=np.array([polys[i]["materialNum"] for i in chosen], dtype=np.uint8))
    # Store all three components and both sides separately. The scalar
    # convenience views are the same Z-axis lookup as the old importer.
    for joint in skin["nodes"]:
        if joint["id"] not in {"lShldr", "rShldr", "lPectoral", "rPectoral", "chest",
                               "lCollar", "rCollar", "lForeArm", "rForeArm", "neck", "abdomen2"}:
            continue
        w = np.zeros((COUNT, 3))
        for item in joint["weights"]:
            if 0 <= item["vertex"] < COUNT:
                w[item["vertex"]] = [item[axis+"weight"] for axis in "xyz"]
        # Full rigid weights are stored outside the per-axis sparse table.
        full = np.asarray(joint["fullyWeightedVertices"], dtype=np.int32)
        w[full[(full >= 0) & (full < COUNT)]] = 1.
        result[joint["id"]] = w
    result["arm"] = np.maximum(result["lShldr"][:, 2], result["rShldr"][:, 2])
    result["pec"] = np.maximum(result["lPectoral"][:, 2], result["rPectoral"][:, 2])
    return result


def read_morphs(bank):
    result = {}
    for key, name in MORPHS.items():
        internal, _, ids, delta, formulas = bank[name]
        expected = [] if key not in DRIVERS else [(11, MORPHS["small"], 1.), (12, DRIVERS[key], 0.)]
        if internal != name or [(f["targetType"], f["target"], f["multiplier"]) for f in formulas] != expected:
            raise ValueError("Unexpected shape driver: " + name)
        data = np.zeros((COUNT, 3))
        data[ids] = delta * TO_CM
        result[key] = data
    return result


def read_pivots(directory, keys=JOINTS):
    # The Person prefab also contains excluded duplicates with the same
    # bone IDs but different positions. Use the active DAZBone only.
    person = UnityPy.load(str(directory / "a_per"))
    points = {}
    for obj in person.objects:
        if obj.type.name != "MonoBehaviour":
            continue
        fields = {n.m_Name for n in obj.serialized_type.nodes.m_Children}
        if not {"_worldPosition", "_id", "exclude", "_morphedWorldPosition"} <= fields:
            continue
        bone = obj.read_typetree()
        key = bone["_id"]
        if key not in keys or bone["exclude"]:
            continue
        if key in points:
            raise ValueError("Duplicate native bone: " + key)
        points[key] = [bone["_worldPosition"][axis] for axis in "xyz"]
    return np.array([points[key] for key in keys])


def posed_pivots(base, bank, morphs):
    # Apply only the three positional bone channels in the original Unity
    # frame. Vertex deltas are already accounted for in the figure caches.
    joints = base.copy()
    for morph in morphs:
        name, _, _, _, formulas = bank[morph["name"]]
        if name != morph["morphName"]:
            raise ValueError("Mismatched driver: " + name)
        for rule in formulas:
            bone, axis = rule["target"], rule["targetType"]
            if bone in JOINTS and axis in (1, 2, 3):
                joints[JOINTS.index(bone), axis-1] += morph["value"] * rule["multiplier"]
    return joints * TO_CM


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--vam", type=Path, required=True)
    parser.add_argument("--reference", type=Path, default=ROOT.parent/"Inertia-Neural-20261218/work/aofie/figure.npz")
    parser.add_argument("--figures", type=Path, default=ROOT/".research/figures")
    parser.add_argument("--out", type=Path, default=ROOT/".research/fit-native/raw.npz")
    args = parser.parse_args()
    directory = args.vam/"VaM_Data/StreamingAssets"
    reader = runpy.run_path(str(ROOT/"tools/read-vam-figures.py"))
    nodes = runpy.run_path(str(ROOT/"tools/import-vam-nodes.py"))
    result = read_mesh(directory, args.reference)
    native = nodes["native_mesh"](directory)
    result["collider"] = np.array([native["softVerticesAutoColliderVertex"+k] for k in "12"], dtype=np.int32)
    soft = [s for slot in native["_softVerticesGroups"] for s in slot["_softVerticesSets"]]
    linked = {i for s in soft for i in (s["targetVertex"], s["anchorVertex"], *s["influenceVertices"])}
    if len(soft) != 222 or not (linked | set(result["collider"])).issubset(result["ids"]):
        raise ValueError("Missing soft references in upper body")
    controls = {}
    for label in reader["FIGURES"]:
        key = label.lower()
        with np.load(args.figures/(key+".npz"), allow_pickle=False) as data:
            m = json.loads(data["metadata"].item())
            xyz = data["v"] * 100.
            if (m["key"] != key or m["missing"] or m["units"] != "m" or
                    m["coordinates"] != "X reflected, Y up, Z forward" or
                    not np.array_equal(data["vertex_ids"], np.arange(COUNT)) or
                    xyz.shape != (COUNT, 3) or not np.isfinite(xyz).all()):
                raise ValueError("Invalid figure cache: " + key)
            # The preset also stores a radius in metres. This independently
            # checks the units, two source IDs and shape of each stock figure.
            a, b = xyz[result["collider"]]
            radius = np.linalg.norm(a-b) * native["softVerticesAutoColliderRadiusMultiplier"]
            radius = np.clip(radius + 100 * native["softVerticesAutoColliderRadiusOffset"],
                             100 * native["softVerticesAutoColliderMinRadius"],
                             100 * native["softVerticesAutoColliderMaxRadius"])
            saved = 100 * float(m["BreastPhysicsMesh"]["softVerticesColliderRadius"])
            if abs(radius - saved) > .000002:
                raise ValueError("Unexpected automatic collider radius: " + key)
            result[key] = xyz
            controls[key] = m["morphs"]
    names = {m["name"] for morphs in controls.values() for m in morphs}
    bank = reader["morph_bank"](directory / "f_mb", names | set(MORPHS.values()))
    result.update(read_morphs(bank))
    base = read_pivots(directory)
    for key, morphs in controls.items():
        result["joints_"+key] = posed_pivots(base, bank, morphs)
    rig = json.loads(args.reference.with_name("rig.json").read_text(encoding="utf8"))
    result["joints_aofie"] = np.array([rig[name] for name in JOINTS]) * 100.
    for key in ["aofie"] + [k.lower() for k in reader["FIGURES"]]:
        pivots = result["joints_"+key]
        if (pivots.shape != (5, 3) or not np.isfinite(pivots).all()
                or not (pivots[1, 0] < pivots[0, 0] < 0 < pivots[2, 0] < pivots[3, 0])):
            raise ValueError("Unexpected joint positions: " + key)
        a, b, c = result[key][result["faces"]].transpose(1, 0, 2)
        n = np.cross(b-a, c-a)
        if n[a[:, 2] > 11, 2].sum() <= 0 or n[a[:, 2] < -9, 2].sum() >= 0:
            raise ValueError("Unexpected winding for " + key)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(args.out, **result)
    print(len(result["ids"]), "upper body vertices,", len(result["faces"]), "triangles,",
          len(linked), "distinct native soft vertices, collider IDs", result["collider"], "->", args.out)


if __name__ == "__main__":
    main()
