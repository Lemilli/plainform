import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { QuestionAttrs } from "../api/types";
import {
  continueBelow,
  deleteBlock,
  duplicateBlock,
  insertAfter,
  insertFollowUp,
  insertFromSlash,
  moveBlock,
  turnInto,
} from "./blocks";
import { createExtensions } from "./extensions";
import * as uploads from "../images/upload";
import { choosePictureFor } from "./pictures";
import { bestMatch, filterItems } from "./kinds";
import { normalizeLink } from "./TextToolbar";

let editor: Editor;
afterEach(() => editor?.destroy());

const question = (id: string, title: string, attrs: Partial<QuestionAttrs> = {}) => ({
  type: "question",
  attrs: { id, kind: "short_text", required: true, placeholder: "", options: [], ...attrs },
  content: [{ type: "text", text: title }],
});
const paragraph = (text = "") => ({ type: "paragraph", ...(text && { content: [{ type: "text", text }] }) });

function open(...content: object[]) {
  editor = new Editor({ extensions: createExtensions(), content: { type: "doc", content } });
  return editor;
}
const blocks = () => editor.getJSON().content!;
const ids = () => blocks().flatMap((b) => (b.type === "question" ? [b.attrs!.id as string] : []));
const posOf = (index: number) => {
  let pos = 0;
  for (let i = 0; i < index; i++) pos += editor.state.doc.child(i).nodeSize;
  return pos;
};

