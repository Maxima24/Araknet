/* Full-bleed ambient spiderweb for the new-chat hero: sweeping strands with
   glowing red nodes, matching the approved reference's composition. */
const STRANDS = [
  "M-40 120 C 320 60, 620 40, 1030 10",
  "M-60 420 C 260 300, 520 180, 1020 -20",
  "M-30 760 C 300 620, 480 420, 1010 40",
  "M1500 130 C 1180 90, 1090 60, 1035 0",
  "M1520 420 C 1240 300, 1100 160, 1040 -10",
  "M1500 780 C 1260 600, 1120 380, 1045 30",
  "M-50 260 C 420 260, 980 220, 1500 90",
  "M-50 600 C 420 540, 1020 420, 1510 260",
  "M120 900 C 420 760, 900 640, 1500 560",
];
const NODES: Array<[number, number, number]> = [
  [160, 108, 3.2],
  [506, 72, 2.4],
  [86, 435, 2.6],
  [372, 330, 3.4],
  [700, 175, 2.2],
  [1198, 102, 2.8],
  [1452, 262, 3.4],
  [1310, 420, 2.4],
  [1472, 650, 3],
  [250, 648, 2.6],
  [690, 560, 2],
  [1120, 585, 2.6],
];

export function WebBg() {
  return (
    <svg
      className="webbg"
      viewBox="0 0 1456 900"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="nodeGlow" r="50%">
          <stop offset="0%" stopColor="#ff5a74" stopOpacity="0.9" />
          <stop offset="40%" stopColor="#e62e4d" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#e62e4d" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g fill="none" stroke="#7e2838" strokeWidth="1" opacity="0.5">
        {STRANDS.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <g fill="none" stroke="#a63348" strokeWidth="0.6" opacity="0.35">
        {STRANDS.map((d) => (
          <path key={d} d={d} transform="translate(12 26)" />
        ))}
      </g>
      {NODES.map(([x, y, r], i) => (
        <g key={i} className="twinkle" style={{ animationDelay: `${((i * 13) % 50) / 10}s` }}>
          <circle cx={x} cy={y} r={r * 9} fill="url(#nodeGlow)" />
          <circle cx={x} cy={y} r={r} fill="#ff8294" />
        </g>
      ))}
    </svg>
  );
}

/* A web fragment pinned to a page corner — ambient, never interactive. */
export function WebCorner() {
  return (
    <svg className="webcorner" viewBox="0 0 460 340" aria-hidden="true">
      <defs>
        <radialGradient id="cornerGlow" r="50%">
          <stop offset="0%" stopColor="#ff5a74" stopOpacity="0.85" />
          <stop offset="45%" stopColor="#e62e4d" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#e62e4d" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g fill="none" stroke="#7e2838" strokeWidth="1" opacity="0.55">
        <path d="M460 30 C 330 70, 200 60, 60 -20" />
        <path d="M470 150 C 360 130, 280 80, 230 -30" />
        <path d="M450 270 C 390 200, 360 120, 380 -20" />
        <path d="M250 0 C 290 90, 360 160, 470 200" />
        <path d="M120 0 C 200 60, 330 120, 460 120" />
      </g>
      {([
        [330, 62, 2.6],
        [262, 36, 2],
        [399, 148, 3],
        [438, 238, 2.2],
      ] as const).map(([x, y, r], i) => (
        <g key={i} className="twinkle" style={{ animationDelay: `${((i * 17) % 40) / 10}s` }}>
          <circle cx={x} cy={y} r={r * 8} fill="url(#cornerGlow)" />
          <circle cx={x} cy={y} r={r} fill="#ff8294" />
        </g>
      ))}
    </svg>
  );
}
