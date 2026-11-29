# Flower Sort（原名花串串 / Garland Sort）

竖屏休闲手游：把挂在绳上的花按颜色挪到对应的盆下面，一根绳挂满自己颜色的花就收成一盆，收够目标盆数过关。代号 `flowersort`。

Cocos Creator 3.8.8 + TypeScript，一个仓库出两端：Android 上 Google Play，iOS 上 App Store，都只上海外。网页版供试玩。基于开发底座 [game-scaffold](https://github.com/crazyniu/game-scaffold)：界面、外围系统、平台层、打包照底座用，只换玩法、美术、数值和文案。

## 现在到哪一步

- 第一版的玩法都做完了：160 关、8 个世界（含玩家分档的各档题；第 7、8 个世界带进冰冻与阳光盆、长短绳、双排大棋盘）、特殊挑战、计时无尽、主题轮换，外围系统照底座。规则和数值见 [`docs/01`](docs/01-玩法与外围系统.md)。
- 网页版在 Mac 上跑通，正在试玩；iOS、Android 还没打包到真机。商店文案和上架图做好了。进度见 [`docs/07`](docs/07-里程碑.md)。

## 文档

| 文档 | 内容 |
|---|---|
| [`CLAUDE.md`](CLAUDE.md) | AI 的工作规则、硬性约束、常用命令 |
| [`docs/01-玩法与外围系统.md`](docs/01-玩法与外围系统.md) | **玩法规则、关卡排布、局内表现**（第 1–3 节）；外围系统（第 4–7 节） |
| [`docs/02-玩法接入与关卡.md`](docs/02-玩法接入与关卡.md) | 玩法怎么接进底座、关卡节奏的原则 |
| [`docs/00`](docs/00-新游戏开工清单.md)、[`03`–`10`](docs/) | 开工清单、美术、架构、开发规范、发布、里程碑、界面 |

### 玩法资料

- [玩法规则、关卡排布与经济配置](docs/01-玩法与外围系统.md)
- [125 关逐绳花序与补给](docs/campaign-flower-order.md)（`./run.sh level-gen` 生成）· [客户端关卡文件](client/assets/resources/config/levels/)
- [项目主页规格](docs/ux/home.md) · [局内交互](docs/ux/game.md) · [结算画面](docs/ux/result.md)
- [商店文案](store/listing.md) · [上架图定稿](store/posters/)

## 快速开始

```bash
cd client && npm ci && cd ..
./run.sh check            # Linux / Mac：类型检查 + 测试 + 资源检查
./run.sh                  # Mac（装了 Cocos Creator 3.8.8）：构建网页版并在浏览器里试玩
./run.sh lan              # 同上，服务开在内网，手机扫地址就能玩
./package.sh              # Mac 打包：1 iOS / 2 Android / 3 网页版
```

界面层的类型检查需要 Cocos 的类型声明（不进仓库）：从 npm 的 `@cocos/creator-types@3.8.8` 取 `engine/cc.d.ts` 放到 `client/.cc-types/`，再建 `cc.env.d.ts`（声明 `cc/env` 的 `DEBUG` 等常量）和 `cc.custom-macro.d.ts`（写 `export {}`）。没有时 `./run.sh check` 跳过这一项。

## 目录

```
CLAUDE.md  AGENTS.md  PROMPT.md     # AI 规则
game.json                           # 游戏身份（名字、包名、广告位、语言）
run.sh  package.sh                  # 一键运行 / 打包
docs/                               # 00 开工清单 … 10 开发底座、逐关花序
i18n/strings.csv                    # 文案（每种语言一列）
client/                             # Cocos 工程（scripts：core / services / platform / ui / game / pages / devtools）
tools/  store/  art/                # 工具、上架文案、出图需求
```

## 上架前还要填的

包名还没定（`game.json` 是 `com.example.starringcharge` 占位；这套代码来自 Flower Sort，不沿用它的 `dabudian.top.flowersort`、AdMob 应用和广告位、Firebase、Play 游戏服务）。`game.json` 里还空着、或还是 Google 测试值的：AdMob 应用 ID 和广告位、iOS Team ID、隐私政策网址、App Store ID、Android 上传密钥指纹（`docs/06` 第 6 节的清单；打上架包时 `tools/native/apply.mjs` 会列出来并停下）。

## 许可

字体：荆南麦圆体（SIL OFL，`client/licenses/`）。音效：自合成、FluidR3_GM（MIT）、Kenney（CC0），许可在 `client/tools/audio/`。
