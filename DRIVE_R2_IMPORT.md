# ARKADO Drive import

This is a bounded admin-only importer, not a publication or checkout route. It
does not change catalogue records or source files.

1. Create a dedicated Google service account with Drive API enabled. Give it
   Viewer access to the approved demo source only, not the Drive root or paid
   kits. Store the service account JSON as a sensitive Vercel variable named
   `ARKADO_DRIVE_IMPORT_SERVICE_ACCOUNT`. Never put it in Git, logs or chat.
2. Set `ARKADO_DRIVE_IMPORT_FOLDERS` to JSON with `pdf`, `html` and `logo`
   arrays of direct Drive folder IDs. An empty list disables that file kind.
   Do not use the category-logo folder for exam logos without a verified
   exam-to-file mapping. Existing R2 environment variables stay in Vercel.
3. From the authenticated admin origin, POST JSON to `/api/admin/drive-r2`.
   Example body: `{"mode":"check","items":[{"fileId":"DRIVE_FILE_ID","kind":"pdf"}]}`.
   Each call accepts at most two files. A check reads and validates but never
   uploads. The caller can enqueue these small requests in order and retry
   only failed items. Check representative PDF and HTML entries before copy.
4. Use `copy` for explicitly approved public assets. The destination is the
   configured public R2 bucket, so don't submit unpublished or paid content.
   Object keys are content-addressed; repeating unchanged inputs writes to
   the same key. HTML is stored as a download attachment for review; this
   route never serves it under the storefront origin. Validate learner
   access and review each official-paper/kit mapping before linking or
   enabling any hosted CBT. Keep checkout and order data out of this flow.

New demo files in the approved folders can be submitted to the same endpoint.
This change does not add a scheduled discovery job or auto-publish new files.

For legacy exam logos, `kind: "legacy-logo"` takes the numeric public exam ID
as `fileId`. The importer reads only the fixed legacy Supabase public JPG path
and writes the same object key in R2 if it doesn't already exist. This does not
need a Drive service account. Confirm the public R2 object before a separate
catalogue link switch. If the old source is down and R2 has no verified copy,
use the original image archive rather than an unrelated category badge.
