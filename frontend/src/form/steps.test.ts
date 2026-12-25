import { expect, it } from "vitest";
import type { Block, FormDoc } from "../api/types";
import { toSteps } from "./steps";

const text = (value: string): Block => ({ type: "paragraph", content: [{ type: "text", text: value }] });
const question = (id: string): Block => ({
  type: "question",
  attrs: { id, kind: "short_text", required: false, placeholder: "", options: [] },
});
const doc = (...content: Block[]): FormDoc => ({ type: "doc", content });
const shape = (title: string, form: FormDoc) =>
  toSteps(title, form.content).map((step) => [step.text.length, step.question?.attrs.id ?? null]);

it("starts with a welcome screen and keeps text with its question", () => {
  expect(shape("Title", doc(text("Intro"), question("a"), text("About b"), question("b"), text("Bye")))).toEqual([
    [1, null],
    [0, "a"],
    [2, "b"],
  ]);
});

it("skips the welcome screen when there is nothing to say", () => {
  expect(shape("", doc({ type: "paragraph" }, question("a"), { type: "horizontalRule" }, question("b")))).toEqual([
    [0, "a"],
    [0, "b"],
  ]);
});

it("handles a form without questions", () => {
  expect(shape("Title", doc({ type: "paragraph" }))).toEqual([[0, null]]);
});
