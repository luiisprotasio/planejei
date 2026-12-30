/** In pixels: less than this is a tap, not a drag. */
const SLACK = 6;
/** Viewport edge zone (top and bottom) that auto-scrolls the page while dragging. */
const EDGE = 72;
const STEP = 14;
/** Dwell time over a closed period before opening it automatically. */
const DWELL_MS = 450;

// The period under the finger gets data-over, not a class: React writes the class again when the period opens.

function suppressClickAfterCancel(onRelease: () => void) {
  const finish = () => {
    window.removeEventListener("pointerup", finish);
    window.removeEventListener("pointercancel", finish);
    onRelease();
  };
  window.addEventListener("pointerup", finish);
  window.addEventListener("pointercancel", finish);
}

function onWidthChange(callback: () => void) {
  const width = window.innerWidth;
  const resize = () => {
    if (window.innerWidth !== width) callback();
  };
  window.addEventListener("resize", resize);
  return () => window.removeEventListener("resize", resize);
}

function scrollPageEdge(y: number) {
  const vh = window.innerHeight;
  if (vh <= 0) return false;
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - vh);
  if (y > vh - EDGE && window.scrollY < maxScroll) {
    window.scrollBy(0, Math.min(STEP, maxScroll - window.scrollY));
    return true;
  }
  if (y < EDGE && window.scrollY > 0) {
    window.scrollBy(0, -Math.min(STEP, window.scrollY));
    return true;
  }
  return false;
}

function isInsideRect(rect: DOMRect, x: number, y: number) {
  if (rect.width <= 0 && rect.height <= 0) return true;
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

function sectionAt(list: HTMLElement, x: number, y: number): HTMLElement | null {
  if (!isInsideRect(list.getBoundingClientRect(), x, y)) return null;
  if (typeof document.elementFromPoint === "function") {
    const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-column]") ?? null;
    if (hit && list.contains(hit)) return hit;
  }
  const sections = [...list.querySelectorAll<HTMLElement>("[data-column]")];
  return (
    sections.find((sec) => {
      const r = sec.getBoundingClientRect();
      return y >= r.top && y <= r.bottom;
    }) ?? null
  );
}

/**
 * Drags a subject row vertically by its grip handle on mobile (touch or mouse).
 * Auto-scrolls the page near the top and bottom edges, opens a closed period on dwell,
 * allows dropping on a closed period, and cancels on outside drop, pointercancel,
 * second finger, width change (rotation) or Escape.
 */
export function startMobileCardDrag(
  start: PointerEvent,
  rowEl: HTMLElement,
  listEl: HTMLElement,
  events: {
    openPeriod(column: number): void;
    dragged(): void;
    drop(column: number): void;
  },
) {
  if (start.pointerType === "mouse" ? start.button !== 0 : !start.isPrimary) return;

  let moving = false;
  let over: HTMLElement | null = null;
  let lift: HTMLElement | null = null;
  let offsetY = 0;
  let lastX = start.clientX;
  let lastY = start.clientY;
  let frame = 0;
  let dwellTimer: ReturnType<typeof setTimeout> | undefined;
  let dwellColumn: number | null = null;

  function clearDwell() {
    clearTimeout(dwellTimer);
    dwellTimer = undefined;
    dwellColumn = null;
  }

  function createLift() {
    const rect = rowEl.getBoundingClientRect();
    offsetY = start.clientY - rect.top;
    const wrapper = document.createElement("div");
    wrapper.className = "ml-lift";
    wrapper.setAttribute("aria-hidden", "true");
    wrapper.style.left = `${rect.left}px`;
    wrapper.style.width = `${rect.width}px`;
    wrapper.style.top = `${rect.top}px`;
    const clone = rowEl.cloneNode(true) as HTMLElement;
    clone.removeAttribute("data-dragging");
    wrapper.appendChild(clone);
    document.body.appendChild(wrapper);
    lift = wrapper;
  }

  function updateTarget() {
    if (lift) lift.style.top = `${lastY - offsetY}px`;
    const hit = sectionAt(listEl, lastX, lastY);
    if (hit !== over) {
      over?.removeAttribute("data-over");
      over = hit;
      over?.setAttribute("data-over", "");
      clearDwell();
      if (over && over.dataset.open !== "true") {
        const col = Number(over.dataset.column);
        dwellColumn = col;
        dwellTimer = setTimeout(() => {
          if (moving && dwellColumn === col) events.openPeriod(col);
        }, DWELL_MS);
      }
    }
  }

  function tick() {
    frame = 0;
    if (!moving) return;
    if (scrollPageEdge(lastY)) updateTarget();
    frame = requestAnimationFrame(tick);
  }

  function move(event: PointerEvent) {
    if (event.pointerId !== start.pointerId) return;
    lastX = event.clientX;
    lastY = event.clientY;
    if (!moving && Math.hypot(lastX - start.clientX, lastY - start.clientY) < SLACK) return;
    if (!moving) {
      moving = true;
      rowEl.dataset.dragging = "";
      createLift();
      if (typeof requestAnimationFrame === "function") frame = requestAnimationFrame(tick);
    }
    event.preventDefault();
    scrollPageEdge(lastY);
    updateTarget();
  }

  function secondFinger(event: PointerEvent) {
    if (event.pointerId !== start.pointerId) end(false, true);
  }

  function end(drop: boolean, stillPressed = false) {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", cancel);
    window.removeEventListener("pointerdown", secondFinger, true);
    window.removeEventListener("keydown", escape);
    stopWatchingWidth();
    clearDwell();
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (!moving) return;
    moving = false;
    delete rowEl.dataset.dragging;
    lift?.remove();
    lift = null;
    const targetCol = over ? Number(over.dataset.column) : null;
    over?.removeAttribute("data-over");
    over = null;
    events.dragged();
    if (stillPressed) suppressClickAfterCancel(events.dragged);
    if (drop && targetCol !== null) events.drop(targetCol);
  }

  const up = (event: PointerEvent) => {
    if (event.pointerId === start.pointerId) end(true);
  };
  const cancel = (event: PointerEvent) => {
    if (event.pointerId === start.pointerId) end(false);
  };
  const escape = (event: KeyboardEvent) => {
    if (event.key === "Escape") end(false, true);
  };

  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", cancel);
  window.addEventListener("pointerdown", secondFinger, true);
  window.addEventListener("keydown", escape);
  const stopWatchingWidth = onWidthChange(() => end(false, true));
}

