# JiggleScope · 实时软组织与神经网络布料模拟

[![X](https://img.shields.io/badge/X-@ChengBroth67598-000000?logo=x&logoColor=white)](https://x.com/ChengBroth67598)
[![License: MIT](https://img.shields.io/badge/License-MIT-55e5c7.svg)](LICENSE)
[![WebGL 2](https://img.shields.io/badge/WebGL%202-Three.js-blue)](https://threejs.org/)
[![WebGPU](https://img.shields.io/badge/Cloth-WebGPU%20NeDO-7b61ff)](https://zhoujingyu.com/nedo/)

**JiggleScope** 是一个运行在浏览器本地的实时 3D 软组织动力学与布料物理模拟器，基于 **Three.js + WebGL 2 + PhysX 5.12 (WASM) + WebGPU NeDO 神经网络布料** 构建，支持打包为单个完全离线的 HTML 文件。

> **作者 / 更新动态**：关注 X（Twitter） [@ChengBroth67598](https://x.com/ChengBroth67598) 获取演示视频与版本更新。

---

## 核心特性

- **双物理求解引擎实时切换**：内置 **体积保持求解器** 与浏览器端 **NVIDIA PhysX 5.12 WebAssembly** 关节/软体求解路径，支持同动作、同机位 **A / B 同步对比**。
- **WebGPU 神经网络布料（NeDO）**：内嵌离线 [NeDO](https://zhoujingyu.com/nedo/) 可形变神经网络权重，在支持 WebGPU 的浏览器中实时求解衣物拉伸、弯曲与垂坠，不支持时自动回退至经典布料求解器。
- **直接手势与工具交互**：支持轨道视角、躯干拖拽、软组织抓取、按压、手掌挤压、布料拉扯/滑动及外衣切换，全程在本地实时计算。
- **参数工作台 & 实时图表**：内置快捷参数、搜索（`/`）、撤销/重做（`Ctrl+Z`）、自定义预设与 URL 分享、位移/速度/加速度实时波形图、30 秒回放与浏览器内录像。
- **零外部运行时依赖**：执行 `npm run build` 即可生成可直接双击打开的单文件 `JiggleScope.html` 以及可直接部署至 GitHub Pages 的 `dist/` 目录。

---

## 快速开始

环境要求：**Node.js 24+**（以及支持 WebGL 2 的现代浏览器；启用神经网络布料需支持 WebGPU）。

```bash
# 1. 安装主依赖与 PhysX WebAssembly 运行时依赖
npm ci
npm ci --prefix tools/physx --ignore-scripts

# 2. 构建公开单文件版（输出 JiggleScope.html 与 dist/index.html）
npm run build

# 3. 本地预览（或直接用浏览器打开 JiggleScope.html）
npm run serve
```

### 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run build` | 构建公开无贴图单文件 `JiggleScope.html` 与静态部署目录 `dist/` |
| `npm run build:volume` | 构建更轻量的纯体积保持版 `JiggleScope-Volume.html`（不含 PhysX WASM） |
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
| `6` / `7` / `8` | 拉起布料 / 滑动布料 / 切换外衣或肩带 |
| `Space` / `.` / `R` | 暂停与继续 / 单步前进 / 重新开始 |
| `/` / `Ctrl+Z` / `Ctrl+Shift+Z` | 搜索参数 / 撤销 / 重做 |

---

## 目录结构

```text
├── build.mjs                 # 单文件与静态站点构建脚本
├── src/                      # 渲染、软体/PhysX/NeDO 物理求解、工作台 UI 与内置几何缓存
├── test/                     # 单元测试套件（265+ 用例）
├── tools/                    # 编译、校验、浏览器烟雾测试与可选本地打包工具
├── assets/                   # 渲染可见性掩码等基础资源
├── reference/                # 单元测试清单与参考物理预设
└── docs/ARCHITECTURE.md      # 求解器与系统架构简述
```

更多物理求解器与布料混合架构说明见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

> **关于可选本地扩展素材**：本公开仓库不包含任何第三方私有贴图、原始 `.var` 包或高风险外置素材。默认构建开箱即用，采用内置次表面散射与素模材质；如需在本机自备资产生成扩展离线包，可参考 `tools/pack-*.py` 并将结果放入被 `.gitignore` 忽略的 `.research/` 目录后执行 `npm run build:local`。

---

## 开源协议与致谢

- 本项目自有代码采用 [MIT License](LICENSE) 开源。
- 项目基于 [dubiousvibecoder/JiggleLab](https://github.com/dubiousvibecoder/JiggleLab) 改编，感谢原作者。
- 所集成的开源库（Three.js、Lucide、Manrope、NeDO Web Sim、physx-js-webidl、NVIDIA PhysX）及衍生数值几何数据的完整署名与各自许可条款请参见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
- 作者 X（Twitter）：[@ChengBroth67598](https://x.com/ChengBroth67598)
