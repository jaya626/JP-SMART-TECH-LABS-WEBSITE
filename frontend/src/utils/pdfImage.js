// Any image the browser can show, as a data URL jsPDF can embed (jsPDF does
// not read every format, e.g. some WebP files). Null if it can't be loaded.
//   max:        longest side in pixels
//   background: colour behind see-through parts; null keeps them (PNG)
export const loadPdfImage = (url, { max = 600, background = "#ffffff" } = {}) =>
  new Promise((resolve) => {
    if (!url) {
      resolve(null);
      return;
    }
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      try {
        const scale = Math.min(1, max / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const ctx = canvas.getContext("2d");
        if (background) {
          ctx.fillStyle = background;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        const type = background ? "JPEG" : "PNG";
        resolve({
          data: canvas.toDataURL(background ? "image/jpeg" : "image/png", 0.88),
          type,
          width: canvas.width,
          height: canvas.height,
        });
      } catch {
        resolve(null); // the image host does not allow reading the pixels
      }
    };
    image.onerror = () => resolve(null);
    image.src = url;
  });
