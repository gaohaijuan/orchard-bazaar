# 取名（工作室基线第 49 条，用户层技能 10b「C0 取名」）

> 2026-11-29/30 查。三个名字分开定：品牌名（Logo、桌面图标下的字）、商店标题（「品牌名: 关键词」，≤ 30 字符，关键词以后可调）、包名（发布后不能改）。

## 现状
| 项 | 值 | 状态 |
|---|---|---|
| 品牌名 | **Orchard Bazaar**（14 字符；中文果园集市，日 果樹園マルシェ，韩 과수원 장터） | 保留：两个常见英文词、都是游戏里真有的题材（果园、集市），没有撞名和商标风险（见下） |
| 商店标题 | **Orchard Bazaar: Fruit Sort**（26 字符） | 保留：关键词表首选（见下） |
| 包名 | `com.tengdagames.orchardbazaar` | 已在 Play 建应用时绑定，不能改 |

## 撞名和商标
- App Store（美、英、日、德、巴西）：`name_check.mjs` 无同名、无包含。
- Google Play（en-US）：没有名字含 "Orchard Bazaar" 的应用；搜 "Orchard Market"、"Fruit Bazaar" 无同名游戏。
  同类里带 Orchard 的水果分类游戏：Orchard Sort（mrdou）、Orchard Sort: Fruit Jam、Fruit Sort Orchard Loop、Orchard Crop Sort；带 Bazaar 的：The Bazaar（Tempo Games）、一批货架分类 "Bazaar Sort"。我们的品牌名是两个词的组合，和它们都不同；标题里不放这些竞品名。
- WIPO 全球品牌库：完全匹配 0 条，没有同时含两个词的商标。
- USPTO：无 "Orchard Bazaar"；第 9、41 类只有单词近似（BAZAAR — Canonical，第 9 类；THE BAZAAR — AVY Entertainment，第 41 类；ORCHARD — Orchard Software，第 9 类）。
- EUIPO："Orchard Bazaar"、"Orchard Market" 0 条；近似只共用一个常见词（THE BAZAAR、Wild Bazaar、ORCHARD TOYS 等）。
- 结论：初筛风险低；正式商标查询按 `docs/06` 在公开上架前另做。

## 关键词表（Google Play en-US，fruit sort / rope sort / sort puzzle / color sort 前 25 个标题）
| 词 | 前 25 | 全部 77 |
|---|---|---|
| sort | 22 | 67 |
| puzzle | 14 | 43 |
| color | 9 | 40 |
| fruit | 6 | 12 |
| rope | 5 | 10 |
| water | 5 | 12 |

Play 自动补全："fruit sort" → fruit sort game / master / puzzle；"rope sort" → rope sort color puzzle / rope sort puzzle。

## 标题候选
1. **Orchard Bazaar: Fruit Sort**（26）——首选：正中补全词 fruit sort，最贴画面。
2. Orchard Bazaar: Sort Puzzle（27）——两个最高频词，竞争最激烈。
3. Orchard Bazaar: Rope Sort（25）——贴玩法，赛道小。

各语言标题见 `store/listing.md`（品牌名保持英文 / 日韩用本地名，关键词用当地说法）。
