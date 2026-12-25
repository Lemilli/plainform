import { api } from "../api/client";

const TYPES = ["image/png", "image/jpeg"];
export const ACCEPT = TYPES.join(",");
const MAX_BYTES = 2 * 1024 * 1024;

const encode = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("This picture couldn't be read."))),
      type,
      quality,
    ),
  );

/**
 * Redraws a picture at a sensible size. That keeps forms fast on phones, and drops hidden data
 * in the file, such as the place where a photo was taken.
 */
async function shrink(file: Blob, longestSide: number): Promise<Blob> {
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error("This picture couldn't be read. Try another PNG or JPEG.");
  });
  let scale = Math.min(1, longestSide / Math.max(picture.width, picture.height));
  for (let attempt = 0; attempt < 5; attempt++, scale *= 0.7) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
    // PNG keeps see-through areas, which logos need.
    const blob = await encode(canvas, file.type, 0.85);
    if (blob.size <= MAX_BYTES) return blob;
  }
  throw new Error("This picture is too large. Try a smaller one.");
}

/** Uploads a PNG or JPEG and returns its id. Errors have messages that can be shown. */
export async function uploadPicture(file: Blob, longestSide = 1600): Promise<string> {
  if (!TYPES.includes(file.type)) throw new Error("Please choose a PNG or JPEG picture.");
  return (await api.uploadImage(await shrink(file, longestSide))).id;
}

/** Opens the file dialog. Must be called from a click or key press. Resolves to null if cancelled. */
export function choosePicture(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ACCEPT;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

export const picturesIn = (data: DataTransfer | null) =>
  [...(data?.files ?? [])].filter((file) => file.type.startsWith("image/"));
