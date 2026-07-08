// Shared arrow-key navigation for a fixed-size grid of focusable tiles.
// Handles Arrow keys (with wraparound), Home/End (row jump), and
// Ctrl+Home / Ctrl+End (first/last cell). Enter and Space are left to
// the caller (native <button> already handles them).

export interface GridNavOptions {
  rows: number;
  cols: number;
  /** Current focused index, 0..(rows*cols - 1). */
  index: number;
  /** Return true if this cell is a valid focus target (for sparse grids). */
  isEnabled?: (index: number) => boolean;
}

/**
 * Given a keyboard event on a cell in a rows×cols grid, return the next
 * index to focus, or null if the key isn't a nav key.
 */
export function nextGridIndex(
  key: string,
  opts: GridNavOptions & { ctrlKey?: boolean },
): number | null {
  const { rows, cols, index, isEnabled, ctrlKey } = opts;
  const total = rows * cols;
  if (total <= 0) return null;

  const row = Math.floor(index / cols);
  const col = index % cols;

  let nextRow = row;
  let nextCol = col;

  switch (key) {
    case "ArrowLeft":
      nextCol = (col - 1 + cols) % cols;
      break;
    case "ArrowRight":
      nextCol = (col + 1) % cols;
      break;
    case "ArrowUp":
      nextRow = (row - 1 + rows) % rows;
      break;
    case "ArrowDown":
      nextRow = (row + 1) % rows;
      break;
    case "Home":
      if (ctrlKey) {
        nextRow = 0;
        nextCol = 0;
      } else {
        nextCol = 0;
      }
      break;
    case "End":
      if (ctrlKey) {
        nextRow = rows - 1;
        nextCol = cols - 1;
      } else {
        nextCol = cols - 1;
      }
      break;
    default:
      return null;
  }

  let target = nextRow * cols + nextCol;
  if (!isEnabled) return target;

  // Skip disabled cells by walking in the same primary direction.
  const step =
    key === "ArrowLeft" || key === "ArrowUp"
      ? -1
      : key === "ArrowRight" || key === "ArrowDown"
        ? 1
        : 1;
  for (let i = 0; i < total; i++) {
    if (isEnabled(target)) return target;
    target = (target + step + total) % total;
  }
  return null;
}
