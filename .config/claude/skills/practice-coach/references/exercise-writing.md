# Writing a practice exercise

Every rule here comes from an exercise that cost the user time for the wrong reason.

1. **Solve it yourself first.** Write a brute-force reference in the scratchpad and compute every answer,
   including the `?` rows, before handing it out. Put the answers in `exercises/answers.md`.
2. **Define every unit that is counted.** If the answer is "after step N", say what a step is and how it
   differs from a leg or a turn. Don't introduce a new term ("round") in a follow-up explanation.
3. **Say whether runs are independent.** "Each program starts fresh at `S` facing north."
4. **Include a worked trace** of the smallest example: a numbered grid or a table of state per step.
5. **Make the examples break the tempting shortcut.** Ask "what's the lazy version, and does a visible example
   prove it wrong?" Level 5 said "any rotation" but only showed axis and diagonal legs, so an 8-direction
   offset list passed everything. A tilted example (`.#../...#/#.../..#.` = 4) would have caught it.
6. **One idea per level.** Each level adds one thing to the last one.
7. **State the rules of the exercise** (for example "no coordinates written out by hand") and what you'll look
   at in the review.
8. **Use the user's conventions**: `Point(row, col)`, rows as `/`-separated strings, row grows downward.

## Template

```
## Level N: <name>

**<Term>:** <definition>.

**Task:** <what to compute>. **The answer is <exact unit>.**

**Rule:** <constraint that forces the skill being trained>.

**Worked example** (<smallest grid>):
<numbered grid or state table>

| Input | Answer |
|---|---|
| ... | 4 |
| ... | ? |

Check the known rows with `require` and tell me the `?` answers.
```
