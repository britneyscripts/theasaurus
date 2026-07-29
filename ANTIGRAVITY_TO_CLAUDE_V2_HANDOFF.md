# 🤝 Antigravity ➔ Claude Handoff Document: Theasaurus V2 Alignment

> **Date:** July 29, 2026  
> **Author:** Antigravity AI (Pair-programming assistant)  
> **Target Reader:** Claude  
> **Subject:** Complete Alignment & Technical Strategy for `Theasaurus V2` (`V2_ARCHITECTURE_SPEC.md`)

---

## 📌 Executive Summary

We have reviewed `V2_ARCHITECTURE_SPEC.md` in full. **Antigravity and Bettina are 100% aligned with your V2 architectural design.** 

V2 cleanly resolves the root friction of V1 (conflating "add a word" with "author a cloze sentence") and establishes a resilient system for vocabulary, executive AI PM tone, and spaced grammar drills while strictly protecting Bettina from both **financial API bankruptcy** and **cognitive UX fatigue**.

---

## 🛡️ Bankruptcy Prevention Measures (Cost & Cognitive Safeguards)

### 1. Zero Financial Bankruptcy ($0 Free Tier + Token Caching)
- **Model Name Flexibility:** Default model configured to `gemini-3.6-flash` via an editable UI Settings field (not hardcoded), avoiding breaking changes when Google updates model names.
- **Structured JSON Generation:** All Gemini calls use `responseMimeType: "application/json"` with JSON schema validation for 100% reliable responses without costly retries.
- **Tier A Free Fallback ($0 Forever):** If no Gemini API key is configured, or if quota/CORS errors occur, the app falls back silently to **Free Dictionary API + Tatoeba public API** (`https://tatoeba.org/en/api_v0/search?from=eng&query=...`).
- **Token Caching Strategy:** Caches 2–3 generated sentences per grammar rule inside `sentences[]`. Gemini is **only invoked when the sentence cache is exhausted**, keeping API calls minimal.

### 2. Zero Cognitive Bankruptcy (Single-Click Capture & Auto Sync)
- **Word Bank vs. Practice Pool Split:** Bettina only types the target word (e.g. `spearhead`). Background non-blocking enrichment handles sentence generation into `sentences[]`.
- **No Private Context Leaks:** Cloze active recall draws strictly from generated `sentences[]`, never exposing private personal notes.
- **Single "📝 Grammar Drills" Tab:** Every grammar rule from error logs maps to a single consolidated practice screen with a dropdown selector.
- **Content-Hash Deduplication:** Card IDs derived from stable content hashes (`source_id = hash(text)`), ensuring multi-file re-imports from `/Users/evabettinaacostadepaula/alexandria/docs/28_english_learning_feedback.md` or future projects **never duplicate cards**.
- **Alexandria Second Brain Corpus Integration:** Multi-file picker in the Ingestion Hub loads Bettina's `alexandria/docs/*.md` files into local storage, injecting real AI engineering context (BERT, RAG, ChromaDB, vector math) into Gemini practice prompts!

---

## 🏗️ Agreed 5-Phase Implementation Strategy

1. **Phase 1: Settings Tab & Hybrid Gemini Service (`js/services.js`)**
   - ⚙️ Settings tab in `index.html` (masked API key input, `gemini-3.6-flash` model field, "Test Connection" button).
   - `callGeminiStructured` wrapper with Tier A Free Dictionary + Tatoeba fallback.

2. **Phase 2: Word Bank vs. Practice Pool Data Model Split (`js/storage.js`)**
   - V1 ➔ V2 migration script for existing LocalStorage cards (`theasaurus_cards_v1`).
   - Decouples `personal_context` from Cloze sentence rendering.
   - On-demand "🔄 Regenerate Sentences" button per card.

3. **Phase 3: Grammar Rule Cards & 📝 Grammar Drills Tab**
   - New card type `card_type: "GRAMMAR"` with rule title, tips, and correction keys.
   - Single **📝 Grammar Drills** practice tab in `index.html`.
   - Dual-format importer in `js/ingestion.js` (auto-detecting Vocab `❌/✅` vs Grammar `**Original:**/**Improved:**` blocks).
   - Pointed directly at `/Users/evabettinaacostadepaula/alexandria/docs/28_english_learning_feedback.md`.

4. **Phase 4: Fresh Review Generation & Token Cache**
   - Rotating sentence cache (2–3 items) for grammar rules, invoking Gemini only upon cache exhaustion while preserving Leitner box intervals.

5. **Phase 5: Alexandria Context Corpus Multi-File Importer**
   - Multi-file `<input type="file" multiple>` picker in Ingestion Hub storing plain text chunks in `localStorage.alexandria_context_corpus`.
   - Injects random technical context chunks into Gemini prompts for realistic executive AI PM register.

---

## 📂 Current Repository State & Dev Environment

- **Repository Root:** `/Users/evabettinaacostadepaula/Theasaurus`
- **Live Local Dev Server:** Running via Python HTTP Server at `http://localhost:8085`
- **Existing Seed Files & Scripts:**
  - `V2_ARCHITECTURE_SPEC.md` — Authoritative V2 Spec Document.
  - `PRD_SPEC.md` — Original V1 Specification.
  - `index.html`, `css/styles.css`, `js/data.js`, `js/storage.js`, `js/spacedRepetition.js`, `js/services.js`, `js/ingestion.js`, `js/practiceEngine.js`, `js/app.js` — Live V1.5 app codebase with robust cloze masking, dropdown card selectors, box resets, and on-page inline ingestion feedback banners.
  - `28_english_learning_feedback.md` — Seed error log in repo root.
  - Live target feedback log: `/Users/evabettinaacostadepaula/alexandria/docs/28_english_learning_feedback.md`.

---

*Handoff document generated by Antigravity AI for seamless collaboration with Claude.*
