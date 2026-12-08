import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { hostContract, rpcContract } from "../shared/contracts";
import { settingDescriptors } from "../shared/settings";

export default function plugin(bb: BbPluginApi) {
  bb.settings.define(settingDescriptors);
  const lifecycle = new AbortController();
  bb.onDispose(() => lifecycle.abort());
  const host = bb.hosts.experimental_client({ contract: hostContract });
  async function workspace(environmentId: string) {
    const environment = await bb.sdk.environments.get({ environmentId, signal: lifecycle.signal });
    if (!environment.path || !environment.isGitRepo) throw new Error("This environment has no Git workspace.");
    return { path: environment.path, hostId: environment.hostId };
  }
  async function customWorkspace(environmentId: string, customPath: string) {
    const target = await workspace(environmentId);
    const resolved = await host.call("resolveWorkspace", { workspace: target.path, customPath }, { hostId: target.hostId, signal: lifecycle.signal });
    return { ...target, path: resolved.path };
  }
  bb.rpc.register(rpcContract, {
    fetchOrigin: async ({ environmentId, customPath }) => {
      const target = await customWorkspace(environmentId, customPath);
      return host.call("fetchOrigin", { workspace: target.path }, { hostId: target.hostId, signal: lifecycle.signal });
    },
    resolveWorkspace: async ({ environmentId, customPath }) => {
      const target = await customWorkspace(environmentId, customPath);
      return { path: target.path };
    },
    workingChanges: async ({ environmentId, customPath, branch }) => {
      const target = await customWorkspace(environmentId, customPath);
      return host.call("workingChanges", { workspace: target.path, branch }, { hostId: target.hostId, signal: lifecycle.signal });
    },
    customBranches: async ({ environmentId, customPath }) => {
      const target = await customWorkspace(environmentId, customPath);
      return host.call("branches", { workspace: target.path }, { hostId: target.hostId, signal: lifecycle.signal });
    },
    workingPatch: async ({ environmentId, customPath, ...input }) => {
      const target = await customWorkspace(environmentId, customPath);
      return host.call("workingPatch", { workspace: target.path, ...input }, { hostId: target.hostId, signal: lifecycle.signal });
    },
    workingContents: async ({ environmentId, customPath, ...input }) => {
      const target = await customWorkspace(environmentId, customPath);
      return host.call("workingContents", { workspace: target.path, ...input }, { hostId: target.hostId, signal: lifecycle.signal });
    },
    customHistory: async ({ environmentId, customPath }) => {
      const target = await customWorkspace(environmentId, customPath);
      return host.call("history", { workspace: target.path }, { hostId: target.hostId, signal: lifecycle.signal });
    },
    customCommittedChanges: async ({ environmentId, customPath, selection }) => {
      const target = await customWorkspace(environmentId, customPath);
      return host.call("changes", { workspace: target.path, selection }, { hostId: target.hostId, signal: lifecycle.signal });
    },
    customCommittedPatch: async ({ environmentId, customPath, ...input }) => {
      const target = await customWorkspace(environmentId, customPath);
      return host.call("patch", { workspace: target.path, ...input }, { hostId: target.hostId, signal: lifecycle.signal });
    },
    customCommittedContents: async ({ environmentId, customPath, ...input }) => {
      const target = await customWorkspace(environmentId, customPath);
      return host.call("contents", { workspace: target.path, ...input }, { hostId: target.hostId, signal: lifecycle.signal });
    },
    imageDiff: async ({ environmentId, ...input }) => {
      const target = await workspace(environmentId);
      return host.call("imageDiff", { workspace: target.path, ...input }, { hostId: target.hostId, signal: lifecycle.signal });
    },
    imageFile: async ({ environmentId, path }) => {
      const target = await workspace(environmentId);
      return host.call("imageFile", { workspace: target.path, path }, { hostId: target.hostId, signal: lifecycle.signal });
    },
    history: async ({ environmentId }) => {
      const target = await workspace(environmentId);
      return host.call("history", { workspace: target.path }, { hostId: target.hostId, signal: lifecycle.signal });
    },
    committedChanges: async ({ environmentId, selection }) => {
      const target = await workspace(environmentId);
      return host.call("changes", { workspace: target.path, selection }, { hostId: target.hostId, signal: lifecycle.signal });
    },
    committedPatch: async ({ environmentId, ...input }) => {
      const target = await workspace(environmentId);
      return host.call("patch", { workspace: target.path, ...input }, { hostId: target.hostId, signal: lifecycle.signal });
    },
    committedContents: async ({ environmentId, ...input }) => {
      const target = await workspace(environmentId);
      return host.call("contents", { workspace: target.path, ...input }, { hostId: target.hostId, signal: lifecycle.signal });
    },
  });
}
