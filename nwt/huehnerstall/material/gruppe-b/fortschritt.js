(function () {
  "use strict";
  const list = document.getElementById("groupb-checklist");
  if (!list) return;
  const fields = [...list.querySelectorAll("input[type=checkbox]")];
  const key = "smart-coop:gruppe-b:checkliste";
  const counter = list.querySelector("output");
  const progress = list.querySelector("progress");

  try {
    const checked = JSON.parse(localStorage.getItem(key) || "[]");
    if (Array.isArray(checked)) fields.forEach(field => { field.checked = checked.includes(field.value); });
  } catch (_) { /* The list also works when storage is unavailable. */ }

  function update() {
    const checked = fields.filter(field => field.checked).map(field => field.value);
    counter.textContent = `${checked.length} von ${fields.length} erledigt`;
    progress.value = checked.length;
    try { localStorage.setItem(key, JSON.stringify(checked)); } catch (_) { /* No persistence. */ }
  }

  list.addEventListener("change", update);
  update();
})();
