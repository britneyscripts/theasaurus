# 🏗️ Theasaurus V2 — Architecture Spec (Word Bank, Grammar Drills & Gemini Integration)

> **Status:** Design agreed, not yet implemented.
> **Supersedes:** Parts of `PRD_SPEC.md` v1.0.0 (the Phase 1 prototype). This document captures what was
> learned from auditing the V1 build and the follow-up design conversation, and specifies what V2 should
> actually do. Read this alongside the existing codebase in this folder (`index.html`, `js/*.js`,
> `css/styles.css`) — V2 is a restructure of that app, not a rewrite from scratch.

---

## 0. Why this document exists

V1 was built from `PRD_SPEC.md` but diverged from it in ways that only became visible in use:
personal error-log "integration" was 2 hand-copied entries instead of a real sync, 3 of 7 content
pillars had no ingestion UI, mastery could be faked via cloze answers instead of real production,
and — the root cause behind almost every bug reported in this project — **the app conflated "add a
word" with "author a cloze sentence."** Requiring the user to supply both the word AND a sentence
containing that word, then reusing that same sentence for every future review, produced: cards where
the target word wasn't blanked (typo/mismatch between word and sentence), cards that were just a bare
word with no sentence around it, duplicate words piling up with no dedupe check, and answers leaking
through UI elements (the Cloze card selector showing the target word). V2 fixes this at the data-model
level instead of patching symptoms.

---

## 1. Core Principle: Word Bank vs. Practice Pool

A "card" is no longer one word + one author-supplied sentence. It's two separate things:

### 1.1 Word Bank Entry (what the user creates)
```js
{
  id: "word_<id>",
  word: "spearhead",           // REQUIRED — the only required field
  category: "AI PM Technical Interviews", // OPTIONAL
  personal_context: "Used this in the RAG migration retro", // OPTIONAL, private note,
                                                              // shown on dashboard only,
                                                              // NEVER fed into an exercise
  level: "C1",                 // OPTIONAL, defaults "C1"
  card_type: "VOCAB",          // "VOCAB" | "GRAMMAR" (see §3)
  created_at: "2026-07-29T..."
  // ...existing Leitner scheduling fields unchanged: box_level, next_review_due,
  //    mastery_status, production_success_log, etc.
}
```

Capture flow: one text input (the word), submit immediately. Category and personal context sit
behind a collapsed "add details" toggle — off by default, never blocking submission.

### 1.2 Practice Pool (what the app owns and generates)
```js
{
  word_id: "word_123",
  sentences: [
    { text: "...", source: "gemini" | "dictionary" | "tatoeba", generated_at: "..." }
  ]
}
```
Cloze mode always draws from `sentences[]`, chosen at random each rep — **never** from
`personal_context`. This is what makes "add a word" and "practice a word" independent: you can add
a word with zero context and it's still practiceable, and your personal note never gets shown/hidden
in a way that spoils an exercise.

---

## 2. Enrichment Pipeline (Hybrid Sourcing — Confirmed)

On saving a word bank entry, enrichment runs in the background (non-blocking):

1. **If a Gemini API key is set** (see §5): call Gemini once, requesting ~5 example sentences at
   C1/C2 level in the user's own register (AI PM / executive / technical / journalistic — infer from
   existing category or default to neutral C1), using **structured output** so the response is
   guaranteed-parseable JSON, not free text to regex against.
2. **If no key, or the Gemini call fails** (bad key, quota, network, CORS): fall back silently to
   Tier A, free, no key required:
   - Free Dictionary API (`api.dictionaryapi.dev`) — already integrated in `js/services.js`,
     already sometimes returns `example` sentences inside `meanings[].definitions[]`. Pull all
     available examples across returned meanings.
   - Tatoeba public search (`https://tatoeba.org/en/api_v0/search?from=eng&query=<word>`) — free,
     no key, real example sentences. Use as a second free source to pad out the pool.
