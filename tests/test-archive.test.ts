import {it,expect} from "vitest";
import {archivedTest,archiveRequest} from "@/lib/test-archive";
it("never hides late payment or a delivery",()=>{
 const row={test_archived_at:"today",payment_status:"pending",delivery_status:"pending"};
 expect(archivedTest(row)).toBe(true);
 for(const change of [{payment_status:"paid"},{delivery_status:"delivered"},{delivery_status:"processing"},{razorpay_payment_id:"txn"},{test_archived_at:null}])
 expect(archivedTest({...row,...change})).toBe(false);
});
it("only accepts bounded explicit test selections",()=>{
 const ids=["ARK-2026-ABCDEFGH"];
 expect(archiveRequest({action:"restore",ids})).toBeTruthy();
 for(const edit of [{action:"delete"},{ids:[]},{ids:[...ids,...ids]},{ids:["bad"]},{payment_status:"paid"}])
 expect(archiveRequest({action:"archive",ids,...edit})).toBeUndefined();
});
