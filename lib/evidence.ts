// Match a single contiguous span. Never use the comparison string as evidence.
// Map only grapheme boundaries, so canonical composition cannot split a character.
export function evidenceMatcher(source: string) {
  const boundaries = new Map<number, number>([[0, 0]]);
  let normalized = "";
  const segments = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  for (const { segment, index } of segments.segment(source)) {
    if (/^\p{White_Space}+$/u.test(segment)) {
      if (!normalized.endsWith(" ")) normalized += " ";
    } else normalized += segment.normalize("NFC");
    boundaries.set(normalized.length, index + segment.length);
  }
  return (candidate: string) => {
    if (!/[\p{L}\p{N}\p{S}]/u.test(candidate)) return;
    const needle = candidate
      .normalize("NFC")
      .replace(/\p{White_Space}+/gu, " ")
      .trim();
    if (!needle) return;
    for (
      let pos = normalized.indexOf(needle);
      pos !== -1;
      pos = normalized.indexOf(needle, pos + 1)
    ) {
      const start = boundaries.get(pos),
        end = boundaries.get(pos + needle.length);
      if (start === undefined || end === undefined) continue;
      // A digit or letter inside a longer word or number is not a quote.
      const word = /[\p{L}\p{M}\p{N}_]/u;
      if (
        (pos > 0 && word.test(needle[0]) && word.test(normalized[pos - 1])) ||
        (word.test(needle.at(-1)!) &&
          word.test(normalized[pos + needle.length] || ""))
      )
        continue;
      return source.slice(start, end);
    }
  };
}
