// Placing a picture in the offer banner frame.
//
// view = { zoom, x, y }
//   zoom  1 fills the frame exactly; less shows more of the picture (with a
//         blurred border); more zooms in
//   x, y  which part shows: 0 = left/top edge, 0.5 = middle, 1 = right/bottom

export const BANNER_RATIO = 16 / 9;
export const MAX_ZOOM = 4;
const EXPORT_WIDTH = 1600;

export const CENTERED = { zoom: 1, x: 0.5, y: 0.5 };

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Zoom at which the whole picture fits inside the frame.
export const wholeZoom = (ratio) => Math.min(ratio / BANNER_RATIO, BANNER_RATIO / ratio);

export const isBannerShape = (ratio) => Math.abs(ratio - BANNER_RATIO) < 0.03;

// Size and position of the picture, as fractions of the frame.
export const frameLayout = (ratio, view) => {
  const width = view.zoom * Math.max(1, ratio / BANNER_RATIO);
  const height = view.zoom * Math.max(1, BANNER_RATIO / ratio);
  return {
    width,
    height,
    // A picture smaller than the frame stays in the middle.
    left: (1 - width) * (width > 1 ? view.x : 0.5),
    top: (1 - height) * (height > 1 ? view.y : 0.5),
  };
};

// Moves the picture by a part of the frame (0.1 = a tenth of its width).
export const moveView = (ratio, view, moveX, moveY) => {
  const { width, height } = frameLayout(ratio, view);
  const shift = (size, position, move) =>
    size - 1 > 0.001 ? clamp(position - move / (size - 1), 0, 1) : position;
  return { ...view, x: shift(width, view.x, moveX), y: shift(height, view.y, moveY) };
};

export const zoomView = (ratio, view, zoom) => ({
  ...view,
  zoom: clamp(zoom, wholeZoom(ratio), MAX_ZOOM),
});

// Draws what the frame shows into a new JPG file.
export const exportBannerImage = async (image, view) => {
  const ratio = image.naturalWidth / image.naturalHeight;
  const layout = frameLayout(ratio, view);
  // Never larger than the picture's own detail, never below 800 px.
  const width = Math.round(clamp(image.naturalWidth / layout.width, 800, EXPORT_WIDTH));
  const height = Math.round(width / BANNER_RATIO);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  context.imageSmoothingQuality = "high";
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);

  if (layout.width < 0.999 || layout.height < 0.999) {
    // Blurred border: a tiny copy stretched over the frame. (Canvas blur
    // filters do not work in every browser.)
    const tiny = document.createElement("canvas");
    tiny.width = 16;
    tiny.height = 9;
    const cover = frameLayout(ratio, CENTERED);
    tiny.getContext("2d").drawImage(image, cover.left * 16, cover.top * 9, cover.width * 16, cover.height * 9);
    context.drawImage(tiny, 0, 0, width, height);
  }

  context.drawImage(image, layout.left * width, layout.top * height, layout.width * width, layout.height * height);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  if (!blob) throw new Error("The picture could not be prepared. Please try another one.");
  return new File([blob], "offer-banner.jpg", { type: "image/jpeg" });
};
