import { useEffect, useRef, type CSSProperties } from "react";
import { layoutPath, pathThrough, PATH_WIDTH } from "../lib/pathLayout";
import { isWorldComplete, type Chapter, type Level } from "../lib/tree";

interface LevelPathProps {
  chapters: Chapter[];
  continueId: string | null;
  selectedId: string;
  poppedIds: ReadonlySet<string>;
  onSelect: (levelId: string) => void;
}

const LABEL_WIDTH = 170;
const EDGE = 4;

function nodeName(level: Level, isContinue: boolean): string {
  let name = `Level ${level.number} ${level.label}, ${level.required.ac} of ${level.required.total} solved`;
  if (level.optional) name += ", optional";
  if (level.state === "empty") name += ", no problems with this filter";
  if (isContinue) name += ", continue here";
  return name;
}

function metaText(level: Level): string {
  const parts: string[] = [];
  if (level.state === "done") {
    parts.push(`${level.required.ac}/${level.required.total}`);
  }
  if (level.optional) parts.push("optional");
  if (level.state === "empty") parts.push("no problems with this filter");
  return parts.join(" · ");
}

function nodeSurface(state: Level["state"]): string {
  switch (state) {
    case "done":
      return "bg-(--wc,var(--ok)) text-(--panel)";
    case "progress":
      return "prog-ring bg-(--track) text-(--ink)";
    case "empty":
      return "border-2 border-dashed border-(--mute) bg-transparent text-(--mute)";
    default:
      return "bg-(--track) text-(--mute)";
  }
}

