// All drawing: the maze, the keeper, sentinels, HUD, the filling minimap,
// objective and inventory panels, level map, mode buttons and end screens.
// Every pixel is drawn in code — no image files.
import { KEY_COLORS, KEY_NAMES, LEVELS, MAZE_BOX, MODES, POWERUPS, SIDE_BOX, THEMES, VIEW } from "./config.js";
import { cellKey } from "./maze.js";
import { cellHash } from "./random.js";
import { exploredPercent, formatClock, timeLeft, trapIsUp } from "./world.js";
import { registerButtons } from "./input.js";
import { isMuted } from "./audio.js";

const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

export function mazeGeometry(level) {
  const cell = Math.min(MAZE_BOX.width / level.spec.cols, MAZE_BOX.height / level.spec.rows);
  return {
    cell,
    x: MAZE_BOX.x + (MAZE_BOX.width - cell * level.spec.cols) / 2,
    y: MAZE_BOX.y + (MAZE_BOX.height - cell * level.spec.rows) / 2,
    width: cell * level.spec.cols,
    height: cell * level.spec.rows,
  };
}

export function cellAtPixel(game, px, py) {
  if (!game.level) return null;
  const geo = mazeGeometry(game.level);
  const x = Math.floor((px - geo.x) / geo.cell);
  const y = Math.floor((py - geo.y) / geo.cell);
  if (x < 0 || y < 0 || x >= game.level.spec.cols || y >= game.level.spec.rows) return null;
  return { x, y };
}

function panel(ctx, x, y, w, h, fill, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

function text(ctx, value, x, y, size, color, weight = 700, align = "left") {
  ctx.font = weight + " " + size + "px " + FONT;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(value, x, y);
}

function wrapText(ctx, value, x, y, maxWidth, size, color, lineHeight = 17) {
  ctx.font = "600 " + size + "px " + FONT;
  const words = value.split(" ");
  let line = "", lines = 0;
  for (const word of words) {
    const trial = line ? line + " " + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, y + lines * lineHeight, size, color, 600);
      line = word; lines++;
    } else line = trial;
  }
  if (line) text(ctx, line, x, y + lines * lineHeight, size, color, 600);
  return lines + 1;
}

function pill(ctx, x, y, w, label, value, theme) {
  panel(ctx, x, y, w, 40, "#ffffff", theme.wallDark);
  text(ctx, label, x + w / 2, y + 11, 10, theme.wallDark, 800, "center");
  text(ctx, value, x + w / 2, y + 28, 17, theme.ink, 900, "center");
}

function button(ctx, list, x, y, w, h, label, action, fill, ink, size = 13) {
  panel(ctx, x, y, w, h, fill, ink);
  text(ctx, label, x + w / 2, y + h / 2 + 1, size, ink, 900, "center");
  list.push({ x, y, w, h, action });
}

export function drawGame(ctx, game, hooks, now) {
  const level = game.level;
  const theme = THEMES[level.spec.theme];
  const buttons = [];
  ctx.save();
  ctx.fillStyle = theme.sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawBackdrop(ctx, theme);
  if (level.shake > 0) {
    const s = level.shake * 14;
    ctx.translate(Math.sin(now * 90) * s, Math.cos(now * 110) * s * 0.6);
  }
  drawTopHud(ctx, game, theme, hooks, buttons);
  drawMaze(ctx, game, theme, now);
  drawSidebar(ctx, game, theme, hooks, buttons, now);
  drawBottomStrip(ctx, game, theme);
  if (game.message && level.elapsed < game.messageUntil && game.screen === "play") drawToast(ctx, game, theme);
  if (game.screen === "title") drawTitle(ctx, game, theme, hooks, buttons);
  if (hooks.paused && game.screen === "play") drawPause(ctx, theme, hooks, buttons);
  if (game.screen === "won" || game.screen === "lost") drawEndScreen(ctx, game, theme, hooks, buttons, now);
  ctx.restore();
  registerButtons(buttons);
}

