/** Longest side of an uploaded photo; plenty for a projector, small enough for venue Wi-Fi. */
const MAX_SIDE = 1600;

/**
 * Re-encodes a photo as JPEG no larger than MAX_SIDE on its longest side, honouring the
 * camera's rotation. Also drops the original's metadata (such as GPS location).
 */
export async function resizePhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser can’t prepare photos. Try another browser.');
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Couldn’t prepare that photo. Try another one.'))),
      'image/jpeg',
      0.85,
    );
  });
}
