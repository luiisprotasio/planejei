import { catalog, profiles, type Draft } from "../data.ts";

export function PlanPage({ draft }: { draft: Draft }) {
  const course = catalog.courses.find(({ id }) => id === draft.course);
  const areas = profiles.filter(({ id }) => draft.profiles.includes(id));

  return (
    <section className="container">
      <h1>Meu plano</h1>
      <p>{course?.name}</p>
      {areas.length > 0 && <p>{areas.map(({ name }) => name).join(", ")}</p>}
    </section>
  );
}
