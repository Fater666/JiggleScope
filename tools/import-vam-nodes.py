"""Recover Person/BreastPhysicsMesh references on the fitted Aofie V2 mesh.

Run python -B tools/import-vam-nodes.py --vam <local VaM folder>
Optional --torso and --figure point to ElasticTorso and Inertia's figure.npz.
Requires UnityPy, NumPy and the existing ElasticTorso preparation dependencies.
The only output is src/vamNodesData.js. There is no runtime VaM dependency.
"""
import argparse
import base64
import importlib.util
import json
from pathlib import Path
import sys

import numpy as np
import UnityPy

ROOT = Path(__file__).resolve().parents[1]


def require(ok, message):
    if not ok:
        raise ValueError(message)


def native_mesh(directory):
    person = UnityPy.load(str(directory / "a_per"))
    objects = {obj.path_id: obj for obj in person.objects}
    for obj in objects.values():
        if obj.type.name != "MonoBehaviour" or obj.byte_size < 1000:
            continue
        fields = obj.serialized_type.nodes.m_Children
        if not any(n.m_Name == "_softVerticesGroups" for n in fields):
            continue
        data = obj.read_typetree()
        owner = objects[data["m_GameObject"]["m_PathID"]].read()
        if owner.m_Name == "BreastPhysicsMesh":
            return data
    raise ValueError("Missing BreastPhysicsMesh on Person")


def read_fitted(folder):
    with (folder / "src/aofie.js").open(encoding="utf8") as stream:
        meta = stream.readline().strip().removeprefix("const avatarInfo=").removesuffix(";")
        body = stream.readline().strip().removeprefix("const fittedMesh='").removesuffix("';")
    info = json.loads(meta)
    require((info["model"], info["sourceTargets"]) == ("Aofie V2", 222), "Unknown fitted model")
    binary = base64.b64decode(body, validate=True)
    n = info["vertices"]
    surface = np.frombuffer(binary, "<i2", 6*n).reshape(-1, 6)
    faces = np.frombuffer(binary, "<u2", offset=12*n).reshape(-1, 3)
    return info, surface, faces


def restore_map(folder, directory, figure, fitted_faces, info):
    # Only call the pure geometry helpers. The original bake and material
    # export functions are never called, so the old project is left intact.
    sys.dont_write_bytecode = True
    spec = importlib.util.spec_from_file_location("prepare_aofie", folder / "prepare_aofie.py")
    tools = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(tools)
    obj = UnityPy.load(str(directory / "f_c"))
    parts = [o.read_typetree() for o in obj.objects
             if o.type.name == "MonoBehaviour" and o.byte_size > 500000]
    mesh = next(x for x in parts if x.get("sceneNodeId") == "Genesis2Female"
                and x.get("_numBaseVertices") == 21556)
    skin = next(x for x in parts if x.get("sceneGeometryId") == "GenesisFemale" and x.get("nodes"))
    polys = mesh["_basePolyList"]
    with np.load(figure, allow_pickle=False) as source:
        v = source["v"] * 100
        require(v.shape == (21556, 3) and np.isfinite(v).all(), "Unexpected figure positions")
        require(np.array_equal(source["sizes"], [len(f["vertices"]) for f in polys])
                and np.array_equal(source["uv_map"][source["flat"]],
                                   np.concatenate([f["vertices"] for f in polys])),
                "Source topology differs from the Female Custom base")

    def weights(joint):
        w = np.zeros(len(v))
        for node in skin["nodes"]:
            if node["id"] in ("l"+joint, "r"+joint):
                for item in node["weights"]:
                    i = item["vertex"]
                    if i < len(v):
                        w[i] = max(w[i], item["zweight"])
        return w

    # Inertia already applied the Aofie body + head morphs and reflected X.
    # Preserve the original source vertex IDs through each subdivision. No
    # spatial matching, especially across neighbouring skin folds.
    chosen = [p["vertices"] for p in polys if 17 <= p["materialNum"] <= 22]
    faces = [f for f in chosen if v[f, 1].max() > 99 and v[f, 1].min() < 147
             and np.min(abs(v[f, 0])) < 44]
    use, inverse = np.unique(np.concatenate(faces), return_inverse=True)
    require(len(use) == info["controlCount"], "Different upper-body selection")
    faces = np.split(inverse, np.cumsum([len(p) for p in faces])[:-1])
    raw = np.column_stack([v[use], weights("Pectoral")[use], weights("Shldr")[use]])
    # The clipping planes depend only on posed Y and original |X|. Zero
    # placeholders for UVs and mobility cannot affect vertex remapping.
    p = np.column_stack([tools.pose_and_dress(raw), abs(raw[:, 0]), np.zeros(len(use))])
    for _ in range(2):
        p, faces = tools.refine(p, faces)
    p, tri, remap, _ = tools.cut(p, faces, np.zeros((*faces.shape, 3)))
    require(len(p) == info["vertices"] and np.array_equal(fitted_faces, tri),
            "Reconstructed topology must match every fitted triangle in order")
    lookup = np.full(len(v), -1, dtype=int)
    lookup[use] = remap[:len(use)]

    def mapped(vertex):
        require(0 <= vertex < len(v) and lookup[vertex] >= 0, "Clipped native vertex")
        return int(lookup[vertex])

    return mapped


