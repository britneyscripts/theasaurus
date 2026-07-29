/**
 * Practice Engine for Theasaurus V2 (Project Tea-Saurus ☕🦕)
 * Controls Cloze active recall, Englishtown Production Challenges, Executive Directness evaluation,
 * and Spaced Grammar Drills.
 */

window.PracticeEngine = {
  currentQueue: [],
  currentIndex: 0,
  currentCard: null,
  currentGrammarVariant: null, // { original_wrong, improved_correct, source } -- whichever variant is on screen right now
  activeMode: "CLOZE", // "CLOZE", "PRODUCTION", or "GRAMMAR"

  /**
   * Starts a new practice session for a given category filter.
   */
  startSession: function (mode = "CLOZE", categoryFilter = "ALL") {
    this.activeMode = mode;

    let allCards = window.StorageEngine.getCards();
    if (mode === "GRAMMAR") {
      // Now respects Leitner scheduling too -- previously showed every grammar card every
      // time regardless of box_level/next_review_due, defeating the point of spaced review.
      const dueGrammarCards = window.SpacedRepetition.getDueCards(categoryFilter, "GRAMMAR");
      this.currentQueue = dueGrammarCards.length > 0
        ? dueGrammarCards
        : allCards.filter(c => c.card_type === "GRAMMAR");
    } else {
      // VOCAB queues (Cloze/Production) explicitly exclude GRAMMAR cards so they can't leak
      // into a plain-word fill-in-the-blank exercise.
      const dueCards = window.SpacedRepetition.getDueCards(categoryFilter, "VOCAB");
      this.currentQueue = dueCards.length > 0
        ? dueCards
        : (categoryFilter === "ALL" ? allCards.filter(c => c.card_type !== "GRAMMAR") : allCards.filter(c => c.category === categoryFilter && c.card_type !== "GRAMMAR"));
    }

    // Shuffle queue for active recall randomness
    this.currentQueue.sort(() => Math.random() - 0.5);

    this.currentIndex = 0;
    this.currentCard = this.currentQueue[0] || null;
    return this.currentCard;
  },

  nextCard: function () {
    if (this.currentIndex + 1 < this.currentQueue.length) {
      this.currentIndex++;
      this.currentCard = this.currentQueue[this.currentIndex];
      return this.currentCard;
    }
    this.currentCard = null;
    return null;
  },

  evaluateClozeAnswer: function (userInput) {
    if (!this.currentCard || !userInput) return { isCorrect: false, feedback: "Please enter an answer." };

    const cleanInput = userInput.trim().toLowerCase();
    const word = (this.currentCard.word || this.currentCard.target_phrase || "").toLowerCase();
    const synonyms = (this.currentCard.c1_synonyms || []).map((s) => s.toLowerCase());

    const isExactMatch = cleanInput === word;
    const isSynonymMatch = synonyms.includes(cleanInput);

    const isCorrect = isExactMatch || isSynonymMatch;

    const updatedCard = window.SpacedRepetition.processReview(this.currentCard.id, isCorrect, "CLOZE");
    this.currentCard = updatedCard;

    let feedbackText = "";
    if (isExactMatch) {
      feedbackText = `✨ Outstanding! "${this.currentCard.word}" is the exact C1/C2 target expression.`;
    } else if (isSynonymMatch) {
      feedbackText = `👏 Great job! "${cleanInput}" is a valid C1 synonym for "${this.currentCard.word}".`;
    } else {
      feedbackText = `❌ Not quite. The target phrase is "${this.currentCard.word}". Item reset to Box 1.`;
    }

    return {
      isCorrect,
      feedback: feedbackText,
      targetPhrase: this.currentCard.word,
      ipa: this.currentCard.ipa,
      card: updatedCard
    };
  },

  evaluateProductionSentence: function (userSentence) {
    if (!this.currentCard || !userSentence) return { isCorrect: false, feedback: "Please write a sentence." };

    const cleanSentence = userSentence.trim().toLowerCase();
    const word = (this.currentCard.word || this.currentCard.target_phrase || "").toLowerCase();
    const containsTarget = cleanSentence.includes(word);

    const hedgingRegex = /(i think maybe|we could try to|sort of|kind of|maybe we can|small problem|if you agree|i'm not sure but|just a little|hopefully|i guess)/i;
    const hasSoftHedging = hedgingRegex.test(userSentence);

    const passiveRegex = /\b(is|are|was|were|been|being|be)\s+\w+ed\b/i;
    const hasPassiveVoice = passiveRegex.test(userSentence);

    const meetsLength = userSentence.trim().length >= 15;
    const isClean = containsTarget && meetsLength && !hasSoftHedging && !hasPassiveVoice;
    const isCorrect = containsTarget && meetsLength;

    let updatedCard = window.SpacedRepetition.processReview(this.currentCard.id, isCorrect, "PRODUCTION");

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
      feedback = `❌ Sentence must include the target word/phrase "${this.currentCard.word}" and be at least 15 characters long.`;
    }

    return {
      isCorrect,
      isClean,
      hasSoftHedging,
      hasPassiveVoice,
      feedback,
      targetPhrase: this.currentCard.word,
      executiveExample: this.currentCard.executive_directness,
      softHedgingExample: this.currentCard.soft_hedging_contrast,
      card: updatedCard
    };
  },

  /**
   * Evaluates user's rewrite of a Grammar Rule card in the 📝 Grammar Drills tab.
   * Grades against whichever variant is actually on screen (this.currentGrammarVariant, set by
   * renderGrammarCard) -- NOT always the card's static seed pair -- since the whole point of
   * the rotating cache is that a fresh Gemini-generated sentence may be what's displayed.
   */
  evaluateGrammarRewrite: function (userInput) {
    if (!this.currentCard || !userInput) return { isCorrect: false, feedback: "Please enter your corrected sentence." };

    const variant = this.currentGrammarVariant || { improved_correct: this.currentCard.improved_correct };
    const cleanInput = userInput.trim().toLowerCase();
    const cleanAnswerKey = (variant.improved_correct || "").trim().toLowerCase();

    // Check key phrases / prepositions inside model correction
    const isExactMatch = cleanInput === cleanAnswerKey;
    const keyWords = cleanAnswerKey.split(/\s+/).filter(w => w.length > 3);
    const matchedCount = keyWords.filter(kw => cleanInput.includes(kw)).length;
    const isCloseMatch = keyWords.length > 0 && (matchedCount / keyWords.length) >= 0.75;

    const isCorrect = isExactMatch || isCloseMatch;

    const updatedCard = window.SpacedRepetition.processReview(this.currentCard.id, isCorrect, "GRAMMAR");
    this.currentCard = updatedCard;

    let feedbackText = "";
    if (isExactMatch) {
      feedbackText = `✨ Perfect Grammar Correction! Your rewrite matches the C2 target structure exactly.`;
    } else if (isCloseMatch) {
      feedbackText = `👏 Well done! Your rewrite captures the essential grammar correction key points.`;
    } else {
      feedbackText = `❌ Not quite. Compare your response carefully with the model correction answer key below. Item reset to Box 1.`;
    }

    return {
      isCorrect,
      feedback: feedbackText,
      improvedCorrect: variant.improved_correct,
      variantSource: variant.source || "seed",
      tips: this.currentCard.grammar_tips || [],
      card: updatedCard
    };
  }
};
