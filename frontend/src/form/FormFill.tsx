import { Check, CircleAlert, LoaderCircle } from "lucide-react";
import { createElement, type FormEvent, Fragment, type ReactNode, useRef, useState } from "react";
import { ApiError } from "../api/client";
import type { Answers, Block, FormDoc, Inline, QuestionAttrs } from "../api/types";
import { ErrorText } from "../ui/ErrorText";
import { questionsIn, readAnswers, type Values } from "./answers";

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
    input?.closest(".block")?.scrollIntoView({ block: "center" });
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

  const send = (label: string) => (
    <button type="submit" className="btn btn--large btn--primary" disabled={sending} aria-busy={sending}>
      {sending && <LoaderCircle className="icon icon--spin" aria-hidden />}
      {sending ? "Submitting" : label}
    </button>
  );

  return (
    <form className="page" onSubmit={submit} noValidate ref={form}>
      {title && <h1 className="page__title">{title}</h1>}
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
      <div className="visually-hidden" aria-hidden>
        <input ref={trap} name="leave-this-empty" tabIndex={-1} autoComplete="off" />
      </div>
      {failure ? (
        <>
          <div className="block block--submit">
            <div className="notice notice--error notice--stack" role="alert">
              <CircleAlert className="icon" aria-hidden />
              <p className="notice__text">{failure} Your answers are still here.</p>
            </div>
          </div>
          <div className="block block--send">{send("Submit again")}</div>
        </>
      ) : (
        <div className="block block--submit">{send("Submit")}</div>
      )}
      <p className="page__made">
        <a href="/" target="_blank" rel="noreferrer">
          Made with <span className="wordmark wordmark--small">Plainform</span>
        </a>
      </p>
    </form>
  );
}

function withoutTrailingSpace(blocks: Block[]) {
  let end = blocks.length;
  while (end > 0 && blocks[end - 1]!.type === "paragraph" && !(blocks[end - 1] as { content?: Inline[] }).content) end--;
  return blocks.slice(0, end);
}

function TextBlock({ block }: { block: Exclude<Block, { type: "question" }> }) {
  if (block.type === "horizontalRule") {
    return (
      <div className="block block--divider">
        <hr className="divider" />
      </div>
    );
  }
  const content = block.content?.length ? block.content.map((part, i) => <InlineText key={i} part={part} />) : <br />;
  return block.type === "heading" ? (
    <div className="block block--heading">
      {/* The form title is the only h1 on the page. */}
      {createElement(`h${block.attrs.level + 1}`, { className: `heading-${block.attrs.level}` }, content)}
    </div>
  ) : (
    <div className="block block--text">
      <p className="text">{content}</p>
    </div>
  );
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
  const describedBy = error ? errorId : undefined;
  const head = (
    <>
      <span className="question__title">{title}</span>
      {required && <span className="question__required">Required</span>}
    </>
  );
  const block = { className: "block block--question", "data-question-id": id };
  const message = error && <ErrorText id={errorId}>{error}</ErrorText>;

  if (kind === "single_choice" || kind === "checkboxes") {
    const selected = Array.isArray(value) ? value : value ? [value] : [];
    const single = kind === "single_choice";
    return (
      <div {...block}>
        <div className="question__head" id={`${id}-title`}>
          {head}
        </div>
        <div
          className="options"
          role={single ? "radiogroup" : "group"}
          aria-labelledby={`${id}-title`}
          aria-describedby={describedBy}
          aria-invalid={Boolean(error)}
        >
          {options.map((option) => {
            const checked = selected.includes(option.id);
            return (
              <label className={`option ${checked ? "is-selected" : ""}`} key={option.id}>
                <input
                  type={single ? "radio" : "checkbox"}
                  name={id}
                  checked={checked}
                  onChange={(event) => {
                    if (single) onChange(option.id);
                    else if (event.target.checked) onChange([...selected, option.id]);
                    else onChange(selected.filter((other) => other !== option.id));
                  }}
                  // An optional choice can be taken back.
                  onClick={() => single && !required && checked && onChange("")}
                />
                {!single && <Check className="option__tick" strokeWidth={3} aria-hidden />}
                <span className="option__label">{option.label}</span>
              </label>
            );
          })}
        </div>
        {message}
      </div>
    );
  }

  const input = {
    id,
    placeholder,
    required,
    value: typeof value === "string" ? value : "",
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
    "aria-invalid": Boolean(error),
    "aria-describedby": describedBy,
  };
  return (
    <div {...block}>
      <label className="question__head" htmlFor={id}>
        {head}
      </label>
      {kind === "long_text" ? (
        <textarea {...input} className="field field--long" rows={4} />
      ) : (
        <input
          {...input}
          className={`field ${kind === "number" || kind === "date" ? "field--short" : ""}`}
          type={kind === "email" ? "email" : kind === "date" ? "date" : "text"}
          inputMode={kind === "number" ? "decimal" : undefined}
          autoComplete={kind === "email" ? "email" : undefined}
        />
      )}
      {message}
    </div>
  );
}
