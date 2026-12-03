// 配置表的类型。数值只在 assets/resources/config/*.json 里，代码不写死（CLAUDE.md 硬性约束 5）。

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legend';
/** 技能 id：undo 撤销、hint 提示、rope 加绳（economy.json 的 skills.order，docs/01 1.7） */
export type SkillId = string;

/** 一张收藏卡（config/cards.json）：图在 resources/card/<id>.png，名字文案 CARD_<id> */
export interface CardDef {
  id: string;
  /** 中文备注（界面上的名字走多语言 CARD_<id>） */
  name: string;
  rarity: Rarity;
  [k: string]: unknown;
}

/** 一份奖励：金币、每种技能各几个、随机技能几个、无限生命秒数 */
export interface Reward {
  coins?: number;
  tools?: number;
  skills?: number;
  unlimited?: number;
}

/** 章节（地图上的一大段关卡）：背景图 bg/chapter_<id>，名字文案 CHAPTER_<序号> */
export interface Chapter {
  id: string;
  /** 这一章的第一关 */
  levelFrom: number;
}

export interface Book {
  id: number;
  /** 这一册属于哪一章（Chapter.id），可不填 */
  chapter?: string;
  unlock: number;
  cards: string[];
  reward: Reward;
}

export interface Area {
  id: string;
  unlock: number;
  /** 每步 [星星, 金币] */
  steps: [number, number][];
  reward: Reward;
}

export interface ComboTier {
  at: number;
  coins: number;
  key: string;
}

export interface ComboConfig {
  /** 两次命中相隔不超过这么多秒算连上 */
  windowSeconds: number;
  /**
   * 或者相隔不超过这么多步也算连上（容量 + base + 关卡难度，docs/01 4.10）。
   * 难度按关卡类型取 normal / hard / boss；不给就只看秒数（底座的示例玩法）
   */
  stepWindow?: { base: number; normal: number; hard: number; boss: number };
  /** 连击条和背景特效每次收盆后亮几秒就淡出（连击本身不断）；不给 = windowSeconds */
  showSeconds?: number;
  /** 实验：连上的判法。'either'（默认）= 秒数、步数有一样没超就连上；'steps' = 只看步数（docs/01 4.10） */
  trigger?: 'either' | 'steps';
  startAt: number;
  maxCoinsPerLevel: number;
  tiers: ComboTier[];
  cardChance: Record<string, number>;
  bestBonus: { minCombo: number; coinsPerCombo: number; max: number };
}

export interface WheelPrize {
  id: string;
  kind: 'coins' | 'skill' | 'unlimited' | 'card';
  amount?: number;
  rarity?: Rarity;
  weight: number;
}

export interface SignInDay {
  coins?: number;
  wheel?: number;
  skill?: number;
  chest?: { skill: number; card: number };
  bigChest?: { minRarity: Rarity; coins: number; unlimitedSeconds: number };
}

/** 一项每日任务。mode 为 max 时进度取单次最大值（最高连击），否则累加 */
export interface TaskDef {
  id: string;
  goal: number;
  points: number;
  /** 这项功能开放后才会抽到 */
  feature?: string;
  /** 平台有这项能力才留在池子里（启动时由服务层筛掉） */
  cap?: string;
  mode?: 'max';
}

/** 任务宝箱里的收藏卡：rates 不写就用过关宝箱的概率；minRarity 是最低稀有度 */
export interface TaskCard {
  rates?: Partial<Record<Rarity, number>>;
  minRarity?: Rarity;
  preferUnowned?: boolean;
}

/** 积分进度条上的一档宝箱 */
export interface TaskTier {
  points: number;
  reward?: Reward;
  card?: TaskCard;
}

export interface TasksConfig {
  /** 每天必有的任务 id */
  fixed: string[];
  /** 另外再随机抽几个（没有 count 时用：每天 fixed + random 项） */
  random: number;
  /** 每天几项（偶数，至少 6）：固定的进不了池子（如没有广告时的看广告）就多抽随机的补上 */
  count?: number;
  /** 每日积分封顶 */
  dayMax: number;
  pool: TaskDef[];
  dayTiers: TaskTier[];
  weekTiers: TaskTier[];
}

