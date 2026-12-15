import React from "react";
import { useStore, allFiles, sortNodes, extOfName } from "../core/store";
import { fileIcon, folderIcon } from "../core/languages";
import { collectContributions } from "../core/extensions";

export default function Explorer() {
  const files = useStore((st) => st.files);
  const projectName = useStore((st) => st.projectName);
  const fsMode = useStore((st) => st.fsMode);
  const openProjectFolder = useStore((st) => st.openProjectFolder);
  const newFile = useStore((st) => st.newFile);
  const newFolder = useStore((st) => st.newFolder);
  const importFileList = useStore((st) => st.importFileList);
  const promptDialog = useStore((st) => st.promptDialog);
  const toast = useStore((st) => st.toast);
  const fileIcons = collectContributions(useStore((st) => st.extensions)).fileIcons;

  const addFiles = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.onchange = async () => {
      if (!input.files?.length) return;
      const { count } = await importFileList(input.files, { intoId: null, name: "Imported Files" });
      toast(`Imported ${count} file(s)`, "ok");
    };
    input.click();
  };

  return (
    <div className="explorer">
      <div className="exp-actions">
        <button title="New File" onClick={async () => { const n = await promptDialog({ title: "New File", placeholder: "name.js" }); if (n) newFile(n); }}>＋📄</button>
        <button title="New Folder" onClick={async () => { const n = await promptDialog({ title: "New Folder", placeholder: "folder" }); if (n) newFolder(n); }}>＋📁</button>
        <button title="Open Folder from disk (Chrome/Edge)" onClick={() => openProjectFolder()}>📂</button>
        <button title="Import files" onClick={addFiles}>⬆️</button>
      </div>
      <div className="exp-tree">
        {fsMode && <div className="exp-root"><span>📂</span> {projectName} <span className="badge">disk</span></div>}
        {!fsMode && <div className="exp-root"><span>🗂️</span> {projectName} <span className="badge">memory</span></div>}
        <TreeNodes nodes={sortNodes(files)} fileIcons={fileIcons} depth={0} />
        {!files.length && <div className="exp-empty">No files yet.<br />Use the buttons above or drop files here.</div>}
      </div>
    </div>
  );
}

function TreeNodes({ nodes, depth, fileIcons }) {
  return (
    <>
      {nodes.map((node) => (
        <TreeNode key={node.id} node={node} depth={depth} fileIcons={fileIcons} />
      ))}
    </>
  );
}

function TreeNode({ node, depth, fileIcons }) {
  const st = useStore();
  const expanded = st.expanded.has(node.id);
  const active = st.activeId === node.id && node.type === "file";
  const dirty = node.type === "file" && node.dirty;

  const onClick = (e) => {
    if (node.type === "folder") st.toggleFolder(node.id);
    else st.openFile(node.id);
  };

  const onContextMenu = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const items = [];
    if (node.type === "file") {
      items.push({ label: "Open", run: () => st.openFile(node.id) });
      items.push({ sep: true });
    } else {
      items.push({ label: "New File…", run: async () => { const n = await st.promptDialog({ title: "New File", placeholder: "name.js" }); if (n) st.newFile(n, "", node.id); } });
      items.push({ label: "New Folder…", run: async () => { const n = await st.promptDialog({ title: "New Folder", placeholder: "folder" }); if (n) st.newFolder(n, node.id); } });
      items.push({ sep: true });
    }
    items.push({ label: "Rename…", run: async () => { const n = await st.promptDialog({ title: `Rename ${node.name}`, default: node.name }); if (n) st.renameNode(node.id, n); } });
    items.push({ label: "Duplicate", run: () => st.duplicateNode(node.id) });        // v4 bug #6 fixed
    items.push({ label: "Copy Path", run: () => st.copyNodePath(node.id) });          // v4 bug #6 fixed
    items.push({ sep: true });
    items.push({ label: "Delete…", run: async () => {
      const ok = await st.confirmDialog({ title: "Delete", message: `Delete "${node.name}"${node.type === "folder" ? " and its contents" : ""}?`, danger: true });
      if (ok) st.deleteNode(node.id);
    } });
    st.openContextMenu(e.clientX, e.clientY, items);
  };

  return (
    <>
      <div
        className={`tree-row ${active ? "active" : ""}`}
        style={{ paddingLeft: 8 + depth * 14 }}
        onClick={onClick}
        onContextMenu={onContextMenu}
        title={node.name}
      >
        <span className="tree-caret">{node.type === "folder" ? (expanded ? "▾" : "▸") : ""}</span>
        <span className="tree-kind">
          {node.type === "folder" ? folderIcon(expanded) : fileIcon(node.name, fileIcons)}
        </span>
        <span className="tree-name">{node.name}</span>
        {dirty && <span className="tree-dirty">●</span>}
      </div>
      {node.type === "folder" && expanded && (
        <TreeNodes nodes={sortNodes(node.children || [])} depth={depth + 1} fileIcons={fileIcons} />
      )}
    </>
  );
}
