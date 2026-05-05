export interface GridCoordinates {
  x: number
  y: number
}

export interface GridCellRect {
  left: number
  top: number
  width: number
  height: number
}

interface GridPositionOptions {
  cols?: number
  margin?: number
  rowHeight?: number
  selector?: string
}

interface GridMetrics {
  rect: DOMRect
  cols: number
  margin: number
  rowHeight: number
  colWidth: number
}

const RESPONSIVE_GRID_COLUMNS = [
  { minWidth: 900, cols: 12 },
  { minWidth: 800, cols: 10 },
  { minWidth: 768, cols: 6 },
  { minWidth: 480, cols: 4 },
  { minWidth: 0, cols: 2 },
] as const

function resolveGridColumns(width: number, cols?: number): number {
  if (typeof cols === 'number') {
    return cols
  }

  return RESPONSIVE_GRID_COLUMNS.find((config) => width >= config.minWidth)?.cols ?? 12
}

function getGridMetrics(options: GridPositionOptions = {}): GridMetrics | null {
  const {
    cols,
    margin = 20,
    rowHeight = 70,
    selector = '.layout',
  } = options

  const layoutElement = document.querySelector(selector)
  if (!layoutElement) {
    return null
  }

  const rect = layoutElement.getBoundingClientRect()
  const resolvedCols = resolveGridColumns(rect.width, cols)
  const colWidth = Math.max(0, (rect.width - (resolvedCols + 1) * margin) / resolvedCols)

  return {
    rect,
    cols: resolvedCols,
    margin,
    rowHeight,
    colWidth,
  }
}

export function getGridPositionFromClientPoint(
  clientX: number,
  clientY: number,
  options: GridPositionOptions = {},
): GridCoordinates {
  const metrics = getGridMetrics(options)
  if (!metrics) {
    return { x: 0, y: 0 }
  }

  const { rect, cols, margin, rowHeight, colWidth } = metrics
  const relativeX = clientX - rect.left
  const relativeY = clientY - rect.top

  let x = Math.floor((relativeX - margin / 2) / (colWidth + margin))
  let y = Math.floor((relativeY - margin / 2) / (rowHeight + margin))

  x = Math.max(0, Math.min(x, cols - 1))
  y = Math.max(0, y)

  return { x, y }
}

export function getGridCellRectFromCoordinates(
  coordinates: GridCoordinates,
  options: GridPositionOptions = {},
): GridCellRect | null {
  const metrics = getGridMetrics(options)
  if (!metrics) {
    return null
  }

  const { rect, cols, margin, rowHeight, colWidth } = metrics
  const x = Math.max(0, Math.min(coordinates.x, cols - 1))
  const y = Math.max(0, coordinates.y)

  return {
    left: rect.left + margin + x * (colWidth + margin),
    top: rect.top + margin + y * (rowHeight + margin),
    width: colWidth,
    height: rowHeight,
  }
}
