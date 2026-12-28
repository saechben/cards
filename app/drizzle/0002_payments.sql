ALTER TABLE creator_orders ADD COLUMN title TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE creator_orders ADD COLUMN intent_digest TEXT;
--> statement-breakpoint
ALTER TABLE creator_orders ADD COLUMN purge_after INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE UNIQUE INDEX orders_intent ON creator_orders(service,intent_digest);
--> statement-breakpoint
CREATE INDEX orders_owner ON creator_orders(owner,created DESC);
--> statement-breakpoint
-- Stripe can deliver a refund before checkout.session.completed.
CREATE TABLE creator_refunds (
 service TEXT NOT NULL,
 intent_digest TEXT NOT NULL,
 received INTEGER NOT NULL,
 PRIMARY KEY (service,intent_digest)
);
