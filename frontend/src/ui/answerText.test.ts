import { expect, it } from "vitest";
import { answerText } from "./answerText";

it("shows ratings and scales out of their highest value", () => {
  expect(answerText(4, "rating")).toBe("4 of 5");
  expect(answerText(0, "scale")).toBe("0 of 10");
});

it("shows answers from before a question changed kind as they were given", () => {
  expect(answerText(1200, "rating")).toBe("1200");
  expect(answerText(2.5, "scale")).toBe("2.5");
  expect(answerText("Great", "rating")).toBe("Great");
  expect(answerText(["Wheel throwing", "Glazing"], "scale")).toBe("Wheel throwing, Glazing");
  expect(answerText("2027-02-20", "date")).toBe("20 Feb 2027");
});
