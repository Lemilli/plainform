import type { Editor, Range } from "@tiptap/core";
import type { Node, Schema } from "@tiptap/pm/model";
import { NodeSelection, TextSelection, type Transaction } from "@tiptap/pm/state";
import type { ChoiceOption, QuestionAttrs, QuestionKind } from "../api/types";
import { type BlockChoice, hasOptions, hasPlaceholder } from "./kinds";

// Every block is a direct child of the document, so a position is always a top-level one.

export const newId = () => crypto.randomUUID();
export const newOption = (label = ""): ChoiceOption => ({ id: newId(), label });

export function newQuestion(kind: QuestionKind): QuestionAttrs {
  return {
    id: newId(),
    kind,
    required: true,
    placeholder: "",
    options: hasOptions(kind) ? [newOption()] : [],
  };
}

function createBlock(schema: Schema, choice: BlockChoice, text = ""): Node {
  const content = text ? schema.text(text) : undefined;
  switch (choice.type) {
    case "question":
      return schema.nodes.question!.create(newQuestion(choice.kind), content);
    case "heading":
      return schema.nodes.heading!.create({ level: choice.level }, content);
    case "horizontalRule":
      return schema.nodes.horizontalRule!.create();
    default:
      return schema.nodes.paragraph!.create(null, content);
  }
}

/** Puts the cursor in the block at `pos`, or in the next one if it holds no text. */
function placeCursor(tr: Transaction, pos: number) {
  let node = tr.doc.nodeAt(pos);
  if (node && !node.isTextblock) {
    pos += node.nodeSize;
    node = tr.doc.nodeAt(pos);
    if (!node?.isTextblock) tr.insert(pos, tr.doc.type.schema.nodes.paragraph!.create());
  }
  const end = pos + 1 + (tr.doc.nodeAt(pos)?.content.size ?? 0);
  tr.setSelection(TextSelection.create(tr.doc, end)).scrollIntoView();
}

function apply(editor: Editor, tr: Transaction) {
  editor.view.dispatch(tr);
  editor.view.focus();
}

/**
 * Moves the cursor into the block at `pos`. Unlike Tiptap's `focus` command, which waits for the
 * next frame, this is immediate, so fast typing cannot land in the previous field.
 */
export function focusBlock(editor: Editor, pos: number) {
  const { tr } = editor.state;
  placeCursor(tr, pos);
  apply(editor, tr);
}

export function insertAfter(editor: Editor, pos: number, choice: BlockChoice) {
  const { tr, schema, doc } = editor.state;
  const node = doc.nodeAt(pos);
  if (!node) return;
  // An empty line is a slot to fill, not something to keep above the new block.
  if (node.type.name === "paragraph" && node.content.size === 0) {
    tr.replaceWith(pos, pos + node.nodeSize, createBlock(schema, choice));
    placeCursor(tr, pos);
  } else {
    const after = pos + node.nodeSize;
    tr.insert(after, createBlock(schema, choice));
    placeCursor(tr, after);
  }
  apply(editor, tr);
}

export function insertFromSlash(editor: Editor, range: Range, choice: BlockChoice) {
  const { tr, schema } = editor.state;
  tr.delete(range.from, range.to);
  const $pos = tr.doc.resolve(range.from);
  const pos = $pos.before(1);
  const isText = choice.type === "paragraph" || choice.type === "heading";
  if ($pos.parent.content.size === 0) {
    tr.replaceWith(pos, $pos.after(1), createBlock(schema, choice));
    placeCursor(tr, pos);
  } else if (isText) {
    const attrs = choice.type === "heading" ? { level: choice.level } : null;
    tr.setBlockType(range.from, range.from, schema.nodes[choice.type]!, attrs);
  } else {
    const after = $pos.after(1);
    tr.insert(after, createBlock(schema, choice));
    placeCursor(tr, after);
  }
  apply(editor, tr);
}

