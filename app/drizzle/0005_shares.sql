-- The decryption key exists only in the link and in the local draft.
CREATE TABLE creator_shares (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=36),
 owner TEXT NOT NULL,
 expires INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX creator_shares_expiry ON creator_shares(expires);
