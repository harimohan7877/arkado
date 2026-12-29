import {expect,it} from "vitest";
import {publishError,publishWarnings} from "@/lib/publish-guard";

const kit={title:"SSC   CGL",language:"Hindi",exam_id:5001};
it("warns on incomplete resources but accepts preparation on demand",()=>{
 expect(publishError(kit)).toBeUndefined();
 expect(publishWarnings(kit,[])).toHaveLength(3);
 expect(publishWarnings({...kit,demo_html_mock_enabled:true},[],{cover:true,demo:true})).toHaveLength(2);
});
it("warns only on matching title, exam, paper and language",()=>{
 const duplicate={...kit,title:" ssc cgl ",exam_id:"5001"};
 expect(publishWarnings(kit,[duplicate])).toHaveLength(4);
 for (const change of [{exam_id:1},{language:"English"},{cbt_paper_code:"tier2"}])
  expect(publishWarnings(kit,[{...duplicate,...change}])).toHaveLength(3);
});
it("blocks accidental reuse of delivery files in public samples",()=>{
 const drive_url="https://drive.google.com/file/d/AbCd12/view";
 for(const sample_pdf_url of ["https://drive.google.com/open?id=AbCd12",drive_url+"?usp=sharing","https://drive.google.com/file/d/AbCd12/preview"])
  expect(publishError({...kit,drive_url,sample_pdf_url})).toMatch(/separate/);
 expect(publishError({...kit,drive_url,sample_pdf_url:drive_url.replace("AbCd12","AbCd13")})).toBeUndefined();
 for(const drive_url of ["http://other.example/file", "https://drive.google.com", "invalid"])
  expect(publishError({...kit,drive_url})).toMatch(/delivery/);
});
