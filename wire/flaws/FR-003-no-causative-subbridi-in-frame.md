---
id: FR-003
title: Frame schema has no sub-bridi / causative field — state gismu can't express agentive English
severity: MAJOR
stage: contract
---

# Description

The Frame interchange object has `placeArgs: [ /* strings or {description:'...'} */ ]`.
There is no field anywhere for a NESTED bridi. But several gismu the v0 verb list
requires are STATE or EVENT predicates whose x1 is not an agent, while the English
source sentences are agentive transitives:

- **kalri / ganlo** (open/close): x1 must be a portal. "He opened the door" has no
  in-schema rendering.
- **porpi** (break): x1 is the thing that shatters. "The boy broke the window" has no
  in-schema rendering.
- **katna** (cut): x1 is the tool/blade/force. "I cut the bread" has no in-schema
  rendering.
- **morsi** (die): state; "He died" wants `{co'a morsi}` or an event lujvo.

The standard Lojban repair — `{lo nanla pu gasnu lo nu lo canko cu porpi}` — needs a
sub-bridi inside a placeArg, i.e. recursive Frame. The contract's `placeArgs` item
type is unspecified beyond "null = omitted" and the `{description:'...'}` example;
nothing permits a nested Frame.

# Minimal repro

Sentence: "The boy broke the window."
The only parseable committed renderings are causative (`gasnu lo nu ... porpi`) or
lujvo-policy. Neither is expressible in the current Frame.

# Suggested direction

Either:
1. Extend `placeArgs` item type to `Frame | string | {description} | null`
   (recursive), with a documented depth limit of 1 for v0, and reserve selbri
   `gasnu` frames for agentivization; OR
2. Declare agentive open/close/break/cut/die OUT OF SCOPE for v0 ("state predicates
   only") and shrink the verb list accordingly.

Option 1 preserves the battery's ambition; option 2 is honest v0 minimalism. Right
now the contract silently promises something the schema can't hold. Note the v0
battery dodges this by not including agentive break/open/cut as clean items — the
gap was discovered while building the verb list.
