# 第 10 种花（f_9 / pot_9 / full_9）

> 状态：**已出图、已进包**（2026-11-23，花种由 AI 定，用户授权；Codex 出图）。`f_9`、`pot_9`、`full_9` 在 `client/assets/resources/ui/`，原图和提示词在 `art/approved/board/flower_10*`、`pot_10*`、`full_pot_10*`。`game_ui.json` 的 `flowers.kinds` 已加第 10 项（petal `#7A3894`，取自花盆图），第 113 关已按 10 色重出。成品颜色比原定的 `#5B2A86` 亮一些（梅紫），灰度仍是十种里最深的。满盆按其他九个的盆宽（盆口下沿约 133 像素）和盆底（第 251 行）对齐。

## 定了什么

- **花种**：深紫色郁金香（杯形三瓣，和现有九种的圆盘形花都不一样，缩小也认得出）。
- **颜色**：深梅紫 `#5B2A86`（petal 色）。现有九种：红 `#F9293C`、黄 `#FCD304`、蓝 `#2A62FC`、绿 `#1BDC3F`、紫 `#A036FB`、粉 `#FB5BB4`、青 `#07D7F5`、橙 `#FC8403`、棕 `#A55433`。去色后是十种里最深的一种，和棕色、紫色在灰度下都分得开。
- 没选黄绿色铃兰：灰度和黄色向日葵太近。

## 要出的图

| 文件 | 内容 | 规格 |
|---|---|---|
| `ui/flower/f_9.png` | 第 10 种花，画法、外径、光照和 `art/approved/board/flowers_sheet.png` 的九种完全一致 | 192×192 透明底，正面，花占满画面 88% |
| `ui/pot/pot_9.png` | 同一个造型的空花盆，染成这种颜色（照 `pots_sheet.png`） | 和现有 `pot_0…pot_8` 同尺寸、透明底 |
| `ui/pot/full_9.png` | 满盆：`pot_9` 里开满一圆顶这种花，几片绿叶（照 `full_pots_sheet.png`） | 和现有 `full_0…full_8` 同尺寸、透明底 |

出图时附 `art/approved/board/flowers_sheet.png`、`pots_sheet.png`、`full_pots_sheet.png` 做参照（只参照质感、比例和光照）。品红 `#FF00FF` 底出图，按颜色混合比例还原透明边（`docs/03` 第 5 节），`client/tools/art/cut_sheet.py` 切图，`./run.sh art-compress`、`./run.sh meta`。

英文描述要点：same glossy soft-3D candy style as the attached flower sheet, top-left lighting, one small white highlight per petal, no black outlines, no leaves on the single flower, flat pure magenta #FF00FF background, no text, no watermark, no cast shadows, do not reference any existing game.

## 验收点

1. 十种花缩到 72 像素、去色（灰度）后两两分得开。
2. `pot_9` 和其它盆并排时造型、亮面位置一致。
3. 第 113 关试玩时十种颜色的绳和盆一眼分得开。
