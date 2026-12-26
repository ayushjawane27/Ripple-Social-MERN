export async function prepareImage(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Choose a JPG, PNG or WebP image.');
  if (file.size > 15_000_000) throw new Error('Choose an image smaller than 15 MB.');
  // Resize on-device, keeping uploaded media small enough to fit a MongoDB document.
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.86, 0.72, 0.55, 0.4]) {
      const data = canvas.toDataURL('image/jpeg', quality);
      if (data.length < 1_950_000) return data;
    }
    throw new Error('The resized image is still too large.');
  } finally { URL.revokeObjectURL(url); }
}
