/**
 * Leitner 5-Box Spaced Repetition Engine for Theasaurus (Project Tea-Saurus ☕🦕)
 * Manages card promotion/demotion, interval calculations, and active recall scheduling.
 */

window.SpacedRepetition = {
  // Leitner review intervals in days
  INTERVALS: {
    1: 1,  // Box 1 -> Review due in 1 day
    2: 2,  // Box 2 -> Review due in 2 days
    3: 4,  // Box 3 -> Review due in 4 days
    4: 7,  // Box 4 -> Review due in 7 days
    5: 10  // Box 5 -> Review due in 10 days (Mastered)
  },

  /**
   * Processes a practice outcome (isCorrect: true/false).
   * Promotes card up a box on success, demotes to Box 1 on failure.
   * `mode` ("CLOZE" | "PRODUCTION") only affects scheduling bookkeeping here --
   * MASTERED status is NOT decided in this function anymore. Per the PRD, a card is only
   * MASTERED after 3 successful active PRODUCTIONS on separate days (see recordProductionSuccess).
   * Demoting on failure always clears mastery, since a failure means it's no longer solid.
   */
  processReview: function (cardId, isCorrect, mode) {
    const card = window.StorageEngine.getCardById(cardId);
    if (!card) return null;

    const now = new Date();

    if (isCorrect) {
      // Increment box level (cap at 5)
      card.box_level = Math.min(5, card.box_level + 1);
      card.success_streak = (card.success_streak || 0) + 1;
    } else {
      // Demote to Box 1 on failure and reset mastery progress -- a miss means it wasn't solid.
      card.box_level = 1;
      card.success_streak = 0;
      card.mastery_status = "LEARNING";
      card.production_success_log = [];
    }

    card.last_reviewed = now.toISOString();

    // Calculate next review due timestamp
    const daysToAdd = this.INTERVALS[card.box_level] || 1;
    const nextDue = new Date(now.getTime() + daysToAdd * 24 * 60 * 60 * 1000);
    card.next_review_due = nextDue.toISOString();

    // Persist changes
    window.StorageEngine.updateCard(card);
    return card;
  },

  /**
   * Logs a successful PRODUCTION challenge (Feature 2: Englishtown-Style Production Challenge).
   * Per spec, a word is MASTERED only after 3 successful active productions across spaced
   * intervals (Day 1 -> Day 4 -> Day 10) -- so this only counts once per calendar day, which
   * stops someone from resubmitting the same sentence 3x in a row to fake mastery.
   */
  recordProductionSuccess: function (cardId) {
    const card = window.StorageEngine.getCardById(cardId);
    if (!card) return null;

    const todayKey = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
    const log = Array.isArray(card.production_success_log) ? card.production_success_log : [];

    if (log[log.length - 1] !== todayKey) {
      log.push(todayKey);
    }
    card.production_success_log = log;

    if (log.length >= 3) {
      card.mastery_status = "MASTERED";
    }

    window.StorageEngine.updateCard(card);
    return card;
  },

  /**
   * Returns list of cards that are currently due for review or in Box 1/2 learning queue.
   * `cardTypeFilter` ("VOCAB" | "GRAMMAR") is optional -- Grammar Drills needs this too so it
   * actually respects the Leitner box intervals instead of showing every grammar card every
   * time regardless of schedule.
   */
  getDueCards: function (categoryFilter, cardTypeFilter) {
    const cards = window.StorageEngine.getCards();
    const now = new Date();

    return cards.filter((card) => {
      if (cardTypeFilter && (card.card_type || "VOCAB") !== cardTypeFilter) {
        return false;
      }
      // Filter by category if specified
      if (categoryFilter && categoryFilter !== "ALL" && card.category !== categoryFilter) {
        return false;
      }

      // Check if due or not reviewed yet
      if (!card.next_review_due) return true;
      return new Date(card.next_review_due) <= now || card.box_level === 1;
    });
  }
};
