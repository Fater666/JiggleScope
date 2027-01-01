# Third-Party Notices & Attributions

JiggleScope's original source code and modifications are released under the [MIT License](LICENSE).
This project also builds upon upstream work, open-source libraries, and derived numerical study datasets that retain their own respective licenses and terms.

---

## Upstream Project

- **JiggleLab** by [dubiousvibecoder](https://github.com/dubiousvibecoder/JiggleLab) (base commit `fc46484707b152d2a1f06779612667ff322a928a`)
  - JiggleScope is adapted from JiggleLab with an updated workbench UI, dual-solver integration, WebGPU neural cloth support, and additional preset/comparison tooling.

---

## Open-Source Libraries & Runtimes

| Package | License | Source |
| --- | --- | --- |
| Three.js | MIT | https://github.com/mrdoob/three.js |
| Lucide | ISC | https://lucide.dev/ |
| Manrope Variable Font (`@fontsource-variable/manrope`) | OFL-1.1 | https://fontsource.org/fonts/manrope |
| NeDO Web Sim (`nedo-web-sim` 0.7.0 + `nedo-2026-12-05` checkpoint) | Apache-2.0 | https://github.com/scottstts/NeDO-Web-Sim / https://zhoujingyu.com/nedo/ |
| physx-js-webidl 2.9.1 | MIT | https://github.com/fabmax/physx-js-webidl ([LICENSE-WEBIDL.txt](tools/physx/LICENSE-WEBIDL.txt)) |
| NVIDIA PhysX 5.12 | BSD-3-Clause | https://github.com/NVIDIA-Omniverse/PhysX ([LICENSE-PHYSX.txt](tools/physx/LICENSE-PHYSX.txt)) |
| esbuild | MIT | https://esbuild.github.io/ |
| AssemblyScript | Apache-2.0 | https://www.assemblyscript.org/ |

> **NeDO Web Sim modification notice (Apache-2.0):** `build.mjs` replaces `nedo-web-sim`'s runtime file/network loader with a bundled loader for the `nedo-2026-12-05.fp32.nedw` deformable checkpoint so the standalone HTML runs completely offline.

---

## Derived Numerical Geometry & Study Presets

The numeric geometry caches and preset parameters under `src/*Data.js` and `reference/` contain compressed vertex offsets, joint centers, and physics presets adapted from community resources. **No original `.var` archives, proprietary scene scripts, DLLs, or third-party texture images are distributed in this repository.**

These derived numerical datasets remain subject to their original creators' terms:

- **Lox — Aofie V2**: CC BY-NC-SA (`src/aofieData.js`, `src/aofieFullData.js`, `src/aofieLightsData.js`, `src/studySurfaceData.js`, `src/vamNodesData.js`)
- **PetaZwega — Milk Truck Arrival 2.1 (CC BY-NC) & Sam (CC BY)**: `src/milkData.js`, `reference/Preset_Milk Truck Arrival Default Physics.vap`
- **Mango — Moon Priestess / Luna (CC BY-NC-SA) & PetaZwega — Sam REDUX (CC BY)**: `src/vamLooksData.js`
- **MeshedVR — PresetsPack 2 (CC BY, credits: VaMDeV, Ren, Jackaroo)**: `src/figureData.js`, `src/figureFullData.js`, `src/nativeTorsoData.js`
- **Optional local-only packs (excluded from this repository)**: Scripts under `tools/` can optionally pack user-supplied local assets (e.g., SCAMP Breast Veins CC BY, Korisaki Pasties v2 CC BY, SupaRioAmateur Geoshell Oily Skin CC BY-NC-SA) for private local builds only. Do not redistribute third-party texture packs without permission.
