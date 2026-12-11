/* Remounts on every route change: each page arrives with a quiet
   fade-rise (prefers-reduced-motion collapses it to an instant cut). */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="routefade">{children}</div>;
}
