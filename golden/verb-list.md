# Jdice v0 — Canonical Verb-Concept List (Testers' Authority)

Owner: Team B (testers). 50 concepts. Mappings verified against the bundled jbovlaste
dump (`node_modules/lojban/assets/dumps/en.xml`, officialdata definitions) on 2026-12-02.
"Places" = jbovlaste place count. **Bold traps** are the ones a translator will actually hit.

Convention for all entries: the English subject maps to Lojban **x1** unless flagged.
bare {lo} is used for English "the/a NOUN(s)" per xorlo de-facto convention (see FR-010).

## The 50

| # | Concept | Gismu (places) | Place-structure traps |
|---|---------|----------------|------------------------|
| 1 | give | **dunda** (3) | x2=gift, x3=recipient. Definition is explicitly "without payment/exchange" — a trade-context "give" is **not** dunda (→ canja/pleji). Dative alternation ("gave Mary the book" / "gave the book to Mary") collapses to one string — per divergence rule, do NOT query. |
| 2 | go | **klama** (5) | x2=destination, x3=origin, x4=route, x5=means. Lojban does not distinguish come/go (no deixis) — "come" collapses into klama; no query. |
| 3 | see | **viska** (3) | **x3 = viewing CONDITIONS, not instrument.** "I saw the man with the telescope" → pi'o modal, NOT x3. Classic instrument-vs-possession query. |
| 4 | eat | **citka** (2) | Clean. "with a fork" → pi'o modal (no instrument place). |
| 5 | speak | **tavla** (4) | **Language is x4.** "I speak English" = tavla fo la lojban / bau la lojban. x2=audience, x3=subject. |
| 6 | want | **djica** (3) | **x2 is an event/state (ka/nu abstraction).** "I want the apple" has no direct rendering — needs {lo nu mi citka lo plise} or similar reframing, which is itself a commitment (eat? own? see battery G055/A15-style cases). Biggest v0 frame trap. |
| 7 | know | **djuno** (4) | x2=du'u fact, x3=subject, x4=epistemology. "I know Mary" = djuno **fi** (about-subject x3). "know that…" needs du'u abstraction (borderline scope). |
| 8 | make | **zbasu** (3) | x3=materials/parts. "make him go" is causative — NOT zbasu; needs gasnu-nu wrapper. |
| 9 | love | **prami** (2) | Clean 2-place. |
| 10 | have | **ponse** (3) | **Ownership under law x3.** "I have two brothers" must NOT be ponse (relation → bruna); "the man with the telescope" possessive reading attaches inside a sumti (frame-schema gap, FR-004). |
| 11 | come | **klama** (5) | Same as go — collapses, no query. |
| 12 | take | **cpacu** (3) | x2=thing acquired, x3=SOURCE. "take the book to Mary" — the "to Mary" is NOT x3 (x3 is previous-source); purpose/destination needs reframing. |
| 13 | find | **facki** (3) | **Two-verb gismu in one:** x2=du'u (find out), x3=object found. "I found the book" = facki **fi** lo cukta (x3). Wrong place = wrong meaning. |
| 14 | tell | **skicu** (4) | x2=thing described, x3=audience, x4=description (ka). Also competes with tavla (talk-to) and cusku (express text). "tell Mary the story" → which frame is a real commitment. |
| 15 | work | **gunka** (3) | x2=activity, x3=goal. **No location place** — "works at home" needs a modal (ne'i/bu'u). **"The machine works" (functions) has NO gismu** — lexical gap; nearest is spofu negated or ca'a + function lujvo. Out of v0 scope. |
| 16 | live | **xabju** (2) / **jmive** (2) | **Two live-senses, genuinely divergent:** dwell (xabju, x2=location) vs be-alive (jmive, x2=standard). Query candidate: "He lives" / "lives in Calgary". |
| 17 | die | **morsi** (1) | **State predicate:** morsi = "is dead". Event "died" needs {co'a morsi} or lujvo mrobi'a. Battery uses pu + context or marks uncertain. |
| 18 | sleep | **sipna** (1) | State; "slept" = pu sipna. Clean. |
| 19 | walk | **cadzu** (3) | x2=surface, x3=limbs. |
| 20 | run | **bajra** (4) | x2=surface, x3=limbs, x4=gait. |
| 21 | read | **tcidu** (3) | x2=text, x3=reading-material/surface. "read the letter from the tablet" — source vs material merges into x3. |
| 22 | write | **ciska** (4) | **x3=medium ("write ON paper"), x4=implement ("write WITH a pen").** The with-instrument lands in x4, not pi'o. High trap density. |
| 23 | hear | **tirna** (3) | x2=sound, x3=background noise. |
| 24 | think | **pensi** (2) | x2=subject/concept (NOT du'u). "think that…" needs abstraction; v0 keeps to "think about X". |
| 25 | believe | **krici** (3) | x2=du'u belief, x3=subject. |
| 26 | ask | **preti** (4) / **cpedu** (3) | **No agent-first gismu.** preti is the question-TEXT (x2=subject, x3=asker, x4=audience); cpedu = request (x2=thing requested, x3=grantor). "ask a question" vs "ask for a thing" diverge. Genuinely query-worthy. |
| 27 | answer | **danfu** (2) / **spuda** (3) | **danfu is the answer-TEXT (x2=question it answers), not the act.** "He answered me" = spuda (x1 answers x2 with x3). |
| 28 | buy | **vecnu** (4) | **Buyer is x3, not x1!** English subject "I buy" → {mi te vecnu} (SE conversion). te-vecnu silently reorders all places — generator must know (FR-005). |
| 29 | sell | **vecnu** (4) | x1=seller, x2=goods, x3=buyer, x4=price. Same gismu as buy — frame-side SE flag is the only difference. |
| 30 | pay | **pleji** (4) | x2=payment, x3=payee, x4=goods/services. "Paid five dollars for the book": dollars=x2, book=x4 (with x3=zo'e). for-PP attachment ambiguity. |
| 31 | play | **kelci** (2) | x2=plaything. "Play the guitar" — instrument-as-plaything contested; "play music" wants zgike/tigni frames instead. |
| 32 | sing | **sanga** (3) | x2=song, x3=audience. "sang to the man" needs x2 filled: {sanga lo gismu-song zo'e lo nanmu} or zo'e chain — awkward but parseable. |
| 33 | sit | **zutse** (2) | x2=surface ("sit on the chair" — chair as surface, fine). |
| 34 | stand | **sanli** (3) | x2=surface, x3=support. |
| 35 | open | **kalri** (3) | **STATE predicate: x1 must be a portal/passage, not an agent.** "He opened the door" is causative — unsolvable in v0 frame schema without a gasnu-nu sub-bridi (FR-003). In-scope form: "The door is open." |
| 36 | close | **ganlo** (3) | Identical state-predicate trap as kalri. |
| 37 | kill | **catra** (3) | x2=victim, x3=method. "with a knife" naturally fills x3 — but pi'o-modal is also legal → divergence between place-filling and modal (battery A23). |
| 38 | help | **sidju** (3) | x2=person helped, x3=activity/event. Bare "help him" leaves x3 elliptical — acceptable. "helped him move" needs an event. |
| 39 | learn | **cilre** (5) | **"Learn Lojban" fills x3 (subject): cilre fi la lojban.** x2 is du'u lore. fi/fe confusion is the trap. |
| 40 | teach | **ctuca** (5) | x2=audience, x3=du'u lore, **x4=subject**, x5=method. "teach German" = subject (fo) vs "teach in German" = method/locative (bau) — divergent (battery A33). |
| 41 | build | **zbasu** (3) | Same as make (materials x3). |
| 42 | break | **porpi** (2) | **x1 is the thing that breaks, not the agent.** "The boy broke the window" → causative wrapper {gasnu lo nu lo canko cu porpi} — schema gap (FR-003). spofu = broken STATE. |
| 43 | carry | **bevri** (5) | x2=cargo, x3=destination, x4=origin, x5=path. "carried the box" leaves 3 places elliptical — fine, but don't invent places. |
| 44 | push | **— NO GISMU** | Lexical gap. Nearest: **tunta** (poke — but x2 is the EXPERIENCER poked, not the thing moved). Sustained pushing wants a lujvo (jbovlaste has several) — defer to lujvo policy or mark concept unsupported in v0. Do NOT silently map to tunta. |
| 45 | pull | **lacpu** (3) | x2=pulled-thing, x3=handle/locus. |
| 46 | throw | **renro** (3) | x2=projectile, x3=direction/target. "threw the ball at Mary" — Mary is x3, not a separate sumti. |
| 47 | catch | **kavbu** (3) | x2=caught, **x3=trap/restraint**. "caught it with his hands" — hands-as-restraint is odd; pi'o modal competes. |
| 48 | cut | **katna** (3) | **x1 is the TOOL/BLADE/FORCE, not the agent.** "I cut the bread" needs agentive wrapper or tool-as-x1 ({lo dakfu cu katna lo nanba}). Divergence: tool-as-x1 vs gasnu-nu vs pi'o modal. |
| 49 | cook | **jukpa** (3) | x2=food, x3=recipe/method. No beneficiary place — "cooked for Mary" needs mu'i modal or reframe (battery A32). |
| 50 | drink | **pinxe** (3) | **x3=container/source.** "drank from the cup" = pinxe fi lo kabri — source/container place, not a modal. |

## Notes

- **Senses collapsed (do not query):** come/go (klama); buy/sell (vecnu, frame-side SE flag only).
- **Sense divergences (query):** live (xabju/jmive); ask (preti/cpedu); die as event (co'a morsi vs state).
- **Agentivity gap (schema flaw, FR-003):** open, close, break, cut — English transitive-agent reading is not the gismu x1.
- **Abstraction gap:** want, know-that, think-that, help-do all need {lo nu}/{lo du'u} sub-bridi; frame schema has no sub-frame field (FR-003).
- **Lexical gaps:** push (no gismu); work=function (no gismu).
- **SE-conversion:** buy (te vecnu) is the only SE case in the 50; generator support is a BLOCKER for battery item G020 (FR-005).
