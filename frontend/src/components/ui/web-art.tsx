/* Spiderweb line art — same geometry as the prototype's generated SVG. */
const RINGS = [35, 60, 90, 120, 145];
/* Coordinates are rounded: raw trig output can differ by an ulp between the
   server and browser engines, and React flags that as a hydration mismatch. */
const r1 = (n: number) => Number(n.toFixed(1));
const SPOKES = Array.from({ length: 16 }, (_, i) => {
  const a = (i * Math.PI) / 8;
  return {
    x1: r1(200 + 145 * Math.cos(a)),
    y1: r1(150 + 145 * Math.sin(a)),
    nx: r1(200 + 90 * Math.cos(a)),
    ny: r1(150 + 90 * Math.sin(a)),
  };
});

export function WebArt() {
  return (
    <svg viewBox="0 0 400 300" aria-hidden="true">
      <g fill="none" stroke="#b7435b" opacity=".65">
        {RINGS.map((r) => (
          <circle key={r} cx="200" cy="150" r={r} strokeWidth=".6" />
        ))}
        {SPOKES.map((s, i) => (
          <g key={i}>
            <path d={`M200 150 L${s.x1} ${s.y1}`} strokeWidth=".8" />
            <circle cx={s.nx} cy={s.ny} r="2" fill="#e96882" />
          </g>
        ))}
      </g>
      <circle cx="200" cy="150" r="7" fill="#e34b65" />
    </svg>
  );
}
