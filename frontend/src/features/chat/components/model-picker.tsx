"use client";

import type { ModelChoice } from "@/lib/data/types";

interface ModelPickerProps {
  models: ModelChoice[];
  value: string;
  onChange: (name: string) => void;
}

/* A small, neutral choice of who answers — operator-provided display names
   only, nothing else leaks through. Rendered only when a roster exists. */
export function ModelPicker({ models, value, onChange }: ModelPickerProps) {
  return (
    <select
      aria-label="Model"
      title="Model"
      value={value}
      onChange={(ev) => onChange(ev.target.value)}
      className="h-[38px] max-w-[150px] flex-none cursor-pointer rounded-[9px] border-0 bg-transparent px-1 text-[12px] text-dim outline-none hover:text-text pointer-coarse:h-11"
    >
      {models.map((m) => (
        <option key={m.name} value={m.name} className="bg-panel text-text">
          {m.label}
        </option>
      ))}
    </select>
  );
}
