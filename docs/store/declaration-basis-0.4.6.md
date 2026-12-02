# 果园集市 Android 申报依据表 · 0.4.6（versionCode 37）

> 用途：Play「应用内容」各项（隐私政策、应用访问权限、广告、内容分级、目标受众、数据安全、广告 ID、政府 / 金融 / 健康、交易者状态）和商店设置的依据。只写这个包里**实际启用**的内容。
> 标记：✅ = 已在包、代码或模拟器日志里核实；📄 = 依据官方文档；首版，没有「与上一版差异」。编写 2026-11-30。

## 0. 包
- **0.4.6（versionCode 37）相对 0.4.3：应用图标换成第 5 轮蓝底（安卓自适应三层）；QA 包加 UMP 调试地区开关（只认 .qa 包名，正式包不读）。清单、SDK、权限、数据收集不变，下面各节照旧适用。** 
- **0.4.6 签名 AAB**：`E:\work\orchard-android\0.4.6\orchardbazaar-v0.4.6-release-signed.aab`，69114053 字节，SHA-256 `55BB0960A6E429AFEE85F257BC005C7B34A5FAE2381E7788B0D2D6156B92FA0C` ✅；提交 `4741ba9`；包内 storeRelease=true、正式激励广告位、正式 AdMob 应用 ID ✅。以下 0.4.3 的一行为旧记录。
- 签名 AAB：`E:\work\orchard-android\0.4.3\orchardbazaar-v0.4.3-release-signed.aab`，68709719 字节，SHA-256 `A59703DA0D76675C3CA65533AD62A800E080C616CD6FE18DC09FA26FD9DE875C` ✅；提交 `0bfa7ff`。
- 包名 `com.tengdagames.orchardbazaar`，versionCode 34，versionName 0.4.3，minSdk 24，targetSdk 36 ✅（Play 后台读出）。
- 上传证书 SHA-256 `29:EF:C1:8E:CA:6C:E0:FC:17:4A:19:B1:85:20:B2:E6:3B:E6:88:E0:11:76:73:CA:EA:C1:22:B9:40:4F:45:1A` ✅（Play 应用签名开着）。
- 2026-11-30 已发布到内部测试轨道 ✅。

## 1. 清单与权限 ✅（0.3.1 包内 aapt2 逐项核对；0.3.1 → 0.4.3 原生代码、gradle、清单只改了版本号）
- 权限：INTERNET、ACCESS_NETWORK_STATE、ACCESS_WIFI_STATE、VIBRATE、`com.google.android.gms.permission.AD_ID`、WAKE_LOCK、`com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE`、FOREGROUND_SERVICE、`<包名>.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`。
- 没有：电话、位置、相机、麦克风、通讯录、存储、ACCESS_ADSERVICES_*、BILLING；没有 MobileAdsInitProvider（同意前不自动启动广告 SDK）。
- 默认值：`firebase_analytics_collection_enabled=false`、`firebase_crashlytics_collection_enabled=false`、`google_analytics_default_allow_*=false`（统计、崩溃上报在年龄题和同意判断之后才由代码打开）。

## 2. SDK
| SDK | 版本 | 作用 |
|---|---|---|
| Google Mobile Ads（`play-services-ads`） | 25.5.0 | 只有激励视频（插屏、横幅关掉，`ads.json`、`game.json` 广告位为空）✅ |
| UMP（`user-messaging-platform`） | 3.2.0 | 欧洲经济区、英国、瑞士的同意表单；AdMob 同意模式 ✅ |
| Firebase Analytics（BoM 35.2.0） | — | 游戏事件统计（`docs/05` 第 7 节事件表）✅ |
| Firebase Crashlytics（BoM 35.2.0） | — | 崩溃报告 ✅ |
没有内购 SDK、没有登录、没有云存档、没有 Play 游戏服务。

## 3. 年龄与各分支（`docs/06`、隐私政策第 2 节；0.3.1 模拟器三档验收 ✅）
- 第 1 关结算前问一次年龄：12 岁及以下 / 13–17 / 18 岁及以上，三个按钮一样、不预选、不给奖励；答案只存本机。
- **未满 18 岁**：广告请求 CHILD（tag for child-directed treatment）+ 分级 G + UMP 未满同意年龄（TFUA），不出同意表单；**不开统计、不开 Crashlytics**；只提供玩家自己点的激励视频。
- **18 岁及以上**：欧洲三地先出 UMP 表单，统计、崩溃跟随 UMP 同意模式；其他地区统计、崩溃默认开，设置 › 隐私与条款里可关；广告分级最高 T。 AdMob「欧洲法规」消息（Orchard Bazaar – European regulations，只关联本应用）第一层有「同意 / 不同意 / 管理选项」三个按钮：「不同意」2026-11-30 按基准 07 第 6b 节对全部 34 个国家/地区打开并重新发布。
- **还没回答**：不启动广告 SDK，什么都不收集。
- 不读 SIM、网络国家、语言、时区、IP 来分流。

