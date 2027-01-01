# JiggleScope · 实时软组织与神经网络布料模拟

[![X](https://img.shields.io/badge/X-@ChengBroth67598-000000?logo=x&logoColor=white)](https://x.com/ChengBroth67598)
[![Code License: MIT](https://img.shields.io/badge/Code-MIT-55e5c7.svg)](LICENSE)
[![Assets License: CC BY-NC-SA 4.0](https://img.shields.io/badge/Assets-CC%20BY--NC--SA%204.0-orange.svg)](LICENSE-ASSETS.md)
[![WebGL 2](https://img.shields.io/badge/WebGL%202-Three.js-blue)](https://threejs.org/)
[![WebGPU](https://img.shields.io/badge/Cloth-WebGPU%20NeDO-7b61ff)](https://zhoujingyu.com/nedo/)

**JiggleScope** 是一个运行在浏览器本地的实时 3D 软组织动力学与布料物理模拟器，基于 **Three.js + WebGL 2 + PhysX 5.12 (WASM) + WebGPU NeDO 神经网络布料** 构建，支持打包为单个完全离线的 HTML 文件。

> **作者 / 更新动态**：关注 X（Twitter） [@ChengBroth67598](https://x.com/ChengBroth67598) 获取演示视频与版本更新。
>
> **内容提示 (18+)**：本项目为 3D 软组织与服装物理模拟研究工具，默认以运动内衣穿着状态启动，同时包含可选的人体皮肤与躯干细节贴图（来源于社区 Creative Commons 资源）。

---

## 核心特性

- **双物理求解引擎实时切换**：内置 **体积保持求解器** 与浏览器端 **NVIDIA PhysX 5.12 WebAssembly** 关节/软体求解路径，支持同动作、同机位 **A / B 同步对比**。
- **WebGPU 神经网络布料（NeDO）**：内嵌离线 [NeDO](https://zhoujingyu.com/nedo/) 可形变神经网络权重，在支持 WebGPU 的浏览器中实时求解衣物拉伸、弯曲与垂坠，不支持时自动回退至经典布料求解器。
- **社区 CC 皮肤与外观组件**：内置开箱即用的社区 CC 皮肤材质（PetaZwega Sam 皮肤与躯干贴花 **CC BY**）、12 款青筋纹路（SCAMP **CC BY**）、17 款胸贴（Korisaki **CC BY**）以及 2K 精油高光层（SupaRioAmateur **CC BY-NC-SA**），并在「组件」面板一键开关与调节。
- **直接手势与工具交互**：支持轨道视角、躯干拖拽、软组织抓取、按压、手掌挤压、布料拉扯/滑动及外衣/胸贴切换，全程在本地实时计算。
- **零外部运行时依赖**：执行 `npm run build` 即可生成可直接双击打开的单文件 `JiggleScope.html` 以及可直接部署至静态站点的 `dist/` 目录。

---

## 快速开始

环境要求：**Node.js 24+**（以及支持 WebGL 2 的现代浏览器；启用神经网络布料需支持 WebGPU）。

```bash
# 1. 安装主依赖与 PhysX WebAssembly 运行时依赖
npm ci
npm ci --prefix tools/physx --ignore-scripts

# 2. 构建公开完整版（含 CC 社区皮肤、青筋、胸贴与精油，输出 JiggleScope.html 与 dist/index.html）
npm run build

# 3. 本地预览（或直接用浏览器打开 JiggleScope.html）
npm run serve
```

### 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run build` | 构建公开 CC 完整单文件 `JiggleScope.html` 与 `dist/index.html`（含皮肤、青筋、胸贴、精油） |
| `npm run build:lite` | 构建无贴图素模版 `JiggleScope-Lite.html`（仅 21 MB，保留 PhysX + NeDO + HS 散射） |
| `npm run build:volume` | 构建最轻量的纯体积保持素模版 `JiggleScope-Volume.html`（仅 12 MB，不含 PhysX WASM） |
| `npm run serve` | 在 `http://127.0.0.1:4196/` 启动本地预览服务 |
| `npm test` | 运行全部单元测试（Node Test Runner） |
| `npm run check` | 运行单元测试 + 构建 + 产物完整性校验 |
| `npm run test:browser` | 使用本地 Chrome + Playwright 运行浏览器端烟雾测试 |

---

## 交互与快捷键

| 按键 / 操作 | 功能 |
| --- | --- |
| 右键拖动 / 滚轮 / `F` | 环绕旋转 / 缩放 / 重置视角 |
| `1` / `2` | 旋转模型 / 移动躯干 |
| `3` / `4` / `5` | 抓取软组织 / 按压 / 手掌挤压（`Esc` 松开全部接触） |
| `6` / `7` / `8` | 拉起布料 / 滑动布料 / 切换外衣或胸贴 |
| `Space` / `.` / `R` | 暂停与继续 / 单步前进 / 重新开始 |
| `/` / `Ctrl+Z` / `Ctrl+Shift+Z` | 搜索参数 / 撤销 / 重做 |

---

## 目录结构

```text
├── build.mjs                 # 单文件与静态站点构建脚本
├── src/                      # 渲染、软体/PhysX/NeDO 物理求解、工作台 UI 与几何缓存
├── assets/cc-packs/          # 社区 CC 皮肤、青筋、胸贴与 2K 精油材质包（不含专有游戏资产）
├── test/                     # 单元测试套件（266+ 用例）
├── tools/                    # 编译、校验与浏览器烟雾测试工具
├── reference/                # 单元测试清单与参考物理预设
└── docs/ARCHITECTURE.md      # 求解器与系统架构简述
```

更多物理求解器与布料混合架构说明见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

---

## 开源协议与致谢

本项目采用 **代码 / 资产双轨开源协议**：

- **自有源码**：[MIT License](LICENSE)（允许自由使用、修改与分发）。
- **衍生 3D 模型与内置社区材质**（`src/*Data.js`、`reference/`、`assets/cc-packs/`）：[CC BY-NC-SA 4.0](LICENSE-ASSETS.md)（署名、非商用、相同方式共享）。
  - 皮肤与躯干贴花：PetaZwega `Sam.10`（CC BY 4.0，含 IP / Switch 贴花署名）
  - 青筋纹路：SCAMP `Breast Veins 1.1`（CC BY 4.0）
  - 胸贴：Korisaki `Pasties v2`（CC BY 4.0）
  - 精油高光层：SupaRioAmateur `Geoshell Oily Skin v8`（CC BY-NC-SA 4.0，纹理：Mustard & Nagoonimation）
  - 角色体型与物理预设：Lox `Aofie V2`（CC BY-NC-SA 4.0）、Mango `Moon Priestess`（CC BY-NC-SA 4.0）、PetaZwega `Milk Truck Arrival 2.1`（CC BY-NC 4.0）、MeshedVR `PresetsPack 2`（CC BY 4.0）
  - **严格剥离说明**：本仓库不包含任何 Virt-A-Mate 游戏本体专有贴图（`RenTina`）、`PC` 商业插件遮罩（`Hunting-Succubus`）或 `CC BY-ND` 服装资产。
- **上游项目与开源依赖**：基于 [dubiousvibecoder/JiggleLab](https://github.com/dubiousvibecoder/JiggleLab) 改编，完整依赖声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
- **作者 X（Twitter）**：[@ChengBroth67598](https://x.com/ChengBroth67598)
