import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { flushSync } from "react-dom";
import { LevelPanel } from "./components/LevelPanel";
import { LevelPath } from "./components/LevelPath";
import { TopBar } from "./components/TopBar";
import { WorldMap } from "./components/WorldMap";
import * as tauriApi from "./lib/tauri";
import { PATH_WIDTH } from "./lib/pathLayout";
import { getWorldStyle, worldColorVars } from "./lib/theme";
import {
  applyThemePref,
  loadThemePref,
  nextThemePref,
  saveThemePref,
  type ThemePref,
} from "./lib/themePref";
import {
  buildChapters,
  computeNodeStats,
  findContinueLevel,
  flattenLevels,
  isWorldComplete,
} from "./lib/tree";
import type {
  AuthState,
  CachedProgress,
  CategoryNode,
  ProblemSet,
  SolveStatus,
} from "./types/tracker";

const HIDE_PREMIUM_KEY = "ox3f.hidePremium";
const LAST_WORLD_KEY = "ox3f.lastWorld";
const POP_MS = 1200;

type View =
  | { screen: "map" }
  | { screen: "world"; topicId: string; levelId: string };

function loadHidePremiumPref(): boolean {
  try {
    return localStorage.getItem(HIDE_PREMIUM_KEY) === "true";
  } catch {
    return false;
  }
}

function loadLastWorld(): string | null {
  try {
    return localStorage.getItem(LAST_WORLD_KEY);
  } catch {
    return null;
  }
}

function levelStates(
  topic: CategoryNode,
  statuses: Record<string, SolveStatus>,
  hidePremium: boolean
): Map<string, string> {
  const map = new Map<string, string>();
  for (const l of flattenLevels(buildChapters(topic, statuses, hidePremium))) {
    map.set(l.id, l.state);
  }
  return map;
}

const HERO = "world-hero";

function findBadge(id: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>("[data-world-id]")) {
    if (el.dataset.worldId === id) return el;
  }
  return null;
}

interface HeroOptions {
  /** Badge that carries the name in the old snapshot (opening a world). */
  before?: HTMLElement | null;
  clearOnApply?: boolean;
  /** World id whose badge receives the name in the new snapshot (going back). */
  afterId?: string | null;
}

function focusSelectedLevel() {
  document
    .querySelector<HTMLElement>('[aria-label="Level path"] button[aria-current="true"]')
    ?.focus({ preventScroll: true });
}

function withViewTransition(
  apply: () => void,
  hero: HeroOptions = {},
  after?: () => void
) {
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (document.startViewTransition && !reduced) {
    const { before, clearOnApply, afterId } = hero;
    if (before) before.style.viewTransitionName = HERO;
    let target: HTMLElement | null = null;
    const transition = document.startViewTransition(() => {
      if (before && clearOnApply) before.style.viewTransitionName = "";
      flushSync(apply);
      if (afterId) {
        target = findBadge(afterId);
        if (target) target.style.viewTransitionName = HERO;
      }
      after?.();
    });
    const cleanup = () => {
      if (before) before.style.viewTransitionName = "";
      if (target) target.style.viewTransitionName = "";
    };
    transition.ready.catch(() => {});
    transition.finished.then(cleanup, cleanup);
  } else {
    flushSync(apply);
    after?.();
  }
}

