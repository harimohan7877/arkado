# Optional Muse reports

Keep MUSE_READ_SCOPES unset to leave new reports off. For each approved scope add its name to the comma-separated Vercel Production variable and redeploy. Existing order-by-ID actions are independent. MUSE_DISABLED=1 disables token access AND alert sending after redeployment. Keep manual monitoring active if disabled.

Use the existing Bearer credential. Examples for GET on https://www.arkado.store

- /api/muse/operations?view=catalog&q=fireman&page=1 returns up to 25 public snapshot entries, possibly stale. Preview presence only describes the exam index, not verified paper coverage.
- /api/muse/operations?view=queue&page=1 returns paid pending-link IDs and acknowledgement flags. Recheck each ID using the existing pending-kit endpoint before action.
- /api/muse/operations?view=sales returns paid gross on orders created today IST, not settlement totals. Fails closed above 500 records.

Use on request only. No scheduled polling. Per-instance guard of 20 authorized report calls per minute. No new write privileges. Logs include scope and page only.

# Test order display

Run supabase-migrations/20261228_test_orders.sql before enabling archive actions. POST /api/admin/orders/test-archive is admin-session only. Send JSON with action archive or restore and ids of at most 25 merchant orders. Only unpaid pending/failed rows awaiting payment with no recorded gateway transaction may move. Archive never deletes payment history or stops recovery. Check changed and skipped counts. Restore with the same IDs. No archive flags are written to the legacy backup.
