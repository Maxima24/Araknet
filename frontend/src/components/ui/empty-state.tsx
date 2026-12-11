import { SpiderMark } from "@/components/ui/spider-mark";

/* An honest empty state in the house voice — the spider, one serif line. */
export function EmptyState({ line, sub }: { line: string; sub?: string }) {
  return (
    <div className="emptystate">
      <SpiderMark />
      <div className="line">{line}</div>
      {sub && <div className="sub">{sub}</div>}
    </div>
  );
}

/* Shimmering glass hairlines — rendered only while real data loads. */
export function GlassSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="skel" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div className="skelrow" key={i} />
      ))}
    </div>
  );
}
