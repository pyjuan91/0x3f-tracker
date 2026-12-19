import { Check, CircleDot, ExternalLink, Lock } from "lucide-react";
import type { CategoryNode, SolveStatus } from "../types/tracker";
import {
  collectSubsections,
  computeNodeStats,
  isOptionalTitle,
  type Level,
} from "../lib/tree";

interface LevelPanelProps {
  level: Level;
  statuses: Record<string, SolveStatus>;
  hidePremium: boolean;
  onOpenProblem: (slug: string) => void;
}

const DIFFICULTY: Record<number, { text: string; color: string }> = {
  1: { text: "Easy", color: "var(--easy)" },
  2: { text: "Medium", color: "var(--medium)" },
  3: { text: "Hard", color: "var(--hard)" },
};

export function LevelPanel({
  level,
  statuses,
  hidePremium,
  onOpenProblem,
}: LevelPanelProps) {
  const groups = collectSubsections(level.node, hidePremium).filter(
    (g) => g.problems.length > 0
  );
  const showHeadings = groups.length > 1;

  return (
    <section
      aria-label={`Level ${level.number}`}
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-(--bg) text-(--ink)"
    >
      <header className="border-b border-(--line) bg-(--panel) px-6 py-4">
        <div className="text-xs font-semibold uppercase tracking-wide text-(--mute)">
          Level {level.number}
        </div>
        <h2 className="mt-0.5 text-lg font-semibold">{level.label}</h2>
        <div
          role="progressbar"
          aria-label="Level progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={level.required.percent}
          className="mt-3 h-2 w-full overflow-hidden rounded-full bg-(--track)"
        >
          <div
            className="bar-fill h-full rounded-full bg-(--wc)"
            style={{ width: `${level.required.percent}%` }}
          />
        </div>
        <div className="mt-1.5 text-xs tabular-nums text-(--mute)">
          {level.required.ac} of {level.required.total} solved
        </div>
      </header>

      <div
        key={level.id}
        data-testid="level-scroll"
        className="flex-1 overflow-y-auto p-4"
      >
        {groups.length === 0 ? (
          <div className="rounded-lg border border-dashed border-(--line) bg-(--panel) p-10 text-center text-sm text-(--mute)">
            No problems match the current filter.
          </div>
        ) : (
          <div className="space-y-6">
            {groups.map((group) => {
              const groupNode: CategoryNode = {
                id: group.id,
                title: group.title,
                last_update: null,
                problems: group.problems,
                children: [],
              };
              const gs = computeNodeStats(groupNode, statuses, hidePremium);
              return (
                <div
                  key={group.id}
                  className="overflow-hidden rounded-lg border border-(--line) bg-(--panel)"
                >
                  {showHeadings && (
                    <div className="flex items-center justify-between gap-3 border-b border-(--line) px-4 py-2 text-xs font-semibold">
                      <span className="flex items-center gap-2">
                        <h3 className="text-xs font-semibold">{group.title}</h3>
                        {isOptionalTitle(group.title) && (
                          <span className="rounded border border-(--line) px-1.5 py-0.5 text-xs font-medium text-(--mute)">
                            optional
                          </span>
                        )}
                      </span>
                      <span
                        role="img"
                        aria-label={`${gs.ac} of ${gs.total} solved`}
                        className="tabular-nums text-(--mute)"
                      >
                        {gs.ac}/{gs.total}
                      </span>
                    </div>
                  )}
                  <ul className="divide-y divide-(--line)">
                    {group.problems.map((problem, idx) => {
                      const status: SolveStatus =
                        statuses[problem.slug] ?? "todo";
                      const diff = DIFFICULTY[problem.difficulty] ?? DIFFICULTY[2];
                      return (
                        <li
                          key={`${group.id}-${problem.slug}-${idx}`}
                          data-status={status}
                          className="group/row relative grid grid-cols-[20px_2.75rem_minmax(0,1fr)_3.5rem_2.5rem] items-center gap-2 px-3 py-2 text-sm transition-[background-color] hover:bg-[color-mix(in_srgb,var(--wc)_10%,transparent)]"
                        >
                          <span className="flex justify-center">
                            {status === "ac" ? (
                              <span
                                role="img"
                                aria-label="Accepted"
                                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-(--ok) text-(--on-ok)"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </span>
                            ) : status === "notac" ? (
                              <span
                                role="img"
                                aria-label="Attempted"
                                className="inline-flex h-5 w-5 items-center justify-center text-(--warn)"
                              >
                                <CircleDot className="h-4 w-4" />
                              </span>
                            ) : (
                              <span
                                role="img"
                                aria-label="Unsolved"
                                className="inline-block h-4 w-4 rounded-full border border-(--mute)"
                              />
                            )}
                          </span>
                          <span className="font-mono text-xs tabular-nums text-(--mute)">
                            {problem.id}
                          </span>
                          <button
                            type="button"
                            onClick={() => onOpenProblem(problem.slug)}
                            className="group inline-flex min-w-0 items-center gap-1.5 rounded-sm text-left font-medium after:absolute after:inset-0 after:content-[''] outline-(--wc,var(--ink)) hover:text-(--wc) focus-visible:outline-2 focus-visible:outline-offset-2"
                          >
                            <span
                              title={problem.title}
                              className="line-clamp-2 break-words"
                            >
                              {problem.title}
                            </span>
                            {problem.is_premium && (
                              <Lock
                                aria-label="Premium"
                                className="h-3.5 w-3.5 shrink-0 text-(--warn)"
                              />
                            )}
                            <ExternalLink
                              aria-hidden="true"
                              className="h-3 w-3 shrink-0 text-(--mute) opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                            />
                          </button>
                          <span
                            className="text-xs font-medium"
                            style={{ color: diff.color }}
                          >
                            {diff.text}
                          </span>
                          <span className="text-right font-mono text-xs tabular-nums text-(--mute)">
                            {problem.score ?? "—"}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
