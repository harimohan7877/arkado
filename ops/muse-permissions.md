## Muse permissions rollout

1. Apply supabase-migrations/20261229_muse_access.sql before enabling MUSE_ACCESS_MANAGED=1. Revision 1 permits only the existing order API. The service role can read and append revisions. Existing deployments with management off retain environment-only permissions and cannot submit drafts.
2. Set the environment ceiling for permitted reports in MUSE_READ_SCOPES (comma-separated catalog,queue,sales). Only set MUSE_DRAFTS_ENABLED=1 after the draft migration. Redeploy with MUSE_ACCESS_MANAGED=1. Authorization reads one policy row per authenticated eligible Muse request. A missing or unreadable policy denies access.
3. In Admin → Security → AI assistant, select View permissions. Save only the scopes needed. A stale edit must reload before retry. Each successful save creates a new revision.
4. Stop Muse API blocks future authorization checks. Requests already authorized can finish. Alerts, customer checkout and payment recovery continue. While paused, monitor pending kits manually. Existing pending-kit alerts can include customer contact details. To disable those alerts too, deploy with MUSE_DISABLED=1.
5. Review the latest revision before Save and resume. Turning off managed mode restores environment-only behavior, including existing orders access. Do not disable managed mode during a suspension without also setting MUSE_DISABLED=1.

### Read-only smoke test after deploying

Use the existing Muse connector's Bearer credential. Do not post secrets or customer details into chat. Check GET /api/muse/operations?view=catalog&q=fireman&page=1, GET /api/muse/operations?view=queue&page=1, GET /api/muse/operations?view=sales. Expect HTTP 200 for enabled reports. Queue may be empty. Sales are paid orders created today IST, not settlements. Missing token should return 401 and blocked scopes 403. Do not call delivery or acknowledgement for a smoke test.

### Drafts only after separate enablement

POST /api/muse/drafts with Content-Type application/json and the same Bearer header. Use a known exam ID. Example for validation only:

```json
{"action":"preview","examId":"5001","slug":"ssc-cgl-example-preview","title":"SSC CGL Example Preview","summary":"Example for the validation check only."}
```

Use action save only for actual proposals. A draft has no payment links, public listing, price or file upload. A repeated identical save returns Already saved. On conflict review the existing draft. Admin → Security lists draft proposals. Confirm current catalog state before creating a kit separately. The service role has no update/delete privileges on the two new tables.
