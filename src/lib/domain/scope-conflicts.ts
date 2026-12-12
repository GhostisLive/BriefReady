type Directive = {
  target: string; value: string; category: "scope" | "timing" | "preference";
  question: string; start: number; end: number;
};

export function scopeConflicts(text: string) {
  const directives: Directive[] = [];
  for (const match of text.matchAll(/[^.!?;\n]+[.!?;]?/g)) {
    const clause = match[0].trim().replace(/[.!?;]$/, "").trim().toLowerCase();
    const span = {start:match.index + match[0].length - match[0].trimStart().length, end:match.index + match[0].trimEnd().length};
    const feature = /^(add|include|enable|exclude|omit|disable|no|do not (?:add|include|enable))\s+(.+)$/.exec(clause);
    const date = /^(launch|ship|deliver) in (january|february|march|april|may|june|july|august|september|october|november|december)(?: instead)?$/.exec(clause);
    const color = /^use (red|orange|yellow|green|blue|purple|pink|black|white|grey|gray|brown) only$/.exec(clause);
    if (feature) {
      directives.push({...span, category:"scope", target:"feature:"+feature[2],
        value:/^(add|include|enable)$/.test(feature[1]) ? "include" : "exclude",
        question:"Should the project include " + feature[2] + "?"});
    } else if (date) {
      directives.push({...span, category:"timing", target:date[1], value:date[2], question:"Which delivery month is agreed?"});
    } else if (color) {
      directives.push({...span, category:"preference", target:"color", value:color[1].replace("grey","gray"), question:"Which color should be used?"});
    } else if (/^(allow guests|require (login|sign-in) for everyone)$/.test(clause)) {
      directives.push({...span, category:"scope", target:"access", value:clause.startsWith("allow") ? "guest" : "login",
        question:"Who should be able to access the site without signing in?"});
    }
  }
  return directives.filter(d => directives.some(other => d.target === other.target && d.value !== other.value));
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
  if (/^(?:let |allow )?(?:customers|patients|users|clients) (?:to |can )?book (?:an appointment|appointments)$/i.test(sentence)
      && !/\b(?:instant(?:ly)?|manual(?:ly)?|approv\w*|confirm\w*|request only)\b/i.test(source)) {
    return {
      category:"scope" as const, question:"What should happen after someone chooses a time?",
      fork:{
        first:"Appointment request", firstImplication:"Staff review the request before confirming a time.",
        second:"Instant reservation", secondImplication:"The system checks availability and reserves the slot immediately.",
      },
    };
  }
  if (/\b(?:soon|quickly|asap)$/i.test(source.slice(start,end).replace(/[.!?]$/, "")) && /^(build|create|design|develop|make)\b/i.test(sentence))
    return {category:"timing" as const, question:"What is the target delivery date?"};
  if (/^(connect|integrate|sync|link) (?:(?:our|the|my) )?(?:existing )?(tools|apps|systems|platforms|services)$/i.test(sentence))
    return {category:"dependency" as const, question:"Which systems should connect, and what data should they exchange?"};
  if (/^(moderni[sz]e|refresh|improve) (the |our )?(design|look|visuals|style)$/.test(sentence.toLowerCase()))
    return {category:"preference" as const, question:"What visual changes would you like?"};
  if (/^(deliver|ship|launch|finish) (soon|quickly|asap)$/i.test(sentence))
    return {category:"timing" as const, question:"What is the target date?"};
  if (/^make [^,;]+ (smart|smarter)$/i.test(sentence))
    return {category:"scope" as const, question:"What should this feature do differently?"};
  if (/^make\s+[^,;]+\s+(fast|faster|quick|quicker|easy|easier|better|modern)$/i.test(sentence)) {
    return {category:"acceptance" as const, question:"How will you tell when this requirement is met?"};
  }
}