/** 难关、超难关结算看广告的一项奖励（docs/01 第 6 节）：金币，或者某个技能几个 */
export interface FinishAdEntry {
  kind: 'coins' | 'skill';
  /** kind = skill 时是技能 id；没开放的技能不进奖池 */
  id?: string;
  amount: number;
  weight: number;
}

/** 计时无尽（docs/01 4.17，core/flower/endless.ts） */
export interface EndlessConfig {
  /** 开局几秒、每收一盆加几秒 */
  seconds: number;
  perPot: number;
  /** 开局几根绳（含 1 根白绳，局内另给一根空白绳）、容量、几种颜色、每批换绳几根 */
  ropes: number;
  cap: number;
  colors: number;
  batch: number;
  /** 难度往上走（docs/01 4.17）：每收 colorEvery 盆多一种颜色，最多 colorsMax 种 */
  colorEvery?: number;
  colorsMax?: number;
  /** 每批换绳的混色程度（0–1）：从 mixFrom 涨到 mixTo（收到 mixAt 盆时到顶）；每 reliefEvery 批乘 relief 松一口气 */
  mixFrom?: number;
  mixTo?: number;
  mixAt?: number;
  reliefEvery?: number;
  relief?: number;
  /** 每批试几种摆法，挑混色程度最接近目标的 */
  candidates?: number;
  /** 每收一盆结算几金币 */
  coinsPerPot: number;
  /** 结算看广告抽奖（finishAd）：这一局至少收了几盆才给、每天最多几次；不给 = 收 1 盆就给、不限次数 */
  adMinPots?: number;
  adDaily?: number;
}

/** 特殊挑战的一个奖包（docs/01 4.16） */
export interface SpecialReward {
  weight: number;
  coins?: number;
  tools?: Record<string, number>;
}

/** 特殊挑战（docs/01 4.16，core/meta/special.ts） */
export interface SpecialConfig {
  /** 过了第 from 关开放，之后每过 every 关多一次机会 */
  from: number;
  every: number;
  /** 题库几题（config/special/sc_XXXX.json） */
  bank: number;
  rewards: SpecialReward[];
}

/** 结算 IQ 分（docs/01 4.15，core/meta/iq.ts） */
export interface IqConfig {
  /** 第几关起有 */
  from: number;
  base: number;
  perCombo: number;
  comboMax: number;
  effPoints: number;
  effCap: number;
  clean: number;
  fast: number;
  min: number;
  max: number;
}

/** 玩家分档（docs/01 2.4） */
export interface TierConfig {
  /** 过了第几关从 start 档起步（之前都是 1 档） */
  startAfter: number;
  start: number;
  /** 第 n 档（下标 n − 1）干净过关连胜几局升一档 */
  promote: number[];
  /** 在当前进度关连着失败几次降一档 */
  demoteAfterFails: number;
  /** 同一关失败几次，这一关临时低一档 */
  lowerAfterRetries: number;
  /** 实验（docs/01 2.4）：每天前几次开当前进度关低一档；不给 = 0（不开） */
  dailyEasyStarts?: number;
}

