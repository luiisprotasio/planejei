import { Component, createRef, type ComponentProps } from "react";

type Places = Map<string, DOMRect>;

/**
 * What has data-slide goes from its old place to the new one, and what is new fades in. The names must not
 * repeat. It reads the old places right before the page changes, so a change in the middle of the way
 * starts from where things are. An item inside another counts only its own way. start.css has the transition,
 * and styles.css stops it for reduced motion.
 */
export class Slide extends Component<ComponentProps<"div">, object, Places> {
  box = createRef<HTMLDivElement>();

  items() {
    return [...this.box.current!.querySelectorAll<HTMLElement>("[data-slide]")];
  }

  override getSnapshotBeforeUpdate(): Places {
    return new Map(this.items().map((item) => [item.dataset.slide!, item.getBoundingClientRect()]));
  }

  override componentDidUpdate(_props: unknown, _state: unknown, before: Places) {
    const items = this.items();
    for (const { style } of items) {
      style.transition = "none";
      style.translate = "none";
    }
    const after = items.map((item) => item.getBoundingClientRect());
    const ways = new Map<HTMLElement, { x: number; y: number }>();
    items.forEach((item, index) => {
      const from = before.get(item.dataset.slide!);
      const to = after[index]!;
      if (from) ways.set(item, { x: from.left - to.left, y: from.top - to.top });
      else item.style.opacity = "0";
    });
    for (const [item, { x, y }] of ways) {
      const outer = ways.get(item.parentElement!.closest<HTMLElement>("[data-slide]")!) ?? { x: 0, y: 0 };
      item.style.translate = `${x - outer.x}px ${y - outer.y}px`;
    }
    this.box.current!.getBoundingClientRect(); // The browser must see the start before the end.
    for (const item of items) item.removeAttribute("style");
  }

  override render() {
    return <div {...this.props} ref={this.box} />;
  }
}
