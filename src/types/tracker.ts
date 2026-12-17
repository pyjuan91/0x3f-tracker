export type SolveStatus = "ac" | "notac" | "todo";

export interface Problem {
  id: string;
  slug: string;
  title: string;
  difficulty: number;
  score: number | null;
  is_premium: boolean;
}

export interface CategoryNode {
  id: string;
  title: string;
  last_update: string | null;
  problems: Problem[];
  children: CategoryNode[];
}

export interface ProblemSet {
  generated_at: string;
  topics: CategoryNode[];
}

export interface CachedProgress {
  username: string | null;
  last_synced_at: string | null;
  statuses: Record<string, SolveStatus>;
}

export interface AuthState {
  signed_in: boolean;
  username: string | null;
  session_expired: boolean;
  last_synced_at: string | null;
}
