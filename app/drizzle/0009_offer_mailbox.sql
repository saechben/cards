-- Paid checkouts may complete by webhook, after the login session has expired.
-- Carry only a pseudonymous offer key, never the address, on the pending order.
ALTER TABLE creator_orders ADD COLUMN offer_key TEXT;
--> statement-breakpoint
DROP TRIGGER creator_first_delivery;
--> statement-breakpoint
-- Both receipts are written atomically with delivery. A mailbox receipt is
-- only an offer limit, never an identity that can own or open an order.
CREATE TRIGGER creator_first_delivery AFTER UPDATE OF state ON creator_orders
WHEN NEW.state IN ('paid','free') AND NEW.service IN ('test','live')
 AND (NEW.owner LIKE 'google:%' OR NEW.owner LIKE 'email:%')
BEGIN
 INSERT OR IGNORE INTO creator_first_cards(service,owner)
 SELECT NEW.service,NEW.owner
 UNION ALL SELECT NEW.service,NEW.offer_key WHERE NEW.offer_key IS NOT NULL;
END;