describe("question ids", () => {
  it("keeps the original id when a copy is pasted above it", () => {
    open(paragraph("Intro"), question("q1", "Name"));
    editor.commands.insertContentAt(0, question("q1", "Name copy"));
    expect(ids()).toHaveLength(2);
    expect(ids()[0]).not.toBe("q1");
    expect(ids()[1]).toBe("q1");
  });

  it("keeps the original id when a copy is pasted below it", () => {
    open(question("q1", "Name"), paragraph("End"));
    editor.commands.insertContentAt(editor.state.doc.content.size, question("q1", "Name copy"));
    expect(ids()[0]).toBe("q1");
    expect(ids()[1]).not.toBe("q1");
  });

  it("keeps the id when a question is moved, or deleted and undone", () => {
    open(question("q1", "Name"), question("q2", "Email"));
    const node = editor.state.doc.child(0);
    const { tr } = editor.state;
    tr.delete(0, node.nodeSize).insert(tr.doc.content.size, node);
    editor.view.dispatch(tr);
    expect(ids()).toEqual(["q2", "q1"]);
    deleteBlock(editor, posOf(1));
    expect(ids()).toEqual(["q2"]);
    editor.commands.undo();
    expect(ids()).toContain("q1");
  });

  it("gives a missing id a value", () => {
    open(paragraph());
    editor.commands.insertContentAt(0, question("", "Name"));
    expect(ids()[0]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("gives duplicates a new id", () => {
    open(question("q1", "Name"));
    duplicateBlock(editor, 0);
    expect(new Set(ids()).size).toBe(2);
    expect(blocks()[1]!.content).toEqual([{ type: "text", text: "Name" }]);
  });
});

describe("block operations", () => {
  it("replaces an empty line and keeps a written one", () => {
    open(paragraph());
    insertAfter(editor, 0, { type: "question", kind: "email" });
    expect(blocks().map((b) => b.type)).toEqual(["question"]);
    insertAfter(editor, 0, { type: "paragraph" });
    expect(blocks().map((b) => b.type)).toEqual(["question", "paragraph"]);
  });

  it("inserts from the slash menu below text that was already written", () => {
    open(paragraph("Hello /em"));
    insertFromSlash(editor, { from: 7, to: 10 }, { type: "question", kind: "email" });
    expect(blocks()).toMatchObject([{ content: [{ text: "Hello " }] }, { type: "question", attrs: { kind: "email" } }]);
  });

  it("leaves a line to write on after a divider", () => {
    open(paragraph());
    insertAfter(editor, 0, { type: "horizontalRule" });
    expect(blocks().map((b) => b.type)).toEqual(["horizontalRule", "paragraph"]);
  });

  it("keeps id and options between choice questions, and drops options otherwise", () => {
    const options = [{ id: "a", label: "Yes" }];
    open(question("q1", "Coming?", { kind: "single_choice", options }));
    turnInto(editor, 0, { type: "question", kind: "checkboxes" });
    expect(blocks()[0]!.attrs).toMatchObject({ id: "q1", kind: "checkboxes", options });
    turnInto(editor, 0, { type: "question", kind: "number" });
    expect(blocks()[0]!.attrs).toMatchObject({ id: "q1", kind: "number", options: [] });
  });

  it("turns text into a question and back", () => {
    open(paragraph("Your name"));
    turnInto(editor, 0, { type: "question", kind: "short_text" });
    expect(blocks()[0]).toMatchObject({ type: "question", content: [{ text: "Your name" }] });
    turnInto(editor, 0, { type: "heading", level: 2 });
    expect(blocks()[0]).toMatchObject({ type: "heading", attrs: { level: 2 }, content: [{ text: "Your name" }] });
  });

  it("never leaves an empty document", () => {
    open(question("q1", "Name"));
    deleteBlock(editor, 0);
    expect(blocks()).toMatchObject([{ type: "paragraph" }]);
    expect(blocks()[0]!.content).toBeUndefined();
  });

  it("reuses an empty line below a question", () => {
    open(question("q1", "Name"), paragraph());
    continueBelow(editor, 0);
    expect(blocks()).toHaveLength(2);
  });
});

describe("typing in a question title", () => {
  const type = (text: string) => {
    for (const char of text) {
      const { from, to } = editor.state.selection;
      const { view } = editor;
      const handled = view.someProp("handleTextInput", (f) => f(view, from, to, char, () => view.state.tr));
      if (!handled) view.dispatch(view.state.tr.insertText(char, from, to));
    }
  };

  it.each(["# of guests", "--- rules", "**all** of them"])("keeps the question for %j", (text) => {
    open({ ...question("q1", "x"), content: [] });
    editor.commands.setTextSelection(1);
    type(text);
    expect(blocks()).toMatchObject([{ type: "question", attrs: { id: "q1" }, content: [{ text }] }]);
  });

  it("still makes headings from ordinary text", () => {
    open(paragraph());
    editor.commands.setTextSelection(1);
    type("# Hello");
    expect(blocks()).toMatchObject([{ type: "heading", attrs: { level: 1 }, content: [{ text: "Hello" }] }]);
  });
});

describe("follow-ups and moving", () => {
  const options = [
    { id: "yes", label: "Yes" },
    { id: "no", label: "No" },
  ];
  const condition = (index: number) => blocks()[index]!.attrs!.show_if;

  it("adds follow-ups below the question, in the order they were added", () => {
    open(question("q1", "Like it?", { kind: "single_choice", options }), paragraph("End"));
    insertFollowUp(editor, 0, "yes");
    const second = insertFollowUp(editor, 0, "no");
    expect(blocks().map((b) => b.type)).toEqual(["question", "question", "question", "paragraph"]);
    expect([condition(1), condition(2)]).toEqual([
      { question_id: "q1", any_of: ["yes"] },
      { question_id: "q1", any_of: ["no"] },
    ]);
    expect(second).toBe(posOf(2));
  });

  it("moves a block and keeps its id and condition", () => {
    open(paragraph("A"), question("q1", "B"), paragraph("C"));
    expect(moveBlock(editor, posOf(1), -1)).toBe(0);
    expect(blocks().map((b) => b.type)).toEqual(["question", "paragraph", "paragraph"]);
    expect(moveBlock(editor, 0, 1)).toBe(posOf(1));
    expect(ids()).toEqual(["q1"]);
    expect(moveBlock(editor, posOf(2), 1)).toBe(posOf(2));
  });

  it("starts an ordinary line after a conditional one, and keeps a condition when the kind changes", () => {
    open({ ...paragraph("10% off"), attrs: { show_if: { question_id: "q1", any_of: ["no"] } } });
    editor.commands.setTextSelection(8);
    editor.commands.splitBlock();
    expect([condition(0), condition(1)]).toEqual([{ question_id: "q1", any_of: ["no"] }, null]);
    turnInto(editor, 0, { type: "question", kind: "short_text" });
    expect(condition(0)).toEqual({ question_id: "q1", any_of: ["no"] });
  });
});

describe("copying conditions", () => {
  const A = "11111111-1111-4111-8111-111111111111";
  const B = "22222222-2222-4222-8222-222222222222";
  const options = [
    { id: "yes", label: "Yes" },
    { id: "no", label: "No" },
  ];
  const show_if = { question_id: A, any_of: ["no"] };
  const discount = { ...paragraph("10% off"), attrs: { show_if } };

  it("keeps the condition of a text that is cut and pasted", () => {
    open(question(A, "Like it?", { kind: "single_choice", options }), discount);
    const html = editor.getHTML();
    editor.commands.setContent(html);
    expect(blocks()[1]!.attrs!.show_if).toEqual(show_if);
  });

  it("connects copied follow-ups to the copied question", () => {
    const pair = [
      question(A, "Like it?", { kind: "single_choice", options }),
      question(B, "Why not?", { show_if }),
      discount,
    ];
    open(...pair, paragraph("End"));
    editor.commands.insertContentAt(editor.state.doc.content.size, pair);
    const copied = blocks()[4]!.attrs!.id;
    expect(copied).not.toBe(A);
    expect(blocks().map((b) => b.attrs?.show_if?.question_id ?? null)).toEqual([
      null,
      A,
      A,
      null,
      null,
      copied,
      copied,
    ]);
  });
});

describe("typing after a move", () => {
  it("adds to the question instead of replacing it", () => {
    open(question("q1", "One"), question("q2", "Two"));
    moveBlock(editor, posOf(1), -1);
    editor.view.dispatch(editor.state.tr.insertText("!"));
    expect(blocks()).toMatchObject([{ attrs: { id: "q2" }, content: [{ text: "Two!" }] }, { attrs: { id: "q1" } }]);
  });
});

describe("pictures that arrive late", () => {
  const upload = () => {
    let finish!: (id: string | null) => void;
    vi.spyOn(uploads, "choosePicture").mockResolvedValue(new File([], "a.png", { type: "image/png" }));
    vi.spyOn(uploads, "uploadPicture").mockReturnValue(new Promise((resolve) => (finish = resolve as typeof finish)));
    return (id: string) => finish(id);
  };
  const pictures = () => blocks().map((b) => b.attrs?.image_id ?? null);
  afterEach(() => void vi.restoreAllMocks());

  it("go to their own question, even if it was moved meanwhile", async () => {
    open(question("q1", "One"), question("q2", "Two"), question("q3", "Three", { image_id: "old" }));
    const finish = upload();
    const done = choosePictureFor(editor, posOf(1));
    await Promise.resolve();
    moveBlock(editor, posOf(1), 1);
    await Promise.resolve();
    finish("new");
    await done;
    expect(ids()).toEqual(["q1", "q3", "q2"]);
    expect(pictures()).toEqual([null, "old", "new"]);
  });

  it("are dropped if their question was deleted", async () => {
    open(question("q1", "One"), question("q2", "Two"));
    const finish = upload();
    const done = choosePictureFor(editor, 0);
    await Promise.resolve();
    deleteBlock(editor, 0);
    await Promise.resolve();
    finish("new");
    await done;
    expect(pictures()).toEqual([null]);
  });
});

describe("copy and paste", () => {
  it("restores a question from its own HTML and ignores a broken one", () => {
    open(question("q1", "Size", { kind: "single_choice", options: [{ id: "a", label: "S <b>" }] }));
    const html = editor.getHTML();
    editor.commands.setContent(html);
    expect(blocks()[0]).toMatchObject({
      type: "question",
      attrs: { id: "q1", options: [{ id: "a", label: "S <b>" }] },
    });
    editor.commands.setContent('<div data-question="{nope">Text</div>');
    expect(blocks()[0]!.type).toBe("paragraph");
  });
});

describe("pasted links", () => {
  it("keeps web and mail links and drops the rest, which the server would refuse", () => {
    open(paragraph());
    editor.commands.setContent(
      '<p><a href="https://a.com">a</a> <a href="tel:123">b</a> <a href="/x">c</a> <a href="mailto:a@b.co">d</a></p>',
    );
    const linked = blocks()[0]!.content!.filter((part) => part.marks?.some((mark) => mark.type === "link"));
    expect(linked.map((part) => "text" in part && part.text)).toEqual(["a", "d"]);
  });
});

describe("menu search", () => {
  const find = (query: string) => {
    const items = filterItems(query);
    return { labels: items.map((i) => i.label), best: items[bestMatch(items, query)]?.label };
  };
  it("finds blocks by name and keyword, and highlights the best match", () => {
    expect(find("").labels).toHaveLength(16);
    expect(find("he")).toEqual({ labels: ["Checkboxes", "Heading 1", "Heading 2", "Heading 3"], best: "Heading 1" });
    expect(find("text").best).toBe("Text");
    expect(find("multiple ch").labels).toEqual(["Multiple choice"]);
    expect(find("radio").labels).toEqual(["Multiple choice"]);
    expect(find("zzz")).toEqual({ labels: [], best: undefined });
  });
});

describe("links", () => {
  it("completes addresses and refuses unsafe ones", () => {
    expect(normalizeLink("example.com/a")).toBe("https://example.com/a");
    expect(normalizeLink("me@example.com")).toBe("mailto:me@example.com");
    expect(normalizeLink("javascript:alert(1)")).toBeNull();
    expect(normalizeLink("  ")).toBeNull();
  });
});
