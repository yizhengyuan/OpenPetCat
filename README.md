<div align="center">

<img src="./public/favicon.svg" width="72" height="72" alt="OpenPetCat Logo" />

# OpenPetCat

**开源、极简、纯静音、打开即撸的网页云吸猫模拟器**  
*An open-source, ultra-tactile, pure-silent virtual cat petting simulator powered by WebGL fur-flow shaders, soft-body spring physics, and articulated tail chains.*

[![Live Demo](https://img.shields.io/badge/Live%20Demo-在线试玩-a64a32?style=for-the-badge)](http://139.199.89.3:8080/openpetcat/)
[![License: MIT](https://img.shields.io/badge/License-MIT-3b6e5c?style=for-the-badge)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178c6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![WebGL](https://img.shields.io/badge/WebGL-Fur%20Shader-990000?style=for-the-badge&logo=webgl&logoColor=white)](./src/engine/furSurface.ts)
[![React 19](https://img.shields.io/badge/React-19-149eca?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)

<br />

<a href="http://139.199.89.3:8080/openpetcat/">
  <img src="./docs/screenshots/01-hero-black-cat.jpg" alt="OpenPetCat Hero — Black Cat on Sunlit Cushion" width="96%" />
</a>

<br />

**[立即在线体验 Live Demo](http://139.199.89.3:8080/openpetcat/)** · **[快速本地运行](#-快速开始)** · **[技术实现拆解](#-核心技术原理)** · **[贡献新猫咪](./CONTRIBUTING.md)** · **[新玩法路线图](#-roadmap逐渐探索的新玩法)**

</div>

---

## ✨ 为什么做 OpenPetCat？

受到 [petthecat.io](https://petthecat.io/) 极佳触感的启发，我们用 **100% 原创代码 + 原创写实素材** 完整复刻并开源了一套轻量级网页云吸猫引擎：

- **打开即撸、纯静音无打扰**：无弹窗、无广告、无账号、无音频外放尴尬——适合办公摸鱼、深夜放松、学习间隙随时吸一口。
- **真实级毛发与光影触感**：离屏 WebGL `76×48` 网格驱动单张 1440px 俯拍猫图，四指独立压陷、顺毛丝滑反光、逆毛炸毛分缕、真轮廓双层贴地柔影与跨层午后窗光融合。
- **极低资产门槛，方便社区共创**：引擎内核（`src/engine/`）零 React 依赖；新增一只猫咪只需标准俯拍抠图（猫身 + 尾巴）与几行性格配置即可接入全部物理互动。

---

## 🖼️ 实机画面一览

<table>
  <tr>
    <td width="50%">
      <img src="./docs/screenshots/01-hero-black-cat.jpg" alt="男性手 × 煤球黑猫" />
      <p align="center"><b>男性手 × 煤球黑猫（短毛）</b><br /><sub>阳光亚麻垫 · 丝滑短毛光泽 · 银壳皮带腕表与深炭灰针织袖</sub></p>
    </td>
    <td width="50%">
      <img src="./docs/screenshots/02-ragdoll-woman-hand.jpg" alt="女性手 × 仙女布偶" />
      <p align="center"><b>女性手 × 仙女布偶（长毛）</b><br /><sub>一键切换男女手 · 杏仁裸粉美甲与珍珠细链 · 长毛分缕质感</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="./docs/screenshots/03-ginger-tangerine-pat.jpg" alt="大橘猫 × 头顶橘子 × 拍屁屁连击" />
      <p align="center"><b>大橘猫 × 头顶橘子 × 邦戈拍屁屁连击</b><br /><sub>干饭王大橘最爱拍屁屁 · 实时翘臀回弹与连击波纹</sub></p>
    </td>
    <td width="50%">
      <img src="./docs/screenshots/04-tatami-feather-wand.jpg" alt="日式榻榻米 × 皇冠 × 逗猫棒" />
      <p align="center"><b>日式和室榻榻米 × 小皇冠 × 逗猫棒</b><br /><sub>弹簧物理羽毛逗猫棒 · 转头锁定猎物并触发扑咬</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="./docs/screenshots/05-moonlight-laser.jpg" alt="月光暗色模式 × 酷墨镜 × 激光笔" />
      <p align="center"><b>月光模式 × 原木书桌 × 酷墨镜 × 激光笔</b><br /><sub>一键切入月光暗色主题 · 红点诱捕扑咬 · 静置进入打盹 Zzz</sub></p>
    </td>
    <td width="50%">
      <img src="./docs/screenshots/06-petting-journal.jpg" alt="撸猫手账与彩蛋图鉴" />
      <p align="center"><b>撸猫手账、亲密度与 8 个隐藏彩蛋</b><br /><sub>本地 localStorage 存档 · 图鉴收集 · 心愿任务赚小鱼干 · 明信片 PNG 导出</sub></p>
    </td>
  </tr>
</table>

---

## 🎮 完整功能清单（Phase 1）

| 类别 | 已实现功能 |
| :--- | :--- |
| **3 只原创猫咪** | 煤球黑猫（短毛丝滑）、大橘猫（短毛干饭王 & 拍屁屁狂热）、仙女布偶（长毛毛流分缕） |
| **4 种交互工具** | 徒手撸猫（四指细腻梳理）、逗猫棒（弹簧绳羽绒）、激光笔（晃动触发扑咬）、拍屁屁（邦戈连击与翘臀回弹） |
| **手部与体型定制** | 底部工具栏一键切换 **男性手 / 女性手**（各自包含悬停张开 + 按下轻握双态）、肤色明暗滑块、猫咪整体大小与**圆润胖瘦滑块** |
| **7 种动态配饰** | 头顶橘子 🍊、小皇冠 👑、酷墨镜 🕶️、红绳铃铛 🔔、蝴蝶结 🎀、必胜头带 🎌、落樱花瓣 🌸（实时跟随呼吸/转头/伸懒腰） |
| **多场景与明信片** | 4 套原创俯拍场景（午后阳光亚麻垫 / 日式榻榻米 / 原木书桌 / 月球表面）+ **本地上传任意照片作背景** + **一键导出高清纪念明信片 PNG** |
| **轻量游戏化** | 5 级亲密度成长、8 种轮换「猫猫心愿」赚小鱼干、8 个隐藏彩蛋（伸大懒腰、邦戈拍屁屁狂热、耳后痒痒开关、尾巴抗议、午夜月光打盹等）、中英双语切换 |
| **快捷操作** | `Space` 自动轻撸猫背 · `T` 撩尾巴 · `P` 拍屁屁 · 全屏沉浸模式 |

---

## 🧠 核心技术原理

OpenPetCat 没有使用厚重的 3D 模型或预渲染视频，全量打包（含 React + UI 图标）仅 **~103 KB gzip**，核心由 5 层轻量图形管线组成：

1. **离屏 WebGL 毛流着色器（[`FurSurface`](./src/engine/furSurface.ts)）**
   - 构建 `76×48` 三角网格（3,773 顶点），支持无 WebGL 环境自动降级 Canvas 2D。
   - 启动时直接从 1440px 原生猫图提取定向高频毛丝图（`R`）与长毛分缕向量/脊线图（`G/B/A`）；片元着色器结合每顶点 `lighting` 与 `lift` 实时渲染**指腹压陷暗影、顺毛丝绸反光与逆毛炸毛分缕**。
2. **160 Hz 子步进软体与四指触点物理（[`BodyPhysics`](./src/engine/bodyPhysics.ts)）**
   - 使用 160 Hz 子步进阻尼弹簧（Damped Harmonic Oscillator）模拟皮肉剪切、胸腔呼吸、耳朵独立抽动、伸大懒腰、激光扑咬与拍屁屁翘臀。
   - 模拟食指/中指/无名指/小指 **4 个独立指腹触点**，抚摸后在顶点数组留下持续 ~2 秒的柔和毛流梳理记忆。
3. **13 节点自动中心线物理摆尾（[`TailPhysics`](./src/engine/tailPhysics.ts)）**
   - 独立尾巴贴图在根部羽化衔接，由自动提取的 13 节点中心线构成骨骼链，经仿射三角带实时形变；随心情慢摆、狩猎急抖、拍屁屁上翘或触发尾巴抗议。
4. **真轮廓双层贴地柔影 + 跨层窗光融合（[`CatStageEngine`](./src/engine/CatStageEngine.ts)）**
   - 实时采集变形后的猫身与尾巴轮廓生成双层接触环境光遮蔽阴影（贴腹柔影 + 斜向环境影），并在日光模式下叠加柔和 `soft-light` 斜向窗光，彻底告别“抠图贴纸感”。
5. **macOS Apple Vision 神经抠图 + 边缘去灰边管线（[`scripts/build_assets.py`](./scripts/build_assets.py)）**
   - 使用 `VNGenerateForegroundInstanceMaskRequest` 做毛发级神经抠图，结合影棚底色反算去灰边（Color Decontamination）与 BFS 尾巴中心线自动追踪。

---

## 📂 项目结构

```text
OpenPetCat/
├── docs/screenshots/          # README 实机展示截图
├── public/assets/
│   ├── cats/{kuro,ginger,ragdoll}/  # 每只猫仅需 body.webp + tail.webp + swatch.webp
│   ├── hands/                       # 男性手 / 女性手（open + grip 双态）
│   └── rooms/                       # 4 套原创俯拍场景背景
├── scripts/
│   ├── matte.swift                  # macOS Apple Vision 毛发级神经抠图工具
│   └── build_assets.py              # 去灰边 + 身体/尾巴羽化拆分 + 13 节点骨架提取
└── src/
    ├── engine/                      # 零 React 依赖的独立核心引擎
    │   ├── furSurface.ts            # 离屏 WebGL 76×48 毛流着色器 + 2D 降级
    │   ├── bodyPhysics.ts           # 160 Hz 软体弹簧与四指毛流梳理求解器
    │   ├── tailPhysics.ts           # 13 节点物理摆尾与仿射三角带形变
    │   ├── coatOutline.ts           # 透明通道热区分类（头/耳/背/屁屁）
    │   ├── accessories.ts           # 实时追踪形变锚点的 7 种程序化配饰
    │   ├── handRenderer.ts          # 男女双态手部渲染 + 袖口无缝延伸 + 逗猫棒/激光笔
    │   ├── particles.ts             # 爱心、星光、拍打波纹、小鱼干与 Zzz 粒子
    │   └── CatStageEngine.ts        # 渲染主循环与指针/触控/键盘交互桥接
    ├── data/                        # 猫咪 CatPack 注册表、场景、任务与中英 i18n
    ├── store/                       # localStorage 本地持久化
    └── components/                  # React 19 + Tailwind v4 轻量界面与明信片合成器
```

---

## 🚀 快速开始

### 本地开发

```bash
git clone https://github.com/yizhengyuan/OpenPetCat.git
cd OpenPetCat
npm install
npm run dev
```

打开浏览器访问 `http://localhost:5173/` 即可直接开撸。

### 生产构建与零配置静态部署

```bash
npm run build
```

项目已配置相对路径 `base: "./"`，生成的 `dist/` 目录可直接部署到 **Nginx 子路径、GitHub Pages、Vercel、Cloudflare Pages 或任意静态托管平台**，无需后端服务。

---

## 🗺️ Roadmap（逐渐探索的新玩法）

- [x] **Phase 1 — 单猫极致手感 MVP**
  - WebGL 实时毛流着色器、四指梳理、13 节点摆尾、3 只原创猫、4 工具、男女手一键切换、7 种配饰、4 场景 + 本地传图、明信片 PNG 导出、纯静音零打扰体验
- [ ] **Phase 2 — 差异化出圈玩法**
  - **BYOC（Bring Your Own Cat）**：上传自家猫咪俯拍照，浏览器端自动抠图并标定锚点，一键生成专属电子猫
  - **多猫同屏猫咖模式**：多只猫趴在同一张垫子上抢小鱼干、抢激光点、互相贴贴或哈气
  - **摸鱼番茄钟伴侣**：桌面小窗常驻、敲键盘耳朵微动、每 25 分钟伸个大懒腰提醒起身喝水
- [ ] **Phase 3 — 开源共创生态**
  - 社区 CatPack 市场规范（提 PR 放 3 张图 + 1 段 JSON 即可贡献新猫）
  - 多人联机云吸猫（WebRTC 同屏多只手协作吸同一只猫）
  - 可选 AI 内心 OS 气泡（根据你的撸法生成傲娇猫猫弹幕）

---

## 🤝 参与贡献

欢迎提交 Issue 提出新玩法脑洞，或提交 PR 贡献新的猫咪品种（CatPack）、新配饰与新场景！详细规范见 [CONTRIBUTING.md](./CONTRIBUTING.md)。

## 📄 开源协议

本项目基于 [MIT License](./LICENSE) 开源，全部源码与内置图像素材均为原创，欢迎自由学习、二次创作与分享。
