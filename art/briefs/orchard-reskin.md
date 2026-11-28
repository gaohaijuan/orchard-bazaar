# 果园集市换皮：Flower Sort 的图逐张换成 A 果园集市

> 2026-11-29 用户选定第四轮 A「果园集市」（效果图 `art/raw/round4/A_orchard/`：style_sheet、mockup_game、mockup_home、mockup_result），并决定用 Flower Sort（`flowersort2-main.zip`）的整套代码，「只需要安排 Codex 做新的 UI 切图，去替换就可以了」。

## 做法

- 每张位图**同名、同尺寸、同格式**替换，主体在画布里的位置和大小对齐原图（不透明区域包围盒误差 ≤ 4%），代码不用改。
- 画风照 A：软胶 / 黏土质感、柔和顶光、哑光到缎面、一小块柔光高光、柔和接触阴影、熟透的自然色、阳光果园集市；不写字、不出现花；水果和道具没有脸，只有吉祥物和主题关的猫、鸟有脸。
- 透明边按颜色混合比例还原，不用硬阈值抠图。进包后跑 `./run.sh art-compress`、`./run.sh meta`、`./run.sh check`。

## 10 种水果（颜色号 = 规则层的颜色号 = 文件名里的数字）

| 号 | 水果 | 主色 | 原来的花 |
|---|---|---|---|
| 0 | 苹果 | 红 `#E8453C` | 红虞美人 |
| 1 | 柠檬 | 黄 `#F5C928` | 向日葵 |
| 2 | 蓝莓 | 蓝 `#3F5FC8` | 勿忘我 |
| 3 | 梨 | 黄绿 `#9CC53B` | 四叶草 |
| 4 | 葡萄 | 紫 `#8E4FC0` | 紫罗兰 |
| 5 | 桃子 | 桃粉 `#F4908E` | 樱花 |
| 6 | 小西瓜 | 深绿 `#2F8A4A` | 桔梗 |
| 7 | 橙子 | 橙 `#F5841F` | 万寿菊 |
| 8 | 椰子 | 棕 `#8A5530` | 秋英 |
| 9 | 樱桃（一对） | 酒红 `#A3213A` | 郁金香 |

图换完以后 `config/game_ui.json` 的 `flowers.kinds[].petal` 等颜色（光点、发光、绳子染色用）跟着改成上表的颜色，名字改成水果名。

## 分批（Codex 在 win-orca 上出，Claude 验收）

| 批 | 内容 | 张数 |
|---|---|---|
| 1 局内水果和果篮 | `ui/flower/f_0..9、f_coin、f_hidden`，`ui/pot/pot_0..9、pot_coin、pot_park、full_0..9、full_coin` | 35 |
| 2 场景和棋盘部件 | `ui/bg/home、chapter_1..8`，`boot/bg`，`ui/board/rail、rope、rope_end、panel、tab、plaque、vine、logo`，`boot/logo`，`ui/result/wreath、plaque` | 22（缩略图 `ui/bg/thumb/` 由 Claude 从大图缩） |
| 3 界面图标 | `ui/icon/` 全部 | 33 |
| 4 主题关和吉祥物 | `ui/theme/cat_0..9、bird_0..9`，`card/m_cheer` | 21 |
| 5 收藏卡（待定） | `card/c01..c48`：现在是 48 种花，要换题材就得连卡名、`cards.json`、12 种语言的 `CARD_*` 一起换，先问用户 | 48 |

还没排的：应用图标 `art/approved/logo/logo_1024.png`（→ `./run.sh native-icons`）、商店图标和上架图 `store/`、平面部件 `ui/skin/`（程序画，沿用）。标志 `board/logo`、`boot/logo` 先出不带字的图形，名字定了再加字。
