import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import type { AuthState, CachedProgress, ProblemSet } from "./types/tracker";
import * as tauriApi from "./lib/tauri";

vi.mock("./lib/tauri", () => ({
  getProblemset: vi.fn(),
  getCachedProgress: vi.fn(),
  getAuthState: vi.fn(),
  startLogin: vi.fn(),
  importManualSession: vi.fn(),
  signOut: vi.fn(),
  syncProgress: vi.fn(),
  openProblemUrl: vi.fn(),
  onAuthChanged: vi.fn(async () => () => {}),
  onProgressUpdated: vi.fn(async () => () => {}),
}));

const mockProblemSet: ProblemSet = {
  generated_at: "2026-12-17T00:00:00Z",
  topics: [
    {
      id: "sliding_window",
      title: "Sliding Window",
      last_update: "2026-11-15",
      problems: [],
      children: [
        {
          id: "sliding_window/s1",
          title: "1. Fixed-Length",
          last_update: null,
          problems: [
            {
              id: "1456",
              slug: "max-vowels",
              title: "Maximum Number of Vowels",
              difficulty: 2,
              score: 1263,
              is_premium: false,
            },
            {
              id: "1100",
              slug: "k-length-substrings",
              title: "Find K-Length Substrings",
              difficulty: 2,
              score: null,
              is_premium: true,
            },
            {
              id: "2090",
              slug: "k-radius-averages",
              title: "K Radius Subarray Averages",
              difficulty: 2,
              score: 1358,
              is_premium: false,
            },
          ],
          children: [],
        },
        {
          id: "sliding_window/premium-only",
          title: "2. Premium Only",
          last_update: null,
          problems: [
            {
              id: "159",
              slug: "longest-two-distinct",
              title: "Longest Substring with Two Distinct",
              difficulty: 2,
              score: null,
              is_premium: true,
            },
          ],
          children: [],
        },
      ],
    },
  ],
};

const signedInAuth: AuthState = {
  signed_in: true,
  username: "alice",
  session_expired: false,
  last_synced_at: "2026-12-17T08:00:00Z",
};

const cachedProgress: CachedProgress = {
  username: "alice",
  last_synced_at: "2026-12-17T08:00:00Z",
  statuses: {
    "max-vowels": "ac",
    "k-radius-averages": "notac",
  },
};

