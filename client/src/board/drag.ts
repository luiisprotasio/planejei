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

  function move(event: PointerEvent) {
    const x = event.clientX - start.clientX;
    const y = event.clientY - start.clientY;
    if (!moving && Math.hypot(x, y) < SLACK) return;
    moving = true;
    event.preventDefault();
    card.classList.add("dragging");
    const box = scroller.getBoundingClientRect();
    if (box.width > 0) {
      if (event.clientX > box.right - EDGE) scroller.scrollLeft += STEP;
      else if (event.clientX < box.left + EDGE) scroller.scrollLeft -= STEP;
    }
    card.style.translate = `${x + scroller.scrollLeft - scrolled}px ${y}px`;
    const column = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-column]") ?? null;
    over?.classList.remove("over");
    over = column;
    over?.classList.add("over");
  }

  function end(drop: boolean) {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", cancel);
    window.removeEventListener("keydown", escape);
    if (!moving) return;
    card.classList.remove("dragging");
    card.style.translate = "";
    over?.classList.remove("over");
    // The click that follows the release is not a press on the card.
    events.dragged();
    if (drop && over) events.drop(Number(over.dataset.column));
  }

  const up = () => end(true);
  const cancel = () => end(false);
  const escape = (event: KeyboardEvent) => {
    if (event.key === "Escape") end(false);
  };

  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", cancel);
  window.addEventListener("keydown", escape);
}
