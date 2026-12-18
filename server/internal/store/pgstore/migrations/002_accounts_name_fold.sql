-- Case/accent-folded account name for GET /api/admin/accounts (computed by the app, see textnorm).
-- Existing rows get '' here and are filled in by pgstore.backfillNameFold at startup.
ALTER TABLE accounts ADD COLUMN name_fold text NOT NULL DEFAULT '';
CREATE INDEX accounts_name_fold_idx ON accounts (name_fold COLLATE "C", id COLLATE "C");
