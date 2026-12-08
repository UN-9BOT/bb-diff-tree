import { experimental_defineHostEntry } from "@get-bb/plugin-sdk";
import { hostContract } from "../shared/contracts";
import { history, committedChanges, committedPatch, committedContents, workingChanges, workingPatch, workingContents, git, branches, fetchOrigin } from "./git-history";
import { resolve } from "node:path";

import { imageDiff, worktreeImage } from "./images";

export default experimental_defineHostEntry({
  contract: hostContract,
  handlers: {
    fetchOrigin: ({ workspace }, context) => fetchOrigin(workspace, context.signal),
    resolveWorkspace: async ({ workspace, customPath }, context) => ({ path: (await git(resolve(workspace, customPath), ["rev-parse", "--show-toplevel"], context.signal)).trim() }),
    workingChanges: ({ workspace, branch }, context) => workingChanges(workspace, context.signal, branch),
    workingPatch: ({ workspace, path, untracked, branch }, context) => workingPatch(workspace, path, untracked, context.signal, branch),
    workingContents: ({ workspace, ...input }, context) => workingContents(workspace, input, context.signal),
    branches: ({ workspace }, context) => branches(workspace, context.signal),
    imageDiff: ({ workspace, ...input }, context) => imageDiff(workspace, input, context.signal),
    imageFile: ({ workspace, path }, context) => worktreeImage(workspace, path, context.signal),
    history: ({ workspace }, context) => history(workspace, context.signal),
    changes: ({ workspace, selection }, context) => committedChanges(workspace, selection, context.signal),
    patch: ({ workspace, ...input }, context) => committedPatch(workspace, input, context.signal),
    contents: ({ workspace, ...input }, context) => committedContents(workspace, input, context.signal),
  },
});
