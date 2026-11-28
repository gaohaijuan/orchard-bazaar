// 配置表：assets/resources/config 下的 JSON（数值只在这里，CLAUDE.md 硬性约束 5）。启动时读一次。
import { JsonAsset, resources } from 'cc';
import type { AdsConfig, CardDef, EconomyConfig, GameUiConfig, LevelsConfig } from '../core/config';
import { kindOf, levelFileName } from '../core/flower/level';
import type { FlowerLevel } from '../core/flower/types';
import { lab } from '../devtools/levelLab';

function describe(v: unknown): string {
  if (typeof v !== 'object' || v === null) return String(v);
  const o = v as Record<string, unknown>;
  return `${v.constructor?.name} keys=${Object.keys(o).join(',')} json=${typeof o.json}`;
}

export function loadJson<T>(path: string): Promise<T> {
  return new Promise((resolve, reject) => {
    resources.load(path, JsonAsset, (err: Error | null, asset: JsonAsset) => {
      // 成功时 Cocos 传的 err 是 undefined 而不是声明里的 null，只能按真假判断
      if (err) reject(err);
      else if (asset === null || asset === undefined || asset.json === null || asset.json === undefined)
        reject(new Error(`配置表读不出来: ${path}（${describe(asset)}）`));
      else resolve(asset.json as T);
    });
  });
}

export class Config {
  eco!: EconomyConfig;
  ads!: AdsConfig;
  levels!: LevelsConfig;
  ui!: GameUiConfig;
  cards: CardDef[] = [];
  cardById = new Map<string, CardDef>();

  async load(): Promise<void> {
    const [eco, ads, levels, cards, ui] = await Promise.all([
      loadJson<EconomyConfig>('config/economy'),
      loadJson<AdsConfig>('config/ads'),
      loadJson<LevelsConfig>('config/levels'),
      loadJson<{ cards: CardDef[] }>('config/cards'),
      loadJson<GameUiConfig>('config/game_ui'),
    ]);
    this.ui = ui;
    this.eco = eco;
    this.ads = ads;
    this.levels = levels;
    this.cards = cards.cards;
    for (const c of this.cards) this.cardById.set(c.id, c);
  }

  /** 关卡总数（之后在后半段循环，见 Meta.levelFile） */
  get levelCount(): number {
    return this.levels.total;
  }

  /** 第 fileId 关是普通关、难关还是超难关 */
  kindOf(fileId: number): 'normal' | 'hard' | 'boss' {
    return kindOf(this.levels, fileId);
  }

  /**
   * 读一关的题面（config/levels/level_XXXX.json，./run.sh level-gen 生成）。
   * 降档不改题面：开局多给白绳（GamePage.start），参考解照样能过
   */
  /** 读特殊挑战题库的第 n 题（docs/01 4.16） */
  async loadSpecial(n: number): Promise<FlowerLevel> {
    return loadJson<FlowerLevel>(`config/special/sc_${String(n).padStart(4, '0')}`);
  }

  /** 读题面：variant 是哪一档的题（1 = 默认题，docs/01 2.4） */
  async loadLevel(fileId: number, variant = 1): Promise<FlowerLevel> {
    return loadJson<FlowerLevel>(`config/levels/${levelFileName(fileId, variant)}`);
  }

  /** 连输降的档：开发版难度调试页挑了档（devtools/levelLab.ts）就用挑的那一档 */
  easeFor(fileId: number, ease: number): number {
    const custom = lab.override(fileId);
    return custom && typeof custom.ease === 'number' ? custom.ease : ease;
  }
}
