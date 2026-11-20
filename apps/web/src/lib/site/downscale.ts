/** Longest edge after downscaling — plenty for progress photos and drawings. */
const MAX_EDGE = 1920;
const JPEG_QUALITY = 0.82;

/**
 * Shrinks an image in the browser before it is sent.
 *
 * A serverless request body tops out around 4.5MB, and a modern phone camera
 * clears that on its own, so sending originals fails exactly when someone is
 * standing on site with a good camera. Returns the file untouched when it is
 * not an image, or when the browser cannot decode it (HEIC on a browser
 * without support, say), so the upload still gets a chance rather than being
 * dropped here.
 */
export async function downscale(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    // Already small enough and already a JPEG: nothing to gain.
    if (scale === 1 && file.type === "image/jpeg" && file.size < 2_000_000) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY)
    );
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", {
      type: "image/jpeg",
    });
  } catch {
    return file;
  }
}
