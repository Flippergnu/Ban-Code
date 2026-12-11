/* === js/app/13-search.js — Project-wide search panel === */

function doSearch(q) {
  const out = [];
  const walk = (n) => {
    n.forEach((x) => {
      if (x.type === "file" && x.content && !x.binary) {
        try {
          x.content.split("\n").forEach((line, i) => {
            if (line.toLowerCase().includes(q.toLowerCase()))
              out.push({ fileId: x.id, line: i + 1, content: line.trim() });
          });
        } catch (e) {}
      }
      if (x.children) walk(x.children);
    });
  };
  walk(state.fileList);
  return out;
}
function escRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function mark(text, q) {
  if (!q.trim()) return esc(text);
  return esc(text).replace(
    new RegExp("(" + escRegex(q) + ")", "gi"),
    '<mark class="mark">$1</mark>',
  );
}
function renderSearch(body) {
  body.innerHTML =
    '<input id="srch-in" placeholder="Search files..." style="width:100%;background:var(--inputBg);border:1px solid var(--inputBorder);outline:none;color:var(--fg);padding:10px 12px;border-radius:8px;margin-bottom:10px"><div class="muted" style="font-size:12px;padding:0 2px 8px;min-height:14px" id="srch-count"></div><div id="srch-res"></div>';
  const inp = $("#srch-in");
  inp.focus();
  const run = () => {
    const q = inp.value.trim();
    const res = q ? doSearch(q) : [];
    $("#srch-count").textContent = q
      ? res.length +
        " results in " +
        new Set(res.map((r) => r.fileId)).size +
        " files"
      : "";
    const box = $("#srch-res");
    if (!q) {
      box.innerHTML = "";
      return;
    }
    if (!res.length) {
      box.innerHTML =
        '<div class="muted" style="text-align:center;padding:20px">No results</div>';
      return;
    }
    const by = {};
    res.forEach((r) => {
      (by[r.fileId] = by[r.fileId] || []).push(r);
    });
    box.innerHTML = Object.entries(by)
      .map(([id, rs]) => {
        const node = findNode(state.fileList, id);
        const nm = node ? node.name : "?";
        return (
          '<div style="margin-bottom:4px"><div style="padding:3px 6px;color:var(--fg);font-size:12px">' +
          fileIcon(nm) +
          " " +
          esc(nm) +
          ' <span class="pillow">' +
          rs.length +
          "</span></div>" +
          rs
            .map(
              (r) =>
                '<div class="srch-res-line" data-go="' +
                id +
                '" data-line="' +
                r.line +
                '" data-q="' +
                esc(q) +
                '"><span class="ln">:' +
                r.line +
                "</span><code>" +
                mark(r.content, q) +
                "</code></div>",
            )
            .join("") +
          "</div>"
        );
      })
      .join("");
    $$("#srch-res [data-go]").forEach(
      (el) =>
        (el.onclick = () => {
          const n = findNode(state.fileList, el.getAttribute("data-go"));
          if (n)
            openNode(n, {
              line: +el.getAttribute("data-line"),
              query: el.getAttribute("data-q"),
            });
        }),
    );
  };
  inp.addEventListener("input", run);
  run();
}

/* ---------- themes ---------- */
