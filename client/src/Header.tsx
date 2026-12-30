import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import logoDark from "../../brand/planejei-logo-dark.svg";
import logoLight from "../../brand/planejei-logo-light.svg";
import type { Route } from "./route.ts";
import { safely } from "./screen.ts";
import { animate, duration, reducedMotion } from "./subjects/motion.ts";
import type { Theme } from "./theme.ts";

type Props = { route: Route; theme: Theme; onToggleTheme(): void };

const REPORT_URL = "https://github.com/luiisprotasio/planejei/issues/new/choose";
// Same width as the small screen rules in styles.css.
const NARROW = "(max-width: 480px)";

function subscribe(onChange: () => void) {
  const query = matchMedia(NARROW);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** The line under the current link slides from the previous one, or grows when there was none. */
function useSlidingLine(route: Route) {
  const nav = useRef<HTMLElement>(null);
  const last = useRef<{ link: HTMLElement | null; slide?: Animation }>(undefined);

  useLayoutEffect(() => {
    const link = nav.current?.querySelector<HTMLElement>("[aria-current]") ?? null;
    const before = last.current;
    if (before?.link === link) return;
    last.current = { link };
    if (!before || !link || reducedMotion()) {
      before?.slide?.cancel();
      return;
    }

    let from = { translate: "0px 0px", scale: "0 1" };
    if (before.link) {
      const old = before.link.getBoundingClientRect();
      const now = link.getBoundingClientRect();
      let [shift, width] = [0, 1];
      // Changed again in the middle of the way: it leaves from where it is.
      if (before.slide?.playState === "running") {
        const line = getComputedStyle(before.link, "::after");
        shift = parseFloat(line.translate) || 0;
        width = parseFloat(line.scale) || 0;
      }
      const scale = now.width > 0 ? (old.width * width) / now.width : 1;
      from = { translate: `${old.left + shift - now.left}px ${old.bottom - now.bottom}px`, scale: `${scale} 1` };
    }
    before.slide?.cancel();
    const options = { duration: duration("--base") * 1.5, pseudoElement: "::after" };
    last.current.slide = safely(() =>
      animate(link, [from, { translate: "0px 0px", scale: "1 1" }], "--ease-in-out", options),
    );
  }, [route]);

  return nav;
}

export function Header({ route, theme, onToggleTheme }: Props) {
  const narrow = useSyncExternalStore(subscribe, () => matchMedia(NARROW).matches);
  const navRef = useSlidingLine(route);
  const current = (target: Route) => (route === target ? "page" : undefined);

  const nav = (
    <nav key="nav" ref={navRef} className="header-nav" aria-label="Principal">
      <a href="#/consulta" aria-current={current("subjects")}>
        Consulta
      </a>
      <a href="#/plano" aria-current={current("plan")}>
        Meu plano
      </a>
    </nav>
  );

  const end = (
    <div key="end" className="header-end">
      {!narrow && <span>para cursos da UFMG</span>}
      <div className="header-actions">
        <a
          className="header-icon"
          href={REPORT_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Relatar problema ou sugerir (abre no GitHub em outra aba)"
          title="Relatar problema ou sugerir"
        >
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 98 96" fill="currentColor">
            <path
              fillRule="evenodd"
              clipRule="evenodd"
              d="M48.854 0C21.839 0 0 22 0 49.217c0 21.756 13.993 40.172 33.405 46.69 2.427.49 3.316-1.059 3.316-2.362 0-1.141-.08-5.052-.08-9.127-13.59 2.934-16.42-5.867-16.42-5.867-2.184-5.704-5.42-7.17-5.42-7.17-4.448-3.015.324-3.015.324-3.015 4.934.326 7.523 5.052 7.523 5.052 4.367 7.496 11.404 5.378 14.235 4.074.404-3.178 1.699-5.378 3.074-6.6-10.839-1.141-22.243-5.378-22.243-24.283 0-5.378 1.94-9.778 5.014-13.2-.485-1.222-2.184-6.275.486-13.038 0 0 4.125-1.304 13.426 5.052a46.97 46.97 0 0 1 12.214-1.63c4.125 0 8.33.571 12.213 1.63 9.302-6.356 13.427-5.052 13.427-5.052 2.67 6.763.97 11.816.485 13.038 3.155 3.422 5.015 7.822 5.015 13.2 0 18.905-11.404 23.06-22.324 24.283 1.78 1.548 3.316 4.481 3.316 9.126 0 6.6-.08 11.897-.08 13.526 0 1.304.89 2.853 3.316 2.364 19.412-6.52 33.405-24.935 33.405-46.691C97.707 22 75.788 0 48.854 0z"
            />
          </svg>
        </a>
        <button
          type="button"
          className="header-icon theme-toggle"
          onClick={onToggleTheme}
          aria-label={theme === "dark" ? "Usar tema claro" : "Usar tema escuro"}
        >
          <svg
            aria-hidden="true"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" />
          </svg>
        </button>
      </div>
    </div>
  );

  return (
    <header className="header container">
      <a className="header-logo" href="#/" aria-label="Planejei, início" aria-current={current("home")}>
        {/* Both stay in the page so that one fades into the other. styles.css shows the one of the theme. */}
        <img className="logo-light" src={logoLight} alt="" width="479" height="118" />
        <img className="logo-dark" src={logoDark} alt="" width="479" height="118" />
      </a>
      {/* The keyboard follows this order, so it changes together with the layout. */}
      {narrow ? [end, nav] : [nav, end]}
    </header>
  );
}
