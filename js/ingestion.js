/**
 * Ingestion Engine for Theasaurus V2 (Project Tea-Saurus ☕🦕)
 * Handles ingestion workflows for NYT, Movie Subtitles, Podcasts, Google Drive Journals,
 * AI PM Interviews, Song Lyrics, Auto-Detect Error Logs (Vocab & Grammar Rules), and Alexandria Second Brain Corpus.
 */

window.IngestionEngine = {
  /**
   * Generates a deterministic content hash ID from text content.
   */
  contentHash: function (str) {
    let hash = 0;
    const cleanStr = (str || "").trim().toLowerCase();
    for (let i = 0; i < cleanStr.length; i++) {
      const char = cleanStr.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash |= 0;
    }
    return "hash_" + Math.abs(hash).toString(36);
  },

  enrichCardData: async function (targetPhrase, fallbackDefinition) {
    let definition = fallbackDefinition;
    let ipa = "/.../";
    let synonyms = [];

    try {
      const dictEntry = await window.AppServices.fetchDictionaryEntry(targetPhrase);
      if (dictEntry) {
        ipa = dictEntry.phonetic || (dictEntry.phonetics && dictEntry.phonetics[0] ? dictEntry.phonetics[0].text : ipa);
        if (dictEntry.meanings && dictEntry.meanings[0] && dictEntry.meanings[0].definitions[0]) {
          definition = dictEntry.meanings[0].definitions[0].definition;
        }
      }
      synonyms = await window.AppServices.fetchSynonyms(targetPhrase);
    } catch (e) {
      console.warn("Auto-enrichment error during ingestion:", e);
    }

    return { definition, ipa, synonyms };
  },

  _findDuplicate: function (targetPhrase) {
    const normalized = (targetPhrase || "").trim().toLowerCase();
    if (!normalized) return null;
    const cards = window.StorageEngine.getCards();
    return cards.find((c) => (c.word || c.target_phrase || "").trim().toLowerCase() === normalized) || null;
  },

  _buildCloze: function (rawText, targetPhrase) {
    const escaped = targetPhrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    if (!regex.test(rawText)) return null;
    return rawText.replace(regex, "{target}");
  },

  _hasEnoughContext: function (clozeTemplate) {
    const remainder = clozeTemplate.replace("{target}", "").replace(/[^a-zA-Z0-9]/g, "");
    return remainder.length >= 8;
  },

  _ingestGeneric: async function ({ rawText, targetPhrase, category, fallbackDefinition, tags }) {
    const cleanTarget = (targetPhrase || "").trim();
    const cleanText = (rawText || "").trim();

    if (!cleanText || !cleanTarget) {
      return { status: "INVALID_INPUT", card: null, message: "Please fill in both the sentence and the target phrase." };
    }

    const duplicate = this._findDuplicate(cleanTarget);
    if (duplicate) {
      return {
        status: "DUPLICATE",
        card: duplicate,
        message: `"${cleanTarget}" is already in your deck (${duplicate.category}, Box ${duplicate.box_level}) -- skipped so you don't get a duplicate card.`
      };
    }

    const clozeTemplate = this._buildCloze(cleanText, cleanTarget);
    if (!clozeTemplate) {
      return {
        status: "MISSING_TARGET_IN_TEXT",
        card: null,
        message: `Your sentence doesn't contain "${cleanTarget}" word-for-word.`
      };
    }

    const enriched = await this.enrichCardData(cleanTarget, fallbackDefinition);

    const card = window.StorageEngine.addCard({
      word: cleanTarget,
      target_phrase: cleanTarget,
      category,
      card_type: "VOCAB",
      definition: enriched.definition,
      ipa: enriched.ipa,
      c1_synonyms: enriched.synonyms,
      sentences: [{ text: cleanText, source: "user_ingest" }],
      personal_context: cleanText,
      tags
    });

    return { status: "ADDED", card, message: `"${cleanTarget}" added to your deck.` };
  },

  ingestNYTClipping: function (rawText, targetPhrase) {
    return this._ingestGeneric({
      rawText,
      targetPhrase,
      category: "NYT Journalism",
      fallbackDefinition: `Journalistic C1/C2 usage of "${(targetPhrase || "").trim()}" in NYT.`,
      tags: ["NYT", "Clipping", "Custom Ingest"]
    });
  },

  ingestMovieSubtitle: function (rawText, targetPhrase, movieTitle = "Movie Script") {
    return this._ingestGeneric({
      rawText,
      targetPhrase,
      category: "Movie Scripts & Subtitles",
      fallbackDefinition: `Contextual dialogue expression from ${movieTitle}.`,
      tags: [movieTitle, "Dialogue", "Script"]
    });
  },

  ingestPodcastSnippet: function (rawText, targetPhrase, podcastName = "Podcast Transcript") {
    return this._ingestGeneric({
      rawText,
      targetPhrase,
      category: "Podcasts & Transcripts",
      fallbackDefinition: `Natural audio transcript expression from ${podcastName}.`,
      tags: [podcastName, "Podcast", "Audio Transcript"]
    });
  },

  ingestGoogleDriveJournal: function (rawText, targetPhrase) {
    return this._ingestGeneric({
      rawText,
      targetPhrase,
      category: "Personal Daily Journals",
      fallbackDefinition: `Personal narrative reflection from Google Drive journal.`,
      tags: ["Google Drive", "Journal", "Personal"]
    });
  },

  ingestAIPMInterview: function (rawText, targetPhrase) {
    return this._ingestGeneric({
      rawText,
      targetPhrase,
      category: "AI PM Technical Interviews",
      fallbackDefinition: `Technical AI PM interview usage of "${(targetPhrase || "").trim()}".`,
      tags: ["AI PM", "Technical Interview", "Custom Ingest"]
    });
  },

  ingestSongLyric: function (rawText, targetPhrase, songTitle = "Song") {
    return this._ingestGeneric({
      rawText,
      targetPhrase,
      category: "Curated Song Lyrics",
      fallbackDefinition: `Lyric expression from "${songTitle}".`,
      tags: [songTitle, "Lyrics", "Custom Ingest"]
    });
  },

  /**
   * Dual-Format Auto-Detect Importer for Markdown Error Logs (Vocab + Grammar Rules).
   * Generates collision-proof content-hash IDs (`source_id = hash(text)`).
   */
  parseFeedbackLogMarkdown: function (text) {
    const results = [];
    if (!text) return results;

    const normalized = text.replace(/\r\n/g, "\n");
    const blocks = normalized.split(/\n###\s+/).slice(1);

    blocks.forEach((block) => {
      const headingMatch = block.match(/^(\d+)?\.\s*(.+)/);
      const title = headingMatch ? headingMatch[2].split("\n")[0].trim() : "Log Rule";

      // 1. Check if block matches GRAMMAR Rule format
      const origMatch = block.match(/\*\*Original:\*\*\s*\*"([^"]+)"\*/i) || block.match(/❌\s*\*\*Original:\*\*\s*\*"([^"]+)"\*/i);
      const impMatch = block.match(/\*\*Improved:\*\*\s*\*"([^"]+)"\*/i) || block.match(/✅\s*\*\*Improved:\*\*\s*\*"([^"]+)"\*/i);

      if (origMatch && impMatch) {
        const origWrong = origMatch[1].trim();
        const impCorrect = impMatch[1].trim();

        // Extract Grammar Tips
        const tips = [];
        const tipsBlock = block.match(/\*\*Grammar Tip\(s\):\*\*\s*([\s\S]*?)(?=\n\n|\n#|$)/i);
        if (tipsBlock) {
          const lines = tipsBlock[1].split("\n");
          lines.forEach(l => {
            const cleanLine = l.replace(/^[*-\d\.\s]+/, "").trim();
            if (cleanLine) tips.push(cleanLine);
          });
        }

        // Infer Grammar Category
        let gCategory = "Prepositions";
        if (/agreement|plural|singular/i.test(block)) gCategory = "Agreement";
        else if (/article|the|a\s|an\s/i.test(block)) gCategory = "Articles";
        else if (/verb|gerund|infinitive/i.test(block)) gCategory = "Verb Forms & Gerunds";
        else if (/word choice|collocation|false friend/i.test(block)) gCategory = "Word Choice/Collocations";

        const hashId = "grammar_" + this.contentHash(origWrong + impCorrect);

        results.push({
          id: hashId,
          card_type: "GRAMMAR",
          word: title,
          target_phrase: title,
          rule_title: title,
          original_wrong: origWrong,
          improved_correct: impCorrect,
          grammar_tips: tips.length > 0 ? tips : ["Focus on natural C2 phrasing and correct syntax."],
          grammar_category: gCategory,
          category: "Grammar Drills",
          sentences: [{ text: impCorrect, source: "log_import" }],
          tags: ["Grammar", gCategory, title]
        });
        return;
      }

      // 2. Check if block matches VOCAB Correction format (❌ / ✅)
      const wrongMatch = block.match(/❌[^\n]*?\*"([^"]+)"\*/);
      const rightMatch = block.match(/✅[^\n]*?\*"([^"]+)"\*/);

      if (wrongMatch && rightMatch) {
        const wrongText = wrongMatch[1].trim();
        const rightRaw = rightMatch[1].trim();

        const boldMatch = rightRaw.match(/\*\*(.*?)\*\*/);
        const targetPhrase = (boldMatch ? boldMatch[1] : rightRaw).trim();
        const cleanSentence = rightRaw.replace(/\*\*/g, "");

        const hashId = "vocab_" + this.contentHash(targetPhrase + cleanSentence);

        results.push({
          id: hashId,
          card_type: "VOCAB",
          word: targetPhrase,
          target_phrase: targetPhrase,
          category: "Personal Error Log",
          definition: `Personal correction log: ${title}`,
          personal_context: cleanSentence,
          sentences: [{ text: cleanSentence, source: "log_import" }],
          soft_hedging_contrast: wrongText,
          executive_directness: cleanSentence,
          tags: ["Feedback Log", "Personal Error Log", title]
        });
      }
    });

    return results;
  },

  syncFeedbackLog: async function (text) {
    const parsed = this.parseFeedbackLogMarkdown(text);
    const added = [];
    const skipped = [];

    const existingCards = window.StorageEngine.getCards();
    const existingIds = new Set(existingCards.map(c => c.id));
    const existingWords = new Set(existingCards.map(c => (c.word || c.target_phrase || "").toLowerCase()));

    for (const item of parsed) {
      const isDuplicateId = existingIds.has(item.id);
      const isDuplicateWord = existingWords.has((item.word || "").toLowerCase());

      if (isDuplicateId || isDuplicateWord) {
        skipped.push(item.word);
        continue;
      }

      const card = window.StorageEngine.addCard(item);
      added.push(card);
    }

    return { added, skipped, totalParsed: parsed.length };
  },

  /**
   * Stores multi-file text chunks from Alexandria docs into localStorage.alexandria_context_corpus
   */
  storeAlexandriaCorpus: async function (fileList) {
    const corpusChunks = [];

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      try {
        const text = await file.text();
        // Split into 2-3 paragraph text chunks
        const chunks = text.split(/\n\s*\n/).filter(c => c.trim().length >= 40 && c.trim().length <= 600);
        chunks.forEach(chunk => {
          corpusChunks.push({
            fileName: file.name,
            text: chunk.trim()
          });
        });
      } catch (e) {
        console.warn("Failed to read file:", file.name, e);
      }
    }

    localStorage.setItem("alexandria_context_corpus", JSON.stringify(corpusChunks));
    return corpusChunks.length;
  },

  getRandomAlexandriaContext: function () {
    try {
      const raw = localStorage.getItem("alexandria_context_corpus");
      if (raw) {
        const chunks = JSON.parse(raw);
        if (chunks.length > 0) {
          const rand = Math.floor(Math.random() * chunks.length);
          return chunks[rand].text;
        }
      }
    } catch (e) {}
    return null;
  }
};