3. Either path populates `sentences[]`. The word is practiceable the moment this finishes — the UI
   should show a subtle "enriching…" state on the card rather than blocking the save.

This is the same mechanism for both new words going forward AND a manual "🔄 Regenerate practice
sentences" action on any existing card (useful once a Gemini key is added after cards already exist
via the free tier).

---

## 3. Grammar Rule Cards (New Content Type)

Confirmed: grammar correction is a genuinely different learning flow from vocabulary and should be
its own card type, not forced into the single-word cloze mechanic.

### 3.1 Data shape
```js
{
  id: "grammar_<content_hash>",   // see §4.2 — NOT a sequence number
  card_type: "GRAMMAR",
  rule_title: "Preposition with \"Prohibited\" & \"Other than\"",
  original_wrong: "You're totally prohibited on talk to me in other language but English.",
  improved_correct: "You are strictly prohibited from speaking to me in any language other than English.",
  grammar_tips: [
    "Prohibited takes the preposition from followed by a gerund (prohibited from speaking).",
    "For non-inclusive language comparisons, use \"any language other than English\"."
  ],
  grammar_category: "Prepositions", // inferred: Prepositions | Agreement | Articles |
                                     // Verb Forms & Gerunds | Word Choice/Collocations |
                                     // Sentence Structure | Question Formation
  // ...same Leitner scheduling fields as vocab cards, reused as-is
}
```

### 3.2 UI: one new tab, not one tab per rule
A single **"📝 Grammar Drills"** tab, structurally identical to the existing Cloze tab: one practice
screen, a dropdown selector to switch between individual rule cards. Every imported rule — from this
file or any future project's file — is one more dropdown entry, not a new tab. (Confirmed with user
— this was explicitly checked because the phrasing was ambiguous.)

### 3.3 Exercise mechanics
- **With Gemini:** isolate the specific corrected span(s) via the diff between `original_wrong` and
  `improved_correct`, generate a cloze blanking just that span — reuses the existing Cloze rendering
  code in `app.js`/`practiceEngine.js` unchanged, just fed a grammar-sourced sentence instead of a
  vocab one.
- **Without Gemini (free fallback):** a single "rewrite this correctly" production-style drill —
  show `original_wrong`, user retypes their correction, app doesn't grade strictly (grammar
  correction isn't a substring match), just reveals `improved_correct` + `grammar_tips` after
  submission as the answer key. Thinner than the Gemini path, but functional standalone.

### 3.4 Spaced mastery — the actual point of this document's last discussion
Memorizing one fixed `original_wrong` → `improved_correct` pair is exactly the failure mode the user
flagged ("mastered a rule, not just wrote it once and forgot it"). A static sentence pool (fine for
vocab) doesn't prove rule application — you'd just be pattern-matching one string.

**Decision: generate a fresh sentence from Gemini at each review**, not a fixed pool:
- On each rep where the card is due, if a Gemini key is present, request ONE new sentence that
  requires applying the same `grammar_category` rule, seeded with a random snippet of real user
  content (see §6) for vocabulary flavor so it isn't generic textbook English.
- **Cost control (confirmed default, override if desired):** cache the last 2-3 generated sentences
  per rule; only call Gemini again once the cache is exhausted, rather than one API call per single
  rep. This was flagged to the user explicitly as an API-cost tradeoff before defaulting to it.
- The underlying Leitner box scheduling (intervals, promotion/demotion on success/failure) is
  **unchanged** — only the sentence content varies per cycle, not the spacing algorithm in
  `spacedRepetition.js`.
- Free-tier fallback: no fresh generation, same static `original_wrong`/`improved_correct` pair
  reused each rep — honestly thinner, but still spaced-repeated via the existing box mechanism.

---

## 4. Multi-File Import (Vocab Error Log + Grammar Log, Any Project)

