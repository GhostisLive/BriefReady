// Canonicalise complete feature phrases only. Audience, phase and access qualifiers stay distinct.
export function featureMeaning(input:string) {
  const phrase=input.toLowerCase().trim().replace(/[.!;]$/,"")
    .replace(/^(?:please )?(?:add|include|build|create|provide|implement|enable|support) /,"")
    .replace(/^(?:a|an|the) /,"");
  const aliases=[
    ["contact form",/^(?:contact(?: us)?|enquiry|inquiry) form$/],
    ["image gallery",/^(?:image|photo|picture) gallery$/],
    ["product catalog",/^product catalog(?:ue)?$/],
    ["catalog",/^catalog(?:ue)?$/],
    ["password reset",/^(?:password (?:reset|recovery)|forgot(?:ten)? password(?: flow)?|(?:allow|let) users (?:to )?reset their passwords?)$/],
    ["email notifications",/^(?:email (?:notifications|alerts)|(?:notify|alert) users (?:by|via) email)$/],
    ["order tracking",/^(?:order tracking|(?:allow|let) customers (?:to )?track their orders)$/],
    ["search bar",/^search (?:bar|box|field)$/],
    ["newsletter signup",/^newsletter (?:sign[ -]?up|subscription)(?: form)?$/],
    ["appointment booking",/^(?:appointment (?:booking|scheduling)|(?:book|schedule) appointments)$/],
    ["invoice download",/^(?:invoice downloads?|download invoices)$/],
    ["product search",/^(?:product search|search (?:for )?products)$/],
    ["shopping cart",/^(?:shopping (?:cart|basket)|basket for shopping)$/],
    ["account registration",/^(?:account (?:registration|creation)|create an account|user sign[ -]?up)$/],
  ] as const;
  return aliases.find(([,pattern])=>pattern.test(phrase))?.[0] ??
    (/^(?:blog|map|pricing page|newsletter)$/.test(phrase)?phrase:undefined);
}

type Directive = {
  target: string; value: string; category: "scope" | "constraint" | "timing" | "preference";
  question: string; start: number; end: number;
};

