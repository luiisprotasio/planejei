import type { Ref } from "react";
import type { Catalog } from "../../../shared/types.ts";
import { CORE, INTENDED, type Intended } from "./core.ts";

type Props = {
  id: string;
  hint: string;
  catalog: Catalog;
  value: string;
  onChange(course: Intended): void;
  ref?: Ref<HTMLSelectElement>;
};

/** Only for who is in the common core of Computação. */
export function IntendedCourse({ id, hint, catalog, value, onChange, ref }: Props) {
  return (
    <div className="field">
      <label htmlFor={id}>Curso pretendido</label>
      <select
        ref={ref}
        id={id}
        value={value}
        aria-describedby={`${id}-hint`}
        onChange={(event) => onChange(event.target.value as Intended)}
      >
        {INTENDED.map((course) => (
          <option key={course} value={course}>
            {intendedName(catalog, course)}
          </option>
        ))}
      </select>
      <p id={`${id}-hint`} className="field-hint">
        {hint}
      </p>
    </div>
  );
}

export function intendedName(catalog: Catalog, course: Intended) {
  return course === CORE ? "Nenhum ainda" : (catalog.courses.find(({ id }) => id === course)?.name ?? course);
}

export function IntendedCourseInvite({ onChoose }: { onChoose(): void }) {
  return (
    <section className="intended-invite" aria-labelledby="intended-invite-title">
      <h3 id="intended-invite-title">Depois do tronco comum</h3>
      <p>
        O tronco comum é o mesmo para Ciência da Computação e Sistemas de Informação. Escolha um curso pretendido para
        simular o resto e receber sugestões.
      </p>
      <button type="button" className="secondary" onClick={onChoose}>
        Escolher curso pretendido
      </button>
    </section>
  );
}
