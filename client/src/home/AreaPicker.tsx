import type { Profile } from "../../../shared/types.ts";

const LIMIT = 2;

type Props = { profiles: Profile[]; value: string[]; onChange(ids: string[]): void };

export function AreaPicker({ profiles, value, onChange }: Props) {
  const full = value.length >= LIMIT;

  return (
    <div role="group" aria-label="Áreas">
      <p className="area-hint" aria-live="polite">
        {full ? "Você escolheu duas. Para trocar, desmarque uma." : "Escolha até duas."}
      </p>
      {profiles.map(({ id, name }) => {
        const selected = value.includes(id);
        return (
          <button
            key={id}
            type="button"
            className="area"
            aria-pressed={selected}
            disabled={full && !selected}
            onClick={() => onChange(selected ? value.filter((other) => other !== id) : [...value, id])}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M7.5 12.5l3 3 6-7" />
            </svg>
            {name}
          </button>
        );
      })}
    </div>
  );
}
