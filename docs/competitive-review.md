# Competitive review (SNH-WD-05 repos on GitHub)

Method: searched GitHub for SNH-WD-05 / WebIntentOS / IntentOS repos (~50 relevant of ~100 hits; many "intentflow" results are unrelated). Read READMEs and file trees only; **no peer code was run, so their claims are unverified**. Reviewed 2026-12-06.

## Where peers are common vs. us
| Feature | Peers | AccessFlow |
|---|---|---|
| Plan shown as a graph (React Flow etc.) | ~10, very common | **added** (`PlanGraph`, dependency-free SVG; panel + workflow page) |
| Voice input (Web Speech API) | few | **added** (feature-detected mic button) |
| Impact figures vs manual path | few (one reports 55.6% fewer interactions) | **added** (Overview: interactions saved, labelled as modelled) |
| Role × permission matrix | a couple (one has a "simulator") | **added** (Settings) |
| Shortest-path planner (BFS/Dijkstra) | ~17 | have (Dijkstra, with manual baseline measured by the same search) |
| Hash-chained audit + verifier | ~18 | have |
| Maker-checker approval bound to scope | ~29 approval; few bind scope | have (scope-bound, voided on change) |
| Idempotency, retry, UNCERTAIN state, fault injection | common / rare | have |
| DB-level RLS, not just app checks | ~8 | have |
| Eval harness for the intent layer | rare | have (`npm run eval`) |

## Gaps remaining (not built), in value order
1. **Live deployment + demo credentials.** Many peers link a hosted demo; ours is local only. Needs a hosted Supabase project + Vercel (user accounts).
2. **Undo / rollback with before/after diff** (one peer; strongest recovery story). Flag and archive are reversible; needs undo tools, a goal kind and policy rules.
3. **Re-plan around a failed step** (alternate route) instead of retry only.
4. **Saved reusable objectives**, **execution replay**, **dark mode**, **notifications**, each seen in 1–3 peers; lower value.
5. Measured latency/benchmark page (one peer).