export default function App() {
  const [problemset, setProblemset] = useState<ProblemSet | null>(null);
  const [progress, setProgress] = useState<CachedProgress>({
    username: null,
    last_synced_at: null,
    statuses: {},
  });
  const [auth, setAuth] = useState<AuthState>({
    signed_in: false,
    username: null,
    session_expired: false,
    last_synced_at: null,
  });
  const [view, setView] = useState<View>({ screen: "map" });
  const [lastWorld, setLastWorld] = useState<string | null>(loadLastWorld);
  const [poppedIds, setPoppedIds] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const [hidePremium, setHidePremium] = useState<boolean>(loadHidePremiumPref);
  const [themePref, setThemePref] = useState<ThemePref>(loadThemePref);
  const firstThemeStop = useRef<"light" | "dark">(
    themePref === "system" ? "light" : themePref
  );
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const latest = useRef({ view, hidePremium, problemset, progress });
  useLayoutEffect(() => {
    latest.current = { view, hidePremium, problemset, progress };
  });
  const mounted = useRef(true);
  const popTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (popTimer.current) clearTimeout(popTimer.current);
    };
  }, []);

  useLayoutEffect(() => {
    applyThemePref(themePref);
    // Only the title bar depends on this call; the page is already themed.
    tauriApi
      .setWindowTheme(themePref === "system" ? null : themePref)
      .catch(() => {});
  }, [themePref]);

  const runSync = useCallback(async (manual: boolean) => {
    setSyncing(true);
    setSyncError(null);
    // Snapshot statuses before awaiting: the progress-updated event can land first.
    const prevStatuses = latest.current.progress.statuses;
    try {
      const updated = await tauriApi.syncProgress();
      if (!mounted.current) return;
      if (manual) {
        const { view: v, hidePremium: hp, problemset: ps } = latest.current;
        const topic =
          v.screen === "world"
            ? ps?.topics.find((t) => t.id === v.topicId)
            : undefined;
        if (topic) {
          const before = levelStates(topic, prevStatuses, hp);
          const after = levelStates(topic, updated.statuses, hp);
          const popped = new Set<string>();
          for (const [id, state] of after) {
            if (state === "done" && before.get(id) !== "done") popped.add(id);
          }
          if (popTimer.current) clearTimeout(popTimer.current);
          setPoppedIds(popped);
          if (popped.size > 0) {
            popTimer.current = setTimeout(() => {
              setPoppedIds(new Set());
              popTimer.current = null;
            }, POP_MS);
          }
        }
      }
      setProgress(updated);
    } catch (err) {
      if (mounted.current) {
        setSyncError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (mounted.current) setSyncing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let unlistenAuth: (() => void) | null = null;
    let unlistenProgress: (() => void) | null = null;

    async function bootstrap() {
      let ps: ProblemSet, cached: CachedProgress, authState: AuthState;
      try {
        [ps, cached, authState] = await Promise.all([
          tauriApi.getProblemset(),
          tauriApi.getCachedProgress(),
          tauriApi.getAuthState(),
        ]);
      } catch {
        if (active) {
          setLoadFailed(true);
          setLoaded(true);
        }
        return;
      }
      if (!active) return;

      setProblemset(ps);
      setProgress(cached);
      setAuth(authState);
      setLoaded(true);

      unlistenAuth = await tauriApi.onAuthChanged((nextAuth) => {
        if (active) setAuth(nextAuth);
      });
      unlistenProgress = await tauriApi.onProgressUpdated((nextProgress) => {
        if (active) setProgress(nextProgress);
      });

      if (authState.signed_in) {
        void runSync(false);
      }
    }

    void bootstrap();
    return () => {
      active = false;
      unlistenAuth?.();
      unlistenProgress?.();
    };
  }, [runSync]);

  const inWorld = view.screen === "world";
  useEffect(() => {
    if (!inWorld) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const t = e.target;
      if (
        t instanceof Element &&
        t.closest("input, textarea, select, [contenteditable]")
      ) {
        return;
      }
      const cur = latest.current.view;
      const id = cur.screen === "world" ? cur.topicId : null;
      withViewTransition(
        () => setView({ screen: "map" }),
        { afterId: id },
        () => {
          if (id) findBadge(id)?.focus({ preventScroll: true });
        }
      );
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inWorld]);

  const handleToggleHidePremium = (next: boolean) => {
    setHidePremium(next);
    try {
      localStorage.setItem(HIDE_PREMIUM_KEY, String(next));
    } catch {
      // Ignore storage errors in restricted contexts
    }
  };

  const handleCycleTheme = () => {
    if (themePref === "system") {
      // Valid only here: once setWindowTheme overrides it, macOS reports the
      // chosen theme instead of the system's.
      const dark = window.matchMedia?.("(prefers-color-scheme: dark)")?.matches;
      firstThemeStop.current = dark ? "light" : "dark";
    }
    const next = nextThemePref(themePref, firstThemeStop.current);
    saveThemePref(next);
    setThemePref(next);
  };

  const handleSignIn = async () => {
    setSyncError(null);
    try {
      await tauriApi.startLogin();
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleImportManual = async (session: string, csrf?: string) => {
    const nextAuth = await tauriApi.importManualSession(session, csrf);
    setAuth(nextAuth);
    const updated = await tauriApi.getCachedProgress();
    setProgress(updated);
  };

  const handleSignOut = async () => {
    setSyncError(null);
    try {
      await tauriApi.signOut();
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : String(err));
      return;
    }
    setAuth({
      signed_in: false,
      username: null,
      session_expired: false,
      last_synced_at: null,
    });
    setProgress({ username: null, last_synced_at: null, statuses: {} });
  };

  const handleOpenProblem = (slug: string) => {
    void tauriApi.openProblemUrl(slug);
  };

  const topics = useMemo(() => problemset?.topics ?? [], [problemset]);
  const currentWorldId =
    lastWorld && topics.some((t) => t.id === lastWorld) ? lastWorld : null;

  const handleOpenWorld = (topicId: string) => {
    const topic = topics.find((t) => t.id === topicId);
    if (!topic) return;
    const chapters = buildChapters(topic, progress.statuses, hidePremium);
    const levelId =
      findContinueLevel(chapters)?.id ?? flattenLevels(chapters)[0]?.id ?? "";
    try {
      localStorage.setItem(LAST_WORLD_KEY, topicId);
    } catch {
      // Ignore storage errors in restricted contexts
    }
    const badge = findBadge(topicId);
    withViewTransition(
      () => {
        setLastWorld(topicId);
        setView({ screen: "world", topicId, levelId });
      },
      { before: badge, clearOnApply: true },
      focusSelectedLevel
    );
  };

  const handleBack = () => {
    const id = latest.current.view.screen === "world" ? latest.current.view.topicId : null;
    withViewTransition(
      () => setView({ screen: "map" }),
      { afterId: id },
      () => {
        if (id) findBadge(id)?.focus({ preventScroll: true });
      }
    );
  };

  const world = useMemo(() => {
    if (view.screen !== "world") return null;
    const index = topics.findIndex((t) => t.id === view.topicId);
    if (index < 0) return null;
    const topic = topics[index];
    const chapters = buildChapters(topic, progress.statuses, hidePremium);
    const levels = flattenLevels(chapters);
    const cont = findContinueLevel(chapters);
    const level =
      levels.find((l) => l.id === view.levelId) ?? cont ?? levels[0] ?? null;
    const required = levels.filter((l) => !l.optional && l.state !== "empty");
    return {
      index,
      topic,
      chapters,
      cont,
      level,
      stats: computeNodeStats(topic, progress.statuses, hidePremium),
      levelsTotal: required.length,
      levelsDone: required.filter((l) => l.state === "done").length,
      complete: isWorldComplete(chapters),
      style: getWorldStyle(topic.id, topic.title),
    };
  }, [view, topics, progress.statuses, hidePremium]);

  const selectLevel = (levelId: string) =>
    setView((v) => (v.screen === "world" ? { ...v, levelId } : v));

  return (
    <div
      className={`flex h-screen flex-col overflow-hidden bg-(--bg) text-(--ink)${
        world ? " world" : ""
      }`}
      style={
        world ? (worldColorVars(world.style) as CSSProperties) : undefined
      }
    >
      <TopBar
        auth={auth}
        syncing={syncing}
        syncError={syncError}
        hidePremium={hidePremium}
        onToggleHidePremium={handleToggleHidePremium}
        themePref={themePref}
        onCycleTheme={handleCycleTheme}
        onSignIn={handleSignIn}
        onImportManual={handleImportManual}
        onSync={() => void runSync(true)}
        onSignOut={handleSignOut}
        context={
          world
            ? {
                screen: "world",
                worldNumber: world.index + 1,
                worldCount: topics.length,
                title: world.topic.title,
                stats: world.stats,
                levelsDone: world.levelsDone,
                levelsTotal: world.levelsTotal,
                complete: world.complete,
              }
            : { screen: "map" }
        }
        onBack={handleBack}
      />

      {world ? (
        <div
          className="world flex min-h-0 flex-1"
          style={
            {
              ...worldColorVars(world.style),
              viewTransitionName: "world-hero",
            } as CSSProperties
          }
        >
          <div
            className="min-h-0 shrink-0"
            style={{ width: PATH_WIDTH }}
          >
            {world.level && (
              <LevelPath
                chapters={world.chapters}
                continueId={world.cont?.id ?? null}
                selectedId={world.level.id}
                poppedIds={poppedIds}
                onSelect={selectLevel}
              />
            )}
          </div>
          {world.level && (
            <LevelPanel
              level={world.level}
              statuses={progress.statuses}
              hidePremium={hidePremium}
              onOpenProblem={handleOpenProblem}
            />
          )}
        </div>
      ) : loadFailed ? (
        <p
          role="alert"
          className="flex-1 p-8 text-center text-sm text-(--mute)"
        >
          Couldn't load the problem list. Restart the app to try again.
        </p>
      ) : (
        <WorldMap
          topics={topics}
          statuses={progress.statuses}
          hidePremium={hidePremium}
          currentWorldId={currentWorldId}
          signedIn={auth.signed_in}
          loading={!loaded}
          onOpenWorld={handleOpenWorld}
        />
      )}
    </div>
  );
}
