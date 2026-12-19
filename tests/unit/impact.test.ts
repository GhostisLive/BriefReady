import { expect, it } from "vitest";
import { partialProject, projectTitle, scopePhase, clarificationDocument } from "../../src/features/review/project";

it("keeps optional and later work separate from reviewed commitments",()=>{
  const pieces:Piece[]=["Add a map","Optional map","Add a map after launch"].map((quote,i)=>({
    key:String(i),name:"Map",type:"confirmed",why:"",statement:quote,deliverable:true,reviewed:true,
    evidence:[{quote,start:0,end:quote.length}]
  }));
  expect(pieces.map(scopePhase)).toEqual(["Required","Optional","Future phase"]);
  expect(checklist(pieces)).toBe("- [ ] Add a map");
  expect(projectTitle("We need a website for our dental clinic with a map.","Map")).toBe("Dental clinic website");
  const question={...pieces[0],question:"Which address?",answerDraft:"private draft"};
  expect(clarificationDocument("Clinic",[question])).toContain("Which address?");
  expect(clarificationDocument("Clinic",[question])).not.toContain("private draft");
});

it("links a payment reversal to checkout and its downstream work",()=>{
  const source:Piece={key:"a",name:"Order process",type:"unclear",why:"",evidence:[],answerDraft:"Customers must pay in advance."};
  const checkout:Piece={...source,key:"b",name:"Checkout policy",reply:{text:"Pay at pickup.",question:"When?",reviewed:true}};
  const invoice:Piece={...source,key:"c",name:"Invoice",reply:{text:"Send once payment policy is settled.",question:"When?",reviewed:true}};
  expect(affectedKeys(source,[source,checkout,invoice])).toEqual(["a","b","c"]);
  expect(affectedKeys({...source,skippedLinks:["b"]},[source,checkout,invoice])).toEqual(["a"]);
});

it("keeps partial drafts unconfirmed and preserves repeated evidence offsets",()=>{
  const text="Maybe pickup later. Budget is 50.50. Maybe pickup later.";
  const draft=partialProject(text)!;
  expect(draft.pieces.map(p=>p.evidence[0].start)).toEqual([0,text.indexOf("Budget"),text.lastIndexOf("Maybe")]);
  expect(draft.pieces.every(p=>p.type==="unclear")).toBe(true);
  expect(checklist(draft.pieces)).toHaveLength(0);
});
import { estimation, checklist, compose, updatePieces, affectedKeys, revisionWarnings, suggestAffected, type Piece } from "../../src/features/review/project";

it.each([
  ["Travel","Booking","Cancel the reservation."],
  ["Bank","Refund","Please reimburse the customer."],
  ["Museum","Audio guide","Drop the audio guide from phase one."],
  ["Shipping","Customs declaration","Customs declaration stays optional."],
  ["Retail","Gift receipt","Gift receipt? Yes, but only at checkout."],
  ["Clinic","Referral upload","No referral upload."],
  ["Library","Book renewals","Can we limit book renewals to two?"],
  ["Mobility","Bike rentals","BIKE RENTALS — weekdays only."],
  ["Events","Badge printing","Please include badge printing and delivery."],
  ["Finance","Invoice export","CSV instead for invoice export."],
])("%s suggests the mentioned decision without changing links",(_,name,text)=>{
  const pieces:Piece[]=[name,"Contact page","Website","Project timeline"].map(key=>({
    name:key,key,type:"confirmed",why:"",evidence:[]
  }));
  const linked=["Contact page"];
  expect(suggestAffected(text,pieces,linked).map(s=>s.piece.name)).toEqual([name]);
  expect(linked).toEqual(["Contact page"]);
  expect(suggestAffected(text,pieces,[name])).toEqual([]);
  expect(suggestAffected("Please add a new page for this website",pieces,[])).toEqual([]);
});

