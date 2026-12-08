import { useEffect, useState } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import { buildTree, filterFiles } from "../../core/tree";
import type { ChangedFile } from "../../core/tree";
import { changedEntries } from "../../core/worktree";
import type { rpcContract, Commit } from "../../shared/contracts";
import { InteractiveDiff } from "./interactive-diff";
import { TreeRows, Stats, directoryPaths, navigateRows } from "./tree-rows";
import { ActionIcon } from "./action-icon";
import { experimental_Icon as Icon } from "@get-bb/plugin-sdk/app";

export function RepositoryPath({ environmentId, path, onChange }: { environmentId: string; path: string; onChange: (path: string) => void }) {
  const rpc = useRpc<typeof rpcContract>();
  const [input, setInput] = useState(path);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => setInput(path), [path]);
  const submit = async () => {
    setError(""); setBusy(true);
    try { const result = await rpc.call("resolveWorkspace", { environmentId, customPath: input.trim() }); onChange(result.path); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { setBusy(false); }
  };
  return <div className="dt-path-control">
    <label>Repository path <input aria-label="Repository path" value={input} onChange={event => setInput(event.target.value)} placeholder="Current thread workspace" maxLength={4096} /></label>
    <button className="dt-action dt-text-action" type="button" disabled={!input.trim() || busy} onClick={submit}>Use path</button>
    {path && <button className="dt-action dt-text-action" type="button" onClick={() => { setError(""); onChange(""); }}>Use thread workspace</button>}
    {error && <span role="alert" className="dt-error">{error}</span>}
  </div>;
}