export function scopeConflicts(text: string) {
  const directives: Directive[] = [];
  // Keep the opposing release instructions, even when the second is a correction.
  for(const match of text.matchAll(/[^,.;!?\n]+/g)) {
    const value=match[0].trim();
    const instruction=value.replace(/^we thought we could handle payments offline and /i,"");
    const phase=/^(?:(?:actually|but|maybe|instead|also)\s+)?(?:(?:we|(?:our )?management|students|customers|users) (?:now )?(?:wants?|needs?|can|should|could|might) )?(?:accept |add |include |support |introduce )?(?:online payments?|payments?|pay online) (?:are |is |must be |required )?(?:available )?(later|after launch|in phase (?:two|2)|from day (?:one|1)|at launch|in the first release)$/i.exec(instruction);
    if(!phase) continue;
    const start=match.index+match[0].indexOf(value);
    directives.push({start,end:start+value.length,category:"scope",target:"payment rollout",
      value:/^(later|after|in phase)/i.test(phase[1])?"later":"launch",
      question:"Should customers be able to pay online at launch or in a later release?"});
  }
  for (const match of text.matchAll(/[^.!?;\n]+[.!?;]?/g)) {
    const clause = match[0].trim().replace(/[.!?;]$/, "").trim().toLowerCase();
    const span = {start:match.index + match[0].length - match[0].trimStart().length, end:match.index + match[0].trimEnd().length};
    if (!/^(?:sample|example|placeholder|mockup|the mockup)\b/.test(clause)) {
      for (const part of clause.split(/,?\s+(?:but|yet|however)\s+/)) {
        const guest = /^(?:visitors|customers|users|guests) (?:can|should be able to|must be able to) (?:book|reserve|buy) tickets without (?:creating an account|an account|logging in|signing in)$/.test(part);
        const login = /^(?:everyone|all users|visitors|customers|users) must (?:log in|sign in|create an account) (?:before|to) (?:complet\w+ (?:a |the |their )?(?:reservation|booking|purchase)|book tickets|checkout)$/.test(part);
        if (guest || login) {
          const start = span.start + clause.indexOf(part);
          directives.push({start,end:start+part.length,category:"scope",target:"ticket access",
            value:guest ? "guest" : "login",question:"Can guests complete a ticket reservation, or must everyone sign in first?"});
        }
      }
    }
    const anonymous=/^(?:all )?(\w+) must (?:remain|be|stay) anonymous$/.exec(clause);
    const named=/^(?:authors|users|applicants|customers) must (?:include|provide) their full name (?:on|with|for) every (\w+)$/.exec(clause);
    if(anonymous || named) {
      const subject=anonymous?.[1].replace(/s$/,"") ?? named![1];
      directives.push({...span,category:"scope",target:"identity:"+subject,value:named?"named":"anonymous",
        question:"Should each "+subject+" be anonymous or include a full name?"});
    }
    const publicAccess=/^(?:the )?([a-z -]+?) (?:is public|is open to everyone|must be accessible to everyone)$/.exec(clause);
    const restricted=/^only (?:staff|members|admins|registered users) (?:may|can) (?:access|view|use) (?:the )?([a-z -]+)$/.exec(clause);
    if(publicAccess || restricted) {
      const subject=(publicAccess ?? restricted)![1];
      directives.push({...span,category:"scope",target:"audience:"+subject,value:restricted?"restricted":"public",
        question:"Who is allowed to access the "+subject+"?"});
    }
    const free=/^(?:every|each) ([a-z -]+?) (?:is free(?: of charge)?|ships at no cost)$/.exec(clause);
    const paid=/^(?:charge a fee for (?:each|every)|a (?:shipping )?fee applies to (?:each|every)) ([a-z -]+)$/.exec(clause);
    if((free || paid) && !/\b(?:except|unless|if|during|launch|phase|later|for|when)\b/.test((free ?? paid)![1])) {
      const subject=(free ?? paid)![1];
      directives.push({...span,category:"constraint",target:"fee:"+subject,value:free?"free":"paid",
        question:"Should each "+subject+" be free or carry a fee?"});
    }
    const access=/^(\w+) (?:can|may) (\w+) without (?:a |an )?([a-z -]+)$/.exec(clause);
    const required=/^(?:a |an )?([a-z -]+?) is (?:mandatory|required) before any (\w+) (\w+)s$/.exec(clause);
    if(access || required) {
      const subject=access?.[1].replace(/s$/,"") ?? required![2];
      const action=access?.[2] ?? required![3];
      const prerequisite=access?.[3] ?? required![1];
      directives.push({...span,category:"scope",target:[subject,action,prerequisite].join(":"),value:access?"optional":"required",
        question:"Is "+prerequisite+" required to "+action+"?"});
    }
    const rule=/^([a-z -]+?) (?:is|are) (required|mandatory|forbidden|prohibited|optional)$/.exec(clause);
    if(rule) directives.push({...span,category:"scope",target:"rule:"+rule[1],
      value:/required|mandatory/.test(rule[2])?"required":"other",question:"Is "+rule[1]+" required?"});
    const feature = /^(add|include|enable|exclude|omit|disable|no|do not (?:add|include|enable))\s+(.+)$/.exec(clause);
    const date = /^(launch|ship|deliver|design)(?: deadline)? (?:in|on|by) (january|february|march|april|may|june|july|august|september|october|november|december)(?: (\d{1,2}))?(?: instead)?$/.exec(clause);
    const price = /^((?:[a-z]+ )?(?:budget|price))(?::| is)?\s*([₹$€£]?)\s*(\d[\d,]*)$/.exec(clause);
    const color = /^use (red|orange|yellow|green|blue|purple|pink|black|white|grey|gray|brown) only$/.exec(clause);
    if (feature) {
      directives.push({...span, category:"scope", target:"feature:"+(featureMeaning(feature[2]) ?? feature[2]),
        value:/^(add|include|enable)$/.test(feature[1]) ? "include" : "exclude",
        question:"Should the project include " + feature[2] + "?"});
    } else if (price) {
      directives.push({...span, category:"constraint", target:price[1], value:price[2]+price[3].replaceAll(",",""),
        question:"Which "+price[1]+" is agreed?"});
    } else if (date) {
      directives.push({...span, category:"timing", target:date[1], value:date[2]+(date[3] ?? ""), question:"Which date is agreed for "+date[1]+"?"});
    } else if (color) {
      directives.push({...span, category:"preference", target:"color", value:color[1].replace("grey","gray"), question:"Which color should be used?"});
    } else if (/^(allow guests|require (login|sign-in) for everyone)$/.test(clause)) {
      directives.push({...span, category:"scope", target:"access", value:clause.startsWith("allow") ? "guest" : "login",
        question:"Who should be able to access the site without signing in?"});
    }
  }
  return directives.filter(d => directives.some(other => d.target === other.target && d.value !== other.value));
}

export const bookingRequest = /^(?:(?:let |allow )?(?:customers|patients|users|clients|visitors) (?:to |can |should (?:be able to )?|must be able to )?(?:book|schedule) (?:an appointment|appointments)(?: online)?|(?:add|include|enable|support|we need) (?:online )?appointment booking)[.!]?$/i;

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
  if (/^(?:modern|simple|energetic|premium)[.!?]?$/i.test(source.slice(start,end)) ||
      /^make (?:it|the (?:site|website|design|app)) (?:look )?(?:modern|simple|energetic|premium)$/i.test(sentence))
    return {category:"preference" as const, question:"Which examples or specific criteria should guide the design?"};
  if (/^(?:asap|soon|quickly)[.!?]?$/i.test(source.slice(start,end)))
    return {category:"timing" as const, question:"What exact delivery date is required?"};
  if (/\bnext (?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i.test(source.slice(start,end)))
    return {category:"timing" as const, question:"What exact calendar date is intended?"};
  if (/^if possible,?\s/i.test(sentence) || /\bif possible$/i.test(sentence))
    return {category:"scope" as const, question:"Should “" + source.slice(start,end).slice(0,120) + "” be included in the initial scope?"};
  const booking = /\bbook (?:appointments|photoshoots|sessions) online\b/i.test(source.slice(start,end));
  const next = source.slice(sentenceStart).split(/[.!?\n]/,2)[1] ?? "";
  if ((bookingRequest.test(sentence) || booking)
      && !/\b(?:instant(?:ly)?|manual(?:ly)?|approv\w*|confirm\w*|request only|by phone|via phone|not|never)\b/i.test(sentence)
      && !/\b(?:instant(?:ly)?|approv\w*|confirm\w*|request only|by phone|via phone)\b/i.test(next)) {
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