### 4.1 Format auto-detection
One generic "Import Log File" action (evolution of the existing "Sync Feedback Log" button) that
inspects each `### N. Title` block and routes by which marker pattern it finds:
- `❌ **Label:** *"..."*` / `✅ **Label:** *"..."*` → **vocab** error-log card (existing parser in
  `js/ingestion.js`, `parseFeedbackLogMarkdown`)
- `**Original:** *"..."*` / `**Improved:** *"..."*` / `**Grammar Tip(s):** ...` → **grammar** rule
  card (new parser, same block-splitting strategy: split on `\n###\s+`, the two-level `## Log Entry`
  wrapper headings don't interfere since they don't match the 3-hash split pattern)

This means the exact same button works for both file styles, and for every future project's file,
without per-project code changes — routing is by content shape, not filename or folder.

### 4.2 Collision-safe IDs — important fix vs. the current implementation
The current vocab sync uses `source_id = feedback_${sectionNumber}` (e.g. `feedback_7`). This
**breaks the moment a second file is imported** — any other project's file that also has a
"### 7. ..." entry collides with an already-imported card and silently gets skipped as a
"duplicate," or worse, numbering shifts if entries get renumbered over time (this file is already
at Batch 9/entry 23 and will keep growing).

**Fix:** derive `source_id` from a stable hash of the entry's own content
(`original_wrong + improved_correct` for grammar, `wrongText + correctText` for vocab), not from
its position in the file. Collision-proof across any number of files, and idempotent even if the
source file gets reordered or renumbered.

### 4.3 Real file locations (confirmed by inspecting the filesystem)
- The vocab error-log file currently synced into this app (`/Theasaurus/28_english_learning_feedback.md`)
  is **demo/seed content**, unrelated to the user's real log.
- The user's actual, live, growing correction log — the one that produced the grammar-format content
  pasted into this conversation — lives at:
  `/Users/evabettinaacostadepaula/alexandria/docs/28_english_learning_feedback.md`
  (currently Batch 9, entry 23, growing over time). **This is the real sync target going forward.**
- The file-picker-based import already works for files outside the Theasaurus folder (native OS
  picker, not sandboxed to this directory) — no change needed there, just re-point the user at the
  right file and keep the "select file each time to re-sync" UX (browsers can't watch a folder
  automatically without a backend).

---

## 5. Gemini API Integration Spec

Confirmed: user has a Google Gemini API key, willing to use it client-side (stored in `localStorage`
only, sent only to `generativelanguage.googleapis.com`, never elsewhere).

