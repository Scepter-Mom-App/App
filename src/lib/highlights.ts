/** Highlighted ranges are [start, end) character offsets into a text. */
export type Range = [number, number];

/** Sorted, merged, clamped ranges. */
export function normalize(ranges: Range[], length: number): Range[] {
  const clean = ranges
    .filter((r) => Array.isArray(r) && r.length === 2 && Number.isFinite(r[0]) && Number.isFinite(r[1]))
    .map(([a, b]) => [Math.max(0, Math.min(a, b)), Math.min(length, Math.max(a, b))] as Range)
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0]);
  const out: Range[] = [];
  for (const r of clean) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([r[0], r[1]]);
  }
  return out;
}

export function addHighlight(ranges: Range[], r: Range, length: number): Range[] {
  return normalize([...ranges, r], length);
}

/** Removes the given span from any highlight it overlaps. */
export function removeHighlight(ranges: Range[], [a, b]: Range, length: number): Range[] {
  const out: Range[] = [];
  for (const [s, e] of normalize(ranges, length)) {
    if (e <= a || s >= b) out.push([s, e]);
    else {
      if (s < a) out.push([s, a]);
      if (e > b) out.push([b, e]);
    }
  }
  return out;
}

export function overlaps(ranges: Range[], [a, b]: Range): boolean {
  return ranges.some(([s, e]) => s < b && e > a);
}

export type Segment = { text: string; start: number; highlighted: boolean };

export function segments(text: string, ranges: Range[]): Segment[] {
  const out: Segment[] = [];
  let pos = 0;
  for (const [s, e] of normalize(ranges, text.length)) {
    if (s > pos) out.push({ text: text.slice(pos, s), start: pos, highlighted: false });
    out.push({ text: text.slice(s, e), start: s, highlighted: true });
    pos = e;
  }
  if (pos < text.length) out.push({ text: text.slice(pos), start: pos, highlighted: false });
  return out;
}

/** The highlights that fall inside one part of a text, as offsets within that part. */
export function shiftIn(ranges: Range[], start: number, length: number): Range[] {
  return normalize(
    ranges.map(([a, b]) => [a - start, b - start] as Range),
    length,
  );
}

/** Replaces one part's highlights (given within the part) in the whole text's highlights. */
export function shiftOut(all: Range[], part: Range[], start: number, length: number, total: number): Range[] {
  const outside = all.flatMap(([a, b]) => {
    const kept: Range[] = [];
    if (a < start) kept.push([a, Math.min(b, start)]);
    if (b > start + length) kept.push([Math.max(a, start + length), b]);
    return kept;
  });
  return normalize([...outside, ...part.map(([a, b]) => [a + start, b + start] as Range)], total);
}
