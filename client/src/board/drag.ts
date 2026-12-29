/** In pixels: less than this is a click. */
const SLACK = 6;
const EDGE = 48;
const STEP = 16;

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

  function scrollEdge() {
    const box = scroller.getBoundingClientRect();
    if (box.width <= 0) return false;
    if (lastX > box.right - EDGE) {
      scroller.scrollLeft += STEP;
      return true;
    }
    if (lastX < box.left + EDGE) {
      scroller.scrollLeft -= STEP;
      return true;
    }
    return false;
  }

  function tick() {
    frame = 0;
    if (!moving) return;
    if (scrollEdge()) place();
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
    scrollEdge();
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
    // The click that follows the release is not a press on the card.
    events.dragged();
    if (cancelledByKey) {
      // After Escape, the user may release the mouse button over the card much later.
      const onRelease = () => {
        window.removeEventListener("pointerup", onRelease);
        window.removeEventListener("pointercancel", onRelease);
        events.dragged();
      };
      window.addEventListener("pointerup", onRelease);
      window.addEventListener("pointercancel", onRelease);
    }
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
