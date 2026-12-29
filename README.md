# JiggleScope · 乳摇观察室

同一件运动内衣，承托参数调成两倍，起跳时的晃动会减半吗？

JiggleScope 是一个在浏览器里运行的 3D 物理实验。把同一段动作放在左右两侧，只改一个参数，就能观察胸部软组织和衣物在起跳、落地和停稳时的变化。还可以用鼠标拉起布料，再松手观察回弹。

项目使用 Three.js 和 WebGL 2 渲染。身体与布料分别求解，支持 WebGPU 的设备可选用 NeDO 模拟布料的拉伸和弯曲。实验数据仅描述模型在指定参数下的表现。

目前这里提供项目介绍，在线体验版尚未发布。

## About

JiggleScope is a browser-based 3D physics experiment. Compare the same jump side by side, change the garment support setting, and watch how breast tissue and fabric settle after landing. You can also pull the fabric with a mouse and release it to see how it springs back.

This repository currently contains the project overview. The interactive demo is not yet public.

## 致谢 · Credits

JiggleScope 基于 [dubiousvibecoder 的 JiggleLab](https://github.com/dubiousvibecoder/JiggleLab) 独立改编。感谢原作者的工作。

JiggleScope is an independent adaptation of [JiggleLab by dubiousvibecoder](https://github.com/dubiousvibecoder/JiggleLab).

布料模拟还使用了 [NeDO](https://zhoujingyu.com/nedo/) 和 [NeDO Web Sim](https://github.com/scottstts/NeDO-Web-Sim)。
