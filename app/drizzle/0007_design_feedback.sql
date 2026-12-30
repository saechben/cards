-- Historical submissions keep NULL dimensions. No backfill or cross-user joins.
ALTER TABLE creator_feedback ADD COLUMN edition TEXT CHECK(edition IN ('html-1','scene-1','paper-1'));
ALTER TABLE creator_feedback ADD COLUMN stage TEXT CHECK(stage IN ('first','edited'));
ALTER TABLE creator_feedback ADD COLUMN interaction TEXT CHECK(interaction IN ('fold','sequence','reveal','other'));
ALTER TABLE creator_feedback ADD COLUMN reason TEXT CHECK(reason IN ('personal','words','visuals','motion','photos','ease'));

-- The evaluation tool reads only this projection. No comments or identifiers.
CREATE VIEW creator_design_summary AS
SELECT edition,stage,interaction,coalesce(reason,'unspecified') AS reason,rating,count(*) AS votes
FROM creator_feedback
WHERE edition IS NOT NULL AND stage IS NOT NULL AND interaction IS NOT NULL
GROUP BY edition,stage,interaction,reason,rating;
