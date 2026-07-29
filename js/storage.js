/**
 * Storage Engine for Theasaurus (Project Tea-Saurus ☕🦕)
 * Manages Leitner 5-Box persistence, review histories, card additions, and data export.
 */

const STORAGE_KEY = "theasaurus_cards_v1";

window.StorageEngine = {
  /**
   * Initializes and retrieves all stored cards, pre-seeding if empty.
   */
  getCards: function () {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        this.saveCards(window.SEED_CARDS || []);
        return window.SEED_CARDS || [];
      }
      return JSON.parse(raw);
    } catch (e) {
      console.error("Failed to load cards from LocalStorage:", e);
      return window.SEED_CARDS || [];
    }
  },

  /**
   * Saves card collection to LocalStorage.
   */
  saveCards: function (cards) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cards));
    } catch (e) {
      console.error("Failed to save cards to LocalStorage:", e);
    }
  },

  /**
   * Retrieves a single card by ID.
   */
  getCardById: function (id) {
    const cards = this.getCards();
    return cards.find((c) => c.id === id) || null;
  },

  /**
   * Updates an existing card by ID.
   */
  updateCard: function (updatedCard) {
    const cards = this.getCards();
    const index = cards.findIndex((c) => c.id === updatedCard.id);
    if (index !== -1) {
      cards[index] = updatedCard;
      this.saveCards(cards);
    }
  },

  /**
   * Deletes a card by ID.
   */
  deleteCard: function (id) {
    const cards = this.getCards();
    const filtered = cards.filter((c) => c.id !== id);
    this.saveCards(filtered);
    return filtered;
  },

  /**
   * Resets a specific card back to Leitner Box 1, including production mastery progress.
   */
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
   * Checks whether a card ingested from an external source (e.g. the feedback log file)
   * has already been imported, so re-syncing the same file doesn't create duplicates.
   */
  cardExistsBySourceId: function (sourceId) {
    if (!sourceId) return false;
    const cards = this.getCards();
    return cards.some((c) => c.source_id === sourceId);
  },

  /**
   * Adds a new card to the database (in Box 1).
   */
  addCard: function (newCardData) {
    const cards = this.getCards();
    const newCard = {
      id: "custom_" + Date.now() + "_" + Math.floor(Math.random() * 10000),
      source_id: newCardData.source_id || null,
      target_phrase: newCardData.target_phrase || "New Phrase",
      ipa: newCardData.ipa || "/.../",
      category: newCardData.category || "Custom Ingestion",
      definition: newCardData.definition || "User added vocabulary item.",
      c1_synonyms: newCardData.c1_synonyms || [],
      cloze_template: newCardData.cloze_template || "Sample sentence with {target}.",
      context_sentence: newCardData.context_sentence || "Sample sentence with target.",
      soft_hedging_contrast: newCardData.soft_hedging_contrast || "",
      executive_directness: newCardData.executive_directness || "",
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
   * Resets database back to default seed dataset.
   */
  resetToDefault: function () {
    localStorage.removeItem(STORAGE_KEY);
    return this.getCards();
  },

  /**
   * Cleans up duplicate cards that share the same target phrase (trimmed, case-insensitive) --
   * the mess left behind by ingestion/sync attempts before duplicate-checking existed. For each
   * group of duplicates it keeps the single best card (MASTERED > higher box level > more
   * progress made > the one with a real definition/IPA filled in) and deletes the rest.
   * Returns { removedCount, remainingCount, removedPhrases }.
   */
  dedupeCards: function () {
    const cards = this.getCards();
    const groups = new Map();

    cards.forEach((card) => {
      const key = (card.target_phrase || "").trim().toLowerCase();
      if (!key) return;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(card);
    });

    const keepIds = new Set();
    const removedPhrases = [];

    groups.forEach((group) => {
      if (group.length === 1) {
        keepIds.add(group[0].id);
        return;
      }
      const sorted = [...group].sort((a, b) => {
        const masteryScore = (c) => (c.mastery_status === "MASTERED" ? 1 : 0);
        const progressScore = (c) => (c.production_success_log || []).length;
        const qualityScore = (c) => (c.ipa && c.ipa !== "/.../" ? 1 : 0) + (c.definition ? 1 : 0);

        return (
          masteryScore(b) - masteryScore(a) ||
          (b.box_level || 1) - (a.box_level || 1) ||
          progressScore(b) - progressScore(a) ||
          qualityScore(b) - qualityScore(a)
        );
      });

      keepIds.add(sorted[0].id);
      sorted.slice(1).forEach(() => removedPhrases.push(sorted[0].target_phrase));
    });

    const deduped = cards.filter((c) => keepIds.has(c.id));
    this.saveCards(deduped);

    return {
      removedCount: cards.length - deduped.length,
      remainingCount: deduped.length,
      removedPhrases
    };
  },

  /**
   * Generates box level distribution count (Box 1-5 & Mastered).
   */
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
      // Reaching Box 5 just means it's due for review less often (Leitner scheduling) --
      // it does NOT by itself mean MASTERED. Per spec, mastery requires 3 spaced PRODUCTION
      // successes (see spacedRepetition.recordProductionSuccess), so only trust that flag here.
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
