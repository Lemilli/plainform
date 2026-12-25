import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { CHOICES, DEFAULT_DESIGN } from "./design";

const css = readFileSync("src/design/design.css", "utf8");
const tokens = readFileSync("src/styles/tokens.css", "utf8");

const variables = (block: string) =>
  Object.fromEntries([...block.matchAll(/--([\w-]+): (#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]!]));
const rule = (selector: string) => {
  const start = css.indexOf(`\n${selector} {`);
  return start < 0 ? {} : variables(css.slice(start, css.indexOf("}", start)));
};

function contrast(a: string, b: string) {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

const pairs = CHOICES.background.flatMap((b) => CHOICES.accent.map((a) => [b.value, a.value] as const));

it.each(pairs)("is readable with background %s and accent %s", (background, accent) => {
  const v = {
    ...variables(tokens),
    ...rule(`.accent-${accent}`),
    ...rule(`.background-${background}`),
    ...(background === "night" && { ...rule(`.background-night.accent-${accent}`), "color-on-accent": "#10140f" }),
  } as Record<string, string>;
  const check = (text: string, on: string, least: number) =>
    expect(contrast(v[text]!, v[on]!), `${text} on ${on}`).toBeGreaterThanOrEqual(least);

  check("color-text", "color-surface", 7);
  check("color-text-muted", "color-surface", 4.5);
  check("color-placeholder", "color-field", 4.5);
  check("color-placeholder", "color-surface", 4.5);
  check("color-on-accent", "color-accent", 4.5);
  check("color-accent", "color-accent-soft", 4.5);
  check("color-text", "color-accent-soft", 7);
  check("color-danger", "color-surface", 4.5);
  // Lines and marks that carry meaning.
  check("color-accent", "color-surface", 3);
  check("color-border-field", "color-surface", 3);
});

it("offers the default design", () => {
  for (const key of ["accent", "background", "font", "layout"] as const) {
    expect(CHOICES[key].map(({ value }) => value)).toContain(DEFAULT_DESIGN[key]);
  }
});
