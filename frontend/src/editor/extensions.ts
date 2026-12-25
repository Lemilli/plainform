import type { Extensions } from "@tiptap/core";
import { Placeholder } from "@tiptap/extensions";
import StarterKit from "@tiptap/starter-kit";
import { Question } from "./question";
import { QuestionIds } from "./questionIds";
import { SlashCommands, type SlashStore } from "./SlashMenu";

/** Only the blocks and marks that the API contract allows. */
export function createExtensions(slash?: SlashStore): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: {
        openOnClick: false,
        defaultProtocol: "https",
        // The server refuses to save any other kind, so a pasted one becomes plain text.
        isAllowedUri: (url) => /^(https?:\/\/|mailto:)\S/i.test(url),
      },
      dropcursor: { width: 3, color: false, class: "drop-cursor" },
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
    Placeholder.configure({
      placeholder: ({ node }) =>
        node.type.name === "heading" ? "Heading" : node.type.name === "paragraph" ? "Type / to add a question, or start writing" : "",
    }),
    Question,
    QuestionIds,
    ...(slash ? [SlashCommands.configure({ store: slash })] : []),
  ];
}
