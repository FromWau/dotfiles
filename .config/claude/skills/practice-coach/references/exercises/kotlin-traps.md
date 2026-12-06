# Exercise set: Kotlin traps (predict, then run)

Trains: the language-trap category. Each one cost real time in AoC 2026. Format: the user writes down the
predicted output first, then runs it in a scratch `main` and explains any miss in one sentence. No timing, no
grade; a wrong prediction that gets explained is the win. Answers are in `answers.md`.

| # | Snippet | Prints |
|---|---|---|
| 1 | `println(listOf(3, 1, 2).apply { sortedBy { it } })` | ? |
| 2 | `println(listOf(1, 2, 3).fold(0) { acc, x -> x })` | ? |
| 3 | `val m = mapOf('a' to 2, 'b' to 1, 'c' to 2)`<br>`println(m.toSortedMap(compareBy<Char> { m[it] }))` | ? |
| 4 | `assert(1 == 2); println("after assert")` (plain `kotlin` run, no flags) | ? |
| 5 | `println("${-7 % 3} ${(-7).mod(3)}")` | ? |
| 6 | `println(listOf(1, 2, 3, 4).asSequence().map { print("m$it "); it * 10 }.first { it > 15 })` | ? |
| 7 | `println(listOf(1, 2, 3).map { it * 2 }.also { it.reversed() })` | ? |
| 8 | `println("ab".let { it.uppercase() } + " " + "ab".also { it.uppercase() })` | ? |

Follow-up for each miss: what would you write instead to get what you meant?
