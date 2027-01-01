# JiggleScope 架构与物理实现说明

本文档简述 JiggleScope 的核心模块、双物理求解器分工以及 WebGPU 神经网络布料管线。

---

## 1. 系统模块概览

- **渲染与场景 (`src/studio.js`, `src/stage.js`, `src/sceneLighting.js`, `src/hsSkin.js`)**
  - 使用 Three.js (WebGL 2) 渲染角色网格、服装、影棚灯光及屏幕空间次表面散射（HS 散射滤镜金字塔）。
  - 网格拓扑、渲染法线与交互拾取相互分离，确保实时形变与射线抓取稳定。
- **工作台 UI (`src/workbench.js`, `src/ui.js`, `src/presetMenu.js`, `src/componentTree.js`, `src/comparison.js`)**
  - 提供分组参数面板、参数搜索（`/`）、撤销/重做栈、预设读写与 URL Hash 分享。
  - A/B 对比模式通过隔离的 `srcdoc` iframe 同步动作时钟与相机视角，两侧求解器与参数保持独立。
- **构建产物 (`build.mjs`)**
  - 使用 `esbuild` 与 AssemblyScript 内核编译（`tools/kernels.ts`）将 JS、CSS、字体、PhysX WASM 与 NeDO 权重打包为零外部请求的单文件 HTML（`JiggleScope.html` 与 `dist/index.html`）。

---

## 2. 双软组织物理求解器

上身软组织支持在两种独立求解器间实时切换或同屏对比：

| 特性 | 体积保持求解器 (`lab`) | 浏览器 PhysX 求解器 (`physx`) |
| --- | --- | --- |
| 核心实现 | `src/breastJoint.js`, `src/vamTissue.js`, `src/patchVolume.js`, `src/jointGuard.js` | `src/personRig.js`, `src/skinPectoral.js`, `src/vamWriteback.js`, `physx-js-webidl` (PhysX 5.12 WASM) |
| 驱动方式 | 局部角向/轴向耦合动力学 + 封闭曲面体积投影与防翻转保护 | 每侧主刚体 D6 关节 + 表层运动学目标牵引的软体刚体群 + 距离弹簧与力反馈 |
| 几何调节 & 服装承托 | 完整支持 8 项几何微调与服装承托/压紧约束 | 忠实保留关节/软体原生参数行为，体积读数仅作观测不反向修正网格 |
| 适用场景 | 日常交互、承托对比、服装联动与大幅度动作稳定性测试 | 关节/软体刚体机制实验与 A/B 求解器对照 |

---

## 3. 混合布料求解（NeDO WebGPU + 经典布料）

- **神经网络求解器 (`src/nedoCloth.js`, `src/nedoMesh.js`)**
  - 集成 `nedo-web-sim` 0.7.0 与内嵌的 `nedo-2026-12-05` 可形变权重（113,574 参数），在 WebGPU 上异步求解服装三角网格的拉伸、弯曲与重力响应。
  - JiggleScope 负责将厘米坐标转换至米制、用固定锚点与弹簧追踪运动躯干，并叠加接缝约束、皮肤碰撞防穿透与手动拖拽交互。
- **经典布料回退 (`src/drape.js`, `src/nativeCloth.js`, `src/lowerCloth.js`)**
  - 在启动首帧、无 WebGPU 硬件、执行解扣/脱衣动作或播放历史回放时，自动无缝回退至纯 CPU/WASM 经典布料求解器。
