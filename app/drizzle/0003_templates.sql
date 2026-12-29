-- The style itself is the key. No card, account, draft ID or content is stored.
CREATE TABLE creator_templates (
 theme TEXT NOT NULL CHECK(theme IN ('rose','sun','sea','pine')),
 lettering TEXT NOT NULL CHECK(lettering IN ('hand','serif','sans')),
 motion TEXT NOT NULL CHECK(motion IN ('auto','fade','still')),
 motif TEXT NOT NULL CHECK(motif IN ('route','botanical','waves','stars','celebration','heart','none')),
 cover TEXT NOT NULL CHECK(cover IN ('poster','split','print')),
 album TEXT NOT NULL CHECK(album IN ('story','stack','strip')),
 turn TEXT NOT NULL CHECK(turn IN ('slide','fade','flip','fold')),
 uses INTEGER NOT NULL CHECK(typeof(uses)='integer' AND uses > 0),
 touched INTEGER NOT NULL CHECK(typeof(touched)='integer' AND touched > 0),
 PRIMARY KEY(theme,lettering,motion,motif,cover,album,turn)
) WITHOUT ROWID;
--> statement-breakpoint
CREATE INDEX templates_recent ON creator_templates(touched DESC);
