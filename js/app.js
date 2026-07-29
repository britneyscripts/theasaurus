/**
 * Main Controller & Event Dispatcher for Theasaurus V2 (Project Tea-Saurus ☕🦕)
 * Handles tab navigation, UI updates, Settings, 1-Click Word Bank capture, and practice sessions.
 */

document.addEventListener("DOMContentLoaded", () => {
  // Initialize Storage Engine & UI Stats
  updateDashboardStats();
  renderDashboardCards();
  populateDropdowns();
  loadSettingsUI();

  let currentAudioRate = 1.0;

  function escapeRegExp(string) {
    return (string || "").replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // Handle live card enrichment callback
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
      document.getElementById(targetTabId).classList.add("active");

      populateDropdowns();

      if (targetTabId === "cloze-tab") {
        initClozeSession();
      } else if (targetTabId === "production-tab") {
        initProductionSession();
      } else if (targetTabId === "shadowing-tab") {
        initShadowingStudio();
      }
    });
  });

  function populateDropdowns() {
    const cards = window.StorageEngine.getCards();

    const clozeSelect = document.getElementById("cloze-card-select");
    const prodSelect = document.getElementById("prod-card-select");
    const shadowingSelect = document.getElementById("shadowing-card-select");

    if (!clozeSelect || !prodSelect || !shadowingSelect) return;

    let optionsHtml = "";
    cards.forEach((c) => {
      const word = c.word || c.target_phrase;
      optionsHtml += `<option value="${c.id}">${word} (Box ${c.box_level} - ${c.category})</option>`;
    });

    clozeSelect.innerHTML = optionsHtml;
    prodSelect.innerHTML = optionsHtml;
    shadowingSelect.innerHTML = optionsHtml;
  }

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
      : cards.filter(c => c.category === categoryFilter);

    if (filteredCards.length === 0) {
      container.innerHTML = `<p style="color: var(--text-muted); grid-column: 1/-1;">No cards found for this category filter.</p>`;
      return;
    }

    filteredCards.forEach((card) => {
      const word = card.word || card.target_phrase;
      const sentenceCount = (card.sentences || []).length;
      const sampleSentence = card.sentences && card.sentences[0] ? card.sentences[0].text : (card.personal_context || "No sentence yet");

      const cardEl = document.createElement("div");
      cardEl.className = "vocab-card";
      cardEl.innerHTML = `
        <div>
          <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.75rem;">
            <span class="category-badge">${card.category}</span>
            <span class="box-badge">Box ${card.box_level} ${card.mastery_status === "MASTERED" ? "⭐" : ""}</span>
          </div>
          <div style="margin-bottom: 0.5rem;">
            <span class="vocab-phrase">${word}</span>
            <span class="vocab-ipa">${card.ipa || ""}</span>
          </div>
          <p style="font-size: 0.9rem; color: var(--text-secondary); margin-bottom: 0.75rem;">${card.definition || ""}</p>
          
          ${card.personal_context ? `<div style="font-size: 0.8rem; color: var(--tea-amber-bright); margin-bottom: 0.5rem;">📌 Personal Note: "${card.personal_context}"</div>` : ''}

          <div style="font-size: 0.9rem; font-style: italic; color: var(--text-primary); background: rgba(0,0,0,0.2); padding: 0.6rem; border-radius: var(--radius-sm);">
            "${sampleSentence}"
            <span style="display: block; font-size: 0.75rem; color: var(--saurus-emerald-bright); margin-top: 0.2rem;">Practice Pool: ${sentenceCount} sentences</span>
          </div>
        </div>
        <div style="margin-top: 1rem; display: flex; justify-content: space-between; align-items: center;">
          <button class="btn btn-secondary btn-speak-card" data-phrase="${word}" style="padding: 0.3rem 0.7rem; font-size: 0.85rem;">
            🔊 Speak
          </button>
          <div style="display: flex; gap: 0.4rem;">
            <button class="btn btn-secondary btn-regen-card" data-id="${card.id}" style="padding: 0.3rem 0.6rem; font-size: 0.8rem;" title="Regenerate Practice Sentences">🔄 Pool</button>
            <button class="btn btn-secondary btn-practice-cloze" data-id="${card.id}" style="padding: 0.3rem 0.6rem; font-size: 0.8rem;" title="Practice Cloze">⚡ Cloze</button>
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

  document.getElementById("btn-reset-db").addEventListener("click", () => {
    if (confirm("Reset database back to the default seed deck?")) {
      window.StorageEngine.resetToDefault();
      updateDashboardStats();
      renderDashboardCards();
      populateDropdowns();
      alert("Database reset to default seed cards!");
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
    const nextBtn = document.getElementById("btn-next-cloze");
    const selectEl = document.getElementById("cloze-card-select");

    feedbackBox.style.display = "none";
    feedbackBox.className = "feedback-box";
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

    // Pick a practice sentence from practice pool (never personal_context)
    let selectedSentence = "";
    if (card.sentences && card.sentences.length > 0) {
      const randomIndex = Math.floor(Math.random() * card.sentences.length);
      selectedSentence = card.sentences[randomIndex].text;
    } else {
      selectedSentence = `The team will ${word} this technical initiative in the upcoming sprint.`;
    }

    // Mask target word dynamically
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

  document.getElementById("btn-cloze-hint").addEventListener("click", () => {
    const card = window.PracticeEngine.currentCard;
    const word = card ? (card.word || card.target_phrase) : "";
    if (card && card.c1_synonyms && card.c1_synonyms.length > 0) {
      alert(`💡 C1 Synonym Hints: ${card.c1_synonyms.join(", ")}\nPhonetics: ${card.ipa || ""}`);
    } else if (card) {
      alert(`💡 Hint: First letter "${word.charAt(0)}"\nPhonetics: ${card.ipa || ""}`);
    }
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
    streakBadge.textContent = `Streak: ${card.success_streak || 0} / 3`;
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
        alert("Microphone permission denied or Web Audio unavailable: " + err.message);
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
    defEl.textContent = `📖 Definition: ${card.definition || "Added to Word Bank & Leitner Box 1"}`;
    sentenceEl.textContent = `"${sampleSentence}"`;

    banner.style.display = "block";
    banner.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  // -------------------------------------------------------------
  // TAB 6: INGESTION HUB HANDLERS (V2 1-CLICK WORD BANK & CLIPPINGS)
  // -------------------------------------------------------------
  document.getElementById("btn-ingest-nyt").addEventListener("click", async () => {
    const btn = document.getElementById("btn-ingest-nyt");
    const text = document.getElementById("ingest-nyt-text").value;
    const phrase = document.getElementById("ingest-nyt-phrase").value;

    if (!text || !phrase) {
      alert("Please fill in both the sentence excerpt and the target phrase.");
      return;
    }

    btn.disabled = true;
    btn.textContent = "⏳ Ingesting Word & Enrichment...";

    const card = await window.IngestionEngine.ingestNYTClipping(text, phrase);
    if (card) {
      showIngestionSuccessBanner(card);
      document.getElementById("ingest-nyt-text").value = "";
      document.getElementById("ingest-nyt-phrase").value = "";
      updateDashboardStats();
      renderDashboardCards();
      populateDropdowns();
    }

    btn.disabled = false;
    btn.textContent = "Ingest NYT Card";
  });

  document.getElementById("btn-ingest-movie").addEventListener("click", async () => {
    const btn = document.getElementById("btn-ingest-movie");
    const text = document.getElementById("ingest-movie-text").value;
    const phrase = document.getElementById("ingest-movie-phrase").value;
    const title = document.getElementById("ingest-movie-title").value || "Movie Script";

    if (!text || !phrase) {
      alert("Please fill in both the dialogue text and target phrase.");
      return;
    }

    btn.disabled = true;

    const card = await window.IngestionEngine.ingestMovieSubtitle(text, phrase, title);
    if (card) {
      showIngestionSuccessBanner(card);
      document.getElementById("ingest-movie-text").value = "";
      document.getElementById("ingest-movie-phrase").value = "";
      updateDashboardStats();
      renderDashboardCards();
      populateDropdowns();
    }

    btn.disabled = false;
    btn.textContent = "Ingest Movie Card";
  });

  document.getElementById("btn-ingest-podcast").addEventListener("click", async () => {
    const btn = document.getElementById("btn-ingest-podcast");
    const text = document.getElementById("ingest-podcast-text").value;
    const phrase = document.getElementById("ingest-podcast-phrase").value;
    const name = document.getElementById("ingest-podcast-name").value || "Podcast";

    if (!text || !phrase) {
      alert("Please fill in both the podcast transcript snippet and target idiom.");
      return;
    }

    btn.disabled = true;

    const card = await window.IngestionEngine.ingestPodcastSnippet(text, phrase, name);
    if (card) {
      showIngestionSuccessBanner(card);
      document.getElementById("ingest-podcast-text").value = "";
      document.getElementById("ingest-podcast-phrase").value = "";
      updateDashboardStats();
      renderDashboardCards();
      populateDropdowns();
    }

    btn.disabled = false;
    btn.textContent = "Ingest Podcast Card";
  });

  document.getElementById("btn-ingest-drive").addEventListener("click", async () => {
    const btn = document.getElementById("btn-ingest-drive");
    const text = document.getElementById("ingest-drive-text").value;
    const phrase = document.getElementById("ingest-drive-phrase").value;

    if (!text || !phrase) {
      alert("Please fill in both the journal excerpt and target phrase.");
      return;
    }

    btn.disabled = true;

    const card = await window.IngestionEngine.ingestGoogleDriveJournal(text, phrase);
    if (card) {
      showIngestionSuccessBanner(card);
      document.getElementById("ingest-drive-text").value = "";
      document.getElementById("ingest-drive-phrase").value = "";
      updateDashboardStats();
      renderDashboardCards();
      populateDropdowns();
    }

    btn.disabled = false;
    btn.textContent = "Ingest Journal Card";
  });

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
