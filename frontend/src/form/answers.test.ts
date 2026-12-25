import { expect, it } from "vitest";
import type { QuestionAttrs, QuestionKind } from "../api/types";
import { readAnswers } from "./answers";

const q = (kind: QuestionKind, required = false): QuestionAttrs => ({
  id: kind,
  kind,
  required,
  placeholder: "",
  options: [],
});

it("leaves out empty optional answers and reports empty required ones", () => {
  expect(readAnswers([q("short_text"), q("checkboxes")], { short_text: "  ", checkboxes: [] })).toEqual({
    answers: {},
    errors: {},
  });
  expect(readAnswers([q("short_text", true), q("checkboxes", true)], {}).errors).toEqual({
    short_text: "Please answer this question.",
    checkboxes: "Please select at least one option.",
  });
});

it("sends numbers as numbers and refuses anything else", () => {
  expect(readAnswers([q("number")], { number: " -1.50 " }).answers).toEqual({ number: -1.5 });
  expect(readAnswers([q("number")], { number: "0" }).answers).toEqual({ number: 0 });
  expect(readAnswers([q("number")], { number: "1,5" }).answers).toEqual({ number: 1.5 });
  for (const bad of ["1,500", "1,5,0", "abc", "1e999", "0x10", "Infinity", "12345678901234567890"]) {
    expect(readAnswers([q("number")], { number: bad }).errors).toEqual({ number: "Please enter a valid number." });
  }
});

it("sends ratings and scales as numbers, including zero", () => {
  expect(readAnswers([q("rating"), q("scale", true)], { rating: "4", scale: "0" })).toEqual({
    answers: { rating: 4, scale: 0 },
    errors: {},
  });
});

it("checks emails and lengths", () => {
  expect(readAnswers([q("email")], { email: "ada@example.com" }).errors).toEqual({});
  expect(readAnswers([q("email")], { email: "not-an-email" }).errors).toHaveProperty("email");
  expect(readAnswers([q("short_text")], { short_text: "x".repeat(501) }).errors).toHaveProperty("short_text");
});
