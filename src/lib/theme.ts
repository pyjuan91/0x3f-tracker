export interface Surface {
  bg: string;
  panel: string;
  ink: string;
  mute: string;
}

// Keep in sync with src/index.css.
export const SURFACES: { light: Surface; dark: Surface } = {
  light: { bg: "#f6f4ef", panel: "#ffffff", ink: "#1d1b17", mute: "#625c51" },
  dark: { bg: "#101828", panel: "#16223a", ink: "#f1f4f9", mute: "#a9b8cc" },
};

export interface WorldStyle {
  code: string;
  light: string;
  dark: string;
}

export const WORLD_STYLES: Record<string, WorldStyle> = {
  sliding_window: { code: "SW", light: "#b84a0a", dark: "#fb923c" }, // orange
  binary_search: { code: "BS", light: "#1d5fd1", dark: "#6ea8fe" }, // blue
  monotonic_stack: { code: "MS", light: "#0b7a75", dark: "#2dd4bf" }, // teal
  grid: { code: "GR", light: "#8a5a00", dark: "#fbbf24" }, // amber
  bitwise_operations: { code: "BIT", light: "#7c3aed", dark: "#b69cff" }, // violet
  graph: { code: "G", light: "#1e7a37", dark: "#4ade80" }, // green
  dynamic_programming: { code: "DP", light: "#c0262d", dark: "#f87171" }, // red
  data_structure: { code: "DS", light: "#0369a1", dark: "#5cc4f5" }, // sky
  math: { code: "∑", light: "#be1f78", dark: "#f472b6" }, // pink
  greedy: { code: "GD", light: "#8a6a0e", dark: "#d9b44a" }, // ochre
  trees: { code: "T", light: "#13794f", dark: "#5eead4" }, // mint
  string: { code: "STR", light: "#0e7490", dark: "#22d3ee" }, // cyan
};

const NEUTRAL = { light: "#5b6472", dark: "#a9b8cc" };

export function getWorldStyle(topicId: string, title: string): WorldStyle {
  const known = WORLD_STYLES[topicId];
  if (known) return known;
  const code = title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return { code, ...NEUTRAL };
}

/** Inline vars; src/index.css resolves `--wc` from them on `.world` elements. */
export function worldColorVars(style: WorldStyle): Record<string, string> {
  return { "--wc-l": style.light, "--wc-d": style.dark };
}

function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const a = luminance(hexA);
  const b = luminance(hexB);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
