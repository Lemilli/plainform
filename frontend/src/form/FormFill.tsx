import { ArrowRight } from "lucide-react";
import { createElement, type FormEvent, Fragment, type ReactNode, useRef, useState } from "react";
import { ApiError } from "../api/client";
import type { Answers, Block, FormDoc, Inline, QuestionAttrs } from "../api/types";
import { questionsIn, readAnswers, type Values } from "./answers";
import "./form.css";

type Props = {
  title: string;
  doc: FormDoc;
  onSubmit: (answers: Answers, trap: string) => Promise<void>;
};

/** A form that can be filled in. Used by the public page and by the preview. */
export function FormFill({ title, doc, onSubmit }: Props) {
  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState("");
  const [sending, setSending] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const trap = useRef<HTMLInputElement>(null);

  const showErrors = (found: Record<string, string>) => {
    setErrors(found);
    const first = questionsIn(doc).find(({ id }) => found[id]);
    if (!first) return;
    const input = form.current?.querySelector<HTMLElement>(`[data-question-id="${first.id}"] :is(input, textarea)`);
    input?.focus({ preventScroll: true });
    input?.closest(".question")?.scrollIntoView({ block: "center" });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    setFailure("");
    const { answers, errors: found } = readAnswers(questionsIn(doc), values);
    if (Object.keys(found).length) return showErrors(found);

    setSending(true);
    try {
      await onSubmit(answers, trap.current?.value ?? "");
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Something went wrong. Please try again.");
      if (error instanceof ApiError) showErrors(error.errors);
    } finally {
      setSending(false);
    }
  };

  const change = (id: string, value: string | string[]) => {
    setValues((old) => ({ ...old, [id]: value }));
    setErrors(({ [id]: _, ...rest }) => rest);
  };

  return (
    <form className="form-page" onSubmit={submit} noValidate ref={form}>
      {title && <h1 className="form-title">{title}</h1>}
      <div className="doc">
        {withoutTrailingSpace(doc.content).map((block, index) =>
          block.type === "question" ? (
            <Question
              key={block.attrs.id}
              question={block.attrs}
              title={block.content?.map((part) => part.text).join("") ?? ""}
              value={values[block.attrs.id]}
              error={errors[block.attrs.id]}
              onChange={(value) => change(block.attrs.id, value)}
            />
          ) : (
            <TextBlock key={index} block={block} />
          ),
        )}
      </div>
      <div className="trap" aria-hidden>
        <input ref={trap} name="leave-this-empty" tabIndex={-1} autoComplete="off" />
      </div>
      {failure && (
        <p className="form-error" role="alert">
          {failure}
        </p>
      )}
      <button type="submit" className="submit-button" disabled={sending}>
        {sending ? "Submitting…" : "Submit"}
        <ArrowRight size={18} aria-hidden />
      </button>
    </form>
  );
}

function withoutTrailingSpace(blocks: Block[]) {
  let end = blocks.length;
  while (end > 0 && blocks[end - 1]!.type === "paragraph" && !(blocks[end - 1] as { content?: Inline[] }).content) end--;
  return blocks.slice(0, end);
}

function TextBlock({ block }: { block: Exclude<Block, { type: "question" }> }) {
  if (block.type === "horizontalRule") return <hr />;
  const content = block.content?.length ? block.content.map((part, i) => <InlineText key={i} part={part} />) : <br />;
  // The form title is the only h1 on the page.
  return block.type === "heading"
    ? createElement(`h${block.attrs.level + 1}`, { className: `heading-${block.attrs.level}` }, content)
    : createElement("p", null, content);
}

function InlineText({ part }: { part: Inline }) {
  if (part.type === "hardBreak") return <br />;
  return (part.marks ?? []).reduce<ReactNode>((text, mark) => {
    switch (mark.type) {
      case "bold":
        return <strong>{text}</strong>;
      case "italic":
        return <em>{text}</em>;
      case "underline":
        return <u>{text}</u>;
      case "link":
        return /^(https?:|mailto:)/i.test(mark.attrs.href) ? (
          <a href={mark.attrs.href} target="_blank" rel="noopener noreferrer nofollow">
            {text}
          </a>
        ) : (
          text
        );
      default:
        return text;
    }
  }, <Fragment>{part.text}</Fragment>);
}

type QuestionProps = {
  question: QuestionAttrs;
  title: string;
  value: string | string[] | undefined;
  error: string | undefined;
  onChange: (value: string | string[]) => void;
};

function Question({ question, title, value, error, onChange }: QuestionProps) {
  const { id, kind, required, placeholder, options } = question;
  const errorId = `${id}-error`;
  const heading = (
    <>
      {title}
      {required && (
        <span className="required-mark" aria-hidden>
          *
        </span>
      )}
    </>
  );
  const wrapper = { className: `question ${error ? "is-invalid" : ""}`, "data-question-id": id };
  const described = { "aria-invalid": Boolean(error), "aria-describedby": error ? errorId : undefined };
  const message = error && (
    <p className="field-error" id={errorId}>
      {error}
    </p>
  );

  if (kind === "single_choice" || kind === "checkboxes") {
    const selected = Array.isArray(value) ? value : value ? [value] : [];
    const single = kind === "single_choice";
    return (
      <fieldset {...wrapper} aria-describedby={described["aria-describedby"]}>
        <legend className="question-title">{heading}</legend>
        <div className="options">
          {options.map((option) => (
            <label className="option" key={option.id}>
              <input
                type={single ? "radio" : "checkbox"}
                name={id}
                checked={selected.includes(option.id)}
                aria-invalid={described["aria-invalid"]}
                onChange={(event) => {
                  if (single) onChange(option.id);
                  else if (event.target.checked) onChange([...selected, option.id]);
                  else onChange(selected.filter((other) => other !== option.id));
                }}
                // An optional choice can be taken back.
                onClick={() => single && !required && selected.includes(option.id) && onChange("")}
              />
              {option.label}
            </label>
          ))}
        </div>
        {message}
      </fieldset>
    );
  }

  const input = {
    id,
    placeholder,
    required,
    value: typeof value === "string" ? value : "",
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
    ...described,
  };
  return (
    <div {...wrapper}>
      <label className="question-title" htmlFor={id}>
        {heading}
      </label>
      <div className={`field ${kind === "long_text" ? "field-long" : ""}`}>
        {kind === "long_text" ? (
          <textarea {...input} rows={4} />
        ) : (
          <input
            {...input}
            type={kind === "email" ? "email" : kind === "date" ? "date" : "text"}
            inputMode={kind === "number" ? "decimal" : undefined}
            autoComplete={kind === "email" ? "email" : undefined}
          />
        )}
      </div>
      {message}
    </div>
  );
}
