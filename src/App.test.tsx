import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  setWindowTheme: vi.fn(async () => {}),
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

const signedOutAuth: AuthState = {
  signed_in: false,
  username: null,
  session_expired: false,
  last_synced_at: null,
};

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

async function openWorld(user: ReturnType<typeof userEvent.setup>) {
  const nav = await screen.findByRole("navigation", { name: "Worlds" });
  await user.click(
    await within(nav).findByRole("button", { name: /^Sliding Window/ })
  );
}

describe("App integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    delete document.documentElement.dataset.theme;
    vi.mocked(tauriApi.getProblemset).mockResolvedValue(mockProblemSet);
    vi.mocked(tauriApi.getCachedProgress).mockResolvedValue(cachedProgress);
    vi.mocked(tauriApi.getAuthState).mockResolvedValue(signedInAuth);
    vi.mocked(tauriApi.syncProgress).mockResolvedValue(cachedProgress);
    vi.mocked(tauriApi.openProblemUrl).mockResolvedValue();
  });

  it("map lists worlds and opening one shows its levels and problem rows", async () => {
    const user = userEvent.setup();
    render(<App />);
    await openWorld(user);

    expect(
      await screen.findByRole("button", { name: /^Level 1 .*Fixed-Length/ })
    ).toBeInTheDocument();
    const rowOf = (t: string) => screen.getByText(t).closest("[data-status]");
    expect(rowOf("Maximum Number of Vowels")).toHaveAttribute("data-status", "ac");
    expect(rowOf("K Radius Subarray Averages")).toHaveAttribute("data-status", "notac");
    expect(rowOf("Find K-Length Substrings")).toHaveAttribute("data-status", "todo");
  });

  it("clicking a problem calls openProblemUrl with its slug", async () => {
    const user = userEvent.setup();
    render(<App />);
    await openWorld(user);

    await user.click(
      await screen.findByRole("button", { name: /Maximum Number of Vowels/i })
    );
    expect(tauriApi.openProblemUrl).toHaveBeenCalledWith("max-vowels");
  });

  it("hide premium inside a world", async () => {
    const user = userEvent.setup();
    render(<App />);
    await openWorld(user);

    expect(await screen.findByText("1 of 3 solved")).toBeInTheDocument();
    expect(screen.getByText("Find K-Length Substrings")).toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: /Hide Premium/i }));
    expect(screen.queryByText("Find K-Length Substrings")).not.toBeInTheDocument();
    expect(screen.getByText("1 of 2 solved")).toBeInTheDocument();
  });

  it("selected level stays selected when Hide Premium empties it", async () => {
    const user = userEvent.setup();
    render(<App />);
    await openWorld(user);

    await user.click(
      await screen.findByRole("button", { name: /^Level 2 .*Premium Only/ })
    );
    expect(screen.getByRole("button", { name: /^Level 2 / })).toHaveAttribute(
      "aria-current",
      "true"
    );
    await user.click(screen.getByRole("checkbox", { name: /Hide Premium/i }));

    expect(screen.getByRole("button", { name: /^Level 2 / })).toHaveAttribute(
      "aria-current",
      "true"
    );
    expect(
      screen.getByText(/No problems match the current filter/i)
    ).toBeInTheDocument();
    expect(screen.getByText((_, el) => el?.tagName === "SPAN" && el.textContent === "★ 0/1 levels")).toBeInTheDocument();
  });

  it("back and escape return to the map", async () => {
    const user = userEvent.setup();
    render(<App />);
    await openWorld(user);
    await screen.findByRole("button", { name: /^Level 1 / });

    await user.click(screen.getByRole("button", { name: /back/i }));
    expect(
      await screen.findByRole("navigation", { name: "Worlds" })
    ).toBeInTheDocument();

    await openWorld(user);
    await screen.findByRole("button", { name: /^Level 1 / });
    await user.keyboard("{Escape}");
    expect(
      await screen.findByRole("navigation", { name: "Worlds" })
    ).toBeInTheDocument();
  });

  it("escape in input does nothing", async () => {
    vi.mocked(tauriApi.getAuthState).mockResolvedValue(signedOutAuth);
    const user = userEvent.setup();
    render(<App />);
    await openWorld(user);
    await screen.findByRole("button", { name: /^Level 1 / });

    await user.click(screen.getByRole("button", { name: /Advanced/i }));
    const input = screen.getByLabelText(/LEETCODE_SESSION/i);
    await user.type(input, "abc");
    await user.keyboard("{Escape}");

    expect(screen.getByLabelText(/LEETCODE_SESSION/i)).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Worlds" })).not.toBeInTheDocument();
  });

  it("stale last world", async () => {
    localStorage.setItem("ox3f.lastWorld", "gone");
    render(<App />);
    const nav = await screen.findByRole("navigation", { name: "Worlds" });
    const btn = await within(nav).findByRole("button", { name: /^Sliding Window/ });
    expect(btn.getAttribute("aria-label")).not.toMatch(/current/);
  });

  it("remembers last world", async () => {
    const user = userEvent.setup();
    render(<App />);
    await openWorld(user);
    await screen.findByRole("button", { name: /^Level 1 / });
    await user.click(screen.getByRole("button", { name: /back/i }));
    const nav = await screen.findByRole("navigation", { name: "Worlds" });
    expect(
      within(nav).getByRole("button", { name: /^Sliding Window.*current/ })
    ).toBeInTheDocument();
  });

  it("allows browsing while unauthenticated and supports Advanced manual cookie import", async () => {
    vi.mocked(tauriApi.getAuthState).mockResolvedValue(signedOutAuth);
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
    expect(await screen.findByText("Sign in to load your progress")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Advanced/i }));
    await user.type(screen.getByLabelText(/LEETCODE_SESSION/i), "my-cookie-value");
    await user.click(screen.getByRole("button", { name: /Save & Sync/i }));

    await waitFor(() => {
      expect(tauriApi.importManualSession).toHaveBeenCalledWith(
        "my-cookie-value",
        undefined
      );
    });
  });

  it("stays signed in and shows the error when sign-out fails", async () => {
    vi.mocked(tauriApi.signOut).mockRejectedValue("failed to delete from keychain");
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole("button", { name: /Sign Out/i }));

    expect(
      await screen.findByText(/failed to delete from keychain/)
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sign Out/i })).toBeInTheDocument();
  });

  it("manual sync pops newly completed level", async () => {
    localStorage.setItem("ox3f.hidePremium", "true");
    const updated: CachedProgress = {
      ...cachedProgress,
      statuses: { "max-vowels": "ac", "k-radius-averages": "ac" },
    };
    vi.mocked(tauriApi.syncProgress)
      .mockResolvedValueOnce(cachedProgress)
      .mockResolvedValueOnce(updated);

    const user = userEvent.setup();
    render(<App />);
    await openWorld(user);
    const level1 = await screen.findByRole("button", { name: /^Level 1 / });
    expect(level1).not.toHaveAttribute("data-popped");

    const sync = screen.getByRole("button", { name: /^Sync$/ });
    await waitFor(() => expect(sync).toBeEnabled());
    await user.click(sync);

    await waitFor(() => {
      const b = screen.getByRole("button", { name: /^Level 1 / });
      expect(b).toHaveAttribute("data-popped", "true");
      expect(b).toHaveAttribute("data-state", "done");
    });
  });

  it("pops even when progress-updated lands before sync resolves", async () => {
    localStorage.setItem("ox3f.hidePremium", "true");
    let listener: ((p: CachedProgress) => void) | undefined;
    vi.mocked(tauriApi.onProgressUpdated).mockImplementation(async (cb) => {
      listener = cb;
      return () => {};
    });
    const updated: CachedProgress = {
      ...cachedProgress,
      statuses: { "max-vowels": "ac", "k-radius-averages": "ac" },
    };
    const d = deferred<CachedProgress>();
    vi.mocked(tauriApi.syncProgress)
      .mockResolvedValueOnce(cachedProgress)
      .mockReturnValueOnce(d.promise);

    const user = userEvent.setup();
    render(<App />);
    await openWorld(user);
    await screen.findByRole("button", { name: /^Level 1 / });
    const sync = screen.getByRole("button", { name: /^Sync$/ });
    await waitFor(() => expect(sync).toBeEnabled());
    await user.click(sync);

    await act(async () => {
      listener!(updated);
    });
    await act(async () => {
      d.resolve(updated);
    });

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /^Level 1 / })).toHaveAttribute(
        "data-popped",
        "true"
      )
    );
  });

  it("no pop on auto-sync", async () => {
    localStorage.setItem("ox3f.hidePremium", "true");
    const d = deferred<CachedProgress>();
    vi.mocked(tauriApi.syncProgress).mockReturnValue(d.promise);
    const user = userEvent.setup();
    render(<App />);
    await openWorld(user);
    const level1 = await screen.findByRole("button", { name: /^Level 1 / });
    expect(level1).toHaveAttribute("data-state", "progress");

    await act(async () => {
      d.resolve({
        ...cachedProgress,
        statuses: { "max-vowels": "ac", "k-radius-averages": "ac" },
      });
    });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /^Level 1 / })).toHaveAttribute(
        "data-state",
        "done"
      )
    );
    expect(screen.getByRole("button", { name: /^Level 1 / })).not.toHaveAttribute(
      "data-popped"
    );
  });

  it("no pop on sign-out", async () => {
    // A second syncProgress call would complete level 1; sign-out must not trigger one.
    vi.mocked(tauriApi.syncProgress)
      .mockResolvedValueOnce(cachedProgress)
      .mockResolvedValue({
        ...cachedProgress,
        statuses: { "max-vowels": "ac", "k-radius-averages": "ac" },
      });
    vi.mocked(tauriApi.signOut).mockResolvedValue();
    const user = userEvent.setup();
    render(<App />);
    await openWorld(user);
    await screen.findByRole("button", { name: /^Level 1 / });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /^Sync$/ })).toBeEnabled()
    );

    await user.click(screen.getByRole("button", { name: /Sign Out/i }));

    expect(await screen.findByText("0 of 3 solved")).toBeInTheDocument();
    expect(tauriApi.syncProgress).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: /^Level 1 / })).not.toHaveAttribute(
      "data-popped"
    );
  });

  it("focus moves to the selected level on open and to the world badge on back/escape", async () => {
    const user = userEvent.setup();
    render(<App />);
    await openWorld(user);
    const level1 = await screen.findByRole("button", { name: /^Level 1 / });
    expect(document.activeElement).toBe(level1);

    await user.click(screen.getByRole("button", { name: /back/i }));
    const badge = await screen.findByRole("button", { name: /^Sliding Window/ });
    expect(document.activeElement).toBe(badge);
    expect(badge).toHaveAttribute("data-world-id", "sliding_window");

    await openWorld(user);
    await screen.findByRole("button", { name: /^Level 1 / });
    await user.keyboard("{Escape}");
    const badge2 = await screen.findByRole("button", { name: /^Sliding Window/ });
    expect(document.activeElement).toBe(badge2);
  });

  it("shows an alert when the problem list fails to load", async () => {
    vi.mocked(tauriApi.getProblemset).mockRejectedValue(new Error("boom"));
    render(<App />);
    expect(
      await screen.findByText(/Couldn't load the problem list/)
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/Restart the app/);
  });

  it("failed sync while a world is open keeps the world, shows the error, no pop", async () => {
    vi.mocked(tauriApi.syncProgress)
      .mockResolvedValueOnce(cachedProgress)
      .mockRejectedValue(new Error("sync exploded"));
    const user = userEvent.setup();
    render(<App />);
    await openWorld(user);
    await screen.findByRole("button", { name: /^Level 1 / });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /^Sync$/ })).toBeEnabled()
    );
    await user.click(screen.getByRole("button", { name: /^Sync$/ }));
    expect(await screen.findByText(/sync exploded/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Level 1 / })).not.toHaveAttribute(
      "data-popped"
    );
    expect(screen.queryByRole("navigation", { name: "Worlds" })).toBeNull();
  });

  it("view transition never leaves two world-hero elements", async () => {
    const seen: number[] = [];
    const count = () =>
      Array.from(document.querySelectorAll<HTMLElement>("*")).filter(
        (el) => el.style.viewTransitionName === "world-hero"
      ).length;
    const stub = vi.fn((cb: () => void) => {
      seen.push(count());
      cb();
      seen.push(count());
      return {
        ready: Promise.resolve(),
        finished: Promise.resolve(),
        updateCallbackDone: Promise.resolve(),
      };
    });
    (document as unknown as { startViewTransition: unknown }).startViewTransition =
      stub;
    try {
      const user = userEvent.setup();
      render(<App />);
      await openWorld(user);
      await screen.findByRole("button", { name: /^Level 1 / });
      await user.click(screen.getByRole("button", { name: /back/i }));
      await screen.findByRole("navigation", { name: "Worlds" });
      await act(async () => {
        await Promise.resolve();
      });
      expect(stub).toHaveBeenCalledTimes(2);
      expect(Math.max(...seen)).toBeLessThanOrEqual(1);
      expect(count()).toBe(0);
    } finally {
      delete (document as unknown as { startViewTransition?: unknown })
        .startViewTransition;
    }
  });
});

