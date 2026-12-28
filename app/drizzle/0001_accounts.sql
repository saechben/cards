-- Only one-time login challenges and active browser sessions contain login data.
CREATE TABLE login_challenges (
 state_hash TEXT PRIMARY KEY NOT NULL,
 challenge TEXT NOT NULL,
 nonce TEXT NOT NULL,
 return_to TEXT NOT NULL,
 expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX login_expiration ON login_challenges(expires);
--> statement-breakpoint
CREATE TABLE customer_sessions (
 token_hash TEXT PRIMARY KEY NOT NULL,
 owner TEXT NOT NULL,
 email TEXT NOT NULL,
 name TEXT NOT NULL,
 expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX session_expiration ON customer_sessions(expires);
