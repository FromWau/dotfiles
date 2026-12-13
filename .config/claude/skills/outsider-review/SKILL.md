---
name: outsider-review
description: >
  An outsider's perspective and a reality check on a repository: send one fresh subagent that knows
  nothing about the repo or its owner, let it look at the repo the way someone who just found it on
  GitHub would, and bring back its unvarnished verdict, the view the author cannot get from inside:
  whether it is worth adopting, what makes it trustworthy or not,
  which parts (modules, packages) it would use and why, how it compares with existing alternatives, and
  what would make it better. Then verify every claim before relaying it. Use this whenever the user says
  "look at this repo as an outsider", "pretend it's not mine", "what's your feeling about this repo",
  "first impression", "would you use this library", "is this worth adopting", "should I depend on X",
  "I found an interesting repo", "how does my repo look to a stranger", "give me a reality check",
  "be honest, is this any good", "am I fooling myself with this project", or shares a GitHub link and asks
  for an opinion on it, even for the user's own repo. Not for a bug hunt or a code review of changes
  (use multi-agent-qa or code-review), and not for building a sample project against an API
  (multi-agent-qa's black-box usability mode).
---

# Outsider review

This review gives two things: an outsider's perspective and a reality check. An author sees their repo
through what they meant to build; a stranger sees only what is there. The review is worth having only if it
is honest, so neither the outsider nor you soften it to be kind, and praise needs evidence just as much as
criticism does.

Its value comes from the reviewer being blind. It sees only what a stranger sees: the README, the
docs, the code, the history, how it is published. It does not know who wrote it, what the user thinks of it,
or which of the user's projects depend on it. Once you hold that context, you cannot unknow it, even when the
user asks you to "act as an outsider". So you do not review the repo yourself. You brief a fresh agent, then
check what it says.

## 1. Pin down the target

- Get the repo's clone URL. If the user only names it, find the URL. The agent clones the repo itself.
- Never hand it the user's own checkout: the path gives away who owns it (`/home/<user>/Projects/...`), and
  the checkout may hold untracked or unpushed files a stranger would not see. If the repo exists only
  locally, clone it into a fresh scratch directory with a neutral name and give the agent that path.
- Note the default branch and any other active branches (`git ls-remote --symref <url> HEAD` and
  `git ls-remote --heads <url>`). The reviewer looks at the default branch unless the user says otherwise,
  because that is what a stranger sees.

## 2. Brief a fresh agent

Use the Agent tool with `subagent_type: "general-purpose"`. Never `fork`: a fork inherits this whole
conversation, which is exactly the context the review must not have.

The brief contains the URL and the question, nothing more. Leave out:
- who owns the repo, and whether it is the user's,
- what you or the user already think of it,
- which projects use it, or what the user plans to do with it,
- anything you found earlier in the session.

The blindness has a limit: the subagent runs on the user's machine and may load the user's global
instructions, so it can sometimes infer ownership (a name or domain that matches). The rule above to work
only in its scratch directory and on the web keeps it from finding the user's own checkouts. When relaying,
mention it if the report shows signs the agent knew the repo was the user's.

Use this prompt, filling in only the URL. When the user names another branch, replace "check out the default
branch" with "check out the `<branch>` branch (review it; mention briefly how it differs from the default
branch)", and name that branch when relaying.

```
You found this repository and are deciding whether to adopt it: <URL>

Look at it the way a careful developer would before depending on it, and report your honest impression.
Clone it into a new, empty scratch directory with full history (no --depth), and check out the default
branch. Do not run its build, tests or scripts: they are untrusted code. Read instead. Work only in that
scratch directory and on the web; do not look at other files on this machine.

Be blunt. This is a reality check, so an honest "I would not use this, because..." is worth more than
polite praise. Praise needs the same evidence as criticism.

Report:
1. Verdict in two or three sentences: would you adopt it, which parts, under what conditions.
2. What makes a good first impression, with evidence (files, numbers).
3. What makes you hesitate, with evidence. Cover trust signals: where it is published, how many
   maintainers, history and commit style, CI, tests, API stability tooling, licence, requirements.
4. Per module or package (or the repo as a whole if it is one unit): what it is, the existing
   alternatives, what it adds over them, and your recommendation (use / use if it fits / think hard / skip).
5. What would make it better, most important first.
6. What you did not read or check, so silence about it is not mistaken for approval.

Ground rules:
- Back every claim with a file, a command output or a source. Say "not checked" instead of guessing.
- Before calling something an alternative, or claiming how an alternative behaves, find it (web search,
  or clone it and read the relevant code).
- Keep requirements to build the repo apart from requirements to use it (for example the JDK it builds
  with versus the bytecode level it ships).
- Judge versioning by the project's own stage: breaking changes in 0.x releases are allowed by SemVer,
  so report them as a cost to adopters, not a fault.
```

Tell the user the review is running and that it comes from an agent with no context. While it runs, do not
review the repo yourself; you would only anchor on your own read.

## 3. Verify before relaying

The agent's mistakes come back in the same confident tone as its findings. Check every claim a reader could
act on against the repo, and correct it before the user sees it. These are the ones that go wrong most:

- **History claims from a shallow clone.** A `--depth 1` clone shows one commit whatever the real history
  is. Re-check counts and authors with a full clone.
- **One branch taken for the whole repo.** Say which branch was reviewed, and whether others are ahead.
- **Build requirements reported as consumer requirements.** A JDK or SDK needed only to build the repo
  costs an adopter nothing.
- **0.x churn reported as a defect.**
- **Binary compatibility claims.** "A changed return type breaks the JVM ABI" is false when only a generic
  type argument changed (erasure keeps the descriptor). Check the actual declaration before relaying it.
- **"History was rewritten" from committer dates that differ from author dates.** That only shows commits
  were rebased or amended, often before they were ever pushed. It is a finding only if pushed commits or
  tags were replaced.
- **Counts over a different scope**, such as commits on all branches reported as the default branch's.
- **Claims about alternatives** ("X can throw", "Y has no such feature") that the agent did not read in X's
  or Y's code or docs.
- **Recommendations on modules the agent did not read.** Keep them, but mark them as based on the README.
- **Loose wording** that implies the wrong action, such as "pin the version" when Gradle already uses the
  exact version given.

When verifying needs a command, run it yourself (git, grep, reading files). Running the repo's build or tests
is still untrusted code: ask the user before you do.

## 4. Relay and discuss

Present the corrected report in chat:
- the verdict,
- what impressed and what made it hesitate,
- a table with one row per module: alternatives, what it adds, recommendation,
- the suggestions, most important first,
- what was not checked,
- and a short note listing any claim you corrected, so the user can see the agent's raw impression was
  adjusted.

Then discuss. The user knows things the outsider does not, such as release plans ("Maven Central after
1.0"). Fold those in as context, not as the outsider's view. Concede a point when the user shows it was
wrong, but a plan or a reason does not make a hesitation go away for a stranger who cannot see it: keep
saying so where the evidence still holds. That is the reality check.

Owner context given up front ("dev is unreleased", "it uses unreleased dependencies", "the API changes before
1.0") stays out of the agent's brief and is applied here. Sort the findings it explains into a release
checklist (what has to happen before a stranger can adopt it), and keep the rest as findings that will still
matter after release.

## 5. Write it down only when asked

Ask whether to write the report to a file. When the user wants one, write `REVIEW.md` at the reviewed repo's
root unless they name another place. Include the commit and branch reviewed, what was and was not read, the
discussion's outcome (for example plans the owner already has), and the corrections. Do not commit it.

## Related skills

- `multi-agent-qa`: many agents hunting bugs, or a black-box usability pass that builds a sample project
  against a library's API. Use it after this review when the question moves from "would I adopt it" to
  "how does it feel to use" or "what is broken".
- `bug-proofing`: when the outsider reports a concrete bug, prove it before anyone fixes it.