describe("theme button", () => {
  const root = document.documentElement;
  const systemDark = (dark: boolean) =>
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: q === "(prefers-color-scheme: dark)" && dark,
    }));
  const themeButton = () => screen.findByRole("button", { name: /^Theme:/ });

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    delete root.dataset.theme;
    vi.mocked(tauriApi.getProblemset).mockResolvedValue(mockProblemSet);
    vi.mocked(tauriApi.getCachedProgress).mockResolvedValue(cachedProgress);
    vi.mocked(tauriApi.getAuthState).mockResolvedValue(signedOutAuth);
    vi.mocked(tauriApi.setWindowTheme).mockResolvedValue();
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    [true, ["light", "dark", undefined]],
    [false, ["dark", "light", undefined]],
  ] as const)("system dark=%s: first click flips the look, third returns to system", async (dark, stops) => {
    systemDark(dark);
    const user = userEvent.setup();
    render(<App />);
    expect(await themeButton()).toHaveAccessibleName("Theme: System");
    expect(root).not.toHaveAttribute("data-theme");
    for (const stop of stops) {
      await user.click(await themeButton());
      expect(root.dataset.theme).toBe(stop);
      expect(localStorage.getItem("ox3f.theme")).toBe(stop ?? null);
      expect(tauriApi.setWindowTheme).toHaveBeenLastCalledWith(stop ?? null);
    }
  });

  it("restores a saved theme, then still reaches both other choices", async () => {
    systemDark(true);
    localStorage.setItem("ox3f.theme", "dark");
    const user = userEvent.setup();
    render(<App />);
    expect(await themeButton()).toHaveAccessibleName("Theme: Dark");
    expect(root.dataset.theme).toBe("dark");
    expect(tauriApi.setWindowTheme).toHaveBeenLastCalledWith("dark");
    await user.click(await themeButton());
    expect(root.dataset.theme).toBe("light");
    await user.click(await themeButton());
    expect(root).not.toHaveAttribute("data-theme");
  });

  it("still changes the page when the native call and storage both fail", async () => {
    systemDark(false);
    vi.mocked(tauriApi.setWindowTheme).mockRejectedValue(new Error("denied"));
    const blocked = () => {
      throw new Error("blocked");
    };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked, removeItem: blocked });
    const user = userEvent.setup();
    render(<App />);
    await user.click(await themeButton());
    expect(root.dataset.theme).toBe("dark");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
