---
id: FR-002
title: The "no subordination" scope boundary is undefined — nu/du'u clauses straddle it
severity: MAJOR
stage: spec
---

# Description

SPEC-v0.1 bans "subordination" but never defines it. Meanwhile the verb list the same
spec mandates is impossible to honor without `{lo nu}` / `{lo du'u}` abstractions:

- **djica** (want, concept #6): x2 is an event/state. "I want the apple" can only be
  rendered as `{mi djica lo nu mi citka lo plise}` — a subordinated bridi.
- **djuno** (know): x2 is a du'u.
- **sidju** (help, x3 activity), **bilga** (must, x2 event), **pilno** (use, x3 purpose).
- Battery G035 (`I want the apple`), G037 (`I used the key to open the door`),
  G030 (`You must go`) all REQUIRE nu-clauses to produce a parseable committed string.

So either (a) these battery items are all OUT OF SCOPE (the interpreter must refuse
them, and the verb list is wrong), or (b) "no subordination" means "no subordinating
conjunctions / no complementizers introducing full finite clauses" and `{lo nu}`
abstraction of the pipeline's OWN simple SVO bridi is in-scope.

The spec must say which. Current text makes both readings defensible.

# Minimal repro

`node -e "require('lojban').romoi_lahi_cmaxes('mi djica lo nu mi citka lo plise')"` →
parses fine, but G035 arguably violates the spec's scope clause.

# Suggested direction

Amend SPEC-v0.1 scope line to: *"No subordination: no relative clauses, no conditional
or complementizer clauses, no coordination of full clauses. `{lo nu}` / `{lo du'u}`
abstraction over the pipeline's own statement-class bridi is in-scope and required
where the gismu place demands an event/proposition (djica, djuno, bilga, pilno x3,
sidju x3)."* Update the OOS battery section accordingly (G051 "I know that he left"
stays OOS because the subordinated clause is a PAST EVENT predication, not a
place-filling abstraction... or refine further — testers defer to Echo).
