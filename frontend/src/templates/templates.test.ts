import { describe, expect, it } from "vitest";
import type { QuestionAttrs, QuestionKind } from "../api/types";
import { readCondition } from "../form/conditions";
import { buildForm, type Template } from "./build";
import { TEMPLATES } from "./templates";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const CHOICES: QuestionKind[] = ["single_choice", "checkboxes", "dropdown"];
const NO_PLACEHOLDER: QuestionKind[] = [...CHOICES, "date", "rating", "scale"];
const KINDS: QuestionKind[] = [...NO_PLACEHOLDER, "short_text", "long_text", "number", "email"];

const questionBlocks = (template: Template) =>
  buildForm(template).draft_doc.content.flatMap((block) => (block.type === "question" ? [block] : []));
const idsIn = (questions: { attrs: QuestionAttrs }[]) =>
  questions.flatMap(({ attrs }) => [attrs.id, ...attrs.options.map((option) => option.id)]);

describe.each(TEMPLATES)("$name", (template) => {
  it("builds a form that can be published as it is", () => {
    const { title, draft_doc } = buildForm(template);
    const questions = questionBlocks(template);
    expect(title.trim()).not.toBe("");
    expect(title.length).toBeLessThanOrEqual(200);
    expect(draft_doc.content.map((block) => block.type)).toEqual(["paragraph", ...questions.map(() => "question")]);
    expect(questions.length).toBeGreaterThanOrEqual(5);
    expect(questions.length).toBeLessThanOrEqual(8);

    for (const [index, { attrs }] of questions.entries()) {
      if (attrs.show_if) expect(readCondition(attrs.show_if, questions.slice(0, index))).not.toBe("broken");
    }

    const ids = idsIn(questions);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(UUID);

    for (const { attrs, content } of questions) {
      expect(KINDS).toContain(attrs.kind);
      expect(content?.[0]?.text.trim()).toBeTruthy();
      if (NO_PLACEHOLDER.includes(attrs.kind)) expect(attrs.placeholder).toBe("");

      const labels = attrs.options.map((option) => option.label.trim());
      expect(labels.length > 0).toBe(CHOICES.includes(attrs.kind));
      expect(labels).not.toContain("");
      expect(new Set(labels).size).toBe(labels.length);

      expect("low_label" in attrs && "high_label" in attrs).toBe(attrs.kind === "scale");
      for (const label of [attrs.low_label ?? "", attrs.high_label ?? ""]) expect(label.length).toBeLessThanOrEqual(60);
    }
  });

  it("makes new ids every time", () => {
    const first = new Set(idsIn(questionBlocks(template)));
    expect(idsIn(questionBlocks(template)).filter((id) => first.has(id))).toEqual([]);
  });
});

it("covers every question type and both layouts", () => {
  const kinds = new Set(TEMPLATES.flatMap(({ questions }) => questions.map(({ kind }) => kind)));
  expect([...kinds].sort()).toEqual([...KINDS].sort());
  expect(TEMPLATES.filter(({ design }) => design.layout === "steps")).toHaveLength(2);
});
