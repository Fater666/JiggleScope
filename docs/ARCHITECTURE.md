# JiggleScope Architecture & Physics Overview

This document summarizes JiggleScope's core modules, dual physics solver roles, and WebGPU neural cloth pipeline.

---

## 1. System Module Overview

- **Rendering & Scene (`src/studio.js`, `src/stage.js`, `src/sceneLighting.js`, `src/hsSkin.js`)**
  - Uses Three.js (WebGL 2) to render character meshes, garments, studio lighting, and screen-space subsurface scattering (HS blur pyramid).
  - Separates mesh topology, shading normals, and interactive raycast picking to keep real-time deformation and grabbing stable.
- **Workbench UI (`src/workbench.js`, `src/ui.js`, `src/presetMenu.js`, `src/componentTree.js`, `src/comparison.js`)**
  - Provides categorized parameter tabs, parameter search (`/`), undo/redo history, preset save/load, and URL hash sharing.
  - A/B comparison runs inside an isolated `srcdoc` iframe that synchronizes motion clocks and camera viewpoints while keeping solvers and parameters independent on each side.
- **Build Artifacts (`build.mjs`)**
  - Uses `esbuild` and AssemblyScript kernel compilation (`tools/kernels.ts`) to bundle JS, CSS, fonts, PhysX WASM, and NeDO weights into a zero-network-request standalone HTML file (`JiggleScope.html` and `dist/index.html`).

---

## 2. Dual Soft-Tissue Physics Solvers

Upper-body soft tissue can switch live between two independent solvers or run both side-by-side in A/B comparison:

| Feature | Volume-Preserving Solver (`lab`) | Browser PhysX Solver (`physx`) |
| --- | --- | --- |
| Core Modules | `src/breastJoint.js`, `src/vamTissue.js`, `src/patchVolume.js`, `src/jointGuard.js` | `src/personRig.js`, `src/skinPectoral.js`, `src/vamWriteback.js`, `physx-js-webidl` (PhysX 5.12 WASM) |
| Formulation | Coupled angular/axial dynamics + closed-surface volume projection and fold/inversion protection | Per-side primary D6 rigid joint + kinematically driven soft-body rigid cluster + distance springs and back-force feedback |
| Shape Tuning & Garment Support | Full support for all 8 geometry controls plus garment support/compression constraints | Faithfully reproduces native joint/soft-body parameter behavior; volume readouts are observational only and never project back onto the mesh |
| Best For | Everyday interaction, garment support comparisons, clothing coupling, and high-amplitude motion stability | Joint/soft-body rigid-mechanics studies and A/B solver comparisons |

---

## 3. Hybrid Cloth Solving (NeDO WebGPU + Classic Cloth)

- **Neural Solver (`src/nedoCloth.js`, `src/nedoMesh.js`)**
  - Integrates `nedo-web-sim` 0.7.0 with the embedded `nedo-2026-12-05` deformable checkpoint (113,574 parameters) to asynchronously solve cloth triangle stretch, bending, and gravity on WebGPU.
  - JiggleScope converts centimeter coordinates to meters, tracks the moving torso with fixed pins and springs, and layers seam constraints, skin anti-penetration collision, and interactive cloth dragging on top.
- **Classic Cloth Fallback (`src/drape.js`, `src/nativeCloth.js`, `src/lowerCloth.js`)**
  - Seamlessly falls back to the CPU/WASM classic cloth solver on initial frames, on devices without WebGPU, during unfastening/removal gestures, or during recorded replays.
