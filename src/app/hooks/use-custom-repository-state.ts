import { useCallback, useRef, useState } from "react";
import { experimental_usePluginId as usePluginId } from "@get-bb/plugin-sdk/app";
import { validWorkspacePath } from "../../core/worktree";

export interface CustomRepositoryState {
  scope: "working" | "all" | "commit" | "recent";
  branch: string;
  commit: string;
  recent: string;
  view: "unified" | "split";
  query: string;
  selected: string;
  collapsed: string[];
}
const memory = new Map<string, CustomRepositoryState>();

function readState(key: string): CustomRepositoryState {
  const cached = memory.get(key);
  if (cached) return cached;
  let value: Record<string, unknown> = {};
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    if (stored && typeof stored === "object" && !Array.isArray(stored)) value = stored as Record<string, unknown>;
  } catch { return memory.get(key) ?? defaults(); }
  const oid = (item: unknown) => typeof item === "string" && /^[a-f\d]{40}(?:[a-f\d]{24})?$/i.test(item) ? item : "";
  const path = (item: unknown): item is string => typeof item === "string" && item.length <= 4096 && validWorkspacePath(item);
  return {
    scope: value.scope === "all" || value.scope === "commit" || value.scope === "recent" ? value.scope : "working",
    branch: typeof value.branch === "string" && value.branch.length <= 1024 ? value.branch : "",
    commit: oid(value.commit), recent: oid(value.recent),
    view: value.view === "split" ? "split" : "unified",
    query: typeof value.query === "string" ? value.query.slice(0, 256) : "",
    selected: path(value.selected) ? value.selected : "",
    collapsed: Array.isArray(value.collapsed) ? [...new Set(value.collapsed.slice(0, 10000).filter(path))] : [],
  };
}

function defaults(): CustomRepositoryState {
  return { scope: "working", branch: "", commit: "", recent: "", view: "unified", query: "", selected: "", collapsed: [] };
}

export function useCustomRepositoryState(threadId: string, path: string, instance?: string) {
  const pluginId = usePluginId();
  const key = JSON.stringify(instance ? ["bb-plugin", pluginId, "custom-repository-v1", threadId, path, instance] : ["bb-plugin", pluginId, "custom-repository-v1", threadId, path]);
  const [state, setState] = useState(() => readState(key));
  const current = useRef(state);
  const update = useCallback((change: Partial<CustomRepositoryState>) => {
    const next = { ...current.current, ...change };
    current.current = next; setState(next);
    try { localStorage.setItem(key, JSON.stringify(next)); memory.delete(key); } catch { memory.set(key, next); }
  }, [key]);
  return [state, update] as const;
}
