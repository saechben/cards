-- Keep only the account's pseudonymous Google ID and checkout environment.
-- Deleting the hosted card or expiring a session must not reset the offer.
CREATE TABLE creator_first_cards (
 service TEXT NOT NULL,
 owner TEXT NOT NULL,
 PRIMARY KEY (service,owner)
) WITHOUT ROWID;
--> statement-breakpoint
INSERT OR IGNORE INTO creator_first_cards(service,owner)
 SELECT service,owner FROM creator_orders
 WHERE state IN ('paid','refunded') AND service IN ('test','live') AND owner LIKE 'google:%';
--> statement-breakpoint
-- Recording the first delivery and releasing its token are one SQLite write.
-- A later Stripe payment still succeeds when a receipt already exists.
CREATE TRIGGER creator_first_delivery AFTER UPDATE OF state ON creator_orders
WHEN NEW.state IN ('paid','free') AND NEW.service IN ('test','live') AND NEW.owner LIKE 'google:%'
BEGIN
 INSERT OR IGNORE INTO creator_first_cards(service,owner) VALUES(NEW.service,NEW.owner);
END;
