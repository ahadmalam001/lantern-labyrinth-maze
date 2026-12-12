// Game state and rules: levels, movement, sentinels, traps, power-ups,
// score, timer, steps, win and lose. Rendering and input live elsewhere.
import { LEVELS, MODES, POWERUPS, TUNING } from "./config.js";
import { addShortcutsWithinRegions, cellKey, deadEnds, distancesFrom, findPath, generateMaze, openNeighbours, placeKeysAndDoors } from "./maze.js";
import { makeRng } from "./random.js";

export function createGame(seedBase = 20261212) {
  return {
    seedBase, mode: "campaign", levelIndex: 0, unlocked: 1,
    screen: "title", totalScore: 0, best: {}, message: "", messageUntil: 0,
    level: null, events: [],
  };
}

function say(game, text, seconds = 2.6) {
  game.message = text;
  game.messageUntil = game.level ? game.level.elapsed + seconds : seconds;
}

export function startLevel(game, levelIndex, seedOverride = null) {
  const spec = LEVELS[levelIndex];
  const seed = seedOverride ?? (game.seedBase + levelIndex * 7919);
  const rng = makeRng(seed ^ 0x9e3779b9);
  const maze = generateMaze(spec.cols, spec.rows, seed);
  const start = { x: 0, y: spec.rows - 1 };
  const exit = { x: spec.cols - 1, y: 0 };
  const { doors, keys, solution } = placeKeysAndDoors(maze, start, exit, spec.keys, rng);
  addShortcutsWithinRegions(maze, doors, rng);
  const reserved = new Set([cellKey(start.x, start.y), cellKey(exit.x, exit.y),
    ...doors.map((d) => cellKey(d.x, d.y)), ...keys.map((k) => cellKey(k.x, k.y))]);
  const dist = distancesFrom(maze, start);
  const farCells = maze.cells.filter((c) => !reserved.has(cellKey(c.x, c.y)) && dist[c.y * spec.cols + c.x] > 6);

  const gems = [];
  for (const cell of rng.shuffle(deadEnds(maze).concat(farCells))) {
    if (gems.length >= spec.gems) break;
    const key = cellKey(cell.x, cell.y);
    if (reserved.has(key)) continue;
    reserved.add(key);
    gems.push({ x: cell.x, y: cell.y, taken: false });
  }
  const traps = [];
  for (const cell of rng.shuffle(farCells)) {
    if (traps.length >= spec.traps) break;
    const key = cellKey(cell.x, cell.y);
    if (reserved.has(key)) continue;
    reserved.add(key);
    traps.push({ x: cell.x, y: cell.y, phase: rng.next() * TUNING.trapPeriodSeconds });
  }
  const powerups = [];
  for (const cell of rng.shuffle(farCells)) {
    if (powerups.length >= 3) break;
    const key = cellKey(cell.x, cell.y);
    if (reserved.has(key)) continue;
    reserved.add(key);
    powerups.push({ x: cell.x, y: cell.y, kind: POWERUPS[powerups.length % POWERUPS.length].id, taken: false });
  }
  const sentinels = [];
  const sentinelCount = game.mode === "zen" ? 0 : spec.sentinels;
  for (const cell of rng.shuffle(farCells)) {
    if (sentinels.length >= sentinelCount) break;
    if (dist[cell.y * spec.cols + cell.x] < Math.floor(spec.cols * 0.55)) continue;
    if (sentinels.some((s) => Math.abs(s.x - cell.x) + Math.abs(s.y - cell.y) < 6)) continue;
    sentinels.push(makeWalker(cell.x, cell.y, rng));
  }

  // Par is the true optimal route: BFS over (cell, keys-ever-taken), where a
  // door is passable once its key has been taken.
  const parSteps = optimalRouteSteps(maze, start, exit, keys, doors) || solution.length;
  game.levelIndex = levelIndex;
  game.screen = "play";
  game.level = {
    spec, seed, maze, start, exit, doors, keys, gems, traps, powerups, sentinels, solution,
    player: { ...makeWalker(start.x, start.y, rng), facing: "right" },
    elapsed: 0, steps: 0, score: 0, hearts: TUNING.startHearts,
    keysHeld: [], gemsTaken: 0, hintsLeft: TUNING.hintsPerLevel, hintUntil: 0, hintPath: [],
    explored: new Set(), trail: [], invulnerableUntil: 0, shield: false,
    bootsUntil: 0, lanternUntil: 0, clockBonus: 0, finished: null, shake: 0,
    parSteps, parSeconds: Math.max(35, Math.round(parSteps * 0.75)),
    timeLimit: Math.max(75, Math.round(parSteps * 1.5)),
    queue: [], heldDir: null,
  };
  revealAround(game, start.x, start.y);
  say(game, "Find the " + spec.keys + (spec.keys === 1 ? " key" : " keys") + ", open the gate, ring the Sunken Bell!");
  return game.level;
}