## 4. Play「数据安全」
- 收集或分享数据：**是**。传输加密：**是**（全部 SDK 走 TLS 📄）。用户可要求删除：**是**（设置里显示统计 ID，邮件 tengdagames@gmail.com 附 ID，30 天内删；本机数据清除存储即删）。
- 广告 SDK 的项按 Google 官方披露页填 📄 https://developers.google.com/admob/android/privacy/play-data-disclosure ；Firebase 按 📄 https://firebase.google.com/docs/android/play-data-disclosure 。

| Play 数据类型 | 来源 | 收集 | 分享 | 用途 | 必需 / 可选 |
|---|---|---|---|---|---|
| 位置 › 大致位置 | AdMob 用 IP 推算 | 是 | 是（广告） | 广告或营销、分析、防欺诈和安全 | 必需（广告 SDK 一启动就有） |
| 应用活动 › 应用互动 | AdMob（广告互动）、Firebase Analytics（关卡、道具、广告结果等事件） | 是 | 是（AdMob 广告部分） | 分析、广告或营销、防欺诈 | 必需（AdMob 部分不能单独拒绝） |
| 应用信息和性能 › 崩溃日志 | Crashlytics | 是 | 否 | 分析（修复崩溃） | 可选（设置里可关；未满 18 岁不收集） |
| 应用信息和性能 › 诊断信息 | AdMob 性能诊断、Crashlytics | 是 | 是（AdMob 部分） | 分析、防欺诈 | 必需 |
| 设备或其他 ID | AdMob：广告 ID（仅成年）、应用集 ID；Firebase：应用实例 ID；Crashlytics 安装 ID | 是 | 是（AdMob 部分） | 广告或营销、分析、防欺诈 | 必需 |
- 不收集：个人信息（姓名、邮箱、用户 ID）、财务、健康、消息、照片视频、音频、文件、日历、通讯录、精确位置、网页浏览记录、已安装应用。
- 存档、设置、年龄答案只存本机，不算收集。

## 5. 广告 ID 声明
- 使用广告 ID：**是**（`play-services-ads` 合并进 AD_ID 权限 ✅）。用途：**广告或营销**、**分析**（AdMob 衡量）、**防欺诈和安全**。未满 18 岁走 CHILD 不使用广告 ID。

## 6. 广告
- 含广告：**是**（AdMob 激励视频，玩家自己选择观看；没有插屏、横幅）。

## 7. 目标受众与内容
- 目标年龄段：**9–12、13–15、16–17、18 岁及以上**（不选 8 岁及以下）；吸引儿童：**是**（卡通水果、水豚）→ 适用家庭政策：AdMob 是家庭自认证广告 SDK 📄、未满 18 岁走儿童待遇、隐私政策有儿童一节 ✅；不申请「教师认可」。
- 内容分级（IARC）：益智游戏；没有暴力、恐怖、性、粗话、毒品、赌博（宝箱抽奖用游戏金币，不能用真钱买，不能换现金——如问卷问到「模拟赌博 / 抽奖」照实答：有随机奖励，用游戏内金币和看广告获得的机会，没有真钱）；用户之间不能互动、不能分享位置、没有数字购买。
- 应用访问权限：**所有功能都无需特殊访问权限即可使用**（没有登录）；说明里写：首次过第 1 关时会问一次年龄，选任意一档即可继续。
- 政府应用：否；金融产品：否；健康：否；新闻：否。

## 8. 商店设置
- 应用类别：游戏 › 益智（Puzzle）；标签按后台推荐选 2–5 个（休闲、单人、离线可玩等照实）。
- 联系邮箱 tengdagames@gmail.com；网站 https://tengda-games-studio.pages.dev/ ；隐私政策 https://tengda-games-studio.pages.dev/games/orchard-bazaar/privacy/en/ （2026-11-30 部署 0.3.0+ 版 ✅）。
- 交易者状态：交易者（公司主体郑州腾达游戏科技有限公司，按开发者账号已验证的资料）。

