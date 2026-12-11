/* === js/app/12-activitybar.js — Activity bar and sidebar views === */

const ACTIVITIES = [
  {
    id: "explorer",
    icon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4l1.2 1.5H19.5A1.5 1.5 0 0 1 21 9v7.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.5z"/></svg>',
    label: "Explorer",
  },
  {
    id: "search",
    icon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="11" cy="11" r="6.2"/><path d="m16 16 4.2 4.2"/></svg>',
    label: "Search",
  },
  {
    id: "extensions",
    icon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="8" height="8" rx="1.2"/><rect x="13" y="3" width="8" height="8" rx="1.2"/><rect x="13" y="13" width="8" height="8" rx="1.2"/><rect x="3" y="13" width="8" height="8" rx="1.2"/></svg>',
    label: "Extensions",
  },
  {
    id: "settings",
    icon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 1-2.1-.06l-.16-.1a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.2a2 2 0 0 1-1 1.72l-.15.08a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.16-.1a2 2 0 0 1 2.1-.06l.15.09a2 2 0 0 1 1 1.74V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 1 2.1.06l.16.1a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.2a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.16.1a2 2 0 0 1-2.1.06l-.15-.09a2 2 0 0 1-1-1.74V4a2 2 0 0 0-2-2Z"/><circle cx="12" cy="12" r="3"/></svg>',
    label: "Settings",
  },
];
function renderActivityBar() {
  $("#activitybar").innerHTML =
    ACTIVITIES.map(
      (a) =>
        '<div class="ab-wrap"><button class="act ' +
        (state.activityView === a.id ? "active" : "") +
        '" data-a="' +
        a.id +
        '">' +
        a.icon +
        '</button><span class="act-tip">' +
        a.label +
        "</span></div>",
    ).join("") +
    _extActivityButtons
      .map(
        (b) =>
          '<div class="ab-wrap"><button class="act ' +
          (b.view && state.activityView === b.view ? "active" : "") +
          '" data-extb="' +
          b.id +
          '">' +
          b.icon +
          '</button><span class="act-tip">' +
          esc(b.label || b.view || b.command) +
          "</span></div>",
      )
      .join("") +
    '<div class="spacer"></div><div class="ab-wrap"><button class="act" data-a="toggle" title="Toggle Sidebar"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg></button><span class="act-tip">Toggle Sidebar</span></div>';
  $$("#activitybar .act").forEach(
    (b) =>
      (b.onclick = () => {
        const eb = b.getAttribute("data-extb");
        if (eb) {
          const bt = _extActivityButtons.find((z) => z.id === eb);
          if (!bt) return;
          if (
            bt.view &&
            (_extViewDefs.has(bt.view) ||
              ACTIVITIES.some((a) => a.id === bt.view))
          ) {
            state.activityView = bt.view;
            state.sidebarVisible = true;
          } else if (bt.command) {
            runExtCommandById(bt.command);
            return;
          }
          renderActivityBar();
          renderSidebar();
          return;
        }
        const a = b.getAttribute("data-a");
        if (a === "toggle") {
          state.sidebarVisible = !state.sidebarVisible;
          renderSidebar();
          return;
        }
        state.activityView = a;
        if (!state.sidebarVisible) state.sidebarVisible = true;
        renderActivityBar();
        renderSidebar();
      }),
  );
}
function renderSidebar() {
  $("#sidebar").classList.toggle("open", state.sidebarVisible);
  if (!state.sidebarVisible) return;
  const head = $("#side-head"),
    body = $("#side-body");
  if (!body) return;
  switch (state.activityView) {
    case "explorer":
      head.textContent = "Explorer";
      renderExplorer();
      break;
    case "search":
      head.textContent = "Search";
      renderSearch(body);
      break;
    case "extensions":
      head.textContent = "Extensions";
      renderExtensions(body);
      break;
    case "settings":
      head.textContent = "Settings";
      renderSettings(body);
      break;
    default: {
      const v = _extViewDefs.get(state.activityView);
      if (v) {
        head.textContent = v.icon + " " + v.title;
        body.innerHTML = '<div class="ext-view">' + v.html + "</div>";
      } else {
        state.activityView = "explorer";
        renderSidebar();
      }
    }
  }
}

/* ---------- search ---------- */
