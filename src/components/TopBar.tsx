import { useState, type FormEvent } from "react";
import { KeyRound, LogIn, LogOut, RefreshCw, X } from "lucide-react";
import type { AuthState } from "../types/tracker";

interface TopBarProps {
  auth: AuthState;
  syncing: boolean;
  syncError: string | null;
  hidePremium: boolean;
  onToggleHidePremium: (next: boolean) => void;
  onSignIn: () => void;
  onImportManual: (session: string, csrf?: string) => Promise<void>;
  onSync: () => void;
  onSignOut: () => void;
}

export function TopBar({
  auth,
  syncing,
  syncError,
  hidePremium,
  onToggleHidePremium,
  onSignIn,
  onImportManual,
  onSync,
  onSignOut,
}: TopBarProps) {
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

  return (
    <header className="border-b border-slate-200 bg-white px-4 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-emerald-600 text-xs font-bold text-white">
            0x3f
          </span>
          <h1 className="text-base font-semibold tracking-tight text-slate-900">
            0x3f LeetCode Tracker
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100">
            <input
              type="checkbox"
              checked={hidePremium}
              onChange={(e) => onToggleHidePremium(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            Hide Premium
          </label>

          {auth.signed_in ? (
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
                {auth.username ?? "Signed in"}
              </span>
              <button
                type="button"
                onClick={onSync}
                disabled={syncing}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`}
                />
                {syncing ? "Syncing..." : "Sync"}
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
              >
                <LogIn className="h-3.5 w-3.5" />
                {auth.session_expired
                  ? "Sign in again"
                  : "Sign in to LeetCode"}
              </button>
              <button
                type="button"
                onClick={() => setShowManual((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Advanced
              </button>
            </div>
          )}
        </div>
      </div>

      {auth.session_expired && (
        <div className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
          Your LeetCode session expired. Showing cached progress — sign in again
          to refresh.
        </div>
      )}

      {syncError && (
        <div className="mt-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-rose-700">
          {syncError}
        </div>
      )}

      {showManual && !auth.signed_in && (
        <form
          onSubmit={handleManualSubmit}
          className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">
              Advanced: Manual Session Cookie Import
            </span>
            <button
              type="button"
              onClick={() => setShowManual(false)}
              aria-label="Close manual cookie form"
              className="text-slate-400 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block text-xs text-slate-600">
              LEETCODE_SESSION
              <input
                type="password"
                value={sessionInput}
                onChange={(e) => setSessionInput(e.target.value)}
                placeholder="Paste LEETCODE_SESSION cookie"
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
              />
            </label>
            <label className="block text-xs text-slate-600">
              csrftoken (optional)
              <input
                type="password"
                value={csrfInput}
                onChange={(e) => setCsrfInput(e.target.value)}
                placeholder="Optional csrftoken cookie"
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
              />
            </label>
          </div>
          {manualError && (
            <p className="mt-2 text-xs text-rose-600">{manualError}</p>
          )}
          <div className="mt-2.5 flex justify-end">
            <button
              type="submit"
              disabled={submittingManual}
              className="rounded-md bg-slate-900 px-3 py-1 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {submittingManual ? "Verifying..." : "Save & Sync"}
            </button>
          </div>
        </form>
      )}
    </header>
  );
}
