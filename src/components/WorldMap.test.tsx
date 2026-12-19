import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MAP_POSITIONS, WorldMap } from "./WorldMap";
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

// "shared" appears in both topics: overall counts it once.
const topics: CategoryNode[] = [
  node("sliding_window", "Sliding Window", [], [
    node("c1", "1. Basics", [prob("a"), prob("b"), prob("shared")]),
  ]),
  node("binary_search", "Binary Search", [], [
    node("c2", "1. Basics", [prob("c"), prob("shared")]),
  ]),
];

function renderMap(
  over: Partial<React.ComponentProps<typeof WorldMap>> = {},
  statuses: Record<string, SolveStatus> = { a: "ac", b: "ac", shared: "ac" }
) {
  const onOpenWorld = vi.fn();
  render(
    <WorldMap
      topics={topics}
      statuses={statuses}
      hidePremium={false}
      currentWorldId={null}
      signedIn={true}
      loading={false}
      onOpenWorld={onOpenWorld}
      {...over}
    />
  );
  return onOpenWorld;
}

describe("WorldMap", () => {
  it("one button per topic with counts", () => {
    renderMap();
    expect(screen.getByRole("navigation", { name: "Worlds" })).toBeTruthy();
    expect(screen.getAllByRole("button")).toHaveLength(2);
    expect(
      screen.getByRole("button", { name: "Sliding Window, 3 of 3 solved, complete" })
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Binary Search, 1 of 2 solved" })
    ).toBeTruthy();
  });

  it("click calls onOpenWorld(id)", async () => {
    const onOpenWorld = renderMap();
    await userEvent.click(screen.getByRole("button", { name: /^Binary Search/ }));
    expect(onOpenWorld).toHaveBeenCalledWith("binary_search");
  });

  it("current world announced", () => {
    renderMap({ currentWorldId: "binary_search" });
    expect(
      screen.getByRole("button", { name: "Binary Search, 1 of 2 solved, current" })
    ).toHaveAttribute("aria-current", "true");
  });

  it("signed out shows sign-in prompt", () => {
    renderMap({ signedIn: false });
    expect(screen.getByText("Sign in to load your progress")).toBeTruthy();
  });

  it("overall uses deduplicated counts", () => {
    renderMap();
    expect(screen.getByText("Overall")).toBeTruthy();
    expect(screen.getByText("3 / 4")).toBeTruthy();
  });

  it("overall uses thousands separators", () => {
    const big = [
      node("t", "Big", [], [
        node("c", "1. All", Array.from({ length: 1234 }, (_, i) => prob(`p${i}`))),
      ]),
    ];
    renderMap({ topics: big }, {});
    expect(screen.getByText("0 / 1,234")).toBeTruthy();
  });

  it("loading shows 12 skeleton badges and no counts", () => {
    renderMap({ topics: [], loading: true });
    expect(screen.getByRole("navigation", { name: "Worlds" })).toHaveAttribute(
      "aria-busy",
      "true"
    );
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(document.querySelectorAll("[data-skeleton]")).toHaveLength(12);
  });

  it("MAP_POSITIONS has 12 entries within 5–95%", () => {
    expect(MAP_POSITIONS).toHaveLength(12);
    for (const [x, y] of MAP_POSITIONS) {
      expect(x).toBeGreaterThanOrEqual(5);
      expect(x).toBeLessThanOrEqual(95);
      expect(y).toBeGreaterThanOrEqual(5);
      expect(y).toBeLessThanOrEqual(95);
    }
  });

  it("badge buttons carry data-world-id", () => {
    renderMap();
    const ids = screen
      .getAllByRole("button")
      .map((b) => b.getAttribute("data-world-id"));
    expect(ids).toEqual(["sliding_window", "binary_search"]);
  });
});
