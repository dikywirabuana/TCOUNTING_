import type { Detection } from "./types";

export type DisplayRect = { x: number; y: number; width: number; height: number };

/** Source-pixel to overlay coordinates for CSS object-fit: contain. */
export function containRect(
  containerWidth: number,
  containerHeight: number,
  sourceWidth: number,
  sourceHeight: number,
): DisplayRect {
  const sourceRatio = sourceWidth / Math.max(1, sourceHeight);
  const containerRatio = containerWidth / Math.max(1, containerHeight);
  if (containerRatio > sourceRatio) {
    const height = containerHeight;
    const width = height * sourceRatio;
    return { x: (containerWidth - width) / 2, y: 0, width, height };
  }
  const width = containerWidth;
  const height = width / sourceRatio;
  return { x: 0, y: (containerHeight - height) / 2, width, height };
}

export function detectionsToDisplay(
  detections: Omit<Detection, "id">[],
  sampleWidth: number,
  sampleHeight: number,
  display: DisplayRect,
) {
  const sx = display.width / Math.max(1, sampleWidth);
  const sy = display.height / Math.max(1, sampleHeight);
  return detections.map((item) => ({
    ...item,
    x: display.x + item.x * sx,
    y: display.y + item.y * sy,
    w: item.w * sx,
    h: item.h * sy,
    cx: display.x + item.cx * sx,
    cy: display.y + item.cy * sy,
  }));
}