function makeWalker(x, y, rng) {
  return { x, y, fromX: x, fromY: y, toX: x, toY: y, progress: 1, rngState: rng.int(1, 999999) };
}

export function optimalRouteSteps(maze, start, exit, keys, doors) {
  const keyAt = new Map(keys.map((k, i) => [cellKey(k.x, k.y), i]));
  const doorAt = new Map(doors.map((d, i) => [cellKey(d.x, d.y), i]));
  const startMask = keyAt.has(cellKey(start.x, start.y)) ? 1 << keyAt.get(cellKey(start.x, start.y)) : 0;
  const seen = new Set([start.x + "," + start.y + "," + startMask]);
  const queue = [{ x: start.x, y: start.y, mask: startMask, steps: 0 }];
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head];
    if (here.x === exit.x && here.y === exit.y) return here.steps;
    for (const next of openNeighbours(maze, here.x, here.y)) {
      const doorIndex = doorAt.get(cellKey(next.x, next.y));
      if (doorIndex !== undefined && !(here.mask & (1 << doorIndex))) continue;
      let mask = here.mask;
      const keyIndex = keyAt.get(cellKey(next.x, next.y));
      if (keyIndex !== undefined) mask |= 1 << keyIndex;
      const id = next.x + "," + next.y + "," + mask;
      if (seen.has(id)) continue;
      seen.add(id);
      queue.push({ x: next.x, y: next.y, mask, steps: here.steps + 1 });
    }
  }
  return null;
}

export function closedDoorCells(level) {
  return new Set(level.doors.filter((d) => !d.open).map((d) => cellKey(d.x, d.y)));
}

export function revealAround(game, x, y) {
  const level = game.level;
  const radius = level.elapsed < level.lanternUntil ? 2 : 1;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const cx = x + dx, cy = y + dy;
      if (cx < 0 || cy < 0 || cx >= level.spec.cols || cy >= level.spec.rows) continue;
      if (Math.abs(dx) + Math.abs(dy) <= radius + 1) level.explored.add(cellKey(cx, cy));
    }
  }
}

export function exploredPercent(level) {
  return Math.round(100 * level.explored.size / (level.spec.cols * level.spec.rows));
}

// Queue a walk to a clicked cell (mouse control); returns false if unreachable.
export function walkTo(game, goal) {
  const level = game.level;
  if (!level || level.finished) return false;
  const from = { x: level.player.toX, y: level.player.toY };
  const path = findPath(level.maze, from, goal, closedDoorCells(level));
  if (!path || !path.length) return false;
  level.queue = path;
  return true;
}

export function pressDirection(game, dirName) {
  const level = game.level;
  if (!level || level.finished) return;
  level.heldDir = dirName;
  level.queue = [];
}

export function releaseDirection(game, dirName) {
  if (game.level && game.level.heldDir === dirName) game.level.heldDir = null;
}

const DIR_BY_NAME = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };

function tryStepPlayer(game, dx, dy) {
  const level = game.level, player = level.player;
  const nx = player.x + dx, ny = player.y + dy;
  const neighbours = openNeighbours(level.maze, player.x, player.y);
  if (!neighbours.some((n) => n.x === nx && n.y === ny)) {
    game.events.push({ type: "bump" });
    return false;
  }
  const door = level.doors.find((d) => !d.open && d.x === nx && d.y === ny);
  if (door) {
    if (!level.keysHeld.includes(door.color)) {
      say(game, "Locked gate — you need the matching key first.");
      game.events.push({ type: "locked" });
      return false;
    }
    door.open = true;
    level.keysHeld = level.keysHeld.filter((c) => c !== door.color);
    level.score += 100;
    say(game, "Gate opened! +100");
    game.events.push({ type: "door" });
  }
  player.fromX = player.x; player.fromY = player.y;
  player.toX = nx; player.toY = ny; player.progress = 0;
  player.facing = dx > 0 ? "right" : dx < 0 ? "left" : dy > 0 ? "down" : "up";
  return true;
}

