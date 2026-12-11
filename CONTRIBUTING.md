# Contributing to OpenPetCat

感谢你对 **OpenPetCat** 的兴趣！我们非常欢迎社区贡献新的猫咪（CatPack）、配饰、场景、音效与新玩法。

## 1. 贡献一只新猫咪（CatPack 规范）

每只猫仅需 3 个静态文件放进 `public/assets/cats/<cat-id>/`：

1. `body.webp`：标准 `1440×810`（16:9）俯拍透明通道抠图，猫头朝左、趴卧居中，尾巴根部在约 `x = 75%` 处柔和羽化切出。
2. `tail.webp`：紧裁后的独立尾巴透明通道图，与 `body.webp` 在根部重叠约 `25–30px` 羽化过渡，避免摆尾时出现缝隙。
3. `swatch.webp`：`160×160` 猫头缩略图，用于底部选猫栏与手账图鉴。

如果你使用 macOS，可以直接把俯拍单色背景猫图交给内置工具链自动完成 Apple Vision 神经抠图 + 尾巴中心线 9 节点提取：

```bash
swiftc -O scripts/matte.swift -o scripts/matte
python3 scripts/build_assets.py
```

然后在 `src/data/cats.ts` 中新增一条 `CatPack` 配置（包含 `coat: "short" | "long"` 与性格权重 `personality`）即可自动接入 WebGL 毛流引擎与全部互动玩法。

## 2. 贡献新配饰

在 `src/engine/accessories.ts` 的 `drawAccessory()` 中添加新 `case`，直接使用引擎传入的实时形变坐标 `headPos`、`neckPos`、`backPos` 与 `headAngle`，即可自动跟随呼吸、转头、伸懒腰与扑咬动作。

## 3. 版权约定

提交的猫图、背景图与音频请确保为**本人原创拍摄/创作**或 **CC0 / Public Domain** 授权素材，请勿搬运受版权保护的第三方站点资源。
