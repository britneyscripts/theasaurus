/**
 * Storage Engine for Theasaurus V2 (Project Tea-Saurus ☕🦕)
 * Manages V2 Word Bank vs Practice Pool schema, Leitner 5-Box persistence, and automatic V1 schema migration.
 */

const STORAGE_KEY = "theasaurus_cards_v1";

window.StorageEngine = {
  /**
   * Initializes and retrieves all stored cards, running V1->V2 migration if needed.
   */
  getCards: function () {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      let cards = [];
      if (!raw) {
        cards = this.normalizeV2Cards(window.SEED_CARDS || []);
        this.saveCards(cards);
        return cards;
      }
      cards = JSON.parse(raw);
      return this.migrateV1ToV2(cards);
    } catch (e) {
      console.error("Failed to load cards from LocalStorage:", e);
      return this.normalizeV2Cards(window.SEED_CARDS || []);
    }
  },

  /**
   * Normalizes seed cards into V2 schema shape.
   */
  normalizeV2Cards: function (seedCards) {
    return seedCards.map((c) => ({
      id: c.id || "word_" + Date.now() + "_" + Math.random().toString(36).substr(2, 4),
      word: c.target_phrase || c.word || "Phrase",
      target_phrase: c.target_phrase || c.word || "Phrase", // Backward compatibility alias
      category: c.category || "General C1",
      personal_context: c.context_sentence || c.personal_context || "",
      card_type: c.card_type || "VOCAB",
      ipa: c.ipa || "/.../",
      definition: c.definition || "",
      c1_synonyms: c.c1_synonyms || [],
      sentences: c.sentences || (c.context_sentence ? [{ text: c.context_sentence, source: "seed" }] : []),
      soft_hedging_contrast: c.soft_hedging_contrast || "",
      executive_directness: c.executive_directness || "",
      // Grammar-specific fields pass through untouched for card_type === "GRAMMAR"
      rule_title: c.rule_title,
      original_wrong: c.original_wrong,
      improved_correct: c.improved_correct,
      grammar_tips: c.grammar_tips,
      grammar_category: c.grammar_category,
      grammar_practice_cache: c.grammar_practice_cache || [],
      box_level: c.box_level || 1,
      last_reviewed: c.last_reviewed || null,
      next_review_due: c.next_review_due || new Date().toISOString(),
      mastery_status: c.mastery_status || "LEARNING",
      success_streak: c.success_streak || 0,
      production_success_log: c.production_success_log || [],
      tags: c.tags || ["V2"]
    }));
  },

  /**
   * Automatically migrates V1 LocalStorage schema to V2 schema.
   */
  migrateV1ToV2: function (cards) {
    let modified = false;
    const migrated = cards.map((c) => {
      if (!c.card_type || !c.sentences) {
        modified = true;
        return {
          id: c.id,
          word: c.target_phrase || c.word || "Phrase",
          target_phrase: c.target_phrase || c.word || "Phrase",
          category: c.category || "General C1",
          personal_context: c.context_sentence || c.personal_context || "",
          card_type: c.card_type || "VOCAB",
          ipa: c.ipa || "/.../",
          definition: c.definition || "",
          c1_synonyms: c.c1_synonyms || [],
          sentences: c.sentences || (c.context_sentence ? [{ text: c.context_sentence, source: "v1_migrated" }] : []),
          soft_hedging_contrast: c.soft_hedging_contrast || "",
          executive_directness: c.executive_directness || "",
          rule_title: c.rule_title,
          original_wrong: c.original_wrong,
          improved_correct: c.improved_correct,
          grammar_tips: c.grammar_tips,
          grammar_category: c.grammar_category,
          grammar_practice_cache: c.grammar_practice_cache || [],
          box_level: c.box_level || 1,
          last_reviewed: c.last_reviewed || null,
          next_review_due: c.next_review_due || new Date().toISOString(),
          mastery_status: c.mastery_status || "LEARNING",
          success_streak: c.success_streak || 0,
          // IMPORTANT: carry forward existing mastery progress -- this used to get silently
          // wiped on migration since it wasn't listed here at all.
          production_success_log: c.production_success_log || [],
          tags: c.tags || ["V1_Migrated"]
        };
      }
      return c;
    });

    if (modified) {
      this.saveCards(migrated);
    }
    return migrated;
  },

  saveCards: function (cards) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cards));
    } catch (e) {
      console.error("Failed to save cards to LocalStorage:", e);
    }
  },

  getCardById: function (id) {
    const cards = this.getCards();
    return cards.find((c) => c.id === id) || null;
  },

  updateCard: function (updatedCard) {
    const cards = this.getCards();
    const index = cards.findIndex((c) => c.id === updatedCard.id);
    if (index !== -1) {
      cards[index] = updatedCard;
      this.saveCards(cards);
    }
  },

  deleteCard: function (id) {
    const cards = this.getCards();
    const filtered = cards.filter((c) => c.id !== id);
    this.saveCards(filtered);
    return filtered;
  },

  resetCardBox: function (id) {
    const card = this.getCardById(id);
    if (card) {
      card.box_level = 1;
      card.success_streak = 0;
      card.mastery_status = "LEARNING";
      card.last_reviewed = null;
      card.next_review_due = new Date().toISOString();
      card.production_success_log = [];
      this.updateCard(card);
    }
    return card;
  },

  /**
   * Checks whether a card with this exact word already exists (case-insensitive), so
   * ingestion paths can skip duplicates instead of piling up "spearhead" x3.
   */
  cardExistsBySourceId: function (sourceId) {
    if (!sourceId) return false;
    const cards = this.getCards();
    return cards.some((c) => c.id === sourceId || c.source_id === sourceId);
  },

  /**
   * Generic card insertion used by the Ingestion Hub forms and the auto-detect log importer
   * (js/ingestion.js). Accepts either V2-shaped data (word, sentences[], card_type) or the
   * legacy shape ingestion.js still passes in a couple of spots, and normalizes either way.
   * Respects a pre-set `id` (used for content-hash IDs from the log importer) instead of
   * always minting a new one, so re-syncing the same log doesn't create duplicates.
   */
  addCard: function (newCardData) {
    const cards = this.getCards();
    const word = newCardData.word || newCardData.target_phrase || "New Phrase";

    const newCard = {
      id: newCardData.id || ("custom_" + Date.now() + "_" + Math.floor(Math.random() * 10000)),
      word: word,
      target_phrase: word,
      category: newCardData.category || "Custom Ingestion",
      card_type: newCardData.card_type || "VOCAB",
      personal_context: newCardData.personal_context || newCardData.context_sentence || "",
      ipa: newCardData.ipa || "/.../",
      definition: newCardData.definition || "User added vocabulary item.",
      c1_synonyms: newCardData.c1_synonyms || [],
      sentences: newCardData.sentences || (newCardData.context_sentence ? [{ text: newCardData.context_sentence, source: "manual_ingest" }] : []),
      soft_hedging_contrast: newCardData.soft_hedging_contrast || "",
      executive_directness: newCardData.executive_directness || "",
      rule_title: newCardData.rule_title,
      original_wrong: newCardData.original_wrong,
      improved_correct: newCardData.improved_correct,
      grammar_tips: newCardData.grammar_tips,
      grammar_category: newCardData.grammar_category,
      grammar_practice_cache: newCardData.grammar_practice_cache || [],
      box_level: 1,
      last_reviewed: null,
      next_review_due: new Date().toISOString(),
      mastery_status: "LEARNING",
      success_streak: 0,
      production_success_log: [],
      tags: newCardData.tags || ["Custom"]
    };
    cards.unshift(newCard);
    this.saveCards(cards);
    return newCard;
  },

  /**
   * Cleans up duplicate cards sharing the same word (trimmed, case-insensitive) -- the mess
   * left behind by ingestion attempts made before duplicate-checking existed. Keeps the single
   * best card per group (MASTERED > higher box level > more production progress > richer data)
   * and deletes the rest.
   */
  dedupeCards: function () {
    const cards = this.getCards();
    const groups = new Map();

    cards.forEach((card) => {
      const key = (card.word || card.target_phrase || "").trim().toLowerCase();
      if (!key) return;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(card);
    });

    const keepIds = new Set();
    let removedCount = 0;

    groups.forEach((group) => {
      if (group.length === 1) {
        keepIds.add(group[0].id);
        return;
      }
      const sorted = [...group].sort((a, b) => {
        const masteryScore = (c) => (c.mastery_status === "MASTERED" ? 1 : 0);
        const progressScore = (c) => (c.production_success_log || []).length;
        const qualityScore = (c) => (c.ipa && c.ipa !== "/.../" ? 1 : 0) + (c.definition ? 1 : 0) + (c.sentences || []).length;

        return (
          masteryScore(b) - masteryScore(a) ||
          (b.box_level || 1) - (a.box_level || 1) ||
          progressScore(b) - progressScore(a) ||
          qualityScore(b) - qualityScore(a)
        );
      });

      keepIds.add(sorted[0].id);
      removedCount += sorted.length - 1;
    });

    const deduped = cards.filter((c) => keepIds.has(c.id));
    this.saveCards(deduped);

    return { removedCount, remainingCount: deduped.length };
  },

  /**
   * V2 1-Click Word Bank Entry Creation.
   * Immediately saves the card, then kicks off non-blocking background sentence enrichment.
   */
  addWordBankEntry: function (word, category = "General C1", personalContext = "") {
    const cards = this.getCards();
    const cleanWord = word.trim();

    // Check deduplication
    const existing = cards.find(c => c.word.toLowerCase() === cleanWord.toLowerCase());
    if (existing) {
      return { card: existing, isDuplicate: true };
    }

    const newCard = {
      id: "word_" + Date.now(),
      word: cleanWord,
      target_phrase: cleanWord,
      category: category || "General C1",
      personal_context: personalContext || "",
      card_type: "VOCAB",
      ipa: "/.../",
      definition: `Vocabulary entry for "${cleanWord}".`,
      c1_synonyms: [],
      sentences: [], // Populated non-blockingly
      is_enriching: true,
      box_level: 1,
      last_reviewed: null,
      next_review_due: new Date().toISOString(),
      mastery_status: "LEARNING",
      success_streak: 0,
      production_success_log: [],
      tags: ["WordBank"]
    };

    cards.unshift(newCard);
    this.saveCards(cards);

    // Non-blocking background enrichment
    setTimeout(async () => {
      try {
        const sentences = await window.AppServices.enrichWordSentences(cleanWord, category);
        const dictEntry = await window.AppServices.fetchDictionaryEntry(cleanWord);
        const synonyms = await window.AppServices.fetchSynonyms(cleanWord);

        const cardToUpdate = this.getCardById(newCard.id);
        if (cardToUpdate) {
          cardToUpdate.sentences = sentences;
          cardToUpdate.c1_synonyms = synonyms;
          if (dictEntry) {
            cardToUpdate.ipa = dictEntry.phonetic || (dictEntry.phonetics && dictEntry.phonetics[0] ? dictEntry.phonetics[0].text : cardToUpdate.ipa);
            if (dictEntry.meanings && dictEntry.meanings[0] && dictEntry.meanings[0].definitions[0]) {
              cardToUpdate.definition = dictEntry.meanings[0].definitions[0].definition;
            }
          }
          cardToUpdate.is_enriching = false;
          this.updateCard(cardToUpdate);

          if (window.onCardEnriched) {
            window.onCardEnriched(cardToUpdate);
          }
        }
      } catch (e) {
        console.warn("Background enrichment failed:", e);
      }
    }, 10);

    return { card: newCard, isDuplicate: false };
  },

  /**
   * Manually regenerates practice sentences for an existing card.
   */
  regenerateCardSentences: async function (id) {
    const card = this.getCardById(id);
    if (!card) return null;

    card.is_enriching = true;
    this.updateCard(card);

    const sentences = await window.AppServices.enrichWordSentences(card.word, card.category);
    card.sentences = sentences;
    card.is_enriching = false;
    this.updateCard(card);
    return card;
  },

  resetToDefault: function () {
    localStorage.removeItem(STORAGE_KEY);
    return this.getCards();
  },

  // In-memory only (never persisted) -- guards against firing multiple concurrent Gemini
  // calls for the same grammar card while a background top-up is already in flight.
  _refillingGrammarIds: new Set(),

  /**
   * Picks which sentence pair to display for a Grammar Drill review: uniformly at random
   * from the card's static seed pair plus any Gemini-generated variants cached on it. This is
   * what makes grammar mastery real instead of memorization -- you get a different sentence
   * testing the same rule each time the cache has grown, not the same fixed pair forever.
   * Also triggers a background (non-blocking) top-up when the cache is running low and a
   * Gemini key is configured, so the pool grows over time without calling the API every rep.
   */
  pickGrammarPracticeVariant: function (cardId) {
    const card = this.getCardById(cardId);
    if (!card) return null;

    const cache = Array.isArray(card.grammar_practice_cache) ? card.grammar_practice_cache : [];
    const pool = [{ original_wrong: card.original_wrong, improved_correct: card.improved_correct, source: "seed" }].concat(cache);
    const picked = pool[Math.floor(Math.random() * pool.length)];

    this._maybeRefillGrammarCache(card, cache);

    return picked;
  },

  _maybeRefillGrammarCache: function (card, cache) {
    const settings = window.AppServices ? window.AppServices.getSettings() : { apiKey: "" };
    if (cache.length >= 2 || !settings.apiKey || this._refillingGrammarIds.has(card.id)) return;

    this._refillingGrammarIds.add(card.id);
    Promise.resolve()
      .then(() => window.AppServices.enrichGrammarVariant(card))
      .then((variant) => {
        if (variant) {
          const freshCard = this.getCardById(card.id);
          if (freshCard) {
            const updatedCache = Array.isArray(freshCard.grammar_practice_cache) ? freshCard.grammar_practice_cache : [];
            updatedCache.push(variant);
            freshCard.grammar_practice_cache = updatedCache.slice(-3); // cap the pool at 3
            this.updateCard(freshCard);
          }
        }
      })
      .catch((e) => console.warn("Grammar cache refill failed:", e))
      .finally(() => this._refillingGrammarIds.delete(card.id));
  },

  getStats: function () {
    const cards = this.getCards();
    const stats = {
      total: cards.length,
      box1: 0,
      box2: 0,
      box3: 0,
      box4: 0,
      box5: 0,
      mastered: 0,
      due: 0
    };

    const now = new Date();
    cards.forEach((c) => {
      // Reaching Box 5 only means it's due for review less often (Leitner scheduling) --
      // it does NOT by itself mean MASTERED. Mastery requires 3 spaced PRODUCTION successes
      // (see spacedRepetition.recordProductionSuccess), so only trust that flag here.
      if (c.mastery_status === "MASTERED") {
        stats.mastered++;
      }
      if (c.box_level >= 1 && c.box_level <= 5) {
        stats["box" + c.box_level]++;
      }
      if (!c.next_review_due || new Date(c.next_review_due) <= now) {
        stats.due++;
      }
    });

    return stats;
  }
};
