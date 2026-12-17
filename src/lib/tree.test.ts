import { describe, expect, it } from "vitest";
import type { CategoryNode, SolveStatus } from "../types/tracker";
import {
  collectSubsections,
  computeNodeStats,
  findNodeById,
  findNodePath,
} from "./tree";

const sampleTree: CategoryNode[] = [
  {
    id: "sliding_window",
    title: "Sliding Window",
    last_update: "2026-11-15",
    problems: [],
    children: [
      {
        id: "sliding_window/s1",
        title: "1. Fixed-Length",
        last_update: null,
        problems: [],
        children: [
          {
            id: "sliding_window/s1-1",
            title: "§1.1 Basics",
            last_update: null,
            problems: [
              {
                id: "1456",
                slug: "max-vowels",
                title: "Maximum Number of Vowels",
                difficulty: 2,
                score: 1263,
                is_premium: false,
              },
              {
                id: "1100",
                slug: "k-length-substrings",
                title: "Find K-Length Substrings",
                difficulty: 2,
                score: null,
                is_premium: true,
              },
            ],
            children: [],
          },
          {
            id: "sliding_window/s1-2",
            title: "§1.2 Advanced",
            last_update: null,
            problems: [
              {
                id: "1456",
                slug: "max-vowels",
                title: "Maximum Number of Vowels",
                difficulty: 2,
                score: 1263,
                is_premium: false,
              },
              {
                id: "2090",
                slug: "k-radius-averages",
                title: "K Radius Subarray Averages",
                difficulty: 2,
                score: 1358,
                is_premium: false,
              },
            ],
            children: [],
          },
        ],
      },
      {
        id: "sliding_window/premium-only",
        title: "2. Premium Only",
        last_update: null,
        problems: [
          {
            id: "159",
            slug: "longest-two-distinct",
            title: "Longest Substring with At Most Two Distinct Characters",
            difficulty: 2,
            score: null,
            is_premium: true,
          },
        ],
        children: [],
      },
    ],
  },
];

describe("tree utilities", () => {
  it("deduplicates problem slugs when computing parent node AC/Total", () => {
    const statuses: Record<string, SolveStatus> = {
      "max-vowels": "ac",
      "k-radius-averages": "notac",
    };
    const fixedLength = findNodeById(sampleTree, "sliding_window/s1")!;
    const stats = computeNodeStats(fixedLength, statuses, false);
    // 3 unique slugs: max-vowels (ac), k-length-substrings (todo), k-radius-averages (notac)
    expect(stats.total).toBe(3);
    expect(stats.ac).toBe(1);
    expect(stats.attempted).toBe(1);
    expect(stats.isComplete).toBe(false);
  });

  it("excludes is_premium problems from total and AC when hidePremium is true", () => {
    const statuses: Record<string, SolveStatus> = {
      "max-vowels": "ac",
      "k-radius-averages": "ac",
    };
    const fixedLength = findNodeById(sampleTree, "sliding_window/s1")!;
    const stats = computeNodeStats(fixedLength, statuses, true);
    expect(stats.total).toBe(2);
    expect(stats.ac).toBe(2);
    expect(stats.percent).toBe(100);
    expect(stats.isComplete).toBe(true);
  });

  it("handles all-premium section with hidePremium true without NaN", () => {
    const premiumOnly = findNodeById(sampleTree, "sliding_window/premium-only")!;
    const stats = computeNodeStats(premiumOnly, {}, true);
    expect(stats.total).toBe(0);
    expect(stats.ac).toBe(0);
    expect(stats.percent).toBe(0);
    expect(Number.isNaN(stats.percent)).toBe(false);
    expect(stats.isComplete).toBe(false);
  });

  it("finds breadcrumb path from root topic to nested leaf", () => {
    const path = findNodePath(sampleTree, "sliding_window/s1-2");
    expect(path.map((n) => n.id)).toEqual([
      "sliding_window",
      "sliding_window/s1",
      "sliding_window/s1-2",
    ]);
  });

  it("collectSubsections returns grouped subsections for parent node and single group for leaf", () => {
    const parent = findNodeById(sampleTree, "sliding_window/s1")!;
    const parentGroups = collectSubsections(parent, true);
    expect(parentGroups.map((g) => g.title)).toEqual([
      "§1.1 Basics",
      "§1.2 Advanced",
    ]);
    expect(parentGroups[0].problems.map((p) => p.slug)).toEqual(["max-vowels"]);

    const leaf = findNodeById(sampleTree, "sliding_window/s1-1")!;
    const leafGroups = collectSubsections(leaf, false);
    expect(leafGroups).toHaveLength(1);
    expect(leafGroups[0].problems).toHaveLength(2);
  });
});
