// Sisakan ruang untuk payload JSON agar satu operasi outbox tetap di bawah 1 MB.
const MAX_PHOTO_BYTES = 900 * 1024;

export async function compressPhoto(file: File): Promise<Blob> {
  if (file.size <= MAX_PHOTO_BYTES) return file;
  const bitmap = await createImageBitmap(file);
  const ratio = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
  canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let quality = 0.82;
  let blob: Blob | null = null;
  while (quality >= 0.4) {
    blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= MAX_PHOTO_BYTES) return blob;
    quality -= 0.12;
  }
  if (!blob) throw new Error('Foto tidak dapat diproses.');
  if (blob.size > MAX_PHOTO_BYTES) throw new Error('Foto masih lebih dari 1 MB. Ambil ulang dengan resolusi lebih rendah.');
  return blob;
}
