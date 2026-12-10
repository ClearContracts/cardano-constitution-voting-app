-- Shared rate-limit buckets (one row per key) and an index so expired
-- single-use challenges can be deleted without a sequential scan.

-- CreateTable
CREATE TABLE "rate_limit" (
    "bucket" VARCHAR(255) NOT NULL,
    "count" INTEGER NOT NULL,
    "window_start" BIGINT NOT NULL,
    "window_ms" INTEGER NOT NULL,

    CONSTRAINT "rate_limit_pkey" PRIMARY KEY ("bucket")
);

-- CreateIndex
CREATE INDEX "rate_limit_window_start_idx" ON "rate_limit"("window_start");

-- CreateIndex
CREATE INDEX "challenge_expire_time_idx" ON "challenge"("expire_time");
