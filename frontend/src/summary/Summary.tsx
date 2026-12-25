import { useQuery } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { type CSSProperties, useId } from "react";
import { api } from "../api/client";
import type { SummaryQuestion } from "../api/types";
import { ErrorText } from "../ui/ErrorText";
import { formatDay } from "../ui/format";
import "./summary.css";

type Props = { formId: string; onShowTable: () => void };

export function Summary({ formId, onShowTable }: Props) {
  const summary = useQuery({ queryKey: ["summary", formId], queryFn: () => api.getSummary(formId), staleTime: 0 });

  if (summary.data) return <SummaryList questions={summary.data.questions} onShowTable={onShowTable} />;
  if (summary.error) {
    return (
      <div className="summary__failed">
        <ErrorText>{summary.error.message}</ErrorText>
        <button type="button" className="btn" onClick={() => summary.refetch()}>
          Try again
        </button>
      </div>
    );
  }
  return (
    <p className="summary__note" role="status">
      Loading the summary…
    </p>
  );
}

type ListProps = { questions: SummaryQuestion[]; onShowTable: () => void };

export function SummaryList({ questions, onShowTable }: ListProps) {
  return (
    <div className="summary">
      {questions.map((question) => (
        <Section key={question.question_id} question={question} onShowTable={onShowTable} />
      ))}
    </div>
  );
}

function Section({ question, onShowTable }: { question: SummaryQuestion; onShowTable: () => void }) {
  const titleId = useId();
  const { answered, kind } = question;
  return (
    <section className="summary__question" aria-labelledby={titleId}>
      <h2 className="summary__title" id={titleId}>
        {question.title}
        {question.removed && <span className="tag">Removed</span>}
      </h2>
      <p className="summary__note">
        {answered === 0 ? "No answers yet" : countAnswers(answered)}
        {answered > 0 && kind === "checkboxes" && ". People could choose several."}
      </p>
      {answered > 0 && <Result question={question} onShowTable={onShowTable} />}
    </section>
  );
}

function Result({ question, onShowTable }: { question: SummaryQuestion; onShowTable: () => void }) {
  const { answered } = question;
  switch (question.type) {
    case "choices":
      return <Bars rows={question.options} answered={answered} />;
    case "steps":
      return question.kind === "rating" ? (
        <>
          <Average value={question.average} outOf={5} />
          <Bars
            inline
            answered={answered}
            rows={question.counts
              .map(({ value, count }) => ({ label: value === 1 ? "1 star" : `${value} stars`, count }))
              .reverse()}
          />
        </>
      ) : (
        <>
          <Average value={question.average} outOf={10} />
          <Columns counts={question.counts} answered={answered} />
        </>
      );
    case "number":
      return (
        <dl className="figures">
          <Figure label="Average" value={question.average} format={ROUNDED} />
          <Figure label="Lowest" value={question.min} format={EXACT} />
          <Figure label="Highest" value={question.max} format={EXACT} />
        </dl>
      );
    case "recent":
      return (
        <>
          <ul className="recent" role="list" aria-label="Latest answers">
            {question.answers.map((answer, index) => (
              <li key={index}>
                <p className="recent__answer">{question.kind === "date" ? formatDay(answer) : answer}</p>
              </li>
            ))}
          </ul>
          <button type="button" className="text-btn" onClick={onShowTable}>
            {answered > question.answers.length
              ? `See all ${countAnswers(answered)} in the table`
              : "See them in the table"}
          </button>
        </>
      );
  }
}

/** Horizontal bars. A full track means everyone who answered. */
function Bars({
  rows,
  answered,
  inline,
}: {
  rows: { label: string; count: number }[];
  answered: number;
  inline?: boolean;
}) {
  return (
    <ul className={`bars ${inline ? "bars--inline" : ""}`} role="list">
      {rows.map(({ label, count }, index) => (
        <li className="bar" key={index}>
          <span className="bar__label">{label}</span>{" "}
          <span className="bar__value">
            <strong>{count}</strong> ({percent(count, answered)})
          </span>
          <span className="bar__track" aria-hidden>
            <span className="bar__fill" style={{ width: `${(count / answered) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** One column per step, from 0 to 10. The most common answer has the full height. */
function Columns({ counts, answered }: { counts: { value: number; count: number }[]; answered: number }) {
  const most = Math.max(1, ...counts.map(({ count }) => count));
  return (
    <ul className="columns" role="list">
      {counts.map(({ value, count }) => (
        <li key={value}>
          <span className="visually-hidden">
            {value} of 10: {countAnswers(count)} ({percent(count, answered)})
          </span>
          <span className="column" aria-hidden>
            <span className="column__count">{count || ""}</span>
            <span className="column__fill" style={{ "--share": count / most } as CSSProperties} />
          </span>
          <span className="column__value" aria-hidden>
            {value}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Average({ value, outOf }: { value: number | null; outOf: 5 | 10 }) {
  if (value === null) return null;
  return (
    <div className="average">
      <p>
        <span className="average__value">{ONE_DECIMAL.format(value)}</span> of {outOf} on average
      </p>
      {outOf === 5 && (
        <span className="stars" aria-hidden>
          <Stars />
          <span className="stars__on" style={{ width: `${(value / outOf) * 100}%` }}>
            <Stars />
          </span>
        </span>
      )}
    </div>
  );
}

const Stars = () => (
  <span className="stars__row">
    {[1, 2, 3, 4, 5].map((value) => (
      <Star key={value} className="icon" />
    ))}
  </span>
);

const Figure = ({ label, value, format }: { label: string; value: number | null; format: Intl.NumberFormat }) => (
  <div>
    <dt>{label}</dt>
    <dd>{value === null ? "None" : format.format(value)}</dd>
  </div>
);

const ONE_DECIMAL = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });
// Two decimals, or more for very small averages that would otherwise read as 0.
const ROUNDED = new Intl.NumberFormat("en-GB", {
  maximumFractionDigits: 2,
  maximumSignificantDigits: 3,
  roundingPriority: "morePrecision",
});
const EXACT = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 20 });

const countAnswers = (count: number) => `${count} ${count === 1 ? "answer" : "answers"}`;

function percent(count: number, answered: number) {
  const share = (count / answered) * 100;
  // Rounding must not turn a few people into nobody, or almost everyone into everyone.
  if (share > 0 && share < 1) return "<1%";
  if (share > 99 && share < 100) return ">99%";
  return `${Math.round(share)}%`;
}
