import { useEffect, useRef } from "react";
import { Footer } from "./Footer.tsx";
import { Header } from "./Header.tsx";
import { Home } from "./home/Home.tsx";
import { PlanPage } from "./plan/PlanPage.tsx";
import { useRoute } from "./route.ts";
import { Subjects } from "./subjects/Subjects.tsx";
import { useTheme } from "./theme.ts";

const screens = {
  home: { title: "Planejei", Screen: Home },
  plan: { title: "Meu plano | Planejei", Screen: PlanPage },
  subjects: { title: "Matérias | Planejei", Screen: Subjects },
};

export function App() {
  const route = useRoute();
  const { theme, toggleTheme } = useTheme();
  const main = useRef<HTMLElement>(null);
  const shownRoute = useRef(route);
  const { title, Screen } = screens[route];

  useEffect(() => {
    document.title = title;
    if (shownRoute.current === route) return;
    shownRoute.current = route;
    // Tells screen readers and the keyboard that the screen changed.
    main.current?.focus({ preventScroll: true });
    document.documentElement.scrollTop = 0;
  }, [route, title]);

  return (
    <>
      <Header route={route} theme={theme} onToggleTheme={toggleTheme} />
      <main ref={main} tabIndex={-1}>
        <Screen />
      </main>
      <Footer />
    </>
  );
}
