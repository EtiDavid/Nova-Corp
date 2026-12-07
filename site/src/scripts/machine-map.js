// Focused-map viewer (v2 §5.3, correction MAP-01). The same behaviour as the homepage map viewer in
// project-map.js — fit, zoom about a point, drag/touch pan, pinch, ctrl+wheel, keyboard, fullscreen — but scoped to
// each [data-mm-viewer] figure, so several maps on one page keep independent controls.
// The map keeps its desktop arrangement on every screen: below the canvas minimum width the viewer scales and pans
// the same diagram instead of restacking it. Markup and links are server-rendered; this only enhances them.
const MAX = 2;

function setup(fig) {
  if (fig.dataset.mmReady) return;
  fig.dataset.mmReady = "1";
  const viewer = fig.querySelector(".mm-viewer");
  const scroll = fig.querySelector(".mm-scroll");
  const canvas = fig.querySelector("[data-mm-canvas]");
  const btn = (k) => fig.querySelector(`[data-mm-${k}]`);
  const level = btn("level"), zin = btn("in"), zout = btn("out"), fitBtn = btn("fit"), expandBtn = btn("expand");
  let zoom = 1, fit = 1, natural = 0, userZoomed = false, expanded = false, returnFocus = null;
  fig.classList.add("mm-enhanced");

  const minWidth = () => parseFloat(getComputedStyle(canvas).getPropertyValue("--mm-min")) || 0;
  function measure() {
    natural = Math.max(scroll.clientWidth, minWidth());
    canvas.style.width = natural + "px";
    fit = Math.min(1, scroll.clientWidth / natural);
  }
  function setZoom(z, anchorX = scroll.clientWidth / 2, anchorY = 0) {
    const next = Math.max(fit, Math.min(MAX, z));
    const cx = (scroll.scrollLeft + anchorX) / zoom, cy = (scroll.scrollTop + anchorY) / zoom;
    zoom = next;
    canvas.style.zoom = String(zoom);
    scroll.scrollLeft = cx * zoom - anchorX;
    if (expanded) scroll.scrollTop = cy * zoom - anchorY;
    level.textContent = Math.round(zoom * 100) + "%";
    zout.disabled = zoom <= fit + 0.001;
    zin.disabled = zoom >= MAX - 0.001;
    fig.classList.toggle("mm-zoomed", zoom > fit + 0.001);
  }
  function applyFit(force) {
    const before = zoom;
    canvas.style.zoom = "1";
    zoom = 1;
    measure();
    if (force || !userZoomed) { userZoomed = false; setZoom(fit); scroll.scrollLeft = 0; scroll.scrollTop = 0; }
    else setZoom(before);
  }

  zin.addEventListener("click", () => { userZoomed = true; setZoom(zoom * 1.25); });
  zout.addEventListener("click", () => { userZoomed = true; setZoom(zoom / 1.25); });
  fitBtn.addEventListener("click", () => applyFit(true));
  scroll.addEventListener("keydown", (e) => {
    if (e.target !== scroll) return;
    if (e.key === "+" || e.key === "=") { e.preventDefault(); zin.click(); }
    else if (e.key === "-" || e.key === "_") { e.preventDefault(); zout.click(); }
    else if (e.key === "0") { e.preventDefault(); applyFit(true); }
  });
  // Trackpad pinch arrives as ctrl+wheel; a plain wheel keeps scrolling the page.
  scroll.addEventListener("wheel", (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault(); userZoomed = true;
    const r = scroll.getBoundingClientRect();
    setZoom(zoom * Math.exp(-e.deltaY / 300), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });

  // Mouse drag pans — also when it starts on a machine card, since cards fill most of a focused map — and two
  // pointers pinch. A drag never navigates; a plain click still does. One-finger touch uses native scrolling.
  const pts = new Map(); let drag = null, pinch = null, moved = false;
  const isControl = (t) => t.closest("button,select,input,summary");
  scroll.addEventListener("dragstart", (e) => e.preventDefault());
  scroll.addEventListener("pointerdown", (e) => {
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = false;
    if (pts.size === 2) {
      const [a, b] = [...pts.values()], r = scroll.getBoundingClientRect();
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: zoom, mx: (a.x + b.x) / 2 - r.left, my: (a.y + b.y) / 2 - r.top };
      drag = null; return;
    }
    if (e.pointerType === "mouse" && e.button === 0 && !isControl(e.target)) {
      const host = expanded ? scroll : document.scrollingElement;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sl: scroll.scrollLeft, host, st: host.scrollTop, captured: false };
    }
  });
  scroll.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size === 2) {
      const [a, b] = [...pts.values()];
      userZoomed = true; moved = true;
      setZoom(pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, pinch.mx, pinch.my);
      return;
    }
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!moved && Math.abs(dx) + Math.abs(dy) > 4) {
        moved = true; scroll.classList.add("grabbing");
        // Capture only once it is a real drag, so a plain click on a card still reaches its link.
        if (!drag.captured) { scroll.setPointerCapture(drag.id); drag.captured = true; }
      }
      if (moved) { scroll.scrollLeft = drag.sl - dx; drag.host.scrollTop = drag.st - dy; }
    }
  });
  const end = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (drag) { drag = null; scroll.classList.remove("grabbing"); } };
  scroll.addEventListener("pointerup", end);
  scroll.addEventListener("pointercancel", end);
  // A drag or pinch that ends over a link must not navigate; a tap or click still does.
  scroll.addEventListener("click", (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  // iOS Safari pinch (no ctrl+wheel there).
  let gz = 1;
  scroll.addEventListener("gesturestart", (e) => { e.preventDefault(); gz = zoom; });
  scroll.addEventListener("gesturechange", (e) => { e.preventDefault(); userZoomed = true; setZoom(gz * e.scale); });

  // Planned components: tap or Enter shows the note; nothing navigates.
  const notes = () => [...fig.querySelectorAll('button.node.unbuilt[aria-expanded="true"]')];
  fig.addEventListener("click", (e) => {
    const b = e.target.closest("button.node.unbuilt");
    notes().forEach((o) => { if (o !== b) o.setAttribute("aria-expanded", "false"); });
    if (b) b.setAttribute("aria-expanded", String(b.getAttribute("aria-expanded") !== "true"));
  });
  fig.addEventListener("focusout", (e) => { const b = e.target.closest?.("button.node.unbuilt"); if (b) b.setAttribute("aria-expanded", "false"); });

  // Fullscreen: the same map filling the viewport, a visible exit, Escape closes, focus returns.
  function setExpanded(on) {
    expanded = on;
    viewer.classList.toggle("is-fullscreen", on);
    document.documentElement.classList.toggle("mm-locked", on);
    expandBtn.textContent = on ? "Exit fullscreen ✕" : "Fullscreen ⤢";
    expandBtn.setAttribute("aria-pressed", String(on));
    if (on) { viewer.setAttribute("role", "dialog"); viewer.setAttribute("aria-modal", "true"); viewer.setAttribute("aria-label", fig.querySelector("figcaption").textContent.trim()); returnFocus = document.activeElement; expandBtn.focus(); }
    else { viewer.removeAttribute("role"); viewer.removeAttribute("aria-modal"); viewer.removeAttribute("aria-label"); if (returnFocus && returnFocus !== expandBtn) returnFocus.focus?.(); else expandBtn.focus(); }
    requestAnimationFrame(() => applyFit(true));
  }
  expandBtn.addEventListener("click", () => setExpanded(!expanded));
  fig.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (notes().length) { notes().forEach((o) => o.setAttribute("aria-expanded", "false")); return; }
    if (expanded) { e.preventDefault(); setExpanded(false); }
  });
  // Keep keyboard focus inside the expanded map.
  viewer.addEventListener("keydown", (e) => {
    if (!expanded || e.key !== "Tab") return;
    const f = [...viewer.querySelectorAll("a[href],button:not([disabled]),[tabindex='0']")].filter((x) => x.offsetParent !== null || x === scroll);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  // Refit only when the available width changes (zooming changes the height, which must not loop).
  let lastW = scroll.clientWidth;
  new ResizeObserver(() => { if (scroll.clientWidth !== lastW) { lastW = scroll.clientWidth; requestAnimationFrame(() => applyFit(false)); } }).observe(scroll);
  applyFit(true);
}

const init = () => document.querySelectorAll("[data-mm-viewer]").forEach(setup);
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
// Escape anywhere closes an expanded map, even if focus left it.
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  const open = document.querySelector(".mm-viewer.is-fullscreen");
  if (open && !open.contains(document.activeElement)) open.querySelector("[data-mm-expand]")?.click();
});
