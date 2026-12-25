import { Check, ChevronDown, Star } from "lucide-react";
import { type ReactNode, useRef } from "react";
import type { Block, QuestionAttrs } from "../api/types";
import { Picture } from "../images/Picture";
import { ErrorText } from "../ui/ErrorText";

export type QuestionBlock = Extract<Block, { type: "question" }>;

type Props = {
  block: QuestionBlock;
  value: string | string[] | undefined;
  error: string | undefined;
  onChange: (value: string | string[]) => void;
  /** Called when a tap or click, not a key, has just completed the answer. */
  onPicked?: () => void;
};

const RATING = [1, 2, 3, 4, 5];
const SCALE = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export function QuestionField({ block, value, error, onChange, onPicked }: Props) {
  const question = block.attrs;
  const { id, kind, required, placeholder, options } = question;
  // Arrow keys choose radio buttons one after another, so only a tap means "this is my answer".
  const byPointer = useRef(false);
  const errorId = error ? `${id}-error` : undefined;
  const head = (
    <>
      <span className="question__title">{block.content?.map((part) => part.text).join("") ?? ""}</span>
      {required && <span className="question__required">Required</span>}
    </>
  );
  const picture = question.image_id && (
    <div className="question__picture">
      <Picture id={question.image_id} alt={question.image_alt} />
    </div>
  );
  const message = error && <ErrorText id={errorId}>{error}</ErrorText>;
  const frame = (content: ReactNode) => (
    <div className="block block--question" data-question-id={id}>
      {content}
      {message}
    </div>
  );
  const text = typeof value === "string" ? value : "";

  // Questions answered by picking: a labelled group of radio buttons or checkboxes.
  const group = (className: string, content: ReactNode) =>
    frame(
      <>
        <div className="question__head" id={`${id}-title`}>
          {head}
        </div>
        {picture}
        <div
          className={className}
          role={kind === "checkboxes" ? "group" : "radiogroup"}
          aria-labelledby={`${id}-title`}
          aria-describedby={errorId}
          aria-invalid={Boolean(error)}
          onPointerDown={() => (byPointer.current = true)}
          onKeyDown={() => (byPointer.current = false)}
        >
          {content}
        </div>
        {onPicked && !required && text && (
          <button type="button" className="text-btn question__clear" onClick={() => onChange("")}>
            Clear answer
          </button>
        )}
      </>,
    );
  const radio = (option: string) => ({
    type: "radio" as const,
    name: id,
    checked: text === option,
    onChange: () => {
      onChange(option);
      if (byPointer.current) onPicked?.();
    },
    onClick: () => {
      if (text !== option) return;
      // After going back, tapping the same answer again means "yes, still this one".
      if (onPicked) byPointer.current && onPicked();
      // On one page, tapping an optional answer again takes it back.
      else if (!required) onChange("");
    },
  });

  switch (kind) {
    case "single_choice":
    case "checkboxes": {
      const selected = Array.isArray(value) ? value : text ? [text] : [];
      return group(
        "options",
        options.map((option) => {
          const checked = selected.includes(option.id);
          return (
            <label className={`option ${checked ? "is-selected" : ""}`} key={option.id}>
              {kind === "single_choice" ? (
                <input {...radio(option.id)} />
              ) : (
                <>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      onChange(checked ? selected.filter((other) => other !== option.id) : [...selected, option.id])
                    }
                  />
                  <Check className="option__tick" strokeWidth={3} aria-hidden />
                </>
              )}
              <span className="option__label">{option.label}</span>
            </label>
          );
        }),
      );
    }
    case "rating":
      return group(
        "rating",
        RATING.map((stars) => (
          <label className={`rating__star ${Number(text) >= stars ? "is-on" : ""}`} key={stars}>
            <input {...radio(String(stars))} aria-label={stars === 1 ? "1 star" : `${stars} stars`} />
            <Star aria-hidden />
          </label>
        )),
      );
    case "scale":
      return group(
        "scale",
        <>
          <div className="scale__steps">
            {SCALE.map((step) => (
              <label className={`scale__step ${text === String(step) ? "is-on" : ""}`} key={step}>
                <input {...radio(String(step))} aria-label={scaleLabel(step, question)} />
                <span aria-hidden>{step}</span>
              </label>
            ))}
          </div>
          <ScaleLabels low={question.low_label} high={question.high_label} />
        </>,
      );
  }

  const field = {
    id,
    required,
    value: text,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
    "aria-invalid": Boolean(error),
    "aria-describedby": errorId,
  };
  return frame(
    <>
      <label className="question__head" htmlFor={id}>
        {head}
      </label>
      {picture}
      {kind === "long_text" ? (
        <textarea {...field} placeholder={placeholder} className="field field--long" rows={4} />
      ) : kind === "dropdown" ? (
        <div className="field-wrap">
          <select {...field} className={`field field--select ${text ? "" : "is-unset"}`}>
            <option value="">Choose an option</option>
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown className="icon field__chevron" aria-hidden />
        </div>
      ) : (
        <input
          {...field}
          placeholder={placeholder}
          className={`field ${kind === "number" || kind === "date" ? "field--short" : ""}`}
          type={kind === "email" ? "email" : kind === "date" ? "date" : "text"}
          inputMode={kind === "number" ? "decimal" : undefined}
          autoComplete={kind === "email" ? "email" : undefined}
        />
      )}
    </>,
  );
}

const scaleLabel = (step: number, { low_label, high_label }: QuestionAttrs) =>
  step === 0 && low_label ? `0, ${low_label}` : step === 10 && high_label ? `10, ${high_label}` : String(step);

export function ScaleLabels({ low, high }: { low?: string; high?: string }) {
  if (!low && !high) return null;
  return (
    <div className="scale__labels" aria-hidden>
      <span>{low}</span>
      <span>{high}</span>
    </div>
  );
}
