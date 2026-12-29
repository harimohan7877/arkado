import {expect,it} from "vitest";
import {indexExams} from "../lib/admin-exam-index";
import {campaignSales} from "../lib/campaigns";
it("never guesses from the order title or ambiguous catalog IDs",()=>{
  const courses = [{id:"a",exam_id:"1"},{id:"a",exam_id:2},{id:"b",exam_id:2},{id:"c",exam_id:"3"}];
  const index=indexExams(courses,[{id:1,name:"CET"},{id:2,name:"SSC"},{id:"2",name:"UPSC"}]);
  expect(index.size).toBe(0);
});
it("counts an exam once per paid order across kits and bundles using only loaded IDs",()=>{
  const index=indexExams([{id:"a",exam_id:1},{id:"b",exam_id:1},{id:"c",exam_id:"2"}],
    [{id:"1",name:"CET"},{id:"2",name:"SSC"}]);
  const a={id:"a",title:"English"};
  const order={order_id:"X",amount:90,payment_status:"paid",exam_name:"Wrong",items:[a,
    {id:"bundle-x",title:"Pack",bundle_items:[a,{id:"b",title:"Math"},{id:"c",title:"Mock"}]}]};
  const rows=[order,order,{...order,order_id:"Y",items:[a]},{...order,order_id:"Z",payment_status:"pending"},
    {...order,order_id:"Q",items:[]}];
  expect(campaignSales(rows).topExams).toEqual([]);
  expect(campaignSales(rows,false,"","",index)).toMatchObject({paid:3,withExam:2,topExams:[
    ["1",{name:"CET",orders:2}],["2",{name:"SSC",orders:1}]]});
});
