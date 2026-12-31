-- Earlier Stripe sessions were all quoted at CHF 10.00. Keep the amount
-- on the order even when a newer deployment changes the storefront price.
ALTER TABLE creator_orders ADD COLUMN amount INTEGER NOT NULL DEFAULT 1000 CHECK (amount >= 0);
--> statement-breakpoint
ALTER TABLE creator_orders ADD COLUMN checkout_language TEXT NOT NULL DEFAULT 'en' CHECK (checkout_language IN ('en','de'));
--> statement-breakpoint
UPDATE creator_orders SET amount=0 WHERE state IN ('free','free_pending','demo');
