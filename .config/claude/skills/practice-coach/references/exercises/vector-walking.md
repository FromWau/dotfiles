# Exercise set: vector walking (Kotlin, grids)

Trains: directions vs positions, turns with `left()`/`right()`, row/col tables, tilted vectors. Answers for the
`?` rows are in `answers.md`; don't show them.

**Rules for all levels:** only `Point(row, col)` with `plus`, `minus`, `times(k)`, `left()` and `right()`. No
coordinates written out by hand: every position comes from `pos + dir`, a turn, or a scaled direction.
**Convention:** row grows downward, `Up = (-1, 0)`, `Right = (0, 1)`. Rows of a grid are written separated by `/`.

## Status

| Level | Topic | State |
|---|---|---|
| 0 | `left()` / `right()` on paper | done |
| 1 | robot walk | done |
| 2 | walk with walls | done |
| 3 | spiral | done |
| 3b | spiral, every step checked | **open** (short) |
| 4 | 8 neighbours | done |
| 5 | right isosceles triangles | done, after a fix for tilted legs |
| 6 | squares at any rotation | **open** |
| 7 | repeating program, huge N | **open** |

Progress and times live in the project memory, this table is only what exists.

---

## Level 0: turns
Does `rotated() = Point(-col, row)` turn left or right in this convention? Check on paper with `Up`, then write
`left()` and `right()`.

## Level 1: robot walk
Start at `(0, 0)` facing up. `Fn` moves n steps forward, `L`/`R` turn 90°. Answer: Manhattan distance from the
start (`|row| + |col|`).

| Program | Answer |
|---|---|
| `F2 R F3` | 5 |
| `F3 R F2 R F5 L F1 L L F4` | 3 |
| `R F4 L F1 L F6 L F2 R R F3 L F5` | ? |

## Level 2: walk with walls
Same commands on this grid. **Each program starts fresh** at `S` facing up. A step into `#` or off the grid
doesn't happen: you stay put and the remaining steps of that command are still tried. Answer: number of distinct
cells visited, including `S`.

```
.........
...#.....
.........
.#....#..
.........
....S....
.........
```

| Program | Answer |
|---|---|
| `F2` | 3 |
| `F9` | 6 |
| `F2 R F9 R F9 R F9 R F9` | 18 |
| `L F3 R F9 R F2 R F9` | ? |

## Level 3: spiral
Start at `(0, 0)` facing right. A **step** moves one cell. A **leg** is a straight run of steps; after each leg
turn right. Leg lengths are 1, 1, 2, 2, 3, 3, 4, 4, ... Where are you after step N?

| N | Position |
|---|---|
| 1 | `(0, 1)` |
| 2 | `(1, 1)` |
| 9 | `(-1, 2)` |
| 25 | `(-2, 3)` |
| 2026 | ? (Manhattan distance) |

## Level 3b: spiral, every step
Write `spiral(n)` returning the position after step n and pin it with a `require` for **every** n from 1 to 12,
filling in the table by hand from a drawing first. The point is drawing the walk on squared paper before coding
and catching an off-by-one at a leg boundary.

| n | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| position | `(0,1)` | `(1,1)` | ? | ? | ? | ? | ? | ? | `(-1,2)` | ? | ? | ? |

## Level 4: 8 neighbours
A **neighbour** is one of the 8 cells around a cell, diagonals included; cells off the grid aren't trees. Build
the 8 directions with code (`-1..1` × `-1..1` without `(0, 0)`). Answer: number of trees with exactly 2 or 3
tree neighbours.

| Grid | Answer |
|---|---|
| `##./##./...` | 4 |
| `.#./###/.#.` | 4 |
| `#.#.#/.###./##.##/.###./#.#.#` | 4 |

## Level 5: right isosceles triangles
Three trees `A, B, C`, right angle at `A`, `|AB| = |AC|`, at **any** rotation, so legs like `(1, 2)` count too.
Given `A` and `B`, `C = A + (B - A).left()`. Checking only `left()` counts each triangle once.

| Grid | Answer |
|---|---|
| `##/#.` | 1 |
| `#.#/.../#.#` | 4 |
| `.#../...#/#.../..#.` (tilted legs) | 4 |
| `###/#.#/###` | ? |
| `..#../...../#.#.#/...../..#..` | ? |
| `####/####/####/####` | ? |

## Level 6: squares at any rotation
Count the squares whose 4 corners are all trees, at any rotation, **each square once**. Use a side vector:
from corner `A` with side `d = B - A`, the other two corners are `B + d.left()` and `A + d.left()`. Think about
how many times each square is found if you loop over all ordered pairs, and divide or restrict accordingly.

Worked example, `.#./#.#/.#.`:

```
. # .      pair A = (0,1), B = (1,0):  d = B - A = (1, -1),  d.left() = (1, 1)
# . #      B + d.left() = (2,1) tree,  A + d.left() = (1,2) tree   → square
. # .
           pair A = (1,0), B = (0,1):  d = (-1, 1),  d.left() = (-1, -1)
           B + d.left() = (-1,0) not a tree → nothing (the square lies on the other side)
answer: 1
```

| Grid | Answer |
|---|---|
| `##/##` | 1 |
| `.#./#.#/.#.` | 1 |
| `.#../...#/#.../..#.` | 1 |
| `###/###/###` | ? |
| `####/####/####/####` | ? |
| `#####/#####/#####/#####/#####` | ? |

Before coding, estimate the cost for a 140×140 grid full of trees with the all-pairs loop. Is it fine?

## Level 7: repeating program, huge N
Start at `(0, 0)` facing up. The program repeats forever. A **token** is one of `Fn`, `L`, `R`; N counts tokens
executed, so `F1 R` with N = 3 runs `F1 R F1`. Answer: Manhattan distance after N tokens. Rule: pick the
token with an index and `%`, not an iterator; and the big N must finish in under a second, so think about what
one full pass of the program does before looping a billion times. Use `Long` where it matters.

Worked example, `F2 R F1 L F3`, N = 7:

```
token  #  pos      facing
F2     1  (-2, 0)  up
R      2  (-2, 0)  right
F1     3  (-2, 1)  right
L      4  (-2, 1)  up
F3     5  (-5, 1)  up        ← one full pass: moved (-5, 1), facing unchanged
F2     6  (-7, 1)  up
R      7  (-7, 1)  right     → distance 8
```

| Program | N | Answer |
|---|---|---|
| `F2 R F1 L F3` | 5 | 6 |
| `F2 R F1 L F3` | 7 | 8 |
| `F2 R F1 L F3` | 12 | 14 |
| `F2 R F1 L F3` | 1_000_000_007 | ? |
| `F1 R F2` | 6 | 4 |
| `F1 R F2` | 12 | ? |
| `F1 R F2` | 1_000_000_001 | ? (one pass turns you; what happens after 4 passes?) |
