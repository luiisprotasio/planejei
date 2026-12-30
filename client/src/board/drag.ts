/** In pixels: less than this is a click. */
const SLACK = 6;
const EDGE = 48;
const STEP = 16;

function suppressClickAfterCancel(onRelease: () => void) {
  const finish = () => {
    window.removeEventListener("pointerup", finish);
    window.removeEventListener("pointercancel", finish);
    onRelease();
  };
  window.addEventListener("pointerup", finish);
  window.addEventListener("pointercancel", finish);
}

/** Captures the real scroll limit before any dragged translate can inflate scrollWidth. */
function measureMaxScroll(scroller: HTMLElement) {
  if (scroller.scrollWidth === 0 && scroller.clientWidth === 0) return Infinity;
  return Math.max(0, scroller.scrollWidth - scroller.clientWidth);
}

/**
 * A new width (turning the phone) changes the columns, so what was measured when the drag began no longer
 * holds. A change of height alone, as when the address bar comes and goes, does not count.
 */
function onWidthChange(callback: () => void) {
  const width = window.innerWidth;
  const resize = () => {
    if (window.innerWidth !== width) callback();
  };
  window.addEventListener("resize", resize);
  return () => window.removeEventListener("resize", resize);
}

function scrollEdge(scroller: HTMLElement, x: number, maxScroll: number) {
  const box = scroller.getBoundingClientRect();
  if (box.width <= 0) return false;
  if (x > box.right - EDGE) {
    const next = Math.min(maxScroll, scroller.scrollLeft + STEP);
    if (next === scroller.scrollLeft) return false;
    scroller.scrollLeft = next;
    return true;
  }
  if (x < box.left + EDGE) {
    const next = Math.max(0, scroller.scrollLeft - STEP);
    if (next === scroller.scrollLeft) return false;
    scroller.scrollLeft = next;
    return true;
  }
  return false;
}

/**
 * Drags a card with the mouse. On touch the same gesture scrolls the board, and moving is done in the window of
 * the card. The card follows the pointer without redrawing the board.
 */
export function startDrag(
  start: PointerEvent,
  card: HTMLElement,
  scroller: HTMLElement,
  events: { dragged(): void; drop(column: number): void },
) {
  if (start.pointerType !== "mouse" || start.button !== 0) return;
  const scrolled = scroller.scrollLeft;
  const maxScroll = measureMaxScroll(scroller);
  let moving = false;
  let over: HTMLElement | null = null;
  let lastX = start.clientX;
  let lastY = start.clientY;
  let frame = 0;

  function place() {
    card.style.translate = `${lastX - start.clientX + scroller.scrollLeft - scrolled}px ${lastY - start.clientY}px`;
    const column = document.elementFromPoint(lastX, lastY)?.closest<HTMLElement>("[data-column]") ?? null;
    over?.classList.remove("over");
    over = column;
    over?.classList.add("over");
  }

  function tick() {
    frame = 0;
    if (!moving) return;
    if (scrollEdge(scroller, lastX, maxScroll)) place();
    frame = requestAnimationFrame(tick);
  }

  function move(event: PointerEvent) {
    lastX = event.clientX;
    lastY = event.clientY;
    const x = lastX - start.clientX;
    const y = lastY - start.clientY;
    if (!moving && Math.hypot(x, y) < SLACK) return;
    if (!moving) {
      moving = true;
      // Not a class: React rewrites those when it redraws the card.
      card.dataset.dragging = "";
      scroller.classList.add("dragging");
      if (typeof requestAnimationFrame === "function") frame = requestAnimationFrame(tick);
    }
    event.preventDefault();
    scrollEdge(scroller, lastX, maxScroll);
    place();
  }

  /** `stillPressed` marks a cancel that comes before the release, whose click must not count. */
  function end(drop: boolean, stillPressed = false) {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", cancel);
    window.removeEventListener("keydown", escape);
    stopWatchingWidth();
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (!moving) return;
    moving = false;
    delete card.dataset.dragging;
    scroller.classList.remove("dragging");
    card.style.translate = "";
    over?.classList.remove("over");
    events.dragged();
    if (stillPressed) suppressClickAfterCancel(events.dragged);
    if (drop && over) events.drop(Number(over.dataset.column));
  }

  const up = () => end(true);
  const cancel = () => end(false);
  const escape = (event: KeyboardEvent) => {
    if (event.key === "Escape") end(false, true);
  };

  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", cancel);
  window.addEventListener("keydown", escape);
  const stopWatchingWidth = onWidthChange(() => end(false, true));
}

