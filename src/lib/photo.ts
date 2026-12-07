/* Photos for notes: shrunk on the phone so a receipt is a few hundred KB, not a 6 MB camera original. */

/** The size that fits `max` on the long side, keeping the shape; never larger than the original. */
export function fitSize(w: number, h: number, max = 1600): [number, number] {
  const k = Math.min(1, max / Math.max(w, h, 1));
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
}

/** JPEG of the image, long side at most 1600 px. Throws when the file is not an image the browser can read. */
export async function shrinkPhoto(file: Blob, max = 1600, quality = 0.8): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const [w, h] = fitSize(bmp.width, bmp.height, max);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot resize photos.");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const out = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", quality));
  if (!out) throw new Error("Could not make a JPEG of that photo.");
  return out;
}
