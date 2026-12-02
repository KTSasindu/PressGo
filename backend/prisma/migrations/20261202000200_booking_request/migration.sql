ALTER TABLE "Order" ADD COLUMN "requestId" VARCHAR(32);
CREATE UNIQUE INDEX "Order_customerId_requestId_key" ON "Order"("customerId", "requestId");
