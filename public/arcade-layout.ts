// Preserve the original random placement when clear; shift only words that
// would cross the arcade HUD. Very wide text keeps its original full-width lane.
export function arcadeWordX(fallback: number, width: number, hudLeft: number, hudRight: number,
  min: number, max: number, random: () => number = Math.random): number {
  if (fallback + width <= hudLeft - 16 || fallback >= hudRight + 16) return fallback;
  const leftEnd = Math.min(max, hudLeft - width - 16);
  const rightStart = Math.max(min, hudRight + 16);
  const left = leftEnd >= min;
  const right = rightStart <= max;
  if (!left && !right) return fallback;
  const r = Math.max(0, Math.min(.999999, random()));
  if (left && right) {
    const leftSpan = leftEnd - min + 1, rightSpan = max - rightStart + 1;
    const point = r * (leftSpan + rightSpan);
    return point < leftSpan ? min + Math.min(point, leftSpan - 1) : rightStart + Math.min(point - leftSpan, rightSpan - 1);
  }
  return left ? min + r * (leftEnd - min) : rightStart + r * (max - rightStart);
}
