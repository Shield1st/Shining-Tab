export interface GridCoordinates {
  x: number;
  y: number;
}

interface GridPositionOptions {
  cols?: number;
  margin?: number;
  rowHeight?: number;
  selector?: string;
}

export function getGridPositionFromClientPoint(
  clientX: number,
  clientY: number,
  options: GridPositionOptions = {},
): GridCoordinates {
  const {
    cols = 12,
    margin = 20,
    rowHeight = 70,
    selector = '.layout',
  } = options;

  const layoutElement = document.querySelector(selector);
  if (!layoutElement) {
    return { x: 0, y: 0 };
  }

  const rect = layoutElement.getBoundingClientRect();
  const colWidth = (rect.width - (cols + 1) * margin) / cols;
  const relativeX = clientX - rect.left;
  const relativeY = clientY - rect.top;

  let x = Math.floor((relativeX - margin / 2) / (colWidth + margin));
  let y = Math.floor((relativeY - margin / 2) / (rowHeight + margin));

  x = Math.max(0, Math.min(x, cols - 1));
  y = Math.max(0, y);

  return { x, y };
}
