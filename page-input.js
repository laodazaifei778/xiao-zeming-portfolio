"use strict";

// The page controller owns transition timing, bounds and navigation state.
window.bindPageInput = function bindPageInput({ enabled, step, go, menuOpen }) {
  const controller = new AbortController();
  const { signal } = controller;
  const controls = "button, a[href], summary, [role=button]";

  function available(event) {
    const target = event.target;
    const overDemo = event.type === 'wheel' && target.closest?.('.bridge-story, .edit-strip') && !window.document?.fullscreenElement;
    return enabled() && !menuOpen() && !event.defaultPrevented &&
      !event.ctrlKey && !event.metaKey && !event.altKey &&
      !window.document?.fullscreenElement && !target.closest?.('dialog') && !target.isContentEditable &&
      (overDemo || !target.closest?.("input, textarea, select, video, audio, [role=slider]"));
  }

  // Let a native scroller finish first. A new gesture at its edge turns the page.
  function canScroll(target, direction) {
    let panel = target.closest?.("[data-scrollable]");
    while (panel) {
      const remaining = panel.scrollHeight - panel.clientHeight - panel.scrollTop;
      if (direction > 0 ? remaining > 1 : panel.scrollTop > 1) return true;
      panel = panel.parentElement?.closest("[data-scrollable]");
    }
    return false;
  }

  let lastWheel = -Infinity;
  let direction = 0;
  let distance = 0;
  let consumed = false;
  window.addEventListener("wheel", event => {
    const { deltaMode, deltaX, deltaY, timeStamp } = event;
    if (event.shiftKey || Math.abs(deltaY) <= Math.abs(deltaX)) return;
    const sign = Math.sign(deltaY);
    if (timeStamp - lastWheel > 170 || sign !== direction) {
      distance = 0;
      consumed = false;
    }
    lastWheel = timeStamp;
    direction = sign;
    if (!available(event) || canScroll(event.target, sign)) {
      consumed = true;
      return;
    }
    if (event.cancelable) event.preventDefault();
    if (consumed) return;
    // Lines and pages are discrete wheel steps. Accumulate small trackpad deltas
    // and ignore the remainder of the same fling, even after the animation ends.
    distance += Math.abs(deltaY);
    if (deltaMode === 0 && distance < 26) return;
    consumed = true;
    step(sign);
  }, { passive: false, signal });

  window.addEventListener("keydown", event => {
    if (!available(event) || event.repeat || event.isComposing) return;
    const key = event.key;
    if (event.shiftKey && key !== " ") return;
    if (key === " " && event.target.closest?.(controls)) return;
    let sign;
    switch (key) {
      case "ArrowUp": case "PageUp": case "Home": sign = -1; break;
      case "ArrowDown": case "PageDown": case "End": sign = 1; break;
      case " ": sign = event.shiftKey ? -1 : 1; break;
      default: return;
    }
    if (canScroll(event.target, sign)) return;
    event.preventDefault();
    if (key === "Home" || key === "End") go(sign < 0 ? 1 : 9);
    else step(sign);
  }, { signal });

  let swipe = null;
  window.addEventListener("touchstart", event => {
    swipe = null;
    if (event.touches.length !== 1 || !available(event) ||
        (event.target.closest?.(controls) && !event.target.closest?.('.grade-card, .wall-tile')) ||
        window.visualViewport?.scale > 1.01) return;
    const point = event.touches[0];
    swipe = {
      id: point.identifier, x: point.clientX, y: point.clientY,
      up: canScroll(event.target, -1), down: canScroll(event.target, 1)
    };
  }, { passive: true, signal });
  window.addEventListener("touchcancel", () => { swipe = null; }, { passive: true, signal });
  window.addEventListener("touchend", event => {
    const start = swipe;
    swipe = null;
    if (!start || event.touches.length || !available(event) || window.visualViewport?.scale > 1.01) return;
    const point = event.changedTouches[0];
    if (!point || point.identifier !== start.id) return;
    const dy = start.y - point.clientY;
    const threshold = Math.max(38, Math.min(64, window.innerHeight * 0.065));
    if (Math.abs(dy) < threshold || Math.abs(dy) < Math.abs(point.clientX - start.x) * 1.3) return;
    if (dy > 0 ? start.down : start.up) return;
    if (step(Math.sign(dy)) && event.cancelable) event.preventDefault();
  }, { passive: false, signal });

  return () => controller.abort();
};
