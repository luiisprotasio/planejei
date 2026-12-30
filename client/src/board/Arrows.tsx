import { type RefObject, useEffect, useId, useRef } from "react";
import { type Arrow, arrowPaths, type Link, type Place } from "./arrows.ts";
import "./arrows.css";

const heads = ["plain", "on", "late"] as const;

/**
 * Layout position, not getBoundingClientRect: it ignores scrolling and the transforms of a card
 * that is still sliding to its new place, so the arrows point where the card will stop.
 */
function position(element: HTMLElement) {
  let left = 0;
  let top = 0;
  for (let node: HTMLElement | null = element; node; node = node.offsetParent as HTMLElement | null) {
    left += node.offsetLeft + (node === element ? 0 : node.clientLeft);
    top += node.offsetTop + (node === element ? 0 : node.clientTop);
  }
  return { left, top };
}

function cardBoxes(board: HTMLElement): Map<string, Place> {
  const origin = position(board);
  const boxes = new Map<string, Place>();
  for (const card of board.querySelectorAll<HTMLElement>("[data-subject], [data-ghost]")) {
    const code = (card.dataset.subject ?? card.dataset.ghost)!;
    const { offsetWidth: width, offsetHeight: height } = card;
    // A hidden card has no size.
    if (boxes.has(code) || (width === 0 && height === 0)) continue;
    const at = position(card);
    const left = at.left - origin.left - board.clientLeft;
    const top = at.top - origin.top - board.clientTop;
    boxes.set(code, { left, right: left + width, middle: top + height / 2, top, bottom: top + height });
  }
  return boxes;
}

/** Put it inside the board element. Each card is found by its data-subject, or data-ghost if it only floats there. */
export function Arrows({
  board,
  links,
  paths: toPaths = arrowPaths,
}: {
  board: RefObject<HTMLElement | null>;
  links: Link[];
  /** How the arrows go from one card to the other. */
  paths?: (links: Link[], boxes: ReadonlyMap<string, Place>) => Arrow[];
}) {
  const layer = useRef<SVGSVGElement>(null);
  const group = useRef<SVGGElement>(null);
  /** Kept between drawings: an arrow only fades from one state to the other if it is the same element. */
  const drawn = useRef(new Map<string, SVGPathElement>());
  const id = useId();

  // No dependencies: any render of the board may move a card. It is an effect, not a layout effect,
  // because the ref of a parent element is only set after the layout effects of its children.
  useEffect(() => {
    const root = board.current;
    const svg = layer.current;
    const paths = group.current;
    if (!root || !svg || !paths) return;

    const draw = () => {
      // Layout size, not scrollWidth/scrollHeight: those include cards still sliding via translate.
      const arrows = toPaths(links, cardBoxes(root));
      svg.setAttribute("width", String(root.offsetWidth));
      svg.setAttribute("height", String(root.offsetHeight));
      svg.classList.toggle("some", arrows.some((arrow) => arrow.on));
      const before = drawn.current;
      drawn.current = new Map();
      for (const arrow of arrows) {
        const key = `${arrow.from}>${arrow.to}${arrow.ghost ? "?" : ""}`;
        const path = before.get(key) ?? document.createElementNS("http://www.w3.org/2000/svg", "path");
        const head = arrow.ghost ? "plain" : arrow.on ? "on" : arrow.late ? "late" : "plain";
        path.setAttribute("d", arrow.d);
        path.setAttribute(
          "class",
          ["link", ...(["late", "ghost", "on", "leaving"] as const).filter((state) => arrow[state])].join(" "),
        );
        path.setAttribute("marker-end", `url("#${id}${head}")`);
        // Moving an element in the document would restart its fade.
        if (!path.isConnected) paths.append(path);
        before.delete(key);
        drawn.current.set(key, path);
      }
      for (const path of before.values()) path.remove();
    };
    draw();

    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(draw);
    for (const element of [root, ...root.children, ...root.querySelectorAll("[data-subject], [data-ghost]")]) {
      if (element !== svg) observer?.observe(element);
    }
    const fonts: FontFaceSet | undefined = document.fonts;
    fonts?.addEventListener("loadingdone", draw);
    return () => {
      observer?.disconnect();
      fonts?.removeEventListener("loadingdone", draw);
    };
  });

  return (
    <svg ref={layer} className="arrows" aria-hidden="true" focusable="false">
      <defs>
        {heads.map((head) => (
          <marker
            key={head}
            id={id + head}
            className={head}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth={head === "on" ? 15 : 11}
            markerHeight={head === "on" ? 15 : 11}
            markerUnits="userSpaceOnUse"
            orient="auto"
          >
            <path d="M0 0L10 5L0 10z" />
          </marker>
        ))}
      </defs>
      <g ref={group} />
    </svg>
  );
}
