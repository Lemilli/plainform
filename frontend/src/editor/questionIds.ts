import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import type { Condition } from "../api/types";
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

          // Where the blocks from before are now.
          const kept = new Set<number>();
          const original = new Map<string, number>();
          oldState.doc.forEach((node, pos) => {
            let mapped = { pos, deleted: false };
            for (const tr of transactions) {
              const result = tr.mapping.mapResult(mapped.pos, 1);
              mapped = { pos: result.pos, deleted: mapped.deleted || result.deletedAfter };
            }
            if (mapped.deleted) return;
            kept.add(mapped.pos);
            if (node.type.name === "question") original.set(node.attrs.id, mapped.pos);
          });

          const tr = newState.tr;
          for (const [id, positions] of found) {
            const place = original.get(id);
            const keep = id === "" ? -1 : positions.includes(place ?? -1) ? place : positions[0];
            for (const pos of positions) {
              if (pos === keep) continue;
              const copyId = newId();
              tr.setNodeAttribute(pos, "id", copyId);
              // Follow-ups that were pasted along belong to the copy, not to the original.
              let after = pos + newState.doc.nodeAt(pos)!.nodeSize;
              for (let next = newState.doc.nodeAt(after); next && !kept.has(after); next = newState.doc.nodeAt(after)) {
                const condition = next.attrs.show_if as Condition | null | undefined;
                if (id && condition?.question_id === id) {
                  tr.setNodeAttribute(after, "show_if", { ...condition, question_id: copyId });
                }
                after += next.nodeSize;
              }
            }
          }
          return tr;
        },
      }),
    ];
  },
});
