import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApiError, api } from "../api/client";
import type { FormDetail, FormSummary } from "../api/types";
import { FormsPage } from "../pages/FormsPage";

const form: FormSummary = {
  id: "f1",
  title: "Glaze order",
  status: "draft",
  public_id: "p1",
  new_response_count: 0,
  response_count: 0,
  updated_at: "2027-01-05T10:00:00Z",
};
const created = { ...form, id: "new" } as FormDetail;

beforeEach(() => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  vi.spyOn(api, "me").mockResolvedValue({ user: { id: "u1", email: "ada@example.com" }, demo_available: false });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function open(items: FormSummary[]) {
  vi.spyOn(api, "listForms").mockResolvedValue({ items });
  const router = createMemoryRouter([
    { path: "/", element: <FormsPage /> },
    { path: "/forms/:id/edit", element: <p>The editor</p> },
  ]);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

it("creates one form from a template, even when the card is clicked twice", async () => {
  let finish = (_: FormDetail) => {};
  const createForm = vi.spyOn(api, "createForm").mockReturnValue(new Promise((resolve) => (finish = resolve)));
  const router = open([form]);
  await userEvent.click(await screen.findByRole("button", { name: "New form" }));
  expect(screen.getByRole("dialog", { name: "Start a new form" })).toBeTruthy();

  await userEvent.dblClick(screen.getByRole("button", { name: /Customer feedback/ }));
  await userEvent.click(screen.getByRole("button", { name: /Blank form/ }));
  expect(screen.getByRole("status").textContent).toBe("Creating your form…");
  expect(createForm).toHaveBeenCalledTimes(1);
  expect(createForm.mock.calls[0]?.[0]).toMatchObject({ title: "Customer feedback", design: { layout: "steps" } });

  finish(created);
  await waitFor(() => expect(router.state.location.pathname).toBe("/forms/new/edit"));
});

it("shows a new user the templates on the page, and lets them try again after an error", async () => {
  const createForm = vi
    .spyOn(api, "createForm")
    .mockRejectedValueOnce(new ApiError(0, { message: "Can't reach the server. Check your connection." }))
    .mockResolvedValueOnce(created);
  const router = open([]);
  await userEvent.click(await screen.findByRole("button", { name: /Blank form/ }));
  expect((await screen.findByRole("alert")).textContent).toContain("Can't reach the server");
  expect(screen.queryByRole("dialog")).toBeNull();

  await userEvent.click(screen.getByRole("button", { name: /Blank form/ }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/forms/new/edit"));
  expect(createForm.mock.calls).toEqual([[undefined], [undefined]]);
});
