# Answers (coach only, never show before the user answers)

All computed with a brute-force reference compiled with kotlinc on 2026-12-06.

## vector-walking.md

- L1 `R F4 L F1 L F6 L F2 R R F3 L F5` → **9** (ends at `(-2, -7)`)
- L2 `L F3 R F9 R F2 R F9` → **8**
- L3 N = 2026 → **44**, position `(-21, 23)`
- L3b n = 1..12 → `(0,1) (1,1) (1,0) (1,-1) (0,-1) (-1,-1) (-1,0) (-1,1) (-1,2) (0,2) (1,2) (2,2)`
- L5 `###/#.#/###` → **12**; `..#../...../#.#.#/...../..#..` → **8**; 4×4 full → **96**
  (an 8-direction offset list gives 80 and 0 on the tilted grid)
- L6 `###/###/###` → **6** (4 + 1 axis, 1 tilted); 4×4 full → **20**; 5×5 full → **50**.
  All-pairs on a 140×140 full grid: 19600² ≈ 3.8e8 pair checks, borderline on the JVM (seconds); anchoring
  `d` to `dr >= 0, dc > 0` cuts it to one count per square and removes the `/ 4`.
- L7 `F2 R F1 L F3`: N = 1_000_000_007 → **1200000008** (one pass = `(-5, 1)`, 200000001 passes + `F2 R`); N = 5_000_000_003 → **6000000003** (1e9 passes + `F2 R F1`, ends `(-5000000002, 1000000001)`);
  `F1 R F2`: N = 12 → **0**; N = 1_000_000_001 → **4** (4 passes return to the start facing up; 333333333
  passes ≡ 1 pass, then `F1 R`)

## kotlin-traps.md

1. `[3, 1, 2]`: `apply` returns the receiver, the sorted copy is thrown away. Use `sorted()` or `let`.
2. `3`: `fold` takes the lambda's result as the new accumulator; it doesn't add. Write `acc + x`.
3. `{b=1, a=2}`: the comparator says `a` and `c` are equal, so `c` replaces `a`'s value and one key is lost.
4. `after assert`: `assert` is off without `-ea`. Use `require`/`check`.
5. `-1 2`: `%` keeps the sign of the dividend; `mod` doesn't. Use `mod` for cyclic indices.
6. `m1 m2 20`: sequences are lazy, only as many elements as `first` needs are mapped.
7. `[2, 4, 6]`: `also` returns the receiver; the reversed list is thrown away.
8. `AB ab`: `let` returns the lambda's result, `also` the receiver.

## vector-walking.md, Level 8

Grid start `S` = absolute (4, 3). Checked: brute force vs cycle method agree for every N in 1..400 on all programs.
- `F2 R F5 R F1 L`: cycle starts at pass **2**, length **4** (pass 2 state (0,4) down = pass 6). N = 1e12 → **2**.
  Tail bug (index `passes % length` ignoring the start) gives N = 25 → 2 instead of 5.
- `F5 R F2 L F1 R`: cycle starts at pass **2**, length **8** (walls break the 4-pass pattern).
  N = 123_456_789_012 → **6**; N = 1e12 → **4**. N = 100: tail bug and Level 7's `% 4` both give 6 instead of 4.
