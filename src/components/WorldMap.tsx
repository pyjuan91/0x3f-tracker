import { Check } from "lucide-react";
import type { CSSProperties } from "react";
import type { CategoryNode, SolveStatus } from "../types/tracker";
import {
  buildChapters,
  computeNodeStats,
  computeOverallStats,
  isWorldComplete,
} from "../lib/tree";
import { getWorldStyle, worldColorVars } from "../lib/theme";

interface WorldMapProps {
  topics: CategoryNode[];
  statuses: Record<string, SolveStatus>;
  hidePremium: boolean;
  currentWorldId: string | null;
  signedIn: boolean;
  loading: boolean;
  onOpenWorld: (topicId: string) => void;
}

// [x%, y%] badge centers: row 1 runs left→right, row 2 right→left.
export const MAP_POSITIONS: ReadonlyArray<readonly [number, number]> = [
  [9, 24],
  [26, 18],
  [43, 28],
  [60, 19],
  [77, 27],
  [91, 22],
  [91, 68],
  [74, 62],
  [57, 73],
  [40, 64],
  [23, 74],
  [9, 68],
];

const ROUTE = `M ${MAP_POSITIONS.map(([x, y]) => `${x} ${y}`).join(" L ")}`;
const SLOT = "absolute -mt-[30px] -ml-12 w-24";

export function WorldMap({
  topics,
  statuses,
  hidePremium,
  currentWorldId,
  signedIn,
  loading,
  onOpenWorld,
}: WorldMapProps) {
  const skeleton = loading && topics.length === 0;
  const overall = computeOverallStats(topics, statuses, hidePremium);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-(--bg) text-(--ink)">
      <nav
        aria-label="Worlds"
        aria-busy={loading ? "true" : undefined}
        className="relative min-h-0 flex-1 overflow-hidden"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
        >
          <path
            d={ROUTE}
            fill="none"
            stroke="color-mix(in srgb, var(--mute) 60%, transparent)"
            strokeWidth={5}
            strokeLinecap="round"
            strokeDasharray="1 9"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {skeleton
          ? MAP_POSITIONS.map(([x, y], i) => (
              <div
                key={i}
                data-skeleton
                aria-hidden="true"
                className={SLOT}
                style={{ left: `${x}%`, top: `${y}%` }}
              >
                <div className="mx-auto h-[60px] w-[60px] rounded-[18px] bg-(--track)" />
                <div className="mx-auto mt-2 h-3 w-16 rounded bg-(--track)" />
              </div>
            ))
          : topics.map((topic, i) => {
              const [x, y] = MAP_POSITIONS[i % MAP_POSITIONS.length];
              const style = getWorldStyle(topic.id, topic.title);
              const stats = computeNodeStats(topic, statuses, hidePremium);
              const complete = isWorldComplete(
                buildChapters(topic, statuses, hidePremium)
              );
              const current = topic.id === currentWorldId;
              let name = `${topic.title}, ${stats.ac} of ${stats.total} solved`;
              if (complete) name += ", complete";
              if (current) name += ", current";
              return (
                <button
                  key={topic.id}
                  type="button"
                  aria-label={name}
                  data-world-id={topic.id}
                  aria-current={current ? "true" : undefined}
                  onClick={() => onOpenWorld(topic.id)}
                  className={`world ${SLOT} lift rounded-2xl text-center outline-(--wc) focus-visible:outline-2 focus-visible:outline-offset-2`}
                  style={
                    {
                      left: `${x}%`,
                      top: `${y}%`,
                      ...worldColorVars(style),
                    } as CSSProperties
                  }
                >
                  <span
                    aria-hidden="true"
                    className={`prog-ring relative mx-auto block h-[60px] w-[60px] rounded-[18px] p-1 ${
                      current
                        ? "shadow-[0_0_0_3px_var(--bg),0_0_0_5px_var(--wc)]"
                        : ""
                    }`}
                    style={
                      {
                        "--p": `${stats.percent}%`,
                        background:
                          "conic-gradient(var(--wc) var(--p), var(--track) 0)",
                      } as CSSProperties
                    }
                  >
                    <span className="grid h-full w-full place-items-center rounded-[14px] bg-(--panel) text-[15px] font-black text-(--wc)">
                      {style.code}
                    </span>
                    {complete && (
                      <span className="absolute -top-1.5 -right-1.5 grid h-5 w-5 place-items-center rounded-full bg-(--wc) text-(--panel)">
                        <Check className="h-3.5 w-3.5" strokeWidth={3} />
                      </span>
                    )}
                  </span>
                  <span
                    aria-hidden="true"
                    className="mx-auto mt-1.5 block w-fit rounded-md bg-(--bg) px-1.5 py-0.5 text-xs leading-tight font-bold"
                  >
                    {topic.title}
                  </span>
                  <span
                    aria-hidden="true"
                    className="mx-auto block w-fit rounded-md bg-(--bg) px-1.5 text-xs tabular-nums text-(--mute)"
                  >
                    {stats.ac}/{stats.total}
                  </span>
                </button>
              );
            })}
      </nav>

      {!loading && !signedIn && (
        <p className="px-4 pb-2 text-center text-sm text-(--mute)">
          Sign in to load your progress
        </p>
      )}
      <footer className="flex items-center gap-4 border-t border-(--line) px-4 py-2.5 text-xs text-(--mute)">
        <span>Overall</span>
        <div
          role="progressbar"
          aria-label="Overall progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={skeleton ? 0 : overall.percent}
          className="h-2 flex-1 overflow-hidden rounded-full bg-(--track)"
        >
          <div
            className="bar-fill h-full rounded-full bg-(--ink)"
            style={{ width: `${skeleton ? 0 : overall.percent}%` }}
          />
        </div>
        {!skeleton && (
          <span className="font-bold tabular-nums text-(--ink)">
            {overall.ac.toLocaleString("en-US")} /{" "}
            {overall.total.toLocaleString("en-US")}
          </span>
        )}
      </footer>
    </div>
  );
}
