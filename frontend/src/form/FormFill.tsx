import { ArrowLeft, CircleAlert, LoaderCircle } from "lucide-react";
import { type FormEvent, type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "../api/client";
import type { Answers, Block, Design, FormDoc, Inline } from "../api/types";
import { Cover, Logo } from "../images/Picture";
import { shownBlocks } from "./conditions";
import { questionsIn, readAnswers, type Values } from "./answers";
import { QuestionField } from "./QuestionField";
import { toSteps } from "./steps";
import { TextBlock } from "./TextBlock";
import "./form.css";

type Props = {
  title: string;
  doc: FormDoc;
  design: Design;
  onSubmit: (answers: Answers, trap: string) => Promise<void>;
};

const inputs = ":is(input, textarea, select)";
/** Clicks this soon after a new screen were meant for the one before it. */
const SETTLE_MS = 500;

/** A form that can be filled in. Used by the public page and by the preview. */
export function FormFill({ title, doc, design, onSubmit }: Props) {
  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState("");
  const [sending, setSending] = useState(false);
  const [step, setStep] = useState(0);
  const [goingBack, setGoingBack] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const trap = useRef<HTMLInputElement>(null);
  const stepBox = useRef<HTMLDivElement>(null);
  const moveOn = useRef<ReturnType<typeof setTimeout>>(undefined);
  const movedAt = useRef(-SETTLE_MS);

  const oneByOne = design.layout === "steps";
  // Conditions look only at earlier answers, so what comes before the current place never changes.
  const blocks = useMemo(() => shownBlocks(doc.content, values), [doc, values]);
  const questions = useMemo(() => questionsIn(blocks), [blocks]);
  const steps = useMemo(() => toSteps(title, blocks), [title, blocks]);
  const current = steps[Math.min(step, steps.length - 1)]!;
  const isLast = !oneByOne || step >= steps.length - 1;
  // For the timer below: an answer can add or remove the steps after it.
  const place = useRef({ step, last: steps.length - 1 });
  useEffect(() => {
    place.current = { step, last: steps.length - 1 };
  });

  const goTo = (next: number) => {
    clearTimeout(moveOn.current);
    movedAt.current = performance.now();
    setGoingBack(next < place.current.step);
    setStep(Math.max(0, Math.min(next, place.current.last)));
  };
  useEffect(() => () => clearTimeout(moveOn.current), []);

  // Each new screen takes the keyboard to its question. The first one leaves the page alone.
  const shownStep = useRef(0);
  useEffect(() => {
    if (!oneByOne || shownStep.current === step) return;
    shownStep.current = step;
    window.scrollTo(0, 0);
    const box = stepBox.current;
    const field =
      box?.querySelector<HTMLElement>("input:checked") ??
      box?.querySelector<HTMLElement>(`[data-question-id] ${inputs}`);
    // With text above the question, start at the top, so that nobody misses it.
    const target = current.text.length || !field ? box : field;
    target?.focus({ preventScroll: true });
  }, [oneByOne, step, current]);

  const showErrors = (found: Record<string, string>) => {
    setErrors(found);
    const first = questions.find(({ id }) => found[id]);
    if (!first) return;
    if (oneByOne) {
      const index = steps.findIndex(({ question }) => question?.attrs.id === first.id);
      if (index !== step) return goTo(index);
    }
    const input = form.current?.querySelector<HTMLElement>(`[data-question-id="${first.id}"] ${inputs}`);
    input?.focus({ preventScroll: true });
    input?.closest(".block")?.scrollIntoView({ block: "center" });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending || performance.now() - movedAt.current < SETTLE_MS) return;
    setFailure("");
    if (!isLast) {
      const asked = current.question ? [current.question.attrs] : [];
      const { errors: found } = readAnswers(asked, values);
      if (Object.keys(found).length) showErrors(found);
      else goTo(step + 1);
      return;
    }
    const { answers, errors: found } = readAnswers(questions, values);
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

  const field = (block: Extract<Block, { type: "question" }>) => {
    const { id } = block.attrs;
    return (
      <QuestionField
        key={id}
        block={block}
        value={values[id]}
        error={errors[id]}
        onChange={(value) => {
          clearTimeout(moveOn.current);
          setValues((old) => ({ ...old, [id]: value }));
          setErrors(({ [id]: _, ...rest }) => rest);
        }}
        // A short pause, so that people see what they picked.
        onPicked={
          oneByOne
            ? () => {
                moveOn.current = setTimeout(() => {
                  if (place.current.step < place.current.last) goTo(place.current.step + 1);
                }, 400);
              }
            : undefined
        }
      />
    );
  };

  // Holding Enter must not run through the questions.
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter" && event.repeat && !(event.target instanceof HTMLTextAreaElement)) event.preventDefault();
  };

  const isWelcome = oneByOne && !current.question && !isLast;
  const action = isWelcome ? "Start" : isLast ? (failure ? "Submit again" : "Submit") : "Next";

  const showHead = !oneByOne || step === 0;

  return (
    <>
      {showHead && <Cover id={design.cover} />}
      <form
        className={`page ${oneByOne ? "page--steps" : ""}`}
        onSubmit={submit}
        onKeyDown={onKeyDown}
        noValidate
        ref={form}
      >
        {showHead && <Logo id={design.logo} onCover={Boolean(design.cover) && !oneByOne} />}
        {oneByOne && <Progress done={step} total={steps.length} />}

        {oneByOne ? (
          <div className={`step ${goingBack ? "step--back" : ""}`} key={step} ref={stepBox} tabIndex={-1}>
            {step === 0 && title && !current.question && <Title text={title} />}
            {current.text.map((block, index) => (
              <TextBlock key={index} block={block} />
            ))}
            {current.question && field(current.question)}
          </div>
        ) : (
          <>
            {title && <Title text={title} />}
            {withoutTrailingSpace(blocks).map((block, index) =>
              block.type === "question" ? field(block) : <TextBlock key={index} block={block} />,
            )}
          </>
        )}

        <div className="visually-hidden" aria-hidden>
          <input ref={trap} name="leave-this-empty" tabIndex={-1} autoComplete="off" />
        </div>
        {failure && (
          <div className="block block--submit">
            <div className="notice notice--error notice--stack" role="alert">
              <CircleAlert className="icon" aria-hidden />
              <p className="notice__text">{failure} Your answers are still here.</p>
            </div>
          </div>
        )}
        <div className={`block ${failure ? "block--send" : "block--submit"}`}>
          <button type="submit" className="btn btn--large btn--primary" disabled={sending} aria-busy={sending}>
            {sending && <LoaderCircle className="icon icon--spin" aria-hidden />}
            {sending ? "Submitting" : action}
          </button>
          {oneByOne && step > 0 && (
            <button type="button" className="btn btn--large btn--quiet" onClick={() => goTo(step - 1)}>
              <ArrowLeft className="icon" aria-hidden />
              Back
            </button>
          )}
        </div>
        <p className="page__made">
          <a href="/" target="_blank" rel="noreferrer">
            Made with <span className="wordmark wordmark--small">Plainform</span>
          </a>
        </p>
      </form>
    </>
  );
}

const Title = ({ text }: { text: string }) => (
  <h1 className="page__title" tabIndex={-1}>
    {text}
  </h1>
);

function Progress({ done, total }: { done: number; total: number }) {
  // An answer can add questions. The bar then waits instead of jumping back.
  const shown = useRef({ done: 0, percent: 0 });
  const exact = total > 0 ? Math.round((done / total) * 100) : 0;
  const percent = done >= shown.current.done ? Math.max(exact, shown.current.percent) : exact;
  useEffect(() => {
    shown.current = { done, percent };
  });
  return (
    <div className="progress" role="progressbar" aria-label="Progress" aria-valuenow={percent}>
      <div className="progress__bar" style={{ transform: `scaleX(${percent / 100})` }} />
    </div>
  );
}

function withoutTrailingSpace(blocks: Block[]) {
  let end = blocks.length;
  while (end > 0 && blocks[end - 1]!.type === "paragraph" && !(blocks[end - 1] as { content?: Inline[] }).content)
    end--;
  return blocks.slice(0, end);
}
