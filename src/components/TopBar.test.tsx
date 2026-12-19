import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { TopBar } from "./TopBar";
import type { AuthState } from "../types/tracker";

const signedOut: AuthState = {
  signed_in: false,
  username: null,
  session_expired: false,
  last_synced_at: null,
};

const now = new Date("2026-12-18T12:00:00Z");

function renderBar(
  overrides: Partial<Parameters<typeof TopBar>[0]> = {}
) {
  const props: Parameters<typeof TopBar>[0] = {
    auth: signedOut,
    syncing: false,
    syncError: null,
    hidePremium: false,
    onToggleHidePremium: vi.fn(),
    themePref: "system",
    onCycleTheme: vi.fn(),
    onSignIn: vi.fn(),
    onImportManual: vi.fn().mockResolvedValue(undefined),
    onSync: vi.fn(),
    onSignOut: vi.fn(),
    context: { screen: "map" },
    onBack: vi.fn(),
    now,
    ...overrides,
  };
  render(<TopBar {...props} />);
  return props;
}

const world = (complete: boolean) =>
  ({
    screen: "world",
    worldNumber: 2,
    worldCount: 12,
    title: "Binary Search",
    stats: { ac: 7, attempted: 2, total: 20, percent: 35, isComplete: complete },
    levelsDone: 3,
    levelsTotal: 8,
    complete,
  }) as const;

describe("TopBar", () => {
  afterEach(() => vi.useRealTimers());

  it("synced label refreshes every minute without a now prop", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-18T12:00:00Z"));
    renderBar({
      now: undefined,
      auth: {
        signed_in: true,
        username: "alice",
        session_expired: false,
        last_synced_at: "2026-12-18T11:55:00Z",
      },
    });
    expect(screen.getByText("· synced 5m ago")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText("· synced 6m ago")).toBeInTheDocument();
  });

  it("map context shows Your Journey", () => {
    renderBar();
    expect(screen.getByText("Your Journey")).toBeInTheDocument();
    expect(screen.queryByLabelText("Back to map")).toBeNull();
  });

  it("world context shows World 2 of 12, counts and Back to map calls onBack", () => {
    const props = renderBar({ context: world(false) });
    expect(screen.getByText("World 2 of 12")).toBeInTheDocument();
    expect(screen.getByText("Binary Search")).toBeInTheDocument();
    expect(screen.getByText("7/20")).toBeInTheDocument();
    expect(screen.getByText((_, el) => el?.tagName === "SPAN" && el.textContent === "★ 3/8 levels")).toBeInTheDocument();
    const bar = screen.getByRole("progressbar", { name: "World progress" });
    expect(bar).toHaveAttribute("aria-valuenow", "35");
    fireEvent.click(screen.getByRole("button", { name: "Back to map" }));
    expect(props.onBack).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("World complete")).toBeNull();
  });

  it("complete shows World complete", () => {
    renderBar({ context: world(true) });
    expect(screen.getByText("World complete")).toBeInTheDocument();
  });

  it("account chip shows synced 5m ago", () => {
    renderBar({
      auth: {
        signed_in: true,
        username: "alice",
        session_expired: false,
        last_synced_at: "2026-12-18T11:55:00Z",
      },
    });
    expect(screen.getByText("alice")).toBeInTheDocument();
    expect(screen.getByText("· synced 5m ago")).toBeInTheDocument();
  });

  it("signed-out shows Sign in to LeetCode and Advanced opens the form", () => {
    renderBar();
    expect(
      screen.getByRole("button", { name: "Sign in to LeetCode" })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Advanced" }));
    expect(screen.getByLabelText("LEETCODE_SESSION")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save & Sync" })).toBeInTheDocument();
  });

  it("world title truncates and exposes the full title", () => {
    renderBar({ context: { ...world(false), title: "A Very Long World Title" } });
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1).toHaveClass("truncate");
    expect(h1).toHaveAttribute("title", "A Very Long World Title");
  });

  it("long username truncates and exposes the full name", () => {
    renderBar({ auth: { ...signedOut, signed_in: true, username: "averylongusername" } });
    const name = screen.getByText("averylongusername");
    expect(name).toHaveClass("truncate");
    expect(name).toHaveAttribute("title", "averylongusername");
  });

  it("announces sync errors and expired sessions", () => {
    renderBar({
      syncError: "boom",
      auth: { ...signedOut, session_expired: true },
    });
    expect(screen.getByRole("alert")).toHaveTextContent("boom");
    expect(screen.getByRole("status")).toHaveTextContent(/session expired/i);
  });

  it.each([
    ["system", "Theme: System"],
    ["light", "Theme: Light"],
    ["dark", "Theme: Dark"],
  ] as const)("theme button names the %s choice and cycles on click", (themePref, name) => {
    const props = renderBar({ themePref });
    const button = screen.getByRole("button", { name });
    expect(button).toHaveAttribute("title", name);
    fireEvent.click(button);
    expect(props.onCycleTheme).toHaveBeenCalledTimes(1);
  });
});
