// Opposite instructions about exactly the same feature are a conflict in either order.
export function scopeConflicts(text: string) {
  const directives = [...text.matchAll(/(?:^|(?<=[.!?;\n]))[ \t]*(add|include|enable|exclude|omit|disable|do not (?:add|include|enable))\s+([^.!?;\n]+)[.!?;]?/gi)]
    .map(match => ({
      target: match[2].trim().toLowerCase(),
      include: /^(add|include|enable)$/i.test(match[1]),
      start: match.index + match[0].length - match[0].trimStart().length,
      end: match.index + match[0].length,
    }));
  return directives.filter(d => directives.some(other => d.target === other.target && d.include !== other.include));
}

// Limit these checks to explicit copy labels and whole, unqualified quality goals.
export function clarificationForQuote(source: string, start: number, end: number) {
  if (start < 0 || end <= start) return;
  const sentenceStart = Math.max(...[".", "!", "?", "\n"].map(stop=>source.lastIndexOf(stop,start-1))) + 1;
  const before = source.slice(sentenceStart, start);
  const throughQuote = source.slice(sentenceStart, end).trim();
  const copyLabel = /^(?:(?:sample|example|placeholder) (?:copy|text)\s*:|(?:the |our )?(?:mockup|banner|test banner|button|label) (?:says|reads)\s*["“])/i;
  if (copyLabel.test(throughQuote) && !/["”]\s*[.;]\s*$/.test(before)) {
    return {category:"scope" as const, question:"What functionality should the project include?"};
  }
  const sentence = source.slice(sentenceStart).split(/[.!?\n]/,1)[0].trim();
  if (/^make\s+[^,;]+\s+(fast|faster|quick|quicker|smart|smarter|easy|easier|better|modern)$/i.test(sentence)) {
    return {category:"acceptance" as const, question:"How will you tell when this requirement is met?"};
  }
}