function arrivePlayer(game) {
  const level = game.level, player = level.player;
  player.x = player.toX; player.y = player.toY;
  level.steps++;
  level.trail.push({ x: player.x, y: player.y });
  if (level.trail.length > 400) level.trail.shift();
  revealAround(game, player.x, player.y);

  const key = level.keys.find((k) => !k.taken && k.x === player.x && k.y === player.y);
  if (key) {
    key.taken = true;
    level.keysHeld.push(key.color);
    level.score += TUNING.scoreKey;
    say(game, "Key found! +" + TUNING.scoreKey + " — now open its gate.");
    game.events.push({ type: "key" });
  }
  const gem = level.gems.find((g) => !g.taken && g.x === player.x && g.y === player.y);
  if (gem) {
    gem.taken = true; level.gemsTaken++;
    level.score += TUNING.scoreGem;
    game.events.push({ type: "gem" });
  }
  const power = level.powerups.find((p) => !p.taken && p.x === player.x && p.y === player.y);
  if (power) applyPowerup(game, power);
  if (player.x === level.exit.x && player.y === level.exit.y) finishLevel(game, true);
}

function applyPowerup(game, power) {
  const level = game.level;
  power.taken = true;
  level.score += TUNING.scorePowerup;
  if (power.kind === "lantern") { level.lanternUntil = level.elapsed + 25; revealAround(game, level.player.x, level.player.y); say(game, "Lantern lit — the map reveals wider for 25s."); }
  if (power.kind === "boots") { level.bootsUntil = level.elapsed + 18; say(game, "Swift Boots — you walk faster for 18s."); }
  if (power.kind === "shield") { level.shield = true; say(game, "Aegis Shield — it will block the next hit."); }
  if (power.kind === "compass") showHint(game, true);
  if (power.kind === "clock") { level.clockBonus += 20; say(game, "Bell Clock — +20 seconds."); }
  game.events.push({ type: "powerup" });
}

export function showHint(game, free = false) {
  const level = game.level;
  if (!level || level.finished) return false;
  if (!free && level.hintsLeft <= 0) { say(game, "No compass hints left on this level."); return false; }
  const from = { x: level.player.x, y: level.player.y };
  // Hint to the next thing that matters: an untaken key, else the exit.
  const closed = level.doors.find((d) => !d.open);
  const neededKey = closed && !level.keysHeld.includes(closed.color)
    ? level.keys.find((k) => k.color === closed.color && !k.taken) : null;
  const nextKey = neededKey || (!closed ? null : null);
  const goal = nextKey ? { x: nextKey.x, y: nextKey.y } : level.exit;
  const path = findPath(level.maze, from, goal, closedDoorCells(level))
    || findPath(level.maze, from, goal);
  if (!path) return false;
  if (!free) level.hintsLeft--;
  level.hintPath = path;
  level.hintUntil = level.elapsed + TUNING.hintSeconds;
  say(game, nextKey ? "Compass: the dotted trail leads to a key." : "Compass: the dotted trail leads to the Bell Gate.");
  game.events.push({ type: "hint" });
  return true;
}

function hurtPlayer(game, why, respawn = true) {
  const level = game.level;
  if (level.elapsed < level.invulnerableUntil || level.finished) return;
  if (level.shield) {
    level.shield = false;
    level.invulnerableUntil = level.elapsed + 2;
    say(game, "Your Aegis Shield blocked the hit!");
    game.events.push({ type: "shield" });
    return;
  }
  level.hearts--;
  level.shake = 0.35;
  level.invulnerableUntil = level.elapsed + 2.2;
  game.events.push({ type: "hurt" });
  if (level.hearts <= 0) { finishLevel(game, false, why); return; }
  say(game, why + " " + level.hearts + (level.hearts === 1 ? " heart" : " hearts") + " left" + (respawn ? " — back to the start." : "."));
  if (!respawn) return;
  const player = level.player;
  player.x = player.fromX = player.toX = level.start.x;
  player.y = player.fromY = player.toY = level.start.y;
  player.progress = 1;
  level.queue = [];
  revealAround(game, player.x, player.y);
}

export function trapIsUp(level, trap) {
  const cycle = (level.elapsed + trap.phase) % TUNING.trapPeriodSeconds;
  return cycle < TUNING.trapUpSeconds;
}

