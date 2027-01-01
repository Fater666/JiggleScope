# Third-Party Notices & Attributions

JiggleScope uses a **dual-license structure**:
- **Source code**: [MIT License](LICENSE)
- **Bundled 3D geometry caches & community texture/accessory packs** (`src/*Data.js`, `reference/`, `assets/cc-packs/`): [CC BY-NC-SA 4.0](LICENSE-ASSETS.md)

---

## Upstream Project

- **JiggleLab** by [dubiousvibecoder](https://github.com/dubiousvibecoder/JiggleLab) (base commit `fc46484707b152d2a1f06779612667ff322a928a`)
  - JiggleScope is adapted from JiggleLab with a redesigned workbench UI, dual-solver integration, WebGPU neural cloth support, and community CC material packs.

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

## Community Creative Commons Assets

Full creator credits, original resource URLs, licenses, and modification notes for all bundled CC assets (`PetaZwega`, `IP / Switch`, `SCAMP`, `Korisaki`, `SupaRioAmateur`, `Mustard`, `Nagoonimation`, `Lox`, `Mango`, `MeshedVR`, `VaMDeV`, `Ren`, `Jackaroo`) are maintained in [LICENSE-ASSETS.md](LICENSE-ASSETS.md).

**No proprietary Virt-A-Mate game texture bundles (`RenTina`), `PC`-licensed plugins (`Hunting-Succubus`), `.var` archives, DLLs, or `CC BY-ND` garments (`xxxa.LooseCropTop`) are distributed in this repository.**
