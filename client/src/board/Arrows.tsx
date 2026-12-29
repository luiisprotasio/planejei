import { type RefObject, useEffect, useId, useRef } from "react";
import { arrowPaths, type Box, type Link } from "./arrows.ts";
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

function cardBoxes(board: HTMLElement): Map<string, Box> {
  const origin = position(board);
  const boxes = new Map<string, Box>();
  for (const card of board.querySelectorAll<HTMLElement>("[data-subject]")) {
    const code = card.dataset.subject!;
    const { offsetWidth: width, offsetHeight: height } = card;
    // A hidden card has no size.
    if (boxes.has(code) || (width === 0 && height === 0)) continue;
    const at = position(card);
    const left = at.left - origin.left - board.clientLeft;
    const middle = at.top - origin.top - board.clientTop + height / 2;
    boxes.set(code, { left, right: left + width, middle });
  }
  return boxes;
}

/** Put it inside the board element. Each card is found by its data-subject. */
export function Arrows({
  board,
  links,
  selected,
}: {
  board: RefObject<HTMLElement | null>;
  links: Link[];
  selected: string | null;
}) {
  const layer = useRef<SVGSVGElement>(null);
  const group = useRef<SVGGElement>(null);
  const id = useId();

  // No dependencies: any render of the board may move a card. It is an effect, not a layout effect,
  // because the ref of a parent element is only set after the layout effects of its children.
  useEffect(() => {
    const root = board.current;
    const svg = layer.current;
    const paths = group.current;
    if (!root || !svg || !paths) return;

    const draw = () => {
      // Emptied first, so that the old drawing does not count as board content.
      svg.setAttribute("width", "0");
      svg.setAttribute("height", "0");
      const arrows = arrowPaths(links, cardBoxes(root), selected);
      svg.setAttribute("width", String(root.scrollWidth));
      svg.setAttribute("height", String(root.scrollHeight));
      svg.classList.toggle("some", arrows.some((arrow) => arrow.on));
      paths.replaceChildren(
        ...arrows.map((arrow) => {
          const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
          const head = arrow.on ? "on" : arrow.late ? "late" : "plain";
          path.setAttribute("d", arrow.d);
          path.setAttribute("class", `link${arrow.late ? " late" : ""}${arrow.on ? " on" : ""}`);
          path.setAttribute("marker-end", `url("#${id}${head}")`);
          return path;
        }),
      );
    };
    draw();

    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(draw);
    for (const element of [root, ...root.children, ...root.querySelectorAll("[data-subject]")]) {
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
            markerWidth={head === "on" ? 12 : 11}
            markerHeight={head === "on" ? 12 : 11}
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
