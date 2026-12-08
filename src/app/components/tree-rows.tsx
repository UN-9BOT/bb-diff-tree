import type { KeyboardEvent } from "react";
import { experimental_Icon as Icon } from "@get-bb/plugin-sdk/app";
import type { ChangedFile, Directory } from "../../core/tree";
import type { BrowserFile } from "../../core/worktree";
import { FileIcon } from "./file-icon";

const statusLabels: Record<ChangedFile["changeKind"], string> = { added: "A", copied: "C", deleted: "D", modified: "M", renamed: "R", type_changed: "T" };
export function Stats({ additions, deletions }: { additions: number; deletions: number }) {
  return <span className="dt-stats"><span className="dt-added">{additions ? `+${additions.toLocaleString()}` : ""}</span><span className="dt-deleted">{deletions ? `−${deletions.toLocaleString()}` : ""}</span></span>;
}
export function TreeRows({ directory, collapsed, toggle, selected, select, mention, depth = 0, searching }: {
  directory: Directory<BrowserFile>; collapsed: Set<string>; toggle: (path: string) => void; selected: string | null;
  select: (path: string) => void; mention?: (path: string) => void; depth?: number; searching: boolean;
}) {
  return <>{directory.directories.map(child => {
    const open = searching || !collapsed.has(child.path);
    return <div key={child.path}>
      <button type="button" className="dt-row dt-directory" style={{ paddingLeft: 12 + depth * 16 }} aria-expanded={open} onClick={() => toggle(child.path)} title={child.path}>
        <Icon name={open ? "ChevronDown" : "ChevronRight"} className="dt-icon" />
        <Icon name={open ? "FolderOpen" : "Folder"} className="dt-icon dt-folder" />
        <span className="dt-name">{child.name}</span><span className="dt-count">{child.count}</span><Stats {...child} />
      </button>
      {open && <TreeRows directory={child} collapsed={collapsed} toggle={toggle} selected={selected} select={select} mention={mention} depth={depth + 1} searching={searching} />}
    </div>;
  })}{directory.files.map(file => <button type="button" key={file.path} className={`dt-row ${selected === file.path ? "dt-selected" : ""}`} style={{ paddingLeft: 30 + depth * 16 }} aria-current={selected === file.path ? "true" : undefined} onClick={event => { if (mention && (event.metaKey || event.ctrlKey)) { event.preventDefault(); mention(file.path); } else select(file.path); }} title={`${file.previousPath ? `${file.previousPath} → ${file.path}` : file.path}${mention ? "\nCmd/Ctrl+click to add file to chat" : ""}`}>
    <FileIcon path={file.path} /><span className="dt-name">{file.path.split("/").pop()}</span>
    {file.change && <><span className={`dt-status dt-status-${file.change.changeKind}`} aria-label={file.change.changeKind}>{statusLabels[file.change.changeKind]}</span><Stats {...file.change} /></>}
  </button>)}</>;
}
export function directoryPaths(directory: Directory<BrowserFile>): string[] {
  return directory.directories.flatMap(child => [child.path, ...directoryPaths(child)]);
}
export function navigateRows(event: KeyboardEvent<HTMLElement>) {
  if (!["ArrowDown", "ArrowUp", "Home", "End", "ArrowRight", "ArrowLeft"].includes(event.key)) return;
  const rows = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>(".dt-row"));
  const current = rows.indexOf(document.activeElement as HTMLButtonElement);
  if (current < 0) return;
  event.preventDefault();
  const row = rows[current];
  const expanded = row.getAttribute("aria-expanded");
  if ((event.key === "ArrowRight" && expanded === "false") || (event.key === "ArrowLeft" && expanded === "true")) { row.click(); return; }
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") return;
  const next = event.key === "Home" ? 0 : event.key === "End" ? rows.length - 1 : Math.max(0, Math.min(rows.length - 1, current + (event.key === "ArrowDown" ? 1 : -1)));
  rows[next]?.focus();
}

