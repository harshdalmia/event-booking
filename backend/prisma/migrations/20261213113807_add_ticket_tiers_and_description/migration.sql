-- Event descriptions
ALTER TABLE "Event" ADD COLUMN "description" TEXT;

-- Ticket tiers
CREATE TABLE "TicketTier" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "price" DECIMAL(10,2) NOT NULL,
    "seatsAvailable" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketTier_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TicketTier_eventId_idx" ON "TicketTier"("eventId");
CREATE UNIQUE INDEX "TicketTier_eventId_name_key" ON "TicketTier"("eventId", "name");
ALTER TABLE "TicketTier" ADD CONSTRAINT "TicketTier_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Every existing event gets one "General" tier with its current price and seats.
INSERT INTO "TicketTier" ("id", "eventId", "name", "price", "seatsAvailable", "sortOrder")
SELECT gen_random_uuid()::text, "id", 'General', "ticketPrice", "seatsAvailable", 0
FROM "Event";

-- Existing bookings point at their event's General tier; then the column becomes required.
ALTER TABLE "Booking" ADD COLUMN "tierId" TEXT;

UPDATE "Booking" AS b
SET "tierId" = t."id"
FROM "TicketTier" AS t
WHERE t."eventId" = b."eventId";

ALTER TABLE "Booking" ALTER COLUMN "tierId" SET NOT NULL;

CREATE INDEX "Booking_tierId_idx" ON "Booking"("tierId");
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_tierId_fkey" FOREIGN KEY ("tierId") REFERENCES "TicketTier"("id") ON DELETE CASCADE ON UPDATE CASCADE;
