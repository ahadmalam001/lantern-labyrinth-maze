// Maze generation and pathfinding. A maze is a grid of cells, each with four
// walls; carving removes the wall between two cells. Doors sit on cells of
// the solution path and keys are placed in the region before their door, so
// every level is solvable by construction.
import { makeRng } from "./random.js";

export const DIRS = [
  { dx: 0, dy: -1, wall: "n", opposite: "s", name: "up" },
  { dx: 1, dy: 0, wall: "e", opposite: "w", name: "right" },
  { dx: 0, dy: 1, wall: "s", opposite: "n", name: "down" },
  { dx: -1, dy: 0, wall: "w", opposite: "e", name: "left" },
];

export function cellKey(x, y) { return x + "," + y; }
export function inBounds(maze, x, y) { return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows; }
export function cellAt(maze, x, y) { return maze.cells[y * maze.cols + x]; }

// Recursive-backtracker carving: a perfect maze first, so locked gates
// placed later are real cuts. Shortcuts are added afterwards, but only
// inside one gate region (see addShortcutsWithinRegions).
export function generateMaze(cols, rows, seed) {
  const rng = makeRng(seed);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, seen: false });
    }
  }
  const maze = { cols, rows, cells, seed };
  const stack = [cellAt(maze, 0, 0)];
  stack[0].seen = true;
  while (stack.length) {
    const current = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = current.x + d.dx, ny = current.y + d.dy;
      return inBounds(maze, nx, ny) && !cellAt(maze, nx, ny).seen;
    });
    if (!options.length) { stack.pop(); continue; }
    const dir = rng.pick(options);
    const next = cellAt(maze, current.x + dir.dx, current.y + dir.dy);
    current.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.seen = true;
    stack.push(next);
  }
  for (const cell of cells) delete cell.seen;
  return maze;
}

// Neighbours reachable without crossing a wall; blocked is a Set of cellKeys
// (closed doors) that may not be entered.
export function openNeighbours(maze, x, y, blocked = null) {
  const cell = cellAt(maze, x, y);
  const result = [];
  for (const dir of DIRS) {
    if (cell.walls[dir.wall]) continue;
    const nx = x + dir.dx, ny = y + dir.dy;
    if (!inBounds(maze, nx, ny)) continue;
    if (blocked && blocked.has(cellKey(nx, ny))) continue;
    result.push({ x: nx, y: ny, dir });
  }
  return result;
}

// Breadth-first distances from a start cell; -1 means unreachable.
export function distancesFrom(maze, start, blocked = null) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [start];
  dist[start.y * maze.cols + start.x] = 0;
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head];
    for (const next of openNeighbours(maze, here.x, here.y, blocked)) {
      const index = next.y * maze.cols + next.x;
      if (dist[index] !== -1) continue;
      dist[index] = dist[here.y * maze.cols + here.x] + 1;
      queue.push(next);
    }
  }
  return dist;
}

// Shortest path (list of cells, start excluded) or null when there is none.
export function findPath(maze, start, goal, blocked = null) {
  if (start.x === goal.x && start.y === goal.y) return [];
  const parent = new Map([[cellKey(start.x, start.y), null]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head];
    for (const next of openNeighbours(maze, here.x, here.y, blocked)) {
      const key = cellKey(next.x, next.y);
      if (parent.has(key)) continue;
      parent.set(key, here);
      if (next.x === goal.x && next.y === goal.y) {
        const path = [];
        let cursor = next;
        while (cursor && !(cursor.x === start.x && cursor.y === start.y)) {
          path.unshift({ x: cursor.x, y: cursor.y });
          cursor = parent.get(cellKey(cursor.x, cursor.y));
        }
        return path;
      }
      queue.push(next);
    }
  }
  return null;
}

export function deadEnds(maze) {
  return maze.cells.filter((cell) => DIRS.filter((d) => !cell.walls[d.wall]).length === 1);
}

