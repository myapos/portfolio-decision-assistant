ALTER TABLE "PortfolioPosition"
ADD CONSTRAINT "PortfolioPosition_securityType_check"
CHECK ("securityType" IN ('stock', 'fund', 'bond', 'option', 'future', 'forex', 'crypto', 'cash', 'unknown')),
ADD CONSTRAINT "PortfolioPosition_currency_check"
CHECK ("currency" ~ '^[A-Z]{3}$'),
ADD CONSTRAINT "PortfolioPosition_averageCost_check"
CHECK (
  ("averageCost" IS NOT NULL AND "averageCostProvenance" IN ('broker-reported', 'derived', 'externally-sourced') AND "averageCostUnavailableReason" IS NULL)
  OR
  ("averageCost" IS NULL AND "averageCostProvenance" IS NULL AND "averageCostUnavailableReason" IN ('not-reported', 'not-applicable', 'insufficient-data'))
),
ADD CONSTRAINT "PortfolioPosition_currentPrice_check"
CHECK (
  ("currentPrice" IS NOT NULL AND "currentPriceProvenance" IN ('broker-reported', 'derived', 'externally-sourced') AND "currentPriceUnavailableReason" IS NULL)
  OR
  ("currentPrice" IS NULL AND "currentPriceProvenance" IS NULL AND "currentPriceUnavailableReason" IN ('not-reported', 'not-applicable', 'insufficient-data'))
),
ADD CONSTRAINT "PortfolioPosition_marketValue_check"
CHECK (
  ("marketValue" IS NOT NULL AND "marketValueProvenance" IN ('broker-reported', 'derived', 'externally-sourced') AND "marketValueUnavailableReason" IS NULL)
  OR
  ("marketValue" IS NULL AND "marketValueProvenance" IS NULL AND "marketValueUnavailableReason" IN ('not-reported', 'not-applicable', 'insufficient-data'))
),
ADD CONSTRAINT "PortfolioPosition_unrealizedPnl_check"
CHECK (
  ("unrealizedPnl" IS NOT NULL AND "unrealizedPnlProvenance" IN ('broker-reported', 'derived', 'externally-sourced') AND "unrealizedPnlUnavailableReason" IS NULL)
  OR
  ("unrealizedPnl" IS NULL AND "unrealizedPnlProvenance" IS NULL AND "unrealizedPnlUnavailableReason" IN ('not-reported', 'not-applicable', 'insufficient-data'))
),
ADD CONSTRAINT "PortfolioPosition_realizedPnl_check"
CHECK (
  ("realizedPnl" IS NOT NULL AND "realizedPnlProvenance" IN ('broker-reported', 'derived', 'externally-sourced') AND "realizedPnlUnavailableReason" IS NULL)
  OR
  ("realizedPnl" IS NULL AND "realizedPnlProvenance" IS NULL AND "realizedPnlUnavailableReason" IN ('not-reported', 'not-applicable', 'insufficient-data'))
);
ALTER TABLE "PositionsFreshness"
ADD CONSTRAINT "PositionsFreshness_state_check"
CHECK (
  ("status" = 'current' AND "lastSuccessfulAt" IS NOT NULL AND "lastFailedAt" IS NULL AND "errorCode" IS NULL)
  OR
  ("status" = 'failed' AND "lastFailedAt" IS NOT NULL AND "errorCode" IS NOT NULL)
);
