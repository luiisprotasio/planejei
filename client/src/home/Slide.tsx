import { Component, createRef, type ComponentProps } from "react";

type Places = Map<string, DOMRect>;

/**
 * What has data-slide goes from its old place to the new one, and what is new fades in. The names must not
 * repeat. It reads the old places right before the page changes, so a change in the middle of the way
 * starts from where things are. styles.css has the transition, also for reduced motion.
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
    items.forEach(({ dataset, style }, index) => {
      const from = before.get(dataset.slide!);
      const to = after[index]!;
      if (from) style.translate = `${from.left - to.left}px ${from.top - to.top}px`;
      else style.opacity = "0";
    });
    this.box.current!.getBoundingClientRect(); // The browser must see the start before the end.
    for (const item of items) item.removeAttribute("style");
  }

  override render() {
    return <div {...this.props} ref={this.box} />;
  }
}
