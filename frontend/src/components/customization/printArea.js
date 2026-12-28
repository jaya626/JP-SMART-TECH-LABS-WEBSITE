// Largest model that prints in one piece: the 256 mm cube of the Bambu Lab
// printers, also the size of the plate in the 3D view. All three sides are
// equal, so turning a model never makes it fit.
export const PRINT_AREA_MM = 256;

export const isOversize = (info) =>
  Math.max(Number(info?.x) || 0, Number(info?.y) || 0, Number(info?.z) || 0) > PRINT_AREA_MM + 0.05;
