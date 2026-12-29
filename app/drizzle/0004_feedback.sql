-- The random submission ID is independent of every card and account.
CREATE TABLE creator_feedback (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=36),
 rating TEXT NOT NULL CHECK(rating IN ('yes','almost','no')),
 comment TEXT CHECK(length(comment)<=500),
 language TEXT NOT NULL CHECK(language IN ('en','de')),
 created_at INTEGER NOT NULL
) WITHOUT ROWID;