export interface EconomyConfig {
  /** 每收一盆给几个金币：过关金币 = 目标盆数 × coinsPerPot（难关同样按盆计算）；不给就按 levelCoins / challengeCoins / bossCoins */
  coinsPerPot?: number;
  levelCoins: number;
  challengeCoins: number;
  /** 超难关的过关金币（docs/01）；没配按 challengeCoins */
  bossCoins?: number;
  /** 全部免费的那几关（skills.freeAllUntil 以前）某几个技能单独的每关次数上限（撤销 3 次，docs/01） */
  toolMaxFreeById?: Record<string, number>;
  /**
   * 星级和首次三星（docs/01）：twoStarLine 用了几个道具以内两星；first3 第一次拿三星多送的（coins 金币、card 卡的稀有度、skill 几个随机技能），
   * 第 earlyUntil 关以前金币只给 earlyCoins
   */
  stars?: {
    twoStarLine: Record<'normal' | 'hard' | 'boss', number>;
    first3: Record<'normal' | 'hard' | 'boss', { coins: number; card?: string; skill?: number }>;
    earlyUntil: number;
    earlyCoins: number;
  };
  adCoinMultiplier: number;
  /**
   * 结算看广告抽奖励（只在 kinds 这几种关有；endless = 计时无尽结束时，看广告前就抽好写在按钮上，看完发）。给了就不再有每关的「领双倍」
   */
  /** doubleNormal：不在 kinds 里的关（普通关）结算也能看广告，金币 × adCoinMultiplier（主人 2026-12-02 要每关都有看广告双倍） */
  finishAd?: { kinds: ('normal' | 'hard' | 'boss' | 'endless')[]; entries: FinishAdEntry[]; doubleNormal?: boolean };
  /** 技能没库存时看一次广告给几个（按各道具配置发放）；不给 = 1 个 */
  toolAdGrant?: Record<string, number>;
  toolStart: Record<string, number>;
  toolPrice: Record<string, number>;
  /**
   * 全部免费的那几关（skills.freeAllUntil 以前）每关每种技能最多用几次。别的关不限次数：道具靠库存和金币买（docs/01）
   */
  toolMaxFree: number;
  dupeCoins: Record<Rarity, number>;
  freeCoin: { amount: number; daily: number };
  easeAfterFails: number[];
  /**
   * 新手保护期（docs/01 4.2b，工作室基准第 61 条）：第 until 关（含）以前——每局第一次卡住，救场道具免费用一次（rescueFree）；
   * 在当前进度关输过再进，送 1 个 gift 里第一个已解锁的道具（retryGift，同一关一次）。不给 = 没有
   */
  protect?: { until: number; gift: string[] };
  /** 双倍金币（docs/01 4.14）：第 from 关起、kinds 里这几种关首次通关，过关金币 ×2，每天最多 daily 次；不给 = 没有 */
  doubleCoins?: { from: number; kinds: string[]; daily: number };
  /** 存钱罐奖励关（docs/01 4.14）：第 from 关起每 every 关，首次打时一种只有一盆的颜色换成金币和存钱罐，收满通关多得 coins；不给 = 没有 */
  piggy?: { from: number; every: number; coins: number };
  /** 结算 IQ 分（docs/01 4.15）；不给 = 不显示 */
  iq?: IqConfig;
  /** 特殊挑战（docs/01 4.16）；不给 = 没有 */
  special?: SpecialConfig;
  /** 计时无尽（docs/01 4.17）；不给 = 没有 */
  endless?: EndlessConfig;
  /** 主题轮换（docs/01 4.18）：第 from 关起每 every 关，花换成 list 里的主题造型（轮着来）；special = 特殊挑战也换；不给 = 不换 */
  themes?: { from: number; every: number; list: string[]; special: boolean };
  /** 玩家分档（docs/01 2.4，core/meta/ladder.ts）；不给 = 不分档，都用默认题 */
  tiers?: TierConfig;
  combo: ComboConfig;
  rarities: Rarity[];
  lives: {
    /** 有没有生命系统；false = 没有生命：开局不要命、输了离开不扣、顶栏和商店不显示 */
    enabled?: boolean;
    max: number;
    regenSeconds: number;
    freeUntilLevel: number;
    buyOneCoins: number;
    refillCoins: number;
    firstWinUnlimitedSeconds: number;
    /** 看广告得命，每天几次 */
    adDaily?: number;
  };
  skills: {
    order: SkillId[];
    grantOnUnlock: number;
    freePerDay: number;
    freeDaily?: number;
    /** 第 1 关到第几关（含）：每关第一次用技能免费（没配 = 没有这一条） */
    freeLevelUntil?: number;
    /** 第 1 关到第几关（含）：技能随便用、都免费（每种每关仍按次数上限，docs/01） */
    freeAllUntil?: number;
    /** 第一次过了第 after 关送礼包：已解锁的每种技能各 count 个，告诉玩家「从下一关起要用库存或金币了」 */
    gift?: { after: number; count: number };
  };
  chapters?: Chapter[];
  album: { books: Book[]; final: Reward };
  dailyChallenge: {
    levelStep: number;
    retryCoins: number;
    reward: Reward;
    streakDays: number;
    streakReward: Reward;
  };
  tasks?: TasksConfig;
  features: Record<string, number>;
  chest: {
    normal: { coins: number; skill: number; card: number; coinMin: number; coinMax: number };
    challengeRareBoost: number;
    cardRates: Partial<Record<Rarity, number>>;
    pityAfter: number;
  };
  wheel: {
    freePerDay: number;
    firstWinSpins: number;
    adPerDay: number;
    coinCost: number;
    tenCost: number;
    tenCount: number;
    tenMinRarity: Rarity;
    pityAfter: number;
    pityMinRarity: Rarity;
    unlimitedSeconds: number;
    prizes: WheelPrize[];
  };
  signInDays: SignInDay[];
  replay: { rewardedPerDay: number };
}

