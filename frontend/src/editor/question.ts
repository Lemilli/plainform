import { mergeAttributes, Node } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import type { Condition, QuestionAttrs, QuestionKind } from "../api/types";
import { continueBelow } from "./blocks";
import { hasOptions, MENU_ITEMS } from "./kinds";
import { QuestionView } from "./QuestionView";

const KINDS = new Set<string>(
  MENU_ITEMS.flatMap((item) => (item.choice.type === "question" ? [item.choice.kind] : [])),
);

const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f-]{36}$/.test(value);

function readCopiedCondition(raw: unknown): Condition | null {
  const { question_id, any_of } = (raw ?? {}) as Partial<Condition>;
  if (!isId(question_id) || !Array.isArray(any_of) || !any_of.length) return null;
  return { question_id, any_of: any_of.map(String) };
}

/** Reads a question copied from another Plainform editor. Anything unexpected is dropped. */
function parseCopied(element: HTMLElement): QuestionAttrs | false {
  try {
    const raw = JSON.parse(element.getAttribute("data-question") ?? "");
    if (!KINDS.has(raw.kind)) return false;
    const options = Array.isArray(raw.options) ? raw.options : [];
    return {
      id: String(raw.id ?? ""),
      kind: raw.kind as QuestionKind,
      required: raw.required === true,
      placeholder: typeof raw.placeholder === "string" ? raw.placeholder : "",
      low_label: typeof raw.low_label === "string" ? raw.low_label : "",
      high_label: typeof raw.high_label === "string" ? raw.high_label : "",
      image_id: isId(raw.image_id) ? raw.image_id : null,
      image_alt: typeof raw.image_alt === "string" ? raw.image_alt : "",
      show_if: readCopiedCondition(raw.show_if),
      options: options
        .filter((o: unknown): o is { id: string; label: string } => {
          const option = o as { id?: unknown; label?: unknown } | null;
          return typeof option?.id === "string" && typeof option.label === "string";
        })
        .map(({ id, label }: { id: string; label: string }) => ({ id, label })),
    };
  } catch {
    return false;
  }
}

/** A question is one block. Its text content is the title; the answer field lives in attributes. */
export const Question = Node.create({
  name: "question",
  group: "block",
  content: "text*",
  marks: "",
  defining: true,
  isolating: true,
  priority: 1000,

  addAttributes() {
    return {
      id: { default: "", rendered: false },
      kind: { default: "short_text", rendered: false },
      required: { default: true, rendered: false },
      placeholder: { default: "", rendered: false },
      options: { default: [], rendered: false },
      low_label: { default: "", rendered: false },
      high_label: { default: "", rendered: false },
      image_id: { default: null, rendered: false },
      image_alt: { default: "", rendered: false },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-question]", getAttrs: parseCopied }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-question": JSON.stringify(node.attrs) }), 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(QuestionView);
  },

  addKeyboardShortcuts() {
    const titleAtCursor = () => {
      const { $from, empty } = this.editor.state.selection;
      if ($from.parent.type.name !== this.name) return null;
      return { node: $from.parent, pos: $from.before(), atStart: empty && $from.parentOffset === 0 };
    };

    // Shortcuts that change the block type would replace the question.
    const keepQuestion = () => titleAtCursor() !== null;

    return {
      "Mod-Alt-0": keepQuestion,
      "Mod-Alt-1": keepQuestion,
      "Mod-Alt-2": keepQuestion,
      "Mod-Alt-3": keepQuestion,
      Enter: () => {
        const title = titleAtCursor();
        if (!title) return false;
        const dom = this.editor.view.nodeDOM(title.pos) as HTMLElement | null;
        const option = dom?.querySelector<HTMLInputElement>("[data-option]");
        if (hasOptions(title.node.attrs.kind) && option) option.focus();
        else continueBelow(this.editor, title.pos);
        return true;
      },
      // A title is a single line.
      "Shift-Enter": keepQuestion,
      Backspace: () => {
        const title = titleAtCursor();
        if (!title?.atStart) return false;
        const { tr, schema, doc } = this.editor.state;
        if (title.node.content.size === 0) {
          tr.replaceWith(title.pos, title.pos + title.node.nodeSize, schema.nodes.paragraph!.create());
          this.editor.view.dispatch(tr);
          this.editor.commands.setTextSelection(title.pos + 1);
          return true;
        }
        const before = doc.resolve(title.pos).nodeBefore;
        if (before?.type.name === "paragraph" && before.content.size === 0) {
          this.editor.view.dispatch(tr.delete(title.pos - before.nodeSize, title.pos));
        }
        return true;
      },
    };
  },
});
