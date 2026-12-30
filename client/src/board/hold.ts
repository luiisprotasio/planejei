import "./hold.css";

/** How long to press before a period can be dragged on the phone (asked for by the user). */
export const HOLD_MS = 1000;
/** In pixels: a finger that stays still trembles about this much. */
const TREMBLE = 10;
/** The time of the exit in hold.css. */
const LEAVE = 200;

/**
 * Calls `begin` after the handle is pressed, still, for HOLD_MS. Meanwhile the outline of the
 * period is drawn. Letting go, moving, a second finger, Escape or another width gives up, and the click counts as usual.
 */
export function holdToDrag(start: PointerEvent, handle: HTMLElement, begin: () => void) {
  if (start.pointerType === "mouse" ? start.button !== 0 : !start.isPrimary) return;

  const outline = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  outline.setAttribute("class", "hold");
  outline.setAttribute("aria-hidden", "true");
  outline.style.setProperty("--hold", `${HOLD_MS}ms`);
  const line = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  // The corners of .ml-period. A length of 1 makes the speed the same in a short and in a long period.
  line.setAttribute("rx", "12");
  line.setAttribute("pathLength", "1");
  outline.append(line);
  handle.closest(".ml-period")?.append(outline);

  const width = window.innerWidth;
  const timer = setTimeout(() => {
    stop();
    outline.remove();
    if (handle.isConnected) begin();
  }, HOLD_MS);

  function stop() {
    clearTimeout(timer);
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", giveUp);
    window.removeEventListener("pointercancel", giveUp);
    window.removeEventListener("pointerdown", secondFinger, true);
    window.removeEventListener("keydown", escape);
    window.removeEventListener("resize", resize);
  }

  function giveUp() {
    stop();
    outline.classList.add("leaving");
    setTimeout(() => outline.remove(), LEAVE);
  }

  function move(event: PointerEvent) {
    if (event.pointerId !== start.pointerId) return;
    if (Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > TREMBLE) giveUp();
  }

  function secondFinger(event: PointerEvent) {
    if (event.pointerId !== start.pointerId) giveUp();
  }

  function escape(event: KeyboardEvent) {
    if (event.key === "Escape") giveUp();
  }

  function resize() {
    if (window.innerWidth !== width) giveUp();
  }

  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", giveUp);
  window.addEventListener("pointercancel", giveUp);
  window.addEventListener("pointerdown", secondFinger, true);
  window.addEventListener("keydown", escape);
  window.addEventListener("resize", resize);

  if (start.pointerType === "mouse") return;
  // On Android a long press opens a menu, which would take the finger away from the drag.
  const noMenu = (event: Event) => event.preventDefault();
  const release = () => {
    window.removeEventListener("contextmenu", noMenu);
    window.removeEventListener("pointerup", release);
    window.removeEventListener("pointercancel", release);
  };
  window.addEventListener("contextmenu", noMenu);
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
}
