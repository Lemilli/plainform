// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Block, FormDoc, QuestionKind } from "../api/types";
import { FormFill } from "./FormFill";

beforeEach(() => {
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

const question = (id: string, kind: QuestionKind, title: string, required = true): Block => ({
  type: "question",
  attrs: { id, kind, required, placeholder: "", options: [{ id: "a", label: "Yes" }, { id: "b", label: "No" }] },
  content: [{ type: "text", text: title }],
});
const doc: FormDoc = {
  type: "doc",
  content: [question("r", "rating", "Rate it"), question("s", "single_choice", "Again?"), question("t", "short_text", "Name?")],
};
const start = () => {
  const onSubmit = vi.fn(async () => {});
  render(<FormFill title="Visit" doc={doc} layout="steps" onSubmit={onSubmit} />);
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
  await user.click(screen.getByText("Submit"));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ r: 4, s: "b", t: "Ada" }, ""));
});

it("stays while choosing with the keyboard, and stops at an empty required question", async () => {
  const { user } = start();
  await user.click(screen.getByText("Start"));
  await user.click(screen.getByText("Next"));
  expect(screen.getByText("Please choose a rating.")).toBeTruthy();
  screen.getByLabelText("1 star").focus();
  await user.keyboard("{ArrowRight}");
  await new Promise((resolve) => setTimeout(resolve, 600));
  expect(screen.getByText("Rate it")).toBeTruthy();
});
