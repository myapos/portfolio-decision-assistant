-- Qualify broker-account identity by provider. The only existing adapter is the
-- deterministic mock provider, so existing rows can be migrated safely.
ALTER TABLE "PortfolioAccountOwnership" ADD COLUMN "provider" TEXT NOT NULL DEFAULT 'mock';
ALTER TABLE "PortfolioPosition" ADD COLUMN "provider" TEXT NOT NULL DEFAULT 'mock';
ALTER TABLE "PositionsFreshness" ADD COLUMN "provider" TEXT NOT NULL DEFAULT 'mock';

DROP INDEX "PortfolioAccountOwnership_providerAccountId_key";
DROP INDEX "PortfolioPosition_providerAccountId_providerInstrumentId_key";
DROP INDEX "PortfolioPosition_providerAccountId_idx";
ALTER TABLE "PositionsFreshness" DROP CONSTRAINT "PositionsFreshness_pkey";

CREATE UNIQUE INDEX "PortfolioAccountOwnership_provider_providerAccountId_key" ON "PortfolioAccountOwnership"("provider", "providerAccountId");
CREATE UNIQUE INDEX "PortfolioPosition_provider_providerAccountId_providerInstrumentId_key" ON "PortfolioPosition"("provider", "providerAccountId", "providerInstrumentId");
CREATE INDEX "PortfolioPosition_provider_providerAccountId_idx" ON "PortfolioPosition"("provider", "providerAccountId");
ALTER TABLE "PositionsFreshness" ADD CONSTRAINT "PositionsFreshness_pkey" PRIMARY KEY ("provider", "providerAccountId");

ALTER TABLE "PortfolioAccountOwnership" ALTER COLUMN "provider" DROP DEFAULT;
ALTER TABLE "PortfolioPosition" ALTER COLUMN "provider" DROP DEFAULT;
ALTER TABLE "PositionsFreshness" ALTER COLUMN "provider" DROP DEFAULT;