describe("App integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(tauriApi.getProblemset).mockResolvedValue(mockProblemSet);
    vi.mocked(tauriApi.getCachedProgress).mockResolvedValue(cachedProgress);
    vi.mocked(tauriApi.getAuthState).mockResolvedValue(signedInAuth);
    vi.mocked(tauriApi.syncProgress).mockResolvedValue(cachedProgress);
    vi.mocked(tauriApi.openProblemUrl).mockResolvedValue();
  });

  it("renders topic tree and displays AC/attempted/todo problem rows", async () => {
    const user = userEvent.setup();
    render(<App />);

    const sidebar = await screen.findByRole("navigation", {
      name: "Problem topics",
    });
    const sectionBtn = await within(sidebar).findByRole("button", {
      name: /1\. Fixed-Length/i,
    });
    await user.click(sectionBtn);

    const acRow = screen
      .getByText("Maximum Number of Vowels")
      .closest("[data-status]");
    expect(acRow).toHaveAttribute("data-status", "ac");

    const attemptedRow = screen
      .getByText("K Radius Subarray Averages")
      .closest("[data-status]");
    expect(attemptedRow).toHaveAttribute("data-status", "notac");

    const todoRow = screen
      .getByText("Find K-Length Substrings")
      .closest("[data-status]");
    expect(todoRow).toHaveAttribute("data-status", "todo");
  });

  it("clicking a problem calls openProblemUrl with its slug", async () => {
    const user = userEvent.setup();
    render(<App />);

    const problemBtn = await screen.findByRole("button", {
      name: /Maximum Number of Vowels/i,
    });
    await user.click(problemBtn);

    expect(tauriApi.openProblemUrl).toHaveBeenCalledWith("max-vowels");
  });

  it("toggling Hide Premium hides premium problems and updates AC/Total counts", async () => {
    const user = userEvent.setup();
    render(<App />);

    const sidebar = await screen.findByRole("navigation", {
      name: "Problem topics",
    });
    const sectionBtn = await within(sidebar).findByRole("button", {
      name: /1\. Fixed-Length/i,
    });
    await user.click(sectionBtn);
    expect(screen.getByText("Find K-Length Substrings")).toBeInTheDocument();
    expect(screen.getByText(/1 \/ 3 AC/)).toBeInTheDocument();

    const toggle = screen.getByRole("checkbox", { name: /Hide Premium/i });
    await user.click(toggle);

    expect(
      screen.queryByText("Find K-Length Substrings")
    ).not.toBeInTheDocument();
    expect(screen.getByText(/1 \/ 2 AC/)).toBeInTheDocument();
  });

  it("renders clean empty state when all problems in section are premium and Hide Premium is ON", async () => {
    const user = userEvent.setup();
    render(<App />);

    const premiumSection = await screen.findByRole("button", {
      name: /2\. Premium Only/i,
    });
    await user.click(premiumSection);

    const toggle = screen.getByRole("checkbox", { name: /Hide Premium/i });
    await user.click(toggle);

    expect(
      screen.getByText(/No problems match the current filter/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/0 \/ 0 AC/)).toBeInTheDocument();
  });

  it("allows browsing while unauthenticated and supports Advanced manual cookie import", async () => {
    vi.mocked(tauriApi.getAuthState).mockResolvedValue({
      signed_in: false,
      username: null,
      session_expired: false,
      last_synced_at: null,
    });
    vi.mocked(tauriApi.getCachedProgress).mockResolvedValue({
      username: null,
      last_synced_at: null,
      statuses: {},
    });
    vi.mocked(tauriApi.importManualSession).mockResolvedValue(signedInAuth);

    const user = userEvent.setup();
    render(<App />);

    expect(
      await screen.findByRole("button", { name: /Sign in to LeetCode/i })
    ).toBeInTheDocument();
    const sidebar = screen.getByRole("navigation", { name: "Problem topics" });
    expect(within(sidebar).getByText("Sliding Window")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Advanced/i }));
    await user.type(
      screen.getByLabelText(/LEETCODE_SESSION/i),
      "my-cookie-value"
    );
    await user.click(screen.getByRole("button", { name: /Save & Sync/i }));

    await waitFor(() => {
      expect(tauriApi.importManualSession).toHaveBeenCalledWith(
        "my-cookie-value",
        undefined
      );
    });
  });

  it("stays signed in and shows the error when sign-out fails", async () => {
    vi.mocked(tauriApi.signOut).mockRejectedValue(
      "failed to delete from keychain"
    );
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole("button", { name: /Sign Out/i }));

    expect(
      await screen.findByText(/failed to delete from keychain/)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Sign Out/i })
    ).toBeInTheDocument();
  });

  it("clicking Sync invokes syncProgress and updates UI status", async () => {
    const updated: CachedProgress = {
      ...cachedProgress,
      statuses: {
        "max-vowels": "ac",
        "k-radius-averages": "ac",
      },
    };
    vi.mocked(tauriApi.syncProgress)
      .mockResolvedValueOnce(cachedProgress) // auto-sync on mount
      .mockResolvedValueOnce(updated); // manual sync click

    const user = userEvent.setup();
    render(<App />);

    const syncBtn = await screen.findByRole("button", { name: /Sync/i });
    await user.click(syncBtn);

    await waitFor(() => {
      const row = screen
        .getByText("K Radius Subarray Averages")
        .closest("[data-status]");
      expect(row).toHaveAttribute("data-status", "ac");
    });
  });
});
