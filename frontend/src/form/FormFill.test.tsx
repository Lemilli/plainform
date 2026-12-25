// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Block, FormDoc, QuestionKind } from "../api/types";
import { DEFAULT_DESIGN } from "../design/design";
import { FormFill } from "./FormFill";

beforeEach(() => {
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

const question = (id: string, kind: QuestionKind, title: string, required = true): Block => ({
  type: "question",
  attrs: {
    id,
    kind,
    required,
    placeholder: "",
    options: [
      { id: "a", label: "Yes" },
      { id: "b", label: "No" },
    ],
  },
  content: [{ type: "text", text: title }],
});
const doc: FormDoc = {
  type: "doc",
  content: [
    question("r", "rating", "Rate it"),
    question("s", "single_choice", "Again?"),
    question("t", "short_text", "Name?"),
  ],
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 550));
const start = () => {
  const onSubmit = vi.fn(async () => {});
  render(<FormFill title="Visit" doc={doc} design={{ ...DEFAULT_DESIGN, layout: "steps" }} onSubmit={onSubmit} />);
  return { onSubmit, user: userEvent.setup() };
};

it("walks through the questions one at a time, moving on after a tap", async () => {
  const { onSubmit, user } = start();
  await user.click(screen.getByText("Start"));
  expect(screen.getByText("Rate it")).toBeTruthy();
  expect(screen.queryByText("Again?")).toBeNull();
  await user.click(screen.getByLabelText("4 stars"));
  await user.click(await screen.findByText("No", {}, { timeout: 2000 }));
  await user.type(await screen.findByLabelText(/Name\?/, {}, { timeout: 2000 }), "Ada");
  expect(onSubmit).not.toHaveBeenCalled();
  await settle();
  await user.click(screen.getByText("Submit"));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ r: 4, s: "b", t: "Ada" }, ""));
});

it("stays while choosing with the keyboard, and stops at an empty required question", async () => {
  const { user } = start();
  await user.click(screen.getByText("Start"));
  await settle();
  await user.click(screen.getByText("Next"));
  expect(screen.getByText("Please choose a rating.")).toBeTruthy();
  screen.getByLabelText("1 star").focus();
  await user.keyboard("{ArrowRight}");
  await new Promise((resolve) => setTimeout(resolve, 600));
  expect(screen.getByText("Rate it")).toBeTruthy();
});

const optional: FormDoc = {
  type: "doc",
  content: [question("r", "rating", "Rate it", false), question("t", "short_text", "Name?", false)],
};

it("never sends the form through a click that was meant for the question before", async () => {
  const onSubmit = vi.fn(async () => {});
  const user = userEvent.setup();
  render(<FormFill title="" doc={optional} design={{ ...DEFAULT_DESIGN, layout: "steps" }} onSubmit={onSubmit} />);
  await user.dblClick(screen.getByText("Next"));
  expect(screen.getByText("Submit")).toBeTruthy();
  await user.click(screen.getByText("Submit"));
  expect(onSubmit).not.toHaveBeenCalled();
  await settle();
  await user.click(screen.getByText("Submit"));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
});

it("keeps an optional answer that is tapped again after going back, and can clear it", async () => {
  const onSubmit = vi.fn(async () => {});
  const user = userEvent.setup();
  render(<FormFill title="" doc={optional} design={{ ...DEFAULT_DESIGN, layout: "steps" }} onSubmit={onSubmit} />);
  await user.click(screen.getByLabelText("3 stars"));
  await screen.findByText("Name?", {}, { timeout: 2000 });
  await user.click(screen.getByText("Back"));
  const chosen = screen.getByLabelText<HTMLInputElement>("3 stars");
  expect(document.activeElement).toBe(chosen);
  await user.click(chosen);
  await screen.findByText("Name?", {}, { timeout: 2000 });
  await user.click(screen.getByText("Back"));
  expect(screen.getByLabelText<HTMLInputElement>("3 stars").checked).toBe(true);
  await user.click(screen.getByText("Clear answer"));
  expect(screen.getByLabelText<HTMLInputElement>("3 stars").checked).toBe(false);
});

it("asks a follow-up only for the matching answer, and never sends a hidden one", async () => {
  const onSubmit = vi.fn(async () => {});
  const user = userEvent.setup();
  const follow = question("why", "short_text", "Why not?");
  if (follow.type === "question") follow.attrs.show_if = { question_id: "s", any_of: ["b"] };
  const form: FormDoc = { type: "doc", content: [question("s", "single_choice", "Did you like it?"), follow] };
  render(<FormFill title="" doc={form} design={{ ...DEFAULT_DESIGN, layout: "steps" }} onSubmit={onSubmit} />);
  expect(screen.getByText("Submit")).toBeTruthy(); // the only question so far
  await user.click(screen.getByText("No"));
  await user.type(await screen.findByLabelText(/Why not/, {}, { timeout: 2000 }), "Too slow");
  await user.click(screen.getByText("Back"));
  await settle();
  await user.click(screen.getByText("Yes"));
  await settle();
  expect(screen.queryByText("Why not?")).toBeNull();
  await user.click(screen.getByText("Submit"));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ s: "a" }, ""));
});
