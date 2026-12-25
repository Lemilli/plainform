// Mirrors docs/api-contract.md. Change the contract first.

export type PlainText = { type: "text"; text: string };
export type Mark =
  | { type: "bold" | "italic" | "underline" }
  | { type: "link"; attrs: { href: string } };
export type Inline = (PlainText & { marks?: Mark[] }) | { type: "hardBreak" };

export type QuestionKind =
  | "short_text"
  | "long_text"
  | "single_choice"
  | "checkboxes"
  | "dropdown"
  | "number"
  | "email"
  | "date"
  | "rating"
  | "scale";

export type ChoiceOption = { id: string; label: string };

export type QuestionAttrs = {
  id: string;
  kind: QuestionKind;
  required: boolean;
  placeholder: string;
  options: ChoiceOption[];
  /** Only for scale: what 0 and 10 mean. */
  low_label?: string;
  high_label?: string;
};

export type Block =
  | { type: "paragraph"; content?: Inline[] }
  | { type: "heading"; attrs: { level: 1 | 2 | 3 }; content?: Inline[] }
  | { type: "horizontalRule" }
  | { type: "question"; attrs: QuestionAttrs; content?: PlainText[] };

export type FormDoc = { type: "doc"; content: Block[] };

export type Design = {
  accent: "green" | "blue" | "violet" | "rose" | "orange" | "ink";
  background: "white" | "sand" | "mint" | "sky" | "blush" | "night";
  font: "plain" | "serif" | "rounded" | "mono";
  layout: "page" | "steps";
};

export type User = { id: string; email: string };

export type FormStatus = "draft" | "published" | "closed";

export type FormSummary = {
  id: string;
  title: string;
  status: FormStatus;
  public_id: string;
  response_count: number;
  updated_at: string;
};

export type FormDetail = FormSummary & {
  draft_doc: FormDoc;
  design: Design;
  revision: number;
  has_unpublished_changes: boolean;
  published_at: string | null;
};

export type SaveResult = Pick<FormDetail, "revision" | "updated_at" | "has_unpublished_changes">;

export type PublicForm =
  | { status: "open"; version_id: string; title: string; doc: FormDoc; design: Design }
  | { status: "closed"; title: string; design: Design };

export type AnswerValue = string | number | string[];
export type Answers = Record<string, AnswerValue>;

export type ResponsesPage = {
  columns: { question_id: string; title: string; kind: QuestionKind; removed: boolean }[];
  items: { id: string; submitted_at: string; answers: Answers }[];
  total: number;
  page: number;
  page_size: number;
};

export type SummaryQuestion = {
  question_id: string;
  title: string;
  kind: QuestionKind;
  removed: boolean;
  answered: number;
} & (
  | { type: "choices"; options: { label: string; count: number }[] }
  | { type: "steps"; average: number | null; counts: { value: number; count: number }[] }
  | { type: "number"; average: number | null; min: number | null; max: number | null }
  | { type: "recent"; answers: string[] }
);

export type Summary = { total: number; questions: SummaryQuestion[] };

export type ApiErrorBody = { code: string; message: string; errors?: Record<string, string> };
