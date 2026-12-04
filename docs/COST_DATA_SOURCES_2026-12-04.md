# Echo cost data: what can be fetched today (per org / agent / call)

Source: `echo-product-context/product-context` (02-domain/data-models, 01-architecture/services/audio-bridge, 03-interfaces/integrations, 06-config). Docs are inferred from code on main and are mostly marked draft.

## 1. Cost drivers per call

| Driver | Where it is set | Cost basis |
|---|---|---|
| Telephony (Ozonetel PSTN) | per call | per minute (Ozonetel CDR) |
| Engine: **native STS** | agent `engine_preset` = `balanced` (default) → Gemini Live; or xAI Grok realtime | audio tokens in + out (≈ per minute) |
| Engine: **cascaded** STT → LLM → TTS | `high_intelligence` = Google STT + OpenAI + ElevenLabs; `cost_saver` = Soniox + DeepSeek + OpenAI TTS; `custom` = any mix | STT per audio-minute, LLM per token, TTS per character |
| Post-call analysis | `CALL_ANALYSIS_MODEL` (Gemini) on every call | tokens over the transcript |
| Signal extraction (dataload) | `GEMINI_MODEL` gemini-2.5-flash, wrong-number/busy/callback | tokens |
| WebRTC console/test calls | `calls.mode = webrtc`, `source = console` | engine cost, no telco |

## 2. What the DB has today

| Collection | Useful fields | Gives |
|---|---|---|
| `agent_definitions` | `org_id`, `key`, `engine_preset`, `engine_custom{pipeline,model,stt,llm,tts}` | **current** engine per agent |
| `calls` | `call_id`, `campaign_id`, `source`, `mode`, `started_at`, `ended_at`, `duration_seconds`, `num_turns`, `events`, `telco_code`, `disconnect_by` | billable minutes, turns, telco vs webrtc |
| campaigns / dial rows | `agent`, `provider`, `variant`, org | campaign → agent → org |
| dial intent (`custom_sid`) | `pipeline`, `stt`, `llm`, `tts`, `model_override` | **engine actually used** — but TTL 6 h, then deleted |
| `agent_call_analysis` | keyed by `call_id` | proves analysis ran (1 LLM call) |
| Ozonetel CDR (API, polled) | duration, status, recording | telco minutes source of truth |

Join path: `calls.campaign_id → campaign.agent → agent_definitions.org_id`. Console calls: org/agent linkage not documented (OPEN QUESTION).

## 3. Gaps (cannot be fetched today)

1. **Engine used per call is not persisted.** It lives only on the 6 h dial intent. Changing an agent's preset later re-prices history wrongly if we read the agent's current preset.
2. **No token / character / audio-second usage stored.** Gemini Live, OpenAI, DeepSeek return usage metadata per response; the bridge does not save it.
3. **No price table.** Vendor rates (₹/min, ₹/1M tokens, ₹/1K chars) exist nowhere in config.
4. **No Ozonetel per-call charge** stored; only duration (rate must be contractual).
5. Analysis / extraction LLM calls not attributed to a call or org.
6. Recordings on local disk; storage cost not attributable.

## 4. Ask to engineering (minimum to get agent-level cost)

On `calls` (written by audio-bridge at call end):
```
engine: { pipeline, model, stt, llm, tts, preset }   // snapshot from dial intent
org_id, agent_key                                      // denormalised, avoids joins
usage: {
  telco_seconds,                 // from CDR / hangup webhook
  sts_audio_in_tokens, sts_audio_out_tokens, sts_text_tokens,   // native
  stt_seconds, llm_in_tokens, llm_out_tokens, tts_chars,        // cascaded
  analysis_in_tokens, analysis_out_tokens
}
cost_inr: { telco, engine, analysis, total, rate_card_version }
```
Plus a `vendor_rate_cards` collection (vendor, sku, unit, ₹ rate, effective_from) so cost is computed at write time and stays stable.

## 5. Interim estimate (possible now, no code change)

`cost ≈ duration_min × (telco ₹/min + preset ₹/min) + analysis ₹/call`, with preset ₹/min taken from a manual rate card and the agent's **current** preset. Accurate only if presets were not changed in the period. Good enough for the admin prototype's agent-level cost view; label it "estimated".

## 6. Admin portal views this unlocks

- Org → Agents tab: per agent preset, calls, minutes, est. cost, cost/min, cost/connected call.
- Billing: split vendor cost into Telco / STS / STT / LLM / TTS / Analysis; filter by engine preset.
- Preset comparison: Balanced vs High intelligence vs Cost saver ₹/min and margin per plan.
