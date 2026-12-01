'use strict';
/**
 * src/interpreters/llm.js — LLMBackend (Jdice v0)
 *
 * ── THE "ROOM FOR AN LLM" ────────────────────────────────────────────────────
 * This class is deliberately shipped UNUSED in v0: the pipeline runs fully
 * offline on HumanQueryBackend (human.js). What a future model plugs into is
 * defined here so wiring it later is configuration-only — set three env vars
 * and go:
 *
 *     JDICE_LLM_ENDPOINT   e.g. https://api.example.com/v1/chat/completions
 *     JDICE_LLM_KEY        bearer token (read from env ONLY — never hardcode,
 *                          never commit a key; .gitignore must cover .env)
 *     JDICE_LLM_MODEL      model name (default 'jdice-v0')
 *
 * WHY THIS SHAPE: the corpus is the product. Every commitment the human
 * backend extracts is appended to data/commitments.jsonl (schema in
 * spec/SPEC-v0.1.md) and the golden battery lives in golden/battery.json.
 * A future model does not need to learn "English→Lojban" from nothing — it
 * learns the FRAME SCHEMA and the commitment-point typology from those JSONL
 * artifacts. Schema stability is a feature: the model learns the shape, not
 * the strings. Train against the log, eval against the battery.
 *
 * Contract (docs/MODULE-CONTRACT.md):
 *   class LLMBackend { constructor({endpoint, key, model}) }
 *   async proposeCandidates(text, hints) → Candidate[]
 *   throws 'llm-backend-not-configured' unless an endpoint is set.
 *
 * The request body uses the OpenAI-compatible chat-completions shape, which
 * virtually every self-hosted and commercial endpoint now accepts. Response
 * handling: we ask for JSON, try to JSON.parse the first message content,
 * and return the parsed value on success (array of candidates) — otherwise
 * the raw string, so failures are debuggable instead of silent.
 */

class LLMBackend {
  constructor({ endpoint, key, model } = {}) {
    this.endpoint = endpoint || process.env.JDICE_LLM_ENDPOINT || null;
    this.key = key || process.env.JDICE_LLM_KEY || null;
    this.model = model || process.env.JDICE_LLM_MODEL || 'jdice-v0';
    this.temperature = 0; // deterministic proposals; the corpus must be re-runnable
  }

  /**
   * proposeCandidates(inputText, lexiconHints) → Promise<Candidate[]|string>
   * lexiconHints: optional gismu-table subset / prior constraints (e.g. from
   * loadProfile()) passed through as context. The backend does not interpret
   * hints — it forwards them; the model is expected to honor the frame schema.
   */
  async proposeCandidates(text, hints) {
    if (!this.endpoint) throw new Error('llm-backend-not-configured');
    const res = await fetch(this.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.key ? { Authorization: `Bearer ${this.key}` } : {}),
      },
      body: JSON.stringify({
        model: this.model,
        temperature: this.temperature,
        messages: [
          {
            role: 'system',
            content: [
              'You are the Jdice interpretation backend: propose candidate Lojban interpretation frames for English input.',
              'Return ONLY a JSON array of candidate frames honoring the Jdice v0 frame schema:',
              '{ selbri:{type:"gismu"|"lujvo"|"fuivla",word}, placeArgs:[sumti|null], quantifiers?, tense?, negation?, modals? }.',
              'Each candidate must carry a "divergence" field naming the English span it disambiguates.',
              'Never invent place structures: use the provided lexicon hints.',
            ].join(' '),
          },
          { role: 'user', content: JSON.stringify({ input: text, lexiconHints: hints || null }) },
        ],
      }),
    });
    if (!res.ok) throw new Error(`llm-backend: HTTP ${res.status} from ${this.endpoint}`);
    const data = await res.json().catch(() => null);
    const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (typeof content !== 'string') throw new Error('llm-backend: unparseable response shape');
    try {
      return JSON.parse(content);
    } catch (e) {
      return content; // raw text — caller can inspect; better than guessing
    }
  }
}

module.exports = { LLMBackend };
