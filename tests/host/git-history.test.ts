// @vitest-environment node
import { afterEach, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, renameSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { history, committedChanges, committedPatch, committedContents, workingChanges, workingPatch, workingContents, branches, fetchOrigin } from "../../src/host/git-history";
import { hostContract } from "../../src/shared/contracts";

const roots: string[] = [];
function repo() {
  const path = mkdtempSync(join(tmpdir(), "bb-diff-tree-git-")); roots.push(path);
  execFileSync("git", ["init", "-b", "main", path]);
  git(path, "config", "user.name", "Diff Tree Test"); git(path, "config", "user.email", "diff-tree@example.invalid");
  return path;
}
function git(path: string, ...args: string[]) { return execFileSync("git", ["-C", path, ...args], { encoding: "utf8" }).trim(); }
function commit(path: string, name: string, content: string, subject: string) {
  writeFileSync(join(path, name), content); git(path, "add", "--", name); git(path, "commit", "-m", subject); return git(path, "rev-parse", "HEAD");
}
afterEach(() => { roots.splice(0).forEach(path => rmSync(path, { recursive: true, force: true })); });

it("shows changes from the selected repository, including untracked files", async () => {
  const outer = repo();
  const inner = join(outer, "backend"); mkdirSync(inner); git(inner, "init", "-b", "main");
  git(inner, "config", "user.name", "Diff Tree Test"); git(inner, "config", "user.email", "diff-tree@example.invalid");
  commit(inner, "tracked.txt", "before\n", "Initial");
  writeFileSync(join(inner, "tracked.txt"), "after\n");
  writeFileSync(join(inner, "new.txt"), "new\n");
  const result = await workingChanges(inner);
  expect(result.files.map(file => file.path).sort()).toEqual(["new.txt", "tracked.txt"]);
  expect(result.files.find(file => file.path === "new.txt")).toMatchObject({ changeKind: "added", origin: "untracked" });
});
it("previews an untracked file from the selected worktree", async () => {
  const path = repo(); commit(path, "base.txt", "base\n", "Initial");
  writeFileSync(join(path, "new.txt"), "hello\n");
  expect((await workingPatch(path, "new.txt", true)).patch).toContain("+hello");
});
it("compares a selected branch and the working copy against their merge base", async () => {
  const path = repo(); commit(path, "base.txt", "base\n", "Initial");
  git(path, "checkout", "-b", "feature"); commit(path, "feature.txt", "committed\n", "Feature");
  writeFileSync(join(path, "base.txt"), "changed\n");
  const result = await workingChanges(path, undefined, "main");
  expect(result.files.map(file => file.path).sort()).toEqual(["base.txt", "feature.txt"]);
  expect((await workingPatch(path, "feature.txt", false, undefined, "main")).patch).toContain("+committed");
  expect(await workingContents(path, { path: "base.txt", previousPath: null, branch: "main" })).toEqual({ old: "base\n", next: "changed\n" });
});
it("keeps context reads inside the selected worktree", async () => {
  const path = repo(); commit(path, "file.txt", "base\n", "Initial");
  const outside = repo(); writeFileSync(join(outside, "secret.txt"), "outside\n");
  symlinkSync(join(outside, "secret.txt"), join(path, "escape.txt"));
  await expect(workingContents(path, { path: "escape.txt", previousPath: null })).rejects.toThrow(/outside/);
});
it("lists branches from the chosen repository", async () => {
  const path = repo(); commit(path, "base.txt", "base\n", "Initial"); git(path, "branch", "feature");
  expect(await branches(path)).toEqual(["feature", "main"]);
});
it("fetches remote branches without moving a local branch or altering worktree files", async () => {
  const remote = repo();
  const initial = commit(remote, "file.txt", "initial\n", "Initial");
  const local = mkdtempSync(join(tmpdir(), "bb-diff-clone-")); roots.push(local);
  execFileSync("git", ["clone", remote, local]);
  const latest = commit(remote, "file.txt", "remote\n", "Remote update");
  writeFileSync(join(local, "file.txt"), "local uncommitted\n");
  const result = await fetchOrigin(local);
  expect(result.branches).toContain("origin/main");
  expect(git(local, "rev-parse", "origin/main")).toBe(latest);
  expect(git(local, "rev-parse", "main")).toBe(initial);
  expect(git(local, "status", "--porcelain")).toContain("file.txt");
  expect((await workingPatch(local, "file.txt", false)).patch).toContain("+local uncommitted");
});
it("keeps changes in two worktrees of one repository separate", async () => {
  const path = repo(); commit(path, "base.txt", "base\n", "Initial");
  const other = `${path}-worktree`; roots.push(other);
  git(path, "worktree", "add", "-b", "feature", other);
  writeFileSync(join(other, "base.txt"), "feature\n");
  expect((await workingChanges(path)).files).toEqual([]);
  expect((await workingChanges(other)).files.map(file => file.path)).toEqual(["base.txt"]);
  expect((await workingPatch(other, "base.txt", false)).patch).toContain("+feature");
});
it("shows new files before the first commit", async () => {
  const path = repo(); writeFileSync(join(path, "first.txt"), "first\n");
  const result = await workingChanges(path);
  expect(result.files.map(file => file.path)).toEqual(["first.txt"]);
});

it("returns an empty history before the first commit", async () => {
  const path = repo();
  expect(await history(path)).toEqual({ commits: [], hasMore: false });
  await expect(committedChanges(path, { kind: "recent", count: 1 })).rejects.toThrow("No commits yet");
});
it("includes the chosen starting commit through HEAD and keeps that start after new commits", async () => {
  const path = repo();
  const base = commit(path, "base.txt", "base\n", "Base");
  const start = commit(path, "file.txt", "first\n", "First change");
  const tip = commit(path, "file.txt", "second\n", "Second change");
  writeFileSync(join(path, "file.txt"), "dirty\n");
  const selected = await committedChanges(path, { kind: "since", sha: start });
  expect(selected).toMatchObject({ from: base, to: tip });
  expect(selected.files.map(file => file.path)).toEqual(["file.txt"]);
  expect(await committedContents(path, { ...selected, path: "file.txt", previousPath: null })).toEqual({ old: "", next: "second\n" });
  const next = commit(path, "next.txt", "next\n", "Another commit");
  const refreshed = await committedChanges(path, { kind: "since", sha: start });
  expect(refreshed).toMatchObject({ from: base, to: next });
  expect(refreshed.files.map(file => file.path)).toEqual(["file.txt", "next.txt"]);
  const all = await committedChanges(path, { kind: "since", sha: base });
  expect(all.files.map(file => file.path)).toEqual(["base.txt", "file.txt", "next.txt"]);
  const latest = await committedChanges(path, { kind: "since", sha: next });
  expect(latest).toMatchObject({ from: tip, to: next });
});

it("rejects a starting commit outside the current first-parent history", async () => {
  const path = repo(); commit(path, "base.txt", "base\n", "Base");
  git(path, "checkout", "-b", "side");
  const side = commit(path, "side.txt", "side\n", "Side");
  git(path, "checkout", "main");
  git(path, "merge", "--no-ff", "side", "-m", "Merge");
  await expect(committedChanges(path, { kind: "since", sha: side })).rejects.toThrow(/starting commit/i);
});
it("returns named commits and a combined last-two diff excluding working-copy changes", async () => {
  const path = repo();
  commit(path, "base.txt", "base\n", "Base");
  commit(path, "file.txt", "first\n", "First change");
  const head = commit(path, "file.txt", "second\n", "Second change");
  writeFileSync(join(path, "file.txt"), "dirty\n");
  writeFileSync(join(path, "untracked.txt"), "untracked\n");
  const log = await history(path);
  expect(log.commits.map(item => item.subject)).toEqual(["Second change", "First change", "Base"]);
  const result = await committedChanges(path, { kind: "recent", count: 2 });
  expect(result.files.map(file => file.path)).toEqual(["file.txt"]);
  expect(result.to).toBe(head);
  const patch = await committedPatch(path, { ...result, path: "file.txt", previousPath: null });
  expect(patch.patch).toContain("+second"); expect(patch.patch).not.toContain("dirty");
  expect(await committedContents(path, { ...result, path: "file.txt", previousPath: null })).toEqual({ old: "", next: "second\n" });
  const selected = await committedChanges(path, { kind: "commit", sha: log.commits[1].sha });
  const first = await committedPatch(path, { ...selected, path: "file.txt", previousPath: null });
  expect(first.patch).toContain("+first"); expect(first.patch).not.toContain("+second");
  expect(await committedContents(path, { ...selected, path: "file.txt", previousPath: null })).toEqual({ old: "", next: "first\n" });
});
it("handles the root commit and requests longer than the available history", async () => {
  const path = repo(); const sha = commit(path, "root.txt", "root\n", "Root");
  const root = await committedChanges(path, { kind: "commit", sha });
  expect(root.files[0]).toMatchObject({ path: "root.txt", changeKind: "added", additions: 1 });
  const all = await committedChanges(path, { kind: "recent", count: 100 });
  expect(all.files).toEqual(root.files); expect(all.label).toContain("Last commit");
  expect(await committedContents(path, { ...root, path: "root.txt", previousPath: null })).toEqual({ old: "", next: "root\n" });
});
it("preserves rename, deletion and binary metadata and literal special-character paths", async () => {
  const path = repo();
  commit(path, "old.txt", "old\n", "Root"); commit(path, "delete.txt", "delete\n", "Before rename");
  renameSync(join(path, "old.txt"), join(path, "new.txt")); rmSync(join(path, "delete.txt"));
  mkdirSync(join(path, "folder")); writeFileSync(join(path, "folder", "[a]* file.txt"), "special\n");
  writeFileSync(join(path, "image.bin"), Buffer.from([0, 1, 2, 3]));
  git(path, "add", "-A"); git(path, "commit", "-m", "Rename and delete");
  const result = await committedChanges(path, { kind: "recent", count: 1 });
  expect(result.files.find(f => f.path === "new.txt")).toMatchObject({ changeKind: "renamed", previousPath: "old.txt" });
  expect(result.files.find(f => f.path === "delete.txt")).toMatchObject({ changeKind: "deleted", deletions: 1 });
  expect(result.files.find(f => f.path === "image.bin")).toMatchObject({ binary: true });
  expect((await committedPatch(path, { ...result, path: "folder/[a]* file.txt", previousPath: null })).patch).toContain("+special");
  expect(await committedContents(path, { ...result, path: "folder/[a]* file.txt", previousPath: null })).toEqual({ old: "", next: "special\n" });
  expect(await committedContents(path, { ...result, path: "new.txt", previousPath: "old.txt" })).toEqual({ old: "old\n", next: "old\n" });
  expect(await committedContents(path, { ...result, path: "delete.txt", previousPath: null })).toEqual({ old: "delete\n", next: "" });
  await expect(committedContents(path, { ...result, path: "image.bin", previousPath: null })).rejects.toThrow("binary");
});
it("uses first-parent history for merge commits", async () => {
  const path = repo(); commit(path, "base.txt", "base\n", "Base");
  git(path, "checkout", "-b", "feature"); commit(path, "feature.txt", "feature\n", "Feature");
  git(path, "checkout", "main"); commit(path, "main.txt", "main\n", "Main");
  git(path, "merge", "--no-ff", "feature", "-m", "Merge");
  const log = await history(path); expect(log.commits.map(c => c.subject)).toEqual(["Merge", "Main", "Base"]);
  const result = await committedChanges(path, { kind: "recent", count: 1 });
  expect(result.files.map(f => f.path)).toEqual(["feature.txt"]);
});
it("rejects invalid revisions, counts and escaping paths at the host contract", () => {
  expect(hostContract.changes.input.safeParse({ workspace: "/x", selection: { kind: "recent", count: 0 } }).success).toBe(false);
  expect(hostContract.changes.input.safeParse({ workspace: "/x", selection: { kind: "commit", sha: "--help" } }).success).toBe(false);
  expect(hostContract.changes.input.safeParse({ workspace: "/x", selection: { kind: "since", sha: "HEAD~2" } }).success).toBe(false);
  expect(hostContract.patch.input.safeParse({ workspace: "/x", from: "a".repeat(40), to: "b".repeat(40), path: "../outside", previousPath: null }).success).toBe(false);
});
it("isolates a renamed file when its old path is reused", async () => {
  const path = repo(); commit(path, "old.txt", "original\n", "Root");
  renameSync(join(path, "old.txt"), join(path, "new.txt")); writeFileSync(join(path, "old.txt"), "replacement\n");
  git(path, "add", "-A"); git(path, "commit", "-m", "Rename and reuse");
  const result = await committedChanges(path, { kind: "recent", count: 1 });
  const patch = await committedPatch(path, { ...result, path: "new.txt", previousPath: "old.txt" });
  expect(patch.patch.match(/^diff --git /gm)).toHaveLength(1);
  expect(patch.patch).not.toContain("+replacement");
});
