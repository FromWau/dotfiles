---
name: browser-ask
description: >-
  Put choices, mockups and feedback questions to the user as one live local web page that they answer at their own
  pace, question by question, while you keep working: write the page, serve it on 127.0.0.1 with the bundled
  script, watch answers.log with Monitor, apply each answer as it lands, push new questions and rounds to the same
  URL. Use it whenever the user has to pick between things that are visual (designs, mockups, bar or UI layouts,
  colours, icons, charts, page or screen sketches), or several decisions at once, or asks to "show me options",
  "make mockups", "let me pick in the browser", "give me a page to decide on", "I want to give feedback on these",
  even when they never say "browser". Use it too in any long run (SDD, a plan executed by subagents, an overnight
  task) the moment you need a decision or feedback: never stop and wait for the user there, put the question on the
  page and carry on. A single decision whose examples are code, in a short session, stays in chat
  (decision-walkthrough).
---

# Browser ask

The user decides faster from a page than from a wall of chat: a mockup is seen, not described, and several
choices sit side by side. The page sends the answers back to you, so nobody types letters off a screen.

One talk is one page at one URL for its whole life, hours if need be. The user answers each question when they
get to it, and each answer reaches you on its own, so the answer to A can be applied while B waits.

Lifecycle: **write the round → serve the talk, titled, in the background → watch `answers.log` with Monitor →
print the URL → keep working → apply each answer as its line arrives → push more questions, rounds or replies to
the same URL, then tell the server → stop the server and the monitor when the talk is over.**

The user may close the tab whenever its top bar says "Nothing waiting": the server reopens the talk when you push
something new, and never opens a second tab while one is open.

## In a long run, never stop to wait

