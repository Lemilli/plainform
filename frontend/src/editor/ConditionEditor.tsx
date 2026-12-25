import { useEffect, useRef, useState } from "react";
import type { Block, Condition } from "../api/types";
import { choicesOf, titleOf } from "../form/conditions";

type QuestionBlock = Extract<Block, { type: "question" }>;
type Props = {
  condition: Condition | null;
  sources: Block[];
  onChange: (condition: Condition | null) => void;
  onClose: () => void;
};

/** "Show this only if [question] is [answers]". One question, any number of its answers. */
export function ConditionEditor({ condition, sources, onChange, onClose }: Props) {
  const questions = sources.filter((block): block is QuestionBlock => block.type === "question");
  // The nearest question above is what a follow-up is usually about.
  const start = questions.find(({ attrs }) => attrs.id === condition?.question_id) ?? questions.at(-1);
  const [sourceId, setSourceId] = useState(start?.attrs.id);
  const [picked, setPicked] = useState(condition?.question_id === start?.attrs.id ? (condition?.any_of ?? []) : []);
  const source = questions.find(({ attrs }) => attrs.id === sourceId);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.querySelector<HTMLElement>("select, button")?.focus(), []);

  const remove = condition && (
    <button
      type="button"
      className="btn btn--quiet-danger"
      onClick={() => {
        onChange(null);
        onClose();
      }}
    >
      {source ? "Remove" : "Remove the old condition"}
    </button>
  );

  if (!source) {
    return (
      <div className="condition__box" ref={box}>
        <p>
          <strong>Nothing to ask about yet.</strong>
        </p>
        <p className="hint">
          Conditions use an earlier answer. Add a multiple choice, checkboxes, dropdown, rating or scale question above
          this one first.
        </p>
        <div className="condition__actions">
          {remove}
          <button type="button" className="btn" onClick={onClose}>
            OK
          </button>
        </div>
      </div>
    );
  }

  const choices = choicesOf(source.attrs);
  const valid = picked.filter((value) => choices.some((choice) => choice.value === value));
  const save = (question_id: string, any_of: string[]) => onChange(any_of.length ? { question_id, any_of } : null);

  return (
    <div className="condition__box" ref={box}>
      <label className="label" htmlFor="condition-source">
        Show this only if the answer to
      </label>
      <select
        id="condition-source"
        className="field condition__source"
        value={sourceId}
        onChange={(event) => {
          setSourceId(event.target.value);
          setPicked([]);
          onChange(null);
        }}
      >
        {questions.map((question) => (
          <option key={question.attrs.id} value={question.attrs.id}>
            {titleOf(question)}
          </option>
        ))}
      </select>
      <fieldset className="condition__answers">
        <legend className="label">{choices.length > 1 ? "is any of these" : "is"}</legend>
        {choices.map(({ value, label }) => (
          <label className="condition__answer" key={value}>
            <input
              type="checkbox"
              checked={valid.includes(value)}
              onChange={(event) => {
                const next = event.target.checked ? [...valid, value] : valid.filter((other) => other !== value);
                setPicked(next);
                save(source.attrs.id, next);
              }}
            />
            {label || "Blank option"}
          </label>
        ))}
      </fieldset>
      {!valid.length && (
        <p className="hint">
          {condition
            ? "The old condition no longer works. Pick an answer or remove it."
            : "Pick at least one answer. Until then, everyone sees this."}
        </p>
      )}
      <div className="condition__actions">
        {remove}
        <button type="button" className="btn btn--primary" onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}
