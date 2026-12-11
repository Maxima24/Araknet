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

/* Faint cobweb filaments for a corner — 3-6% presence, composition varies
   by variant so the motif never tiles. */
const COBWEB_SETS = [
  [
    "M0 10 Q 120 60, 300 30 T 560 70",
    "M0 90 Q 140 150, 330 110 T 580 160",
    "M20 0 Q 90 140, 60 300",
    "M120 0 Q 190 150, 160 320",
    "M240 0 Q 300 130, 290 300",
  ],
  [
    "M0 40 Q 180 10, 380 60 T 600 30",
    "M0 150 Q 200 110, 420 170",
    "M60 0 Q 140 180, 100 340",
    "M210 0 Q 260 160, 240 330",
    "M0 250 Q 160 220, 340 270",
  ],
  [
    "M0 20 Q 160 90, 340 50",
    "M0 120 Q 180 190, 400 140",
    "M0 220 Q 170 290, 380 240",
    "M90 0 Q 160 170, 120 340",
    "M260 0 Q 330 150, 300 330",
  ],
] as const;

export function Cobweb({
  corner = "bl",
  variant = 0,
}: {
  corner?: "tl" | "tr" | "bl" | "br";
  variant?: 0 | 1 | 2;
}) {
  return (
    <svg className={`cobweb cobweb-${corner}`} viewBox="0 0 600 340" aria-hidden="true">
      <g fill="none" stroke="#df8c99" strokeWidth="0.7">
        {COBWEB_SETS[variant % 3].map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  );
}

/* The spider mark as a huge ghosted watermark — asymmetric, 2-3% presence. */
export function SpiderGhost() {
  return (
    <svg className="spiderghost" viewBox="0 0 80 80" fill="none" aria-hidden="true">
      <g stroke="#df2947" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
        <path d="M40 34 L24 14 L8 4 M40 37 L17 24 L4 31 M40 40 L15 43 L4 60 M40 43 L24 58 L17 77" />
        <path d="M40 34 L56 14 L72 4 M40 37 L63 24 L76 31 M40 40 L65 43 L76 60 M40 43 L56 58 L63 77" />
      </g>
      <ellipse cx="40" cy="30" rx="6" ry="8" fill="#df2947" />
      <path d="M40 36C17 39 30 61 40 73C50 61 63 39 40 36Z" fill="#b71933" />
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
