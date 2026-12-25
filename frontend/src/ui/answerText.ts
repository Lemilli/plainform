import type { AnswerValue, QuestionKind } from "../api/types";
import { formatDay } from "./format";

const isStep = (value: number, from: number, to: number) => Number.isInteger(value) && value >= from && value <= to;

/**
 * An answer as people read it. The question may have had another kind when it was answered, so the
 * value decides as well as the kind.
 */
export function answerText(value: AnswerValue, kind: QuestionKind): string {
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "string") return formatDay(value);
  if (kind === "rating" && isStep(value, 1, 5)) return `${value} of 5`;
  if (kind === "scale" && isStep(value, 0, 10)) return `${value} of 10`;
  return String(value);
}
