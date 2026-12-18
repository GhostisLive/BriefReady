import { expect, it } from "vitest";
import { affectedKeys, revisionWarnings, suggestAffected, type Piece } from "../../src/features/review/project";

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
