---
id: FR-004
title: Sumti-internal attributes (possessive with-PP) not representable — the schema's flagship ambiguity
severity: MAJOR
stage: contract
---

# Description

The spec's own motivating example is "I saw the man with the telescope", and the
commitment-log schema's example record shows readings `["instrumental","possessive"]`.
But the Frame has no way to attach an attribute INSIDE a sumti:

- Instrumental branch: `{mi pu viska lo nanmu pi'o lo lenjo}` — fine, modal on the
  selbri. Frame: `modals:[{cmavo:"pi'o", target:2}]`... wait, what is `target` for a
  selbri-level modal modifying the viska event? The contract's example says
  `target:2` = place index or 'selbri' — plausible, underspecified but workable.
- Possessive branch: "the man who has the telescope". Lojban requires either a
  relative clause (`noi ponse lo lenjo` — OOS) or a be-phrase
  (`lo nanmu be lo lenjo`?? — no; possession isn't be-compatible), or an "incidental"
  overlay (`lo nanmu noi...` — OOS). There is NO in-scope string for this reading.

So for the spec's own flagship sentence, one of the two readings the commitment log
schema advertises ("possessive") cannot be generated under v0 scope rules. The
divergence rule says query only when strings diverge — but here one branch is a dead
end. What should the interpreter DO with a commitment it cannot emit?

# Minimal repro

G021 battery entry ("I saw the man with the knife"): expected_jbo commits the
instrumental branch. If the user (or trust-slider) picks possessive, the framePatch
would need `{description:'man', ...}` + some possession marker that `generate()` has
no grammar for.

# Suggested direction

Pick one and write it into the contract:
1. **Relative-clause escape hatch**: `placeArgs` item `{description}` gains an optional
   `incidental: Frame[]` rendered as `noi`-clauses. This technically admits relative
   clauses for this one purpose (contradicts the OOS ban — needs a spec carve-out
   like FR-002's), OR
2. **Refusal protocol**: when the only divergent branch is ungeneratable, the
   interpreter answers OUT OF SCOPE with reason `reading-unrepresentable:<type>`
   for THAT branch (one branch may still commit).

Also: clarify `modals[].target` semantics — 'selbri' vs place index — in the same edit.
