// Boot and fixed-step loop. ?shot=<name>&seed=<n> stages a frozen screenshot
// scene; without it the game opens on the title over a live first maze.
import { LEVELS } from "./config.js";
import { createGame, setMode, showHint, startLevel, updateGame } from "./world.js";
import { cellAtPixel, drawGame } from "./render.js";
import { attachInput } from "./input.js";
import { playEvent } from "./audio.js";
import { SHOT_NAMES, applyShot } from "./shots.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed")) || 20261212;
const shot = params.get("shot");

const game = createGame(seed);
let paused = false;
let frozen = false;

const hooks = {
  get paused() { return paused; },
  start() {
    if (game.screen === "title") { game.screen = "play"; playEvent("click"); }
  },
  primary() {
    if (game.screen === "title") hooks.start();
    else if (game.screen === "won" && game.levelIndex < LEVELS.length - 1) hooks.nextLevel();
    else if (game.screen === "won" || game.screen === "lost") hooks.restart();
  },
  restart() {
    paused = false;
    startLevel(game, game.levelIndex);
    playEvent("click");
  },
  nextLevel() {
    paused = false;
    startLevel(game, Math.min(LEVELS.length - 1, game.levelIndex + 1));
    playEvent("click");
  },
  playLevel(index) {
    paused = false;
    startLevel(game, index);
    playEvent("click");
  },
  setMode(modeId) {
    setMode(game, modeId);
    paused = false;
    startLevel(game, game.levelIndex);
    playEvent("click");
  },
  hint() { if (showHint(game)) playEvent("hint"); },
  togglePause() {
    if (game.screen === "play") { paused = !paused; playEvent("click"); }
  },
  cellAtPixel(x, y) { return cellAtPixel(game, x, y); },
};

if (shot && SHOT_NAMES.includes(shot)) {
  applyShot(game, shot, seed);
  frozen = true;
} else {
  startLevel(game, 0);
  game.screen = "title";
}

attachInput(canvas, game, hooks);
document.body.classList.add("ready");

// Exposed for automated smoke tests; harmless in normal play.
window.__lanternLabyrinth = { game, hooks, startLevel, updateGame };

let last = performance.now();
let accumulator = 0;
const STEP = 1 / 60;
function frame(nowMs) {
  const now = nowMs / 1000;
  let dt = Math.min(0.1, (nowMs - last) / 1000);
  last = nowMs;
  if (!paused && !frozen) {
    accumulator += dt;
    while (accumulator >= STEP) {
      updateGame(game, STEP);
      accumulator -= STEP;
    }
    for (const event of game.events.splice(0)) playEvent(event.type);
  }
  drawGame(ctx, game, hooks, frozen ? 12.5 : now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