function stepSentinel(game, sentinel) {
  const level = game.level;
  const player = level.player;
  const distToPlayer = Math.abs(sentinel.x - player.x) + Math.abs(sentinel.y - player.y);
  let next = null;
  if (distToPlayer <= TUNING.sentinelChaseRadius) {
    const path = findPath(level.maze, sentinel, { x: player.x, y: player.y }, closedDoorCells(level));
    if (path && path.length) next = path[0];
  }
  if (!next) {
    const options = openNeighbours(level.maze, sentinel.x, sentinel.y, closedDoorCells(level));
    if (!options.length) return;
    sentinel.rngState = (Math.imul(sentinel.rngState, 1103515245) + 12345) >>> 0;
    next = options[sentinel.rngState % options.length];
  }
  sentinel.fromX = sentinel.x; sentinel.fromY = sentinel.y;
  sentinel.toX = next.x; sentinel.toY = next.y; sentinel.progress = 0;
}

export function timeLeft(game) {
  const level = game.level;
  if (game.mode !== "timed") return null;
  return Math.max(0, level.timeLimit + level.clockBonus - level.elapsed);
}

export function updateGame(game, dt) {
  const level = game.level;
  if (!level || game.screen !== "play" || level.finished) return;
  level.elapsed += dt;
  if (level.shake > 0) level.shake = Math.max(0, level.shake - dt);
  if (game.mode === "timed" && timeLeft(game) <= 0) { finishLevel(game, false, "The bell rang."); return; }

  const player = level.player;
  if (player.progress < 1) {
    const speed = level.elapsed < level.bootsUntil ? TUNING.boostedCellsPerSecond : TUNING.playerCellsPerSecond;
    player.progress = Math.min(1, player.progress + dt * speed);
    if (player.progress >= 1) arrivePlayer(game);
  } else if (level.queue.length) {
    const next = level.queue[0];
    if (tryStepPlayer(game, next.x - player.x, next.y - player.y)) level.queue.shift();
    else level.queue = [];
  } else if (level.heldDir) {
    const [dx, dy] = DIR_BY_NAME[level.heldDir];
    tryStepPlayer(game, dx, dy);
  }

  for (const sentinel of level.sentinels) {
    if (sentinel.progress < 1) {
      sentinel.progress = Math.min(1, sentinel.progress + dt * TUNING.sentinelCellsPerSecond);
      if (sentinel.progress >= 1) { sentinel.x = sentinel.toX; sentinel.y = sentinel.toY; }
    } else stepSentinel(game, sentinel);
    const px = player.fromX + (player.toX - player.fromX) * player.progress;
    const py = player.fromY + (player.toY - player.fromY) * player.progress;
    const sx = sentinel.fromX + (sentinel.toX - sentinel.fromX) * sentinel.progress;
    const sy = sentinel.fromY + (sentinel.toY - sentinel.fromY) * sentinel.progress;
    if (Math.hypot(px - sx, py - sy) < 0.45) hurtPlayer(game, "A sentinel caught you!");
  }

  const trap = level.traps.find((t) => t.x === player.x && t.y === player.y && player.progress >= 1);
  if (trap && trapIsUp(level, trap)) {
    // Spikes punish lingering, not passing through: 0.35s of dwell hurts.
    level.trapDwell = (level.trapDwell || 0) + dt;
    if (level.trapDwell > 0.35) { level.trapDwell = 0; hurtPlayer(game, "Spikes! Watch the floor plates.", false); }
  } else level.trapDwell = 0;
}

export function finishLevel(game, won, why = "") {
  const level = game.level;
  if (level.finished) return;
  let bonus = 0, stars = 0;
  if (won) {
    bonus = Math.max(0, Math.round((level.parSeconds * 1.7 - level.elapsed) * 4))
      + Math.max(0, (level.parSteps * 2 - level.steps) * 3) + level.hearts * 100;
    level.score += bonus;
    stars = 1 + (level.elapsed <= level.parSeconds * 1.5 ? 1 : 0) + (level.steps <= level.parSteps * 2 ? 1 : 0);
    game.totalScore += level.score;
    game.unlocked = Math.max(game.unlocked, Math.min(LEVELS.length, game.levelIndex + 2));
    const best = game.best[game.levelIndex];
    if (!best || level.score > best.score) {
      game.best[game.levelIndex] = { score: level.score, seconds: Math.round(level.elapsed), steps: level.steps, stars };
    }
    game.events.push({ type: "win" });
  } else game.events.push({ type: "lose" });
  level.finished = { won, why, bonus, stars };
  game.screen = won ? "won" : "lost";
}

export function setMode(game, modeId) {
  if (MODES.some((m) => m.id === modeId)) game.mode = modeId;
}

export function formatClock(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}
