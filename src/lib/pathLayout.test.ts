import { describe, expect, it } from "vitest";
import type { Chapter, Level } from "./tree";
import { PATH_WIDTH, layoutPath, pathThrough } from "./pathLayout";

const stats = { ac: 0, attempted: 0, total: 1, percent: 0, isComplete: false };

function lvl(id: string, optional = false): Level {
  return {
    id,
    number: id,
    title: id,
    label: id,
    optional,
    node: { id, title: id, children: [], problems: [] } as unknown as Level["node"],
    required: stats,
    all: stats,
    state: "todo",
  };
}

function chap(id: string, levels: Level[], showBanner: boolean): Chapter {
  return { id, number: id, title: id, label: id, levels, showBanner };
}

function synthetic(): Chapter[] {
  const chapters: Chapter[] = [];
  let n = 0;
  for (let c = 0; c < 6; c++) {
    const levels: Level[] = [];
    for (let i = 0; i < 10; i++) {
      n++;
      if (n > 58) break;
      levels.push(lvl(`l${n}`, i % 4 === 3));
    }
    chapters.push(chap(`c${c}`, levels, c % 2 === 0));
  }
  return chapters;
}

describe("layoutPath", () => {
  it("places every level once", () => {
    const chapters = synthetic();
    const ids = layoutPath(chapters, null).nodes.map((n) => n.level.id);
    const expected = chapters.flatMap((c) => c.levels.map((l) => l.id));
    expect(expected).toHaveLength(58);
    expect(ids).toEqual(expected);
  });

  it("banners only for showBanner chapters, before the chapter's first node", () => {
    const chapters = synthetic();
    const out = layoutPath(chapters, null);
    const shown = chapters.filter((c) => c.showBanner);
    expect(out.banners.map((b) => b.chapter.id)).toEqual(shown.map((c) => c.id));
    for (const b of out.banners) {
      const first = chapters.find((c) => c.id === b.chapter.id)!.levels[0];
      const node = out.nodes.find((n) => n.level.id === first.id)!;
      expect(b.y).toBeLessThan(node.y);
    }
  });

  it("optional nodes are side nodes of size 44", () => {
    for (const n of layoutPath(synthetic(), null).nodes) {
      expect(n.side).toBe(n.level.optional);
      if (n.level.optional) expect(n.size).toBe(44);
    }
  });

  it("continue node is size 70", () => {
    const out = layoutPath(synthetic(), "l2");
    expect(out.nodes.find((n) => n.level.id === "l2")!.size).toBe(70);
    expect(out.nodes.find((n) => n.level.id === "l1")!.size).toBe(58);
  });

  it("no two nodes closer than 72px", () => {
    const { nodes } = layoutPath(synthetic(), "l5");
    for (let i = 0; i < nodes.length; i++)
      for (let j = i + 1; j < nodes.length; j++)
        expect(Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y)).toBeGreaterThanOrEqual(72);
  });

  it("all nodes within [size/2, PATH_WIDTH - size/2]", () => {
    for (const n of layoutPath(synthetic(), "l1").nodes) {
      expect(n.x).toBeGreaterThanOrEqual(n.size / 2);
      expect(n.x).toBeLessThanOrEqual(PATH_WIDTH - n.size / 2);
    }
  });

  it("mainPath starts with M at the first main node", () => {
    const out = layoutPath(synthetic(), null);
    const first = out.nodes.find((n) => !n.side)!;
    expect(out.mainPath.startsWith(`M ${first.x} ${first.y}`)).toBe(true);
    expect(out.mainPath).toContain(" C ");
  });

  it("mainPath equals pathThrough of the main nodes", () => {
    const out = layoutPath(synthetic(), null);
    expect(out.mainPath).toBe(pathThrough(out.nodes.filter((n) => !n.side)));
  });

  it("handles empty input", () => {
    const out = layoutPath([], null);
    expect(out.mainPath).toBe("");
    expect(out.nodes).toEqual([]);
  });
});
