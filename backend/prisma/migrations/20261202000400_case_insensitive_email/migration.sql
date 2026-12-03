-- Treat emails case-insensitively: Kasun@Gmail.com and kasun@gmail.com are one account.
-- If two existing accounts differ only by letter case, the ALTER below fails and nothing changes.
-- Find them first with:
--   SELECT lower(email), array_agg(id) FROM "User" GROUP BY lower(email) HAVING count(*) > 1;
CREATE EXTENSION IF NOT EXISTS citext;

ALTER TABLE "User" ALTER COLUMN "email" SET DATA TYPE CITEXT;
