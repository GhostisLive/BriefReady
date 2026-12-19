// Preserve source offsets, including repeated sentences and decimal amounts.
export function requestClauses(source:string) {
  const clauses=[];
  const boundary=/(?:[.!?;](?=\s|$)|\n|,\s*(?=(?:but |maybe |actually |we |also |instead |can we |could we )))/gi;
  let cursor=0;
  for(const match of [...source.matchAll(boundary),{index:source.length,0:""}]) {
    const end=match.index+match[0].length;
    const quote=source.slice(cursor,end).trim().replace(/^[-•*]\s+/,"").replace(/,$/,"");
    const start=source.indexOf(quote,cursor);
    cursor=end;
    if(quote.length<4 || quote.length>900 || /^(?:hi|hello|hey|thanks|thank you)[!.]?$/i.test(quote)) continue;
    const timing=/\b(?:deadline|asap|before the|by next|ready by|launch by|in time for)\b/i.test(quote);
    const optional=/\b(?:maybe|later|eventually|might|down the road|nice to have|phase two|for now|not yet)\b/i.test(quote);
    const reference=/\b(?:something like|similar to|inspired by|along the lines of)\b/i.test(quote);
    const budget=/\b(?:budget|afford|spend|cost ceiling)\b/i.test(quote);
    const question=timing ? "What exact delivery date should we plan for?" :
      budget ? "What budget range and currency should we use?" :
      reference ? "Which parts of the example should we include, and which should we leave out?" :
      optional ? "Should this be included in the initial estimate or left for a later phase?" :
      "What should we include in the estimate for this request?";
    clauses.push({quote,start,end:start+quote.length,question,category:timing?"timing" as const:budget?"constraint" as const:"scope" as const});
  }
  return clauses;
}

// A matching noun alone does not establish the requested operation.
export function questionableEvidence(topic:string,quote:string,clause:string) {
  if(/\b(?:phase (?:two|2)|after launch|future phase|later release|nice[- ]to[- ]have|if time allows|not essential|would be nice)\b/i.test(clause)) return true;
  if(/\b(?:something like|similar to|inspired by|down the road|eventually|might|nice to have|wish list|hypothetically|if we can afford|if time permits|in a later phase)\b/i.test(clause)) return true;
  const operations=[
    /\b(?:export\w*|download\w*)\b/i, /\b(?:import\w*|upload\w*)\b/i,
    /\b(?:delet\w*|remov\w*|eras\w*)\b/i, /\b(?:edit\w*|modif\w*|updat\w*)\b/i,
    /\b(?:refund\w*|reimburs\w*)\b/i, /\b(?:payments?|checkout|pay|paid)\b/i,
    /\b(?:sms|text messages?)\b/i, /\b(?:e-?mail\w*)\b/i,
    /\b(?:automati\w*|instant\w*)\b/i, /\b(?:admin\w*|staff)\b/i
  ];
  return operations.some(pattern=>pattern.test(topic) && !pattern.test(quote));
}
