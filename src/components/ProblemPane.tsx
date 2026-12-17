import { Check, CircleDot, ExternalLink, Lock } from "lucide-react";
import type { CategoryNode, SolveStatus } from "../types/tracker";
import { collectSubsections, computeNodeStats } from "../lib/tree";

interface ProblemPaneProps {
  selectedNode: CategoryNode | null;
  breadcrumb: CategoryNode[];
  statuses: Record<string, SolveStatus>;
  hidePremium: boolean;
  onSelectNode: (id: string) => void;
  onOpenProblem: (slug: string) => void;
}

const DIFFICULTY_LABEL: Record<number, { text: string; cls: string }> = {
  1: { text: "Easy", cls: "text-emerald-700 bg-emerald-50" },
  2: { text: "Medium", cls: "text-amber-700 bg-amber-50" },
  3: { text: "Hard", cls: "text-rose-700 bg-rose-50" },
};

export function ProblemPane({
  selectedNode,
  breadcrumb,
  statuses,
  hidePremium,
  onSelectNode,
  onOpenProblem,
}: ProblemPaneProps) {
  if (!selectedNode) {
    return (
      <main className="flex flex-1 items-center justify-center p-8 text-sm text-slate-500">
        Select a topic from the sidebar to start tracking your progress.
      </main>
    );
  }

  const stats = computeNodeStats(selectedNode, statuses, hidePremium);
  const groups = collectSubsections(selectedNode, hidePremium);
  const totalVisibleProblems = groups.reduce(
    (sum, g) => sum + g.problems.length,
    0
  );

  return (
    <main className="flex flex-1 flex-col overflow-hidden bg-slate-50">
      <div className="border-b border-slate-200 bg-white px-6 py-4">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500"
        >
          {breadcrumb.map((item, idx) => (
            <span key={item.id} className="inline-flex items-center gap-1.5">
              {idx > 0 && <span className="text-slate-300">/</span>}
              <button
                type="button"
                onClick={() => onSelectNode(item.id)}
                className="hover:text-emerald-700 hover:underline"
              >
                {item.title}
              </button>
            </span>
          ))}
        </nav>

        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-lg font-semibold text-slate-900">
            {selectedNode.title}
          </h2>
          <div className="text-sm font-medium tabular-nums text-slate-700">
            {stats.ac} / {stats.total} AC ({stats.percent}%)
          </div>
        </div>

        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${stats.percent}%` }}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {totalVisibleProblems === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            No problems match the current filter.
          </div>
        ) : (
          <div className="space-y-6">
            {groups
              .filter((g) => g.problems.length > 0)
              .map((group) => (
                <section
                  key={group.id}
                  className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs"
                >
                  {groups.length > 1 && (
                    <div className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700">
                      {group.title}
                    </div>
                  )}
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 text-xs font-medium text-slate-400">
                        <th className="w-12 px-4 py-2 text-center">Status</th>
                        <th className="w-20 px-2 py-2">#</th>
                        <th className="px-2 py-2">Problem</th>
                        <th className="w-24 px-2 py-2">Difficulty</th>
                        <th className="w-24 px-4 py-2 text-right">Rating</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {group.problems.map((problem, idx) => {
                        const status: SolveStatus =
                          statuses[problem.slug] ?? "todo";
                        const diff =
                          DIFFICULTY_LABEL[problem.difficulty] ??
                          DIFFICULTY_LABEL[2];

                        const rowBg =
                          status === "ac"
                            ? "bg-emerald-50/80 hover:bg-emerald-100/70"
                            : status === "notac"
                              ? "bg-amber-50/60 hover:bg-amber-100/60"
                              : "bg-white hover:bg-slate-50";

                        return (
                          <tr
                            key={`${group.id}-${problem.slug}-${idx}`}
                            data-status={status}
                            className={`transition-colors ${rowBg}`}
                          >
                            <td className="px-4 py-2.5 text-center">
                              {status === "ac" ? (
                                <span
                                  aria-label="Accepted"
                                  className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </span>
                              ) : status === "notac" ? (
                                <span
                                  aria-label="Attempted"
                                  className="inline-flex h-5 w-5 items-center justify-center text-amber-500"
                                >
                                  <CircleDot className="h-4 w-4" />
                                </span>
                              ) : (
                                <span
                                  aria-label="Unsolved"
                                  className="inline-block h-4 w-4 rounded-full border border-slate-300"
                                />
                              )}
                            </td>
                            <td className="px-2 py-2.5 font-mono text-xs text-slate-500">
                              {problem.id}
                            </td>
                            <td className="px-2 py-2.5">
                              <button
                                type="button"
                                onClick={() => onOpenProblem(problem.slug)}
                                className="group inline-flex items-center gap-1.5 text-left font-medium text-slate-900 hover:text-emerald-700"
                              >
                                <span>{problem.title}</span>
                                {problem.is_premium && (
                                  <Lock
                                    aria-label="Premium"
                                    className="h-3.5 w-3.5 text-amber-500"
                                  />
                                )}
                                <ExternalLink className="h-3 w-3 text-slate-300 opacity-0 transition-opacity group-hover:opacity-100" />
                              </button>
                            </td>
                            <td className="px-2 py-2.5">
                              <span
                                className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${diff.cls}`}
                              >
                                {diff.text}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-600">
                              {problem.score ?? "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </section>
              ))}
          </div>
        )}
      </div>
    </main>
  );
}
