// Deterministic screenshot scenes (?shot=cover|keys|sentinel|win&seed=N).
// Each stages a real run mid-action — player on the solution path, map partly
// filled gold, keys/gems partly collected, sentinels close — then freezes it,
// so every capture renders the same frame of the game's own code.
import { LEVELS } from "./config.js";
import { cellKey, findPath } from "./maze.js";
import { finishLevel, revealAround, showHint, startLevel } from "./world.js";

export const SHOT_NAMES = ["cover", "keys", "sentinel", "win"];

function stageRun(game, levelIndex, seed, fraction, options = {}) {
  game.unlocked = LEVELS.length;
  const level = startLevel(game, levelIndex, seed);
  const path = level.solution;
  const at = Math.max(3, Math.min(path.length - 2, Math.floor(path.length * fraction)));
  const here = path[at];

  // Walk the trail up to here: explored map, breadcrumbs, steps and clock.
  level.trail = path.slice(0, at + 1).map((c) => ({ x: c.x, y: c.y }));
  for (const cell of level.trail) revealAround(game, cell.x, cell.y);
  // A few explored side branches, as a real player would have peeked into.
  for (let i = 0; i < path.length; i += 11) revealAround(game, path[i].x, path[i].y);
  level.steps = Math.round(at * 1.35) + 12;
  level.elapsed = Math.round(level.steps * 0.62);
  level.score = options.score ?? 640;
  level.hearts = options.hearts ?? 3;

  // Keys behind us are taken and their gates open; the next key may be held.
  level.keys.forEach((key, i) => {
    if (i < (options.keysTaken ?? 1)) {
      key.taken = true;
      if (level.doors[i]) level.doors[i].open = true;
    }
  });
  if (options.holdingKey !== undefined && level.keys[options.holdingKey]) {
    level.keys[options.holdingKey].taken = true;
    level.keysHeld = [options.holdingKey];
  }
  level.gems.forEach((gem, i) => { if (i % 3 === 0) { gem.taken = true; level.gemsTaken++; } });
  if (options.shield) level.shield = true;
  if (options.boots) level.bootsUntil = level.elapsed + 12;
  if (options.lantern) { level.lanternUntil = level.elapsed + 20; revealAround(game, here.x, here.y); }

  const player = level.player;
  player.x = player.fromX = player.toX = here.x;
  player.y = player.fromY = player.toY = here.y;
  player.progress = 1;
  player.facing = "right";

  // Park sentinels on nearby path cells so the threat reads in the frame.
  const spots = [at + 6, at - 9, at + 14, at - 16, at + 22, at - 24];
  level.sentinels.forEach((sentinel, i) => {
    const cell = path[Math.max(0, Math.min(path.length - 1, spots[i % spots.length]))];
    sentinel.x = sentinel.fromX = sentinel.toX = cell.x;
    sentinel.y = sentinel.fromY = sentinel.toY = cell.y;
    sentinel.progress = 1;
  });
  game.message = options.message || "";
  game.messageUntil = level.elapsed + 99;
  if (options.hint) {
    const nextKey = level.keys.find((k) => !k.taken);
    const goal = nextKey ? { x: nextKey.x, y: nextKey.y } : level.exit;
    level.hintPath = findPath(level.maze, here, goal) || [];
    level.hintUntil = level.elapsed + 99;
    level.hintsLeft = 2;
  }
  return level;
}

export function applyShot(game, name, seed) {
  if (name === "cover") {
    // Level 4 garden: one gate open, second key held, sentinel closing in.
    stageRun(game, 3, seed, 0.46, {
      keysTaken: 1, holdingKey: 1, score: 780, shield: true,
      message: "Ember Key found! Open its gate — a sentinel is close behind you.",
    });
  } else if (name === "keys") {
    // Level 7 sunset: compass trail to the next key, boots active.
    stageRun(game, 6, seed + 17, 0.34, {
      keysTaken: 1, score: 1150, boots: true, hint: true, hearts: 2,
      message: "Compass: the dotted trail leads to the Ember Key.",
    });
  } else if (name === "sentinel") {
    // Level 10 ember cloister: lantern lit, spikes up, sentinels converging.
    const level = stageRun(game, 9, seed + 43, 0.58, {
      keysTaken: 2, holdingKey: 2, score: 1640, lantern: true, hearts: 2,
      message: "Lantern lit — the map reveals wider. Mind the spike plates!",
    });
    level.traps.forEach((trap) => { trap.phase = 0; });
  } else if (name === "win") {
    const level = stageRun(game, 10, seed + 71, 0.97, {
      keysTaken: 3, score: 2210, hearts: 3,
    });
    level.player.x = level.player.fromX = level.player.toX = level.exit.x;
    level.player.y = level.player.fromY = level.player.toY = level.exit.y;
    level.steps = Math.round(level.parSteps * 1.15);
    level.elapsed = Math.round(level.parSeconds * 0.92);
    for (const cell of level.solution) {
      level.explored.add(cellKey(cell.x, cell.y));
      revealAround(game, cell.x, cell.y);
    }
    finishLevel(game, true);
  } else {
    return false;
  }
  game.screen = name === "win" ? "won" : "play";
  return true;
}
