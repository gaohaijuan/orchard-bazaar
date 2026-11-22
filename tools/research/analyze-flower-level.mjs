import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// Offline analysis of an ordinary flower-sort level. See docs/sort-streak-solver.md.
function columnOf(def) {
  const raw = typeof def === "string" ? def : def.column;
  const [pot, tail = ""] = raw.split("|");
  return {
    pot,
    flowers: tail ? tail.split(",") : [],
    lock: typeof def !== "string" && def.columnType === "unlock",
    lockInfo: typeof def !== "string" ? def.columnInfo : null,
  };
}
function colorOf(flower) {
  return Number(flower.replace(/^[?i]/, ""));
}

function openingChoices(
  initial,
  capacities,
  level,
  searchOnly = false,
  orderSeed = 0,
) {
  const frozenPots = new Set(level.frozenPots ?? []);
  const blocksJoin = (flower) =>
    flower.startsWith("?") ||
    (level.iceMode === "blockConnection" && flower.startsWith("i"));
  const canCollect = (target, flowers, index) =>
    !target.lock &&
    target.pot !== "-" &&
    !frozenPots.has(index) &&
    flowers.length === capacities[index] &&
    flowers.every((flower) => flower === target.pot);

  function* moves(columns) {
    for (const [from, source] of columns.entries()) {
      if (source.lock) continue;
      for (const [to, target] of columns.entries()) {
        if (to === from || target.lock) continue;
        const room = capacities[to] - target.flowers.length;
        const tail = target.flowers.at(-1);
        for (
          let start = Math.max(0, source.flowers.length - room);
          start < source.flowers.length;
          start++
        ) {
          const head = source.flowers[start];
          if (
            tail !== undefined &&
            (blocksJoin(tail) ||
              blocksJoin(head) ||
              colorOf(tail) !== colorOf(head))
          )
            continue;
          yield { from, to, start, source, target };
        }
      }
    }
  }

  function moveBeforeCollection(columns, move, joined) {
    const { from, to, start, source, target } = move;
    const moved = columns.slice();
    moved[from] = { ...source, flowers: source.flowers.slice(0, start) };
    moved[to] = { ...target, flowers: joined };
    return moved.map((column) => {
      const tail = column.flowers.at(-1);
      return tail?.startsWith("?")
        ? {
            ...column,
            flowers: [...column.flowers.slice(0, -1), tail.slice(1)],
          }
        : column;
    });
  }

  function collectSearch(opening) {
    if (opening.opening_already_ready_pots)
      return { first_collect_steps: "", first_collect_search: "already_ready" };
    if (opening.opening_direct_collect_moves)
      return { first_collect_steps: 1, first_collect_search: "found" };
    if (opening.opening_setup_for_second_collect)
      return { first_collect_steps: 2, first_collect_search: "found" };

    const stateLimit = 1200;
    const depthLimit = 6;
    const keyFor = (columns) =>
      columns.map((column) => column.flowers.join(",")).join("|");
    const seen = new Set([keyFor(initial)]);
    const queue = [{ columns: initial, steps: 0 }];
    let depthLimited = false;
    for (const { columns, steps } of queue) {
      const ready = columns.flatMap((column, index) =>
        canCollect(column, column.flowers, index) ? [index] : [],
      );
      for (const move of moves(columns)) {
        const { from, to, start, source, target } = move;
        if (steps >= depthLimit) {
          depthLimited = true;
          break;
        }
        const joined = target.flowers.concat(source.flowers.slice(start));
        if (
          canCollect(target, joined, to) ||
          ready.some((index) => index !== from && index !== to)
        ) {
          return {
            first_collect_steps: steps + 1,
            first_collect_search: "found",
          };
        }
        const next = moveBeforeCollection(columns, move, joined);
        const key = keyFor(next);
        if (seen.has(key)) continue;
        if (seen.size >= stateLimit)
          return {
            first_collect_steps: "",
            first_collect_search: "state_limit",
          };
        seen.add(key);
        queue.push({ columns: next, steps: steps + 1 });
      }
    }
    return {
      first_collect_steps: "",
      first_collect_search: depthLimited ? "depth_limit" : "exhausted",
    };
  }

  // Independent single-goal search. Only descriptive route statistics leave this process.
  function firstPotExample(width = 24, maxDepth = 22) {
    const keyFor = (cols) => cols.map((c) => c.flowers.join(",")).join("|");
    const seen = new Set([keyFor(initial)]);
    const inventory = new Map();
    for (const c of initial) {
      if (c.lock) continue;
      for (const f of c.flowers) {
        if (!f.startsWith("i"))
          inventory.set(colorOf(f), (inventory.get(colorOf(f)) ?? 0) + 1);
      }
    }
    const goals = initial
      .map((c, i) =>
        !c.lock &&
        !frozenPots.has(i) &&
        c.pot !== "-" &&
        inventory.get(Number(c.pot)) >= capacities[i]
          ? i
          : -1,
      )
      .filter((i) => i >= 0);
    function rank(columns) {
      let best = -1e6;
      let cohesion = 0;
      for (const col of columns) {
        if (col.lock) continue;
        for (let k = 1; k < col.flowers.length; k++)
          if (col.flowers[k] === col.flowers[k - 1]) cohesion++;
      }
      for (const i of goals) {
        const c = columns[i];
        let prefix = 0;
        while (prefix < c.flowers.length && c.flowers[prefix] === c.pot)
          prefix++;
        let available = 0,
          buried = 0;
        for (let j = 0; j < columns.length; j++) {
          if (i === j || columns[j].lock) continue;
          const f = columns[j].flowers;
          let tail = f.length;
          while (tail > 0 && f[tail - 1] === c.pot) tail--;
          available += f.length - tail;
          const last = f.findLastIndex((v) => v === c.pot);
          if (last >= 0) buried += Math.min(3, f.length - 1 - last);
        }
        const tie = orderSeed
          ? 8 * Math.sin((i + 1) * (orderSeed + 1) * 1.713)
          : 0;
        best = Math.max(
          best,
          tie +
            11 * (prefix / capacities[i]) +
            2 * Math.min(capacities[i] - prefix, available) -
            0.7 * (c.flowers.length - prefix) -
            0.2 * buried,
        );
      }
      return best + 0.38 * cohesion;
    }
    let layer = [{ cols: initial, empty: 0, mixed: 0 }];
    for (let depth = 1; depth <= maxDepth && layer.length; depth++) {
      const candidates = [];
      for (const item of layer) {
        const ready = item.cols.flatMap((c, i) =>
          canCollect(c, c.flowers, i) ? [i] : [],
        );
        for (const move of moves(item.cols)) {
          const block = move.source.flowers.slice(move.start);
          const joined = move.target.flowers.concat(block);
          const empty = item.empty + Number(move.target.flowers.length === 0);
          const mixed =
            item.mixed +
            Number(block.some((v) => colorOf(v) !== colorOf(block[0])));
          if (
            canCollect(move.target, joined, move.to) ||
            ready.some((i) => i !== move.from && i !== move.to)
          ) {
            const after = item.cols.slice();
            after[move.from] = {
              ...move.source,
              flowers: move.source.flowers.slice(0, move.start),
            };
            after[move.to] = { ...move.target, flowers: joined };
            const path = [{ from: move.from, first: move.start, to: move.to }];
            for (let node = item; node.parent; node = node.parent)
              path.push(node.move);
            return {
              after,
              moves: path.reverse(),
              example_steps: depth,
              example_empty_landings: empty,
              example_mixed_transfers: mixed,
            };
          }
          if (depth === maxDepth) continue;
          const cols = moveBeforeCollection(item.cols, move, joined);
          const key = keyFor(cols);
          if (seen.has(key)) continue;
          seen.add(key);
          candidates.push({
            cols,
            empty,
            mixed,
            score: rank(cols),
            parent: item,
            move: { from: move.from, first: move.start, to: move.to },
          });
        }
      }
      candidates.sort((a, b) => b.score - a.score);
      layer = candidates.slice(0, width);
    }
    return {
      example_steps: "",
      example_empty_landings: "",
      example_mixed_transfers: "",
    };
  }
  if (searchOnly) {
    let result = firstPotExample(Number(searchOnly), 22);
    if (!result.after) result = firstPotExample(96, 32);
    return result;
  }

  // These metrics describe the first collection on the original board.
  // Future waves are irrelevant until a collection actually happens.
  const choices = {
    opening_legal_moves: 0,
    opening_direct_collect_moves: 0,
    opening_empty_target_moves: 0,
    opening_mixed_moves: 0,
    opening_exposes_mystery_moves: 0,
    opening_setup_for_second_collect: 0,
    opening_already_ready_pots: initial.filter((column, index) =>
      canCollect(column, column.flowers, index),
    ).length,
  };
  for (const move of moves(initial)) {
    const { from, to, start, source, target } = move;
    const block = source.flowers.slice(start);
    const joined = target.flowers.concat(block);
    choices.opening_legal_moves++;
    if (target.flowers.length === 0) choices.opening_empty_target_moves++;
    if (block.some((flower) => colorOf(flower) !== colorOf(block[0])))
      choices.opening_mixed_moves++;
    if (source.flowers[start - 1]?.startsWith("?"))
      choices.opening_exposes_mystery_moves++;
    if (canCollect(target, joined, to)) {
      choices.opening_direct_collect_moves++;
      continue;
    }

    const next = moveBeforeCollection(initial, move, joined);
    const ready = next.flatMap((column, index) =>
      canCollect(column, column.flowers, index) ? [index] : [],
    );
    for (const second of moves(next)) {
      const destinationFlowers = second.target.flowers.concat(
        second.source.flowers.slice(second.start),
      );
      const leavesReadyPot = ready.some(
        (index) => index !== second.from && index !== second.to,
      );
      if (
        !leavesReadyPot &&
        !canCollect(second.target, destinationFlowers, second.to)
      )
        continue;
      choices.opening_setup_for_second_collect++;
      break;
    }
  }

  const {
    opening_already_ready_pots,
    opening_direct_collect_moves,
    opening_setup_for_second_collect,
  } = choices;
  const first_collect_window = opening_already_ready_pots
    ? "already_ready"
    : opening_direct_collect_moves
      ? "direct"
      : opening_setup_for_second_collect
        ? "two_moves"
        : "not_within_two";
  const breadth = collectSearch(choices);
  let example = firstPotExample();
  if (!breadth.first_collect_steps && !example.example_steps)
    example = firstPotExample(160, 40);
  delete example.after;
  delete example.moves;
  return { ...choices, first_collect_window, ...breadth, ...example };
}

