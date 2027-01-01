"""Read local VaM built-in morphs into numeric T-pose caches for mesh studies.

python -B tools/read-vam-figures.py --vam <local VaM folder>
Requires Python 3, UnityPy, NumPy. No materials, images, assets or scenes
are output. The cache contains unrendered vertex coordinates and parameters.
"""
from argparse import ArgumentParser
from collections import Counter
from pathlib import Path
from zipfile import ZipFile
import json
import numpy as np
import UnityPy

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".research/figures"
PACK = "MeshedVR.PresetsPack.2.var"
PREFIX = "Custom/Atom/Person/Appearance/MeshedVR/PresetsPack/"
FIGURES = ("Victoria", "Gia", "Olympia", "Stephanie", "Lorraine", "Danika", "Adrianna", "Norma")
COUNT = 21556


def presets(vam):
    with ZipFile(vam/"AddonPackages"/PACK) as archive:
        def read(path):
            return json.loads(archive.read(path).decode("utf-8-sig"))
        info = read("meta.json")
        if info["creatorName"] != "MeshedVR" or info["packageName"] != "PresetsPack":
            raise ValueError("The preset pack does not match")
        for name in FIGURES:
            path = PREFIX + "Preset_VaM_" + name + ".vap"
            items = {v["id"]: v for v in read(path)["storables"]}
            geo = items["geometry"]
            if not geo["character"].startswith("Female "):
                raise ValueError("Unexpected base figure")
            mesh = items["BreastPhysicsMesh"]
            physics = dict(spring=float(mesh["softVerticesCombinedSpring"]),
                           damper=float(mesh["softVerticesCombinedDamper"]),
                           mass=float(mesh["softVerticesMass"]),
                           travel=float(mesh["softVerticesDistanceLimit"])*100,
                           groups=[dict(name=g, spring=float(mesh["group"+g+"SpringMultiplier"]),
                                        damper=float(mesh["group"+g+"DamperMultiplier"])) for g in "ABCD"])
            active = [dict(name=m["name"], value=float(m["value"])) for m in geo["morphs"]
                      if float(m.get("value", 0)) != 0]
            yield dict(key=name.lower(), name=name, source=PACK, creator=info["creatorName"],
                       license=info["licenseType"], credits=info["credits"].splitlines(),
                       preset=path, character=geo["character"], units="m", coordinates="X reflected, Y up, Z forward",
                       morphs=active, BreastPhysicsMesh=mesh, physics=physics, missing=[])


def base_mesh(path):
    source = UnityPy.load(str(path))
    for obj in source.objects:
        if obj.type.name != "MonoBehaviour" or obj.byte_size < 500000:
            continue
        mesh = obj.read_typetree()
        if mesh.get("sceneNodeId") != "Genesis2Female" or mesh.get("_numBaseVertices") != COUNT:
            continue
        points = np.array([[p[k] for k in "xyz"] for p in mesh["_baseVertices"]], dtype=np.float64)
        faces = [f["vertices"] for f in mesh["_basePolyList"]]
        if points.shape != (COUNT, 3) or len(faces) != 21098:
            raise ValueError("Unexpected vertex or face count")
        return points, faces
    raise ValueError("Genesis2Female was not found in " + path.name)


def morph_bank(path, wanted, *, ui_names=False):
    # Read only the specific named controls. Legacy Neck Length exists twice;
    # the old scale-only variant is disabled in the native bank.
    source = UnityPy.load(str(path))
    found = {}
    for obj in source.objects:
        if obj.type.name != "MonoBehaviour" or not any(
                child.m_Name == "_morphs" for child in obj.serialized_type.nodes.m_Children):
            continue
        for m in obj.read_typetree()["_morphs"]:
            if m["disable"]:
                continue
            # Scene UIDs refer to the visible control, e.g. Height maps to
            # FBMHeight, not the internal Chest pose driver named Height.
            names = {m["overrideName"] or m["displayName"]} if ui_names else {
                m["displayName"], m["overrideName"], m["morphName"]}
            labels = names & wanted
            if not labels:
                continue
            delta = m["deltas"]
            ids = np.array([d["vertex"] for d in delta], dtype=np.int32)
            xyz = np.array([[d["delta"][k] for k in "xyz"] for d in delta], dtype=np.float64).reshape(-1, 3)
            if (m["numDeltas"] != len(ids) or (ids < 0).any() or (ids >= COUNT).any()
                    or len(np.unique(ids)) != len(ids) or not np.isfinite(xyz).all()):
                raise ValueError("Invalid morph data: " + m["morphName"])
            for label in labels:
                if label in found:
                    raise ValueError("Ambiguous active morph " + label)
                found[label] = (m["morphName"], m["region"], ids, xyz, m["formulas"])
    return found


def read_figure(meta, bank, base):
    entries = meta["morphs"]
    meta["missing"] = [m["name"] for m in entries if m["name"] not in bank]
    if meta["missing"]:
        raise ValueError("Unresolved active channels: " + str(meta["missing"]))
    values = {bank[m["name"]][0]: m["value"] for m in entries}
    if len(values) != len(entries):
        raise ValueError("Conflicting morph aliases")
    v = base.copy()
    formulas = Counter()
    linked = []
    for m in entries:
        name, region, ids, xyz, rules = bank[m["name"]]
        weight = m["value"]
        m.update(morphName=name, region=region, numDeltas=len(ids))
        v[ids] += weight*xyz
        for f in rules:
            if f["targetType"] == 0:
                # Glute Crease has no deltas. Its already-resolved left and
                # right child channels are explicit in these presets.
                child = f["target"]
                if child not in values or not np.isclose(values[child], f["multiplier"]*weight):
                    raise ValueError("Missing resolved control " + child)
                linked.append(child)
            else:
                # Nonzero-target rules adjust the rig, not the base vertex
                # offsets. Keep separate counts to make this limitation clear.
                formulas[f["targetType"]] += 1
    meta.update(linkedControls=linked, rigFormulasNotApplied=dict(formulas),
                stage="Base T-pose with direct morph deltas. No rig transforms, skinning, gravity or collision.")
    if not np.isfinite(v).all():
        raise ValueError("Non-finite coordinates")
    v[:, 0] *= -1
    return v


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--vam", type=Path, required=True)
    args = parser.parse_args()
    directory = args.vam / "VaM_Data/StreamingAssets"
    figures = list(presets(args.vam))
    names = {m["name"] for f in figures for m in f["morphs"]}
    bank = morph_bank(directory/"f_mb", names)
    common, topology = base_mesh(directory/"f_c")
    results = []
    for meta in figures:
        key = meta["key"]
        bundle = "f_" + meta["character"].split()[1]
        base, faces = base_mesh(directory/bundle)
        if not np.array_equal(common, base) or topology != faces:
            raise ValueError(bundle + " differs from the shared female base")
        meta["bundle"] = bundle
        points = read_figure(meta, bank, base)
        results.append((key, points, meta))
    CACHE.mkdir(parents=True, exist_ok=True)
    for key, v, meta in results:
        np.savez_compressed(CACHE/(key+".npz"), v=v, vertex_ids=np.arange(COUNT, dtype=np.int32),
                            metadata=np.asarray(json.dumps(meta, ensure_ascii=False, allow_nan=False)))
        print(key, len(meta["morphs"]), "controls, vertex 0:", v[0].round(6), "rig", meta["rigFormulasNotApplied"])
    (CACHE/"manifest.json").write_text(
        json.dumps(figures, ensure_ascii=False, allow_nan=False, indent=2)+"\n", encoding="utf8")


if __name__ == "__main__":
    main()
