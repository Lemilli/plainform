import type { Block, Condition, Design, FormDoc, QuestionAttrs, QuestionKind } from "../api/types";
import { choicesOf, titleOf } from "../form/conditions";

type ChoiceKind = "single_choice" | "checkboxes" | "dropdown";

/** A question without ids. Questions are required unless `optional` is set. */
export type TemplateQuestion = {
  title: string;
  optional?: true;
  /** Shown only if an earlier question, by its title, has one of these answers. */
  only_if?: { title: string; is: string[] };
} & (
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

function buildQuestion(question: TemplateQuestion, earlier: Block[]): Block {
  const attrs: QuestionAttrs = {
    id: newId(),
    kind: question.kind,
    required: !question.optional,
    placeholder: "placeholder" in question ? (question.placeholder ?? "") : "",
    options: "options" in question ? question.options.map((label) => ({ id: newId(), label })) : [],
    ...(question.only_if && { show_if: buildCondition(question.only_if, earlier) }),
    ...(question.kind === "scale" && { low_label: question.low, high_label: question.high }),
  };
  return { type: "question", attrs, content: [{ type: "text", text: question.title }] };
}

function buildCondition({ title, is }: NonNullable<TemplateQuestion["only_if"]>, earlier: Block[]): Condition {
  const source = earlier.find((block) => block.type === "question" && titleOf(block) === title);
  if (source?.type !== "question") throw new Error(`No earlier question is called "${title}"`);
  const any_of = choicesOf(source.attrs).filter(({ label }) => is.includes(label));
  return { question_id: source.attrs.id, any_of: any_of.map(({ value }) => value) };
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
    draft_doc: {
      type: "doc",
      content: questions.reduce<Block[]>(
        (blocks, question) => [...blocks, buildQuestion(question, blocks)],
        [introBlock],
      ),
    },
    design,
  };
}
