CREATE TABLE "PortfolioValuationPreference" (
    "userId" TEXT NOT NULL,
    "reportingCurrency" VARCHAR(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PortfolioValuationPreference_pkey" PRIMARY KEY ("userId"),
    CONSTRAINT "PortfolioValuationPreference_reportingCurrency_check"
      CHECK ("reportingCurrency" ~ '^[A-Z]{3}$')
);
