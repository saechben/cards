-- One row per generation. A fresh, never-reused id orders simultaneous edits.
-- Private media lives in R2, separate from the delivery and sample prefixes.
CREATE TABLE creator_previews (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 owner TEXT NOT NULL, service TEXT NOT NULL CHECK(service IN ('test','live')),
 draft TEXT NOT NULL, job TEXT NOT NULL, object_id TEXT NOT NULL UNIQUE,
 state TEXT NOT NULL CHECK(state IN ('pending','ready','retired')),
 title TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, expires INTEGER NOT NULL,
 UNIQUE(owner,service,draft,job)
);
--> statement-breakpoint
CREATE INDEX creator_preview_expiry ON creator_previews(expires);
--> statement-breakpoint
-- Only a successful save replaces earlier versions. An older in-flight edit
-- loses its right to publish, even if it finishes after the new version.
CREATE TRIGGER creator_preview_replaced AFTER UPDATE OF state ON creator_previews
WHEN NEW.state='ready'
BEGIN
 UPDATE creator_previews SET title='',state='retired',
  expires=CASE WHEN state='pending' THEN expires ELSE 0 END
 WHERE owner=NEW.owner AND service=NEW.service AND draft=NEW.draft AND id<NEW.id AND state!='retired';
END;
--> statement-breakpoint
ALTER TABLE creator_orders ADD COLUMN preview_id INTEGER;
--> statement-breakpoint
-- Settlement may happen without the browser. A cancelled checkout keeps
-- its preview. Deleting a delivered order cannot resurrect a private copy.
CREATE TRIGGER creator_preview_delivered AFTER UPDATE OF state ON creator_orders
WHEN NEW.preview_id IS NOT NULL AND NEW.state IN ('paid','free')
BEGIN
 UPDATE creator_previews SET title='',state='retired',expires=0
 WHERE id=NEW.preview_id AND owner=NEW.owner AND service=NEW.service AND state='ready';
END;
