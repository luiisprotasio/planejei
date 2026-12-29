/** In pixels: less than this is a click. */
const SLACK = 6;
const EDGE = 48;
const STEP = 16;

function suppressClickAfterEscape(onRelease: () => void) {
  const finish = () => {
    window.removeEventListener("pointerup", finish);
    window.removeEventListener("pointercancel", finish);
    onRelease();
  };
  window.addEventListener("pointerup", finish);
  window.addEventListener("pointercancel", finish);
}

function scrollEdge(scroller: HTMLElement, x: number) {
  const box = scroller.getBoundingClientRect();
  if (box.width <= 0) return false;
  if (x > box.right - EDGE) {
    scroller.scrollLeft += STEP;
    return true;
  }
  if (x < box.left + EDGE) {
    scroller.scrollLeft -= STEP;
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
    if (scrollEdge(scroller, lastX)) place();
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
      card.classList.add("dragging");
      if (typeof requestAnimationFrame === "function") frame = requestAnimationFrame(tick);
    }
    event.preventDefault();
    scrollEdge(scroller, lastX);
    place();
  }

  function end(drop: boolean, cancelledByKey = false) {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", cancel);
    window.removeEventListener("keydown", escape);
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (!moving) return;
    moving = false;
    card.classList.remove("dragging");
    card.style.translate = "";
    over?.classList.remove("over");
    events.dragged();
    if (cancelledByKey) suppressClickAfterEscape(events.dragged);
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
}

/**
 * Drags an entire period column by its handle, with both mouse and touch.
 * Sibling columns slide aside to open space at the target slot while dragging.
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
  const centers = cols.map((el) => el.offsetLeft + el.offsetWidth / 2);
  const stride = cols.length > 1 ? cols[1]!.offsetLeft - cols[0]!.offsetLeft : columnEl.offsetWidth;
  const startCenter = centers[from]!;

  let moving = false;
  let target = from;
  let lastX = start.clientX;
  let lastY = start.clientY;
  let frame = 0;

  function place() {
    const dx = lastX - start.clientX + scroller.scrollLeft - scrolled;
    columnEl.style.translate = `${dx}px 0px`;

    const center = startCenter + dx;
    let next = 0;
    for (let i = 0; i < centers.length; i++) {
      if (center > centers[i]!) next = i;
    }
    // Refine around current slot using midpoints so crossing halfway shifts smoothly.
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
    if (scrollEdge(scroller, lastX)) place();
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
      if (typeof requestAnimationFrame === "function") frame = requestAnimationFrame(tick);
    }
    event.preventDefault();
    scrollEdge(scroller, lastX);
    place();
  }

  function end(drop: boolean, cancelledByKey = false) {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", cancel);
    window.removeEventListener("keydown", escape);
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (!moving) return;
    moving = false;
    board.classList.remove("dragging-column");
    columnEl.classList.remove("kol-dragging");
    for (const col of cols) col.style.translate = "";
    events.dragged();
    if (cancelledByKey) suppressClickAfterEscape(events.dragged);
    if (drop && target !== from) events.drop(target);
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
}