/**
 * Drags an entire period column by its handle, with both mouse and touch.
 * Sibling columns slide aside to open space at the target slot while dragging.
 * Dropping outside the board cancels the drag.
 */
export function startColumnDrag(
  start: PointerEvent,
  columnEl: HTMLElement,
  board: HTMLElement,
  scroller: HTMLElement,
  from: number,
  events: { dragged(): void; drop(to: number): void },
) {
  if (start.pointerType === "mouse" ? start.button !== 0 : !start.isPrimary) return;
  const cols = [...board.querySelectorAll<HTMLElement>("[data-column]")];
  if (cols.length <= 1) return;

  const scrolled = scroller.scrollLeft;
  const maxScroll = measureMaxScroll(scroller);
  const centers = cols.map((el) => el.offsetLeft + el.offsetWidth / 2);
  const stride = cols.length > 1 ? cols[1]!.offsetLeft - cols[0]!.offsetLeft : columnEl.offsetWidth;
  const startCenter = centers[from]!;

  let moving = false;
  let inside = true;
  let target = from;
  let lastX = start.clientX;
  let lastY = start.clientY;
  let frame = 0;

  function isInsideBoard() {
    const box = scroller.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) return true;
    return lastX >= box.left && lastX <= box.right && lastY >= box.top && lastY <= box.bottom;
  }

  function place() {
    const dx = lastX - start.clientX + scroller.scrollLeft - scrolled;
    columnEl.style.translate = `${dx}px 0px`;

    inside = isInsideBoard();
    if (!inside) {
      target = from;
      for (let i = 0; i < cols.length; i++) {
        if (i !== from) cols[i]!.style.translate = "";
      }
      return;
    }

    const center = startCenter + dx;
    let next = 0;
    for (let i = 0; i < centers.length; i++) {
      if (center > centers[i]!) next = i;
    }
    if (next < centers.length - 1 && center > (centers[next]! + centers[next + 1]!) / 2) {
      next += 1;
    }
    target = Math.max(0, Math.min(cols.length - 1, next));

    for (let i = 0; i < cols.length; i++) {
      if (i === from) continue;
      if (from < target && i > from && i <= target) {
        cols[i]!.style.translate = `${-stride}px 0px`;
      } else if (from > target && i >= target && i < from) {
        cols[i]!.style.translate = `${stride}px 0px`;
      } else {
        cols[i]!.style.translate = "";
      }
    }
  }

  function tick() {
    frame = 0;
    if (!moving) return;
    if (isInsideBoard() && scrollEdge(scroller, lastX, maxScroll)) place();
    frame = requestAnimationFrame(tick);
  }

  function move(event: PointerEvent) {
    if (event.pointerId !== start.pointerId) return;
    lastX = event.clientX;
    lastY = event.clientY;
    const x = lastX - start.clientX;
    const y = lastY - start.clientY;
    if (!moving && Math.hypot(x, y) < SLACK) return;
    if (!moving) {
      moving = true;
      board.classList.add("dragging-column");
      columnEl.classList.add("kol-dragging");
      scroller.classList.add("dragging");
      if (typeof requestAnimationFrame === "function") frame = requestAnimationFrame(tick);
    }
    event.preventDefault();
    if (isInsideBoard()) scrollEdge(scroller, lastX, maxScroll);
    place();
  }

  /** `stillPressed` marks a cancel that comes before the release, whose click must not count. */
  function end(drop: boolean, stillPressed = false) {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", cancel);
    window.removeEventListener("keydown", escape);
    stopWatchingWidth();
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (!moving) return;
    moving = false;
    board.classList.remove("dragging-column");
    columnEl.classList.remove("kol-dragging");
    scroller.classList.remove("dragging");
    for (const col of cols) col.style.translate = "";
    events.dragged();
    if (stillPressed) suppressClickAfterCancel(events.dragged);
    if (drop && inside && target !== from) events.drop(target);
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
  window.addEventListener("keydown", escape);
  const stopWatchingWidth = onWidthChange(() => end(false, true));
}
