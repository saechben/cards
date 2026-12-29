----------------------------- MODULE DraftTabs -----------------------------
EXTENDS Naturals

\* Two tabs opened the same existing card. A photo is optional in this
\* draft. No one explicitly adds it back during this check.
CONSTANTS MaxRevision, GuardWrites
Tabs == {"A", "B"}
VARIABLES disk, local, removed, deleted, lostUpdate
vars == <<disk, local, removed, deleted, lostUpdate>>
Record == [rev : 0..MaxRevision, photo : BOOLEAN]
Missing == [rev |-> 0, photo |-> FALSE]

Init ==
  /\ disk = [rev |-> 1, photo |-> TRUE]
  /\ local = [t \in Tabs |-> disk]
  /\ removed = FALSE /\ deleted = FALSE /\ lostUpdate = FALSE

\* Removing a photo updates the screen before the browser commits the change.
RemovePhoto(t) ==
  /\ local[t].photo
  /\ local' = [local EXCEPT ![t].photo = FALSE]
  /\ UNCHANGED <<disk, removed, deleted, lostUpdate>>

\* save() and forget use one IndexedDB readwrite transaction per commit.
\* The tab compares the revision it loaded to the current summary.
\* A rejected transaction or storage failure leaves disk unchanged.
Allowed(t) == ~GuardWrites \/ local[t].rev = disk.rev

Save(t) ==
  /\ local[t].rev # 0 /\ disk.rev < MaxRevision /\ Allowed(t)
  /\ disk' = [rev |-> disk.rev + 1, photo |-> local[t].photo]
  /\ local' = [local EXCEPT ![t] = disk']
  /\ removed' = (removed \/ ~disk'.photo)
  /\ lostUpdate' = (lostUpdate \/ (local[t].rev # disk.rev))
  /\ UNCHANGED deleted

\* The delete button acts on the revision in the saved-cards list.
Forget(t) ==
  /\ local[t].rev # 0 /\ disk.rev # 0 /\ Allowed(t)
  /\ disk' = Missing
  /\ local' = [local EXCEPT ![t] = Missing]
  /\ deleted' = TRUE
  /\ lostUpdate' = (lostUpdate \/ (local[t].rev # disk.rev))
  /\ UNCHANGED removed

Reload(t) ==
  /\ local' = [local EXCEPT ![t] = disk]
  /\ UNCHANGED <<disk, removed, deleted, lostUpdate>>

Next == \E t \in Tabs : RemovePhoto(t) \/ Save(t) \/ Forget(t) \/ Reload(t)
Spec == Init /\ [][Next]_vars

TypeOK ==
  /\ disk \in Record /\ local \in [Tabs -> Record]
  /\ removed \in BOOLEAN /\ deleted \in BOOLEAN /\ lostUpdate \in BOOLEAN
NoPhotoReturn == removed => ~disk.photo
NoResurrection == deleted => disk = Missing
NoStaleCommit == ~lostUpdate
=============================================================================
