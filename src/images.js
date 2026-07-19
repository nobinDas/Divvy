// Client-side image compression: resize + re-encode as JPEG before storing in
// IndexedDB so receipt photos stay small.

async function loadBitmap(file) {
  if ('createImageBitmap' in window) {
    return createImageBitmap(file);
  }
  // Fallback for older browsers
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function drawToJpeg(bitmap, maxDim, quality) {
  const w = bitmap.width;
  const h = bitmap.height;
  const scale = Math.min(1, maxDim / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Image encode failed'))),
      'image/jpeg',
      quality
    );
  });
}

// Returns { full, thumb } JPEG blobs.
export async function compressReceipt(file) {
  const bitmap = await loadBitmap(file);
  const full = await drawToJpeg(bitmap, 1280, 0.8);
  const thumb = await drawToJpeg(bitmap, 240, 0.7);
  if (bitmap.close) bitmap.close();
  return { full, thumb };
}

export function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
