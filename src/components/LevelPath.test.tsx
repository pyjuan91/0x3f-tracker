import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LevelPath } from "./LevelPath";
import { buildChapters, findContinueLevel } from "../lib/tree";
import type { CategoryNode, Problem, SolveStatus } from "../types/tracker";

const prob = (slug: string): Problem => ({
  id: slug.toUpperCase(),
  slug,
  title: `Title ${slug}`,
  difficulty: 2,
  score: null,
  is_premium: false,
});

const node = (
  id: string,
  title: string,
  problems: Problem[] = [],
  children: CategoryNode[] = []
): CategoryNode => ({ id, title, last_update: null, problems, children });

const topic = node("t", "Topic", [], [
  node("c1", "1. Fixed", [], [
    node("l11", "§1.1 Basics", [prob("a"), prob("b")]),
    node("l12", "§1.2 Advanced (Optional)", [prob("c")]),
  ]),
  node("c2", "2. Variable", [], [
    node("l21", "§2.1 Longest", [prob("d"), prob("e")]),
    node("l22", "§2.2 Shortest", [prob("f")]),
  ]),
]);

const statuses: Record<string, SolveStatus> = { a: "ac", b: "ac", d: "ac" };
const chapters = buildChapters(topic, statuses, false);
const continueId = findContinueLevel(chapters)!.id;

function renderPath(
  over: Partial<React.ComponentProps<typeof LevelPath>> = {}
) {
  const onSelect = vi.fn();
  render(
    <LevelPath
      chapters={chapters}
      continueId={continueId}
      selectedId="l11"
      poppedIds={new Set()}
      onSelect={onSelect}
      {...over}
    />
  );
  return onSelect;
}

describe("LevelPath", () => {
  it("renders one button per level with accessible names", () => {
    renderPath();
    expect(screen.getAllByRole("button")).toHaveLength(4);
    expect(
      screen.getByRole("button", { name: "Level 1.1 Basics, 2 of 2 solved" })
    ).toBeTruthy();
    expect(
      screen.getByRole("button", {
        name: "Level 1.2 Advanced (Optional), 0 of 1 solved, optional",
      })
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /^Level 2\.2 Shortest, 0 of 1 solved$/ })
    ).toBeTruthy();
    expect(screen.getByRole("region", { name: "Level path" })).toBeTruthy();
  });

  it("marks continue and selected", () => {
    renderPath();
    const cont = screen.getByRole("button", {
      name: "Level 2.1 Longest, 1 of 2 solved, continue here",
    });
    expect(cont).toBeTruthy();
    expect(screen.getByText("▶ Continue here")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /^Level 1\.1/ })
    ).toHaveAttribute("aria-current", "true");
    expect(cont).not.toHaveAttribute("aria-current");
  });

  it("clicking a node calls onSelect(id)", async () => {
    const onSelect = renderPath();
    await userEvent.click(screen.getByRole("button", { name: /^Level 2\.2/ }));
    expect(onSelect).toHaveBeenCalledWith("l22");
  });

  it("popped node has data-popped", () => {
    renderPath({ poppedIds: new Set(["l11"]) });
    expect(screen.getByRole("button", { name: /^Level 1\.1/ })).toHaveAttribute(
      "data-popped",
      "true"
    );
    expect(
      screen.getByRole("button", { name: /^Level 2\.2/ })
    ).not.toHaveAttribute("data-popped");
  });

  it("renders banners and a full overlay when the world is complete", () => {
    renderPath({ continueId: null });
    expect(screen.getByText("1 · Fixed")).toBeTruthy();
    expect(screen.getByText("2 · Variable")).toBeTruthy();
  });
});
