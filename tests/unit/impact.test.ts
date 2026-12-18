import { expect, it } from "vitest";
import { suggestAffected, type Piece } from "../../src/features/review/project";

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
