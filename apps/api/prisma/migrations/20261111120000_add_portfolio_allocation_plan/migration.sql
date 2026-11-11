CREATE TABLE "PortfolioAllocationTarget" (
    "userId" TEXT NOT NULL,
    "assetClass" TEXT NOT NULL,
    "targetPercentage" DECIMAL(7,4) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PortfolioAllocationTarget_pkey" PRIMARY KEY ("userId", "assetClass")
);

CREATE TABLE "PortfolioInstrumentClassificationOverride" (
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "providerInstrumentId" TEXT NOT NULL,
    "assetClass" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PortfolioInstrumentClassificationOverride_pkey"
      PRIMARY KEY ("userId", "provider", "providerAccountId", "providerInstrumentId")
);

CREATE INDEX "PortfolioInstrumentClassificationOverride_userId_idx"
ON "PortfolioInstrumentClassificationOverride"("userId");

ALTER TABLE "PortfolioAllocationTarget"
ADD CONSTRAINT "PortfolioAllocationTarget_percentage_check"
CHECK ("targetPercentage" > 0 AND "targetPercentage" <= 100);

ALTER TABLE "PortfolioAllocationTarget"
ADD CONSTRAINT "PortfolioAllocationTarget_asset_class_check"
CHECK ("assetClass" IN ('stock', 'fund', 'bond', 'option', 'future', 'forex', 'crypto', 'cash', 'other'));

ALTER TABLE "PortfolioInstrumentClassificationOverride"
ADD CONSTRAINT "PortfolioInstrumentClassificationOverride_asset_class_check"
CHECK ("assetClass" IN ('stock', 'fund', 'bond', 'option', 'future', 'forex', 'crypto', 'other'));

ALTER TABLE "PortfolioAllocationTarget"
ADD CONSTRAINT "PortfolioAllocationTarget_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PortfolioInstrumentClassificationOverride"
ADD CONSTRAINT "PortfolioInstrumentClassificationOverride_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
