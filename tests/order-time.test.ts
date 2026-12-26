import {it,expect} from "vitest";
import {orderInstant} from "../lib/order-time";
it("treats UTC database timestamps without offset as UTC and preserves explicit offsets",()=>{
  for(const value of ["2026-12-26T04:46:26.319371","2026-12-26T04:46:26","2026-12-26 04:46:26.000","2026-12-26T04:46:26Z","2026-12-26T10:16:26+05:30"]){
    expect(new Date(orderInstant(value)).toLocaleTimeString("en-GB",{timeZone:"Asia/Kolkata"})).toBe("10:16:26");
  }
});
