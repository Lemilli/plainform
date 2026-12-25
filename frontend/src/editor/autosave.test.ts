import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { SaveResult } from "../api/types";
import { Autosaver, type SaveStatus } from "./autosave";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const CONFLICT = new Error("conflict");
const result = (revision: number): SaveResult => ({ revision, updated_at: "", has_unpublished_changes: true });

function setup(save: (patch: { revision: number; title?: string }) => Promise<SaveResult>) {
  const statuses: SaveStatus[] = [];
  const spy = vi.fn(save);
  const saver = new Autosaver({
    revision: 1,
    save: spy,
    isConflict: (error) => error === CONFLICT,
    isLost: (error) => error instanceof Error && error.message === "offline",
    onStatus: (status) => statuses.push(status),
  });
  return { saver, spy, statuses };
}

it("sends one request for a burst of typing", async () => {
  const { saver, spy, statuses } = setup(async ({ revision }) => result(revision + 1));
  for (const title of ["a", "ab", "abc"]) saver.change({ title });
  await vi.advanceTimersByTimeAsync(800);
  expect(spy.mock.calls).toEqual([[{ title: "abc", revision: 1 }]]);
  expect(saver.revision).toBe(2);
  expect(statuses.at(-1)).toBe("saved");
  expect(saver.dirty).toBe(false);
});

it("never overlaps requests, and sends edits made meanwhile with the new revision", async () => {
  let finish!: (value: SaveResult) => void;
  const { saver, spy } = setup(({ revision }) =>
    revision === 1 ? new Promise((resolve) => (finish = resolve)) : Promise.resolve(result(revision + 1)),
  );
  saver.change({ title: "first" });
  const flushed = saver.flush();
  saver.change({ title: "second" });
  await vi.advanceTimersByTimeAsync(2_000);
  expect(spy).toHaveBeenCalledTimes(1);
  finish(result(2));
  await flushed;
  expect(spy).toHaveBeenLastCalledWith({ title: "second", revision: 2 });
  expect(saver.revision).toBe(3);
});

it("retries after a failure without losing the newest text", async () => {
  let online = false;
  const { saver, spy, statuses } = setup(async ({ revision }) => {
    if (!online) throw new Error("offline");
    return result(revision + 1);
  });
  saver.change({ title: "draft" });
  await vi.advanceTimersByTimeAsync(800);
  expect(statuses.at(-1)).toBe("error");
  expect(saver.dirty).toBe(true);
  online = true;
  await vi.advanceTimersByTimeAsync(2_000);
  expect(spy).toHaveBeenLastCalledWith({ title: "draft", revision: 1 });
  expect(statuses.at(-1)).toBe("saved");
});

it("stops saving after a conflict", async () => {
  const { saver, spy, statuses } = setup(async () => {
    throw CONFLICT;
  });
  saver.change({ title: "mine" });
  await vi.advanceTimersByTimeAsync(800);
  saver.change({ title: "mine again" });
  await vi.advanceTimersByTimeAsync(60_000);
  expect(spy).toHaveBeenCalledTimes(1);
  expect(statuses.at(-1)).toBe("conflict");
});

it("stops retrying once the page is left", async () => {
  const { saver, spy } = setup(async () => {
    throw new Error("offline");
  });
  const stop = saver.start();
  saver.change({ title: "draft" });
  await vi.advanceTimersByTimeAsync(800);
  stop();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(spy).toHaveBeenCalledTimes(1);
});

it("repeats a save without an answer exactly, then sends newer edits", async () => {
  let online = false;
  const { saver, spy, statuses } = setup(async ({ revision }) => {
    if (!online) throw new Error("offline");
    return result(revision + 1);
  });
  saver.change({ title: "first" });
  await vi.advanceTimersByTimeAsync(800);
  saver.change({ title: "second" });
  online = true;
  await vi.advanceTimersByTimeAsync(800);
  expect(spy.mock.calls.slice(1)).toEqual([[{ title: "first", revision: 1 }], [{ title: "second", revision: 2 }]]);
  expect(statuses.at(-1)).toBe("saved");
  expect(saver.dirty).toBe(false);
});

it("does not repeat a refused save once the text was changed", async () => {
  const { saver, spy } = setup(async ({ revision, title }) => {
    if (title === "bad") throw new Error("refused");
    return result(revision + 1);
  });
  saver.change({ title: "bad" });
  await vi.advanceTimersByTimeAsync(800);
  saver.change({ title: "good" });
  await vi.advanceTimersByTimeAsync(800);
  expect(spy).toHaveBeenLastCalledWith({ title: "good", revision: 1 });
  expect(saver.revision).toBe(2);
});
