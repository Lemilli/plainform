import { ImagePlus, X } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import type { Design } from "../api/types";
import { uploadWithMessage } from "../editor/pictures";
import { api } from "../api/client";
import { choosePicture } from "../images/upload";
import { CHOICES } from "./design";

type Props = { design: Design; onChange: (design: Design) => void; onClose: () => void };

/** Changes show at once, because the editor page itself uses the design. */
export function DesignPanel({ design, onChange, onClose }: Props) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => event.key === "Escape" && !event.defaultPrevented && onClose();
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // An upload takes a moment. The design may have changed by the time it is done.
  const latest = useRef({ design, onChange });
  useEffect(() => {
    latest.current = { design, onChange };
  });
  const picture = (key: "cover" | "logo", label: string, hint: string, longestSide: number) => {
    const id = design[key];
    const choose = async () => {
      const uploaded = await uploadWithMessage(await choosePicture(), longestSide);
      if (uploaded) latest.current.onChange({ ...latest.current.design, [key]: uploaded });
    };
    return (
      <div className="brand">
        <button type="button" className="brand__choose" onClick={choose}>
          {id ? (
            <img className={`brand__preview brand__preview--${key}`} src={api.imageUrl(id)} alt="" />
          ) : (
            <ImagePlus className="icon" aria-hidden />
          )}
          <span>
            {id ? `Change ${label}` : `Add a ${label}`}
            <span className="choice__hint">{hint}</span>
          </span>
        </button>
        {id && (
          <button
            type="button"
            className="icon-btn"
            aria-label={`Remove ${label}`}
            onClick={() => onChange({ ...design, [key]: null })}
          >
            <X className="icon" aria-hidden />
          </button>
        )}
      </div>
    );
  };

  const group = <Key extends keyof typeof CHOICES>(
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
        <div className="choice-group brands">
          {picture("cover", "cover picture", "Across the top. Wide pictures work best.", 2000)}
          {picture("logo", "logo", "Above the title. PNG or JPEG.", 480)}
        </div>
        {group("accent", "Colour", (value) => (
          <span className={`choice__swatch accent-${value}`} style={{ background: "var(--color-accent)" }} />
        ))}
        {group("background", "Background", (value) => (
          <span className={`choice__swatch background-${value}`} style={{ background: "var(--color-surface)" }} />
        ))}
        {group(
          "font",
          "Font",
          (value) => (
            <span className={`choice__sample font-${value}`}>Aa</span>
          ),
          true,
        )}
        {group("layout", "Layout", () => null, true)}
        {design.layout === "steps" && <p className="hint">Open the preview to see one question at a time.</p>}
      </div>
    </aside>
  );
}
