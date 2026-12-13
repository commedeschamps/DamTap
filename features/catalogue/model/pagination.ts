/** At most five slots, including gaps, so both arrows fit at 320 CSS px. */
export function pageSlots(page: number, count: number): (number | "gap")[] {
  if (count <= 5) return Array.from({ length: count }, (_, index) => index);
  const last = count - 1;
  if (page <= 1) return [0, 1, 2, "gap", last];
  if (page >= last - 1) return [0, "gap", last - 2, last - 1, last];
  return [0, "gap", page, "gap", last];
}

export function boundedPage(page: number, total: number, size: number) {
  return Math.max(0, Math.min(page, Math.ceil(total / size) - 1));
}