it("links explicit dependencies with reviewer overrides and checks reply changes",()=>{
  const base:Piece={key:"1",name:"Checkout",type:"confirmed",why:"",evidence:[],
    reply:{question:"When?",text:"Weekly.",reviewed:true},answerDraft:"Daily. Also add returns."};
  const pieces=[base,{...base,key:"2",name:"Invoice",evidence:[{quote:"Invoice requires checkout.",start:0,end:26}]}];
  expect(affectedKeys(base,pieces)).toEqual(["1","2"]);
  expect(affectedKeys({...base,skippedLinks:["2"]},pieces)).toEqual(["1"]);
  expect(revisionWarnings(base,base.answerDraft!)).toHaveLength(2);
  expect(revisionWarnings(base,"weekly!")).toEqual([]);
});

it("automatically reopens a named decision when a reply contradicts its earlier schedule",()=>{
  const current:Piece={key:"1",name:"Delivery",type:"unclear",why:"",evidence:[],answerDraft:"Send the digest daily."};
  const digest:Piece={...current,key:"2",name:"Digest",reply:{text:"Weekly.",reviewed:true,question:"How often?"}};
  expect(affectedKeys(current,[current,digest])).toEqual(["1","2"]);
  expect(affectedKeys({...current,answerDraft:"Change the newsletter daily."},[current,digest])).toEqual(["1"]);
});

it("traces indirect dependants across cycles and respects exclusions",()=>{
  const make=(name:string,depends:string):Piece=>({key:name,name,type:"confirmed",why:"",
    evidence:[{quote:name+" depends on "+depends,start:0,end:0}]});
  const checkout=make("Checkout","Shipment");
  const pieces=[checkout,make("Shipment","Invoice"),make("Invoice","Checkout"),make("Unrelated","Another option")];
  expect(affectedKeys(checkout,pieces)).toEqual(["Checkout","Shipment","Invoice"]);
  expect(affectedKeys({...checkout,skippedLinks:["Invoice"]},pieces)).toEqual(["Checkout"]);
});

it.each([["Open to everyone","Staff only"],["Instant confirmation","Manual approval"],["Anonymous","Full name required"]])("detects changes from %s to %s",(old,value)=>{
  const piece:Piece={name:"Decision",key:"1",why:"",type:"confirmed",evidence:[],reply:{text:old,question:"How?",reviewed:true}};
  expect(revisionWarnings(piece,value)[0]).toContain("contradiction");
});

it("recalculates a linked estimate through three revisions and removes accepted work on reopening",()=>{
  const source:Piece={key:"1",type:"missing",name:"Schedule",why:"",question:"When?",category:"dependency",development:true,evidence:[]};
  const dependent:Piece={key:"2",name:"Digest",why:"",statement:"Add digest",deliverable:true,type:"confirmed",reviewed:true,
    evidence:[{quote:"Digest depends on Schedule",start:0,end:26}]};
  let pieces=[source,dependent];
  expect(estimation(pieces,{}).blockers[0]).toMatchObject({requirementId:"1",category:"dependency",affectedIds:["2"]});
  for(const text of ["Weekly","Daily","Monthly","Yearly"]) {
    const reply={question:"When?",text,reviewed:false,affectedFindingIds:["1","2"]};
    pieces=updatePieces(pieces,"1",{answerDraft:undefined,reply});
    expect(estimation(pieces,{}).blockerCount).toBe(2);
    expect(checklist(pieces)).toBe("");
    pieces=updatePieces(pieces,"1",{reply:{...reply,reviewed:true}});
    pieces=updatePieces(pieces,"2",{reply:{text:"Add digest",question:"What?",reviewed:true}});
    expect(estimation(pieces,{"1":text,"2":"Add digest"}).ready).toBe(true);
  }
  expect(pieces[0].history?.map(r=>r.text)).toEqual(["Weekly","Daily","Monthly"]);
  expect(pieces[0].versions?.filter(v=>v.change==="Accepted")).toHaveLength(4);
  pieces=updatePieces(pieces,"1",{reply:undefined});
  expect(pieces.every(p=>!p.reply && !p.reviewed)).toBe(true);
  expect(compose({title:"Test",source:"",overview:"",demo:false,pieces},{})).not.toContain("Yearly");
  expect(estimation(pieces,{}).ready).toBe(false);
});
