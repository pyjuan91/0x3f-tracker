import { useCallback, useEffect, useMemo, useState } from "react";
import { ProblemPane } from "./components/ProblemPane";
import { TopBar } from "./components/TopBar";
import { TopicTree } from "./components/TopicTree";
import * as tauriApi from "./lib/tauri";
import { findNodeById, findNodePath } from "./lib/tree";
import type { AuthState, CachedProgress, ProblemSet } from "./types/tracker";

const HIDE_PREMIUM_KEY = "ox3f.hidePremium";

function loadHidePremiumPref(): boolean {
  try {
    return localStorage.getItem(HIDE_PREMIUM_KEY) === "true";
  } catch {
    return false;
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
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [hidePremium, setHidePremium] = useState<boolean>(loadHidePremiumPref);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const handleSync = useCallback(async () => {
    setSyncing(true);
    setSyncError(null);
    try {
      const updated = await tauriApi.syncProgress();
      setProgress(updated);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : String(err));
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let unlistenAuth: (() => void) | null = null;
    let unlistenProgress: (() => void) | null = null;

    async function bootstrap() {
      const [ps, cached, authState] = await Promise.all([
        tauriApi.getProblemset(),
        tauriApi.getCachedProgress(),
        tauriApi.getAuthState(),
      ]);
      if (!active) return;

      setProblemset(ps);
      setProgress(cached);
      setAuth(authState);

      if (ps.topics.length > 0) {
        const firstTopic = ps.topics[0];
        setExpandedIds(new Set([firstTopic.id]));
        const firstSelection = firstTopic.children[0]?.id ?? firstTopic.id;
        setSelectedId(firstSelection);
      }

      unlistenAuth = await tauriApi.onAuthChanged((nextAuth) => {
        if (active) setAuth(nextAuth);
      });
      unlistenProgress = await tauriApi.onProgressUpdated((nextProgress) => {
        if (active) setProgress(nextProgress);
      });

      if (authState.signed_in) {
        void handleSync();
      }
    }

    void bootstrap();
    return () => {
      active = false;
      unlistenAuth?.();
      unlistenProgress?.();
    };
  }, [handleSync]);

  const handleToggleHidePremium = (next: boolean) => {
    setHidePremium(next);
    try {
      localStorage.setItem(HIDE_PREMIUM_KEY, String(next));
    } catch {
      // Ignore storage errors in restricted contexts
    }
  };

  const handleToggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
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

  const selectedNode = useMemo(() => {
    if (!problemset || !selectedId) return null;
    return findNodeById(problemset.topics, selectedId);
  }, [problemset, selectedId]);

  const breadcrumb = useMemo(() => {
    if (!problemset || !selectedId) return [];
    return findNodePath(problemset.topics, selectedId);
  }, [problemset, selectedId]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-50 text-slate-900">
      <TopBar
        auth={auth}
        syncing={syncing}
        syncError={syncError}
        hidePremium={hidePremium}
        onToggleHidePremium={handleToggleHidePremium}
        onSignIn={handleSignIn}
        onImportManual={handleImportManual}
        onSync={handleSync}
        onSignOut={handleSignOut}
        context={{ screen: "map" }}
        onBack={() => {}}
      />

      <div className="flex min-h-0 flex-1">
        <TopicTree
          topics={problemset?.topics ?? []}
          selectedId={selectedId}
          expandedIds={expandedIds}
          statuses={progress.statuses}
          hidePremium={hidePremium}
          onSelect={setSelectedId}
          onToggleExpand={handleToggleExpand}
        />

        <ProblemPane
          selectedNode={selectedNode}
          breadcrumb={breadcrumb}
          statuses={progress.statuses}
          hidePremium={hidePremium}
          onSelectNode={setSelectedId}
          onOpenProblem={handleOpenProblem}
        />
      </div>
    </div>
  );
}
