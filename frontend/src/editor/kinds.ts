import {
  Calendar,
  CircleDot,
  Hash,
  Heading1,
  Heading2,
  Heading3,
  Image,
  type LucideIcon,
  ListFilter,
  Mail,
  Minus,
  SlidersHorizontal,
  SquareCheck,
  Star,
  TextAlignStart,
  TextCursorInput,
  Type,
} from "lucide-react";
import type { QuestionKind } from "../api/types";

/** Something that can be inserted, or that a block can be turned into. */
export type BlockChoice =
  | { type: "question"; kind: QuestionKind }
  | { type: "paragraph" }
  | { type: "heading"; level: 1 | 2 | 3 }
  | { type: "horizontalRule" }
  | { type: "image" };

export type MenuItem = {
  id: string;
  group: "Questions" | "Content";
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
  group: "Content",
  label,
  keywords,
  icon,
  choice,
});

export const MENU_ITEMS: MenuItem[] = [
  question("short_text", "Short answer", TextCursorInput, "text input name line"),
  question("long_text", "Long answer", TextAlignStart, "text area paragraph comment"),
  question("single_choice", "Multiple choice", CircleDot, "radio single select option one"),
  question("checkboxes", "Checkboxes", SquareCheck, "multi select options many"),
  question("dropdown", "Dropdown", ListFilter, "select list menu choose"),
  question("rating", "Rating", Star, "stars score review"),
  question("scale", "Opinion scale", SlidersHorizontal, "nps linear likert 0 10 recommend"),
  question("number", "Number", Hash, "amount quantity integer"),
  question("email", "Email", Mail, "address contact"),
  question("date", "Date", Calendar, "day calendar"),
  text("paragraph", "Text", Type, "paragraph description", { type: "paragraph" }),
  text("heading1", "Heading 1", Heading1, "h1 title section", { type: "heading", level: 1 }),
  text("heading2", "Heading 2", Heading2, "h2 subtitle section", { type: "heading", level: 2 }),
  text("heading3", "Heading 3", Heading3, "h3 small section", { type: "heading", level: 3 }),
  text("image", "Picture", Image, "image photo png jpeg jpg", { type: "image" }),
  text("divider", "Divider", Minus, "line separator rule hr", { type: "horizontalRule" }),
];

const matches = (item: MenuItem, query: string) =>
  item.label.toLowerCase().includes(query) || item.keywords.split(" ").some((word) => word.startsWith(query));

export function filterItems(query: string): MenuItem[] {
  const wanted = query.trim().toLowerCase();
  return MENU_ITEMS.filter((item) => matches(item, wanted));
}

/** The item to highlight first: one whose name starts with the query, if there is one. */
export function bestMatch(items: MenuItem[], query: string): number {
  const wanted = query.trim().toLowerCase();
  return Math.max(
    0,
    items.findIndex((item) => item.label.toLowerCase().startsWith(wanted)),
  );
}

export const hasOptions = (kind: QuestionKind) =>
  kind === "single_choice" || kind === "checkboxes" || kind === "dropdown";
export const hasPlaceholder = (kind: QuestionKind) =>
  kind === "short_text" || kind === "long_text" || kind === "email" || kind === "number";