def number(value):
    # Native settings are single-precision. Remove insignificant float32 noise.
    return float(f"{value:.7g}")


def slot_settings(slot, group, side):
    flags = (
        "enabled useParentSettings useParentColliderSettings useParentColliderSettingsForSecondCollider "
        "_autoInfluenceAnchor centerBetweenTargetAndAnchor _useSecondCollider _addGPUCollider "
        "_addSecondGPUCollider _useUniformLimit useLinkJoints tieLinkJointSpringAndDamperToNormalSpringAndDamper "
        "_useSimulation useCustomInterpolation embedJoints _clampVelocity _useInterpolation "
        "backForceAdjustJointsUseJoint2 useJointBackForce _multiplyMassByLimitMultiplier"
    ).split()
    distances = (
        "_maxInfluenceDistance _colliderRadius _colliderLength _colliderNormalOffset "
        "_colliderAdditionalNormalOffset _colliderTangentOffset _colliderTangent2Offset "
        "_secondColliderRadius _secondColliderLength _secondColliderNormalOffset "
        "_secondColliderAdditionalNormalOffset _secondColliderTangentOffset _secondColliderTangent2Offset "
        "_normalDistanceLimit _normalNegativeDistanceLimit _tangentDistanceLimit _tangentNegativeDistanceLimit "
        "_tangent2DistanceLimit _tangent2NegativeDistanceLimit _jointBackForceThresholdDistance"
    ).split()
    scalars = (
        "parentSettingSpringMultiplier parentSettingDamperMultiplier _influenceType _lookAtOption "
        "_falloffPower _weightMultiplier _jointSpringNormal _jointDamperNormal _jointSpringTangent "
        "_jointDamperTangent _jointSpringTangent2 _jointDamperTangent2 _jointSpringMaxForce _jointMass "
        "_colliderOrient _colliderType _weightBias _normalMovementType _tangentMovementType "
        "_tangent2MovementType _linkSpring _linkDamper _maxSimulationVelocity _solverIterations "
        "backForceAdjustJointsMaxAngle _jointBackForce _jointBackForceMaxForce numPredictionFrames backForceResponse"
    ).split()
    return dict(name=slot["name"], group=group, side=side,
                otherGroupNumsCollisionAllowed=slot["otherGroupNumsCollisionAllowed"],
                **{k.lstrip("_"): bool(slot[k]) for k in flags},
                **{k.lstrip("_"): number(slot[k]*100) for k in distances},
                **{k.lstrip("_"): number(slot[k]) for k in scalars})


