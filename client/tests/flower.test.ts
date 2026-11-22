// 花串串的规则（core/flower，docs/01 第 1 节）和题面文件（config/levels，docs/01 第 2 节）。
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { estimateSeconds, kindOf, paceLimit } from '../assets/scripts/core/flower/level';
import * as Rules from '../assets/scripts/core/flower/rules';
import { GameState, LoseReason, Status } from '../assets/scripts/core/flower/rules';
import * as Solver from '../assets/scripts/core/flower/solver';
import { FlowerLevel, PARK, RopeDef } from '../assets/scripts/core/flower/types';
import { CONFIG, levels, readJson } from './helpers';

/** 手写一关：颜色 0 红、1 蓝 */
function lv(ropes: RopeDef[], target: number, waves: (RopeDef | null)[] = []): FlowerLevel {
  return { id: 0, kind: 'normal', colors: 3, target, ropes, waves, ref: [] };
}

describe('拿和放', () => {
  it('拿一朵连同下面的整段；放到空绳或绳尾同色的绳上，放不下整段不行', () => {
    const s = GameState.fromLevel(
      lv(
        [
          { cap: 3, pot: 0, f: [1, 0, 1] },
          { cap: 3, pot: 1, f: [1] },
          { cap: 3, pot: PARK, f: [] },
        ],
        2,
      ),
    );
    assert.ok(Rules.canMove(s, 0, 1, 2), '[0,1] 两朵到空绳');
    assert.ok(!Rules.canMove(s, 0, 1, 1), '被拿的是红，绳尾是蓝');
    assert.ok(Rules.canMove(s, 0, 2, 1), '蓝接蓝');
    assert.ok(!Rules.canMove(s, 0, 0, 1), '三朵放不进只剩两格的绳');
    assert.ok(!Rules.canMove(s, 0, 2, 0), '放回原绳不算');
    const ev = Rules.move(s, 0, 1, 2);
    assert.deepEqual(ev[0], { type: 'move', from: 0, first: 1, to: 2, count: 2 });
    assert.deepEqual(s.ropes[0]?.f, [1]);
    assert.deepEqual(s.ropes[2]?.f, [0, 1]);
  });

  it('彩色绳挂满自己的颜色就收盆、换上新绳；白绳挂满不收', () => {
    const s = GameState.fromLevel(
      lv(
        [
          { cap: 2, pot: 0, f: [0] },
          { cap: 2, pot: PARK, f: [1, 0] },
          { cap: 2, pot: 1, f: [1] },
        ],
        3,
        [{ cap: 2, pot: 2, f: [2] }],
      ),
    );
    const ev = Rules.move(s, 1, 1, 0);
    assert.ok(ev.some((e) => e.type === 'collect' && e.rope === 0 && e.color === 0));
    assert.equal(s.done, 1);
    assert.equal(s.ropes[0]?.pot, 2, '换上第一条换绳：盆色 2');
    assert.deepEqual(s.ropes[0]?.f, [2]);
    // 白绳只剩 [1]；挪到蓝绳收第二盆，蓝绳的位置换绳表没了 → 退场
    Rules.move(s, 1, 0, 2);
    assert.equal(s.done, 2);
    assert.equal(s.ropes[2], null);
    assert.equal(s.status, Status.PLAYING);
  });

  it('收够目标盆数过关', () => {
    const s = GameState.fromLevel(
      lv(
        [
          { cap: 2, pot: 0, f: [0] },
          { cap: 2, pot: PARK, f: [0] },
        ],
        1,
      ),
    );
    const ev = Rules.move(s, 1, 0, 0);
    assert.equal(ev[ev.length - 1].type, 'win');
    assert.equal(s.status, Status.WON);
  });

  it('没有合法的一步就输（STUCK）；复活送一根空白绳，接着能走', () => {
    const s = GameState.fromLevel(
      lv(
        [
          { cap: 2, pot: 0, f: [2, 1] },
          { cap: 2, pot: 1, f: [2, 0] },
          { cap: 1, pot: PARK, f: [] },
        ],
        2,
      ),
    );
    const ev = Rules.move(s, 0, 1, 2);
    assert.equal(ev[ev.length - 1].type, 'lose');
    assert.equal(s.loseReason, LoseReason.STUCK);
    assert.equal(Rules.move(s, 1, 1, 0).length, 0, '输了不能再走');
    Rules.revive(s);
    assert.equal(s.status, Status.PLAYING);
    assert.equal(s.ropes.length, 4);
    assert.ok(Rules.hasMove(s));
  });
});

