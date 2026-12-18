import type { Chapter, Level } from "./tree";

export const PATH_WIDTH = 400;

export interface PlacedNode {
  level: Level;
  x: number;
  y: number;
  size: number;
  side: boolean;
}

export interface PlacedBanner {
  chapter: Chapter;
  y: number;
}

export interface PathLayout {
  nodes: PlacedNode[];
  banners: PlacedBanner[];
  mainPath: string;
  height: number;
}

const MAIN_X = [0.48, 0.66, 0.54, 0.3, 0.4];
const START_Y = 48;
const NODE_ROW = 104;
const BANNER_ROW = 56;
const MAIN_SIZE = 58;
const CONTINUE_SIZE = 70;
const SIDE_SIZE = 44;

export function pathThrough(points: { x: number; y: number }[]): string {
  if (points.length === 0) return "";
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dy = b.y - a.y;
    d += ` C ${a.x} ${a.y + dy / 2}, ${b.x} ${b.y - dy / 2}, ${b.x} ${b.y}`;
  }
  return d;
}

export function layoutPath(
  chapters: Chapter[],
  continueId: string | null,
): PathLayout {
  const nodes: PlacedNode[] = [];
  const banners: PlacedBanner[] = [];
  let y = START_Y;
  let first = true;
  let prevRow = 0;
  let mainCount = 0;
  let lastMainX: number | null = null;

  const advance = (rowHeight: number) => {
    if (first) first = false;
    else y += prevRow;
    prevRow = rowHeight;
  };

  for (const chapter of chapters) {
    if (chapter.showBanner && chapter.levels.length > 0) {
      advance(BANNER_ROW);
      banners.push({ chapter, y });
    }
    for (const level of chapter.levels) {
      advance(NODE_ROW);
      if (level.optional) {
        const leftOfCenter = lastMainX === null || lastMainX < PATH_WIDTH / 2;
        nodes.push({
          level,
          x: (leftOfCenter ? 0.84 : 0.16) * PATH_WIDTH,
          y,
          size: SIDE_SIZE,
          side: true,
        });
      } else {
        const x = MAIN_X[mainCount % MAIN_X.length] * PATH_WIDTH;
        mainCount++;
        lastMainX = x;
        nodes.push({
          level,
          x,
          y,
          size: level.id === continueId ? CONTINUE_SIZE : MAIN_SIZE,
          side: false,
        });
      }
    }
  }

  const mainPath = pathThrough(nodes.filter((n) => !n.side));

  return { nodes, banners, mainPath, height: y + 96 };
}
