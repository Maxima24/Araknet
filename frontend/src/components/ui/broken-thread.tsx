/* A broken thread — the glyph for a failure that is nobody's answer. */
export function BrokenThread({ className = "brokenthread" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 26 26" aria-hidden="true">
      <g stroke="currentColor" fill="none" strokeWidth="1.3" strokeLinecap="round">
        <path d="M3 4 C 8 7.5, 10 11, 11 14.5" />
        <path d="M15.5 18.5 C 18.5 20.8, 21 22, 23 22.8" />
        <path d="M11 14.5 q -2.4 1.4 -3.2 3.2" />
        <path d="M15.5 18.5 q 1.2 -2.6 3 -3.4" />
      </g>
    </svg>
  );
}
