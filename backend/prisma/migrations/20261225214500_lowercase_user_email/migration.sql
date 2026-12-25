-- One mailbox is one account: user emails are stored in lower case only.
-- A single DO block, so everything below is applied or nothing is. Accounts that differ only by
-- case are never merged or deleted: the migration stops and a person decides (see backend/README.md,
-- "User emails and letter case").
DO $$
DECLARE
  conflicts integer;
BEGIN
  -- No account may appear between the check and the constraint.
  LOCK TABLE "User" IN ACCESS EXCLUSIVE MODE;

  SELECT count(*) INTO conflicts
  FROM (SELECT 1 FROM "User" GROUP BY lower("email") HAVING count(*) > 1) AS duplicates;

  IF conflicts > 0 THEN
    RAISE EXCEPTION '% email address(es) belong to several users that differ only by letter case. Nothing was changed: resolve them by hand, then run the migration again', conflicts;
  END IF;

  UPDATE "User" SET "email" = lower("email") WHERE "email" <> lower("email");

  -- The unique index "User_email_key" stays: together they make the email unique in any case.
  ALTER TABLE "User" ADD CONSTRAINT "User_email_lowercase" CHECK ("email" = lower("email"));
END
$$;
