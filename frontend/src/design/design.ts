import type { Design } from "../api/types";

export const DEFAULT_DESIGN: Design = { accent: "green", background: "white", font: "plain", layout: "page" };

type Choices = {
  [Key in "accent" | "background" | "font" | "layout"]: { value: Design[Key]; label: string; hint?: string }[];
};

export const CHOICES: Choices = {
  accent: [
    { value: "green", label: "Green" },
    { value: "blue", label: "Blue" },
    { value: "violet", label: "Violet" },
    { value: "rose", label: "Rose" },
    { value: "orange", label: "Orange" },
    { value: "ink", label: "Ink" },
  ],
  background: [
    { value: "white", label: "White" },
    { value: "sand", label: "Sand" },
    { value: "mint", label: "Mint" },
    { value: "sky", label: "Sky" },
    { value: "blush", label: "Blush" },
    { value: "night", label: "Night" },
  ],
  font: [
    { value: "plain", label: "Plain" },
    { value: "serif", label: "Serif" },
    { value: "rounded", label: "Rounded" },
    { value: "mono", label: "Mono" },
  ],
  layout: [
    { value: "page", label: "One page", hint: "All questions together" },
    { value: "steps", label: "One at a time", hint: "One question per screen" },
  ],
};

/** The classes in design.css that apply a design to everything inside an element. */
export const designClass = (design: Design = DEFAULT_DESIGN) =>
  `themed accent-${design.accent} background-${design.background} font-${design.font}`;