function playThrough(level) {
  let best;
  for (const width of [24, 12, 40, 68, 5, 90, 17, 8]) {
    const candidate = searchRound(level, width);
    if (
      !best ||
      candidate.run_pots > best.run_pots ||
      (candidate.run_pots === best.run_pots &&
        candidate.run_steps < best.run_steps)
    )
      best = candidate;
    if (best.run_status === "goal") break;
  }
  for (let trial = 1; best.run_status !== "goal" && trial <= 100; trial++) {
    const candidate = searchRound(level, [12, 24, 40, 55][trial % 4], trial);
    if (candidate.run_status === "goal" || candidate.run_pots > best.run_pots)
      best = candidate;
  }
  return best;
}

function searchRound(level, width, trial = 0) {
  let cols = level.initial.map(columnOf);
  const caps = [
    ...(level.columnCaps?.initial ?? cols.map(() => level.capacity)),
  ];
  const frozen = new Set(level.frozenPots ?? []);
  const cups = [];
  let steps = 0;
  const stages = [];
  const path = [];
  let stop = "goal";
  while (cups.length < level.targetCups) {
    const result = openingChoices(
      cols,
      caps,
      { ...level, frozenPots: [...frozen] },
      width,
      trial ? trial * 31 + cups.length : 0,
    );
    if (!result.after) {
      stop = "search_incomplete";
      break;
    }
    path.push(...result.moves);
    cols = result.after;
    steps += result.example_steps;
    const oldDone = cups.length;
    let again = true;
    while (again) {
      again = false;
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (
          !caps[i] ||
          c.lock ||
          c.pot === "-" ||
          frozen.has(i) ||
          c.flowers.length !== caps[i] ||
          !c.flowers.every((f) => f === c.pot)
        )
          continue;
        const index = cups.length;
        cups.push(c.pot);
        if (level.sunlight && Number(c.pot) === level.sunlight.typeId) {
          frozen.clear();
          cols = cols.map((v) => ({
            ...v,
            flowers: v.flowers.map((f) => (f.startsWith("i") ? f.slice(1) : f)),
          }));
        }
        const inc =
          level.incoming[index] === undefined
            ? { pot: "x", flowers: [], lock: false }
            : columnOf(level.incoming[index]);
        caps[i] =
          inc.pot === "x"
            ? 0
            : (level.columnCaps?.incoming?.[index] ?? level.capacity);
        cols[i] = {
          pot: inc.pot === "x" ? "-" : inc.pot,
          flowers: [],
          lock: false,
          lockInfo: null,
        };
        const order = [i, ...cols.map((_, n) => n).filter((n) => n !== i)];
        for (const flower of inc.flowers) {
          const target = order.find(
            (n) => !cols[n].lock && cols[n].flowers.length < caps[n],
          );
          if (target === undefined) break;
          cols[target] = {
            ...cols[target],
            flowers: [...cols[target].flowers, flower],
          };
        }
        cols[i].lock = inc.lock;
        cols[i].lockInfo = inc.lockInfo;
        again = true;
      }
    }
    if (cups.length <= oldDone) throw Error("candidate did not collect");
    stages.push(result.example_steps + "步收" + (cups.length - oldDone) + "盆");
    cols = cols.map((c) => {
      const lock = c.lockInfo;
      const cleared =
        c.lock &&
        (lock.condition === "collect_count"
          ? cups.length
          : cups.filter((v) => Number(v) === lock.typeId).length) >= lock.count;
      const tail = c.flowers.at(-1);
      return {
        ...c,
        lock: c.lock && !cleared,
        flowers: tail?.startsWith("?")
          ? [...c.flowers.slice(0, -1), tail.slice(1)]
          : c.flowers,
      };
    });
  }
  const out = {
    run_status: stop,
    run_pots: cups.length,
    run_steps: steps,
    run_search_width: width,
    run_target_order_trial: trial,
    run_stages: stages.join(" → "),
    moves: path,
  };
  return out;
}

