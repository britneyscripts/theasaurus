/**
 * Practice Engine for Theasaurus (Project Tea-Saurus ☕🦕)
 * Controls Cloze active recall, Englishtown Production Challenges, and Executive Directness evaluation.
 */

window.PracticeEngine = {
  currentQueue: [],
  currentIndex: 0,
  currentCard: null,
  activeMode: "CLOZE", // "CLOZE" or "PRODUCTION"

  /**
   * Starts a new practice session for a given category filter.
   */
  startSession: function (mode = "CLOZE", categoryFilter = "ALL") {
    this.activeMode = mode;
    this.currentQueue = window.SpacedRepetition.getDueCards(categoryFilter);

    // If no due cards, fall back to all cards for infinite practice mode
    if (this.currentQueue.length === 0) {
      const allCards = window.StorageEngine.getCards();
      this.currentQueue = categoryFilter === "ALL" 
        ? allCards 
        : allCards.filter(c => c.category === categoryFilter);
    }

    // Shuffle queue for active recall randomness
    this.currentQueue.sort(() => Math.random() - 0.5);

    this.currentIndex = 0;
    this.currentCard = this.currentQueue[0] || null;
    return this.currentCard;
  },

  /**
   * Advances to the next card in the active review session.
   */
  nextCard: function () {
    if (this.currentIndex + 1 < this.currentQueue.length) {
      this.currentIndex++;
      this.currentCard = this.currentQueue[this.currentIndex];
      return this.currentCard;
    }
    // Queue complete
    this.currentCard = null;
    return null;
  },

  /**
   * Validates a Cloze answer against the target phrase or acceptable synonyms.
   */
  evaluateClozeAnswer: function (userInput) {
    if (!this.currentCard || !userInput) return { isCorrect: false, feedback: "Please enter an answer." };

    const cleanInput = userInput.trim().toLowerCase();
    const target = this.currentCard.target_phrase.toLowerCase();
    const synonyms = (this.currentCard.c1_synonyms || []).map((s) => s.toLowerCase());

    const isExactMatch = cleanInput === target;
    const isSynonymMatch = synonyms.includes(cleanInput);

    const isCorrect = isExactMatch || isSynonymMatch;

    // Process Leitner 5-Box promotion or demotion (cloze mode never grants MASTERED --
    // only 3 spaced PRODUCTION successes do, per spec)
    const updatedCard = window.SpacedRepetition.processReview(this.currentCard.id, isCorrect, "CLOZE");
    this.currentCard = updatedCard;

    let feedbackText = "";
    if (isExactMatch) {
      feedbackText = `✨ Outstanding! "${this.currentCard.target_phrase}" is the exact C1/C2 target expression.`;
    } else if (isSynonymMatch) {
      feedbackText = `👏 Great job! "${cleanInput}" is a valid C1 synonym for "${this.currentCard.target_phrase}".`;
    } else {
      feedbackText = `❌ Not quite. The target phrase is "${this.currentCard.target_phrase}". Item reset to Box 1.`;
    }

    return {
      isCorrect,
      feedback: feedbackText,
      targetPhrase: this.currentCard.target_phrase,
      ipa: this.currentCard.ipa,
      card: updatedCard
    };
  },

  /**
   * Evaluates an original sentence written by the user in the Production Challenge.
   * NOTE ON SCOPE: this is a rule-based check (target phrase present, minimum length,
   * soft-hedging phrases, passive-voice heuristic) -- NOT full grammar/context scoring.
   * Real automated grammar & context scoring is Phase 3 on the roadmap (needs an actual
   * language model). We say so in the feedback so this doesn't look like more than it is.
   */
  evaluateProductionSentence: function (userSentence) {
    if (!this.currentCard || !userSentence) return { isCorrect: false, feedback: "Please write a sentence." };

    const cleanSentence = userSentence.trim().toLowerCase();
    const target = this.currentCard.target_phrase.toLowerCase();
    const containsTarget = cleanSentence.includes(target);

    // Soft hedging detectors (e.g. "i think maybe", "we could try to", "a small problem", "if possible")
    const hedgingRegex = /(i think maybe|we could try to|sort of|kind of|maybe we can|small problem|if you agree|i'm not sure but|just a little|hopefully|i guess)/i;
    const hasSoftHedging = hedgingRegex.test(userSentence);

    // Passive voice heuristic (e.g. "was deployed", "is being reviewed", "has been fixed")
    // -- this is a heuristic regex, not a real parser, so it will miss/misfire on edge cases.
    const passiveRegex = /\b(is|are|was|were|been|being|be)\s+\w+ed\b/i;
    const hasPassiveVoice = passiveRegex.test(userSentence);

    const meetsLength = userSentence.trim().length >= 15;
    const isClean = containsTarget && meetsLength && !hasSoftHedging && !hasPassiveVoice;
    const isCorrect = containsTarget && meetsLength;

    // Process Leitner review scheduling
    let updatedCard = window.SpacedRepetition.processReview(this.currentCard.id, isCorrect, "PRODUCTION");

    // Only a CLEAN executive-style production (no hedging, no passive voice) counts toward
    // the 3-spaced-successes mastery requirement -- a technically-correct-but-hedgy sentence
    // doesn't prove you've internalized the direct C2 tone yet.
    if (isClean) {
      updatedCard = window.SpacedRepetition.recordProductionSuccess(this.currentCard.id);
    }
    this.currentCard = updatedCard;

    const progress = (updatedCard.production_success_log || []).length;

    let feedback = "";
    if (isClean) {
      feedback = `🚀 Excellent Executive Production! Direct, active-voice C2 phrasing. Mastery progress: ${Math.min(progress, 3)}/3 spaced production successes.`;
    } else if (isCorrect && hasSoftHedging) {
      feedback = `⚠️ Target phrase included, but soft hedging detected. Eliminate hedging for senior Anglo-American PM directness -- this rep won't count toward mastery.`;
    } else if (isCorrect && hasPassiveVoice) {
      feedback = `⚠️ Target phrase included, but this reads as passive voice. Rewrite in active voice ("I will spearhead..." not "...was spearheaded by...") -- this rep won't count toward mastery.`;
    } else {
      feedback = `❌ Sentence must include the exact target phrase "${this.currentCard.target_phrase}" and be at least 15 characters long.`;
    }

    feedback += ` (Automated check: phrase usage, hedging & passive-voice detection only -- not full grammar scoring. That's planned for Phase 3.)`;

    return {
      isCorrect,
      isClean,
      hasSoftHedging,
      hasPassiveVoice,
      feedback,
      targetPhrase: this.currentCard.target_phrase,
      executiveExample: this.currentCard.executive_directness,
      softHedgingExample: this.currentCard.soft_hedging_contrast,
      card: updatedCard
    };
  }
};
