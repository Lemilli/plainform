import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { newId } from "./blocks";

/**
 * Answers are stored by question id, so two questions must never share one. When a paste creates
 * a duplicate, the question that was already in the document keeps its id and the copy gets a new
 * one, wherever it was pasted. Moving a question, or cutting and pasting it, keeps the id.
 */
export const QuestionIds = Extension.create({
  name: "questionIds",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        appendTransaction(transactions, oldState, newState) {
          if (!transactions.some((tr) => tr.docChanged)) return null;

          const found = new Map<string, number[]>();
          newState.doc.forEach((node, pos) => {
            if (node.type.name !== "question") return;
            const id = node.attrs.id ?? "";
            found.set(id, [...(found.get(id) ?? []), pos]);
          });
          if (!found.has("") && [...found.values()].every((positions) => positions.length === 1)) {
            return null;
          }

          const original = new Map<string, number>();
          oldState.doc.forEach((node, pos) => {
            if (node.type.name !== "question") return;
            let mapped = { pos, deleted: false };
            for (const tr of transactions) {
              const result = tr.mapping.mapResult(mapped.pos, 1);
              mapped = { pos: result.pos, deleted: mapped.deleted || result.deletedAfter };
            }
            if (!mapped.deleted) original.set(node.attrs.id, mapped.pos);
          });

          const tr = newState.tr;
          for (const [id, positions] of found) {
            const kept = original.get(id);
            const keep = id === "" ? -1 : positions.includes(kept ?? -1) ? kept : positions[0];
            for (const pos of positions) {
              if (pos !== keep) tr.setNodeAttribute(pos, "id", newId());
            }
          }
          return tr;
        },
      }),
    ];
  },
});
