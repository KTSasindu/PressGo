-- Owners retire services that existing orders refer to instead of deleting them.
-- Every existing service stays bookable.
ALTER TABLE "Service" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;
