'use strict';
/**
 * src/divergence.js — Jdice v0
 * Pure divergence helpers. Implements the spec's divergence rule machinery:
 * two candidate interpretations only merit a user query if they produce
 * DIFFERENT Lojban strings. We approximate "would produce different strings"
 * by canonicalizing the FRAMES (the interchange object both coders share) —
 * canonicalize() is implemented here independently of C1's generator, per
 * the task contract. If the frames differ anywhere load-bearing, the
 * generated strings are assumed to differ. (If C1's generator later proves
 * non-injective — two frames, one string — that becomes a contract flaw,
 * not an interpreter bug.)
 *
 * Exports:
 *   canonicalize(frame)          → stable string for comparison
 *   divergentGroups(candidates)  → [[indices] per distinct canonical string]
 *   divergenceIndices(candidates)→ indices whose string differs from candidates[0]
 */

/** Stable stringify: sort object keys recursively, drop null/undefined keys. */
function stableStringify(value) {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) {
    return '[' + value.map(stableStringify).join(',') + ']';
  }
  if (typeof value === 'object') {
    const keys = Object.keys(value)
      .filter((k) => value[k] !== null && value[k] !== undefined)
      .sort();
    return '{' + keys.map((k) => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') + '}';
  }
  return JSON.stringify(value);
}

/**
 * canonicalize(frame) → string.
 * Deep-sorts keys so structurally-equal frames compare equal regardless of
 * key insertion order. Null/undefined-valued keys are treated as "absent"
 * (the frame contract uses both for "not specified").
 */
function canonicalize(frame) {
  return stableStringify(frame);
}

/**
 * divergentGroups(candidateFrames) → array of index arrays.
 * Groups candidate indices by their canonical string, preserving first-
 * appearance order. Groups of size > 1 are collapsed readings (the English
 * ambiguity does NOT survive into Lojban — do not query those!);
 * the number of groups is the number of genuinely distinct strings.
 */
function divergentGroups(candidates) {
  const byCanon = new Map();
  (candidates || []).forEach((c, i) => {
    const k = canonicalize(c);
    if (!byCanon.has(k)) byCanon.set(k, []);
    byCanon.get(k).push(i);
  });
  return Array.from(byCanon.values());
}

/**
 * divergenceIndices(candidateFrames) → number[].
 * Indices of candidates whose canonical string differs from candidates[0].
 * (candidates[0] itself is the reference and is never included.)
 */
function divergenceIndices(candidates) {
  if (!candidates || candidates.length === 0) return [];
  const ref = canonicalize(candidates[0]);
  const out = [];
  for (let i = 1; i < candidates.length; i++) {
    if (canonicalize(candidates[i]) !== ref) out.push(i);
  }
  return out;
}

module.exports = { canonicalize, divergentGroups, divergenceIndices };
