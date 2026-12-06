# Review and grading format

## Layout

Always in this order, kept short:

1. **Timing**: each split, breaks, total work time. For a refine round also the fix time.
2. **What actually hurt** (this moves the grade): bugs, wrong answers outside the examples, the slow part of the
   process (debugging without printing, misread spec), speed. Each item: what happened, the evidence (an input
   and the wrong vs right output, or the runtime), and the root cause in one line.
3. **Nits** (don't move the grade): one short list, at most about five lines.
4. **Grades** by area, as a table.
5. **For the next grade**: one to three concrete moves that would have raised the lowest grade. Nudges, not
   code: "try every other tree as B instead of an offset list; what does a tilted leg look like as `B - A`?"
   Give code only when the user asks or after they've tried.

## Areas

| Area | What it looks at |
|---|---|
| Correctness | Right answers on the real input and on inputs beyond the examples; the first submit counts. |
| Algorithm | Complexity fit for the input size; a shortcut is only good if it never drops a valid answer. |
| Representation | Does the chosen state model make the problem easy (index with `%` vs iterator, `Set<Point>` vs grid)? |
| Idioms | Uses the language well, without denser-is-better golf. |
| Readability | Names say what things are, one job per step, no leftover debug code. |
| Speed | Work time against a pace that includes reading the whole story and examples (the user reads it all). |

Grade scale A to F with + and -. Harsh means honest: a C is normal for a working but tangled first submit.
Missing tests are not a finding.

## Two grades

Record **first submit** and **after fix** separately, for example "C / A- after refactor". Never overwrite the
first grade with the fixed one.

## Example (Level 5, abridged)

> **Time:** 57m 49s of work (1m 34s before the break, 56m 15s after).
>
> **What actually hurt:** offsets only try the 8 compass directions times a length, so a leg like `(1, 2)` is
> never tried. All examples pass, but `.#../...#/#.../..#.` gives 0 instead of 4 and a full 4x4 grid 80
> instead of 96. Root cause: picked a representation that can't express tilted vectors (same as Day 3).
>
> **Nits:** `Triangle.equals` checks `other.b` twice; `.distinct()` on a Set; `offsets` rebuilt per tree.
>
> **For the next grade:** let B be any other tree; then `B - A` is every possible vector, tilted ones included.
