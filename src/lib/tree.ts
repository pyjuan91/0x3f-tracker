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
