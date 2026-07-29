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
      box_level: c.box_level || 1,
      last_reviewed: c.last_reviewed || null,
      next_review_due: c.next_review_due || new Date().toISOString(),
      mastery_status: c.mastery_status || "LEARNING",
      success_streak: c.success_streak || 0,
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
          box_level: c.box_level || 1,
          last_reviewed: c.last_reviewed || null,
          next_review_due: c.next_review_due || new Date().toISOString(),
          mastery_status: c.mastery_status || "LEARNING",
          success_streak: c.success_streak || 0,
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
      this.updateCard(card);
    }
    return card;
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
      if (c.mastery_status === "MASTERED" || c.box_level >= 5) {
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
