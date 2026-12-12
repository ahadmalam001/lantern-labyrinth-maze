// Lantern Labyrinth — sizes, level table, themes and tuning in one place.
export const VIEW = { width: 1280, height: 720 };
export const MAZE_BOX = { x: 24, y: 70, width: 800, height: 560 };
export const SIDE_BOX = { x: 848, y: 70, width: 408, height: 560 };

export const MODES = [
  { id: "campaign", label: "CAMPAIGN", blurb: "12 mazes, timer counts up" },
  { id: "timed", label: "TIMED", blurb: "Beat the bell before it rings" },
  { id: "zen", label: "ZEN", blurb: "No clock, no sentinels" },
];

// Twelve hand-tuned steps: the maze grows, then keys, sentinels and traps join.
export const LEVELS = [
  { name: "First Hedge", cols: 15, rows: 11, keys: 1, sentinels: 0, traps: 0, gems: 8, theme: 0 },
  { name: "Clover Turns", cols: 17, rows: 11, keys: 1, sentinels: 1, traps: 2, gems: 10, theme: 0 },
  { name: "Sunken Steps", cols: 19, rows: 13, keys: 2, sentinels: 1, traps: 3, gems: 12, theme: 1 },
  { name: "The Bell Garden", cols: 21, rows: 13, keys: 2, sentinels: 2, traps: 4, gems: 14, theme: 0 },
  { name: "Terracotta Loop", cols: 21, rows: 15, keys: 2, sentinels: 2, traps: 5, gems: 14, theme: 1 },
  { name: "Two Locked Gates", cols: 23, rows: 15, keys: 3, sentinels: 2, traps: 6, gems: 16, theme: 2 },
  { name: "Sunset Arcade", cols: 25, rows: 15, keys: 3, sentinels: 3, traps: 7, gems: 18, theme: 1 },
  { name: "Violet Vaults", cols: 25, rows: 17, keys: 3, sentinels: 3, traps: 8, gems: 18, theme: 2 },
  { name: "The Long Detour", cols: 27, rows: 17, keys: 3, sentinels: 4, traps: 9, gems: 20, theme: 0 },
  { name: "Ember Cloister", cols: 29, rows: 17, keys: 3, sentinels: 4, traps: 10, gems: 22, theme: 1 },
  { name: "Moonlit Bastion", cols: 31, rows: 19, keys: 3, sentinels: 5, traps: 11, gems: 24, theme: 2 },
  { name: "The Sunken Bell", cols: 33, rows: 19, keys: 3, sentinels: 6, traps: 12, gems: 26, theme: 2 },
];

// Bright palettes: the exit must stay findable at thumbnail size.
export const THEMES = [
  {
    name: "Bell Garden", sky: "#dff3d8", floorA: "#fff6d9", floorB: "#f7e7b4",
    wall: "#1d7a5f", wallTop: "#35b489", wallDark: "#145c47", accent: "#f2b234",
    panel: "#fffaf0", ink: "#173f35", trail: "#f2b234",
  },
  {
    name: "Sunset Arcade", sky: "#ffe3c2", floorA: "#fff3df", floorB: "#ffd9ae",
    wall: "#b6502e", wallTop: "#e07a45", wallDark: "#8c3a20", accent: "#147d8a",
    panel: "#fffaf0", ink: "#4a2415", trail: "#147d8a",
  },
  {
    name: "Moonlit Bastion", sky: "#e3e0ff", floorA: "#f4f1ff", floorB: "#dcd4ff",
    wall: "#4b3f8f", wallTop: "#7768c9", wallDark: "#372c6e", accent: "#f2b234",
    panel: "#fbfaff", ink: "#2c2456", trail: "#f2b234",
  },
];

export const KEY_COLORS = ["#f2b234", "#e2543e", "#147d8a"];
export const KEY_NAMES = ["Gold Key", "Ember Key", "Tide Key"];
export const POWERUPS = [
  { id: "lantern", label: "Lantern", mark: "L", color: "#f2b234", blurb: "map reveals wider" },
  { id: "boots", label: "Swift Boots", mark: "B", color: "#35b489", blurb: "walk faster" },
  { id: "shield", label: "Aegis Shield", mark: "S", color: "#4b8fd9", blurb: "blocks one hit" },
  { id: "compass", label: "Compass", mark: "C", color: "#e2543e", blurb: "shows the way out" },
  { id: "clock", label: "Bell Clock", mark: "+", color: "#7768c9", blurb: "+20 seconds" },
];

export const TUNING = {
  playerCellsPerSecond: 5.2,
  boostedCellsPerSecond: 7.4,
  sentinelCellsPerSecond: 2.35,
  sentinelChaseRadius: 6,
  trapPeriodSeconds: 2.4,
  trapUpSeconds: 0.9,
  startHearts: 3,
  hintSeconds: 5,
  hintsPerLevel: 3,
  scoreGem: 50,
  scoreKey: 150,
  scorePowerup: 75,
};
