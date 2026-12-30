import { useEffect, useId, useRef, useState, type FormEvent } from "react";

const MAX_HOURS = 999;

type Props = {
  /** Whether the search found something: then the subject may still be another one. */
  found: boolean;
  query: string;
  period: string;
  onAdd(name: string, hours: number | null): void;
};

/** For a subject that is not in the catalog. */
export function ManualSubject({ found, query, period, onAdd }: Props) {
  const id = useId();
  const nameField = useRef<HTMLInputElement>(null);
  const hoursField = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [hours, setHours] = useState("");
  const [error, setError] = useState<"name" | "hours" | null>(null);

  useEffect(() => {
    if (open) nameField.current?.focus();
  }, [open]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const typed = hours.trim();
    const value = typed === "" ? null : Number(typed);
    if (!name.trim()) {
      setError("name");
      nameField.current?.focus();
    } else if (value !== null && !(Number.isInteger(value) && value >= 1 && value <= MAX_HOURS)) {
      setError("hours");
      hoursField.current?.focus();
    } else {
      onAdd(name.trim().replace(/\s+/g, " "), value);
    }
  }

  return (
    <section className="sheet-manual" aria-label="Adicionar manualmente">
      <p>
        {found ? "Não achou a disciplina?" : "Disciplina não incluída nesta versão."} Quer adicionar manualmente? (Não
        ficará salvo nos próximos acessos)
      </p>
      {open ? (
        <form noValidate onSubmit={submit}>
          <div className="field">
            <label htmlFor={`${id}-name`}>Nome da disciplina</label>
            <input
              ref={nameField}
              id={`${id}-name`}
              value={name}
              maxLength={100}
              autoComplete="off"
              aria-invalid={error === "name" || undefined}
              aria-describedby={error === "name" ? `${id}-error` : undefined}
              onChange={(event) => setName(event.target.value)}
            />
            {error === "name" && (
              <p id={`${id}-error`} className="field-error" role="alert">
                Escreva o nome da disciplina.
              </p>
            )}
          </div>
          <div className="field">
            <label htmlFor={`${id}-hours`}>Carga em horas (opcional)</label>
            <input
              ref={hoursField}
              id={`${id}-hours`}
              value={hours}
              inputMode="numeric"
              autoComplete="off"
              aria-invalid={error === "hours" || undefined}
              aria-describedby={error === "hours" ? `${id}-error` : undefined}
              onChange={(event) => setHours(event.target.value)}
            />
            {error === "hours" && (
              <p id={`${id}-error`} className="field-error" role="alert">
                Use um número inteiro de 1 a {MAX_HOURS}, ou deixe em branco.
              </p>
            )}
          </div>
          <button type="submit" className="secondary sheet-bulk">
            Adicionar ao {period}
          </button>
        </form>
      ) : (
        <button
          type="button"
          className="secondary sheet-bulk"
          onClick={() => {
            const typed = query.trim();
            setName(typed.charAt(0).toUpperCase() + typed.slice(1));
            setOpen(true);
          }}
        >
          Adicionar manualmente
        </button>
      )}
    </section>
  );
}
