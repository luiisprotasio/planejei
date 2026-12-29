import logoDark from "../../brand/planejei-logo-dark.svg";
import logoLight from "../../brand/planejei-logo-light.svg";
import type { Route } from "./route.ts";
import type { Theme } from "./theme.ts";

type Props = { route: Route; theme: Theme; onToggleTheme(): void };

export function Header({ route, theme, onToggleTheme }: Props) {
  const current = (target: Route) => (route === target ? "page" : undefined);

  return (
    <header className="header container">
      <a className="header-logo" href="#/" aria-label="Planejei, início" aria-current={current("home")}>
        <img src={theme === "dark" ? logoDark : logoLight} alt="" width="479" height="118" />
      </a>
      <nav className="header-nav" aria-label="Principal">
        <a href="#/materias" aria-current={current("subjects")}>
          Matérias
        </a>
        <a href="#/plano" aria-current={current("plan")}>
          Meu plano
        </a>
      </nav>
      <div className="header-end">
        <span>para cursos da UFMG</span>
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
    </header>
  );
}
