import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "../api/client";
import type { FormDetail, ResponsesPage as Page, SummaryQuestion } from "../api/types";
import { ResponsesPage } from "../pages/ResponsesPage";
import { SummaryList } from "./Summary";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const steps = (from: number, to: number, counts: Record<number, number>) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ value: from + i, count: counts[from + i] ?? 0 }));
const longLabel = "A friend who came to the open day last summer and has not stopped talking about it since. "
  .repeat(3)
  .trim();
const base = { removed: false, answered: 4 };

const QUESTIONS: SummaryQuestion[] = [
  {
    ...base,
    question_id: "1",
    title: "How did you hear about us?",
    kind: "single_choice",
    type: "choices",
    options: [
      { label: longLabel, count: 3 },
      { label: "Instagram", count: 1 },
      { label: "Walked past", count: 0 },
    ],
  },
  {
    ...base,
    question_id: "2",
    title: "What would you like to try?",
    kind: "checkboxes",
    type: "choices",
    options: [
      { label: "Glazing", count: 4 },
      { label: "Hand building", count: 3 },
    ],
  },
  {
    ...base,
    question_id: "3",
    title: "Which day?",
    kind: "dropdown",
    type: "choices",
    answered: 300,
    options: [
      { label: "Saturday", count: 299 },
      { label: "Sunday", count: 1 },
    ],
  },
  {
    ...base,
    question_id: "4",
    title: "Rate the day",
    kind: "rating",
    type: "steps",
    average: 4.25,
    counts: steps(1, 5, { 3: 1, 4: 1, 5: 2 }),
  },
  {
    ...base,
    question_id: "5",
    title: "Would you recommend us?",
    kind: "scale",
    type: "steps",
    average: 7,
    counts: steps(0, 10, { 0: 1, 9: 2, 10: 1 }),
  },
  {
    ...base,
    question_id: "6",
    title: "How many workshops?",
    kind: "number",
    type: "number",
    average: 1234.5678,
    min: -2,
    max: 4000.125,
  },
  {
    ...base,
    question_id: "7",
    title: "When will you come back?",
    kind: "date",
    type: "recent",
    answers: ["2027-02-20"],
    answered: 1,
  },
  {
    ...base,
    question_id: "8",
    title: "Anything else?",
    kind: "long_text",
    type: "recent",
    answers: ["2027-02-20", "More clay"],
    answered: 9,
  },
  { ...base, question_id: "9", title: "Your email", kind: "email", type: "recent", answers: [], answered: 0 },
  {
    ...base,
    question_id: "10",
    title: "Old rating",
    kind: "rating",
    type: "steps",
    average: null,
    counts: steps(1, 5, {}),
    answered: 0,
    removed: true,
  },
];

const section = (name: string | RegExp) => within(screen.getByRole("region", { name }));
const rows = (name: string) =>
  section(name)
    .getAllByRole("listitem")
    .map((row) => row.textContent);

it("shows every question in order, with answers that read as text", () => {
  render(<SummaryList questions={QUESTIONS} onShowTable={() => {}} />);
  expect(screen.getAllByRole("heading").map((heading) => heading.textContent)).toEqual(
    QUESTIONS.map(({ title, removed }) => title + (removed ? "Removed" : "")),
  );

  expect(rows("How did you hear about us?")).toEqual([
    `${longLabel} 3 (75%)`,
    "Instagram 1 (25%)",
    "Walked past 0 (0%)",
  ]);
  expect(screen.getAllByText(/People could choose several/)).toHaveLength(1);
  expect(rows("What would you like to try?")).toEqual(["Glazing 4 (100%)", "Hand building 3 (75%)"]);
  expect(rows("Which day?")).toEqual(["Saturday 299 (>99%)", "Sunday 1 (<1%)"]);

  expect(section("Rate the day").getByText("4.3").parentElement?.textContent).toBe("4.3 of 5 on average");
  expect(rows("Rate the day")).toEqual([
    "5 stars 2 (50%)",
    "4 stars 1 (25%)",
    "3 stars 1 (25%)",
    "2 stars 0 (0%)",
    "1 star 0 (0%)",
  ]);
  expect(rows("Would you recommend us?")).toHaveLength(11);
  expect(section("Would you recommend us?").getByText("9 of 10: 2 answers (50%)")).toBeTruthy();

  expect(
    section("How many workshops?")
      .getAllByRole("definition")
      .map((figure) => figure.textContent),
  ).toEqual(["1,234.57", "-2", "4,000.125"]);
  expect(rows("When will you come back?")).toEqual(["20 Feb 2027"]);
  expect(rows("Anything else?")).toEqual(["2027-02-20", "More clay"]);
  expect(section("Your email").getByText("No answers yet")).toBeTruthy();
  expect(section(/Old rating/).getByText("No answers yet")).toBeTruthy();
  expect(section(/Old rating/).queryByRole("list")).toBeNull();
});

const RESPONSES: Page = {
  columns: [
    { question_id: "4", title: "Rate the day", kind: "rating", removed: false },
    { question_id: "5", title: "Would you recommend us?", kind: "scale", removed: false },
  ],
  items: [
    { id: "r1", submitted_at: "2027-01-05T10:00:00Z", answers: { "4": 4, "5": 7 } },
    { id: "r2", submitted_at: "2027-01-04T10:00:00Z", answers: { "4": "Lovely" } },
  ],
  total: 2,
  page: 1,
  page_size: 50,
};

function openResponses(path: string, responses = RESPONSES) {
  vi.spyOn(api, "getForm").mockResolvedValue({
    id: "f1",
    title: "Feedback",
    status: "published",
    public_id: "p1",
  } as FormDetail);
  vi.spyOn(api, "listResponses").mockResolvedValue(responses);
  const getSummary = vi.spyOn(api, "getSummary").mockResolvedValue({ total: 2, questions: QUESTIONS });
  const router = createMemoryRouter([{ path: "/forms/:id/responses", element: <ResponsesPage /> }], {
    initialEntries: [path],
  });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, getSummary };
}

it("starts with the table, and keeps the chosen view in the address", async () => {
  const { router, getSummary } = openResponses("/forms/f1/responses");
  const cells = (await screen.findAllByRole("cell")).map((cell) => cell.textContent);
  expect(cells).toEqual(["4 of 5", "7 of 10", "Lovely", "No answer"]);
  expect(getSummary).not.toHaveBeenCalled();

  await userEvent.click(screen.getByRole("button", { name: /5 Jan 2027/ }));
  expect(screen.getByRole("complementary", { name: "Response" }).textContent).toContain("4 of 5");
  await userEvent.click(screen.getByRole("link", { name: "Summary" }));
  expect(screen.queryByRole("complementary")).toBeNull();
  await userEvent.click((await screen.findAllByRole("button", { name: /in the table/ }))[0]!);
  expect(await screen.findByRole("table")).toBeTruthy();
  expect(document.activeElement?.textContent).toBe("Table");

  await router.navigate(-1);
  await waitFor(() => expect(router.state.location.search).toBe("?view=summary"));
  expect(await screen.findByRole("region", { name: "Rate the day" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Download CSV" })).toBeTruthy();
});

it("opens the summary from its address, and keeps the empty state", async () => {
  openResponses("/forms/f1/responses?view=summary");
  expect(await screen.findByRole("region", { name: "Rate the day" })).toBeTruthy();
  cleanup();
  openResponses("/forms/f1/responses?view=summary", { ...RESPONSES, items: [], total: 0 });
  expect(await screen.findByText("No responses yet")).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Summary" })).toBeNull();
});