function drawBackdrop(ctx, theme) {
  ctx.fillStyle = theme.wall;
  ctx.globalAlpha = 0.16;
  for (let i = 0; i < 26; i++) {
    const x = cellHash(i, 3, 7) * VIEW.width;
    const y = cellHash(i, 9, 11) * VIEW.height;
    ctx.beginPath();
    ctx.arc(x, y, 18 + cellHash(i, 5, 13) * 42, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawTopHud(ctx, game, theme, hooks, buttons) {
  const level = game.level;
  panel(ctx, 16, 10, 1248, 50, theme.panel, theme.wallDark);
  text(ctx, "LANTERN LABYRINTH", 32, 27, 21, theme.ink, 900);
  text(ctx, "Level " + (game.levelIndex + 1) + ": " + level.spec.name + "  ·  " + level.spec.cols + "×" + level.spec.rows + " maze  ·  seed " + level.seed, 32, 48, 12, theme.wallDark, 700);
  const left = timeLeft(game);
  const clock = game.mode === "timed" ? formatClock(left) : formatClock(level.elapsed);
  pill(ctx, 416, 15, 86, game.mode === "timed" ? "TIME LEFT" : "TIME", clock, theme);
  pill(ctx, 510, 15, 82, "STEPS", String(level.steps), theme);
  pill(ctx, 600, 15, 102, "SCORE", String(level.score), theme);
  pill(ctx, 710, 15, 118, "EXPLORED", exploredPercent(level) + "% of map", theme);
  text(ctx, "KEYS", 882, 22, 10, theme.wallDark, 800, "center");
  level.keys.forEach((key, i) => {
    drawKeyIcon(ctx, 850 + i * 36, 43, 11, KEY_COLORS[key.color], key.taken || level.keysHeld.includes(key.color));
  });
  text(ctx, "HEARTS", 992, 22, 10, theme.wallDark, 800, "center");
  for (let i = 0; i < 3; i++) drawHeart(ctx, 962 + i * 30, 43, 11, i < level.hearts);
  button(ctx, buttons, 1048, 15, 96, 40, "RESTART (R)", hooks.restart, "#ffffff", theme.wallDark, 12);
  button(ctx, buttons, 1152, 15, 96, 40, hooks.paused ? "RESUME" : "PAUSE (P)", hooks.togglePause, "#ffffff", theme.wallDark, 12);
}

function drawHeart(ctx, x, y, r, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, r * 0.85);
  ctx.bezierCurveTo(-r * 1.25, 0, -r * 0.7, -r, 0, -r * 0.35);
  ctx.bezierCurveTo(r * 0.7, -r, r * 1.25, 0, 0, r * 0.85);
  ctx.fillStyle = filled ? "#e2543e" : "#d8d2c4";
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = filled ? "#8c2b1c" : "#a89f8a";
  ctx.stroke();
  ctx.restore();
}

function drawKeyIcon(ctx, x, y, r, color, held) {
  ctx.save();
  ctx.globalAlpha = held ? 1 : 0.32;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(3, r * 0.42);
  ctx.beginPath(); ctx.arc(x - r * 0.45, y, r * 0.62, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + r * 0.1, y); ctx.lineTo(x + r * 1.25, y);
  ctx.moveTo(x + r * 0.85, y); ctx.lineTo(x + r * 0.85, y + r * 0.62);
  ctx.moveTo(x + r * 1.25, y); ctx.lineTo(x + r * 1.25, y + r * 0.5);
  ctx.stroke();
  ctx.restore();
}

function drawMaze(ctx, game, theme, now) {
  const level = game.level;
  const geo = mazeGeometry(level);
  panel(ctx, MAZE_BOX.x - 8, MAZE_BOX.y - 8, MAZE_BOX.width + 16, MAZE_BOX.height + 16, "#ffffff", theme.wallDark);
  const cx = (x) => geo.x + (x + 0.5) * geo.cell;
  const cy = (y) => geo.y + (y + 0.5) * geo.cell;

  for (const cell of level.maze.cells) {
    const explored = level.explored.has(cellKey(cell.x, cell.y));
    ctx.fillStyle = (cell.x + cell.y) % 2 ? theme.floorA : theme.floorB;
    ctx.fillRect(geo.x + cell.x * geo.cell, geo.y + cell.y * geo.cell, geo.cell + 0.5, geo.cell + 0.5);
    if (explored) {
      ctx.fillStyle = "rgba(242,178,52,0.20)";
      ctx.fillRect(geo.x + cell.x * geo.cell, geo.y + cell.y * geo.cell, geo.cell + 0.5, geo.cell + 0.5);
    }
    if (cellHash(cell.x, cell.y, 31) > 0.86) {
      ctx.fillStyle = theme.accent;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.arc(geo.x + (cell.x + 0.24) * geo.cell, geo.y + (cell.y + 0.76) * geo.cell, Math.max(1.6, geo.cell * 0.06), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // Golden breadcrumbs: where you have already walked.
  ctx.fillStyle = "#e2543e";
  for (const step of level.trail) {
    ctx.globalAlpha = 0.75;
    ctx.beginPath(); ctx.arc(cx(step.x), cy(step.y), Math.max(2.6, geo.cell * 0.13), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;


  for (const trap of level.traps) drawTrap(ctx, level, trap, geo, theme);
  drawWalls(ctx, level, geo, theme);
  if (level.elapsed < level.hintUntil && level.hintPath.length) {
    ctx.fillStyle = "#e2543e";
    level.hintPath.forEach((cell, i) => {
      const pulse = 0.17 + 0.05 * Math.sin(now * 6 - i * 0.55);
      ctx.beginPath(); ctx.arc(cx(cell.x), cy(cell.y), geo.cell * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.6; ctx.stroke();
    });
  }
  drawStartAndExit(ctx, game, theme, geo, now);
  for (const gem of level.gems) if (!gem.taken) drawGem(ctx, cx(gem.x), cy(gem.y), geo.cell, now, gem.x + gem.y);
  for (const power of level.powerups) if (!power.taken) drawPowerup(ctx, power, cx(power.x), cy(power.y), geo.cell, now);
  for (const key of level.keys) if (!key.taken) {
    drawKeyIcon(ctx, cx(key.x), cy(key.y), geo.cell * 0.34, KEY_COLORS[key.color], true);
    labelChip(ctx, cx(key.x), cy(key.y) - geo.cell * 0.58, "KEY", KEY_COLORS[key.color]);
  }
  for (const door of level.doors) drawDoor(ctx, door, geo, theme);
  for (const sentinel of level.sentinels) drawSentinel(ctx, sentinel, geo, theme, now);
  drawPlayer(ctx, game, geo, theme, now);
}

function labelChip(ctx, x, y, label, color) {
  ctx.font = "900 10px " + FONT;
  const w = ctx.measureText(label).width + 12;
  panel(ctx, x - w / 2, y - 9, w, 18, "#ffffff", color);
  text(ctx, label, x, y + 0.5, 10, "#263238", 900, "center");
}

function drawStartAndExit(ctx, game, theme, geo, now) {
  const level = game.level;
  const sx = geo.x + (level.start.x + 0.5) * geo.cell;
  const sy = geo.y + (level.start.y + 0.5) * geo.cell;
  ctx.fillStyle = theme.accent;
  ctx.fillRect(sx - 2, sy - geo.cell * 0.42, 4, geo.cell * 0.84);
  ctx.beginPath();
  ctx.moveTo(sx + 2, sy - geo.cell * 0.42);
  ctx.lineTo(sx + geo.cell * 0.44, sy - geo.cell * 0.26);
  ctx.lineTo(sx + 2, sy - geo.cell * 0.1);
  ctx.closePath(); ctx.fill();
  labelChip(ctx, sx + geo.cell * 0.75, sy - geo.cell * 0.1, "START", theme.accent);

  const ex = geo.x + (level.exit.x + 0.5) * geo.cell;
  const ey = geo.y + (level.exit.y + 0.5) * geo.cell;
  const glow = 0.72 + 0.28 * Math.sin(now * 4);
  const gradient = ctx.createRadialGradient(ex, ey, 2, ex, ey, geo.cell * 1.15);
  gradient.addColorStop(0, "rgba(255,214,90," + (0.85 * glow) + ")");
  gradient.addColorStop(1, "rgba(255,214,90,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(ex - geo.cell * 1.15, ey - geo.cell * 1.15, geo.cell * 2.3, geo.cell * 2.3);
  // Bell arch.
  ctx.strokeStyle = "#8c5a12";
  ctx.lineWidth = Math.max(4, geo.cell * 0.16);
  ctx.beginPath();
  ctx.moveTo(ex - geo.cell * 0.38, ey + geo.cell * 0.44);
  ctx.lineTo(ex - geo.cell * 0.38, ey - geo.cell * 0.18);
  ctx.quadraticCurveTo(ex, ey - geo.cell * 0.62, ex + geo.cell * 0.38, ey - geo.cell * 0.18);
  ctx.lineTo(ex + geo.cell * 0.38, ey + geo.cell * 0.44);
  ctx.stroke();
  ctx.fillStyle = "#f2b234";
  ctx.beginPath();
  ctx.moveTo(ex - geo.cell * 0.24, ey + geo.cell * 0.18);
  ctx.quadraticCurveTo(ex, ey - geo.cell * 0.42, ex + geo.cell * 0.24, ey + geo.cell * 0.18);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#8c5a12"; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = "#8c5a12";
  ctx.beginPath(); ctx.arc(ex, ey + geo.cell * 0.26, geo.cell * 0.09, 0, Math.PI * 2); ctx.fill();
  labelChip(ctx, ex - geo.cell * 1.15, ey + geo.cell * 0.35, "EXIT · RING THE BELL", "#8c5a12");
}

function drawGem(ctx, x, y, cell, now, phase) {
  const r = cell * (0.2 + 0.03 * Math.sin(now * 5 + phase));
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
  ctx.fillStyle = "#19b8a6";
  ctx.fillRect(-r / 1.4, -r / 1.4, r * 1.42, r * 1.42);
  ctx.strokeStyle = "#0b6e63"; ctx.lineWidth = 1.6;
  ctx.strokeRect(-r / 1.4, -r / 1.4, r * 1.42, r * 1.42);
  ctx.fillStyle = "#c9fff6";
  ctx.fillRect(-r / 3, -r / 3, r / 1.8, r / 1.8);
  ctx.restore();
}

function drawTrap(ctx, level, trap, geo, theme) {
  const x = geo.x + trap.x * geo.cell, y = geo.y + trap.y * geo.cell;
  const up = trapIsUp(level, trap);
  ctx.fillStyle = up ? "#f3c1b4" : "#e8e0cd";
  ctx.fillRect(x + 3, y + 3, geo.cell - 6, geo.cell - 6);
  ctx.strokeStyle = "#9a8a68"; ctx.lineWidth = 1.4;
  ctx.strokeRect(x + 3, y + 3, geo.cell - 6, geo.cell - 6);
  ctx.fillStyle = up ? "#8c2b1c" : "#b7a982";
  const spikes = 3, h = up ? geo.cell * 0.52 : geo.cell * 0.18;
  for (let i = 0; i < spikes; i++) {
    const sx = x + geo.cell * (0.24 + i * 0.26);
    ctx.beginPath();
    ctx.moveTo(sx - geo.cell * 0.09, y + geo.cell * 0.78);
    ctx.lineTo(sx, y + geo.cell * 0.78 - h);
    ctx.lineTo(sx + geo.cell * 0.09, y + geo.cell * 0.78);
    ctx.closePath(); ctx.fill();
  }
  if (up) labelChip(ctx, x + geo.cell / 2, y + 8, "SPIKES", "#8c2b1c");
}

function drawPowerup(ctx, power, x, y, cell, now) {
  const spec = POWERUPS.find((p) => p.id === power.kind);
  const bob = Math.sin(now * 4 + x) * cell * 0.05;
  ctx.beginPath(); ctx.arc(x, y + bob, cell * 0.34, 0, Math.PI * 2);
  ctx.fillStyle = spec.color; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = "#ffffff"; ctx.stroke();
  ctx.lineWidth = 1.6; ctx.strokeStyle = "#263238";
  ctx.beginPath(); ctx.arc(x, y + bob, cell * 0.34, 0, Math.PI * 2); ctx.stroke();
  text(ctx, spec.mark, x, y + bob + 1, Math.max(13, cell * 0.42), "#ffffff", 900, "center");
  labelChip(ctx, x, y + cell * 0.62, spec.label.split(" ").pop().toUpperCase(), spec.color);
}

function drawWalls(ctx, level, geo, theme) {
  const segments = [];
  for (const cell of level.maze.cells) {
    const x = geo.x + cell.x * geo.cell, y = geo.y + cell.y * geo.cell;
    if (cell.walls.n) segments.push([x, y, x + geo.cell, y]);
    if (cell.walls.w) segments.push([x, y, x, y + geo.cell]);
    if (cell.x === level.spec.cols - 1 && cell.walls.e) segments.push([x + geo.cell, y, x + geo.cell, y + geo.cell]);
    if (cell.y === level.spec.rows - 1 && cell.walls.s) segments.push([x, y + geo.cell, x + geo.cell, y + geo.cell]);
  }
  ctx.lineCap = "round";
  for (const [color, width, dy] of [[theme.wallDark, 0.27, 2], [theme.wall, 0.23, 0], [theme.wallTop, 0.1, -1.2]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(4, geo.cell * width);
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of segments) { ctx.moveTo(x1, y1 + dy); ctx.lineTo(x2, y2 + dy); }
    ctx.stroke();
  }
}

function drawDoor(ctx, door, geo, theme) {
  const x = geo.x + door.x * geo.cell, y = geo.y + door.y * geo.cell;
  const color = KEY_COLORS[door.color];
  ctx.save();
  ctx.globalAlpha = door.open ? 0.28 : 1;
  ctx.fillStyle = color;
  ctx.fillRect(x + geo.cell * 0.08, y + geo.cell * 0.08, geo.cell * 0.84, geo.cell * 0.84);
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  for (let i = 0; i < 3; i++) ctx.fillRect(x + geo.cell * (0.24 + i * 0.24), y + geo.cell * 0.14, geo.cell * 0.09, geo.cell * 0.72);
  ctx.strokeStyle = theme.ink; ctx.lineWidth = 2.4;
  ctx.strokeRect(x + geo.cell * 0.08, y + geo.cell * 0.08, geo.cell * 0.84, geo.cell * 0.84);
  ctx.beginPath(); ctx.arc(x + geo.cell / 2, y + geo.cell / 2, geo.cell * 0.17, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff"; ctx.fill(); ctx.stroke();
  text(ctx, door.open ? "✓" : "✕", x + geo.cell / 2, y + geo.cell / 2 + 1, geo.cell * 0.3, theme.ink, 900, "center");
  ctx.restore();
  labelChip(ctx, x + geo.cell / 2, y - 4, door.open ? "GATE OPEN" : "LOCKED GATE", color);
}

function walkerPos(walker, geo) {
  const x = walker.fromX + (walker.toX - walker.fromX) * walker.progress;
  const y = walker.fromY + (walker.toY - walker.fromY) * walker.progress;
  return { x: geo.x + (x + 0.5) * geo.cell, y: geo.y + (y + 0.5) * geo.cell };
}

function drawSentinel(ctx, sentinel, geo, theme, now) {
  const { x, y } = walkerPos(sentinel, geo);
  const r = geo.cell * 0.46;
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  ctx.beginPath(); ctx.ellipse(x, y + r * 0.95, r * 0.85, r * 0.28, 0, 0, Math.PI * 2); ctx.fill();
  panel(ctx, x - r, y - r, r * 2, r * 2, "#5b6470", "#263238");
  panel(ctx, x - r * 0.78, y - r * 0.78, r * 1.56, r * 0.5, "#79838f", "#263238");
  const look = Math.sin(now * 3 + sentinel.x) * r * 0.18;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(x, y + r * 0.08, r * 0.42, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#e2543e";
  ctx.beginPath(); ctx.arc(x + look, y + r * 0.08, r * 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#263238";
  ctx.beginPath(); ctx.arc(x + look, y + r * 0.08, r * 0.09, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#263238"; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(x - r * 0.42, y + r * 0.68); ctx.lineTo(x + r * 0.42, y + r * 0.68); ctx.stroke();
  labelChip(ctx, x, y - r - 12, "SENTINEL", "#e2543e");
}

function drawPlayer(ctx, game, geo, theme, now) {
  const level = game.level;
  const { x, y } = walkerPos(level.player, geo);
  const r = geo.cell * 0.52;
  const blink = level.elapsed < level.invulnerableUntil && Math.floor(now * 10) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  const gradient = ctx.createRadialGradient(x, y, 2, x, y, geo.cell * 1.5);
  gradient.addColorStop(0, "rgba(255,205,80,0.55)");
  gradient.addColorStop(1, "rgba(255,205,80,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(x - geo.cell * 1.5, y - geo.cell * 1.5, geo.cell * 3, geo.cell * 3);
  ctx.fillStyle = "rgba(0,0,0,0.2)";
  ctx.beginPath(); ctx.ellipse(x, y + r * 1.02, r * 0.9, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  if (level.shield) {
    ctx.strokeStyle = "#4b8fd9"; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(x, y, r * 1.34, 0, Math.PI * 2); ctx.stroke();
  }
  // Cloak, face, hat and lantern: a keeper readable at thumbnail size.
  ctx.fillStyle = "#147d8a";
  ctx.beginPath();
  ctx.moveTo(x - r * 0.82, y + r);
  ctx.quadraticCurveTo(x - r * 0.95, y - r * 0.35, x, y - r * 0.72);
  ctx.quadraticCurveTo(x + r * 0.95, y - r * 0.35, x + r * 0.82, y + r);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#0b4c55"; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.fillStyle = "#ffd9ae";
  ctx.beginPath(); ctx.arc(x, y - r * 0.34, r * 0.56, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#263238";
  const lookX = level.player.facing === "left" ? -r * 0.14 : level.player.facing === "right" ? r * 0.14 : 0;
  ctx.beginPath(); ctx.arc(x - r * 0.2 + lookX, y - r * 0.38, r * 0.075, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + r * 0.2 + lookX, y - r * 0.38, r * 0.075, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#263238"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x + lookX, y - r * 0.18, r * 0.22, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  ctx.fillStyle = "#e2543e";
  ctx.beginPath(); ctx.ellipse(x, y - r * 0.82, r * 0.86, r * 0.24, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(x - r * 0.44, y - r * 1.28, r * 0.88, r * 0.52);
  ctx.strokeStyle = "#8c2b1c"; ctx.strokeRect(x - r * 0.44, y - r * 1.28, r * 0.88, r * 0.52);
  ctx.fillStyle = "#f2b234";
  ctx.fillRect(x - r * 0.44, y - r * 0.9, r * 0.88, r * 0.16);
  // Lantern in hand.
  const lx = x + r * 1.02, ly = y + r * 0.28 + Math.sin(now * 5) * 2;
  ctx.strokeStyle = "#8c5a12"; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(x + r * 0.62, y + r * 0.2); ctx.lineTo(lx, ly - r * 0.34); ctx.stroke();
  panel(ctx, lx - r * 0.3, ly - r * 0.34, r * 0.6, r * 0.72, "#ffe08a", "#8c5a12");
  ctx.fillStyle = "#fff7dd";
  ctx.beginPath(); ctx.arc(lx, ly, r * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  labelChip(ctx, x, y - r - 18, "YOU · LANTERN KEEPER", theme.wallDark);
}

function drawSidebar(ctx, game, theme, hooks, buttons, now) {
  const level = game.level;
  const x = SIDE_BOX.x, w = SIDE_BOX.width;
  // Minimap panel.
  panel(ctx, x, 70, w, 222, theme.panel, theme.wallDark);
  text(ctx, "MAP THAT FILLS AS YOU GO", x + 16, 90, 15, theme.ink, 900);
  text(ctx, exploredPercent(level) + "% explored", x + w - 16, 90, 13, theme.wallDark, 800, "right");
  drawMinimap(ctx, game, theme, x + 16, 104, w - 32, 142);
  ctx.fillStyle = "#e5ddc8";
  ctx.beginPath(); ctx.roundRect(x + 16, 254, w - 32, 14, 7); ctx.fill();
  ctx.fillStyle = theme.accent;
  ctx.beginPath(); ctx.roundRect(x + 16, 254, (w - 32) * exploredPercent(level) / 100, 14, 7); ctx.fill();
  text(ctx, "● you    ● exit    ● key    ● sentinel    gold = explored", x + w / 2, 281, 12, theme.wallDark, 700, "center");

  // Objective panel.
  panel(ctx, x, 302, w, 74, "#fff3c9", "#8c5a12");
  text(ctx, "OBJECTIVE", x + 16, 320, 13, "#8c5a12", 900);
  wrapText(ctx, objectiveText(game), x + 16, 342, w - 132, 14, theme.ink, 18);
  button(ctx, buttons, x + w - 108, 318, 92, 42, "HINT (H) · " + level.hintsLeft, hooks.hint, "#ffffff", "#8c5a12", 12);

  // Inventory and run panel.
  panel(ctx, x, 386, w, 86, theme.panel, theme.wallDark);
  text(ctx, "INVENTORY", x + 16, 404, 13, theme.wallDark, 900);
  level.keys.forEach((key, i) => {
    const sx = x + 16 + i * 128;
    panel(ctx, sx, 416, 120, 36, level.keysHeld.includes(key.color) ? "#fff3c9" : "#f1ead8", KEY_COLORS[key.color]);
    drawKeyIcon(ctx, sx + 26, 434, 10, KEY_COLORS[key.color], key.taken);
    text(ctx, KEY_NAMES[key.color], sx + 78, 434, 13, theme.ink, 800, "center");
  });
  const active = activePowerups(game);
  text(ctx, active || "No power-up active — find Lantern · Boots · Shield · Compass · Clock", x + 16, 464, 12, theme.wallDark, 700);

  // Level map and modes.
  panel(ctx, x, 482, w, 148, theme.panel, theme.wallDark);
  text(ctx, "12 LEVELS — CLICK TO PLAY", x + 16, 500, 13, theme.wallDark, 900);
  text(ctx, "total " + game.totalScore, x + w - 16, 500, 12, theme.wallDark, 700, "right");
  LEVELS.forEach((spec, i) => {
    const bx = x + 16 + (i % 6) * 64, by = 514 + Math.floor(i / 6) * 38;
    const locked = i + 1 > game.unlocked;
    const current = i === game.levelIndex;
    const best = game.best[i];
    button(ctx, buttons, bx, by, 56, 32,
      (locked ? "× " : "") + (i + 1) + (best ? " ★" + best.stars : ""),
      () => { if (!locked) hooks.playLevel(i); },
      current ? theme.accent : locked ? "#e5ddc8" : "#ffffff", theme.ink, 13);
  });
  MODES.forEach((mode, i) => {
    const bx = x + 16 + i * 128;
    button(ctx, buttons, bx, 592, 120, 30, mode.label, () => hooks.setMode(mode.id),
      game.mode === mode.id ? theme.wall : "#ffffff", game.mode === mode.id ? "#ffffff" : theme.ink, 12);
  });
}

function objectiveText(game) {
  const level = game.level;
  const closed = level.doors.find((d) => !d.open);
  if (closed && !level.keysHeld.includes(closed.color)) {
    return "Find the " + KEY_NAMES[closed.color] + ", then open its locked gate.";
  }
  if (closed) return "Open the " + KEY_NAMES[closed.color].replace("Key", "gate") + " — the bell is beyond it.";
  return "All gates open — reach the EXIT and ring the Sunken Bell!";
}

function activePowerups(game) {
  const level = game.level;
  const parts = [];
  if (level.elapsed < level.lanternUntil) parts.push("Lantern " + Math.ceil(level.lanternUntil - level.elapsed) + "s");
  if (level.elapsed < level.bootsUntil) parts.push("Swift Boots " + Math.ceil(level.bootsUntil - level.elapsed) + "s");
  if (level.shield) parts.push("Aegis Shield ready");
  if (level.elapsed < level.hintUntil) parts.push("Compass trail showing");
  return parts.join(" · ");
}

function drawMinimap(ctx, game, theme, x, y, w, h) {
  const level = game.level;
  const cell = Math.min(w / level.spec.cols, h / level.spec.rows);
  const ox = x + (w - cell * level.spec.cols) / 2;
  const oy = y + (h - cell * level.spec.rows) / 2;
  panel(ctx, x, y, w, h, "#e9e2cf", theme.wallDark);
  for (const cellInfo of level.maze.cells) {
    const explored = level.explored.has(cellKey(cellInfo.x, cellInfo.y));
    ctx.fillStyle = explored ? "#ffe9a8" : "#cfc6ab";
    ctx.fillRect(ox + cellInfo.x * cell, oy + cellInfo.y * cell, cell + 0.4, cell + 0.4);
  }
  ctx.strokeStyle = theme.wallDark;
  ctx.lineWidth = Math.max(1, cell * 0.22);
  ctx.beginPath();
  for (const cellInfo of level.maze.cells) {
    if (!level.explored.has(cellKey(cellInfo.x, cellInfo.y))) continue;
    const cx0 = ox + cellInfo.x * cell, cy0 = oy + cellInfo.y * cell;
    if (cellInfo.walls.n) { ctx.moveTo(cx0, cy0); ctx.lineTo(cx0 + cell, cy0); }
    if (cellInfo.walls.w) { ctx.moveTo(cx0, cy0); ctx.lineTo(cx0, cy0 + cell); }
    if (cellInfo.walls.e) { ctx.moveTo(cx0 + cell, cy0); ctx.lineTo(cx0 + cell, cy0 + cell); }
    if (cellInfo.walls.s) { ctx.moveTo(cx0, cy0 + cell); ctx.lineTo(cx0 + cell, cy0 + cell); }
  }
  ctx.stroke();
  const dot = (cx0, cy0, color, r = 0.34) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(ox + (cx0 + 0.5) * cell, oy + (cy0 + 0.5) * cell, Math.max(2.4, cell * r), 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.4; ctx.stroke();
  };
  dot(level.exit.x, level.exit.y, "#f2b234", 0.44);
  for (const key of level.keys) if (!key.taken) dot(key.x, key.y, KEY_COLORS[key.color], 0.38);
  for (const sentinel of level.sentinels) dot(sentinel.x, sentinel.y, "#e2543e", 0.36);
  dot(level.player.x, level.player.y, "#147d8a", 0.46);
}

function drawBottomStrip(ctx, game, theme) {
  const level = game.level;
  panel(ctx, 16, 642, 1248, 66, theme.wallDark, theme.wallDark);
  text(ctx, "12 SEEDED LEVELS · 3 MAZE THEMES · KEYS + LOCKED GATES · PATROL SENTINELS · SPIKE TRAPS · 5 POWER-UPS · GEMS " +
    level.gemsTaken + "/" + level.gems.length + " · PAR " + formatClock(level.parSeconds) + " / " + level.parSteps + " STEPS",
    640, 662, 15, "#ffffff", 900, "center");
  text(ctx, "Move WASD / arrows — or click a corridor to walk there · H compass hint · R restart · P pause · M sound " +
    (isMuted() ? "off" : "on") + " · Wrong turns cost time, steps and hearts",
    640, 688, 14, "#ffe9a8", 700, "center");
}

function drawToast(ctx, game, theme) {
  ctx.font = "800 16px " + FONT;
  const w = Math.min(760, ctx.measureText(game.message).width + 44);
  panel(ctx, MAZE_BOX.x + (MAZE_BOX.width - w) / 2, MAZE_BOX.y + 10, w, 40, "#ffffff", theme.wallDark);
  text(ctx, game.message, MAZE_BOX.x + MAZE_BOX.width / 2, MAZE_BOX.y + 30, 16, theme.ink, 800, "center");
}

function overlayPanel(ctx, theme, w = 620, h = 380) {
  ctx.fillStyle = "rgba(23,63,53,0.45)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const x = (VIEW.width - w) / 2, y = (VIEW.height - h) / 2;
  panel(ctx, x, y, w, h, theme.panel, theme.wallDark);
  return { x, y, w, h };
}

function drawTitle(ctx, game, theme, hooks, buttons) {
  const box = overlayPanel(ctx, theme, 680, 430);
  text(ctx, "LANTERN LABYRINTH", VIEW.width / 2, box.y + 58, 42, theme.ink, 900, "center");
  text(ctx, "Twelve seeded mazes. Three keys. One sunken bell.", VIEW.width / 2, box.y + 98, 18, theme.wallDark, 700, "center");
  const lines = [
    "Find each key, open its locked gate, and ring the bell at the EXIT.",
    "Sentinels patrol and chase. Spike plates rise and fall — time your step.",
    "Your map fills in gold as you explore; wrong turns cost time and steps.",
    "Grab gems and power-ups: Lantern, Swift Boots, Aegis Shield, Compass, Bell Clock.",
  ];
  lines.forEach((line, i) => text(ctx, line, VIEW.width / 2, box.y + 142 + i * 30, 16, theme.ink, 600, "center"));
  text(ctx, "WASD / arrows to walk · click a corridor to pathfind · H hint · R restart", VIEW.width / 2, box.y + 278, 15, theme.wallDark, 800, "center");
  button(ctx, buttons, VIEW.width / 2 - 130, box.y + 306, 260, 56, "▶  START LEVEL " + (game.levelIndex + 1), hooks.start, theme.accent, theme.ink, 19);
  text(ctx, "Campaign · Timed · Zen — pick a mode in the side panel", VIEW.width / 2, box.y + 392, 13, theme.wallDark, 700, "center");
}

function drawPause(ctx, theme, hooks, buttons) {
  const box = overlayPanel(ctx, theme, 460, 260);
  text(ctx, "PAUSED", VIEW.width / 2, box.y + 66, 38, theme.ink, 900, "center");
  text(ctx, "The bell waits. So do the sentinels.", VIEW.width / 2, box.y + 108, 16, theme.wallDark, 700, "center");
  button(ctx, buttons, VIEW.width / 2 - 110, box.y + 140, 220, 52, "RESUME (P)", hooks.togglePause, theme.accent, theme.ink, 18);
}

function drawEndScreen(ctx, game, theme, hooks, buttons, now) {
  const level = game.level;
  const finished = level.finished;
  const box = overlayPanel(ctx, theme, 660, 430);
  if (finished.won) {
    for (let i = 0; i < 70; i++) {
      const x = box.x + cellHash(i, 21, 3) * box.w;
      const y = box.y + ((cellHash(i, 22, 5) * box.h + now * 55 * (0.5 + cellHash(i, 23, 7))) % box.h);
      ctx.fillStyle = ["#f2b234", "#35b489", "#e2543e", "#147d8a"][i % 4];
      ctx.fillRect(x, y, 7, 4);
    }
    text(ctx, "THE BELL RINGS!", VIEW.width / 2, box.y + 58, 38, theme.ink, 900, "center");
    text(ctx, "★".repeat(finished.stars) + "☆".repeat(3 - finished.stars), VIEW.width / 2, box.y + 104, 36, "#f2b234", 900, "center");
  } else {
    text(ctx, "THE LANTERN GOES OUT", VIEW.width / 2, box.y + 58, 36, "#8c2b1c", 900, "center");
    text(ctx, finished.why || "The maze keeps its secret this time.", VIEW.width / 2, box.y + 104, 17, theme.wallDark, 700, "center");
  }
  const rows = [
    ["Time", formatClock(level.elapsed) + "  (par " + formatClock(level.parSeconds) + ")"],
    ["Steps", level.steps + "  (par " + level.parSteps + ")"],
    ["Gems", level.gemsTaken + " / " + level.gems.length],
    ["Map explored", exploredPercent(level) + "%"],
    ["Hearts left", String(level.hearts)],
    ["Finish bonus", "+" + finished.bonus],
    ["Level score", String(level.score)],
    ["Total score", String(game.totalScore)],
  ];
  rows.forEach(([label, value], i) => {
    const y = box.y + 146 + i * 27;
    text(ctx, label, box.x + 150, y, 16, theme.wallDark, 700);
    text(ctx, value, box.x + box.w - 150, y, 16, theme.ink, 900, "right");
  });
  if (finished.won && game.levelIndex < LEVELS.length - 1) {
    button(ctx, buttons, VIEW.width / 2 - 250, box.y + 368, 240, 48, "NEXT LEVEL ▶", hooks.nextLevel, theme.accent, theme.ink, 18);
    button(ctx, buttons, VIEW.width / 2 + 10, box.y + 368, 240, 48, "REPLAY (R)", hooks.restart, "#ffffff", theme.ink, 18);
  } else {
    button(ctx, buttons, VIEW.width / 2 - 130, box.y + 368, 260, 48,
      finished.won ? "PLAY AGAIN (R)" : "TRY AGAIN (R)", hooks.restart, theme.accent, theme.ink, 18);
  }
}
