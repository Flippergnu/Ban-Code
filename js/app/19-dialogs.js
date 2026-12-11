/* === js/app/19-dialogs.js — Modal dialogs: prompt / confirm / alert === */

function openModal(html) {
  $("#modal").innerHTML = html;
  $("#modal-overlay").classList.add("open");
}
function closeModal() {
  if (_modalLocked) return;
  $("#modal-overlay").classList.remove("open");
}
$("#modal-overlay").addEventListener("click", (e) => {
  if (e.target.id === "modal-overlay" && !_modalLocked) closeModal();
});
/* ---------- Ban Code in-app dialogs ---------- */
let _dialogCallback = null;

function finishDialog(value) {
  const cb = _dialogCallback;
  _dialogCallback = null;
  closeModal();
  if (typeof cb === "function") cb(value);
}

function appPrompt(title, defaultValue, callback, description = "") {
  _dialogCallback = callback;
  openModal(
    '<div class="ban-dialog">' +
      "<h2>" +
      esc(title) +
      "</h2>" +
      (description ? "<p>" + esc(description) + "</p>" : "") +
      '<input id="ban-dialog-input" type="text" value="' +
      esc(defaultValue || "") +
      '" autocomplete="off" spellcheck="false">' +
      '<div class="row">' +
      '<button class="btn" id="ban-dialog-cancel">Cancel</button>' +
      '<button class="btn primary" id="ban-dialog-ok">OK</button>' +
      "</div>" +
      "</div>",
  );
  const input = $("#ban-dialog-input");
  if (input) {
    input.focus();
    input.select();
    input.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        finishDialog(input.value);
      }
      if (e.key === "Escape") {
        e.preventDefault();
        finishDialog(null);
      }
    };
  }
  $("#ban-dialog-ok").onclick = () => finishDialog(input ? input.value : null);
  $("#ban-dialog-cancel").onclick = () => finishDialog(null);
}

function appConfirm(title, callback, description = "") {
  _dialogCallback = callback;
  openModal(
    '<div class="ban-dialog">' +
      "<h2>" +
      esc(title) +
      "</h2>" +
      (description ? "<p>" + esc(description) + "</p>" : "") +
      '<div class="row">' +
      '<button class="btn" id="ban-dialog-cancel">Cancel</button>' +
      '<button class="btn danger" id="ban-dialog-ok">Confirm</button>' +
      "</div>" +
      "</div>",
  );
  $("#ban-dialog-ok").onclick = () => finishDialog(true);
  $("#ban-dialog-cancel").onclick = () => finishDialog(false);
}

function appAlert(title, callback) {
  _dialogCallback = callback || function () {};
  openModal(
    '<div class="ban-dialog">' +
      "<h2>" +
      esc(title) +
      "</h2>" +
      '<div class="row"><button class="btn primary" id="ban-dialog-ok">OK</button></div>' +
      "</div>",
  );
  $("#ban-dialog-ok").onclick = () => finishDialog(true);
}

/* ---------- file io (open/save/export) ---------- */
