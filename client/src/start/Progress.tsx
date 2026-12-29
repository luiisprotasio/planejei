const POINTS = [
  [14, 34],
  [48, 52],
  [112, 14],
] as const;

const LINE = `M${POINTS.map((point) => point.join(" ")).join("L")}`;

/** How much of the line there is from the first point to each one, from 0 to 1. */
const REACH = (() => {
  let length = 0;
  const lengths = POINTS.map(([x, y], index) => {
    const [beforeX, beforeY] = POINTS[index - 1] ?? [x, y];
    return (length += Math.hypot(x - beforeX, y - beforeY));
  });
  return lengths.map((to) => to / length);
})();

/** The check of the logo, drawn up to the current step. `stays` has the screens where it does not move. */
export function Progress({ step, stays }: { step: 1 | 2 | 3; stays?: string }) {
  return (
    <svg className="start-progress" viewBox="0 0 132 64" role="img" aria-label={`Passo ${step} de 3`} data-stays={stays}>
      <path d={LINE} />
      <path className="start-progress-done" pathLength="1" d={LINE} style={{ strokeDashoffset: 1 - REACH[step - 1]! }} />
      {POINTS.map(([x, y], index) => (
        <circle key={x} cx={x} cy={y} r="9" data-on={index < step || undefined} />
      ))}
    </svg>
  );
}
