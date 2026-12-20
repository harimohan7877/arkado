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
Reconcile from a trusted export or re-save affected kits after recovery.
Concurrent writes of the same ID, out-of-order saves, external SQL imports
and changes while disabled require reconciliation. There is no durable queue.
Monitor object growth and rebase before 16 MB compressed or 128 MB decoded.
To roll back disable ARKADO_CATALOG_R2 and redeploy. Retain the object.
