# JiggleScope · Real-Time Soft Tissue & Neural Cloth Simulator

[![X](https://img.shields.io/badge/X-@ChengBroth67598-000000?logo=x&logoColor=white)](https://x.com/ChengBroth67598)
[![Code License: MIT](https://img.shields.io/badge/Code-MIT-55e5c7.svg)](LICENSE)
[![Assets License: CC BY-NC-SA 4.0](https://img.shields.io/badge/Assets-CC%20BY--NC--SA%204.0-orange.svg)](LICENSE-ASSETS.md)
[![WebGL 2](https://img.shields.io/badge/WebGL%202-Three.js-blue)](https://threejs.org/)
[![WebGPU](https://img.shields.io/badge/Cloth-WebGPU%20NeDO-7b61ff)](https://zhoujingyu.com/nedo/)

**JiggleScope** is a real-time 3D soft-tissue dynamics and cloth physics simulator running locally in the browser, built on **Three.js + WebGL 2 + PhysX 5.12 (WASM) + WebGPU NeDO neural cloth**, and can be bundled into a single fully offline HTML file.

> **Live Web App / iOS PWA**: Open [https://fater666.github.io/JiggleScope/](https://fater666.github.io/JiggleScope/) directly in your browser. On iPhone/iPad, open it in **Safari** → tap **Share** → **Add to Home Screen** to install as a full-screen offline web app.
>
> **Author / Updates**: Follow [@ChengBroth67598](https://x.com/ChengBroth67598) on X (Twitter) for demo videos and release updates.
>
> **Content Notice (18+)**: This project is a 3D soft-tissue and garment physics simulation study tool. It launches clothed in a sports bra by default and includes optional skin and torso detail textures sourced from community Creative Commons assets.

---

## Key Features

- **Real-Time Dual Physics Solvers**: Switch live between the built-in **Volume-Preserving Solver** and browser-side **NVIDIA PhysX 5.12 WebAssembly** joint/soft-body paths, with synchronized **A / B side-by-side comparison** using identical motion and camera angles.
- **WebGPU Neural Cloth (NeDO)**: Embeds offline [NeDO](https://zhoujingyu.com/nedo/) deformable neural network weights to solve garment stretch, bend, and drape in real time on WebGPU-capable browsers, falling back automatically to the classic cloth solver when unavailable.
- **Community CC Skin & Appearance Packs**: Ships ready-to-use community Creative Commons assets — PetaZwega Sam skin & torso decal (**CC BY**), 12 breast vein overlays (SCAMP **CC BY**), 17 pasties (Korisaki **CC BY**), and a 2K oily skin sheen layer (SupaRioAmateur **CC BY-NC-SA**) — all toggleable and tunable from the **Parts** panel.
- **Direct Gestures & Interactive Tools**: Orbit camera, torso dragging, soft-tissue grab, press, palm squeeze, cloth pull/slide, and garment/pastie removal — all computed locally in real time.
- **Zero External Runtime Dependencies**: Run `npm run build` to generate a self-contained single-file `JiggleScope.html` you can open directly, along with a static-site `dist/` directory ready for deployment.

---

## Quick Start

Requirements: **Node.js 24+** and a modern WebGL 2 browser (WebGPU is required for neural cloth).

```bash
# 1. Install main dependencies and the PhysX WebAssembly runtime
npm ci
npm ci --prefix tools/physx --ignore-scripts

# 2. Build the public full edition (with CC skin, veins, pasties & oil; outputs JiggleScope.html and dist/index.html)
npm run build

# 3. Preview locally (or open JiggleScope.html directly in your browser)
npm run serve
```

### Useful Commands

| Command | Description |
| --- | --- |
| `npm run build` | Build the full public CC single-file `JiggleScope.html` and `dist/index.html` (skin, veins, pasties, oil) |
| `npm run build:lite` | Build the untextured matte edition `JiggleScope-Lite.html` (~21 MB, keeps PhysX + NeDO + HS subsurface scattering) |
| `npm run build:volume` | Build the lightest volume-preserving matte edition `JiggleScope-Volume.html` (~12 MB, no PhysX WASM) |
| `npm run serve` | Start a local preview server at `http://127.0.0.1:4196/` |
| `npm test` | Run all unit tests (Node Test Runner) |
| `npm run check` | Run unit tests + build + standalone artifact verification |
| `npm run test:browser` | Run browser smoke tests with local Chrome + Playwright |

---

## Controls & Shortcuts

| Key / Action | Function |
| --- | --- |
| Right-drag / Scroll / `F` | Orbit camera / Zoom / Reset view |
| `1` / `2` | Rotate model / Move torso |
| `3` / `4` / `5` | Grab tissue / Press / Palm squeeze (`Esc` releases all contacts) |
| `6` / `7` / `8` | Pull cloth / Slide cloth / Undo clasps, straps, garment, or pasties |
| `Space` / `.` / `R` | Play or pause / Step one frame / Restart |
| `/` / `Ctrl+Z` / `Ctrl+Shift+Z` | Search parameters / Undo / Redo |

---

## Project Structure

```text
├── build.mjs                 # Single-file HTML and static-site build script
├── src/                      # Rendering, soft-body/PhysX/NeDO solvers, workbench UI & geometry caches
├── assets/cc-packs/          # Community CC skin, veins, pasties & 2K oil material packs
├── test/                     # Unit test suite (266+ test cases)
├── tools/                    # Kernel compiler, verification & Playwright browser smoke tests
├── reference/                # Unit test manifests and reference physics presets
└── docs/ARCHITECTURE.md      # Solver architecture and cloth pipeline overview
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for more details on the dual physics solvers and hybrid cloth architecture.

---

## Licensing & Credits

This project uses a **dual-license model** for code and assets:

- **Original Source Code**: [MIT License](LICENSE) (free to use, modify, and distribute).
- **Derived 3D Geometry & Bundled Community Assets** (`src/*Data.js`, `reference/`, `assets/cc-packs/`): [CC BY-NC-SA 4.0](LICENSE-ASSETS.md) (Attribution, NonCommercial, ShareAlike).
  - Skin & torso decal: PetaZwega `Sam.10` (CC BY 4.0, with IP / Switch decal attribution)
  - Breast veins: SCAMP `Breast Veins 1.1` (CC BY 4.0)
  - Pasties: Korisaki `Pasties v2` (CC BY 4.0)
  - Oily skin sheen layer: SupaRioAmateur `Geoshell Oily Skin v8` (CC BY-NC-SA 4.0, textures by Mustard & Nagoonimation)
  - Character morphs & physics presets: Lox `Aofie V2` (CC BY-NC-SA 4.0), Mango `Moon Priestess` (CC BY-NC-SA 4.0), PetaZwega `Milk Truck Arrival 2.1` (CC BY-NC 4.0), MeshedVR `PresetsPack 2` (CC BY 4.0)
- **Upstream & Open-Source Dependencies**: Adapted from [dubiousvibecoder/JiggleLab](https://github.com/dubiousvibecoder/JiggleLab). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for complete dependency attributions.
- **Author on X (Twitter)**: [@ChengBroth67598](https://x.com/ChengBroth67598)
