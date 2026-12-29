import { act, render } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { Slide } from "./Slide.tsx";

test("each item starts from its old place, inside another one too, and nothing is left behind", async () => {
  // jsdom has no layout: here each item is 10px below the one before.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const items = [...document.querySelectorAll("[data-slide]")];
    return new DOMRect(0, items.indexOf(this) * 10, 100, 10);
  });
  const page = (names: string[]) => (
    <Slide>
      {names.map((name) => (
        <section key={name} data-slide={name}>
          <p data-slide={`${name}/in`} />
        </section>
      ))}
    </Slide>
  );
  const { container, rerender } = render(page(["one", "two"]));
  const styles = new Map<string, string>();
  const observer = new MutationObserver((changes) =>
    changes.forEach(({ target, oldValue }) => {
      if (oldValue) styles.set((target as HTMLElement).dataset.slide!, oldValue);
    }),
  );
  observer.observe(container, { attributeFilter: ["style"], attributeOldValue: true, subtree: true });
  rerender(page(["two", "three"]));
  await act(async () => {});
  observer.disconnect();

  expect(styles.get("two")).toContain("translate: 0px 20px");
  // The section already takes it there.
  expect(styles.get("two/in")).toMatch(/translate: 0px( 0px)?;/);
  expect(styles.get("three")).toContain("opacity: 0");
  expect(container.querySelector("[style]")).toBeNull();
});
