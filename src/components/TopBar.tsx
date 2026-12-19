import { useEffect, useState, type FormEvent } from "react";
import {
  KeyRound,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  RefreshCw,
  Sun,
  X,
} from "lucide-react";
import type { AuthState } from "../types/tracker";
import type { ThemePref } from "../lib/themePref";
import type { NodeStats } from "../lib/tree";
import { formatRelative } from "../lib/time";

interface TopBarProps {
  auth: AuthState;
  syncing: boolean;
  syncError: string | null;
  hidePremium: boolean;
  onToggleHidePremium: (next: boolean) => void;
  themePref: ThemePref;
  onCycleTheme: () => void;
  onSignIn: () => void;
  onImportManual: (session: string, csrf?: string) => Promise<void>;
  onSync: () => void;
  onSignOut: () => void;
  context:
    | { screen: "map" }
    | {
        screen: "world";
        worldNumber: number;
        worldCount: number;
        title: string;
        stats: NodeStats;
        levelsDone: number;
        levelsTotal: number;
        complete: boolean;
      };
  onBack: () => void;
  now?: Date;
}

const FOCUS =
  "outline-(--wc,var(--ink)) focus-visible:outline-2 focus-visible:outline-offset-2";
const BTN = `inline-flex items-center gap-1.5 rounded-md border border-(--line) bg-(--panel) px-2.5 py-1.5 text-xs font-medium text-(--ink) hover:bg-(--track) ${FOCUS}`;

const THEME_BUTTON = {
  system: { Icon: Monitor, label: "Theme: System" },
  light: { Icon: Sun, label: "Theme: Light" },
  dark: { Icon: Moon, label: "Theme: Dark" },
} as const;