export function LevelPath({
  chapters,
  continueId,
  selectedId,
  poppedIds,
  onSelect,
}: LevelPathProps) {
  const layout = layoutPath(chapters, continueId);
  const main = layout.nodes.filter((n) => !n.side);
  const continueIdx = main.findIndex((n) => n.level.id === continueId);
  const overlay =
    continueIdx >= 0
      ? pathThrough(main.slice(0, continueIdx + 1))
      : continueId === null && isWorldComplete(chapters)
        ? pathThrough(main)
        : "";

  const animateOverlay = continueIdx >= 0;

  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const clickedId = useRef<string | null>(null);

  useEffect(() => {
    const own = clickedId.current === selectedId;
    clickedId.current = null;
    if (own) return;
    buttons.current.get(selectedId)?.scrollIntoView?.({ block: "center" });
  }, [selectedId]);

  return (
    <div
      role="region"
      aria-label="Level path"
      className="h-full shrink-0 overflow-y-auto border-r border-(--line) bg-(--bg) bg-[radial-gradient(circle_at_25%_15%,color-mix(in_srgb,var(--wc)_12%,transparent),transparent_45%)]"
      style={{ width: PATH_WIDTH }}
    >
      <div className="relative" style={{ width: PATH_WIDTH, height: layout.height }}>
        <svg
          aria-hidden="true"
          width={PATH_WIDTH}
          height={layout.height}
          className="absolute inset-0"
        >
          {layout.nodes
            .filter((n) => n.side)
            .map((n) => {
              const anchor = [...main].reverse().find((m) => m.y <= n.y);
              if (!anchor) return null;
              return (
                <path
                  key={n.level.id}
                  d={`M ${anchor.x} ${anchor.y} Q ${(anchor.x + n.x) / 2} ${anchor.y} ${n.x} ${n.y}`}
                  fill="none"
                  stroke="var(--track)"
                  strokeWidth={6}
                  strokeDasharray="6 6"
                />
              );
            })}
          <path
            d={layout.mainPath}
            fill="none"
            stroke="var(--track)"
            strokeWidth={14}
            strokeLinecap="round"
          />
          {overlay && (
            <path
              d={overlay}
              data-testid="progress-overlay"
              fill="none"
              stroke="var(--wc,var(--ok))"
              strokeWidth={5}
              strokeLinecap="round"
              strokeDasharray="2 10"
              style={{
                strokeDashoffset: animateOverlay ? 12 : 0,
                animation: animateOverlay ? "dash 1s linear infinite" : undefined,
              }}
            />
          )}
        </svg>

        {layout.banners.map(({ chapter, y }) => (
          <div
            key={chapter.id}
            className="absolute right-5 left-5 -translate-y-1/2 text-center text-xs font-bold tracking-wide text-(--mute) uppercase"
            style={{ top: y }}
          >
            <span className="rounded-full border border-(--line) bg-(--bg) px-2.5 py-0.5">
              {chapter.number} · {chapter.label}
            </span>
          </div>
        ))}

        {layout.nodes.map(({ level, x, y, size }) => {
          const isContinue = level.id === continueId;
          const selected = level.id === selectedId;
          const labelLeft = Math.min(
            Math.max(x - LABEL_WIDTH / 2, EDGE),
            PATH_WIDTH - EDGE - LABEL_WIDTH
          );
          const shift = labelLeft - (x - LABEL_WIDTH / 2);
          const tagOnLeft = x >= PATH_WIDTH / 2;
          return (
            <button
              key={level.id}
              type="button"
              ref={(el) => {
                if (el) buttons.current.set(level.id, el);
                else buttons.current.delete(level.id);
              }}
              aria-label={nodeName(level, isContinue)}
              aria-current={selected ? "true" : undefined}
              data-state={level.state}
              data-popped={poppedIds.has(level.id) ? "true" : undefined}
              onClick={() => {
                clickedId.current = level.id;
                onSelect(level.id);
              }}
              className={`lift absolute grid place-items-center rounded-full text-sm font-extrabold tabular-nums outline-(--wc,var(--ink)) focus-visible:outline-2 focus-visible:outline-offset-2 data-[popped=true]:animate-[pop_400ms_cubic-bezier(0.2,0.8,0.2,1)] ${nodeSurface(level.state)} ${
                selected
                  ? isContinue
                    ? "shadow-[0_0_0_9px_var(--bg),0_0_0_12px_var(--ink)]"
                    : "shadow-[0_0_0_3px_var(--bg),0_0_0_6px_var(--ink)]"
                  : ""
              }`}
              style={{
                left: x - size / 2,
                top: y - size / 2,
                width: size,
                height: size,
                ...(level.state === "progress"
                  ? ({
                      "--p": `${level.required.percent}%`,
                      background:
                        "conic-gradient(var(--wc,var(--ok)) var(--p), var(--track) 0)",
                    } as CSSProperties)
                  : null),
              }}
            >
              {isContinue && (
                <span
                  aria-hidden="true"
                  className="absolute -inset-1.5 rounded-full border-[3px] border-(--wc,var(--ok))"
                  style={{ animation: "pulse 1.6s ease-out infinite" }}
                />
              )}
              {level.state === "progress" && (
                <span
                  aria-hidden="true"
                  className="absolute inset-[7px] rounded-full bg-(--panel)"
                />
              )}
              <span aria-hidden="true" className="relative">
                {level.state === "done"
                  ? "★"
                  : level.state === "progress"
                    ? level.required.ac
                    : level.state === "empty"
                      ? "–"
                      : "·"}
              </span>
              {isContinue && (
                <span
                  aria-hidden="true"
                  className={`absolute top-1/2 -mt-3 whitespace-nowrap rounded-lg bg-(--ink) px-2 py-1 text-xs font-extrabold text-(--bg) ${
                    tagOnLeft ? "right-full mr-2" : "left-full ml-2"
                  }`}
                  style={{ animation: "bob 1.4s ease-in-out infinite" }}
                >
                  ▶ Continue here
                </span>
              )}
              <span
                aria-hidden="true"
                className="absolute flex justify-center text-xs font-bold text-(--mute)"
                style={{
                  top: size + 4,
                  left: size / 2 - LABEL_WIDTH / 2 + shift,
                  width: LABEL_WIDTH,
                }}
              >
                <span
                  title={
                    level.state === "empty"
                      ? `${level.title} (no problems with this filter)`
                      : level.title
                  }
                  className="flex min-w-0 max-w-full flex-col items-center rounded-md bg-(--bg) px-1.5 py-0.5 leading-4"
                >
                  <span className="min-w-0 max-w-full truncate">
                    {level.number} {level.label.replace(/\s*\(optional\)\s*$/i, "")}
                  </span>
                  {metaText(level) && (
                    <span className="max-w-full shrink-0 truncate font-medium tabular-nums">
                      {metaText(level)}
                    </span>
                  )}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
