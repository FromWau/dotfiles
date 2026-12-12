---
name: sdd-addon
description: The owner's additions to superpowers:subagent-driven-development (SDD), which override its defaults. Load it together with SDD every time SDD runs, and whenever a plan is executed by implementer and reviewer subagents, a run reaches its final whole-branch review, or the user says "SDD", "subagent-driven", "implement the plan with subagents", "fix waves", "keep looping until clean". It replaces SDD's single final fix wave with a loop of waves (deslop, code review, fix) that repeats until nothing big is found, with check-ins with the owner after wave 10 and every 5 waves after, and says how a long run asks the owner without ever stopping.
---

# SDD addon

superpowers:subagent-driven-development is not the owner's skill, so their changes to it live here. Where this
file and SDD disagree, this file wins. Everything SDD says that this file does not touch still holds: the ledger,
task briefs, per-task reviews, rulings recorded as `Ruling: <what> — <why> — <cost if wrong>`.

## The finish loop replaces SDD's single fix wave

SDD ends with one final review, one fix wave, one re-review, and parks whatever is left. That leaves real defects
with nowhere to go: a fix can introduce a new bug that the re-review finds and nothing fixes. Instead, once every
task is complete, run waves until the branch is clean:

1. **Deslop** the branch: one agent runs the `deslop` skill over the diff from the plan's base to HEAD, file by
   file, docs and build files included, applies clear fixes, keeps the gate green, and reports what it changed and
   what it left alone.
2. **Code review** the whole branch: one agent on the most capable model reviews the same range after the deslop,
   looking for cross-task seams (two tasks' code disagreeing, a rule implemented twice, docs against code), and
   triages the ledger's deferred minors into "fix now" and "can wait".
3. **Fix** the findings: one fixer agent per wave with the complete list, never one per finding. Bug findings
   follow the `bug-proofing` skill (a test seen failing first). The fixer runs the full gate.
4. **Back to 1.** A wave whose review finds no Critical or Important finding, no bug and no surface problem (public
   API, docs that users read, behaviour a user meets) ends the loop. Minor findings alone do not keep it going: they
   go to the ledger, and the ones worth keeping go to the project's tracker.

Number the waves in the ledger (`Wave N: deslop <commits>, review <verdict>, fix <commits>`), so a resumed run
knows where it stands.

### Check in with the owner

A loop that keeps finding things may be chasing its own tail, so the owner decides whether it goes on:

- after wave 10, ask whether to continue;
- then again after every 5 more waves (15, 20, ...).

Ask without stopping the run (next section) and keep looping while the question is open; stop at the next wave
boundary only if the owner says stop.

## Asking the owner never stops the run

An SDD run takes hours and the owner is often away. A run that ends its turn to wait for an answer wastes the whole
wait. So:

- Decide what SDD lets you decide, and ledger it as a ruling.
- Put what truly needs the owner (a choice the spec does not settle, a check-in above, a ruling the owner should
  review) on the live page of the `browser-ask` skill: one URL for the whole run, questions pushed as they come,
  each answer applied as it arrives.
- Keep working on everything that does not depend on the open question.

## Parallel implementers

SDD runs one implementer at a time. When the owner asks for parallelism, independent tasks may run at the same time,
each in its own git worktree on its own branch, merged by the controller. Limit the count to what the machine's
memory holds (a Kotlin/Gradle build needs about 9 GB), tell each implementer which files the other one owns, and run
the full gate after each merge.
