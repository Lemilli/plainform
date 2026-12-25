import { expect, it } from "vitest";
import { formatDay } from "./format";

it("formats real days and leaves everything else as it was typed", () => {
  expect(formatDay("2027-02-20")).toBe("20 Feb 2027");
  for (const text of ["2026-99-99", "2026-02-30", "0000-00-00", "hello", ""]) expect(formatDay(text)).toBe(text);
});
