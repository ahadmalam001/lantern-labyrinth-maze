// Keyboard and mouse: WASD/arrows walk, clicking a corridor pathfinds there,
// clicking a sidebar button presses it. Buttons are registered by render.js.
import { VIEW } from "./config.js";
import { pressDirection, releaseDirection, showHint, startLevel, walkTo } from "./world.js";
import { isMuted, playEvent, setMuted } from "./audio.js";

const KEY_DIRS = {
  ArrowUp: "up", KeyW: "up", ArrowRight: "right", KeyD: "right",
  ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left",
};

export const buttons = [];
export function registerButtons(list) {
  buttons.length = 0;
  buttons.push(...list);
}

export function attachInput(canvas, game, hooks) {
  const held = [];
  window.addEventListener("keydown", (event) => {
    if (KEY_DIRS[event.code]) {
      event.preventDefault();
      const dir = KEY_DIRS[event.code];
      if (!held.includes(dir)) held.push(dir);
      if (game.screen === "title") hooks.start();
      pressDirection(game, dir);
      return;
    }
    if (event.code === "Space" || event.code === "Enter") {
      event.preventDefault();
      hooks.primary();
    } else if (event.code === "KeyR" && game.level) {
      startLevel(game, game.levelIndex);
      playEvent("click");
    } else if (event.code === "KeyH") {
      if (showHint(game)) playEvent("hint");
    } else if (event.code === "KeyP") {
      hooks.togglePause();
    } else if (event.code === "KeyM") {
      setMuted(!isMuted());
    }
  });
  window.addEventListener("keyup", (event) => {
    const dir = KEY_DIRS[event.code];
    if (!dir) return;
    const at = held.indexOf(dir);
    if (at >= 0) held.splice(at, 1);
    if (held.length) pressDirection(game, held[held.length - 1]);
    else releaseDirection(game, dir);
  });

  canvas.addEventListener("pointerdown", (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * VIEW.width / rect.width;
    const y = (event.clientY - rect.top) * VIEW.height / rect.height;
    for (const button of buttons) {
      if (x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h) {
        playEvent("click");
        button.action();
        return;
      }
    }
    const cell = hooks.cellAtPixel(x, y);
    if (cell && game.screen === "play" && walkTo(game, cell)) playEvent("click");
    else if (game.screen === "title") hooks.start();
  });
}
