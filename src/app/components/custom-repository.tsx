import { useEffect, useRef, useState } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import { buildTree, filterFiles } from "../../core/tree";
import type { ChangedFile } from "../../core/tree";
import type { DiffContents } from "../../core/diff-context";
import { changedEntries } from "../../core/worktree";
import type { rpcContract, Commit } from "../../shared/contracts";
import { InteractiveDiff } from "./interactive-diff";
import { TreeRows, Stats, directoryPaths, navigateRows } from "./tree-rows";
import { ActionIcon } from "./action-icon";
import { experimental_Icon as Icon } from "@get-bb/plugin-sdk/app";
import { useCustomRepositoryState } from "../hooks/use-custom-repository-state";

export function RepositoryPath({ environmentId, path, onChange }: { environmentId: string; path: string; onChange: (path: string) => void }) {
  const rpc = useRpc<typeof rpcContract>();
  const [input, setInput] = useState(path);
  const previousPath = useRef(path);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (previousPath.current !== path) { previousPath.current = path; setInput(path); } }, [path]);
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

export function CustomRepository({ threadId, instance, environmentId, path, onChange }: { threadId: string; instance?: string; environmentId: string; path: string; onChange: (path: string) => void }) {
  const rpc = useRpc<typeof rpcContract>();
  const [state, update] = useCustomRepositoryState(threadId, path, instance);
  const { scope, branch, view, query, selected } = state;
  const sha = scope === "recent" ? state.recent : state.commit;
  const [branchList, setBranchList] = useState<string[]>([]);
  const [commits, setCommits] = useState<Commit[]>([]);
  const [revision, setRevision] = useState(0);
  const [files, setFiles] = useState<ChangedFile[]>([]);
  const [range, setRange] = useState<{ from: string; to: string }>();
  const [patch, setPatch] = useState("");
  const [contents, setContents] = useState<DiffContents>();
  const [contextError, setContextError] = useState("");
  const [error, setError] = useState("");
  const [fetching, setFetching] = useState(false);
  const [fetchStatus, setFetchStatus] = useState("");
  const collapsed = new Set(state.collapsed);
  const filtered = filterFiles(changedEntries(files), query);
  const tree = buildTree(filtered);
  const toggle = (folder: string) => { const next = new Set(collapsed); if (!next.delete(folder)) next.add(folder); update({ collapsed: [...next] }); };
  const fetchOrigin = async () => {
    setFetching(true); setError(""); setFetchStatus("");
    try {
      const result = await rpc.call("fetchOrigin", { environmentId, customPath: path });
      setBranchList(result.branches);
      const remote = branch.startsWith("origin/") ? branch : `origin/${branch}`;
      if (scope === "all" && branch && result.branches.includes(remote)) update({ branch: remote });
      setRevision(value => value + 1);
      setFetchStatus(scope === "all" && branch && result.branches.includes(remote) ? `Updated origin; comparing with ${remote}.` : "Updated origin. Local branches were not changed.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { setFetching(false); }
  };
  useEffect(() => {
    if (scope !== "all") return;
    let active = true;
    rpc.call("customBranches", { environmentId, customPath: path }).then(result => {
      if (active) { setBranchList(result); if (!branch) update({ branch: result.includes("main") ? "main" : result[0] ?? "" }); }
    }, cause => { if (active) setError(String(cause)); });
    return () => { active = false; };
  }, [rpc, environmentId, path, scope]);
  useEffect(() => {
    let active = true;
    setFiles([]); setPatch(""); setRange(undefined); setError("");
    if (scope === "working" || scope === "all") {
      if (scope === "all" && !branch) return () => { active = false; };
      rpc.call("workingChanges", { environmentId, customPath: path, ...(scope === "all" ? { branch } : {}) }).then(result => { if (active) { setFiles(result.files); if (!result.files.some(file => file.path === selected)) update({ selected: result.files[0]?.path ?? "" }); } }, cause => { if (active) setError(String(cause)); });
    } else {
      rpc.call("customHistory", { environmentId, customPath: path }).then(result => { if (active) { setCommits(result.commits); if (!sha) update({ [scope]: result.commits[0]?.sha ?? "" }); } }, cause => { if (active) setError(String(cause)); });
    }
    return () => { active = false; };
  }, [rpc, environmentId, path, scope, branch, revision]);
  useEffect(() => {
    if (scope === "working" || scope === "all" || !sha) return;
    let active = true;
    setRange(undefined); setFiles([]); setPatch("");
    rpc.call("customCommittedChanges", { environmentId, customPath: path, selection: { kind: scope === "commit" ? "commit" : "since", sha } }).then(result => {
      if (active) { setFiles(result.files); if (!result.files.some(file => file.path === selected)) update({ selected: result.files[0]?.path ?? "" }); setRange({ from: result.from, to: result.to }); }
    }, cause => { if (active) setError(String(cause)); });
    return () => { active = false; };
  }, [rpc, environmentId, path, scope, sha, revision]);
  useEffect(() => {
    const file = files.find(item => item.path === selected);
    if (!file || ((scope === "commit" || scope === "recent") && !range)) return;
    let active = true; setPatch(""); setContents(undefined); setContextError("");
    const result = scope === "working" || scope === "all"
      ? rpc.call("workingPatch", { environmentId, customPath: path, path: file.path, untracked: file.origin === "untracked", ...(scope === "all" ? { branch } : {}) })
      : rpc.call("customCommittedPatch", { environmentId, customPath: path, ...range!, path: file.path, previousPath: file.previousPath });
    result.then(value => { if (active) setPatch(value.patch); }, cause => { if (active) setError(String(cause)); });
    const full = scope === "working" || scope === "all"
      ? rpc.call("workingContents", { environmentId, customPath: path, path: file.path, previousPath: file.previousPath, ...(scope === "all" ? { branch } : {}) })
      : rpc.call("customCommittedContents", { environmentId, customPath: path, ...range!, path: file.path, previousPath: file.previousPath });
    full.then(value => { if (active) setContents(value); }, cause => { if (active) setContextError(cause instanceof Error ? cause.message : String(cause)); });
    return () => { active = false; };
  }, [rpc, environmentId, path, files, selected, scope, range, branch]);
  return <div className="dt-root">
    <RepositoryPath environmentId={environmentId} path={path} onChange={onChange} />
    <header className="dt-toolbar"><strong>Diff Tree</strong>
      <select aria-label="Changes scope" className="dt-select" value={scope} onChange={event => update({ scope: event.target.value as typeof scope })}><option value="working">Uncommitted</option><option value="all">All changes</option><option value="recent">Recent commits</option><option value="commit">Single commit</option></select>
      {scope === "all" && <select aria-label="Base branch" className="dt-select" value={branch} onChange={event => update({ branch: event.target.value })}>{branch && !branchList.includes(branch) && <option value={branch}>{branch}</option>}{branchList.map(name => <option key={name}>{name}</option>)}</select>}
      {(scope === "recent" || scope === "commit") && <select aria-label="Commit" className="dt-select" value={sha} onChange={event => update({ [scope]: event.target.value })}>{sha && !commits.some(commit => commit.sha === sha) && <option value={sha}>{sha.slice(0, 8)} · Not in current history</option>}{commits.map(commit => <option key={commit.sha} value={commit.sha}>{commit.shortSha} · {commit.subject}</option>)}</select>}
      <button className="dt-action dt-text-action" type="button" disabled={fetching} onClick={fetchOrigin} title="Fetch origin and compare against the matching origin branch; local branches and files are unchanged">{fetching ? "Fetching…" : "Fetch origin"}</button>
      <button className="dt-action dt-text-action" type="button" onClick={() => setRevision(value => value + 1)}>Refresh</button>
    </header>
    {fetchStatus && <p className="dt-context" role="status">{fetchStatus}</p>}
    {error && <div role="alert" className="dt-notice dt-error">{error}</div>}
    <div className="dt-browser"><aside className="dt-sidebar"><div className="dt-search"><Icon name="Search" className="dt-icon" /><input aria-label="Search files" placeholder="Search by path…" maxLength={256} value={query} onChange={event => update({ query: event.target.value })} />{query && <button type="button" aria-label="Clear search" onClick={() => update({ query: "" })}><Icon name="X" className="dt-icon" /></button>}</div>
      <div className="dt-tree-toolbar"><span>{filtered.length} / {files.length} files</span><button type="button" title="Expand all" aria-label="Expand all" onClick={() => update({ collapsed: [] })}><ActionIcon kind="expand" /></button><button type="button" title="Collapse all" aria-label="Collapse all" disabled={!!query.trim()} onClick={() => update({ collapsed: directoryPaths(tree) })}><ActionIcon kind="collapse" /></button></div>
      <nav aria-label="Changes tree" className="dt-tree" onKeyDown={navigateRows}>{filtered.length ? <TreeRows directory={tree} collapsed={collapsed} toggle={toggle} selected={selected} select={path => update({ selected: path })} searching={!!query.trim()} /> : <div className="dt-notice">{query ? "No matching files." : "No changes."}</div>}</nav>
      <footer className="dt-summary"><Stats {...buildTree(changedEntries(files))} /><span>{scope === "working" ? "Working copy" : scope === "all" ? `From ${branch}` : sha.slice(0, 8)}</span></footer></aside>
      <div className="dt-content"><div className="dt-view-toolbar"><strong>{selected}</strong><div className="dt-segment"><button type="button" aria-pressed={view === "unified"} onClick={() => update({ view: "unified" })}>Unified</button><button type="button" aria-pressed={view === "split"} onClick={() => update({ view: "split" })}>Split</button></div></div><div className="dt-diff-body">{patch && <InteractiveDiff patch={patch} path={`${path}/${selected}`} revision={scope === "working" ? "Working copy" : sha} view={view} contents={contents} contextError={contextError || undefined} />}</div></div>
    </div>
  </div>;
}
