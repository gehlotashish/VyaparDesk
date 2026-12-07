/**
 * Compresses and downscales an image File/Blob in the browser so camera photos
 * stay lightweight and reliable when sent to the backend Vision parser.
 */
const loadImageElement = (file) =>
  new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode image file. Please choose a valid JPG, PNG, or WebP photo.'));
    };
    img.src = objectUrl;
  });

export const compressImageToBase64 = async (
  file,
  { maxDimension = 1280, quality = 0.82 } = {}
) => {
  if (!file) {
    throw new Error('No image selected.');
  }

  const mimeHint = String(file.type || '').toLowerCase();
  const nameHint = String(file.name || '').toLowerCase();
  const isImage =
    mimeHint.startsWith('image/') ||
    /\.(jpe?g|png|webp|heic|heif)$/i.test(nameHint);

  if (!isImage) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }

  const img = await loadImageElement(file);
  const srcWidth = img.naturalWidth || img.width || 1;
  const srcHeight = img.naturalHeight || img.height || 1;

  const scale = Math.min(1, maxDimension / Math.max(srcWidth, srcHeight));
  const width = Math.max(1, Math.round(srcWidth * scale));
  const height = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas is unavailable for image processing.');
  }

  // Paint white backdrop first in case input image has transparent regions
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const previewDataUrl = canvas.toDataURL('image/jpeg', quality);
  const commaIdx = previewDataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? previewDataUrl.slice(commaIdx + 1) : previewDataUrl;

  return {
    base64,
    mimeType: 'image/jpeg',
    previewDataUrl,
    width,
    height,
  };
};
