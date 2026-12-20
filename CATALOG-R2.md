# Arkado catalog snapshot pilot

Disabled by default. Keep production disabled until Preview passes. No migration.
The authoritative list still uses cached compact PostgREST pages. The deployment
contains the reviewed base (data/public-kits.json.gz). R2 stores one cumulative
compressed change set, catalog/public-kits-v1.delta.gz. A new ID adds a kit,
an existing ID replaces its metadata and a null entry removes it. Never use
this file to determine a checkout price, availability or delivery destination.

## Preview only

1. Use an isolated private R2 bucket (no public domain or r2.dev), separate
   from uploads and production. Grant a dedicated R2 token object read/write
   only on that bucket. Use the account's existing R2_ENDPOINT and set
   ARKADO_CATALOG_BUCKET, ARKADO_CATALOG_ACCESS_KEY_ID and
   ARKADO_CATALOG_SECRET_ACCESS_KEY in Preview as server-only variables.
   Set ARKADO_CATALOG_R2=1 only on the isolated deployment. Never put keys in Git.
2. Use an isolated test database and synthetic kits. Confirm stale If-Match
   writes fail before relying on conditional writes. Create a kit, change its
   metadata without changing title, disable, enable and delete. Check bulk save.
   Check that private fields are absent after decompression. Confirm search,
   product fallback and category cards after cache refresh. Simulate R2 denial.
3. Before enabling on production, compare the bundled base to a current
   authorized public export offline. Reconcile any missed changes first.
   Use a separate private production bucket and credentials. Never point
   Preview at production. Keep the base stable while this delta is in use.

## Failure and rollback

A successful admin DB mutation triggers a conditional read/modify/write.
The object is rewritten as a whole, not the database. The application caches
the merged snapshot for 60 seconds per worker. Route caching can last longer.
A failed read uses the last in-memory snapshot or bundled base. A failed
publish logs catalog_snapshot_publish_failed. The DB save still succeeds.
The next authenticated full GET /api/admin/courses captures the R2 ETag
before the existing paginated primary read. A complete inventory reconciles
active kits against the bundled catalog. No additional Supabase list query,
scheduled job or public write is needed. Picker and exam-link reads are excluded.
Unchanged patches skip PUT. A stale ETag defers to the next full inventory.
The repair also covers missed external edits. There is no durable queue.
No full inventory visits means no repair. A broken R2 object, invalid rows,
empty inventory or a drop of more than 10% in active count requires review.
Investigate catalog_snapshot_recovery_deferred and
catalog_snapshot_recovery_unavailable before replacing a snapshot manually.
Recovery invalidates local warm data and selected storefront routes.
Other workers may continue serving previous cached results until expiry.
Monitor object growth and rebase before 16 MB compressed or 128 MB decoded.
To roll back disable ARKADO_CATALOG_R2 and redeploy. Retain the object.
