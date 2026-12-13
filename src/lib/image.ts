/**
 * Turns a picked image into a data: URL for the avatar or banner fields of
 * PATCH /users/@me. Big photos are scaled down (and avatars cropped square)
 * so uploads stay well under the server's 10 MB body limit.
 */
export async function profileImage(file: File, kind: "avatar" | "banner"): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("That file isn't an image.");
  if (file.size > 10 * 1024 * 1024) throw new Error("Pick an image under 10 MB.");
  const bitmap = await createImageBitmap(file);
  const [w, h] = kind === "avatar" ? [512, 512] : [960, 384];
  // Cover-crop to the target aspect ratio, never upscaling.
  const scale = Math.min(1, Math.max(w / bitmap.width, h / bitmap.height));
  const cw = Math.min(w, Math.round(bitmap.width * scale));
  const ch = Math.min(h, Math.round(bitmap.height * scale));
  const sw = cw / scale;
  const sh = ch / scale;
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  canvas.getContext("2d")!.drawImage(bitmap, (bitmap.width - sw) / 2, (bitmap.height - sh) / 2, sw, sh, 0, 0, cw, ch);
  bitmap.close();
  // Keep transparency for PNG avatars; photos compress far better as JPEG.
  return file.type === "image/png" && kind === "avatar" ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.88);
}

export const hexColor = (c: number | null | undefined) => (c == null ? null : `#${c.toString(16).padStart(6, "0")}`);
export const colorInt = (hex: string) => parseInt(hex.replace("#", ""), 16);