export interface AdsConfig {
  placements: Record<string, { type: 'rewarded' | 'interstitial' | 'banner' }>;
  /**
   * 这一关以前不主动出广告：横幅、插屏（interstitial.minLevel 另算）、结算的看广告按钮都不出。
   * 玩家自己点的（道具没库存时看广告、商店领金币）不受它管。不给 = 0
   */
  quietUntilLevel?: number;
  interstitial: {
    /** false = 这一版不出插屏（果园集市 2026-11-29 用户定只留激励视频，工作室基线第 31 条）；不写 = 出 */
    enabled?: boolean;
    minLevel: number;
    minSeconds: number;
    minLevelsBetween: number;
    skipAfterRewardedSeconds: number;
    /**
     * 新玩家保护（docs/01 第 7 节）：装好的第 d 天（当天 = 0）当天打完 protectByDay[d] 局以后才弹插屏，冷却 cdByDay[d] 秒；
     * 超出数组的天数不限局数、冷却用 minSeconds
     */
    protectByDay?: number[];
    cdByDay?: number[];
  };
}

/**
 * 关卡参数表（assets/resources/config/levels.json，docs/01 第 2 节）。tools/level/gen.ts 按它离线出题，
 * 写成 config/levels/level_XXXX.json；游戏只读题面文件
 */
export interface LevelParams {
  id: number;
  /** 换一串种子重新摆（参数不变，换一种摆法；调难度用，docs/02 第 6 节）；不给 = 0 */
  reroll?: number;
  /** 开局几根绳（含 1 根白绳） */
  ropes: number;
  /** 换绳里新彩盆之后接几根白绳；不给 = 1 */
  parkWaves?: number;
  /** 每根绳的容量 */
  cap: number;
  /** 一共几种颜色 */
  colors: number;
  /** 过关要收几盆 */
  target: number;
  /** 开局一共空几格（有换绳的关才起作用：没有换绳时花数 = 盆数 × 容量，空位是定的） */
  free: number;
  /** 开局几朵问号花 */
  hidden: number;
  /** 换绳里一共几朵问号花（每次换绳最多 2 朵）；不给 = 0 */
  waveHidden?: number;
  /** 开局几根藤蔓锁（收 1 盆指定颜色） */
  locks: number;
  /** 开局另有几根「累计收够 N 盆」的锁，每根的 N；不给 = 没有 */
  countLocks?: number[];
  /** 开局几根彩绳是空的；不给 = 0 */
  emptyPots?: number;
  /** 开局的白绳是空的 */
  emptyPark: boolean;
  /** 有锁的关：每根锁绳开局挂几朵花（先 locks 根指定颜色的锁，再 countLocks 的锁，同序）。给了就挑花数最接近的绳上锁；不给 = 优先锁花少的绳 */
  lockSizes?: number[];
  /** 开局几根绳（含白绳）是挂满的：空位只从别的绳上挖，空位集中在少数几根绳上。不给 = 空位随机摊开 */
  fullRopes?: number;
  /** 这一关开整串互换（docs/01 1.3；主线不开，特殊挑战用）；不给 = 不开 */
  swap?: boolean;
  /** 双排绳（docs/01 1.2）：2 = 开局的绳分上下两排挂；不给 = 单排 */
  rows?: number;
  /** 同关不同容量（docs/01 1.2）：每个彩盆的容量在 [cap − capVary, cap] 里挑，白绳都是 cap；不给 = 都是 cap */
  capVary?: number;
  /** 开局几朵冰冻花、几个冰冻盆（docs/01 1.6；阳光盆的颜色由出题器从没锁的开局彩盆里挑）；不给 = 0 */
  ice?: number;
  frozenPots?: number;
  /** 绑在一起的果子（docs/01 1.10）：开局绑几对、其中几对混色、换绳里一共绑几对 */
  ties?: number;
  tieMixed?: number;
  waveTies?: number;
  /** 开局一共有几种合法的走法（同一批候选里挑最接近的，见 LevelsConfig.pick）。不给 = 不挑，第一个有解的就用 */
  legal?: number;
  /** 开局各绳相邻两朵不同色的次数（混得多碎），至少这么多；摆完后在没上锁的开局绳之间换花来凑。不给 = 不调 */
  breaks?: number;
}

