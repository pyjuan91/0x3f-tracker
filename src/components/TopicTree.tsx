import { ChevronDown, ChevronRight, Folder, FolderOpen, FileText } from "lucide-react";
import type { CategoryNode, SolveStatus } from "../types/tracker";
import { computeNodeStats } from "../lib/tree";

interface TopicTreeProps {
  topics: CategoryNode[];
  selectedId: string | null;
  expandedIds: Set<string>;
  statuses: Record<string, SolveStatus>;
  hidePremium: boolean;
  onSelect: (id: string) => void;
  onToggleExpand: (id: string) => void;
}

interface TreeNodeRowProps {
  node: CategoryNode;
  depth: number;
  selectedId: string | null;
  expandedIds: Set<string>;
  statuses: Record<string, SolveStatus>;
  hidePremium: boolean;
  onSelect: (id: string) => void;
  onToggleExpand: (id: string) => void;
}

function TreeNodeRow({
  node,
  depth,
  selectedId,
  expandedIds,
  statuses,
  hidePremium,
  onSelect,
  onToggleExpand,
}: TreeNodeRowProps) {
  const hasChildren = node.children.length > 0;
  const isExpanded = expandedIds.has(node.id);
  const isSelected = selectedId === node.id;
  const stats = computeNodeStats(node, statuses, hidePremium);

  return (
    <li>
      <div
        className={`group flex items-center gap-1 rounded-md px-2 py-1.5 text-sm transition-colors ${
          isSelected
            ? "bg-emerald-50 font-medium text-emerald-950"
            : "text-slate-700 hover:bg-slate-100"
        }`}
        style={{ paddingLeft: `${depth * 14 + 8}px` }}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={() => onToggleExpand(node.id)}
            aria-label={isExpanded ? `Collapse ${node.title}` : `Expand ${node.title}`}
            className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-slate-400 hover:text-slate-700"
          >
            {isExpanded ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </button>
        ) : (
          <span className="h-4 w-4 shrink-0" />
        )}

        <button
          type="button"
          onClick={() => {
            onSelect(node.id);
            if (hasChildren && !isExpanded) {
              onToggleExpand(node.id);
            }
          }}
          className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
        >
          <span className="flex min-w-0 items-center gap-1.5">
            {hasChildren ? (
              isExpanded ? (
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-500" />
              ) : (
                <Folder className="h-3.5 w-3.5 shrink-0 text-amber-500" />
              )
            ) : (
              <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            )}
            <span className="truncate">{node.title}</span>
          </span>

          <span
            className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium tabular-nums ${
              stats.isComplete
                ? "bg-emerald-600 text-white"
                : stats.ac > 0
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-slate-100 text-slate-500"
            }`}
          >
            {stats.ac}/{stats.total}
          </span>
        </button>
      </div>

      {hasChildren && isExpanded && (
        <ul className="mt-0.5 space-y-0.5">
          {node.children.map((child) => (
            <TreeNodeRow
              key={child.id}
              node={child}
              depth={depth + 1}
              selectedId={selectedId}
              expandedIds={expandedIds}
              statuses={statuses}
              hidePremium={hidePremium}
              onSelect={onSelect}
              onToggleExpand={onToggleExpand}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export function TopicTree({
  topics,
  selectedId,
  expandedIds,
  statuses,
  hidePremium,
  onSelect,
  onToggleExpand,
}: TopicTreeProps) {
  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-r border-slate-200 bg-white">
      <div className="border-b border-slate-100 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        0x3f Topics
      </div>
      <nav className="flex-1 overflow-y-auto p-2" aria-label="Problem topics">
        <ul className="space-y-0.5">
          {topics.map((topic) => (
            <TreeNodeRow
              key={topic.id}
              node={topic}
              depth={0}
              selectedId={selectedId}
              expandedIds={expandedIds}
              statuses={statuses}
              hidePremium={hidePremium}
              onSelect={onSelect}
              onToggleExpand={onToggleExpand}
            />
          ))}
        </ul>
      </nav>
    </aside>
  );
}
