-- Generation orders hold only a draft reference, price and payment metadata.
-- Old post-preview orders have a NULL creation_draft and keep their original flow.
ALTER TABLE creator_orders ADD COLUMN creation_draft TEXT;
--> statement-breakpoint
ALTER TABLE creator_orders ADD COLUMN created_card INTEGER;
--> statement-breakpoint
-- Two tabs approving one draft must share one checkout, even with separate request IDs.
CREATE UNIQUE INDEX creator_creation_draft ON creator_orders(service,owner,creation_draft)
 WHERE creation_draft IS NOT NULL AND state IN ('pending','funded','free_ready','paid','free');
--> statement-breakpoint
CREATE INDEX creator_free_hold ON creator_orders(service,offer_key,expires) WHERE state='free_ready';
--> statement-breakpoint
-- One lifetime offer per verified account and mailbox. A failed generation
-- never reaches this transition, so no permanent claim is made on failure.
CREATE TRIGGER creator_first_generation AFTER UPDATE OF created_card ON creator_orders
 WHEN OLD.created_card IS NULL AND NEW.created_card IS NOT NULL AND NEW.creation_draft IS NOT NULL
BEGIN
 INSERT OR IGNORE INTO creator_first_cards(service,owner)
 SELECT NEW.service,NEW.owner
 UNION ALL SELECT NEW.service,NEW.offer_key WHERE NEW.offer_key IS NOT NULL;
END;
--> statement-breakpoint
-- The marker lives as long as an editable draft, even if an order is erased
-- or refunded. A missing grant must never turn a new card into a legacy card.
CREATE TRIGGER creator_generation_marker AFTER UPDATE OF created_card ON creator_orders
 WHEN NEW.creation_draft IS NOT NULL AND NEW.created_card IS NOT NULL
BEGIN
 INSERT INTO creator_budget(owner,draft,kind,calls,touched) VALUES
  (NEW.owner,NEW.creation_draft,'grant',1,NEW.created_card),
  (NEW.owner,NEW.creation_draft,'composed',1,NEW.created_card)
 ON CONFLICT(owner,draft,kind) DO UPDATE SET calls=1,touched=excluded.touched;
END;
