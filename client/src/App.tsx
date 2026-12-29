import { useEffect, useRef, useState } from "react";
import { catalog, type Draft } from "./data.ts";
import { Footer } from "./Footer.tsx";
import { Header } from "./Header.tsx";
import { Home } from "./home/Home.tsx";
import { PlanPage } from "./plan/PlanPage.tsx";
import { useRoute } from "./route.ts";
import { Subjects } from "./subjects/Subjects.tsx";
import { useTheme } from "./theme.ts";

const titles = {
  home: "Planejei",
  plan: "Meu plano | Planejei",
  subjects: "Matérias | Planejei",
};

export function App() {
  const route = useRoute();
  const { theme, toggleTheme } = useTheme();
  const main = useRef<HTMLElement>(null);
  const shownRoute = useRef(route);
  const [draft, setDraft] = useState<Draft>({ course: catalog.courses[0]!.id, profiles: [] });
  const title = titles[route];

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
        {route === "home" && <Home theme={theme} draft={draft} onDraftChange={setDraft} />}
        {route === "plan" && <PlanPage draft={draft} />}
        {route === "subjects" && <Subjects />}
      </main>
      <Footer />
    </>
  );
}
