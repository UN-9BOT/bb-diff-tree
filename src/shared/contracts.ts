import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";
import { imagePairSchema, imageSideSchema, isImagePath } from "./images";
import { validWorkspacePath } from "../core/worktree";

const oid = z.string().regex(/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/);
const workspace = z.string().min(1).max(16384);
const environmentId = z.string().min(1).max(200);
const customPath = z.string().min(1).max(4096).refine(value => !value.includes("\0"));
const branch = z.string().min(1).max(1024).optional();
const path = z.string().min(1).max(16384).refine(value => !value.startsWith("/") && !value.includes("\0") && !value.split(/[\\/]/).includes(".."), "Expected a workspace-relative file path");
export const commitSchema = z.object({ sha: oid, shortSha: z.string(), subject: z.string(), author: z.string(), timestamp: z.number() }).strict();
export const selectionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("recent"), count: z.number().int().min(1).max(100) }).strict(),
  z.object({ kind: z.literal("since"), sha: oid }).strict(),
  z.object({ kind: z.literal("commit"), sha: oid }).strict(),
]);
const fileSchema = z.object({ path: z.string(), previousPath: z.string().nullable(), additions: z.number(), deletions: z.number(), changeKind: z.enum(["added", "copied", "deleted", "modified", "renamed", "type_changed"]), binary: z.boolean(), loadMode: z.enum(["auto", "on_demand", "too_large"]), origin: z.enum(["tracked", "untracked"]) });
const historyOutput = z.object({ commits: z.array(commitSchema), hasMore: z.boolean() }).strict();
const changesOutput = z.object({ from: oid, to: oid, label: z.string(), files: z.array(fileSchema), truncated: z.boolean() }).strict();
const patchOutput = z.object({ path: z.string(), patch: z.string(), truncated: z.boolean() }).strict();
const patchInput = { from: oid, to: oid, path, previousPath: path.nullable() };
const contentsOutput = z.object({ old: z.string(), next: z.string() }).strict();
const imagePath = z.string().max(4096).refine(value => validWorkspacePath(value) && isImagePath(value), "Expected a supported workspace-relative image path");
const imageInput = {
  path: imagePath, previousPath: z.string().max(4096).refine(validWorkspacePath).nullable(),
  target: z.discriminatedUnion("type", [
    z.object({ type: z.literal("uncommitted") }).strict(),
    z.object({ type: z.literal("all"), mergeBaseRef: oid }).strict(),
    z.object({ type: z.literal("range"), from: oid, to: oid }).strict(),
  ]),
};
export const hostContract = defineRpcContract({
  fetchOrigin: { input: z.object({ workspace }).strict(), output: z.object({ branches: z.array(z.string()) }).strict() },
  resolveWorkspace: { input: z.object({ workspace, customPath }).strict(), output: z.object({ path: workspace }).strict() },
  workingChanges: { input: z.object({ workspace, branch }).strict(), output: z.object({ files: z.array(fileSchema), truncated: z.boolean() }).strict() },
  workingPatch: { input: z.object({ workspace, path, untracked: z.boolean(), branch }).strict(), output: patchOutput },
  workingContents: { input: z.object({ workspace, path, previousPath: path.nullable(), branch }).strict(), output: contentsOutput },
  branches: { input: z.object({ workspace }).strict(), output: z.array(z.string()) },
  imageDiff: { input: z.object({ workspace, ...imageInput }).strict(), output: imagePairSchema },
  imageFile: { input: z.object({ workspace, path: imagePath }).strict(), output: imageSideSchema },
  history: { input: z.object({ workspace }).strict(), output: historyOutput },
  changes: { input: z.object({ workspace, selection: selectionSchema }).strict(), output: changesOutput },
  patch: { input: z.object({ workspace, ...patchInput }).strict(), output: patchOutput },
  contents: { input: z.object({ workspace, ...patchInput }).strict(), output: contentsOutput },
});
export const rpcContract = defineRpcContract({
  fetchOrigin: { input: z.object({ environmentId, customPath }).strict(), output: z.object({ branches: z.array(z.string()) }).strict() },
  resolveWorkspace: { input: z.object({ environmentId, customPath }).strict(), output: z.object({ path: workspace }).strict() },
  workingChanges: { input: z.object({ environmentId, customPath, branch }).strict(), output: z.object({ files: z.array(fileSchema), truncated: z.boolean() }).strict() },
  workingPatch: { input: z.object({ environmentId, customPath, path, untracked: z.boolean(), branch }).strict(), output: patchOutput },
  workingContents: { input: z.object({ environmentId, customPath, path, previousPath: path.nullable(), branch }).strict(), output: contentsOutput },
  customBranches: { input: z.object({ environmentId, customPath }).strict(), output: z.array(z.string()) },
  customHistory: { input: z.object({ environmentId, customPath }).strict(), output: historyOutput },
  customCommittedChanges: { input: z.object({ environmentId, customPath, selection: selectionSchema }).strict(), output: changesOutput },
  customCommittedPatch: { input: z.object({ environmentId, customPath, ...patchInput }).strict(), output: patchOutput },
  customCommittedContents: { input: z.object({ environmentId, customPath, ...patchInput }).strict(), output: contentsOutput },
  imageDiff: { input: z.object({ environmentId, ...imageInput }).strict(), output: imagePairSchema },
  imageFile: { input: z.object({ environmentId, path: imagePath }).strict(), output: imageSideSchema },
  history: { input: z.object({ environmentId }).strict(), output: historyOutput },
  committedChanges: { input: z.object({ environmentId, selection: selectionSchema }).strict(), output: changesOutput },
  committedPatch: { input: z.object({ environmentId, ...patchInput }).strict(), output: patchOutput },
  committedContents: { input: z.object({ environmentId, ...patchInput }).strict(), output: contentsOutput },
});
export type Commit = z.infer<typeof commitSchema>;
export type CommitSelection = z.infer<typeof selectionSchema>;
