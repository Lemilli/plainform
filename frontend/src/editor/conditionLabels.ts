import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Block, Condition } from "../api/types";
import { readCondition, titleOf } from "../form/conditions";

/** Lets every block that can be hidden carry a condition. */
export const Conditions = Extension.create({
  name: "conditions",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading", "question", "image"],
        // Pressing Enter in a conditional text starts an ordinary one.
        attributes: {
          show_if: {
            default: null,
            keepOnSplit: false,
            // Travels along when a block is copied.
            renderHTML: ({ show_if }) => (show_if ? { "data-show-if": JSON.stringify(show_if) } : {}),
            parseHTML: (element) => readCopiedCondition(element.getAttribute("data-show-if")),
          },
        },
      },
    ];
  },
});

export const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f-]{36}$/.test(value);

/** Reads a condition from copied HTML. Anything unexpected is dropped. */
export function readCopiedCondition(json: string | null): Condition | null {
  try {
    const { question_id, any_of } = JSON.parse(json ?? "") as Partial<Condition>;
    if (!isId(question_id) || !Array.isArray(any_of) || !any_of.length) return null;
    return { question_id, any_of: any_of.map(String) };
  } catch {
    return null;
  }
}

export function describeCondition(condition: Condition, above: Block[]): string {
  const state = readCondition(condition, above);
  if (state === "broken") return "This condition no longer works. Change or remove it.";
  const labels = state.labels.map((label) => label || "a blank option");
  return `Only if “${titleOf(state.source)}” is ${labels.join(" or ")}`;
}

/** Writes each condition above its block, so that nobody wonders why something is not shown. */
export const ConditionLabels = Extension.create({
  name: "conditionLabels",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          decorations({ doc }) {
            const labels: Decoration[] = [];
            const above: Block[] = [];
            doc.forEach((node, pos) => {
              const condition = node.attrs.show_if as Condition | null | undefined;
              if (condition) {
                const text = describeCondition(condition, above);
                const broken = readCondition(condition, above) === "broken";
                labels.push(
                  Decoration.node(pos, pos + node.nodeSize, {
                    class: `is-conditional ${broken ? "is-broken" : ""}`,
                    "data-condition": text,
                  }),
                );
              }
              above.push(node.toJSON() as Block);
            });
            return DecorationSet.create(doc, labels);
          },
        },
      }),
    ];
  },
});
