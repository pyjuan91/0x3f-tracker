import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LevelPath } from "./LevelPath";
import { layoutPath, pathThrough } from "../lib/pathLayout";
import { buildChapters, findContinueLevel, flattenLevels } from "../lib/tree";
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

  it("renders banners", () => {
    renderPath();
    expect(screen.getByText("1 · Fixed")).toBeTruthy();
    expect(screen.getByText("2 · Variable")).toBeTruthy();
  });

  it("shows visible optional label with the (Optional) suffix stripped", () => {
    renderPath();
    const label = screen.getByText("1.2 Advanced");
    expect(label).toBeTruthy();
    expect(screen.queryByText(/Advanced \(Optional\)/)).toBeNull();
    expect(screen.getByText("optional")).toBeTruthy();
    // full label stays in the title attribute
    expect(label.parentElement).toHaveAttribute("title", "§1.2 Advanced (Optional)");
  });

  it("shows ac/total meta for done levels only", () => {
    renderPath();
    expect(screen.getByText("2/2")).toBeTruthy(); // 1.1 done
    expect(screen.queryByText("1/2")).toBeNull(); // 2.1 progress
    expect(screen.queryByText("0/1")).toBeNull(); // todo
  });

  it("shows visible empty suffix", () => {
    const emptyTopic = node("t", "T", [], [
      node("c1", "1. A", [], [node("e1", "§1.1 Nothing", []), node("e2", "§1.2 Other", [prob("z")])]),
    ]);
    const ch = buildChapters(emptyTopic, {}, false);
    renderPath({ chapters: ch, continueId: null, selectedId: "e1" });
    expect(screen.getByText("1.1 Nothing")).toBeTruthy();
    expect(screen.getByText("no problems with this filter")).toBeTruthy();
  });

  describe("progress overlay", () => {
    const overlayD = () =>
      screen.queryByTestId("progress-overlay")?.getAttribute("d") ?? null;

    it("is truncated at the Continue node", () => {
      renderPath();
      const main = layoutPath(chapters, continueId).nodes.filter((n) => !n.side);
      const idx = main.findIndex((n) => n.level.id === continueId);
      expect(overlayD()).toBe(pathThrough(main.slice(0, idx + 1)));
      expect(overlayD()).not.toBe(pathThrough(main));
    });

    it("covers the whole main path when the world is complete", () => {
      const done = buildChapters(topic, { a: "ac", b: "ac", d: "ac", e: "ac", f: "ac" }, false);
      expect(findContinueLevel(done)).toBeNull();
      renderPath({ chapters: done, continueId: null });
      const main = layoutPath(done, null).nodes.filter((n) => !n.side);
      expect(overlayD()).toBe(pathThrough(main));
    });

    it("is absent when there is no Continue level and the world is not complete", () => {
      const none = buildChapters(
        node("t", "T", [], [node("c", "1. A", [], [node("e1", "§1.1 X", []), node("e2", "§1.2 Y", [])])]),
        {},
        false
      );
      expect(flattenLevels(none).every((l) => l.state === "empty")).toBe(true);
      renderPath({ chapters: none, continueId: null, selectedId: "e1" });
      expect(overlayD()).toBeNull();
    });
  });

  describe("overlay animation", () => {
    it("animates while a Continue level exists", () => {
      renderPath();
      expect(screen.getByTestId("progress-overlay").style.animation).toContain("dash");
    });

    it("does not animate when the world is complete", () => {
      const done = buildChapters(topic, { a: "ac", b: "ac", d: "ac", e: "ac", f: "ac" }, false);
      renderPath({ chapters: done, continueId: null });
      expect(screen.getByTestId("progress-overlay").style.animation).toBe("");
    });
  });

  describe("auto-scroll", () => {
    it("scrolls on external selection only, and the own-click guard resets", async () => {
      const spy = vi.fn();
      const orig = Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView = spy;
      try {
        const onSelect = vi.fn();
        const props = { chapters, continueId, poppedIds: new Set<string>(), onSelect };
        const { rerender } = render(<LevelPath {...props} selectedId="l11" />);
        expect(spy).toHaveBeenCalledTimes(1); // mount
        spy.mockClear();
        await userEvent.click(screen.getByRole("button", { name: /^Level 2\.2/ }));
        rerender(<LevelPath {...props} selectedId="l22" />);
        expect(spy).not.toHaveBeenCalled(); // own click
        rerender(<LevelPath {...props} selectedId="l21" />);
        expect(spy).toHaveBeenCalledTimes(1); // external
        rerender(<LevelPath {...props} selectedId="l22" />);
        expect(spy).toHaveBeenCalledTimes(2); // external back to the clicked id
      } finally {
        Element.prototype.scrollIntoView = orig;
      }
    });
  });

  it("pushes the selected ring outside the Continue pulse ring", () => {
    renderPath({ selectedId: continueId });
    const cont = screen.getByRole("button", { name: /continue here/ });
    expect(cont.className).toContain("0_0_0_9px_var(--bg)");
    expect(cont.className).toContain("0_0_0_12px_var(--ink)");
    const plain = screen.getByRole("button", { name: /^Level 1\.1 Basics/ });
    expect(plain.className).not.toContain("0_0_0_12px");
  });

  it("path label name line is width-constrained so it truncates", () => {
    renderPath();
    const name = screen.getByText("1.1 Basics");
    expect(name.className).toContain("max-w-full");
    expect(name.className).toContain("truncate");
    expect(name.closest("[title]")).toHaveAttribute("title", "§1.1 Basics");
  });
});