export function CustomRepository({ environmentId, path, onChange }: { environmentId: string; path: string; onChange: (path: string) => void }) {
  const rpc = useRpc<typeof rpcContract>();
  const [scope, setScope] = useState<"working" | "all" | "commit" | "recent">("working");
  const [branchList, setBranchList] = useState<string[]>([]);
  const [branch, setBranch] = useState("");
  const [commits, setCommits] = useState<Commit[]>([]);
  const [sha, setSha] = useState("");
  const [revision, setRevision] = useState(0);
  const [files, setFiles] = useState<ChangedFile[]>([]);
  const [selected, setSelected] = useState("");
  const [range, setRange] = useState<{ from: string; to: string }>();
  const [patch, setPatch] = useState("");
  const [error, setError] = useState("");
  const [view, setView] = useState<"unified" | "split">("unified");
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const filtered = filterFiles(changedEntries(files), query);
  const tree = buildTree(filtered);
  const toggle = (folder: string) => setCollapsed(previous => { const next = new Set(previous); if (!next.delete(folder)) next.add(folder); return next; });
  useEffect(() => {
    if (scope !== "all") return;
    let active = true;
    rpc.call("customBranches", { environmentId, customPath: path }).then(result => {
      if (active) { setBranchList(result); setBranch(current => result.includes(current) ? current : result.includes("main") ? "main" : result[0] ?? ""); }
    }, cause => { if (active) setError(String(cause)); });
    return () => { active = false; };
  }, [rpc, environmentId, path, scope]);
  useEffect(() => {
    let active = true;
    setFiles([]); setSelected(""); setPatch(""); setRange(undefined); setError("");
    if (scope === "working" || scope === "all") {
      if (scope === "all" && !branch) return () => { active = false; };
      rpc.call("workingChanges", { environmentId, customPath: path, ...(scope === "all" ? { branch } : {}) }).then(result => { if (active) { setFiles(result.files); setSelected(result.files[0]?.path ?? ""); } }, cause => { if (active) setError(String(cause)); });
    } else {
      rpc.call("customHistory", { environmentId, customPath: path }).then(result => { if (active) { setCommits(result.commits); setSha(previous => result.commits.some(c => c.sha === previous) ? previous : result.commits[0]?.sha ?? ""); } }, cause => { if (active) setError(String(cause)); });
    }
    return () => { active = false; };
  }, [rpc, environmentId, path, scope, branch, revision]);
  useEffect(() => {
    if (scope === "working" || scope === "all" || !sha) return;
    let active = true;
    setRange(undefined); setFiles([]); setPatch("");
    rpc.call("customCommittedChanges", { environmentId, customPath: path, selection: { kind: scope === "commit" ? "commit" : "since", sha } }).then(result => {
      if (active) { setFiles(result.files); setSelected(result.files[0]?.path ?? ""); setRange({ from: result.from, to: result.to }); }
    }, cause => { if (active) setError(String(cause)); });
    return () => { active = false; };
  }, [rpc, environmentId, path, scope, sha, revision]);
  useEffect(() => {
    const file = files.find(item => item.path === selected);
    if (!file || ((scope === "commit" || scope === "recent") && !range)) return;
    let active = true; setPatch("");
    const result = scope === "working" || scope === "all"
      ? rpc.call("workingPatch", { environmentId, customPath: path, path: file.path, untracked: file.origin === "untracked", ...(scope === "all" ? { branch } : {}) })
      : rpc.call("customCommittedPatch", { environmentId, customPath: path, ...range!, path: file.path, previousPath: file.previousPath });
    result.then(value => { if (active) setPatch(value.patch); }, cause => { if (active) setError(String(cause)); });
    return () => { active = false; };
  }, [rpc, environmentId, path, files, selected, scope, range, branch]);
  return <div className="dt-root">
    <RepositoryPath environmentId={environmentId} path={path} onChange={onChange} />
    <header className="dt-toolbar"><strong>Diff Tree</strong>
      <select aria-label="Changes scope" className="dt-select" value={scope} onChange={event => { setSha(""); setScope(event.target.value as typeof scope); }}><option value="working">Uncommitted</option><option value="all">All changes</option><option value="recent">Recent commits</option><option value="commit">Single commit</option></select>
      {scope === "all" && <select aria-label="Base branch" className="dt-select" value={branch} onChange={event => setBranch(event.target.value)}>{branchList.map(name => <option key={name}>{name}</option>)}</select>}
      {(scope === "recent" || scope === "commit") && <select aria-label="Commit" className="dt-select" value={sha} onChange={event => setSha(event.target.value)}>{commits.map(commit => <option key={commit.sha} value={commit.sha}>{commit.shortSha} · {commit.subject}</option>)}</select>}
      <button className="dt-action dt-text-action" type="button" onClick={() => setRevision(value => value + 1)}>Refresh</button>
    </header>
    {error && <div role="alert" className="dt-notice dt-error">{error}</div>}
    <div className="dt-browser"><aside className="dt-sidebar"><div className="dt-search"><Icon name="Search" className="dt-icon" /><input aria-label="Search files" placeholder="Search by path…" maxLength={256} value={query} onChange={event => setQuery(event.target.value)} />{query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")}><Icon name="X" className="dt-icon" /></button>}</div>
      <div className="dt-tree-toolbar"><span>{filtered.length} / {files.length} files</span><button type="button" title="Expand all" aria-label="Expand all" onClick={() => setCollapsed(new Set())}><ActionIcon kind="expand" /></button><button type="button" title="Collapse all" aria-label="Collapse all" disabled={!!query.trim()} onClick={() => setCollapsed(new Set(directoryPaths(tree)))}><ActionIcon kind="collapse" /></button></div>
      <nav aria-label="Changes tree" className="dt-tree" onKeyDown={navigateRows}>{filtered.length ? <TreeRows directory={tree} collapsed={collapsed} toggle={toggle} selected={selected} select={setSelected} searching={!!query.trim()} /> : <div className="dt-notice">{query ? "No matching files." : "No changes."}</div>}</nav>
      <footer className="dt-summary"><Stats {...buildTree(changedEntries(files))} /><span>{scope === "working" ? "Working copy" : scope === "all" ? `From ${branch}` : sha.slice(0, 8)}</span></footer></aside>
      <div className="dt-content"><div className="dt-view-toolbar"><strong>{selected}</strong><div className="dt-segment"><button type="button" aria-pressed={view === "unified"} onClick={() => setView("unified")}>Unified</button><button type="button" aria-pressed={view === "split"} onClick={() => setView("split")}>Split</button></div></div><div className="dt-diff-body">{patch && <InteractiveDiff patch={patch} path={`${path}/${selected}`} revision={scope === "working" ? "Working copy" : sha} view={view} />}</div></div>
    </div>
  </div>;
}
