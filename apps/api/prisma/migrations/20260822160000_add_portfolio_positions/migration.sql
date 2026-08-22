CREATE TABLE "PortfolioPosition" (
    "id" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "providerInstrumentId" TEXT NOT NULL,
    "symbol" TEXT,
    "localSymbol" TEXT,
    "securityType" TEXT NOT NULL,
    "listingExchange" TEXT,
    "currency" TEXT NOT NULL,
    "quantity" DECIMAL(65,30) NOT NULL,
    "averageCost" DECIMAL(65,30),
    "averageCostProvenance" TEXT,
    "averageCostUnavailableReason" TEXT,
    "currentPrice" DECIMAL(65,30),
    "currentPriceProvenance" TEXT,
    "currentPriceUnavailableReason" TEXT,
    "marketValue" DECIMAL(65,30),
    "marketValueProvenance" TEXT,
    "marketValueUnavailableReason" TEXT,
    "unrealizedPnl" DECIMAL(65,30),
    "unrealizedPnlProvenance" TEXT,
    "unrealizedPnlUnavailableReason" TEXT,
    "realizedPnl" DECIMAL(65,30),
    "realizedPnlProvenance" TEXT,
    "realizedPnlUnavailableReason" TEXT,
    "providerObservedAt" TIMESTAMP(3),
    "retrievedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PortfolioPosition_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PositionsFreshness" (
    "providerAccountId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "lastSuccessfulAt" TIMESTAMP(3),
    "providerObservedAt" TIMESTAMP(3),
    "lastFailedAt" TIMESTAMP(3),
    "errorCode" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PositionsFreshness_pkey" PRIMARY KEY ("providerAccountId")
);

CREATE INDEX "PortfolioPosition_providerAccountId_idx"
ON "PortfolioPosition"("providerAccountId");

CREATE UNIQUE INDEX "PortfolioPosition_providerAccountId_providerInstrumentId_key"
ON "PortfolioPosition"("providerAccountId", "providerInstrumentId");