/** 第 from 关起的一段：[起, 止] 在段内线性变化 */
export interface LevelSegment {
  from: number;
  ropes: [number, number];
  cap: [number, number];
  colors: [number, number];
  target: [number, number];
  free: [number, number];
  hidden: [number, number];
  locks: [number, number];
  emptyPark: boolean;
}

/** 难关、超难关在同段参数上加减多少 */
export interface KindMod {
  free: number;
  colors: number;
  target: number;
}

/** 分段集束搜索的参数（core/flower/solver.ts 的 beamSolve，docs/01 2.1） */
export interface BeamConfig {
  /** 每层留几个局面、最多几步收到下一盆 */
  width: number;
  depth: number;
  /** 收不到时放宽再找一次 */
  wideWidth: number;
  wideDepth: number;
  /** 整关失败后换宽度、换目标盆的先后再试几轮 */
  retries: number;
  /** 一次整关求解最多展开几个局面 */
  budget: number;
}

export interface LevelsConfig {
  /** 关卡总数（有题面文件的关）。关卡不循环，超过就是全部通关（Meta.allCleared） */
  total: number;
  /** 每几关一个难关、每几关一个超难关（0 = 没有）；有 kinds 就不看这两个 */
  hardEvery: number;
  bossEvery: number;
  /** 逐关写明哪几关是难关 / 超难关（关号 → 'hard' | 'boss'，没写的是普通关）。果园集市 2026-12-03 起用它：
   *  难关位置不按固定间隔，免得玩家摸出规律（docs/02 第 6 节） */
  kinds?: Record<string, 'hard' | 'boss'>;
  /** 逐关写死的参数（教学和出新东西的关） */
  fixed: LevelParams[];
  /**
   * 玩家分档的题（docs/01 2.4）：tiers[关号][档位 2–5] = 这一档的出题参数（同 fixed，不含 id），
   * 写 1 = 这一档用默认题；没写的档往下找最近的一档。没有这一关 = 各档都用默认题
   */
  tiers?: Record<string, Record<string, Omit<LevelParams, 'id'> | 1>>;
  /**
   * 主线阳光盆改编（docs/01 2.5）：from 起每 every 关有一份改编题（默认题上加阳光盆、ice 朵冰冻花、frozenPots 个冰冻盆，level_XXXX_sun）。
   * enabled 打开后这些关位改打改编题（不分档）；关着主线照旧。改编题不管开没开都要生成、校验
   */
  sunAdapt?: { enabled: boolean; from: number; every: number; to?: number; ice: number; frozenPots: number };
  /** fixed 以外的关按段插值 */
  segments: LevelSegment[];
  hard: KindMod;
  boss: KindMod;
  /** 难关、超难关之后的那一关放松：多空几格 */
  release: { free: number };
  /** 连输降一档 = 开局多给几根空白绳（每档 1 根，最多这么多） */
  easeRopesMax: number;
  /** 出题：每关最多试几次、求解器（A*）最多展开几个局面 */
  maxTries: number;
  /** 给了 legal 的关：每批摆几个候选，按开局走法数和 legal 的差排好再求解，第一个有解的就用；不给 = 1 */
  pick?: number;
  solveBudget: number;
  /** 出题：A* 找不到时改用分段集束搜索（BeamConfig） */
  beam: BeamConfig;
  /** 出题：花按盆的先后放，第 i 盆的花最多错开 spread 盆（core/flower/level.ts 的 layout） */
  spread: number;
  /** 出题：换绳的花在相邻 window 次换绳之间打散；每次换绳同色最多 maxSame 朵、带自己盆色最多 maxOwn 朵 */
  waveMix: { window: number; maxSame: number; maxOwn: number };
  /** 局内提示：A*（hintBudget）找不到过关的路时，用小一号的集束找「下一盆」的路，给第一步 */
  hintBeam: { width: number; depth: number; budget: number };
  /** 局内：提示、死局提醒最多展开几个局面（在玩家手机上同步算，不能太大） */
  hintBudget: number;
  deadBudget: number;
  /** 卡住或死局时撤销一次最多往回找几步，退到最近一个还能过的局面（docs/01 1.7） */
  deadUndoMax: number;
  /** 实验（docs/01 1.7）：撤销时翻开过的问号花不再盖回去（按花的编号认）。不给 = false（撤销整个局面退回，问号照样盖着） */
  undoKeepsReveal?: boolean;
  /**
   * 单局时长（docs/02 第 5 节）：估算秒数 = 拖动次数 × tapSec + 收盆次数 × doneSec；
   * normal / hard / boss 是三种关的上限（秒），level-verify 报超标的关、测试会拦
   */
  pace: { tapSec: number; doneSec: number; normal: number; hard: number; boss: number };
}