describe('障碍', () => {
  it('问号花和它上面的花拿不动；露到绳尾就翻开', () => {
    const s = GameState.fromLevel(
      lv(
        [
          { cap: 3, pot: 0, f: [1, 0, 1], hid: [1] },
          { cap: 3, pot: 1, f: [1] },
          { cap: 3, pot: PARK, f: [] },
        ],
        2,
      ),
    );
    assert.ok(!Rules.canGrab(s, 0, 1), '问号花本身');
    assert.ok(!Rules.canGrab(s, 0, 0), '问号花上面的');
    assert.ok(Rules.canGrab(s, 0, 2));
    const ev = Rules.move(s, 0, 2, 1);
    assert.ok(ev.some((e) => e.type === 'reveal' && e.rope === 0 && e.cell === 1 && e.color === 0));
    assert.ok(Rules.canGrab(s, 0, 1));
  });

  it('藤蔓锁：不能拿、不能放、不能收；收一盆牌子上的颜色就解开', () => {
    const s = GameState.fromLevel(
      lv(
        [
          { cap: 2, pot: 0, f: [0], lock: 1 },
          { cap: 2, pot: 1, f: [1] },
          { cap: 2, pot: PARK, f: [1, 0] },
        ],
        2,
      ),
    );
    assert.ok(!Rules.canGrab(s, 0, 0));
    assert.ok(!Rules.canMove(s, 2, 1, 0), '锁住的绳不能放');
    const s2 = GameState.fromLevel(
      lv(
        [
          { cap: 2, pot: 0, f: [0, 0], lock: 1 },
          { cap: 2, pot: 1, f: [1] },
          { cap: 2, pot: PARK, f: [1] },
        ],
        2,
      ),
    );
    assert.equal(s2.done, 0, '锁住的满绳不收');
    const ev = Rules.move(s2, 2, 0, 1);
    assert.ok(ev.some((e) => e.type === 'unlock' && e.rope === 0));
    assert.equal(s2.done, 2, '解锁后红绳满了接着收');
    assert.equal(s2.status, Status.WON);
  });
});

describe('技能', () => {
  it('加绳：最右边加一根空白绳，每关一次', () => {
    const s = GameState.fromLevel(lv([{ cap: 4, pot: 0, f: [0] }], 1));
    assert.equal(Rules.addRope(s).length, 1);
    assert.equal(s.ropes.length, 2);
    assert.equal(s.ropes[1]?.cap, 4);
    assert.equal(s.ropes[1]?.pot, PARK);
    assert.equal(Rules.addRope(s).length, 0);
  });

  it('提示给的一步能走；求解器能解小题，过不了的题判死局', () => {
    const s = GameState.fromLevel(
      lv(
        [
          { cap: 3, pot: 0, f: [1, 0, 0] },
          { cap: 3, pot: 1, f: [0, 1, 1] },
          { cap: 3, pot: PARK, f: [] },
        ],
        2,
      ),
    );
    const m = Solver.hint(s, 2000);
    assert.ok(m && Rules.canMove(s, m[0], m[1], m[2]));
    const r = Solver.solve(s, 2000);
    assert.ok(r.path);
    for (const [a, b, c] of r.path) Rules.move(s, a, b, c);
    assert.equal(s.status, Status.WON);
    // 红只有一朵，红盆永远收不满
    const dead = GameState.fromLevel(
      lv(
        [
          { cap: 2, pot: 0, f: [0] },
          { cap: 2, pot: PARK, f: [1] },
        ],
        1,
      ),
    );
    assert.ok(Solver.deadEnd(dead, 2000));
  });
});

describe('题面文件', () => {
  const cfg = levels();
  const files: FlowerLevel[] = [];
  for (let id = 1; id <= cfg.total; id++) {
    const f = join(CONFIG, 'levels', `level_${String(id).padStart(4, '0')}.json`);
    if (existsSync(f)) files.push(readJson<FlowerLevel>(f));
  }

  it('每一关都有题面，关号和类型对得上，参考解按顺序走一定能过（含降档多给白绳）', () => {
    assert.equal(files.length, cfg.total, `levels.json 的 total 是 ${cfg.total}，题面文件只有 ${files.length} 个（./run.sh level-gen）`);
    for (const l of files) {
      assert.equal(l.kind, kindOf(cfg, l.id), `第 ${l.id} 关类型`);
      for (let extra = 0; extra <= cfg.easeRopesMax; extra++) {
        const s = GameState.fromLevel(l, extra);
        for (const [a, b, c] of l.ref) assert.ok(Rules.move(s, a, b, c).length > 0, `第 ${l.id} 关参考解走不了`);
        assert.equal(s.status, Status.WON, `第 ${l.id} 关参考解没过`);
      }
    }
  });

  it('每盆正好「容量」朵同色花：花的总数对得上', () => {
    for (const l of files) {
      const count = new Map<number, number>();
      for (const r of [...l.ropes, ...l.waves]) if (r) for (const c of r.f) count.set(c, (count.get(c) ?? 0) + 1);
      const pots = [...l.ropes, ...l.waves].filter((r): r is RopeDef => !!r && r.pot !== PARK).map((r) => r.pot);
      const cap = l.ropes[0].cap;
      for (const [c, n] of count) assert.equal(n, pots.filter((p) => p === c).length * cap, `第 ${l.id} 关颜色 ${c}`);
    }
  });

  it('单局时长不超过这种关的上限（docs/02 第 5 节）', () => {
    for (const l of files) assert.ok(estimateSeconds(cfg, l) <= paceLimit(cfg, l.kind), `第 ${l.id} 关约 ${Math.round(estimateSeconds(cfg, l))} 秒`);
  });
});
