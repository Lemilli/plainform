import {
  AlignLeft,
  AtSign,
  Calendar,
  CircleDot,
  Hash,
  Heading1,
  Heading2,
  Heading3,
  type LucideIcon,
  Minus,
  Pilcrow,
  SquareCheck,
  Type,
} from "lucide-react";
import type { QuestionKind } from "../api/types";

/** Something that can be inserted, or that a block can be turned into. */
export type BlockChoice =
  | { type: "question"; kind: QuestionKind }
  | { type: "paragraph" }
  | { type: "heading"; level: 1 | 2 | 3 }
  | { type: "horizontalRule" };

export type MenuItem = {
  id: string;
  group: "Questions" | "Text";
  label: string;
  keywords: string;
  icon: LucideIcon;
  choice: BlockChoice;
};

const question = (kind: QuestionKind, label: string, icon: LucideIcon, keywords: string): MenuItem => ({
  id: kind,
  group: "Questions",
  label,
  keywords,
  icon,
  choice: { type: "question", kind },
});

const text = (id: string, label: string, icon: LucideIcon, keywords: string, choice: BlockChoice): MenuItem => ({
  id,
  group: "Text",
  label,
  keywords,
  icon,
  choice,
});

export const MENU_ITEMS: MenuItem[] = [
  question("short_text", "Short answer", Type, "text input name line"),
  question("long_text", "Long answer", AlignLeft, "text area paragraph comment"),
  question("single_choice", "Multiple choice", CircleDot, "radio single select option one"),
  question("checkboxes", "Checkboxes", SquareCheck, "multi select options many"),
  question("number", "Number", Hash, "amount quantity integer"),
  question("email", "Email", AtSign, "address contact"),
  question("date", "Date", Calendar, "day calendar"),
  text("paragraph", "Text", Pilcrow, "paragraph description", { type: "paragraph" }),
  text("heading1", "Heading 1", Heading1, "h1 title section", { type: "heading", level: 1 }),
  text("heading2", "Heading 2", Heading2, "h2 subtitle section", { type: "heading", level: 2 }),
  text("heading3", "Heading 3", Heading3, "h3 small section", { type: "heading", level: 3 }),
  text("divider", "Divider", Minus, "line separator rule hr", { type: "horizontalRule" }),
];

export function filterItems(query: string, items = MENU_ITEMS): MenuItem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = items.filter((item) => {
    const haystack = `${item.label} ${item.keywords}`.toLowerCase().split(/\s+/);
    return words.every((word) => haystack.some((part) => part.startsWith(word)));
  });
  // Label matches first, so "text" offers Text before Long answer. Groups stay together.
  const first = (item: MenuItem) => item.label.toLowerCase().startsWith(words[0] ?? "");
  const lead = matches.find(first);
  if (!words.length || !lead) return matches;
  const inGroup = (group: string) =>
    matches.filter((i) => i.group === group).sort((a, b) => Number(first(b)) - Number(first(a)));
  return lead.group === "Questions"
    ? [...inGroup("Questions"), ...inGroup("Text")]
    : [...inGroup("Text"), ...inGroup("Questions")];
}

export const hasOptions = (kind: QuestionKind) => kind === "single_choice" || kind === "checkboxes";
export const hasPlaceholder = (kind: QuestionKind) => !hasOptions(kind) && kind !== "date";
