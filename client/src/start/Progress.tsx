const POINTS = [
  [14, 34],
  [48, 52],
  [112, 14],
] as const;

/** The check of the logo, drawn up to the current step. */
export function Progress({ step }: { step: 1 | 2 | 3 }) {
  return (
    <svg className="start-progress" viewBox="0 0 132 64" role="img" aria-label={`Passo ${step} de 3`}>
      <path d="M14 34L48 52L112 14" />
      <path
        className="start-progress-done"
        pathLength="1"
        d="M14 34L48 52L112 14"
        style={{ strokeDashoffset: 1 - (step - 1) / 2 }}
      />
      {POINTS.map(([x, y], index) => (
        <circle key={x} cx={x} cy={y} r="9" data-on={index < step || undefined} />
      ))}
    </svg>
  );
}
