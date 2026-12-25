import { X } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import type { Design } from "../api/types";
import { CHOICES } from "./design";

type Props = { design: Design; onChange: (design: Design) => void; onClose: () => void };

/** Changes show at once, because the editor page itself uses the design. */
export function DesignPanel({ design, onChange, onClose }: Props) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => event.key === "Escape" && !event.defaultPrevented && onClose();
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const group = <Key extends keyof Design>(
    key: Key,
    legend: string,
    sample: (value: Design[Key]) => ReactNode,
    twoColumns = false,
  ) => (
    <fieldset className="choice-group">
      <legend>{legend}</legend>
      <div className={`choice-grid ${twoColumns ? "choice-grid--two" : ""}`}>
        {CHOICES[key].map(({ value, label, hint }) => (
          <label className="choice" key={value}>
            <input
              type="radio"
              name={`design-${key}`}
              checked={design[key] === value}
              onChange={() => onChange({ ...design, [key]: value })}
            />
            {sample(value)}
            {label}
            {hint && <span className="choice__hint">{hint}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );

  return (
    <aside className="panel panel--fixed design-panel" aria-label="Design">
      <div className="panel__head">
        <h2 className="panel__title">Design</h2>
        <button type="button" className="icon-btn" aria-label="Close" autoFocus onClick={onClose}>
          <X className="icon" aria-hidden />
        </button>
      </div>
      <div className="panel__body">
        {group("accent", "Colour", (value) => (
          <span className={`choice__swatch accent-${value}`} style={{ background: "var(--color-accent)" }} />
        ))}
        {group("background", "Background", (value) => (
          <span className={`choice__swatch background-${value}`} style={{ background: "var(--color-surface)" }} />
        ))}
        {group("font", "Font", (value) => <span className={`choice__sample font-${value}`}>Aa</span>, true)}
        {group("layout", "Layout", () => null, true)}
        {design.layout === "steps" && <p className="hint">Open the preview to see one question at a time.</p>}
      </div>
    </aside>
  );
}
