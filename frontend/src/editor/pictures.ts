import type { Editor, Range } from "@tiptap/core";
import { choosePicture, uploadPicture } from "../images/upload";
import { toast } from "../ui/toast";
import { insertAfter, insertFromSlash, setBlockAttrs } from "./blocks";
import type { MenuItem } from "./kinds";

/** Uploads with a message on screen. Resolves to null if there is nothing to insert. */
export async function uploadWithMessage(file: Blob | null, longestSide?: number): Promise<string | null> {
  if (!file) return null;
  toast({ kind: "busy", text: "Adding your picture…" });
  try {
    const id = await uploadPicture(file, longestSide);
    toast(null);
    return id;
  } catch (error) {
    toast({ kind: "error", text: error instanceof Error ? error.message : "The picture couldn't be added." });
    return null;
  }
}

/** Follows a place in the document while an upload runs and the person keeps writing. */
function track(editor: Editor, pos: number) {
  let place = pos;
  const follow = ({ transaction }: { transaction: { mapping: { map: (pos: number) => number } } }) => {
    place = transaction.mapping.map(place);
  };
  editor.on("transaction", follow);
  return () => {
    editor.off("transaction", follow);
    return place;
  };
}

export async function insertPicture(editor: Editor, pos: number, file: Blob | null) {
  const placeNow = track(editor, pos);
  const image_id = await uploadWithMessage(file);
  const place = placeNow();
  if (!image_id || editor.isDestroyed) return;
  const node = editor.state.doc.nodeAt(place) ?? editor.state.doc.lastChild!;
  const start = editor.state.doc.nodeAt(place) ? place : editor.state.doc.content.size - node.nodeSize;
  const isEmptyLine = node.type.name === "paragraph" && node.content.size === 0;
  const picture = editor.schema.nodes.image!.create({ image_id });
  const { tr } = editor.state;
  if (isEmptyLine) tr.replaceWith(start, start + node.nodeSize, picture);
  else tr.insert(start + node.nodeSize, picture);
  editor.view.dispatch(tr);
}

export async function choosePictureFor(editor: Editor, pos: number) {
  const file = await choosePicture();
  const placeNow = track(editor, pos);
  const image_id = await uploadWithMessage(file);
  const place = placeNow();
  if (image_id && !editor.isDestroyed) setBlockAttrs(editor, place, { image_id });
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
