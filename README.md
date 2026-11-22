# 星环充能站（Star Ring Charge Station）

竖屏休闲手游：把能量核心沿导轨排序，用同色核心填满充能舱，达到本关充能目标即可过关。代号 `starringcharge`。

Cocos Creator 3.8.8 + TypeScript，一个仓库出微信小游戏、iOS、Android、网页版。基于开发底座 [game-scaffold](https://github.com/crazyniu/game-scaffold)：界面、外围系统、平台层、打包照底座用，只换玩法、美术、数值和文案。

## 现在到哪一步

- 底座已并入，游戏身份（名字、代号、包名占位）已改，`./run.sh check` 全绿。
- 玩法规则、前 50 关排布、局内表现已写进 [`docs/01`](docs/01-玩法与外围系统.md) 第 1–3 节。
- 排序玩法在 `client/assets/scripts/core/flower/`，充能主题的棋盘在 `game/board.ts`。首批 50 关及降档参考解可用 `./run.sh level-verify` 校验。

美术方向见 [风格锚定任务单](art/briefs/star-ring-anchor.md)。

## 文档

| 文档 | 内容 |
|---|---|
| [`CLAUDE.md`](CLAUDE.md) | AI 的工作规则、硬性约束、常用命令 |
| [`docs/01-玩法与外围系统.md`](docs/01-玩法与外围系统.md) | **玩法规则、关卡排布、局内表现**（第 1–3 节）；外围系统（第 4–7 节） |
| [`docs/02-玩法接入与关卡.md`](docs/02-玩法接入与关卡.md) | 玩法怎么接进底座、关卡节奏的原则 |
| [`docs/00`](docs/00-新游戏开工清单.md)、[`03`–`10`](docs/) | 开工清单、美术、架构、开发规范、发布、里程碑、界面 |

### 参考资料（只用来弄清规则和难度量级，不照搬）

- [同品类游戏的截图、录像与玩法整理](docs/reference/sort-streak.md)
- [原版金币、道具价格与广告奖励](docs/sort-streak-coins.md)
- [原版主页、升级解锁与奖励](docs/sort-streak-progression.md)
- [原版求解器与逐局搜索结果](docs/sort-streak-solver.md)
- [玩法与代码模块研究](docs/sort-streak-code-study.md)
- [关卡加载与难度](docs/sort-streak-level-analysis.md)
- [主线 125 关难度速查](docs/reference-mainline-profiles.md)、[主线逐关指标](docs/reference-level-catalog.csv)、[其他题库指标](docs/reference-side-catalog.csv)
- [`reference/godot/`](reference/godot/)：规则的 Godot 原型（`core/flower_board.gd`）和 8 道原创题（`levels/campaign.json`）。Cocos 版的规则按 `docs/01` 写，和原型不一样的地方以 `docs/01` 为准

名称、画面、关卡题面全部原创；参考游戏的截图和录像不得当出图参考、不得放进游戏。

## 快速开始

```bash
cd client && npm ci && cd ..
./run.sh check            # Linux / Mac：类型检查 + 测试 + 资源检查
./run.sh                  # Mac（装了 Cocos Creator 3.8.8）：构建网页版并在浏览器里试玩
./run.sh lan              # 同上，服务开在内网，手机扫地址就能玩
./package.sh              # Mac：打包微信 / iOS / Android / 网页版
```

界面层的类型检查需要 Cocos 的类型声明（不进仓库）：从 npm 的 `@cocos/creator-types@3.8.8` 取 `engine/cc.d.ts` 放到 `client/.cc-types/`，再建 `cc.env.d.ts`（声明 `cc/env` 的 `DEBUG` 等常量）和 `cc.custom-macro.d.ts`（写 `export {}`）。没有时 `./run.sh check` 跳过这一项。

## 目录

```
CLAUDE.md  AGENTS.md  PROMPT.md     # AI 规则
game.json                           # 游戏身份（名字、包名、广告位、appid、语言）
run.sh  package.sh                  # 一键运行 / 打包
docs/                               # 00 开工清单 … 10 开发底座；参考资料
i18n/strings.csv                    # 文案（每种语言一列）
client/                             # Cocos 工程（scripts：core / services / platform / ui / game / pages / devtools）
reference/godot/                    # 规则原型（只作对照）
tools/  store/  art/                # 工具、上架文案、出图需求
```

## 还是占位的

收藏册卡面沿用底座占位图。包名为 `com.example.starringcharge`，广告位为 Google 官方测试 ID。按 `docs/00` 第 1、5、8 步替换。

## 许可

字体：荆南麦圆体（SIL OFL，`client/licenses/`）。音效：自合成、FluidR3_GM（MIT）、Kenney（CC0），许可在 `client/tools/audio/`。
