/**
 * Main Controller & Event Dispatcher for Theasaurus V2 (Project Tea-Saurus ☕🦕)
 * Handles tab navigation, UI updates, Settings, 1-Click Word Bank capture,
 * Grammar Drills, Auto-Detect Error Log sync, and Alexandria Second Brain Corpus import.
 */

document.addEventListener("DOMContentLoaded", () => {
  // Initialize Storage Engine & UI Stats
  updateDashboardStats();
  renderDashboardCards();
  populateDropdowns();
  loadSettingsUI();
  updateAlexandriaStatusDisplay();

  let currentAudioRate = 1.0;

  function escapeRegExp(string) {
    return (string || "").replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  window.onCardEnriched = function (card) {
    updateDashboardStats();
    renderDashboardCards();
    populateDropdowns();
  };

  function loadSettingsUI() {
    const settings = window.AppServices.getSettings();
    const keyInput = document.getElementById("setting-gemini-key");
    const modelInput = document.getElementById("setting-gemini-model");

    if (keyInput) keyInput.value = settings.apiKey || "";
    if (modelInput) modelInput.value = settings.model || "gemini-3.6-flash";
  }

  function updateAlexandriaStatusDisplay() {
    const statusEl = document.getElementById("alexandria-corpus-status");
    if (!statusEl) return;
    try {
      const raw = localStorage.getItem("alexandria_context_corpus");
      if (raw) {
        const chunks = JSON.parse(raw);
        statusEl.textContent = `✅ Corpus Active: ${chunks.length} technical context chunks loaded.`;
        return;
      }
    } catch (e) {}
    statusEl.textContent = `💡 Corpus Empty. Click "Import Alexandria Docs" to load technical context files.`;
  }

  // -------------------------------------------------------------
  // TAB NAVIGATION SWITCHER
  // -------------------------------------------------------------
  const navTabs = document.querySelectorAll(".nav-tab");
  const tabContents = document.querySelectorAll(".tab-content");

  navTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const targetTabId = tab.getAttribute("data-tab");

      navTabs.forEach((t) => t.classList.remove("active"));
      tabContents.forEach((c) => c.classList.remove("active"));

      tab.classList.add("active");
      const targetEl = document.getElementById(targetTabId);
      if (targetEl) targetEl.classList.add("active");

      populateDropdowns();

      if (targetTabId === "cloze-tab") {
        initClozeSession();
      } else if (targetTabId === "production-tab") {
        initProductionSession();
      } else if (targetTabId === "grammar-tab") {
        initGrammarSession();
      } else if (targetTabId === "shadowing-tab") {
        initShadowingStudio();
      }
    });
  });

  // IMPORTANT: the Cloze selector must NEVER show the word -- that's the answer to the
  // fill-in-the-blank exercise directly below it. Production/Shadowing/Grammar selectors DO
  // show identifying text, since those modes require already knowing the word/rule (you're
  // producing or pronouncing it, or picking which rule to drill -- not guessing it).
  function populateDropdowns() {
    const cards = window.StorageEngine.getCards();

    const clozeSelect = document.getElementById("cloze-card-select");
    const prodSelect = document.getElementById("prod-card-select");
    const grammarSelect = document.getElementById("grammar-card-select");
    const shadowingSelect = document.getElementById("shadowing-card-select");

    const vocabCards = cards.filter(c => c.card_type !== "GRAMMAR");
    const grammarCards = cards.filter(c => c.card_type === "GRAMMAR");

    if (clozeSelect) {
      clozeSelect.innerHTML = vocabCards.map((c, i) => `<option value="${c.id}">Card ${i + 1} — ${c.category} (Box ${c.box_level})</option>`).join("");
    }
    if (prodSelect) {
      prodSelect.innerHTML = vocabCards.map(c => `<option value="${c.id}">${c.word || c.target_phrase} (Box ${c.box_level} - ${c.category})</option>`).join("");
    }
    if (shadowingSelect) {
      shadowingSelect.innerHTML = vocabCards.map(c => `<option value="${c.id}">${c.word || c.target_phrase} (Box ${c.box_level} - ${c.category})</option>`).join("");
    }
    if (grammarSelect) {
      grammarSelect.innerHTML = grammarCards.map(c => `<option value="${c.id}">${c.rule_title || c.word} (Box ${c.box_level} - ${c.grammar_category || "Grammar"})</option>`).join("");
    }
  }

  // -------------------------------------------------------------
  // TOAST NOTIFICATIONS (non-blocking, unlike alert()/confirm() which browsers silently
  // mute after a couple of dismissals -- that muting is what made the Hint button and
  // several ingestion errors look "broken" earlier in this project)
  // -------------------------------------------------------------
  window.showToast = function showToast(message) {
    let toast = document.getElementById("app-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "app-toast";
      toast.className = "app-toast";
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toast._hideTimer);
    toast._hideTimer = setTimeout(() => {
      toast.classList.remove("show");
    }, 2600);
  };

  // -------------------------------------------------------------
  // DASHBOARD & CARDS RENDERER
  // -------------------------------------------------------------
  function updateDashboardStats() {
    const stats = window.StorageEngine.getStats();
    document.getElementById("stat-total").textContent = stats.total;
    document.getElementById("stat-due").textContent = stats.due;
    document.getElementById("stat-mastered").textContent = stats.mastered;

    const max = Math.max(1, stats.total);
    document.getElementById("bar-b1").style.width = `${(stats.box1 / max) * 100}%`;
    document.getElementById("bar-b2").style.width = `${(stats.box2 / max) * 100}%`;
    document.getElementById("bar-b3").style.width = `${(stats.box3 / max) * 100}%`;
    document.getElementById("bar-b4").style.width = `${(stats.box4 / max) * 100}%`;
    document.getElementById("bar-b5").style.width = `${(stats.box5 / max) * 100}%`;
  }

  function renderDashboardCards() {
    const container = document.getElementById("cards-grid-container");
    const categoryFilter = document.getElementById("category-filter").value;
    const cards = window.StorageEngine.getCards();

    container.innerHTML = "";

    const filteredCards = categoryFilter === "ALL" 
      ? cards 
      : cards.filter(c => c.category === categoryFilter || c.grammar_category === categoryFilter);

    if (filteredCards.length === 0) {
      container.innerHTML = `<p style="color: var(--text-muted); grid-column: 1/-1;">No cards found for this category filter.</p>`;
      return;
    }

    filteredCards.forEach((card) => {
      const isGrammar = card.card_type === "GRAMMAR";
      const title = isGrammar ? (card.rule_title || card.word) : (card.word || card.target_phrase);
      const sentenceCount = (card.sentences || []).length;
      const sampleSentence = isGrammar ? (card.improved_correct || "") : (card.sentences && card.sentences[0] ? card.sentences[0].text : (card.personal_context || "No sentence yet"));

      const cardEl = document.createElement("div");
      cardEl.className = "vocab-card";
      cardEl.innerHTML = `
        <div>
          <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.75rem;">
            <span class="category-badge" style="${isGrammar ? 'background: rgba(139,92,246,0.15); color: #c084fc; border-color: rgba(139,92,246,0.3);' : ''}">${isGrammar ? (card.grammar_category || "Grammar Rule") : card.category}</span>
            <span class="box-badge">Box ${card.box_level} ${card.mastery_status === "MASTERED" ? "⭐" : ""}</span>
          </div>
          <div style="margin-bottom: 0.5rem;">
            <span class="vocab-phrase">${title}</span>
            <span class="vocab-ipa">${card.ipa || ""}</span>
          </div>

          ${isGrammar ? `
            <div style="font-size: 0.85rem; color: #fca5a5; background: rgba(239,68,68,0.1); padding: 0.5rem; border-radius: var(--radius-sm); margin-bottom: 0.5rem;">
              ❌ Original: "${card.original_wrong || ""}"
            </div>
            <div style="font-size: 0.85rem; color: #a7f3d0; background: rgba(16,185,129,0.1); padding: 0.5rem; border-radius: var(--radius-sm); margin-bottom: 0.5rem;">
              ✅ Model Key: "${card.improved_correct || ""}"
            </div>
          ` : `
            <p style="font-size: 0.9rem; color: var(--text-secondary); margin-bottom: 0.75rem;">${card.definition || ""}</p>
            ${card.personal_context ? `<div style="font-size: 0.8rem; color: var(--tea-amber-bright); margin-bottom: 0.5rem;">📌 Personal Note: "${card.personal_context}"</div>` : ''}
            <div style="font-size: 0.9rem; font-style: italic; color: var(--text-primary); background: rgba(0,0,0,0.2); padding: 0.6rem; border-radius: var(--radius-sm);">
              "${sampleSentence}"
              <span style="display: block; font-size: 0.75rem; color: var(--saurus-emerald-bright); margin-top: 0.2rem;">Practice Pool: ${sentenceCount} sentences</span>
            </div>
          `}
        </div>
        <div style="margin-top: 1rem; display: flex; justify-content: space-between; align-items: center;">
          <button class="btn btn-secondary btn-speak-card" data-phrase="${title}" style="padding: 0.3rem 0.7rem; font-size: 0.85rem;">
            🔊 Speak
          </button>
          <div style="display: flex; gap: 0.4rem;">
            ${!isGrammar ? `<button class="btn btn-secondary btn-regen-card" data-id="${card.id}" style="padding: 0.3rem 0.6rem; font-size: 0.8rem;" title="Regenerate Practice Sentences">🔄 Pool</button>` : ''}
            <button class="btn btn-secondary btn-delete-card" data-id="${card.id}" style="padding: 0.3rem 0.6rem; font-size: 0.8rem; color: #ef4444;" title="Delete Card">🗑️</button>
          </div>
        </div>
      `;
      container.appendChild(cardEl);
    });

    document.querySelectorAll(".btn-speak-card").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const phrase = e.target.getAttribute("data-phrase");
        window.AppServices.speakBritish(phrase, currentAudioRate);
      });
    });

    document.querySelectorAll(".btn-regen-card").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        const id = e.target.getAttribute("data-id");
        const btnEl = e.target;
        btnEl.textContent = "⏳...";
        await window.StorageEngine.regenerateCardSentences(id);
        updateDashboardStats();
        renderDashboardCards();
      });
    });

    document.querySelectorAll(".btn-delete-card").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const id = e.target.getAttribute("data-id");
        if (confirm("Delete this card?")) {
          window.StorageEngine.deleteCard(id);
          updateDashboardStats();
          renderDashboardCards();
          populateDropdowns();
        }
      });
    });
  }

  // -------------------------------------------------------------
  // 1-CLICK WORD BANK CAPTURE (the core V2 flow: word only required)
  // -------------------------------------------------------------
  const wordbankToggleBtn = document.getElementById("btn-wordbank-toggle-details");
  const wordbankDetailsPanel = document.getElementById("wordbank-details-panel");
  if (wordbankToggleBtn && wordbankDetailsPanel) {
    wordbankToggleBtn.addEventListener("click", () => {
      const isOpen = wordbankDetailsPanel.style.display === "flex";
      wordbankDetailsPanel.style.display = isOpen ? "none" : "flex";
    });
  }

  function submitWordBankEntry() {
    const wordInput = document.getElementById("wordbank-new-word");
    const categoryInput = document.getElementById("wordbank-new-category");
    const contextInput = document.getElementById("wordbank-new-context");
    const word = wordInput.value.trim();

    if (!word) {
      showToast("Type a word first -- that's the only thing required.");
      return;
    }

    const result = window.StorageEngine.addWordBankEntry(word, categoryInput.value, contextInput.value.trim());

    if (result.isDuplicate) {
      showToast(`"${word}" is already in your deck (${result.card.category}, Box ${result.card.box_level}).`);
    } else {
      showToast(`✅ "${word}" added -- generating practice sentences in the background...`);
      wordInput.value = "";
      contextInput.value = "";
    }

    updateDashboardStats();
    renderDashboardCards();
    populateDropdowns();
  }

  const wordbankAddBtn = document.getElementById("btn-wordbank-add");
  if (wordbankAddBtn) {
    wordbankAddBtn.addEventListener("click", submitWordBankEntry);
  }
  const wordbankWordInput = document.getElementById("wordbank-new-word");
  if (wordbankWordInput) {
    wordbankWordInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") submitWordBankEntry();
    });
  }

  document.getElementById("category-filter").addEventListener("change", renderDashboardCards);

  document.getElementById("btn-reset-db").addEventListener("click", () => {
    if (confirm("Reset database back to the default seed deck? This deletes any cards you've ingested.")) {
      window.StorageEngine.resetToDefault();
      updateDashboardStats();
      renderDashboardCards();
      populateDropdowns();
      showToast("🔄 Database reset to default seed deck.");
    }
  });

  document.getElementById("btn-dedupe-cards").addEventListener("click", () => {
    const result = window.StorageEngine.dedupeCards();
    updateDashboardStats();
    renderDashboardCards();
    populateDropdowns();
    showToast(result.removedCount === 0
      ? "✅ No duplicate words found."
      : `🧹 Removed ${result.removedCount} duplicate card(s), kept the best copy of each word.`);
  });

  document.querySelectorAll(".speed-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      document.querySelectorAll(".speed-btn").forEach((b) => b.classList.remove("active"));
      e.target.classList.add("active");
      currentAudioRate = parseFloat(e.target.getAttribute("data-rate")) || 1.0;
    });
  });

  // -------------------------------------------------------------
  // TAB 2: CLOZE PRACTICE ENGINE
  // -------------------------------------------------------------
  function initClozeSession() {
    let card = window.PracticeEngine.currentCard || window.PracticeEngine.startSession("CLOZE", "ALL");
    renderClozeCard(card);
  }

  function renderClozeCard(card) {
    const sentenceDisplay = document.getElementById("cloze-sentence-display");
    const categoryBadge = document.getElementById("cloze-category");
    const boxBadge = document.getElementById("cloze-box");
    const userInput = document.getElementById("cloze-user-input");
    const feedbackBox = document.getElementById("cloze-feedback-box");
    const hintBox = document.getElementById("cloze-hint-box");
    const nextBtn = document.getElementById("btn-next-cloze");
    const selectEl = document.getElementById("cloze-card-select");

    feedbackBox.style.display = "none";
    feedbackBox.className = "feedback-box";
    if (hintBox) hintBox.style.display = "none";
    nextBtn.style.display = "none";
    userInput.value = "";
    userInput.disabled = false;

    if (!card) {
      sentenceDisplay.innerHTML = "🎉 All reviews completed for now!";
      categoryBadge.textContent = "Complete";
      boxBadge.textContent = "Done";
      return;
    }

    if (selectEl) selectEl.value = card.id;
    categoryBadge.textContent = card.category;
    boxBadge.textContent = `Box ${card.box_level}`;

    const word = card.word || card.target_phrase;

    let selectedSentence = "";
    if (card.sentences && card.sentences.length > 0) {
      const randomIndex = Math.floor(Math.random() * card.sentences.length);
      selectedSentence = card.sentences[randomIndex].text;
    } else {
      selectedSentence = `The team will ${word} this technical initiative in the upcoming sprint.`;
    }

    const regex = new RegExp(escapeRegExp(word), "gi");
    const clozeHtml = selectedSentence.replace(regex, `<span class="cloze-blank">_______</span>`);
    sentenceDisplay.innerHTML = clozeHtml;
    sentenceDisplay.setAttribute("data-full-sentence", selectedSentence);
  }

  document.getElementById("cloze-card-select").addEventListener("change", (e) => {
    const cardId = e.target.value;
    const card = window.StorageEngine.getCardById(cardId);
    if (card) {
      window.PracticeEngine.currentCard = card;
      renderClozeCard(card);
    }
  });

  document.getElementById("btn-reset-cloze-card").addEventListener("click", () => {
    const card = window.PracticeEngine.currentCard;
    if (card) {
      const updated = window.StorageEngine.resetCardBox(card.id);
      window.PracticeEngine.currentCard = updated;
      updateDashboardStats();
      renderClozeCard(updated);
    }
  });

  document.getElementById("btn-submit-cloze").addEventListener("click", () => {
    const userInput = document.getElementById("cloze-user-input").value;
    const result = window.PracticeEngine.evaluateClozeAnswer(userInput);

    const feedbackBox = document.getElementById("cloze-feedback-box");
    const nextBtn = document.getElementById("btn-next-cloze");

    feedbackBox.textContent = result.feedback;
    feedbackBox.className = `feedback-box ${result.isCorrect ? "correct" : "incorrect"}`;
    feedbackBox.style.display = "block";
    nextBtn.style.display = "inline-flex";

    updateDashboardStats();
  });

  // Inline toggle box instead of alert() -- alert() gets silently muted by the browser after
  // a couple of dismissals, which made this look broken with no error shown.
  document.getElementById("btn-cloze-hint").addEventListener("click", () => {
    const card = window.PracticeEngine.currentCard;
    const hintBox = document.getElementById("cloze-hint-box");

    if (!card) {
      showToast("No active card loaded -- pick one from the card selector above.");
      return;
    }

    if (hintBox.style.display === "block") {
      hintBox.style.display = "none";
      return;
    }

    const word = card.word || card.target_phrase || "?";
    const synonymText = card.c1_synonyms && card.c1_synonyms.length > 0
      ? card.c1_synonyms.join(", ")
      : `starts with "${word.charAt(0)}"`;

    hintBox.innerHTML = `💡 <strong>C1 Synonym Hints:</strong> ${synonymText}<br>🔊 <strong>Phonetics:</strong> ${card.ipa || "n/a"}`;
    hintBox.style.display = "block";
  });

  document.getElementById("btn-speak-cloze").addEventListener("click", () => {
    const sentenceDisplay = document.getElementById("cloze-sentence-display");
    const fullSentence = sentenceDisplay.getAttribute("data-full-sentence") || sentenceDisplay.textContent;
    window.AppServices.speakBritish(fullSentence, currentAudioRate);
  });

  document.getElementById("btn-next-cloze").addEventListener("click", () => {
    const card = window.PracticeEngine.nextCard();
    renderClozeCard(card);
  });

  // -------------------------------------------------------------
  // TAB 3: EXECUTIVE PRODUCTION ENGINE
  // -------------------------------------------------------------
  function initProductionSession() {
    let card = window.PracticeEngine.currentCard || window.PracticeEngine.startSession("PRODUCTION", "ALL");
    renderProductionCard(card);
  }

  function renderProductionCard(card) {
    const categoryBadge = document.getElementById("prod-category");
    const streakBadge = document.getElementById("prod-streak");
    const phraseDisplay = document.getElementById("prod-target-phrase");
    const defDisplay = document.getElementById("prod-target-def");
    const userInput = document.getElementById("prod-user-input");
    const feedbackBox = document.getElementById("prod-feedback-box");
    const comparisonBox = document.getElementById("prod-directness-comparison");
    const nextBtn = document.getElementById("btn-next-prod");
    const selectEl = document.getElementById("prod-card-select");

    feedbackBox.style.display = "none";
    comparisonBox.style.display = "none";
    nextBtn.style.display = "none";
    userInput.value = "";

    if (!card) {
      phraseDisplay.textContent = "🎉 Production challenges complete!";
      return;
    }

    const word = card.word || card.target_phrase;

    if (selectEl) selectEl.value = card.id;
    categoryBadge.textContent = card.category;
    const prodProgress = Math.min((card.production_success_log || []).length, 3);
    streakBadge.textContent = card.mastery_status === "MASTERED"
      ? "⭐ MASTERED"
      : `Mastery Progress: ${prodProgress} / 3 spaced days`;
    phraseDisplay.textContent = `Target Idiom: ${word} ${card.ipa || ""}`;
    defDisplay.textContent = `Definition: ${card.definition || ""}`;
  }

  document.getElementById("prod-card-select").addEventListener("change", (e) => {
    const cardId = e.target.value;
    const card = window.StorageEngine.getCardById(cardId);
    if (card) {
      window.PracticeEngine.currentCard = card;
      renderProductionCard(card);
    }
  });

  document.getElementById("btn-submit-prod").addEventListener("click", () => {
    const userInput = document.getElementById("prod-user-input").value;
    const result = window.PracticeEngine.evaluateProductionSentence(userInput);

    const feedbackBox = document.getElementById("prod-feedback-box");
    const comparisonBox = document.getElementById("prod-directness-comparison");
    const nextBtn = document.getElementById("btn-next-prod");

    feedbackBox.textContent = result.feedback;
    feedbackBox.className = `feedback-box ${result.isCorrect && !result.hasSoftHedging ? "correct" : "incorrect"}`;
    feedbackBox.style.display = "block";

    if (result.card.soft_hedging_contrast || result.card.executive_directness) {
      document.getElementById("soft-example-text").textContent = result.card.soft_hedging_contrast || "I think maybe we can try to look at this...";
      document.getElementById("exec-example-text").textContent = result.card.executive_directness || "I recommend spearheading this initiative to ensure SLA targets.";
      comparisonBox.style.display = "block";
    }

    nextBtn.style.display = "inline-flex";
    updateDashboardStats();
  });

  document.getElementById("btn-next-prod").addEventListener("click", () => {
    const card = window.PracticeEngine.nextCard();
    renderProductionCard(card);
  });

  // -------------------------------------------------------------
  // TAB 3.5: SPACED GRAMMAR DRILLS & CORRECTION ENGINE
  // -------------------------------------------------------------
  function initGrammarSession() {
    let card = window.PracticeEngine.currentCard;
    if (!card || card.card_type !== "GRAMMAR") {
      card = window.PracticeEngine.startSession("GRAMMAR", "ALL");
    }
    renderGrammarCard(card);
  }

  function renderGrammarCard(card) {
    const selectEl = document.getElementById("grammar-card-select");
    const categoryBadge = document.getElementById("grammar-category");
    const boxBadge = document.getElementById("grammar-box");
    const ruleTitle = document.getElementById("grammar-rule-title");
    const tipsList = document.getElementById("grammar-tips-list");
    const wrongDisplay = document.getElementById("grammar-wrong-display");
    const userInput = document.getElementById("grammar-user-input");
    const feedbackBox = document.getElementById("grammar-feedback-box");
    const answerKeyBox = document.getElementById("grammar-answer-key");
    const improvedDisplay = document.getElementById("grammar-improved-display");
    const nextBtn = document.getElementById("btn-next-grammar");

    feedbackBox.style.display = "none";
    answerKeyBox.style.display = "none";
    nextBtn.style.display = "none";
    userInput.value = "";

    if (!card) {
      ruleTitle.textContent = "🎉 All Grammar Drills complete!";
      wrongDisplay.textContent = "No more grammar rules due for review.";
      tipsList.innerHTML = "<li>Great job keeping your grammar error log clear!</li>";
      window.PracticeEngine.currentGrammarVariant = null;
      return;
    }

    // Pick which sentence pair to show: randomly from the seed pair + any Gemini-generated
    // variants cached on this card, and store it so evaluateGrammarRewrite grades against the
    // SAME variant that's actually on screen. Also kicks off a background top-up of the cache
    // when running low (only if a Gemini key is configured).
    const variant = window.StorageEngine.pickGrammarPracticeVariant(card.id) ||
      { original_wrong: card.original_wrong, improved_correct: card.improved_correct, source: "seed" };
    window.PracticeEngine.currentGrammarVariant = variant;

    if (selectEl) selectEl.value = card.id;
    categoryBadge.textContent = card.grammar_category || "Grammar Rule";
    boxBadge.textContent = `Box ${card.box_level}${variant.source === "gemini" ? " · ✨ Fresh AI variant" : " · 📌 Original example"}`;
    ruleTitle.textContent = card.rule_title || card.word;
    wrongDisplay.textContent = `"${variant.original_wrong || ""}"`;

    tipsList.innerHTML = "";
    (card.grammar_tips || ["Focus on correct prepositions and C2 word choices."]).forEach((tip) => {
      const li = document.createElement("li");
      li.textContent = tip;
      tipsList.appendChild(li);
    });

    improvedDisplay.textContent = `"${variant.improved_correct || ""}"`;
  }

  const grammarSelectEl = document.getElementById("grammar-card-select");
  if (grammarSelectEl) {
    grammarSelectEl.addEventListener("change", (e) => {
      const cardId = e.target.value;
      const card = window.StorageEngine.getCardById(cardId);
      if (card) {
        window.PracticeEngine.currentCard = card;
        renderGrammarCard(card);
      }
    });
  }

  const resetGrammarBtn = document.getElementById("btn-reset-grammar-card");
  if (resetGrammarBtn) {
    resetGrammarBtn.addEventListener("click", () => {
      const card = window.PracticeEngine.currentCard;
      if (card) {
        const updated = window.StorageEngine.resetCardBox(card.id);
        window.PracticeEngine.currentCard = updated;
        updateDashboardStats();
        renderGrammarCard(updated);
      }
    });
  }

  const submitGrammarBtn = document.getElementById("btn-submit-grammar");
  if (submitGrammarBtn) {
    submitGrammarBtn.addEventListener("click", () => {
      const userInput = document.getElementById("grammar-user-input").value;
      const result = window.PracticeEngine.evaluateGrammarRewrite(userInput);

      const feedbackBox = document.getElementById("grammar-feedback-box");
      const answerKeyBox = document.getElementById("grammar-answer-key");
      const nextBtn = document.getElementById("btn-next-grammar");

      feedbackBox.textContent = result.feedback;
      feedbackBox.className = `feedback-box ${result.isCorrect ? "correct" : "incorrect"}`;
      feedbackBox.style.display = "block";
      answerKeyBox.style.display = "block";
      nextBtn.style.display = "inline-flex";

      updateDashboardStats();
    });
  }

  const nextGrammarBtn = document.getElementById("btn-next-grammar");
  if (nextGrammarBtn) {
    nextGrammarBtn.addEventListener("click", () => {
      const card = window.PracticeEngine.nextCard();
      renderGrammarCard(card);
    });
  }

  // -------------------------------------------------------------
  // TAB 4: SHADOWING STUDIO HANDLERS
  // -------------------------------------------------------------
  function initShadowingStudio() {
    const selectEl = document.getElementById("shadowing-card-select");
    const card = window.PracticeEngine.currentCard || window.StorageEngine.getCards()[0];
    if (!card) return;

    if (selectEl) selectEl.value = card.id;
    renderShadowingStudioCard(card);
  }

  function renderShadowingStudioCard(card) {
    const word = card.word || card.target_phrase;
    const sampleSentence = card.sentences && card.sentences[0] ? card.sentences[0].text : (card.personal_context || word);

    document.getElementById("shadowing-word").textContent = word;
    document.getElementById("shadowing-ipa").textContent = card.ipa || "/.../";
    document.getElementById("shadowing-sentence").textContent = `"${sampleSentence}"`;
  }

  document.getElementById("shadowing-card-select").addEventListener("change", (e) => {
    const cardId = e.target.value;
    const card = window.StorageEngine.getCardById(cardId);
    if (card) {
      window.PracticeEngine.currentCard = card;
      renderShadowingStudioCard(card);
    }
  });

  document.getElementById("btn-shadowing-play").addEventListener("click", () => {
    const sentence = document.getElementById("shadowing-sentence").textContent;
    window.AppServices.speakBritish(sentence, currentAudioRate);
  });

  const recordMicBtn = document.getElementById("btn-record-mic");
  const stopMicBtn = document.getElementById("btn-stop-mic");
  const micStatus = document.getElementById("mic-status-container");
  const recordedContainer = document.getElementById("recorded-audio-container");
  const audioPlayer = document.getElementById("recorded-audio-player");

  recordMicBtn.addEventListener("click", () => {
    window.AppServices.startMicrophoneRecording(
      () => {
        recordMicBtn.style.display = "none";
        stopMicBtn.style.display = "inline-flex";
        micStatus.style.display = "flex";
      },
      (err) => {
        showToast("🎙️ Microphone permission denied or unavailable: " + err.message);
      }
    );
  });

  stopMicBtn.addEventListener("click", () => {
    window.AppServices.stopMicrophoneRecording((audioUrl) => {
      recordMicBtn.style.display = "inline-flex";
      stopMicBtn.style.display = "none";
      micStatus.style.display = "none";

      audioPlayer.src = audioUrl;
      recordedContainer.style.display = "block";
    });
  });

  // -------------------------------------------------------------
  // TAB 5: SYNONYM EXPLORER HANDLER
  // -------------------------------------------------------------
  document.getElementById("btn-dict-search").addEventListener("click", async () => {
    const word = document.getElementById("dict-search-input").value.trim();
    if (!word) return;

    const resultsContainer = document.getElementById("dict-results-container");
    const targetWordEl = document.getElementById("dict-target-word");
    const phoneticsEl = document.getElementById("dict-phonetics");
    const defEl = document.getElementById("dict-definition");
    const synListEl = document.getElementById("dict-synonyms-list");

    targetWordEl.textContent = `Target Word: ${word}`;
    phoneticsEl.textContent = "Loading definitions & IPA phonetics...";
    defEl.textContent = "";
    synListEl.innerHTML = "Fetching C1/C2 upgrades via Datamuse API...";
    resultsContainer.style.display = "block";

    const entry = await window.AppServices.fetchDictionaryEntry(word);
    if (entry) {
      const ipaText = entry.phonetic || (entry.phonetics && entry.phonetics[0] ? entry.phonetics[0].text : "");
      phoneticsEl.textContent = ipaText ? `IPA Phonetics: ${ipaText}` : "";

      if (entry.meanings && entry.meanings[0] && entry.meanings[0].definitions[0]) {
        defEl.textContent = `Definition (${entry.meanings[0].partOfSpeech}): ${entry.meanings[0].definitions[0].definition}`;
      }
    }

    const synonyms = await window.AppServices.fetchSynonyms(word);
    synListEl.innerHTML = "";

    if (synonyms.length === 0) {
      synListEl.innerHTML = `<span style="color: var(--text-muted);">No direct synonyms found via Datamuse API.</span>`;
    } else {
      synonyms.forEach((syn) => {
        const badge = document.createElement("span");
        badge.className = "category-badge";
        badge.style.cursor = "pointer";
        badge.textContent = syn;
        badge.addEventListener("click", () => {
          window.AppServices.speakBritish(syn, currentAudioRate);
        });
        synListEl.appendChild(badge);
      });
    }
  });

  function showIngestionSuccessBanner(card) {
    const banner = document.getElementById("ingestion-feedback-banner");
    const phraseEl = document.getElementById("ingest-banner-phrase");
    const ipaEl = document.getElementById("ingest-banner-ipa");
    const defEl = document.getElementById("ingest-banner-def");
    const sentenceEl = document.getElementById("ingest-banner-sentence");

    const word = card.word || card.target_phrase;
    const sampleSentence = card.sentences && card.sentences[0] ? card.sentences[0].text : (card.personal_context || word);

    phraseEl.textContent = word;
    ipaEl.textContent = card.ipa || "";
    defEl.textContent = `📖 Definition: ${card.definition || "Added to deck"}`;
    sentenceEl.textContent = `"${sampleSentence}"`;

    banner.style.display = "block";
    banner.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  // -------------------------------------------------------------
  // TAB 6: INGESTION HUB HANDLERS
  // -------------------------------------------------------------
  // Every ingest*() call returns { status, card, message }. This renders the right outcome
  // for all of them: on success, show the banner and clear the form; on DUPLICATE /
  // MISSING_TARGET_IN_TEXT / INVALID_INPUT, show exactly why nothing was created via toast
  // instead of failing silently or throwing (these forms use a specific pasted sentence,
  // distinct from the 1-Click Word Bank capture above which needs no sentence at all).
  function handleIngestionResult(result, fieldIdsToClear) {
    if (result.status === "ADDED") {
      showIngestionSuccessBanner(result.card);
      fieldIdsToClear.forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = "";
      });
      updateDashboardStats();
      renderDashboardCards();
      populateDropdowns();
    } else {
      showToast(result.message);
    }
  }

  const ingestFormBindings = [
    { btn: "btn-ingest-nyt", fn: "ingestNYTClipping", fields: ["ingest-nyt-text", "ingest-nyt-phrase"], args: (g) => [g("ingest-nyt-text"), g("ingest-nyt-phrase")] },
    { btn: "btn-ingest-movie", fn: "ingestMovieSubtitle", fields: ["ingest-movie-text", "ingest-movie-phrase"], args: (g) => [g("ingest-movie-text"), g("ingest-movie-phrase"), g("ingest-movie-title") || "Movie Script"] },
    { btn: "btn-ingest-podcast", fn: "ingestPodcastSnippet", fields: ["ingest-podcast-text", "ingest-podcast-phrase"], args: (g) => [g("ingest-podcast-text"), g("ingest-podcast-phrase"), g("ingest-podcast-name") || "Podcast"] },
    { btn: "btn-ingest-drive", fn: "ingestGoogleDriveJournal", fields: ["ingest-drive-text", "ingest-drive-phrase"], args: (g) => [g("ingest-drive-text"), g("ingest-drive-phrase")] },
    { btn: "btn-ingest-aipm", fn: "ingestAIPMInterview", fields: ["ingest-aipm-text", "ingest-aipm-phrase"], args: (g) => [g("ingest-aipm-text"), g("ingest-aipm-phrase")] },
    { btn: "btn-ingest-lyric", fn: "ingestSongLyric", fields: ["ingest-lyric-text", "ingest-lyric-phrase"], args: (g) => [g("ingest-lyric-text"), g("ingest-lyric-phrase"), g("ingest-lyric-title") || "Song"] }
  ];

  ingestFormBindings.forEach(({ btn, fn, fields, args }) => {
    const btnEl = document.getElementById(btn);
    if (!btnEl) return;
    btnEl.addEventListener("click", async () => {
      const getVal = (id) => (document.getElementById(id) ? document.getElementById(id).value : "");
      btnEl.disabled = true;
      const originalLabel = btnEl.textContent;
      btnEl.textContent = "⏳ Fetching Definition...";

      const result = await window.IngestionEngine[fn](...args(getVal));
      handleIngestionResult(result, fields);

      btnEl.disabled = false;
      btnEl.textContent = originalLabel;
    });
  });

  const errorLogBtn = document.getElementById("btn-ingest-error");
  if (errorLogBtn) {
    errorLogBtn.addEventListener("click", async () => {
      const wrong = document.getElementById("ingest-error-wrong").value;
      const right = document.getElementById("ingest-error-right").value;
      const phrase = document.getElementById("ingest-error-phrase").value;

      errorLogBtn.disabled = true;
      const originalLabel = errorLogBtn.textContent;
      errorLogBtn.textContent = "⏳ Fetching Definition...";

      const result = await window.IngestionEngine.ingestErrorLogManual(wrong, right, phrase);
      handleIngestionResult(result, ["ingest-error-wrong", "ingest-error-right", "ingest-error-phrase"]);

      errorLogBtn.disabled = false;
      errorLogBtn.textContent = originalLabel;
    });
  }

  // -------------------------------------------------------------
  // AUTO-DETECT LOG SYNC & ALEXANDRIA CORPUS (bulk imports, use toast not alert)
  // -------------------------------------------------------------
  const syncLogBtn = document.getElementById("btn-sync-feedback-log");
  const logFileInput = document.getElementById("feedback-log-file-input");

  if (syncLogBtn && logFileInput) {
    syncLogBtn.addEventListener("click", () => logFileInput.click());
    logFileInput.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      syncLogBtn.disabled = true;
      syncLogBtn.textContent = "⏳ Reading & Syncing Log...";

      try {
        const text = await file.text();
        const result = await window.IngestionEngine.syncFeedbackLog(text);
        if (result.totalParsed === 0) {
          showToast("⚠️ No recognizable Vocab (❌/✅) or Grammar (Original/Improved) blocks found in that file.");
        } else {
          showToast(`✅ Synced: ${result.added.length} new card(s) added, ${result.skipped.length} skipped (already imported or duplicate).`);
        }
        if (result.added.length > 0) {
          showIngestionSuccessBanner(result.added[result.added.length - 1]);
        }
        updateDashboardStats();
        renderDashboardCards();
        populateDropdowns();
      } catch (err) {
        showToast("❌ Log Sync Error: " + err.message);
      } finally {
        syncLogBtn.disabled = false;
        syncLogBtn.textContent = "📄 Select & Sync Log File";
        e.target.value = "";
      }
    });
  }

  const importAlexandriaBtn = document.getElementById("btn-import-alexandria");
  const alexandriaFileInput = document.getElementById("alexandria-corpus-file-input");

  if (importAlexandriaBtn && alexandriaFileInput) {
    importAlexandriaBtn.addEventListener("click", () => alexandriaFileInput.click());
    alexandriaFileInput.addEventListener("change", async (e) => {
      const files = e.target.files;
      if (!files || files.length === 0) return;

      importAlexandriaBtn.disabled = true;
      importAlexandriaBtn.textContent = "⏳ Processing Corpus Docs...";

      try {
        const chunkCount = await window.IngestionEngine.storeAlexandriaCorpus(files);
        showToast(`🎉 Imported ${files.length} file(s), generated ${chunkCount} technical context chunks.`);
        updateAlexandriaStatusDisplay();
      } catch (err) {
        showToast("❌ Corpus Import Error: " + err.message);
      } finally {
        importAlexandriaBtn.disabled = false;
        importAlexandriaBtn.textContent = "📚 Import Alexandria Docs";
        e.target.value = "";
      }
    });
  }

  // -------------------------------------------------------------
  // TAB 7: SETTINGS TAB HANDLERS
  // -------------------------------------------------------------
  document.getElementById("btn-save-settings").addEventListener("click", () => {
    const key = document.getElementById("setting-gemini-key").value.trim();
    const model = document.getElementById("setting-gemini-model").value.trim() || "gemini-3.6-flash";

    window.AppServices.saveSettings({ apiKey: key, model: model });

    const banner = document.getElementById("settings-feedback-banner");
    banner.style.display = "block";
    banner.style.background = "rgba(16,185,129,0.15)";
    banner.style.border = "1px solid rgba(16,185,129,0.4)";
    banner.style.color = "#a7f3d0";
    banner.textContent = "✅ Settings saved successfully!";
  });

  document.getElementById("btn-test-gemini").addEventListener("click", async () => {
    const banner = document.getElementById("settings-feedback-banner");
    banner.style.display = "block";
    banner.style.background = "rgba(245,158,11,0.15)";
    banner.style.border = "1px solid rgba(245,158,11,0.4)";
    banner.style.color = "#fef08a";
    banner.textContent = "⏳ Testing Gemini API connection...";

    try {
      const prompt = "Generate 1 test example sentence for the word 'innovate'.";
      const schema = {
        type: "object",
        properties: {
          sentences: {
            type: "array",
            items: { type: "object", properties: { text: { type: "string" } }, required: ["text"] }
          }
        },
        required: ["sentences"]
      };

      const result = await window.AppServices.callGeminiStructured(prompt, schema);
      if (result && result.sentences && result.sentences.length > 0) {
        banner.style.background = "rgba(16,185,129,0.15)";
        banner.style.border = "1px solid rgba(16,185,129,0.4)";
        banner.style.color = "#a7f3d0";
        banner.textContent = `✨ Gemini API Success! Test Response: "${result.sentences[0].text}"`;
      } else {
        throw new Error("Empty response from Gemini.");
      }
    } catch (err) {
      banner.style.background = "rgba(239,68,68,0.15)";
      banner.style.border = "1px solid rgba(239,68,68,0.4)";
      banner.style.color = "#fca5a5";
      banner.textContent = `❌ Gemini API Test Failed: ${err.message}`;
    }
  });
});
