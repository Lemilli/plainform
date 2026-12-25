import type { Answers, FormDoc, QuestionAttrs, QuestionKind } from "../api/types";

/** What the inputs hold: text as typed, or the ids of the selected options. */
export type Values = Record<string, string | string[]>;

const LIMITS: Partial<Record<QuestionKind, number>> = { short_text: 500, long_text: 5000, email: 254 };

// The same wording as the server's.
const REQUIRED: Record<QuestionKind, string> = {
  short_text: "Please answer this question.",
  long_text: "Please answer this question.",
  single_choice: "Please select an option.",
  checkboxes: "Please select at least one option.",
  dropdown: "Please select an option.",
  rating: "Please choose a rating.",
  scale: "Please choose a number from 0 to 10.",
  number: "Please enter a number.",
  email: "Please enter your email.",
  date: "Please enter a date.",
};

export const questionsIn = (doc: FormDoc): QuestionAttrs[] =>
  doc.content.flatMap((block) => (block.type === "question" ? [block.attrs] : []));

/**
 * Many phones offer a comma as the only decimal sign, so "1,5" is read as 1.5. "1,500" could mean
 * two different numbers, so it is refused, as are whole numbers too long to be stored exactly.
 */
function readNumber(text: string): number | null {
  const value = /^[+-]?\d+,(\d{1,2}|\d{4,})$/.test(text) ? text.replace(",", ".") : text;
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(value)) return null;
  const number = Number(value);
  return Number.isFinite(number) && (!Number.isInteger(number) || Number.isSafeInteger(number)) ? number : null;
}

/** Turns input values into answers. The server checks everything again. */
export function readAnswers(questions: QuestionAttrs[], values: Values) {
  const answers: Answers = {};
  const errors: Record<string, string> = {};

  for (const { id, kind, required } of questions) {
    const raw = values[id] ?? "";
    if (Array.isArray(raw)) {
      if (raw.length) answers[id] = raw;
      else if (required) errors[id] = REQUIRED[kind];
      continue;
    }
    const value = raw.trim();
    const limit = LIMITS[kind];
    if (!value) {
      if (required) errors[id] = REQUIRED[kind];
    } else if (limit && value.length > limit) {
      errors[id] = `Please use ${limit.toLocaleString("en-US")} characters or fewer.`;
    } else if (kind === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      errors[id] = "Please enter a valid email.";
    } else if (kind === "rating" || kind === "scale") {
      answers[id] = Number(value);
    } else if (kind === "number") {
      const number = readNumber(value);
      if (number !== null) answers[id] = number;
      else errors[id] = "Please enter a valid number.";
    } else {
      answers[id] = value;
    }
  }
  return { answers, errors };
}
