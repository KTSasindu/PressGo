ALTER TABLE "OrderItem" ADD COLUMN "serviceSnapshot" JSONB;

UPDATE "OrderItem" AS item
SET "serviceSnapshot" = jsonb_build_object(
  'name', service.name,
  'description', service.description,
  'unitType', service."unitType",
  'estimatedTime', service."estimatedTime"
)
FROM "Service" AS service
WHERE service.id = item."serviceId" AND item."serviceSnapshot" IS NULL;