- **Endpoint:** `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`
- **Current GA model as of July 2026:** `gemini-3.6-flash` (Google ships new model names every few
  months — **make this an editable Settings field with that as the default, not a hardcoded
  constant**, so it doesn't silently break when Google renames things again).
- **Auth:** `x-goog-api-key: <key>` request header (current recommended method; the older `?key=`
  query param has historically also worked but the header is what's documented now).
- **Structured output (use this, don't parse free text):**
  ```json
  {
    "contents": [{ "role": "user", "parts": [{ "text": "<prompt>" }] }],
    "generationConfig": {
      "responseMimeType": "application/json",
      "responseSchema": {
        "type": "object",
        "properties": {
          "sentences": {
            "type": "array",
            "items": { "type": "object", "properties": { "text": { "type": "string" } }, "required": ["text"] }
          }
        },
        "required": ["sentences"]
      }
    }
  }
  ```
  Response: `data.candidates[0].content.parts[0].text` is a JSON string matching the schema — parse it directly, no regex extraction needed.
- **New Settings tab required:** API key input (masked), model name field (defaulting to
  `gemini-3.6-flash`, user-editable), and a "Test connection" button that makes one trivial call to
  confirm the key/model work before relying on it elsewhere.
- **Failure handling:** every Gemini call site must catch errors and fall back to the Tier A free
  path silently (toast, not a blocking alert — see V1 postmortem on why `alert()` is unreliable) —
  never leave the user stuck because a key expired or quota ran out.

---

## 6. Alexandria as Real-Content Source (Confirmed, Details)

Alexandria (`/Users/evabettinaacostadepaula/alexandria`) is the user's real personal RAG/agent
project — Python, ChromaDB, LangChain, Streamlit, "Second Brain" over Obsidian + Zotero. Separate
from a USP MBA thesis project. Relevant docs live in `alexandria/docs/` (28 numbered files covering
RAG architecture, vector math, BERT pooling, NER, framework comparisons, and the live English
feedback log itself), plus `article.md` / `article_polished.md` / `review.md` at the project root.

**Use case confirmed:** feed short random snippets of this real technical content into Gemini
prompts (both for vocab sentence generation in the "AI PM Technical Interviews" pillar and for
grammar-rule sentence generation) so practice sentences use the user's actual working vocabulary
(embeddings, Top-K, retriever, agent orchestration, etc.) instead of generic filler.

**Mechanism (static app constraint, no live folder sync possible):** a one-time (or occasionally
re-run) multi-file import — user selects a handful of Alexandria `.md` files via a multi-file
`<input type="file" multiple>` picker, extracted text gets stored locally in Theasaurus as a
"context corpus" (plain array of text chunks in `localStorage`), and Gemini prompts pull a random
chunk from that corpus as flavor text. This is a manual refresh, not a live sync — a browser has no
way to watch another folder without a backend server, which is out of scope for this static app.

---

## 7. Migration Plan for Existing V1 Data

Existing cards in `localStorage` (`theasaurus_cards_v1` key) need to survive the V2 schema change:
- `context_sentence` → copied into `personal_context` (nothing lost, just reclassified as optional
  personal note instead of the source of truth for cloze).
- `practice_sentences[]` starts empty for pre-existing cards; populate lazily — either
  automatically the first time the card is opened in Cloze mode, or via an explicit
  "🔄 Generate practice sentences" button if the user wants to control when/whether Gemini gets
  called for their existing ~22-card deck (cost visibility). **Recommend the explicit-button
  approach** so a schema migration doesn't silently trigger a batch of API calls.
- `card_type: "VOCAB"` defaults onto every existing card (all V1 cards are vocab, grammar is new in
  V2).
- Run the existing `dedupeCards()` cleanup (already shipped) once after migration, since duplicate
  vocab cards from V1's validation gaps may still be present.

---

## 8. Confirmed Decisions Recap (so nothing gets re-litigated)

| Decision | Answer |
|---|---|
| Sentence sourcing strategy | Hybrid: Gemini when key present, free Dictionary+Tatoeba fallback otherwise |
| Gemini provider | Google Gemini (not Anthropic/OpenAI) — direct browser calls work, no proxy needed |
| Grammar rules: separate tab or merged into existing tabs? | One new "Grammar Drills" tab total (not one tab per rule) |
| Grammar mastery mechanism | Fresh Gemini-generated sentence per review (not a fixed pool), same rule, new surface form |
| Generation cost control | Cache last 2-3 generated sentences per grammar rule, regenerate only once cache exhausted (confirm or override) |
| Real vocab feedback log location | `/Users/evabettinaacostadepaula/alexandria/docs/28_english_learning_feedback.md` (not the Theasaurus seed file) |
| Cross-project import | One format-detecting importer, content-hash IDs, works for any project's file without code changes |

---

## 9. Suggested Build Order

1. Settings tab + Gemini key/model storage + generic `callGemini(prompt, schema)` wrapper with
   Tier A fallback baked in.
2. Word Bank / Practice Pool data model split for vocab cards + migration of existing cards.
3. Grammar Rule card type + dual-format parser + content-hash IDs + Grammar Drills tab.
4. On-demand fresh-generation + small rotating cache for grammar review mastery.
5. Alexandria context-corpus import (multi-file picker) wired into both vocab and grammar Gemini
   prompts.

This is intentionally phased so each step is independently testable before the next one builds on it.