During SDD, a plan run by subagents or any long task, the user is often away. Ending your turn to wait for them
stalls the whole run, so do not. Put the question on the page and go on with whatever does not depend on it: other
tasks, other files, the parts of this task the answer will not change. When the answer's line arrives, apply it,
record it at once (the SDD ledger, `todo.md`, a `decisions.md`: id, choice, the note in the user's words, the
round's path) and pick up the work it unblocked. Only when every remaining step depends on an open question is it
right to end the turn; the monitor wakes you on the next answer, so say in one line what you are waiting for.

A short one-off question in a live session works the same way, through the same page: you just have less else to
do while it is open.

## When to use it, and when chat is better

- **The browser:** anything visual (a design, a layout, colours, icons, a screen), or more than one decision at once.
- **Chat:** one decision whose examples are code, command lines or prose. The
  [decision-walkthrough](../decision-walkthrough/SKILL.md) format in a message is quicker there.

## 1. Write the page

A talk usually takes several rounds: mockups, the user's answer, new mockups from it. Keep every round, so the
user can look back at what was shown and what they said; a dropdown at the top of each page lists them.

```
<topic>/
├── index.html         copied from assets/, unchanged: the talk's URL, opens the newest round
├── rounds.js          one entry per round: number, title, date, path, the answer in short
├── rounds-nav.js      copied from assets/, unchanged
├── kit.js, kit.css    copied from assets/, unchanged: the page's interactive pieces (below)
├── render.js          copied from assets/, unchanged: builds a data page from its data.js
├── talk.js            written by the server: the talk's title
└── rounds/
    ├── 1/index.html   round 1 (a data page: index.html from assets/data-page.html plus data.js)
    │   answers.json   written by the server: the newest answer per question, and every answer in `history`
    │   answers.js     the same for the page, so the round shows its answers also when opened from disk
    └── 2/index.html   round 2
answers.log            written by the server: one JSON line per answer sent, the stream you watch
```

- **Start a talk:** make the folder, copy `assets/index.html`, `rounds.js`, `rounds-nav.js`, `kit.js`, `kit.css`
  and `render.js` into it, and for the first round either a data page or a hand-written page (below). Where it lives:
  - in a project, when it is worth keeping (design mockups that explain a decision later): `docs/<topic>/` next
    to the code it decides about, committed with each round, answers included;
  - otherwise the scratchpad: `<scratchpad>/ask-<topic>/`.
- **A round is a batch of questions that do not depend on each other's answers.** While it is open, push more
  such questions into it: append them to its `data.js` (or its page), the open tab shows them within two seconds.
  A question built from an answer (a follow-up, a rework after a note, the next mockups) starts a new round:
  `rounds/N+1/` and a new entry in `rounds.js`. A tab that was on the newest round and holds no unsent input moves
  there by itself; otherwise its top bar shows "Round N is up: open it".
- **Never change what was answered.** An answered question's entry stays exactly as it was shown: it is the record
  of what the user answered. Add new questions after it, never rewrite or remove one with an answer. The user may
  still change their own answer; the page sends it as a new answer and the log keeps both.
- **A round is closed** once every question in it has an answer and you will push nothing more into it: write
  its `answer` in `rounds.js` then, and from that moment the round is not edited at all. While it is open, keep its
  `answer` as a running summary ("2 of 5 answered: Q-1 A, Q-3 B").
- **A question is settled only on a clean pick:** exactly one option chosen, and nothing new beside it: no note,
  no pin, no tweak moved from the value the round started with. Any of those is feedback, so build it into a
  question of the next round (a moved tweak becomes that round's starting value) and ask again. The talk ends when
  every question is settled; say so in the round's `answer` ("clean pick: F2").
- **A one-off question** is a talk of one round: the same layout, so a follow-up never needs a move.

### Only what needs the user goes on a page

Sort first, as decision-walkthrough says: a finding that breaks an agreed rule and has one obvious fix is done,
not asked (the page's intro says in one sentence how many were fixed without asking). A page holds the real
decisions: alternatives with a trade-off, visible changes, changes to the user's own rules or skills, unclear
cases. A `findings` page of review results therefore shows the "ask" part of the review, not all of it.

### Data pages: write data, not HTML

Most pages are one of three kinds, and for those the agent only writes data. Copy `assets/data-page.html` to
`rounds/N/index.html` unchanged and write `rounds/N/data.js` with `window.ASK = { kind, title, intro, ... }`;
`render.js` builds the page from it into markup the kit already serves (radios, note boxes, stages, tweaks). The
exact fields of each kind are at the top of `render.js`.

- **`decisions`:** `questions: [{ id, title, context, before, options: [{ key, title, why, example, recommended }] }]`.
  The decision-walkthrough format, several at once; an option's `example` is shown as code (`exampleHtml` for
  markup).
- **`findings`:** `findings: [{ id, title, severity: 'must' | 'should' | 'note', group, problem, rule, ruleRef,
  snippets: [{ file, line, code }], fix, details }]`. For review and audit results: each finding shows one line of
  problem, one line of rule, the code where it happens and the fix as code, with "fix as proposed / fix differently
  / leave it" (or its own `options`) and a note; the page filters by severity and group and has "Recommended for
  every must".
- **`mockups`:** `stage: { w, h }`, `tweaks: [{ id, label, min, max, value, unit, var }]`, `variants: [{ key, title,
  tag, idea, html, pros, costs }]`, `questionId`. Each variant's `html` is the mockup at its real size; tweaks are
  page-wide CSS variables the mockups read. The whole page is one question, `questionId`: the pick, every
  variant's note, the pins and the tweaks are sent together from its "Your pick" box.

Write a page by hand (from `assets/page.html`) only when it is none of these, or mixes them.

### Show code, and keep text to a line

The user scans a page; a wall of text hurts more than it helps, and a list of `File.kt:47, :74, :77` is not
readable at all.

- **Code is shown as code:** every place a finding or an option is about appears as a snippet (the lines
  themselves, syntax-highlighted, with `file:line` as its caption), never as a list of line numbers. Cut them with
  `scripts/snippets.py ROOT File.kt:42 path/Other.kt:10-18` (JSON in `{file, line, code}`, the shape `snippets`
  takes; a bare file name is found under ROOT; an unresolved place says so). Show two, put the rest under "more
  places". A fix, a Before and an example are code blocks too (`render.js` highlights Kotlin and its kin).
- **One line each:** a finding's `problem` and `rule` are one sentence each, the rule with a short `ruleRef`
  ("SKILL.md, Theming"). A quote of the rule, the reasoning, the weighing and the alternatives go into `details`,
  which the page shows collapsed. A title is a few words, not a sentence.
- **The title is the decision.** The user reads the title and the options and decides; the body is only for
  when they need more. So a title states the decision as one complete question ("Drop the `theme` parameter
  from AnswerField, Notes and CommandOutput?"), never a topic ("Self-theming components") and never cut; each
  option says concretely what happens ("Drop it: they read the caller's MaterialTheme"), never "Fix as proposed";
  and the options sit right under the title, the body (problem, code, fix, details) below them.
- **A report is not a page:** an auditor's or reviewer's prose is rewritten into this shape before it is shown,
  not pasted in.

The page follows decision-walkthrough's rules, carried into the page:

- **Each question is one `<section class="q" data-id="…">`.** Use the ids the work already uses (`GR-3`, `TH-9`):
  the answers come back under them and go into `todo.md` under them.
- **Before, then the options.** A Before block when something exists today; then each option as a card with a
  letter, a title, one line on its consequence, and its example in full. The recommended option first, with the
  `Recommended` tag. Two to four options.
- **Examples are the real thing, drawn.** A design option shows the design, built in HTML and CSS at its real
  size and in the project's real colours (read them from the source: a theme file, a CSS file). A code option
  shows the whole result in a `<pre>`. Use real SVG icons, never Unicode symbols as icons. For mockups, the
  [uiux-design](../uiux-design/SKILL.md) skill holds the visual rules.
- **Every question keeps its free-text box** ("something else, or a note on your pick"), and the page keeps its
  "Anything else" box: the user often answers outside the options, and the box is where that goes.
- **Verify before you show.** Every claim on the page that the user would act on is checked first, as in chat.
- **Self-contained.** Styles and scripts inline; images inline (data URIs or inline SVG) or files in the same
  folder. Nothing from the internet: the page must work offline and leaks nothing.

### Make it interactive

The page is HTML and JS, so let the user answer by doing, not only by picking a letter. `kit.js` (loaded last in
the template) does the work from markup alone; the template shows each piece in use.

- **Mockups on a stage, Fit or 1:1.** Draw each mockup at its real size inside
  `<div class="stage" data-w="1920" data-h="1080" data-name="A">`. The top bar's Fit shrinks every stage to the
  page, 1:1 shows real pixels and scrolls sideways. Show a whole screen when where things sit matters (a side
  bar, a panel), a strip when only the strip does.
- **Pins on a spot.** "Comment on a spot" in the top bar, then a click on any stage leaves a numbered pin with a
  note; the notes list under the stage. They come back with the stage's name and the spot in the mockup's own
  pixels, so "pin 2 at x 1480, y 30 on F" points at the chip it is on.
- **Tweaks.** A value the user may want to tune (a height, a radius, a gap, an opacity, a colour, on or off) is a
  control, not an option: `<input type="range" data-tweak="bar-height" data-var="--bar-h" data-unit="px">`
  sets the CSS variable on its section live (`data-scope="page"`: on the whole page, so one panel of tweaks drives
  every variant), an `<output for="…">` shows the value, and the final value comes back.
  Draw the mockup with `var(--bar-h)` so it follows. Offer a tweak instead of three options that differ by one
  number.
- **More when it helps:** states to flip (hover, menu open, a notification arriving), a toggle between light and
  dark, two variants side by side. Plain JS in the page; keep each piece small and give it a `data-tweak` when
  its final setting is an answer.
- **One Send per question.** The kit gives each `section.q[data-id]` its own Send and a status ("Not sent yet",
  "Sent 14:02: F", "Changed since you sent it"); everything inside the section goes with it: radios, notes, pins on
  its stages, its tweaks. A container outside the section joins it with `data-for="<id>"`. The `page` section's
  Send carries the "Anything else" note. A bottom bar counts the answered questions and offers "Send all unsent".
- **Nothing is lost.** Unsent input (picks, notes, pins, tweaks) is kept in the browser's storage for that page
  and survives a reload and every push; a sent question shows the server's answer, in any tab.

Look at the page before you serve it: render it headless and read the screenshot, since overflow and overlap are
easy to miss in the source.

```bash
P=$(mktemp -d -p "$SCRATCH")
timeout 90 firefox --headless --no-remote --profile "$P" --window-size=1240,2400 \
  --screenshot "$SCRATCH/page.png" "file://$TOPIC/rounds/3/index.html"; rm -rf "$P"
```

## 2. Serve it, watch it, print the URL

Start the server once per talk with the Bash tool's `run_in_background`, never in the foreground:

```bash
<skill>/scripts/serve.py "$TOPIC" --title "kern · decisions for 116, 119, 121"   # --timeout S (24 h); --no-open
```

The title is required: `<project or repo> · <what we are doing>`. The user often has talks from several sessions
open at once, and the title, shown in the tab, the top bar and the start line, is how they tell them apart.
The server serves the whole talk folder on 127.0.0.1 on a free port, writes the URL (the talk's root) to
`$TOPIC/served.url`, runs `xdg-open` on it and prints `<title>: <url>`. That URL stays the talk's URL for every
round: never start a second server for a new round. Note the task id; it is how you stop the server.

Then watch the answers with the Monitor tool, one notification per answer:

```
Monitor  command: tail -n0 -F "$TOPIC/answers.log"   timeout_ms: 1800000   description: "answers on <topic> page"
```

Watch only while a question is open: when every question on the page is answered, stop the monitor, and arm it again
when you push the next question (the server stays up, so the URL stays the same). A monitor lasts at most 30 minutes:
when it expires while a question is open, arm it again (`-n0` skips the lines
you already had; if you think one fell between two monitors, read the round's `answers.json`). Print the URL to
the user yourself, so they can reopen the page, then go on working (above).

**Pushing** is writing the files, then one call that tells the server something new is up for the user:

```bash
curl -sf -X POST "$(cat "$TOPIC/served.url")pushed"   # {"ok":true,"opened":true} when it had to open a tab
```

An open tab polls `/version` every 1.5 s and takes the change in: a data page re-renders in place (keeping scroll,
focus and every unsent input), a hand-written one reloads (the draft keeps the input). When no tab has polled for
5 s, `pushed` runs `xdg-open` on the URL instead, once. Call it after a new question, a new round or a reply, not
after bookkeeping such as a round's `answer` in `rounds.js`, which would reopen a closed tab for nothing. Write
each file whole, in one write: a half-written `data.js` simply waits for the next poll.

If `pushed` fails, the server has ended (its timeout, or a stop) and `served.url` is gone: start it again with the
same folder and title. It opens the tab itself on a new port; the rounds and answers are all in the folder.

**Ending the talk:** once every question is settled, or the user says so in chat, stop the server
(`curl -s -X POST "$(cat "$TOPIC/served.url")stop"`, or stop its task by id) and stop the monitor by its task id.
Do both: neither may outlive the talk. The server also ends by itself after its timeout (exit 2). An open tab then says "The talk has ended"; its
unsent input stays in the browser.

## 3. Apply each answer as it arrives

Each line of `answers.log` is one answer, compact JSON; fields with nothing in them are left out:

```json
{"round": "rounds/3/", "id": "BAR-1", "choice": "F", "note": "but with G's centred media",
 "notes": {"F": "the GPU ring is too small"}, "pins": [{"on": "F", "x": 1480, "y": 30, "text": "this chip can go"}],
 "tweaks": {"bar-height": 56}, "at": "2026-12-12T21:30:00+01:00"}
```

`id` is the question's `data-id` (`page` for the "Anything else" box), `choice` its radio, `note` its own box,
`notes` the other boxes in it by `data-note` (a mockup variant's box by the variant's key), `choices` any further
radio groups inside it, `pins` the spot notes on its stages (`on` is the stage's `data-name`), `tweaks` each
control's value. The round's `answers.json` holds the newest answer per question under `answers.<id>`.

A `choice` of null with a note is an answer outside the options: treat the note as the decision, and ask back
(a new question on the page) only if it is unclear.

**A note that asks something gets a reply in the question's thread; never rewrite the question's `context`.**
Each question shows a thread under it, like a mail thread: every answer the user sent on it, and your replies,
each quoting what it answers. Add the reply to the round's `data.js`, keyed by the question's id and the `at` of
the answer it answers (from its log line), then push:

```js
replies: { 'Q-2': [{ to: '2026-12-13T14:02:11+01:00', text: 'B keeps the old name; A renames it everywhere.' }] },
```

A question whose thread ends in your reply counts as waiting for the user until they send on it again, so reply
there only when the user has something to answer; an acknowledgement goes in chat. Pins and tweaks are answers too: read each one, and carry a
tweak's value into the build or the next round. A second line for the same id is the user changing their answer:
the newest wins, so revisit what you did with the earlier one.

For each answer, at once: record it where the work keeps decisions (id, choice, the note in the user's words, the
round's path), update the round's running `answer` in `rounds.js`, apply it, and tell the user in one line what
you took from it, so a misread shows early.

## Pitfalls

- **No fetch of sibling files when opened from disk.** Everything the page needs is loaded with `<script src>`,
  so a round opened as a file from `docs/` still shows its questions and answers; only sending and live updates
  are off there, and the page says so.
- **One server per talk, not per round.** A new server means a new port and a dead tab. Push into the running
  one.
- **A pin note being typed holds the push back.** The page waits to re-render until the pin's popup is closed,
  since that text is not yet in the draft.
- **The server and the monitor are yours to clean up.** Stop both when the talk ends, and never leave them past the
  session that needs them.
- **Nothing leaves the machine.** No CDN fonts, no analytics, no Artifact. The page is the user's data.
