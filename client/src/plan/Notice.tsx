import type { ReactNode } from "react";

export function Notice({ children }: { children: ReactNode }) {
  return (
    <p className="notice">
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 7v6M12 16.5v.5" />
      </svg>
      <span>{children}</span>
    </p>
  );
}

export function UnknownLimit() {
  return <Notice>Não encontrei o máximo de semestres deste curso. Confira com o colegiado.</Notice>;
}
