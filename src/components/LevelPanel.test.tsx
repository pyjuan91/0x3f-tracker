import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LevelPanel } from "./LevelPanel";
import { buildChapters, flattenLevels } from "../lib/tree";
import type { CategoryNode, Problem, SolveStatus } from "../types/tracker";

const prob = (slug: string, premium = false): Problem => ({
  id: slug.toUpperCase(),
  slug,
  title: `Title ${slug}`,
  difficulty: 2,
  score: null,
  is_premium: premium,
});

const node = (
  id: string,
  title: string,
  problems: Problem[] = [],
  children: CategoryNode[] = []
): CategoryNode => ({ id, title, last_update: null, problems, children });

const topic = node("t", "Topic", [], [
  node("c2", "2. Variable", [], [
    node("l21", "§2.1 Longest", [], [
      node("s211", "§2.1.1 Basics", [prob("a")]),
      node("s212", "§2.1.2 Advanced (Optional)", [prob("b", true)]),
    ]),
  ]),
]);

function levelFor(statuses: Record<string, SolveStatus>, hide = false) {
  return flattenLevels(buildChapters(topic, statuses, hide))[0];
}

function renderPanel(
  statuses: Record<string, SolveStatus>,
  hidePremium = false,
  onOpenProblem = vi.fn()
) {
  render(
    <LevelPanel
      level={levelFor(statuses)}
      statuses={statuses}
      hidePremium={hidePremium}
      onOpenProblem={onOpenProblem}
    />
  );
  return onOpenProblem;
}

describe("LevelPanel", () => {
  it("rows carry data-status", () => {
    renderPanel({ a: "ac", b: "notac" });
    const rowA = screen.getByText("Title a").closest("[data-status]");
    const rowB = screen.getByText("Title b").closest("[data-status]");
    expect(rowA).toHaveAttribute("data-status", "ac");
    expect(rowB).toHaveAttribute("data-status", "notac");
    expect(within(rowA as HTMLElement).getByLabelText("Accepted")).toBeTruthy();
    expect(within(rowB as HTMLElement).getByLabelText("Attempted")).toBeTruthy();
    expect(within(rowB as HTMLElement).getByLabelText("Premium")).toBeTruthy();
  });

  // WebKit leaves faded text and border colors on the old theme after a switch.
  it("rows fade only their background", () => {
    renderPanel({});
    const row = screen.getByText("Title a").closest("[data-status]");
    expect(row).toHaveClass("transition-[background-color]");
    expect(row).not.toHaveClass("transition-colors");
  });

  it("todo rows are Unsolved", () => {
    renderPanel({});
    expect(
      screen.getByText("Title a").closest("[data-status]")
    ).toHaveAttribute("data-status", "todo");
    expect(screen.getAllByLabelText("Unsolved")).toHaveLength(2);
  });

  it("clicking title calls onOpenProblem(slug)", async () => {
    const onOpen = renderPanel({});
    await userEvent.click(screen.getByRole("button", { name: /Title a/ }));
    expect(onOpen).toHaveBeenCalledWith("a");
  });

  it("header shows Level 2.1 and 1 of 1 solved for the optional-subsection fixture", () => {
    renderPanel({ a: "ac" });
    expect(screen.getByText("Level 2.1")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Longest" })).toBeTruthy();
    expect(screen.getByText("1 of 1 solved")).toBeTruthy();
    const bar = screen.getByRole("progressbar", { name: "Level progress" });
    expect(bar).toHaveAttribute("aria-valuenow", "100");
  });

  it("optional group heading has optional tag", () => {
    renderPanel({ a: "ac" });
    const h = screen.getByText(/§2\.1\.2 Advanced/).closest("div") as HTMLElement;
    expect(within(h).getByText("optional")).toBeTruthy();
    const basics = screen.getByText(/§2\.1\.1 Basics/).closest("div") as HTMLElement;
    expect(within(basics).queryByText("optional")).toBeNull();
  });

  it("hidePremium removes premium rows and empty level shows the empty text", () => {
    renderPanel({ a: "ac" }, true);
    expect(screen.queryByText("Title b")).toBeNull();
    expect(screen.getByText("Title a")).toBeTruthy();

    const only = node("l", "§1.1 Only", [prob("p", true)]);
    const lvl = flattenLevels(
      buildChapters(node("t2", "T", [], [node("c", "1. C", [], [only])]), {}, false)
    )[0];
    render(
      <LevelPanel level={lvl} statuses={{}} hidePremium onOpenProblem={vi.fn()} />
    );
    expect(screen.getByText("No problems match the current filter.")).toBeTruthy();
  });

  it("group heading shows its own count", () => {
    renderPanel({ a: "ac" });
    const h = screen.getByText(/§2\.1\.1 Basics/).closest("div") as HTMLElement;
    expect(within(h).getByLabelText("1 of 1 solved")).toHaveTextContent("1/1");
    const h2 = screen.getByText(/§2\.1\.2 Advanced/).closest("div") as HTMLElement;
    expect(within(h2).getByLabelText("0 of 1 solved")).toHaveTextContent("0/1");
  });

  it("title button spans the whole row and title is exposed", () => {
    renderPanel({});
    const btn = screen.getByRole("button", { name: /Title a/ });
    expect(btn.className).toContain("after:absolute");
    expect(btn.className).toContain("after:inset-0");
    expect(screen.getByText("Title a")).toHaveAttribute("title", "Title a");
    expect(btn.closest("li")).toHaveClass("relative");
  });

  it("status icons and group counts are role=img; group headings are h3", () => {
    renderPanel({ a: "ac" });
    expect(screen.getByRole("img", { name: "Accepted" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Unsolved" })).toBeTruthy();
    expect(screen.getAllByRole("img", { name: /of \d+ solved/ }).length).toBe(2);
    expect(screen.getByRole("heading", { level: 3, name: /Basics/ })).toBeTruthy();
  });

  it("resets the scroller when the selected level changes", () => {
    const level = levelFor({});
    const props = { statuses: {}, hidePremium: false, onOpenProblem: vi.fn() };
    const { rerender } = render(<LevelPanel level={level} {...props} />);
    const before = screen.getByTestId("level-scroll");
    before.scrollTop = 120;
    rerender(<LevelPanel level={{ ...level, id: "other" }} {...props} />);
    const after = screen.getByTestId("level-scroll");
    expect(after).not.toBe(before);
    expect(after.scrollTop).toBe(0);
  });
});