/**
 * 一种花：颜色（绳子、粒子、按花盆图取的色）和是哪种花（只作说明；图在 ui/flower/f_<颜色号>，docs/ux/game.md）
 */
export interface FlowerKind {
  petal: string;
  name: string;
}

/** 按效果图复原的一张图：k 是 ui/ 下的图，x、y 是中心（750×1334 设计稿、原点左上），w、h 是显示尺寸 */
export interface SheetSprite {
  k: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** 1 = 能横向拉伸（中段拉、两端不动，边距在 tools/art/slices_skin.json） */
  s?: number;
}

/** 按效果图复原的一段字：中心、字号、字色、描边色和粗细、投影色和下移 */
export interface SheetText {
  x: number;
  y: number;
  size: number;
  color: string;
  outline: string;
  ow: number;
  sc: string;
  sy: number;
}

/** 选关的一种关卡牌（相对牌子中心、y 向下；按这一关的牌身大小和 w / h 的比例缩放偏移） */
export interface LevelNodeType {
  w: number;
  h: number;
  /** 状态 → 牌身（parts 里的名字） */
  states: Record<'done' | 'current' | 'locked', string>;
  number: Record<'done' | 'current' | 'locked', { x: number; y: number }>;
  stars: { x: number; y: number; w: number; h: number; r: number }[];
  lock: { x: number; y: number; w: number; h: number };
  /** 「当前」小牌、当前关后面的绿光 */
  tag: { x: number; y: number; w: number; h: number };
  glow: { x: number; y: number; w: number; h: number };
  /** 难关、超难关：「困难 / 超难」小牌（k = parts 里的名字）；当前关时小牌和「当前」左右并排（signCur、tagCur） */
  sign?: { x: number; y: number; w: number; h: number; k: string };
  signCur?: { x: number; y: number; w: number; h: number; k: string };
  tagCur?: { x: number; y: number; w: number; h: number };
}