export function turnInto(editor: Editor, pos: number, choice: BlockChoice) {
  const { tr, schema, doc } = editor.state;
  const node = doc.nodeAt(pos);
  if (!node) return;
  if (node.type.name === "question" && choice.type === "question") {
    const old = node.attrs as QuestionAttrs;
    const options = hasOptions(choice.kind) ? old.options : [];
    tr.setNodeMarkup(pos, null, {
      ...old,
      kind: choice.kind,
      placeholder: hasPlaceholder(choice.kind) ? old.placeholder : "",
      options: hasOptions(choice.kind) && !options.length ? [newOption()] : options,
    } satisfies QuestionAttrs);
  } else if (node.type.name !== "question" && choice.type !== "question" && choice.type !== "horizontalRule") {
    // Between text and heading, keep bold, links and so on.
    const { show_if } = node.attrs;
    const attrs = choice.type === "heading" ? { level: choice.level, show_if } : { show_if };
    tr.setNodeMarkup(pos, schema.nodes[choice.type]!, attrs);
  } else {
    tr.replaceWith(pos, pos + node.nodeSize, createBlock(schema, choice, node.textContent));
    if (node.attrs.show_if) tr.setNodeAttribute(pos, "show_if", node.attrs.show_if);
  }
  placeCursor(tr, pos);
  apply(editor, tr);
}

export function duplicateBlock(editor: Editor, pos: number) {
  const { tr, doc } = editor.state;
  const node = doc.nodeAt(pos);
  if (!node) return;
  const copy =
    node.type.name === "question"
      ? node.type.create({ ...node.attrs, id: newId() }, node.content)
      : node.copy(node.content);
  const after = pos + node.nodeSize;
  tr.insert(after, copy);
  placeCursor(tr, after);
  apply(editor, tr);
}

export function deleteBlock(editor: Editor, pos: number) {
  const { tr, schema, doc } = editor.state;
  const node = doc.nodeAt(pos);
  if (!node) return;
  if (doc.childCount === 1) {
    tr.replaceWith(pos, pos + node.nodeSize, schema.nodes.paragraph!.create());
  } else {
    tr.delete(pos, pos + node.nodeSize);
  }
  apply(editor, tr);
}

/** Adds a question that is shown only for one answer to the question at `pos`. Returns its place. */
export function insertFollowUp(editor: Editor, pos: number, value: string): number {
  const { tr, schema, doc } = editor.state;
  const source = doc.nodeAt(pos)!;
  const id = source.attrs.id as string;
  let after = pos + source.nodeSize;
  // Below the follow-ups that are already there, so that they stay in the order they were added.
  for (let next = doc.nodeAt(after); next?.attrs.show_if?.question_id === id; next = doc.nodeAt(after)) {
    after += next.nodeSize;
  }
  const attrs = { ...newQuestion("long_text"), required: false, show_if: { question_id: id, any_of: [value] } };
  tr.insert(after, schema.nodes.question!.create(attrs));
  placeCursor(tr, after);
  apply(editor, tr);
  return after;
}

/** Swaps a block with its neighbour. Returns its new place. */
export function moveBlock(editor: Editor, pos: number, direction: -1 | 1): number {
  const { tr, doc } = editor.state;
  const node = doc.nodeAt(pos);
  const other = direction < 0 ? doc.resolve(pos).nodeBefore : node && doc.nodeAt(pos + node.nodeSize);
  if (!node || !other) return pos;
  const to = direction < 0 ? pos - other.nodeSize : pos + other.nodeSize;
  tr.delete(pos, pos + node.nodeSize).insert(to, node);
  // With a selected block, the next key would replace it. Only pictures and dividers have no text.
  if (node.isTextblock) placeCursor(tr, to);
  else tr.setSelection(NodeSelection.create(tr.doc, to)).scrollIntoView();
  apply(editor, tr);
  return to;
}

export function setBlockAttrs(editor: Editor, pos: number, attrs: Record<string, unknown>) {
  const { tr, doc } = editor.state;
  const node = doc.nodeAt(pos);
  if (!node) return;
  editor.view.dispatch(tr.setNodeMarkup(pos, null, { ...node.attrs, ...attrs }));
}

/** Moves on from a question: into an empty line below it, or into a new one. */
export function continueBelow(editor: Editor, pos: number) {
  const { tr, schema, doc } = editor.state;
  const node = doc.nodeAt(pos);
  if (!node) return;
  const after = pos + node.nodeSize;
  const next = doc.nodeAt(after);
  if (!(next?.type.name === "paragraph" && next.content.size === 0)) {
    tr.insert(after, schema.nodes.paragraph!.create());
  }
  placeCursor(tr, after);
  apply(editor, tr);
}