/**
 * Drags a period section vertically by its handle on mobile (touch or mouse).
 * Dropping outside the list, pointercancel, second finger, width change or Escape cancels.
 */
export function startMobilePeriodDrag(
  start: PointerEvent,
  sectionEl: HTMLElement,
  listEl: HTMLElement,
  from: number,
  events: { dragged(): void; drop(to: number): void },
) {
  if (start.pointerType === "mouse" ? start.button !== 0 : !start.isPrimary) return;
  const sections = [...listEl.querySelectorAll<HTMLElement>("[data-column]")];
  if (sections.length <= 1) return;

  let moving = false;
  let over: HTMLElement | null = null;
  let target: number | null = null;
  let lastX = start.clientX;
  let lastY = start.clientY;
  let frame = 0;

  function updateTarget() {
    const inside = isInsideRect(listEl.getBoundingClientRect(), lastX, lastY);
    if (!inside) {
      over?.removeAttribute("data-over");
      over = null;
      target = null;
      return;
    }
    const currentSections = [...listEl.querySelectorAll<HTMLElement>("[data-column]")];
    let hit: HTMLElement | null = null;
    for (const sec of currentSections) {
      const r = sec.getBoundingClientRect();
      if (lastY >= r.top && lastY <= r.bottom) {
        hit = sec;
        break;
      }
    }
    if (!hit && currentSections.length > 0) {
      // Closest section by vertical center when pointer is in the gap between sections.
      let bestDist = Infinity;
      for (const sec of currentSections) {
        const r = sec.getBoundingClientRect();
        const dist = Math.abs(lastY - (r.top + r.height / 2));
        if (dist < bestDist) {
          bestDist = dist;
          hit = sec;
        }
      }
    }
    if (hit !== over) {
      over?.removeAttribute("data-over");
      over = hit;
      if (over && Number(over.dataset.column) !== from) over.setAttribute("data-over", "");
    }
    target = over ? Number(over.dataset.column) : null;
  }

  function tick() {
    frame = 0;
    if (!moving) return;
    if (scrollPageEdge(lastY)) updateTarget();
    frame = requestAnimationFrame(tick);
  }

  function move(event: PointerEvent) {
    if (event.pointerId !== start.pointerId) return;
    lastX = event.clientX;
    lastY = event.clientY;
    if (!moving && Math.hypot(lastX - start.clientX, lastY - start.clientY) < SLACK) return;
    if (!moving) {
      moving = true;
      sectionEl.dataset.dragging = "";
      if (typeof requestAnimationFrame === "function") frame = requestAnimationFrame(tick);
    }
    event.preventDefault();
    scrollPageEdge(lastY);
    updateTarget();
  }

  function secondFinger(event: PointerEvent) {
    if (event.pointerId !== start.pointerId) end(false, true);
  }

  function end(drop: boolean, stillPressed = false) {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", cancel);
    window.removeEventListener("pointerdown", secondFinger, true);
    window.removeEventListener("keydown", escape);
    stopWatchingWidth();
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (!moving) return;
    moving = false;
    delete sectionEl.dataset.dragging;
    over?.removeAttribute("data-over");
    over = null;
    const to = target;
    target = null;
    events.dragged();
    if (stillPressed) suppressClickAfterCancel(events.dragged);
    if (drop && to !== null && to !== from) events.drop(to);
  }

  const up = (event: PointerEvent) => {
    if (event.pointerId === start.pointerId) end(true);
  };
  const cancel = (event: PointerEvent) => {
    if (event.pointerId === start.pointerId) end(false);
  };
  const escape = (event: KeyboardEvent) => {
    if (event.key === "Escape") end(false, true);
  };

  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", cancel);
  window.addEventListener("pointerdown", secondFinger, true);
  window.addEventListener("keydown", escape);
  const stopWatchingWidth = onWidthChange(() => end(false, true));
}
