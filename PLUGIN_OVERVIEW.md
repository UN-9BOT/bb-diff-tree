Keep large reviews organized by directory, with file counts and line statistics on every folder. Search paths, collapse unrelated areas, and open the file you want to inspect beside the tree.

## Review the right changes

Use **Repository path** to review a local nested Git repository or another worktree while staying in the same thread. Enter an absolute path or a path relative to the thread workspace; reset it with **Use thread workspace**. The selected path and comparison and tree choices are saved separately per tab and repository. The custom-path viewer supports branch comparisons, uncommitted changes, commit history, search and unified/split diffs; full-tree browsing and image previews remain available in the thread-workspace viewer.

Open Diff Tree again to create a separate tab with its own repository and review state.

In custom-path diffs, expand unchanged lines between changes and at file edges using the same controls as the thread-workspace viewer.

Use **Fetch origin** to update remote-tracking branches and, when possible, compare against the matching `origin/*` branch. Local branches and worktree files are not changed.

Choose all branch changes, uncommitted work, a range from a chosen starting commit through HEAD, or a single commit. Pick a comparison branch with BB's searchable branch picker. When BB recorded a branch's creation source, Diff Tree uses it as the automatic comparison default.

Return to a chat with its comparison, selected file, layout and folder expansion restored. Changes and Full tree remember their own selected paths and searches. Review state stays in this browser; file contents and chat drafts are not stored with it.

Image changes show Before/After versions with transparency backgrounds, dimensions and Fit / 100% zoom. PNG, JPEG, GIF, WebP, BMP, ICO, AVIF and SVG are supported up to 2 MiB per side; SVG keeps a text-diff option. Historical comparisons use pinned Git versions, and Worktree previews use the current file.

Switch between unified and split layouts. Expand unchanged lines in either direction to read surrounding code, with syntax highlighting that follows your BB theme. File type icons help distinguish source files, configuration, and documents.

## Browse the full worktree

Use **Worktree** to switch between changed paths and the full working-copy tree. Its badge shows **Diff** or **Full tree**. Browse unchanged files with syntax highlighting and line numbers; changed files offer **Diff** and **File** previews. Search paths on the workspace host, keep separate folder expansion states, and add file mentions from either view. File previews always show the live working copy, including during historical comparisons.

## Bring code into the conversation

Click, Shift-click, or drag across line numbers, then choose **Add to chat**. The selected diff fragment includes its file path, line coordinates, and comparison revision. Add a whole-file mention with the filename header button or Cmd/Ctrl+click in the tree. These actions append to your draft without sending it.

## Open files from chat

Choose BB's default file links, a separate Diff Tree button, or direct opening in Diff Tree. Optional routing works with workspace links and Open buttons in GenUI Changes cards. It reuses the viewer, reveals the selected file, and preserves modified clicks and inline diff expansion. BB's default behavior is selected initially.

## Adjust your viewer

Use **Settings → Diff Tree** to toggle file icons, choose the initial layout, adjust the code font and context expansion size, and control refresh on return. Smooth transitions show a quiet skeleton and fade in the ready diff; animations respect reduced-motion preferences. Background refreshes keep the loaded diff visible.

## Requirements and limits

Requires BB 0.46.1+, Plugin SDK 0.6.49+, and a Git workspace. Commit history runs read-only Git commands on the workspace's enrolled BB host. Fetch origin requires access to the configured remote and its Git credentials. No separate API key or icon download is needed.

This is a separate thread panel. Binary and oversized files show notices; full-file context and source previews are limited to 512 KiB per version and chat quotes to 500 diff rows. Worktree browsing honors Git ignore rules and BB's exclusions, with up to 10,000 paths per query; a partial-list notice prompts a narrower search. The plugin does not stage files, revert changes, or create commits.