def collect(mesh, mapped, info, surface):
    slots = mesh["_softVerticesGroups"]
    require(len(slots) == 8, "Unexpected number of soft group slots")
    details, groups, sets, records = [None]*len(slots), [], [], []
    for g, name in enumerate("ABCD"):
        ids = mesh["group"+name+"Slots"]
        groups.append(dict(name=name, slots=ids))
        for idx in ids:
            for item in slots[idx]["_softVerticesSets"]:
                records.append((g, idx, item))
    lookup = {item["_uid"]: i for i, (_, _, item) in enumerate(records)}
    require(len(lookup) == len(records) == info["sourceTargets"], "Missing or duplicate native IDs")
    old_edges = {tuple(pair) for pair in info["edges"]}
    for i, (g, idx, item) in enumerate(records):
        old, old_group, spring, damper, limit = info["controls"][i]
        target = mapped(item["targetVertex"])
        anchor = mapped(item["anchorVertex"])
        require(old == target and g == old_group, f"Control order changed at {i}")
        require(np.isclose(limit, item["limitMultiplier"]), f"Different limit at {i}")
        side = int(np.sign(surface[target, 0]))
        require(side != 0 and side == np.sign(surface[anchor, 0]), f"Invalid side at {i}")
        slot = slots[idx]
        if details[idx] is None:
            details[idx] = slot_settings(slot, g, side)
        require(details[idx]["side"] == side, f"Inconsistent slot at {i}")
        local = item["springMultiplier"]
        # Recover the actual appearance multipliers from the verified cache.
        # The Person prefab defaults are separate and must not be applied twice.
        group = groups[g]
        if "spring" not in group:
            group.update(spring=number(spring/local), damper=damper)
        require(np.isclose(group["spring"]*local, spring) and np.isclose(group["damper"], damper),
                f"Inconsistent appearance multipliers at {i}")
        links = [lookup[uid] for uid in item["_links"]]
        require(all(tuple(sorted((i, j))) in old_edges for j in links), "Missing original link")
        sets.append(dict(target=target, anchor=anchor, influence=list(map(mapped, item["influenceVertices"])),
                         links=links, group=g, side=side, center=bool(slot["centerBetweenTargetAndAnchor"]),
                         spring=spring, damper=damper, limit=number(limit), size=number(item["sizeMultiplier"]),
                         autoInfluenceAnchor=bool(item["autoInfluenceAnchor"]), slot=idx,
                         localSpring=number(local), forceLookAtReference=bool(item["forceLookAtReference"]),
                         sourceTarget=item["targetVertex"], sourceAnchor=item["anchorVertex"],
                         sourceInfluence=item["influenceVertices"]))
    require(len({s["target"] for s in sets}) == len({s["anchor"] for s in sets}) == 222, "Duplicate IDs")
    require(sum(len(s["influence"]) for s in sets) == 144 and sum(len(s["links"]) for s in sets) == 24,
            "Native graph differs from the expected Person prefab")
    native = dict(spring=number(mesh["_softVerticesCombinedSpring"]),
                  damper=number(mesh["_softVerticesCombinedDamper"]),
                  mass=number(mesh["_softVerticesMass"]),
                  travel=number(100*mesh["_softVerticesNormalLimit"]),
                  uniformLimit=bool(mesh["_softVerticesUseUniformLimit"]),
                  springMaxForce=number(mesh["_softVerticesSpringMaxForce"]),
                  backForce=number(mesh["_softVerticesBackForce"]),
                  backForceThresholdDistance=number(100*mesh["_softVerticesBackForceThresholdDistance"]),
                  backForceMaxForce=number(mesh["_softVerticesBackForceMaxForce"]),
                  selfCollision=bool(mesh["_allowSelfCollision"]),
                  useAutoColliderRadius=bool(mesh["_softVerticesUseAutoColliderRadius"]),
                  colliderRadius=number(100*mesh["_softVerticesColliderRadius"]),
                  autoColliderVertices=[mapped(mesh["softVerticesAutoColliderVertex"+key]) for key in "12"],
                  autoColliderMinRadius=number(100*mesh["softVerticesAutoColliderMinRadius"]),
                  autoColliderMaxRadius=number(100*mesh["softVerticesAutoColliderMaxRadius"]),
                  autoColliderRadiusMultiplier=number(mesh["softVerticesAutoColliderRadiusMultiplier"]),
                  autoColliderRadiusOffset=number(100*mesh["softVerticesAutoColliderRadiusOffset"]))
    aofie = {k: info[k] for k in ("spring", "damper", "mass", "travel")}
    return dict(units="cm", vertices=info["vertices"], aofie=aofie, native=native,
                groups=groups, slots=details, sets=sets)


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--vam", required=True, type=Path)
    args.add_argument("--torso", type=Path, default=ROOT.parent/"ElasticTorso")
    args.add_argument("--figure", type=Path, default=ROOT.parent/"Inertia-Neural-20261218/work/aofie/figure.npz")
    options = args.parse_args()
    directory = options.vam/"VaM_Data/StreamingAssets"
    info, fitted, faces = read_fitted(options.torso)
    mapped = restore_map(options.torso, directory, options.figure, faces, info)
    data = collect(native_mesh(directory), mapped, info, fitted)
    lines = [
        "// Generated by tools/import-vam-nodes.py. Local VaM Person / BreastPhysicsMesh.",
        "// Fitted Aofie V2 by Lox (CC BY-NC-SA). Distances in cm, velocities in source units.",
        "// Source IDs refer to Female Custom. Other vertex IDs refer to the welded upper body.",
        "// Links are directed set indices. Set spring and damper include the appearance group factors.",
        "export const vamNodes={"
    ]
    for key, value in data.items():
        def encode(v):
            return json.dumps(v, separators=(",", ":"), allow_nan=False)
        if isinstance(value, list):
            lines.append("  "+key+":[")
            lines.extend("    "+encode(entry)+"," for entry in value)
            lines.append("  ],")
        else:
            lines.append("  "+key+":"+encode(value)+",")
    lines.append("}")
    (ROOT/"src/vamNodesData.js").write_text("\n".join(lines)+"\n", encoding="utf8", newline="\n")
    print(len(data["sets"]), "native targets mapped on", len(faces), "verified triangles")
    print("Aofie", data["aofie"], data["groups"])


if __name__ == "__main__":
    main()
