import { expect, it } from "vitest";
import { purchased, reviewInput } from "@/lib/kit-reviews";

const user = {id:"buyer",email:"buyer@example.org"};
const paid = {customer_email:user.email, payment_status:"paid", delivery_status:"delivered",product_id:"kit"};
it("requires a delivered paid kit and the correct account",()=>{
  expect(purchased(paid,user,"kit")).toBe(true);
  for(const override of [{payment_status:"pending"},{delivery_status:"pending_link"},
    {user_id:"other"},{customer_email:"other@example.org"},{product_id:"different"}]){
    expect(purchased({...paid,...override},user,"kit")).toBe(false);
  }
});
it("matches bundle children and multi-item orders without accepting synthetic IDs",()=>{
  const order = {...paid,items:[{id:"bundle",bundle_items:[{id:"book"}]},{id:"mock"}]};
  expect(purchased(order,user,"book")).toBe(true);
  expect(purchased(order,user,"mock")).toBe(true);
  expect(purchased(order,user,"bundle")).toBe(false);
  expect(purchased(order,user,"kit")).toBe(false);
});
it("allows honest low ratings, rejects malformed reviews and strips extra fields",()=>{
  const input={kit:"kit",order:"ARK-2026-ABCDEFGH",rating:1,body:"Practice questions were repeated."};
  expect(reviewInput({...input,status:"published",buyer_id:"fake"})).toEqual(input);
  for(const override of [{rating:1.5},{rating:6},{rating:0},{body:"short"},{body:"x".repeat(501)},
    {body:"message user@example.org"},{body:"call 1234567890"},{kit:""},{order:"bad"}]){
    expect(reviewInput({...input,...override})).toBeUndefined();
  }
});
