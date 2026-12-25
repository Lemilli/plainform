import type { Block } from "../api/types";
import type { QuestionBlock } from "./QuestionField";
import type { TextBlockData } from "./TextBlock";

export type Step = { text: TextBlockData[]; question: QuestionBlock | null };

const isBlank = (block: TextBlockData) =>
  block.type === "horizontalRule" ||
  (block.type !== "image" && !block.content?.some((part) => part.type === "text" && part.text.trim()));

/**
 * Splits a form into screens. What comes before the first question is the welcome screen. Other
 * text goes with the question after it, and text at the very end stays with the last question.
 */
export function toSteps(title: string, blocks: Block[]): Step[] {
  const steps: Step[] = [];
  let text: TextBlockData[] = [];
  for (const block of blocks) {
    if (block.type !== "question") {
      if (!isBlank(block)) text.push(block);
      continue;
    }
    if (!steps.length && (title || text.length)) {
      steps.push({ text, question: null });
      text = [];
    }
    steps.push({ text, question: block });
    text = [];
  }
  const last = steps.at(-1);
  if (last) last.text = [...last.text, ...text];
  else steps.push({ text, question: null });
  return steps;
}
