import { NodeViewContent, type NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import { Calendar, Plus, Star, X } from "lucide-react";
import { type ClipboardEvent, createContext, type KeyboardEvent, useContext, useEffect, useRef } from "react";
import type { ChoiceOption, QuestionAttrs, QuestionKind } from "../api/types";
import { Picture } from "../images/Picture";
import { ErrorText } from "../ui/ErrorText";
import { BlockInput } from "./BlockInput";
import { continueBelow, focusBlock, newOption } from "./blocks";
import { PictureDescription } from "./imageBlock";
import { hasOptions, hasPlaceholder, MENU_ITEMS } from "./kinds";

/** Publish problems, keyed by question id. */
export const QuestionErrors = createContext<Record<string, string>>({});

export function QuestionView({ node, editor, getPos, updateAttributes, selected }: NodeViewProps) {
  const question = node.attrs as QuestionAttrs;
  const error = useContext(QuestionErrors)[question.id];
  const item = MENU_ITEMS.find((i) => i.id === question.kind)!;

  const undoKeys = (event: KeyboardEvent) => {
    if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z") return;
    // The browser's own undo does not know about the document history.
    event.preventDefault();
    if (event.shiftKey) editor.commands.redo();
    else editor.commands.undo();
    // The field being typed in may be gone now. Keep the keyboard in the document.
    setTimeout(() => {
      if (!document.activeElement || document.activeElement === document.body) editor.view.focus();
    });
  };

  const leave = () => {
    const pos = getPos();
    if (pos !== undefined) continueBelow(editor, pos);
  };

  return (
    <NodeViewWrapper
      className={`block block--question ${selected ? "is-picked" : ""} ${error ? "has-problem" : ""}`}
      data-question-id={question.id}
      onKeyDown={undoKeys}
    >
      <div className="question__head">
        <NodeViewContent className={`question__title ${node.content.size === 0 ? "is-blank" : ""}`} />
        <button
          type="button"
          role="switch"
          contentEditable={false}
          className="question__required switch switch--small"
          aria-checked={question.required}
          onClick={() => updateAttributes({ required: !question.required })}
        >
          <span className="switch__track" />
          Required
        </button>
      </div>

      <div contentEditable={false}>
        {question.image_id && (
          <div className="question__picture">
            <Picture id={question.image_id} alt={question.image_alt} />
            <PictureDescription
              value={question.image_alt ?? ""}
              onValue={(image_alt) => updateAttributes({ image_alt })}
            />
          </div>
        )}
        {hasOptions(question.kind) && (
          <Options
            question={question}
            onChange={(options) => updateAttributes({ options })}
            onLeave={leave}
            onTitle={() => {
              const pos = getPos();
              if (pos !== undefined) focusBlock(editor, pos);
            }}
          />
        )}
        {hasPlaceholder(question.kind) && (
          <BlockInput
            className={`field field--placeholder ${FIELD_CLASS[question.kind] ?? ""}`}
            multiline={question.kind === "long_text"}
            value={question.placeholder}
            maxLength={200}
            placeholder="Type a placeholder"
            aria-label={`${item.label}: placeholder text`}
            onValue={(placeholder) => updateAttributes({ placeholder })}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
              event.preventDefault();
              leave();
            }}
          />
        )}
        {question.kind === "date" && (
          <div className="field field--short field--date">
            dd/mm/yyyy
            <Calendar className="icon" aria-hidden />
          </div>
        )}
        {question.kind === "rating" && (
          <div className="rating is-static" aria-hidden>
            {[1, 2, 3, 4, 5].map((stars) => (
              <span className="rating__star" key={stars}>
                <Star />
              </span>
            ))}
          </div>
        )}
        {question.kind === "scale" && (
          <div className="scale is-static">
            <div className="scale__steps" aria-hidden>
              {Array.from({ length: 11 }, (_, step) => (
                <span className="scale__step" key={step}>
                  {step}
                </span>
              ))}
            </div>
            <div className="scale__labels">
              <BlockInput
                value={question.low_label ?? ""}
                maxLength={60}
                placeholder="What 0 means"
                aria-label="What 0 means"
                onValue={(low_label) => updateAttributes({ low_label })}
              />
              <BlockInput
                value={question.high_label ?? ""}
                maxLength={60}
                placeholder="What 10 means"
                aria-label="What 10 means"
                onValue={(high_label) => updateAttributes({ high_label })}
              />
            </div>
          </div>
        )}
        {error && <ErrorText>{error}</ErrorText>}
      </div>
    </NodeViewWrapper>
  );
}

