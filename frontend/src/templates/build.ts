import type { Block, Design, FormDoc, QuestionAttrs, QuestionKind } from "../api/types";

type ChoiceKind = "single_choice" | "checkboxes" | "dropdown";

/** A question without ids. Questions are required unless `optional` is set. */
export type TemplateQuestion = { title: string; optional?: true } & (
  | { kind: "short_text" | "long_text" | "number" | "email"; placeholder?: string }
  | { kind: "date" | "rating" }
  | { kind: "scale"; low: string; high: string }
  | { kind: ChoiceKind; options: string[] }
);

export type Template = {
  id: string;
  /** Shown on the card, and the title of the new form. */
  name: string;
  description: string;
  intro: string;
  design: Design;
  /** The one or two question kinds that the card draws. */
  preview: QuestionKind[];
  questions: TemplateQuestion[];
};

// Not the editor's helper: importing it would load the whole editor on the forms list.
const newId = () => crypto.randomUUID();

function buildQuestion(question: TemplateQuestion): Block {
  const attrs: QuestionAttrs = {
    id: newId(),
    kind: question.kind,
    required: !question.optional,
    placeholder: "placeholder" in question ? (question.placeholder ?? "") : "",
    options: "options" in question ? question.options.map((label) => ({ id: newId(), label })) : [],
    ...(question.kind === "scale" && { low_label: question.low, high_label: question.high }),
  };
  return { type: "question", attrs, content: [{ type: "text", text: question.title }] };
}

/** What a new form starts with. Every call makes new ids, so no two forms share a question. */
export function buildForm({ name, intro, design, questions }: Template): {
  title: string;
  draft_doc: FormDoc;
  design: Design;
} {
  const introBlock: Block = { type: "paragraph", content: [{ type: "text", text: intro }] };
  return {
    title: name,
    draft_doc: { type: "doc", content: [introBlock, ...questions.map(buildQuestion)] },
    design,
  };
}