export function TopBar({
  auth,
  syncing,
  syncError,
  hidePremium,
  onToggleHidePremium,
  themePref,
  onCycleTheme,
  onSignIn,
  onImportManual,
  onSync,
  onSignOut,
  context,
  onBack,
  now,
}: TopBarProps) {
  const [tick, setTick] = useState(() => new Date());
  useEffect(() => {
    if (now) return;
    const id = setInterval(() => setTick(new Date()), 60_000);
    return () => clearInterval(id);
  }, [now]);
  const [showManual, setShowManual] = useState(false);
  const [sessionInput, setSessionInput] = useState("");
  const [csrfInput, setCsrfInput] = useState("");
  const [manualError, setManualError] = useState<string | null>(null);
  const [submittingManual, setSubmittingManual] = useState(false);

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedSession = sessionInput.trim();
    if (!trimmedSession) {
      setManualError("LEETCODE_SESSION is required.");
      return;
    }
    setManualError(null);
    setSubmittingManual(true);
    try {
      await onImportManual(
        trimmedSession,
        csrfInput.trim() ? csrfInput.trim() : undefined
      );
      setSessionInput("");
      setCsrfInput("");
      setShowManual(false);
    } catch (err) {
      setManualError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmittingManual(false);
    }
  };

  const { Icon: ThemeIcon, label: themeLabel } = THEME_BUTTON[themePref];

  return (
    <header className="border-b border-(--line) bg-(--panel) px-4 py-2.5 text-(--ink)">
      <div className="flex flex-nowrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {context.screen === "map" ? (
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-(--mute)">
                0x3f
              </div>
              <h1 className="text-base font-semibold tracking-tight">
                Your Journey
              </h1>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={onBack}
                aria-label="Back to map"
                className={`${BTN} shrink-0 whitespace-nowrap`}
              >
                ← Map
              </button>
              <div className="min-w-0">
                <div className="text-xs font-semibold uppercase tracking-wide whitespace-nowrap text-(--mute)">
                  {`World ${context.worldNumber} of ${context.worldCount}`}
                </div>
                <h1
                  title={context.title}
                  className="max-w-60 min-w-24 truncate text-base font-semibold tracking-tight"
                >
                  {context.title}
                </h1>
              </div>
              <div className="flex items-center gap-2 max-[1140px]:hidden min-w-20">
                <div
                  role="progressbar"
                  aria-label="World progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={context.stats.percent}
                  className="h-2 min-w-20 flex-1 overflow-hidden rounded-full bg-(--track)"
                >
                  <div
                    className="bar-fill h-full rounded-full bg-(--wc,var(--ok))"
                    style={{ width: `${context.stats.percent}%` }}
                  />
                </div>
              </div>
              <span className="shrink-0 text-xs font-medium whitespace-nowrap tabular-nums text-(--mute)">
                {`${context.stats.ac}/${context.stats.total}`}
              </span>
              {/* Narrow windows: "World complete" already says every level is done. */}
              <span
                className={`shrink-0 text-xs font-medium whitespace-nowrap tabular-nums text-(--mute) ${
                  context.complete ? "max-[1240px]:hidden" : ""
                }`}
              >
                {`★ ${context.levelsDone}/${context.levelsTotal}`}
                <span className="max-[1140px]:hidden">{" levels"}</span>
              </span>
              {context.complete && (
                <span className="shrink-0 rounded-md bg-(--ok) px-2 py-0.5 whitespace-nowrap text-xs font-semibold text-(--on-ok)">
                  World complete
                </span>
              )}
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={onCycleTheme}
            aria-label={themeLabel}
            title={themeLabel}
            className={BTN}
          >
            <ThemeIcon className="h-4 w-4" />
          </button>
          <label
            className={`inline-flex cursor-pointer items-center gap-2 rounded-md border border-(--line) bg-(--panel) px-2.5 py-1 text-xs font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--wc,var(--ink)) hover:bg-(--track)`}
          >
            <input
              type="checkbox"
              checked={hidePremium}
              onChange={(e) => onToggleHidePremium(e.target.checked)}
              className={`h-3.5 w-3.5 accent-(--ok) ${FOCUS}`}
            />
            Hide Premium
          </label>

          {auth.signed_in ? (
            <div className="flex items-center gap-2">
              <span className="inline-flex rounded-md border border-(--line) bg-(--bg) px-2.5 py-1 text-xs font-medium whitespace-nowrap tabular-nums">
                <span
                  title={auth.username ?? undefined}
                  className="max-w-40 truncate max-[1140px]:max-w-16"
                >
                  {auth.username ?? "Signed in"}
                </span>
                <span className="whitespace-pre text-(--mute) max-[1140px]:hidden">
                  {` · synced ${formatRelative(auth.last_synced_at, now ?? tick)}`}
                </span>
              </span>
              <button
                type="button"
                onClick={onSync}
                disabled={syncing}
                className={`${BTN} disabled:opacity-50`}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`}
                />
                {syncing ? "Syncing..." : "Sync"}
              </button>
              <button type="button" onClick={onSignOut} className={BTN}>
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onSignIn}
                className={`inline-flex items-center gap-1.5 rounded-md bg-(--ok) px-3 py-1.5 text-xs font-semibold text-(--on-ok) hover:opacity-90 ${FOCUS}`}
              >
                <LogIn className="h-3.5 w-3.5" />
                {auth.session_expired ? "Sign in again" : "Sign in to LeetCode"}
              </button>
              <button
                type="button"
                onClick={() => setShowManual((v) => !v)}
                className={BTN}
              >
                <KeyRound className="h-3.5 w-3.5" />
                Advanced
              </button>
            </div>
          )}
        </div>
      </div>

      {auth.session_expired && (
        <div
          role="status"
          className="mt-2 rounded-md border border-(--warn) bg-[color-mix(in_srgb,var(--warn)_14%,var(--panel))] px-3 py-1.5 text-xs text-(--ink)">
          Your LeetCode session expired. Showing cached progress — sign in again
          to refresh.
        </div>
      )}

      {syncError && (
        <div
          role="alert"
          className="mt-2 rounded-md border border-(--hard) bg-[color-mix(in_srgb,var(--hard)_14%,var(--panel))] px-3 py-1.5 text-xs text-(--ink)">
          {syncError}
        </div>
      )}

      {showManual && !auth.signed_in && (
        <form
          onSubmit={handleManualSubmit}
          className="mt-3 rounded-lg border border-(--line) bg-(--bg) p-3"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold">
              Advanced: Manual Session Cookie Import
            </span>
            <button
              type="button"
              onClick={() => setShowManual(false)}
              aria-label="Close manual cookie form"
              className={`rounded text-(--mute) hover:text-(--ink) ${FOCUS}`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block text-xs text-(--mute)">
              LEETCODE_SESSION
              <input
                type="password"
                value={sessionInput}
                onChange={(e) => setSessionInput(e.target.value)}
                placeholder="Paste LEETCODE_SESSION cookie"
                className={`mt-1 w-full rounded border border-(--line) bg-(--panel) px-2 py-1 text-xs text-(--ink) ${FOCUS}`}
              />
            </label>
            <label className="block text-xs text-(--mute)">
              csrftoken (optional)
              <input
                type="password"
                value={csrfInput}
                onChange={(e) => setCsrfInput(e.target.value)}
                placeholder="Optional csrftoken cookie"
                className={`mt-1 w-full rounded border border-(--line) bg-(--panel) px-2 py-1 text-xs text-(--ink) ${FOCUS}`}
              />
            </label>
          </div>
          {manualError && (
            <p className="mt-2 text-xs font-medium text-(--hard)">
              {manualError}
            </p>
          )}
          <div className="mt-2.5 flex justify-end">
            <button
              type="submit"
              disabled={submittingManual}
              className={`rounded-md bg-(--ink) px-3 py-1 text-xs font-medium text-(--panel) hover:opacity-90 disabled:opacity-50 ${FOCUS}`}
            >
              {submittingManual ? "Verifying..." : "Save & Sync"}
            </button>
          </div>
        </form>
      )}
    </header>
  );
}
