/**
 * Main Controller & Event Dispatcher for Theasaurus (Project Tea-Saurus ☕🦕)
 * Handles tab navigation, UI updates, practice sessions, speech audio triggers, and ingestion.
 */

document.addEventListener("DOMContentLoaded", () => {
  // Initialize Storage Engine & UI Stats
  updateDashboardStats();
  renderDashboardCards();
  populateDropdowns();

  // Selected speed rate for Speech Synthesis
  let currentAudioRate = 1.0;

  function escapeRegExp(string) {
    return (string || "").replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // Populate dropdown selectors across tabs.
  // IMPORTANT: the Cloze selector must NEVER show the target_phrase -- that's the answer
  // to the fill-in-the-blank exercise directly below it. It gets a neutral "Card N" label
  // instead. Production & Shadowing selectors DO show the word, since those modes require
  // you to already know the target word (you're producing/pronouncing it, not guessing it).
  function populateDropdowns() {
    const cards = window.StorageEngine.getCards();

    const clozeSelect = document.getElementById("cloze-card-select");
    const prodSelect = document.getElementById("prod-card-select");
    const shadowingSelect = document.getElementById("shadowing-card-select");

    if (!clozeSelect || !prodSelect || !shadowingSelect) return;

    let clozeOptionsHtml = "";
    let revealedOptionsHtml = "";
    cards.forEach((c, index) => {
      clozeOptionsHtml += `<option value="${c.id}">Card ${index + 1} — ${c.category} (Box ${c.box_level})</option>`;
      revealedOptionsHtml += `<option value="${c.id}">${c.target_phrase} (Box ${c.box_level} - ${c.category})</option>`;
    });

    clozeSelect.innerHTML = clozeOptionsHtml;
    prodSelect.innerHTML = revealedOptionsHtml;
    shadowingSelect.innerHTML = revealedOptionsHtml;
  }

  // -------------------------------------------------------------
  // TOAST NOTIFICATIONS (lightweight, non-blocking confirmation --
  // used instead of alert() so resets/imports give visible feedback
  // without interrupting the flow)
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
  }

  // -------------------------------------------------------------
  // NAVIGATION TAB SWITCHER
  // -------------------------------------------------------------
  const navTabs = document.querySelectorAll(".nav-tab");
  const tabContents = document.querySelectorAll(".tab-content");

  navTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const targetTabId = tab.getAttribute("data-tab");

      navTabs.forEach((t) => t.classList.remove("active"));
      tabContents.forEach((c) => c.classList.remove("active"));

      tab.classList.add("active");
      document.getElementById(targetTabId).classList.add("active");

      populateDropdowns();

      // Tab specific initializations
      if (targetTabId === "cloze-tab") {
        initClozeSession();
      } else if (targetTabId === "production-tab") {
        initProductionSession();
      } else if (targetTabId === "shadowing-tab") {
        initShadowingStudio();
      }
    });
  });

  // -------------------------------------------------------------
  // DASHBOARD & CARDS RENDERER
  // -------------------------------------------------------------
  function updateDashboardStats() {
    const stats = window.StorageEngine.getStats();
    document.getElementById("stat-total").textContent = stats.total;
    document.getElementById("stat-due").textContent = stats.due;
    document.getElementById("stat-mastered").textContent = stats.mastered;

    // Calculate percentage widths for Leitner box distribution bar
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
      : cards.filter(c => c.category === categoryFilter);

    if (filteredCards.length === 0) {
      container.innerHTML = `<p style="color: var(--text-muted); grid-column: 1/-1;">No cards found for this category filter.</p>`;
      return;
    }

    filteredCards.forEach((card) => {
      const cardEl = document.createElement("div");
      cardEl.className = "vocab-card";
      cardEl.innerHTML = `
        <div>
          <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.75rem;">
            <span class="category-badge">${card.category}</span>
            <span class="box-badge">Box ${card.box_level} ${card.mastery_status === "MASTERED" ? "⭐" : ""}</span>
          </div>
          <div style="margin-bottom: 0.5rem;">
            <span class="vocab-phrase">${card.target_phrase}</span>
            <span class="vocab-ipa">${card.ipa || ""}</span>
          </div>
          <p style="font-size: 0.9rem; color: var(--text-secondary); margin-bottom: 1rem;">${card.definition || ""}</p>
          <div style="font-size: 0.95rem; font-style: italic; color: var(--text-primary); background: rgba(0,0,0,0.2); padding: 0.6rem; border-radius: var(--radius-sm);">
            "${card.context_sentence || ""}"
          </div>
        </div>
        <div style="margin-top: 1rem; display: flex; justify-content: space-between; align-items: center;">
          <button class="btn btn-secondary btn-speak-card" data-phrase="${card.target_phrase}" style="padding: 0.3rem 0.7rem; font-size: 0.85rem;">
            🔊 Speak
          </button>
          <div style="display: flex; gap: 0.4rem;">
            <button class="btn btn-secondary btn-practice-cloze" data-id="${card.id}" style="padding: 0.3rem 0.6rem; font-size: 0.8rem;" title="Practice Cloze">⚡ Cloze</button>
            <button class="btn btn-secondary btn-reset-card" data-id="${card.id}" style="padding: 0.3rem 0.6rem; font-size: 0.8rem;" title="Reset to Box 1">🔄 Reset</button>
            <button class="btn btn-secondary btn-delete-card" data-id="${card.id}" style="padding: 0.3rem 0.6rem; font-size: 0.8rem; color: #ef4444;" title="Delete Card">🗑️</button>
          </div>
        </div>
      `;
      container.appendChild(cardEl);
    });

    // Attach button listeners to dashboard cards
    document.querySelectorAll(".btn-speak-card").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const phrase = e.target.getAttribute("data-phrase");
        window.AppServices.speakBritish(phrase, currentAudioRate);
      });
    });

    document.querySelectorAll(".btn-practice-cloze").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const id = e.target.getAttribute("data-id");
        const card = window.StorageEngine.getCardById(id);
        if (card) {
          window.PracticeEngine.currentCard = card;
          document.querySelector('[data-tab="cloze-tab"]').click();
          renderClozeCard(card);
        }
      });
    });

    document.querySelectorAll(".btn-reset-card").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const id = e.target.getAttribute("data-id");
        const card = window.StorageEngine.getCardById(id);
        window.StorageEngine.resetCardBox(id);
        updateDashboardStats();
        renderDashboardCards();
        populateDropdowns();
        showToast(`↺ "${card ? card.target_phrase : "Card"}" reset to Box 1 & mastery progress cleared.`);
      });
    });

    document.querySelectorAll(".btn-delete-card").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const id = e.target.getAttribute("data-id");
        if (confirm("Delete this vocabulary card?")) {
          window.StorageEngine.deleteCard(id);
          updateDashboardStats();
          renderDashboardCards();
          populateDropdowns();
        }
      });
    });
  }

  document.getElementById("category-filter").addEventListener("change", renderDashboardCards);

  document.getElementById("btn-dedupe-cards").addEventListener("click", () => {
    const result = window.StorageEngine.dedupeCards();
    updateDashboardStats();
    renderDashboardCards();
    populateDropdowns();

    if (result.removedCount === 0) {
      showToast("✅ No duplicate words found.");
    } else {
      showToast(`🧹 Removed ${result.removedCount} duplicate card(s), kept the best copy of each word.`);
    }
  });

  document.getElementById("btn-reset-db").addEventListener("click", () => {
    if (confirm("Reset database back to the default seed deck? This deletes any cards you've ingested.")) {
      window.StorageEngine.resetToDefault();
      updateDashboardStats();
      renderDashboardCards();
      populateDropdowns();
      showToast("🔄 Database reset to default seed deck.");
    }
  });

  // -------------------------------------------------------------
  // AUDIO SPEED CONTROL SELECTORS
  // -------------------------------------------------------------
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
    hintBox.style.display = "none";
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

    // GUARANTEED Cloze Blank Masking (prevents target phrase from being hardcoded visible)
    let clozeHtml = "";
    if (card.cloze_template && card.cloze_template.includes("{target}")) {
      clozeHtml = card.cloze_template.replace("{target}", `<span class="cloze-blank">_______</span>`);
    } else {
      const regex = new RegExp(escapeRegExp(card.target_phrase), "gi");
      clozeHtml = card.context_sentence.replace(regex, `<span class="cloze-blank">_______</span>`);
    }

    sentenceDisplay.innerHTML = clozeHtml;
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
      showToast(`↺ Current card reset to Box 1 & mastery progress cleared.`);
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

  // NOTE: this used to call alert(), which browsers silently mute after the user dismisses
  // a couple of dialogs (or checks "prevent this page from creating additional dialogs") --
  // so it would look like the button just did nothing. It's now an inline toggle box instead,
  // which can't be silently suppressed the same way.
  document.getElementById("btn-cloze-hint").addEventListener("click", () => {
    const card = window.PracticeEngine.currentCard;
    const hintBox = document.getElementById("cloze-hint-box");

    if (!card) {
      showToast("No active card loaded -- pick one from the card selector above.");
      return;
    }

    // Second click on an already-open hint hides it again
    if (hintBox.style.display === "block") {
      hintBox.style.display = "none";
      return;
    }

    const synonymText = card.c1_synonyms && card.c1_synonyms.length > 0
      ? card.c1_synonyms.join(", ")
      : `starts with "${(card.target_phrase || "?").charAt(0)}"`;

    hintBox.innerHTML = `💡 <strong>C1 Synonym Hints:</strong> ${synonymText}<br>🔊 <strong>Phonetics:</strong> ${card.ipa || "n/a"}`;
    hintBox.style.display = "block";
  });

  document.getElementById("btn-speak-cloze").addEventListener("click", () => {
    const card = window.PracticeEngine.currentCard;
    if (card) {
      window.AppServices.speakBritish(card.context_sentence, currentAudioRate);
    }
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

    if (selectEl) selectEl.value = card.id;
    categoryBadge.textContent = card.category;
    const prodProgress = Math.min((card.production_success_log || []).length, 3);
    streakBadge.textContent = card.mastery_status === "MASTERED"
      ? "⭐ MASTERED"
      : `Mastery Progress: ${prodProgress} / 3 spaced days`;
    phraseDisplay.textContent = `Target Idiom: ${card.target_phrase} ${card.ipa || ""}`;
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
  // TAB 4: ELSA-STYLE IPA PHONETICS & SHADOWING STUDIO
  // -------------------------------------------------------------
  function initShadowingStudio() {
    const selectEl = document.getElementById("shadowing-card-select");
    const card = window.PracticeEngine.currentCard || window.StorageEngine.getCards()[0];
    if (!card) return;

    if (selectEl) selectEl.value = card.id;
    renderShadowingStudioCard(card);
  }

  function renderShadowingStudioCard(card) {
    document.getElementById("shadowing-word").textContent = card.target_phrase;
    document.getElementById("shadowing-ipa").textContent = card.ipa || "/.../";
    document.getElementById("shadowing-sentence").textContent = `"${card.context_sentence}"`;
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
  // TAB 5: DICTIONARY SYNONYM EXPLORER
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
    } else {
      phoneticsEl.textContent = "";
      defEl.textContent = "Standard dictionary entry not found.";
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

  // Helper to show inline ingestion success banner with card details & dictionary preview
  function showIngestionSuccessBanner(card) {
    const banner = document.getElementById("ingestion-feedback-banner");
    const phraseEl = document.getElementById("ingest-banner-phrase");
    const ipaEl = document.getElementById("ingest-banner-ipa");
    const defEl = document.getElementById("ingest-banner-def");
    const sentenceEl = document.getElementById("ingest-banner-sentence");

    phraseEl.textContent = card.target_phrase;
    ipaEl.textContent = card.ipa || "";
    defEl.textContent = `📖 Definition: ${card.definition || "Added to Leitner Box 1"}`;
    sentenceEl.textContent = `"${card.context_sentence}"`;

    banner.style.display = "block";
    banner.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  // -------------------------------------------------------------
  // TAB 6: UNIVERSAL INGESTION HUB HANDLERS
  // -------------------------------------------------------------
  // Every ingest*() call now returns { status, card, message } instead of a raw card/null.
  // This one helper renders the right outcome for all of them: on success it shows the
  // banner and clears the form; on DUPLICATE / MISSING_TARGET_IN_TEXT / INVALID_INPUT it
  // shows exactly why nothing was created instead of failing silently.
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

  document.getElementById("btn-ingest-nyt").addEventListener("click", async () => {
    const btn = document.getElementById("btn-ingest-nyt");
    const text = document.getElementById("ingest-nyt-text").value;
    const phrase = document.getElementById("ingest-nyt-phrase").value;

    btn.disabled = true;
    btn.textContent = "⏳ Fetching Definition & Ingesting...";

    const result = await window.IngestionEngine.ingestNYTClipping(text, phrase);
    handleIngestionResult(result, ["ingest-nyt-text", "ingest-nyt-phrase"]);

    btn.disabled = false;
    btn.textContent = "Ingest NYT Card";
  });

  document.getElementById("btn-ingest-movie").addEventListener("click", async () => {
    const btn = document.getElementById("btn-ingest-movie");
    const text = document.getElementById("ingest-movie-text").value;
    const phrase = document.getElementById("ingest-movie-phrase").value;
    const title = document.getElementById("ingest-movie-title").value || "Movie Script";

    btn.disabled = true;
    btn.textContent = "⏳ Fetching Definition...";

    const result = await window.IngestionEngine.ingestMovieSubtitle(text, phrase, title);
    handleIngestionResult(result, ["ingest-movie-text", "ingest-movie-phrase"]);

    btn.disabled = false;
    btn.textContent = "Ingest Movie Card";
  });

  document.getElementById("btn-ingest-podcast").addEventListener("click", async () => {
    const btn = document.getElementById("btn-ingest-podcast");
    const text = document.getElementById("ingest-podcast-text").value;
    const phrase = document.getElementById("ingest-podcast-phrase").value;
    const name = document.getElementById("ingest-podcast-name").value || "Podcast";

    btn.disabled = true;
    btn.textContent = "⏳ Fetching Definition...";

    const result = await window.IngestionEngine.ingestPodcastSnippet(text, phrase, name);
    handleIngestionResult(result, ["ingest-podcast-text", "ingest-podcast-phrase"]);

    btn.disabled = false;
    btn.textContent = "Ingest Podcast Card";
  });

  document.getElementById("btn-ingest-aipm").addEventListener("click", async () => {
    const btn = document.getElementById("btn-ingest-aipm");
    const text = document.getElementById("ingest-aipm-text").value;
    const phrase = document.getElementById("ingest-aipm-phrase").value;

    btn.disabled = true;
    btn.textContent = "⏳ Fetching Definition...";

    const result = await window.IngestionEngine.ingestAIPMInterview(text, phrase);
    handleIngestionResult(result, ["ingest-aipm-text", "ingest-aipm-phrase"]);

    btn.disabled = false;
    btn.textContent = "Ingest AI PM Card";
  });

  document.getElementById("btn-ingest-lyric").addEventListener("click", async () => {
    const btn = document.getElementById("btn-ingest-lyric");
    const text = document.getElementById("ingest-lyric-text").value;
    const phrase = document.getElementById("ingest-lyric-phrase").value;
    const title = document.getElementById("ingest-lyric-title").value || "Song";

    btn.disabled = true;
    btn.textContent = "⏳ Fetching Definition...";

    const result = await window.IngestionEngine.ingestSongLyric(text, phrase, title);
    handleIngestionResult(result, ["ingest-lyric-text", "ingest-lyric-phrase"]);

    btn.disabled = false;
    btn.textContent = "Ingest Lyric Card";
  });

  document.getElementById("btn-ingest-error").addEventListener("click", async () => {
    const btn = document.getElementById("btn-ingest-error");
    const wrong = document.getElementById("ingest-error-wrong").value;
    const right = document.getElementById("ingest-error-right").value;
    const phrase = document.getElementById("ingest-error-phrase").value;

    btn.disabled = true;
    btn.textContent = "⏳ Fetching Definition...";

    const result = await window.IngestionEngine.ingestErrorLogManual(wrong, right, phrase);
    handleIngestionResult(result, ["ingest-error-wrong", "ingest-error-right", "ingest-error-phrase"]);

    btn.disabled = false;
    btn.textContent = "Ingest Correction Card";
  });

  // Feedback Log File Sync (bulk import from 28_english_learning_feedback.md)
  document.getElementById("btn-sync-feedback-log").addEventListener("click", () => {
    document.getElementById("feedback-log-file-input").click();
  });

  document.getElementById("feedback-log-file-input").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const syncBtn = document.getElementById("btn-sync-feedback-log");
    syncBtn.disabled = true;
    syncBtn.textContent = "⏳ Parsing & Syncing...";

    try {
      const text = await file.text();
      const result = await window.IngestionEngine.syncFeedbackLog(text);

      if (result.totalParsed === 0) {
        showToast("⚠️ No ❌/✅ correction blocks recognized in that file.");
      } else {
        showToast(`✅ Synced feedback log: ${result.added.length} new card(s) added, ${result.skipped.length} skipped (already imported or duplicate word).`);
      }

      if (result.added.length > 0) {
        showIngestionSuccessBanner(result.added[result.added.length - 1]);
      }

      updateDashboardStats();
      renderDashboardCards();
      populateDropdowns();
    } catch (err) {
      console.error("Feedback log sync failed:", err);
      showToast("❌ Couldn't read/parse that file.");
    }

    syncBtn.disabled = false;
    syncBtn.textContent = "📄 Select & Sync Feedback Log File";
    e.target.value = ""; // allow re-selecting the same file later
  });

  document.getElementById("btn-ingest-drive").addEventListener("click", async () => {
    const btn = document.getElementById("btn-ingest-drive");
    const text = document.getElementById("ingest-drive-text").value;
    const phrase = document.getElementById("ingest-drive-phrase").value;

    btn.disabled = true;
    btn.textContent = "⏳ Fetching Definition...";

    const result = await window.IngestionEngine.ingestGoogleDriveJournal(text, phrase);
    handleIngestionResult(result, ["ingest-drive-text", "ingest-drive-phrase"]);

    btn.disabled = false;
    btn.textContent = "Ingest Journal Card";
  });
});