// Place doors on the solution, then one key in each region before its door.
// Returns { doors, keys, solution } with matching colour indexes.
export function placeKeysAndDoors(maze, start, exit, keyCount, rng) {
  const solution = findPath(maze, start, exit) || [];
  if (!keyCount || solution.length < 8) return { doors: [], keys: [], solution };
  const fractions = keyCount === 1 ? [0.55] : keyCount === 2 ? [0.38, 0.72] : [0.3, 0.55, 0.8];
  const doors = [];
  for (let i = 0; i < keyCount; i++) {
    let at = Math.min(solution.length - 2, Math.max(2, Math.floor(solution.length * fractions[i])));
    while (doors.some((d) => Math.abs(d.x - solution[at].x) + Math.abs(d.y - solution[at].y) < 4) && at < solution.length - 2) at++;
    doors.push({ x: solution[at].x, y: solution[at].y, color: i, open: false });
  }
  const blocked = new Set(doors.map((d) => cellKey(d.x, d.y)));
  const onSolution = new Set(solution.map((c) => cellKey(c.x, c.y)));
  const keys = [];
  const used = new Set([cellKey(start.x, start.y), cellKey(exit.x, exit.y), ...blocked]);
  for (let i = 0; i < keyCount; i++) {
    // Region i: reachable from the start when doors i..end stay shut and the
    // earlier doors are open — exactly where the player stands needing key i.
    const shut = new Set(doors.slice(i).map((d) => cellKey(d.x, d.y)));
    const dist = distancesFrom(maze, start, shut);
    let best = null, bestScore = -Infinity;
    for (const cell of maze.cells) {
      const key = cellKey(cell.x, cell.y);
      if (used.has(key)) continue;
      const d = dist[cell.y * maze.cols + cell.x];
      if (d < 4) continue;
      // A satisfying detour: a branch off the solution, roughly 5-10 cells
      // deep — worth finding, never a second maze on its own.
      let branch = 99;
      for (const step of solution) branch = Math.min(branch, Math.abs(step.x - cell.x) + Math.abs(step.y - cell.y));
      if (onSolution.has(key)) branch = 0;
      const score = -Math.abs(branch - 7) * 4 + Math.min(d, 30) * 0.2 + rng.next() * 7;
      if (score > bestScore) { bestScore = score; best = cell; }
    }
    if (!best) best = solution[Math.floor(solution.length * 0.15)];
    keys.push({ x: best.x, y: best.y, color: i, taken: false });
    used.add(cellKey(best.x, best.y));
  }
  return { doors, keys, solution };
}

// Knock a few extra walls through for shortcuts and wrong turns that cost
// time instead of dead ends — but never across a locked gate, so every key
// stays necessary. Regions are the components left when door cells close.
export function addShortcutsWithinRegions(maze, doors, rng) {
  const blocked = new Set(doors.map((d) => cellKey(d.x, d.y)));
  const region = new Int32Array(maze.cols * maze.rows).fill(-1);
  let regions = 0;
  for (const cell of maze.cells) {
    if (blocked.has(cellKey(cell.x, cell.y)) || region[cell.y * maze.cols + cell.x] !== -1) continue;
    const queue = [cell];
    region[cell.y * maze.cols + cell.x] = regions;
    for (let head = 0; head < queue.length; head++) {
      for (const next of openNeighbours(maze, queue[head].x, queue[head].y, blocked)) {
        if (region[next.y * maze.cols + next.x] !== -1) continue;
        region[next.y * maze.cols + next.x] = regions;
        queue.push(cellAt(maze, next.x, next.y));
      }
    }
    regions++;
  }
  const wanted = Math.floor(maze.cols * maze.rows / 30);
  let added = 0;
  for (let tries = 0; tries < wanted * 30 && added < wanted; tries++) {
    const cell = rng.pick(maze.cells);
    const dir = rng.pick(DIRS);
    const nx = cell.x + dir.dx, ny = cell.y + dir.dy;
    if (!inBounds(maze, nx, ny) || !cell.walls[dir.wall]) continue;
    const a = region[cell.y * maze.cols + cell.x];
    const b = region[ny * maze.cols + nx];
    if (a === -1 || a !== b) continue;
    cell.walls[dir.wall] = false;
    cellAt(maze, nx, ny).walls[dir.opposite] = false;
    added++;
  }
  return added;
}
