import type { Editor, Range } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { choosePicture, uploadPicture } from "../images/upload";
import { toast } from "../ui/toast";
import { insertAfter, insertFromSlash, setBlockAttrs } from "./blocks";
import type { MenuItem } from "./kinds";

let running = 0;
/** True while a picture is on its way. Leaving the page now would lose it. */
export const isUploading = () => running > 0;

/** Uploads with a message on screen. Resolves to null if there is nothing to insert. */
export async function uploadWithMessage(file: Blob | null, longestSide?: number): Promise<string | null> {
  if (!file) return null;
  running += 1;
  toast({ kind: "busy", text: "Adding your picture…" });
  try {
    const id = await uploadPicture(file, longestSide);
    toast(null);
    return id;
  } catch (error) {
    toast({ kind: "error", text: error instanceof Error ? error.message : "The picture couldn't be added." });
    return null;
  } finally {
    running -= 1;
  }
}

/**
 * Follows a block while an upload runs and the person keeps editing. A question is found by its
 * id, because moving it looks like deleting it. Returns null if the block is gone.
 */
function track(editor: Editor, pos: number) {
  const id = editor.state.doc.nodeAt(pos)?.attrs.id as string | undefined;
  let place: number | null = pos;
  const follow = ({ transaction }: { transaction: Transaction }) => {
    const result = place === null ? null : transaction.mapping.mapResult(place);
    place = result && !result.deletedAfter ? result.pos : null;
  };
  editor.on("transaction", follow);
  return (): number | null => {
    editor.off("transaction", follow);
    if (!id) return place;
    let found: number | null = null;
    editor.state.doc.forEach((node, at) => {
      if (node.attrs.id === id) found = at;
    });
    return found;
  };
}

export async function insertPicture(editor: Editor, pos: number, file: Blob | null) {
  const placeNow = track(editor, pos);
  const image_id = await uploadWithMessage(file);
  if (!image_id || editor.isDestroyed) return;
  const { doc, tr, schema } = editor.state;
  const place = placeNow();
  const node = place === null ? null : doc.nodeAt(place);
  const picture = schema.nodes.image!.create({ image_id });
  // If its line is gone, the picture goes to the end, where it is easy to find and move.
  if (place === null || !node) tr.insert(doc.content.size, picture);
  else if (node.type.name === "paragraph" && node.content.size === 0) {
    tr.replaceWith(place, place + node.nodeSize, picture);
  } else tr.insert(place + node.nodeSize, picture);
  editor.view.dispatch(tr);
}

export async function choosePictureFor(editor: Editor, pos: number) {
  const placeNow = track(editor, pos);
  const image_id = await uploadWithMessage(await choosePicture());
  if (editor.isDestroyed) return;
  const place = placeNow();
  if (image_id && place !== null) setBlockAttrs(editor, place, { image_id });
}

export function insertItem(editor: Editor, pos: number, { choice }: MenuItem) {
  if (choice.type === "image") void choosePicture().then((file) => file && insertPicture(editor, pos, file));
  else insertAfter(editor, pos, choice);
}

export function insertItemFromSlash(editor: Editor, range: Range, item: MenuItem) {
  if (item.choice.type !== "image") return insertFromSlash(editor, range, item.choice);
  editor.view.dispatch(editor.state.tr.delete(range.from, range.to));
  insertItem(editor, editor.state.doc.resolve(range.from).before(1), item);
}