## 9. 验收
- 0.3.1：模拟器三档年龄、广告模式、统计开关、清单 ✅（`.incoming-star-ring/android-0.3.1/evidence/report.txt`）。
- 0.4.3：模拟器冷启动、字体、设置页、无崩溃 ✅；12 种语言缩字 0 ✅；上架包 `storeRelease=true`（没有测试模式、机器人代打）✅。
- 0.4.6（2026-11-30，模拟器 claude_qa_34，QA 包）：全新安装后启动器里的自适应图标正常；冷启动无崩溃；实际通过第 1 关，结算前出年龄题；选 18+ 后广告 SDK 就绪（adult）；强行结束再开，进度（第 2 关、金币）和年龄答案都在；商店看测试激励广告到「Reward granted」，金币 +200、今日次数减 1 ✅。正式 AAB 合并清单逐项核对（无 debuggable / testOnly，usesCleartextTraffic=false，权限同第 1 节，无 MobileAdsInitProvider，exported 齐全），包内无密钥文件 ✅。
- 欧洲同意弹窗**未能在模拟器上验证**：QA 包按 ump_eea.txt 设了 UMP 调试地区 EEA 并加了测试设备哈希 ID（日志 `UMP debug geography EEA (qa)`），UMP 仍回「不需要同意」、不弹表（AdMob 消息 2026-11-30 刚改过并重新发布）。待真机复测。
- 0.4.6 红米真机（2026-11-30，从 Play 内测安装，versionCode 37，安装来源 com.android.vending）：冷启动、第 1 关、年龄题正常；18+ → 广告 SDK adult、统计开；12 及以下 → 广告 SDK child、UMP gdprApplies=0、统计关（FA 事件不发送）✅。正式激励广告位请求返回 NO_FILL（错误码 3，应用未上架、AdMob 未关联商店时常见），奖励流程用模拟器测试广告位验过；上线后复测正式广告。
- 上线后第一件：正式包 + 欧洲网络确认 UMP 第一层有「不同意」，测同意 / 不同意 / 撤回（模拟器和红米上 QA 调试地区都没测成：模拟器 UMP 回不需要同意，红米 MIUI 拦了清数据）。

## 10. 0.4.6 之后到 0.8.5 的变化（过审后第一个更新包对照用，2026-12-03 核）
- 0.4.6 仍在审核中（2026-11-30 18:32 送审，2026-12-03 06:20 发布概览只读查看：「正在审核中的更改」，没有拒审或政策提示，自管式发布关）✅。
- **SDK**：只新增 Play 应用内评价 `com.google.android.play:review:2.0.2`（0.4.7，abdf925）。这是 Google Play 自己的库，应用不经它收集或分享数据，所以数据安全申报不用改 📄。其余 gradle 依赖、清单、权限和 0.4.6 一样（`git diff 4741ba9 -- client/native` 只有版本号、图标、启动图和这一行）✅。2026-12-03 打了 0.8.5 QA APK（`C:\work\orchard-android\0.8.5\orchardbazaar-v0.8.5-qa.apk`，70642510 字节），合并清单和 0.4.6 QA 包逐行比：除版本号外只多一个 `com.google.android.play.core.common.PlayCoreDialogWrapperActivity`（exported=false，评价库带的），权限一条没变 ✅。Windows 的 SDK（C:\Android\sdk）12-01 从 E 盘迁过来时没带模拟器组件，AVD claude_qa_34 还在但起不来，这次没上模拟器。
- **应用图标**：0.7.0 换成主人定的 A1 草莓（自适应三层）。商店详情里的 512 图标还是第 5 轮蓝底，更新包上架时要一起换，保持和启动器图标一致。
- **法律页**：游戏内隐私政策、用户协议跳官网（0.4.7，541c7cc）。2026-12-03 用 curl 查了 4 个地址（privacy、terms × zh、en），都返回 200 ✅。Play 后台的隐私政策网址仍是 pages.dev，过审后再改。
- **app-ads.txt**：`www.tengdagames.com/app-ads.txt` 和 `tengda-games-studio.pages.dev/app-ads.txt` 都有 `google.com, pub-9619339310682073, DIRECT, f08c47fec0942fa0`（2026-12-03）✅。
- **12 种语言缩字**：2026-12-03 在 Windows 测试窗口按语言逐页巡检（主页、选关、地图、商店、任务、每日挑战、抽奖、收藏、设置弹窗、局内第 1 关和第 25 关），fitLog 从 50 处降到 10 处（0.8.4 / 0.8.5）。剩下的 10 处里：
  - 选关旧版标题 3 处，随第 3 稿重做；
  - 商店西语「Deshacer」38→35 号；
  - 其余 6 处只缩 1 号，看不出来。
  - 没有脚本异常。
- **上线当天要做**（第 9 节最后一条照旧）：AdMob 关联 Play 商店 → 正式包加欧洲网络测 UMP（同意 / 不同意 / 撤回）→ 复测正式激励广告的填充。
