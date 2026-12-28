CREATE TABLE creator_budget (
 owner TEXT NOT NULL, draft TEXT NOT NULL, kind TEXT NOT NULL,
 calls INTEGER NOT NULL, touched INTEGER NOT NULL,
 PRIMARY KEY (owner,draft,kind)
);
--> statement-breakpoint
CREATE TABLE creator_orders (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, digest TEXT NOT NULL,
 checkout TEXT UNIQUE, state TEXT NOT NULL, token TEXT UNIQUE, expires INTEGER NOT NULL,
 service TEXT NOT NULL, created INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX orders_expiration ON creator_orders(expires);
