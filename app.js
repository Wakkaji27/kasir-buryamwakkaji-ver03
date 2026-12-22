function handleUploadLogo58mm(e) {
  const file = e.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const srcW = img.naturalWidth || img.width || 1;
      const srcH = img.naturalHeight || img.height || 1;
      const maxSide = THERMAL_58MM_CONFIG.logoMaxWidthPx;
      const ratio = Math.min(1, maxSide / Math.max(srcW, srcH));
      const targetW = Math.max(16, Math.round(srcW * ratio));
      const targetH = Math.max(16, Math.round(srcH * ratio));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const dataUrl = canvas.toDataURL('image/png');
      localStorage.setItem(STORAGE_KEYS.LOGO_58MM, dataUrl);
      loadSavedLogo58mm();
      alert('Logo struk 58mm berhasil disimpan (rasio asli terjaga)!');
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

function buildEscPosLogoRaster(dataUrl) {
  return new Promise((resolve) => {
    if (!dataUrl) return resolve(new Uint8Array(0));

    const img = new Image();
    img.onload = () => {
      const srcW = img.naturalWidth || img.width || 1;
      const srcH = img.naturalHeight || img.height || 1;
      const maxWidthPx = 176; // kelipatan 8 bit (22 byte/baris), proporsional untuk 58mm
      const rawWidth = Math.min(maxWidthPx, srcW);
      const width = Math.max(8, Math.round(rawWidth / 8) * 8);
      const widthBytes = width / 8;
      const scaledHeight = Math.max(8, Math.round((srcH / srcW) * width));
      const alignedHeight = Math.ceil(scaledHeight / 8) * 8;

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = alignedHeight;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, alignedHeight);
      ctx.drawImage(img, 0, 0, width, scaledHeight);

      const rgba = ctx.getImageData(0, 0, width, alignedHeight).data;
      const raster = new Uint8Array(widthBytes * alignedHeight);

      for (let y = 0; y < alignedHeight; y++) {
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4;
          const lum = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
          if (lum < 155) {
            raster[y * widthBytes + (x >> 3)] |= (0x80 >> (x & 7));
          }
        }
      }

      const xL = widthBytes & 0xff;
      const xH = (widthBytes >> 8) & 0xff;
      const yL = alignedHeight & 0xff;
      const yH = (alignedHeight >> 8) & 0xff;

      const header = new Uint8Array([
        0x1b, 0x61, 0x01,
        0x1d, 0x76, 0x30, 0x00,
        xL, xH, yL, yH
      ]);

      const out = new Uint8Array(header.length + raster.length + 1);
      out.set(header, 0);
      out.set(raster, header.length);
      out[header.length + raster.length] = 0x0a;
      resolve(out);
    };
    img.onerror = () => resolve(new Uint8Array(0));
    img.src = dataUrl;
  });
}
