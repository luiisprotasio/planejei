import type { ReactNode } from "react";

export function Warning({ children }: { children: ReactNode }) {
  return (
    <span className="warning">
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v6M12 16.5v.5" />
      </svg>
      <span>{children}</span>
    </span>
  );
}
