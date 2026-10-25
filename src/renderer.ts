/// <reference path="./global.d.ts" />

function render(): void {
  const el = document.getElementById("status");
  if (!el || !window.panel) return;
  el.textContent = `Electron ${window.panel.versions.electron} · Node ${window.panel.versions.node} · ${window.panel.platform}`;
}

render();