/** 界面数值（动画时长、提示、教学），assets/resources/config/game_ui.json */
export interface GameUiConfig {
  /** 底座示例玩法的飞块时长（花串串不用，留着给底座的结算演出） */
  fly: { seconds: number; clearDelay: number };
  /** 开局：块依次弹出的间隔 */
  intro: { startDelay: number; stagger: number };
  /** 难关、超难关的开局横幅（docs/09）：滑进来几秒、停几秒、缩成小牌子飞过去几秒 */
  kindBanner: { slideIn: number; hold: number; fly: number };
  /** 难度调试页的整体三档（开发版）：下标 = 档 + 1（困难、标准、简单）；tray 暂存槽加减几格，window 连击窗口秒数（0 = 照 economy.json） */
  labTiers: { tray: number; window: number }[];
  /** 演示：每步先圈出来停 ring 秒再点，点完隔 gap 秒 */
  demo: { ring: number; gap: number };
  /** 限时关：剩几秒以内变色、跳动 */
  clock: { warn: number };
  /** 暂存槽：剩几格时变红闪；剩几格时提醒用道具（rescueSkills 里的发光，nudgeHand 第一个能用的放小手） */
  tray: { warnFree: number; skillNudgeFree: number; rescueSkills: string[]; nudgeHand: string[] };
  /** 闲着不点几秒后亮提示；前 tutorialLevels 关等 tutorialSeconds 秒；第一关一步没走时等 firstSeconds 秒（开局引导） */
  /** 收尾自动走（docs/01 1.9） */
  finish: { maxLeft: number; after: number; lift: number };
  hint: { tutorialLevels: number; tutorialSeconds: number; firstSeconds: number; seconds: number };
  /** 第几关开局弹哪几条说明（文案键，逗号隔开） */
  tips: Record<string, string>;
  /** 第几关开局在场地下面写一行说明（文案键）：不弹窗，收了第一盆就收掉（docs/ux/game.md） */
  captions: Record<string, string>;
  /** delay：进关后几秒开始弹说明；nearStuckMoves：能走的步只剩几步以内算「快卡住」，救场道具（撤销、加绳）这时才强制教（docs/01 4.3） */
  tutorial: { delay: number; nearStuckMoves?: number };
  unlockGuide: { delay: number; lockSeconds: number; sparks: number };
  /** 结算页的演出时间点（秒）：celebrate、starAt、starGap、coinsAt、coinsRoll、chestAt、chestShake、buttonsAt */
  win: Record<string, number | string>;
  /** 应用内评价（docs/01 4.20）：主线第 minLevel 关起、没复活的过关请求一次，距上次请求不满 cooldownDays 天不再请求 */
  review: { minLevel: number; cooldownDays: number };
  /** 主页第 4 版的版式（docs/ux/home.md）：定稿效果图的切图怎么摆、字怎么写（ui/sheet.ts） */
  home: { sprites: Record<string, SheetSprite>; texts: Record<string, SheetText> };
  /** 选关第 4 版第 3 稿（docs/09、art/briefs/ui-v4-levels.md；tools/art/import_levels_v4.mjs 从切图包转来）：页头和底部（同 home）、三种关卡牌、画了整章长图的章节 */
  levels: {
    sprites: Record<string, SheetSprite>;
    texts: Record<string, SheetText>;
    /** 章名木牌：字放不下要加宽时两端各固定 cap（不拉），左右角饰离木牌两端 decoL / decoR */
    title: { cap: number; decoL: number; decoR: number };
    node: {
      /** 关卡类型 → 牌子：普通 apple、难关 shield、超难关 shieldWing */
      byKind: Record<'normal' | 'hard' | 'boss', string>;
      types: Record<string, LevelNodeType>;
      /** 牌身、星、锁、小牌、绿光：贴图、显示大小，投影相对它的偏移（y 向下） */
      parts: Record<string, { k: string; w: number; h: number; sh?: { k: string; x: number; y: number; w: number; h: number } }>;
      /** 关卡数字、「当前」、困难、超难几行字；x / y 是字相对小牌中心的偏移 */
      labels: Record<'number' | 'current' | 'hard' | 'boss', SheetText>;
      /** 关卡牌只在效果图这段 y 之间显示（页头下沿到底部上沿） */
      band: [number, number];
    };
    /** 章节号（从 1 起）→ 整章长图：高、分片（上沿 y、高）、第 1–20 关中心 [x, y]、牌身大小 [w, h]（750 宽设计坐标、原点左上） */
    chapters: Record<string, { h: number; strips: { k: string; y: number; h: number }[]; levels: [number, number][]; sizes?: [number, number][] }>;
  };
  /** 场地布局和手感（game/board.ts） */
  board: {
    maxColW: number;
    maxFlower: number;
    flowerOfCol: number;
    cellOfFlower: number;
    beamH: number;
    /** 阳光盆后面那圈光的直径 / 盆宽 */
    sunGlow: number;
    lineW: number;
    ropeTop: number;
    liftScale: number;
    dragLift: number;
    pickLift: number;
    flySec: number;
    collectStep: number;
    introStagger: number;
    /** 绳尾比最后一格再长出几格；场地和收成花廊之间最多留多少 */
    tailOfCell: number;
    topGap: number;
  };
  /** 花和场地的样子（出图前的程序画，game/draw.ts）：kinds[颜色号] 是这种颜色的花形，其余是各处的颜色 */
  flowers: {
    kinds: FlowerKind[];
    park: string;
    parkLine: string;
    beam: string;
    basket: string;
    vine: string;
    glowOk: string;
    glowFrom: string;
    hint: string;
  };
  /** 技能、数量角标最多显示到几 */
  badgeCap: number;
  /** 云存档（docs/01 4.13，services/cloud.ts）：启动时最多等云端几秒、存档变了攒几秒再传、切回前台隔多久才再和云端比 */
  cloud: { bootWait: number; uploadDelay: number; resumeGap: number };
}