export function analyzeLevel(level) {
  const initial = level.initial.map(columnOf);
  const incoming = level.incoming.map(columnOf);
  const cols = [...initial, ...incoming];
  const openingFlowers = initial.flatMap((col) => col.flowers);
  const futureFlowers = incoming.flatMap((col) => col.flowers);
  const flowers = [...openingFlowers, ...futureFlowers];
  const capacities =
    level.columnCaps?.initial ?? initial.map(() => level.capacity);
  const remaining = capacities.map(
    (cap, index) => cap - initial[index].flowers.length,
  );
  const opening_mixed_ropes = initial.filter(
    (col) => new Set(col.flowers.map(colorOf)).size > 1,
  ).length;
  const opening_color_breaks = initial.reduce(
    (count, col) =>
      count +
      col.flowers.filter(
        (flower, index) =>
          index > 0 && colorOf(flower) !== colorOf(col.flowers[index - 1]),
      ).length,
    0,
  );
  const playable_open_slots = remaining.reduce(
    (count, slots, index) => count + (initial[index].lock ? 0 : slots),
    0,
  );
  const emptyPlayableRopes = initial.filter(
    (col) => !col.flowers.length && !col.lock,
  ).length;
  const hidden_flowers = flowers.filter((flower) =>
    flower.startsWith("?"),
  ).length;
  const frozen_flowers = flowers.filter((flower) =>
    flower.startsWith("i"),
  ).length;
  const locked_ropes = cols.filter((col) => col.lock).length;
  const refill_waves = incoming.filter((col) => col.pot !== "x").length;
  const choices = openingChoices(initial, capacities, level);
  const profile = [
    playable_open_slots < level.capacity ? "开局余位紧" : "开局余位较多",
    emptyPlayableRopes === 0
      ? "无可用空绳"
      : "有 " + emptyPlayableRopes + " 条空绳",
    {
      already_ready: "开局已有满色盆",
      direct: "首步可收盆",
      two_moves: "两步内可收首盆",
      not_within_two: "两步内未找到首盆",
    }[choices.first_collect_window],
  ];
  if (opening_mixed_ropes >= 4) profile.push("多绳混色");
  if (refill_waves) profile.push(refill_waves + " 次替换");
  if (hidden_flowers) profile.push(hidden_flowers + " 朵问号");
  if (locked_ropes) profile.push(locked_ropes + " 次锁绳");
  if (frozen_flowers || level.frozenPots?.length) profile.push("有冰冻");
  return {
    initial_ropes: initial.length,
    rows: level.layoutRows ?? 1,
    max_capacity: level.capacity,
    capacity_varies: Number(Boolean(level.columnCaps)),
    target_pots: level.targetCups,
    opening_colors: new Set(openingFlowers.map(colorOf)).size,
    color_count: new Set(flowers.map(colorOf)).size,
    open_slots: remaining.reduce((count, slots) => count + slots, 0),
    playable_open_slots,
    initial_parking_ropes: initial.filter((col) => col.pot === "-").length,
    initially_empty_ropes: initial.filter((col) => !col.flowers.length).length,
    opening_playable_empty_ropes: emptyPlayableRopes,
    full_opening_ropes: remaining.filter((slots) => slots === 0).length,
    opening_mixed_ropes,
    opening_color_breaks,
    ...choices,
    ...playThrough(level),
    refill_waves,
    opening_lock_goals: initial
      .filter((c) => c.lock)
      .map((c) =>
        c.lockInfo.condition === "collect_type"
          ? "指定色" + c.lockInfo.count + "盆"
          : "累计" + c.lockInfo.count + "盆",
      )
      .join("、"),
    wave_plan: Array.from({ length: level.targetCups }, (_, index) => {
      const c = incoming[index];
      if (!c || c.pot === "x") return "退";
      const kind = c.pot === "-" ? "暂存" : "彩盆";
      const hidden = c.flowers.filter((f) => f.startsWith("?")).length;
      const ice = c.flowers.filter((f) => f.startsWith("i")).length;
      return (
        kind +
        "+" +
        c.flowers.length +
        (hidden ? " 问" + hidden : "") +
        (ice ? " 冰" + ice : "") +
        (c.lock
          ? " 锁" +
            (c.lockInfo.condition === "collect_type" ? "指定色" : "累计") +
            c.lockInfo.count
          : "")
      );
    }).join(" → "),
    first_replacement:
      !incoming.length || incoming[0].pot === "x"
        ? "退场"
        : incoming[0].pot === "-"
          ? "暂存绳"
          : "彩色盆",
    first_replacement_flowers: incoming[0]?.flowers.length ?? 0,
    refill_flowers: futureFlowers.length,
    parking_refills: incoming.filter((col) => col.pot === "-").length,
    opening_hidden_flowers: openingFlowers.filter((flower) =>
      flower.startsWith("?"),
    ).length,
    opening_locked_ropes: initial.filter((col) => col.lock).length,
    hidden_flowers,
    frozen_flowers,
    frozen_pots: level.frozenPots?.length ?? 0,
    locked_ropes,
    sunlight: Number(Boolean(level.sunlight)),
    design_profile: profile.join("、"),
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const filename = process.argv[2];
  if (!filename) {
    console.error(
      "Usage: node tools/research/analyze-flower-level.mjs level.json",
    );
    process.exitCode = 1;
  } else {
    const level = JSON.parse(readFileSync(filename, "utf8"));
    console.log(JSON.stringify(analyzeLevel(level), null, 2));
  }
}
