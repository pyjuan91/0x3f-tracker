import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { AuthState, CachedProgress, ProblemSet } from "../types/tracker";

export function getProblemset(): Promise<ProblemSet> {
  return invoke<ProblemSet>("get_problemset");
}

export function getCachedProgress(): Promise<CachedProgress> {
  return invoke<CachedProgress>("get_cached_progress");
}

export function getAuthState(): Promise<AuthState> {
  return invoke<AuthState>("get_auth_state");
}

export function startLogin(): Promise<void> {
  return invoke<void>("start_login");
}

export function importManualSession(
  leetcodeSession: string,
  csrftoken?: string
): Promise<AuthState> {
  return invoke<AuthState>("import_manual_session", {
    leetcodeSession,
    csrftoken: csrftoken ?? null,
  });
}

export function signOut(): Promise<void> {
  return invoke<void>("sign_out");
}

export function syncProgress(): Promise<CachedProgress> {
  return invoke<CachedProgress>("sync_progress");
}

export function openProblemUrl(slug: string): Promise<void> {
  return invoke<void>("open_problem_url", { slug });
}

/** Themes the native window (title bar); `null` follows the OS. */
export async function setWindowTheme(
  theme: "light" | "dark" | null
): Promise<void> {
  await getCurrentWindow().setTheme(theme);
}

export function onAuthChanged(
  handler: (state: AuthState) => void
): Promise<UnlistenFn> {
  return listen<AuthState>("auth-changed", (event) => handler(event.payload));
}

export function onProgressUpdated(
  handler: (progress: CachedProgress) => void
): Promise<UnlistenFn> {
  return listen<CachedProgress>("progress-updated", (event) =>
    handler(event.payload)
  );
}
