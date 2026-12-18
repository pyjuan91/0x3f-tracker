import { describe, expect, it } from "vitest";
import type { CategoryNode, SolveStatus } from "../types/tracker";
import {
  buildChapters,
  collectSubsections,
  computeNodeStats,
  computeOverallStats,
  findContinueLevel,
  findNodeById,
  findNodePath,
  isWorldComplete,
  parseNumber,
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

function prob(slug: string, is_premium = false) {
  return { id: slug, slug, title: slug, difficulty: 2, score: null, is_premium };
}

function node(
  id: string,
  title: string,
  problems: ReturnType<typeof prob>[] = [],
  children: CategoryNode[] = []
): CategoryNode {
  return { id, title, last_update: null, problems, children };
}

const levelTopic: CategoryNode = node("lt", "Level Topic", [], [
  node("lt/1", "1. Fixed", [], [
    node("lt/1.1", "§1.1 Basics", [prob("basics-a"), prob("shared")]),
    node("lt/1.2", "§1.2 Advanced (Optional)", [prob("adv-12")]),
  ]),
  node("lt/2", "2. Variable", [], [
    node("lt/2.1", "§2.1 Longest", [], [
      node("lt/2.1.1", "§2.1.1 Basics", [prob("basics-211")]),
      node("lt/2.1.2", "§2.1.2 Advanced (Optional)", [prob("adv-212")]),
    ]),
  ]),
  node("lt/3", "3. AND / OR", [prob("and-or-own")], [
    node("lt/3a", "AND/OR LogTrick", [prob("logtrick")]),
    node("lt/3b", "GCD LogTrick", [prob("gcd")]),
  ]),
  node("lt/4", "4. Premium", [prob("prem-4", true)]),
  node("lt/5", "5. Single", [prob("shared"), prob("single-5")]),
]);

const premiumOnlyTopic: CategoryNode = node("pt", "Premium Topic", [], [
  node("pt/1", "1. Only", [], [
    node("pt/1.1", "§1.1 Paid", [prob("p1", true), prob("p2", true)]),
  ]),
]);

describe("levels", () => {
  it("parseNumber strips § and trailing dot", () => {
    expect(parseNumber("§2.3 Counting Subarrays")).toEqual({ number: "2.3", label: "Counting Subarrays" });
    expect(parseNumber("1. Fixed-Length Sliding Window")).toEqual({ number: "1", label: "Fixed-Length Sliding Window" });
    expect(parseNumber("AND/OR LogTrick")).toEqual({ number: null, label: "AND/OR LogTrick" });
  });

  it("builds one level per child, one per childless chapter, intro level for own problems", () => {
    const ch = buildChapters(levelTopic, {}, false);
    expect(ch.map((c) => c.levels.map((l) => l.number))).toEqual([["1.1", "1.2"], ["2.1"], ["3", "3.1", "3.2"], ["4"], ["5"]]);
    expect(ch[2].levels[0].id).toBe(`${ch[2].id}#intro`);
    expect(ch.map((c) => c.showBanner)).toEqual([true, false, true, false, false]);
    expect(ch[0].levels[1].optional).toBe(true);
  });

  it("optional sub-section does not block its level", () => {
    const ch = buildChapters(levelTopic, { "basics-211": "ac" }, false);
    const l21 = ch[1].levels[0];
    expect(l21.required).toMatchObject({ ac: 1, total: 1 });
    expect(l21.all).toMatchObject({ ac: 1, total: 2 });
    expect(l21.state).toBe("done");
  });

  it("falls back to all problems when every sub-section is optional", () => {
    const topic: CategoryNode = {
      id: "t",
      title: "T",
      last_update: null,
      problems: [],
      children: [
        {
          id: "c",
          title: "1. Chapter",
          last_update: null,
          problems: [],
          children: [
            {
              id: "lv",
              title: "§1.1 Level",
              last_update: null,
              problems: [],
              children: [
                {
                  id: "o",
                  title: "§1.1.1 Extra (Optional)",
                  last_update: null,
                  problems: [
                    { id: "1", slug: "only-opt", title: "Only", difficulty: 1, score: null, is_premium: false },
                  ],
                  children: [],
                },
              ],
            },
          ],
        },
      ],
    };
    const todo = buildChapters(topic, {}, false)[0].levels[0];
    expect(todo.required).toMatchObject({ ac: 0, total: 1 });
    expect(todo.state).toBe("todo");
    const done = buildChapters(topic, { "only-opt": "ac" }, false)[0].levels[0];
    expect(done.required).toMatchObject({ ac: 1, total: 1 });
    expect(done.state).toBe("done");
  });

  it("continue skips optional and done levels", () => {
    const ch = buildChapters(levelTopic, { "basics-a": "ac", shared: "ac", "basics-211": "ac" }, true);
    expect(findContinueLevel(ch)?.id).toBe(`${ch[2].id}#intro`);
  });

  it("continue skips empty levels", () => {
    const done = { "basics-a": "ac", shared: "ac", "basics-211": "ac", "and-or-own": "ac", logtrick: "ac", gcd: "ac" } as const;
    const ch = buildChapters(levelTopic, done, true);
    expect(ch[3].levels[0].state).toBe("empty");
    expect(findContinueLevel(ch)?.number).toBe("5");
  });

  it("world complete only when every required non-empty level is done", () => {
    const all = { "basics-a": "ac", shared: "ac", "basics-211": "ac", "and-or-own": "ac", logtrick: "ac", gcd: "ac", "single-5": "ac" } as const;
    const ch = buildChapters(levelTopic, all, true);
    expect(findContinueLevel(ch)).toBeNull();
    expect(isWorldComplete(ch)).toBe(true);
    const premiumOnly = buildChapters(premiumOnlyTopic, {}, true);
    expect(isWorldComplete(premiumOnly)).toBe(false);
  });

  it("duplicate slug across levels", () => {
    const ch = buildChapters(levelTopic, { shared: "ac" }, false);
    expect(ch[0].levels[0].all.ac).toBe(1);
    expect(ch[4].levels[0].all.ac).toBe(1);
    const overall = computeOverallStats([levelTopic], { shared: "ac" }, false);
    expect(overall.ac).toBe(1);
    expect(overall.total).toBe(10);
  });

  it("level state progress counts attempted", () => {
    const ch = buildChapters(levelTopic, { "single-5": "notac" }, false);
    expect(ch[4].levels[0].state).toBe("progress");
  });
});