const FIELD_CLASS: Partial<Record<QuestionKind, string>> = { long_text: "field--long", number: "field--short" };

type OptionsProps = {
  question: QuestionAttrs;
  onChange: (options: ChoiceOption[]) => void;
  onLeave: () => void;
  onTitle: () => void;
};

function Options({ question, onChange, onLeave, onTitle }: OptionsProps) {
  const { options, kind } = question;
  const list = useRef<HTMLDivElement>(null);
  const focusNext = useRef<string | null>(null);

  const focus = (id: string | undefined) => {
    list.current?.querySelector<HTMLInputElement>(`[data-option="${id}"]`)?.focus();
  };
  // A new option can only take focus once it is on the page.
  useEffect(() => {
    if (focusNext.current) focus(focusNext.current);
    focusNext.current = null;
  }, [options]);

  const addAfter = (index: number, labels = [""]) => {
    const added = labels.map((label) => newOption(label));
    focusNext.current = added.at(-1)!.id;
    onChange([...options.slice(0, index + 1), ...added, ...options.slice(index + 1)]);
  };
  const remove = (index: number) => onChange(options.filter((_, i) => i !== index));

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>, index: number) => {
    if (event.nativeEvent.isComposing) return;
    const empty = options[index]!.label === "";
    const above = () => (index === 0 ? onTitle() : focus(options[index - 1]!.id));

    if (event.key === "Enter") {
      event.preventDefault();
      if (!empty) return addAfter(index);
      if (options.length > 1) remove(index);
      onLeave();
    } else if (event.key === "Backspace" && empty) {
      event.preventDefault();
      above();
      if (options.length > 1) remove(index);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      above();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      if (index === options.length - 1) onLeave();
      else focus(options[index + 1]!.id);
    }
  };

  // Pasting several lines creates an option for each.
  const onPaste = (event: ClipboardEvent<HTMLInputElement>, index: number) => {
    const lines = event.clipboardData
      .getData("text/plain")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length < 2) return;
    event.preventDefault();
    if (options[index]!.label !== "") return addAfter(index, lines);
    const added = lines.map((label) => newOption(label));
    focusNext.current = added.at(-1)!.id;
    onChange([...options.slice(0, index), ...added, ...options.slice(index + 1)]);
  };

  return (
    <div className="options" ref={list}>
      {options.map((option, index) => (
        <div className="option" key={option.id}>
          {kind === "dropdown" ? (
            <span className="option__number" aria-hidden>
              {index + 1}
            </span>
          ) : (
            <input type={kind === "checkboxes" ? "checkbox" : "radio"} tabIndex={-1} disabled aria-hidden />
          )}
          <BlockInput
            className="option__input"
            data-option={option.id}
            value={option.label}
            maxLength={200}
            placeholder={`Option ${index + 1}`}
            aria-label={`Option ${index + 1}`}
            onValue={(label) => onChange(options.map((o) => (o.id === option.id ? { ...o, label } : o)))}
            onKeyDown={(event) => onKeyDown(event, index)}
            onPaste={(event) => onPaste(event, index)}
          />
          {options.length > 1 && (
            <button
              type="button"
              className="icon-btn icon-btn--small option__remove"
              aria-label={`Remove option ${index + 1}`}
              onClick={() => remove(index)}
            >
              <X className="icon icon--small" aria-hidden />
            </button>
          )}
        </div>
      ))}
      <button type="button" className="option-add" onClick={() => addAfter(options.length - 1)}>
        <Plus className="icon" aria-hidden />
        Add option
      </button>
    </div>
  );
}
