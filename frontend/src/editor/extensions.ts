import { type Extensions, InputRule } from "@tiptap/core";
import { Bold } from "@tiptap/extension-bold";
import { Heading } from "@tiptap/extension-heading";
import { HorizontalRule } from "@tiptap/extension-horizontal-rule";
import { Italic } from "@tiptap/extension-italic";
import { Placeholder } from "@tiptap/extensions";
import StarterKit from "@tiptap/starter-kit";
import { ConditionLabels, Conditions } from "./conditionLabels";
import { ImageBlock } from "./imageBlock";
import { Question } from "./question";
import { QuestionIds } from "./questionIds";
import { SlashCommands, type SlashStore } from "./SlashMenu";

/**
 * Typing "# " makes a heading and "---" a divider. In a question title that would replace the
 * question and lose its id, so there the characters stay as typed.
 */
const notInQuestions = (rules: InputRule[] = []) =>
  rules.map(
    (rule) =>
      new InputRule({
        find: rule.find,
        undoable: rule.undoable,
        handler: (props) =>
          props.state.doc.resolve(props.range.from).parent.type.name === "question" ? null : rule.handler(props),
      }),
  );

/** Only the blocks and marks that the API contract allows. */
export function createExtensions(slash?: SlashStore): Extensions {
  return [
    StarterKit.configure({
      link: {
        openOnClick: false,
        defaultProtocol: "https",
        // The server refuses to save any other kind, so a pasted one becomes plain text.
        isAllowedUri: (url) => /^(https?:\/\/|mailto:)\S/i.test(url),
      },
      dropcursor: { width: 3, color: false, class: "drop-cursor" },
      // Added below with their typing rules changed.
      bold: false,
      heading: false,
      horizontalRule: false,
      italic: false,
      // Not in the API contract.
      blockquote: false,
      bulletList: false,
      code: false,
      codeBlock: false,
      listItem: false,
      listKeymap: false,
      orderedList: false,
      strike: false,
      trailingNode: false,
    }),
    Bold.extend({
      addInputRules() {
        return notInQuestions(this.parent?.());
      },
    }),
    Italic.extend({
      addInputRules() {
        return notInQuestions(this.parent?.());
      },
    }),
    Heading.extend({
      addInputRules() {
        return notInQuestions(this.parent?.());
      },
    }).configure({ levels: [1, 2, 3] }),
    HorizontalRule.extend({
      addInputRules() {
        return notInQuestions(this.parent?.());
      },
    }),
    Placeholder.configure({
      placeholder: ({ node }) =>
        node.type.name === "heading"
          ? "Heading"
          : node.type.name === "paragraph"
            ? "Type / to add a question, or start writing"
            : "",
    }),
    Question,
    ImageBlock,
    Conditions,
    ConditionLabels,
    QuestionIds,
    ...(slash ? [SlashCommands.configure({ store: slash })] : []),
  ];
}
