-- Custom migration: forced password change flag for temporary passwords.
-- Rollback plan (manual, privileged DBA only):
--   ALTER TABLE "users" DROP COLUMN IF EXISTS "must_change_password";

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "must_change_password" boolean NOT NULL DEFAULT false;
