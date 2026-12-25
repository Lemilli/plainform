import type { Block, Condition, QuestionAttrs, QuestionKind } from "../api/types";
import type { Values } from "./answers";

// The server decides the same way in backend/forms, and its result is the one that counts.

const SOURCES: QuestionKind[] = ["single_choice", "dropdown", "checkboxes", "rating", "scale"];
export const canDecide = (kind: QuestionKind) => SOURCES.includes(kind);

export const conditionOf = (block: Block): Condition | null =>
  ("attrs" in block && block.attrs && "show_if" in block.attrs && block.attrs.show_if) || null;

/** The answers a question can give a condition: option ids, or numbers as text. */
export function choicesOf({ kind, options }: QuestionAttrs): { value: string; label: string }[] {
  const numbers = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => ({ value: String(from + i), label: String(from + i) }));
  if (kind === "rating") return numbers(1, 5);
  if (kind === "scale") return numbers(0, 10);
  return canDecide(kind) ? options.map(({ id, label }) => ({ value: id, label })) : [];
}

/** The blocks to show for these answers. A question that is hidden hides what depends on it. */
export function shownBlocks(blocks: Block[], values: Values): Block[] {
  const given = new Map<string, string[]>();
  return blocks.filter((block) => {
    const condition = conditionOf(block);
    const shown = !condition || condition.any_of.some((value) => given.get(condition.question_id)?.includes(value));
    if (shown && block.type === "question" && canDecide(block.attrs.kind)) {
      const value = values[block.attrs.id];
      given.set(block.attrs.id, Array.isArray(value) ? value : value ? [value] : []);
    }
    return shown;
  });
}

export type ConditionState = { source: Extract<Block, { type: "question" }>; labels: string[] } | "broken";

/** Explains a condition with the blocks above it, or finds that it cannot work any more. */
export function readCondition(condition: Condition, above: Block[]): ConditionState {
  const source = above.find((block) => block.type === "question" && block.attrs.id === condition.question_id);
  if (source?.type !== "question") return "broken";
  const labels = choicesOf(source.attrs).filter(({ value }) => condition.any_of.includes(value));
  return labels.length ? { source, labels: labels.map(({ label }) => label) } : "broken";
}

export const titleOf = (block: Extract<Block, { type: "question" }>) =>
  block.content
    ?.map((part) => part.text)
    .join("")
    .trim() || "Untitled question";
