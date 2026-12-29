import { useSyncExternalStore } from "react";
import logoDark from "../../brand/planejei-logo-dark.svg";
import logoLight from "../../brand/planejei-logo-light.svg";
import type { Route } from "./route.ts";
import type { Theme } from "./theme.ts";

type Props = { route: Route; theme: Theme; onToggleTheme(): void };

// Same width as the small screen rules in styles.css.
const NARROW = "(max-width: 480px)";

function subscribe(onChange: () => void) {
  const query = matchMedia(NARROW);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function Header({ route, theme, onToggleTheme }: Props) {
  const narrow = useSyncExternalStore(subscribe, () => matchMedia(NARROW).matches);
  const current = (target: Route) => (route === target ? "page" : undefined);

  const nav = (
    <nav key="nav" className="header-nav" aria-label="Principal">
      <a href="#/materias" aria-current={current("subjects")}>
        Matérias
      </a>
      <a href="#/plano" aria-current={current("plan")}>
        Meu plano
      </a>
    </nav>
  );

  const end = (
    <div key="end" className="header-end">
      {!narrow && <span>para cursos da UFMG</span>}
      <button
        type="button"
        className="theme-toggle"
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
