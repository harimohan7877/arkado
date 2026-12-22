# Arkado payment recovery

Disabled until explicitly configured. The existing PhonePe webhook remains primary.
Never reuse the PhonePe password, admin cookie secret or catalog credentials.

## Staged rollout

1. Review the migration and verify that marketplace_orders has the documented unique merchant ID, UTC creation dates, items and created_at index. Check the plan before scheduling. Apply the migration separately with approval. It creates an isolated retry ledger and two service-only functions. No customer order backfill is required.
2. Start with a read-only candidate count in SQL Editor as the owner.

```sql
select task, count(*) from public.arkado_recovery_batch(true) group by task;
```

3. Set a dedicated high-entropy random server secret as ARKADO_RECOVERY_SECRET on Vercel Production and RECOVERY_SECRET in this Cloudflare Worker only. Set ARKADO_RECOVERY_MODE to dry-run on Production, redeploy and verify an authenticated POST to /api/internal/payment-recovery returns counts. Do not run the scheduled Worker in dry-run. Never put secrets in command arguments, logs or URLs.
4. With approval, enable live mode on Vercel Production and deploy this dedicated scheduled Worker. Only the production domain is targeted. Check the first runs and the next real order. Check SMTP acceptance separately from inbox delivery. Monitor Cloudflare Worker failures and Vercel payment_recovery_attention and payment_recovery_unavailable logs. A broken scheduler or SMTP outage cannot reliably report itself by email.
5. Rollback by disabling the Worker trigger and disabling ARKADO_RECOVERY_MODE with redeploy. Retain the ledger. Never reset an ambiguous processing state without checking sent mail.

## Bounds

The schedule targets 288 calls per day. The job reserves at most four recent orders per run. Automatic checks begin after five minutes, with ten and twenty minutes between checks. An interrupted run counts as an attempt. Pending orders are reviewed after three checks and a further ten minutes. Paid processing or pending_link orders get admin review only, starting at order age 15 minutes subject to any existing cooldown. Age is measured from checkout creation. Successful alert acknowledgement stops further alerts. A failed acknowledgement may produce a second alert. Unresolved orders older than 24 hours require manual review. Ledger rows expire after seven days past their last deadline. Only the existing fulfillment path sends kit links. Normal delivery can still incur existing backup and kit lookups. Monitor real egress after activation.
