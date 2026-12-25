import { expect, it } from "vitest";
import type { Block, Condition, QuestionKind } from "../api/types";
import { readCondition, shownBlocks } from "./conditions";

const q = (id: string, kind: QuestionKind, show_if?: Condition): Block => ({
  type: "question",
  attrs: {
    id,
    kind,
    required: true,
    placeholder: "",
    options: [
      { id: "yes", label: "Yes" },
      { id: "no", label: "No" },
    ],
    show_if,
  },
});
const text = (show_if: Condition): Block => ({
  type: "paragraph",
  attrs: { show_if },
  content: [{ type: "text", text: "10% off" }],
});
const ids = (blocks: Block[]) => blocks.map((b) => (b.type === "question" ? b.attrs.id : b.type));

const liked = q("liked", "single_choice");
const why = q("why", "long_text", { question_id: "liked", any_of: ["yes"] });
const whyNot = q("whyNot", "rating", { question_id: "liked", any_of: ["no"] });
const sorry = text({ question_id: "whyNot", any_of: ["1", "2"] });
const form = [liked, why, whyNot, sorry];

it("shows a follow-up for the matching answer only", () => {
  expect(ids(shownBlocks(form, {}))).toEqual(["liked"]);
  expect(ids(shownBlocks(form, { liked: "yes" }))).toEqual(["liked", "why"]);
  expect(ids(shownBlocks(form, { liked: "no" }))).toEqual(["liked", "whyNot"]);
  expect(ids(shownBlocks(form, { liked: "no", whyNot: "2" }))).toEqual(["liked", "whyNot", "paragraph"]);
});

it("ignores the answer to a question that is hidden again", () => {
  expect(ids(shownBlocks(form, { liked: "yes", whyNot: "1" }))).toEqual(["liked", "why"]);
});

it("works with checkboxes and with zero on a scale", () => {
  const boxes = [q("a", "checkboxes"), q("b", "email", { question_id: "a", any_of: ["no"] })];
  expect(ids(shownBlocks(boxes, { a: ["yes", "no"] }))).toEqual(["a", "b"]);
  const scale = [q("a", "scale"), q("b", "email", { question_id: "a", any_of: ["0"] })];
  expect(ids(shownBlocks(scale, { a: "0" }))).toEqual(["a", "b"]);
  expect(ids(shownBlocks(scale, { a: "" }))).toEqual(["a"]);
});

it("recognises a condition that cannot work", () => {
  expect(readCondition({ question_id: "liked", any_of: ["yes"] }, [liked])).toMatchObject({ labels: ["Yes"] });
  expect(readCondition({ question_id: "liked", any_of: ["yes"] }, [])).toBe("broken");
  expect(readCondition({ question_id: "liked", any_of: ["gone"] }, [liked])).toBe("broken");
  expect(readCondition({ question_id: "t", any_of: ["yes"] }, [q("t", "short_text")])).toBe("broken");
});
