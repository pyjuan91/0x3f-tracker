import type { CategoryNode, Problem, SolveStatus } from "../types/tracker";

export interface NodeStats {
  ac: number;
  attempted: number;
  total: number;
  percent: number;
  isComplete: boolean;
}

export function filterProblems(
  problems: Problem[],
  hidePremium: boolean
): Problem[] {
  if (!hidePremium) return problems;
  return problems.filter((p) => !p.is_premium);
}

function collectUniqueProblems(
  node: CategoryNode,
  hidePremium: boolean,
  seen: Map<string, Problem>
): void {
  for (const p of filterProblems(node.problems, hidePremium)) {
    if (!seen.has(p.slug)) {
      seen.set(p.slug, p);
    }
  }
  for (const child of node.children) {
    collectUniqueProblems(child, hidePremium, seen);
  }
}

export function computeNodeStats(
  node: CategoryNode,
  statuses: Record<string, SolveStatus>,
  hidePremium: boolean
): NodeStats {
  const seen = new Map<string, Problem>();
  collectUniqueProblems(node, hidePremium, seen);

  let ac = 0;
  let attempted = 0;
  for (const slug of seen.keys()) {
    const st = statuses[slug];
    if (st === "ac") ac++;
    else if (st === "notac") attempted++;
  }

  const total = seen.size;
  const percent = total === 0 ? 0 : Math.round((ac / total) * 100);
  const isComplete = total > 0 && ac === total;
  return { ac, attempted, total, percent, isComplete };
}

export function findNodeById(
  nodes: CategoryNode[],
  id: string
): CategoryNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    const found = findNodeById(node.children, id);
    if (found) return found;
  }
  return null;
}

export function findNodePath(
  nodes: CategoryNode[],
  targetId: string
): CategoryNode[] {
  for (const node of nodes) {
    if (node.id === targetId) return [node];
    const sub = findNodePath(node.children, targetId);
    if (sub.length > 0) return [node, ...sub];
  }
  return [];
}

export interface ProblemGroup {
  id: string;
  title: string;
  problems: Problem[];
}

export function collectSubsections(
  node: CategoryNode,
  hidePremium: boolean
): ProblemGroup[] {
  const groups: ProblemGroup[] = [];

  const ownProblems = filterProblems(node.problems, hidePremium);
  if (ownProblems.length > 0 || node.children.length === 0) {
    groups.push({
      id: node.id,
      title: node.title,
      problems: ownProblems,
    });
  }

  const visit = (child: CategoryNode, prefix: string) => {
    const label = prefix ? `${prefix} › ${child.title}` : child.title;
    const filtered = filterProblems(child.problems, hidePremium);
    if (filtered.length > 0) {
      groups.push({ id: child.id, title: label, problems: filtered });
    }
    for (const grand of child.children) {
      visit(grand, label);
    }
  };

  for (const child of node.children) {
    visit(child, "");
  }

  return groups;
}

export type LevelState = "done" | "progress" | "todo" | "empty";

export interface Level {
  id: string;
  number: string;
  title: string;
  label: string;
  optional: boolean;
  node: CategoryNode;
  required: NodeStats;
  all: NodeStats;
  state: LevelState;
}

export interface Chapter {
  id: string;
  number: string;
  title: string;
  label: string;
  levels: Level[];
  showBanner: boolean;
}

export function parseNumber(title: string): {
  number: string | null;
  label: string;
} {
  const m = /^§?(\d+(?:\.\d+)*)\.?\s+/.exec(title);
  if (!m) return { number: null, label: title };
  return { number: m[1], label: title.slice(m[0].length) };
}

export function isOptionalTitle(title: string): boolean {
  return /\(optional\)/i.test(title);
}

function pruneOptional(node: CategoryNode): CategoryNode {
  return {
    ...node,
    children: node.children
      .filter((c) => !isOptionalTitle(c.title))
      .map(pruneOptional),
  };
}

function makeLevel(
  node: CategoryNode,
  id: string,
  number: string,
  statuses: Record<string, SolveStatus>,
  hidePremium: boolean
): Level {
  const all = computeNodeStats(node, statuses, hidePremium);
  const pruned = computeNodeStats(pruneOptional(node), statuses, hidePremium);
  const required = pruned.total === 0 ? all : pruned;
  let state: LevelState;
  if (all.total === 0) state = "empty";
  else if (required.total > 0 && required.ac === required.total) state = "done";
  else if (all.ac + all.attempted > 0) state = "progress";
  else state = "todo";
  return {
    id,
    number,
    title: node.title,
    label: parseNumber(node.title).label,
    optional: isOptionalTitle(node.title),
    node,
    required,
    all,
    state,
  };
}

export function buildChapters(
  topic: CategoryNode,
  statuses: Record<string, SolveStatus>,
  hidePremium: boolean
): Chapter[] {
  return topic.children.map((chapter, i) => {
    const number = parseNumber(chapter.title).number ?? String(i + 1);
    const levels: Level[] = [];
    if (chapter.children.length === 0) {
      levels.push(makeLevel(chapter, chapter.id, number, statuses, hidePremium));
    } else {
      if (chapter.problems.length > 0) {
        levels.push(
          makeLevel(
            { ...chapter, children: [] },
            `${chapter.id}#intro`,
            number,
            statuses,
            hidePremium
          )
        );
      }
      chapter.children.forEach((child, j) => {
        const childNumber =
          parseNumber(child.title).number ?? `${number}.${j + 1}`;
        levels.push(makeLevel(child, child.id, childNumber, statuses, hidePremium));
      });
    }
    return {
      id: chapter.id,
      number,
      title: chapter.title,
      label: parseNumber(chapter.title).label,
      levels,
      showBanner: levels.length >= 2,
    };
  });
}

export function flattenLevels(chapters: Chapter[]): Level[] {
  return chapters.flatMap((c) => c.levels);
}

export function findContinueLevel(chapters: Chapter[]): Level | null {
  return (
    flattenLevels(chapters).find(
      (l) => !l.optional && l.state !== "empty" && l.state !== "done"
    ) ?? null
  );
}

export function isWorldComplete(chapters: Chapter[]): boolean {
  return (
    findContinueLevel(chapters) === null &&
    flattenLevels(chapters).some((l) => !l.optional && l.state !== "empty")
  );
}

export function computeOverallStats(
  topics: CategoryNode[],
  statuses: Record<string, SolveStatus>,
  hidePremium: boolean
): NodeStats {
  const root: CategoryNode = {
    id: "__root__",
    title: "",
    last_update: null,
    problems: [],
    children: topics,
  };
  return computeNodeStats(root, statuses, hidePremium);
}
