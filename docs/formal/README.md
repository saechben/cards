# Two tabs editing a card

[DraftTabs.tla](DraftTabs.tla) models one existing card shared by two tabs
in the same browser profile. It follows the draft operations in
[walk.js](../../app/public/make/walk.js). Each tab starts with a copy of
the card and its revision. One optional photo represents removable content.

| Action | Corresponding operation |
| --- | --- |
| RemovePhoto | A local edit before autosave |
| Save | A write from autosave, Save & exit, or a late response |
| Forget | A deletion from a tab’s saved cards list |
| Reload | Read the latest version and discard the tab’s unsaved changes |

Each completed write compares the expected revision with the stored summary
inside the same IndexedDB transaction that writes the card and summary.
A rejected write leaves storage alone. The model uses increasing positive
revision numbers in place of fresh version IDs. Zero represents deletion.

## Run

With the TLA+ tools JAR available, run these from this directory. The
checked-in configuration bounds the model at six revisions.

```sh
java -cp "$TLA_JAR" tla2sany.SANY DraftTabs.tla
java -cp "$TLA_JAR" tlc2.TLC -workers 1 -metadir "$(mktemp -d)" DraftTabs.tla
```

With the guard enabled TLC 2.19 explored 257 distinct states at six revisions
and 2,539 at twenty. Neither run found an invariant violation. The three
invariants check that a committed removal stays removed, a deleted draft
stays absent, and a stale save or delete never commits. To reproduce the
old behavior, set `GuardWrites = FALSE` in a temporary copy of the config
and check each invariant separately using `-config`. In the shortest photo
trace, tab A removes the photo and saves. Tab B saves its older copy, which
restores the photo. The deletion trace only needs a delete and a stale save.

The model assumes serialized readwrite transactions, both tabs running the
same version, no deliberate re-addition of the photo and no reuse of a
deleted draft ID. It abstracts the active-card pointer, new cards, browser
shutdown, network delivery and UI timing. This is a bounded safety check.
The browser handler tests in [walk-failure.test.js](../../app/worker/walk-failure.test.js)
exercise real save, retry, upload and navigation code separately.
