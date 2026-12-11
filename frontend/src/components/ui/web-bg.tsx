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

/* Faint cobweb filaments for a corner — true orb-web geometry: straight
   radial spokes from the corner, concentric threads that SAG inward between
   them, and a dew bead or two at junctions. Deterministic per variant, so
   the server and client always agree and no two corners are twins. */
const WEB_GEOMETRY = [
  { angles: [11, 33, 56, 79], rings: [120, 215, 320, 445] },
  { angles: [7, 26, 47, 66, 84], rings: [95, 175, 270, 385, 500] },
  { angles: [16, 41, 63, 81], rings: [140, 245, 360, 480] },
] as const;

function webPaths(variant: number) {
  const { angles, rings } = WEB_GEOMETRY[variant % 3];
  const pt = (a: number, r: number): [number, number] => [
    Math.cos((a * Math.PI) / 180) * r,
    Math.sin((a * Math.PI) / 180) * r,
  ];
  const f = (n: number) => n.toFixed(1);
  const spokes = angles.map((a) => {
    const [x, y] = pt(a, 640);
    return `M0 0 L${f(x)} ${f(y)}`;
  });
  const arcs = rings.map((r, ri) => {
    let d = "";
    angles.forEach((a, i) => {
      const [x, y] = pt(a, r);
      if (i === 0) {
        d = `M${f(x)} ${f(y)}`;
        return;
      }
      // control point pulled toward the hub: the thread sags inward
      const mid = (angles[i - 1] + a) / 2;
      const sag = r * (0.93 - (ri % 2) * 0.015) - 4;
      const [cx, cy] = pt(mid, sag);
      d += ` Q ${f(cx)} ${f(cy)}, ${f(x)} ${f(y)}`;
    });
    return d;
  });
  // dew beads at two junctions, varied per variant. Rounded to one decimal:
  // raw trig output can differ by an ulp between server and browser engines,
  // which React reports as a hydration mismatch.
  const round = ([x, y]: [number, number]): [number, number] => [
    Number(x.toFixed(1)),
    Number(y.toFixed(1)),
  ];
  const beads: Array<[number, number]> = [
    round(pt(angles[1], rings[1])),
    round(pt(angles[angles.length - 2], rings[rings.length - 2])),
  ];
  return { spokes, arcs, beads };
}

export function Cobweb({
  corner = "bl",
  variant = 0,
}: {
  corner?: "tl" | "tr" | "bl" | "br";
  variant?: 0 | 1 | 2;
}) {
  const { spokes, arcs, beads } = webPaths(variant);
  return (
    <svg className={`cobweb cobweb-${corner}`} viewBox="0 0 600 340" aria-hidden="true">
      <g fill="none" stroke="#df8c99" strokeWidth="0.7" opacity="0.68">
        {spokes.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <g fill="none" stroke="#df8c99" strokeWidth="0.7">
        {arcs.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      {beads.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={2.2 + i} fill="#e5485f" />
      ))}
    </svg>
  );
}

/* A silk divider: a catenary sag with an off-center low point, a second
   hair-thin thread below it for depth, and a dew node that travels the
   curve itself (resting at the low point under reduced motion). */
export function SilkDivider({ seed = 0 }: { seed?: number }) {
  const lowX = 320 + ((seed * 173) % 560);
  const dip = 8 + ((seed * 37) % 7);
  const d = `M0 3 Q ${lowX} ${3 + dip}, 1200 4`;
  const d2 = `M0 6.5 Q ${lowX + 110} ${6 + dip * 0.8}, 1200 8.5`;
  return (
    <svg className="silkline" viewBox="0 0 1200 22" preserveAspectRatio="none" aria-hidden="true">
      <path className="s1" d={d} vectorEffect="non-scaling-stroke" />
      <path className="s2" d={d2} vectorEffect="non-scaling-stroke" />
      <circle className="dew" r="3">
        <animateMotion
          dur="36s"
          repeatCount="indefinite"
          keyPoints="0;1;0"
          keyTimes="0;0.5;1"
          calcMode="linear"
          path={d}
        />
      </circle>
      <circle className="dewstatic" r="3" cx={lowX / 2 + 300} cy={3 + dip / 2} />
    </svg>
  );
}

/* The composer's tether: a hanging thread that sags in from above,
   carrying one small dew bead. */
export function CocoonThread() {
  return (
    <svg className="cocoonthread" viewBox="0 0 40 60" aria-hidden="true">
      <path d="M31 0 C 26 17, 17 31, 21.5 60" fill="none" vectorEffect="non-scaling-stroke" />
      <circle cx="23" cy="27" r="1.7" />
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
