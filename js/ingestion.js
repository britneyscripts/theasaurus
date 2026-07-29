/**
 * Ingestion Engine for Theasaurus (Project Tea-Saurus ☕🦕)
 * Handles ingestion workflows for NYT, Movie Subtitles, Podcasts, Google Drive Journals,
 * AI PM Interviews, Song Lyrics, and Error Log entries.
 * Automatically enriches ingested cards with real-time dictionary definitions, IPA phonetics, and C1 synonyms.
 *
 * IMPORTANT (fixes a real bug): every ingest function used to blindly trust that the target
 * phrase you typed actually appeared inside the sentence you pasted, and never checked for
 * duplicates. When those didn't match, it silently created broken cards -- either the Cloze
 * blank had nothing around it (if you only typed the bare word), or the "answer" stayed
 * plainly visible in the sentence (if the word wasn't found so nothing got blanked out), and
 * the same word could pile up as 2-3 separate dashboard cards with no warning. Every ingest
 * path now validates both of those things up front and returns a clear status instead of
 * silently doing the wrong thing.
 */

window.IngestionEngine = {
  /**
   * Helper to fetch definition and IPA phonetics automatically for ingested target phrase.
   */
  enrichCardData: async function (targetPhrase, fallbackDefinition) {
    let definition = fallbackDefinition;
    let ipa = "/.../";
    let synonyms = [];

    try {
      // 1. Fetch Free Dictionary API entry
      const dictEntry = await window.AppServices.fetchDictionaryEntry(targetPhrase);
      if (dictEntry) {
        ipa = dictEntry.phonetic || (dictEntry.phonetics && dictEntry.phonetics[0] ? dictEntry.phonetics[0].text : ipa);
        if (dictEntry.meanings && dictEntry.meanings[0] && dictEntry.meanings[0].definitions[0]) {
          definition = dictEntry.meanings[0].definitions[0].definition;
        }
      }

      // 2. Fetch Datamuse C1 synonyms
      synonyms = await window.AppServices.fetchSynonyms(targetPhrase);
    } catch (e) {
      console.warn("Auto-enrichment error during ingestion:", e);
    }

    return { definition, ipa, synonyms };
  },

  /**
   * Finds an existing card with the exact same target phrase (trimmed, case-insensitive),
   * regardless of which pillar/category it's in. Used to stop accidental duplicate cards.
   */
  _findDuplicate: function (targetPhrase) {
    const normalized = (targetPhrase || "").trim().toLowerCase();
    if (!normalized) return null;
    const cards = window.StorageEngine.getCards();
    return cards.find((c) => (c.target_phrase || "").trim().toLowerCase() === normalized) || null;
  },

  /**
   * Builds a cloze template by blanking the target phrase out of the raw text.
   * Returns null (instead of guessing) if the target phrase isn't actually present --
   * that's the case that used to silently produce a broken/unblanked card.
   */
  _buildCloze: function (rawText, targetPhrase) {
    const escaped = targetPhrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    if (!regex.test(rawText)) return null;
    return rawText.replace(regex, "{target}");
  },

  /**
   * Rejects cloze templates that are just the bare target word with nothing else around it
   * (e.g. pasting "decouple" as both the sentence AND the target phrase). Without real
   * sentence context, Cloze mode has nothing to show except an empty blank -- this is the
   * "word appears standalone" bug.
   */
  _hasEnoughContext: function (clozeTemplate) {
    const remainder = clozeTemplate.replace("{target}", "").replace(/[^a-zA-Z0-9]/g, "");
    return remainder.length >= 8;
  },

  /**
   * Shared ingestion path used by every "paste a sentence + target phrase" form.
   * Returns { status, card, message }:
   *   status: "ADDED" | "DUPLICATE" | "MISSING_TARGET_IN_TEXT" | "INVALID_INPUT"
   */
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
        message: `Your sentence doesn't contain "${cleanTarget}" word-for-word. Cloze mode works by blanking that exact text out of the sentence you paste, so it has to appear in there -- edit the sentence (or the target phrase) and try again.`
      };
    }

    if (!this._hasEnoughContext(clozeTemplate)) {
      return {
        status: "NO_SENTENCE_CONTEXT",
        card: null,
        message: `"${cleanTarget}" needs to be inside a real sentence, not just the bare word by itself. Cloze mode needs surrounding context to make a fill-in-the-blank exercise -- paste the full sentence it came from, not just the target word.`
      };
    }

    const enriched = await this.enrichCardData(cleanTarget, fallbackDefinition);

    const card = window.StorageEngine.addCard({
      target_phrase: cleanTarget,
      category,
      definition: enriched.definition,
      ipa: enriched.ipa,
      c1_synonyms: enriched.synonyms,
      cloze_template: clozeTemplate,
      context_sentence: cleanText,
      tags
    });

    return { status: "ADDED", card, message: `"${cleanTarget}" added to your deck.` };
  },

  /**
   * Processes raw NYT article excerpt and generates a structured Cloze card with auto-fetched definition.
   */
  ingestNYTClipping: function (rawText, targetPhrase) {
    return this._ingestGeneric({
      rawText,
      targetPhrase,
      category: "NYT Journalism",
      fallbackDefinition: `Journalistic C1/C2 usage of "${(targetPhrase || "").trim()}" in NYT.`,
      tags: ["NYT", "Clipping", "Custom Ingest"]
    });
  },

  /**
   * Processes movie subtitle line or script snippet.
   */
  ingestMovieSubtitle: function (rawText, targetPhrase, movieTitle = "Movie Script") {
    return this._ingestGeneric({
      rawText,
      targetPhrase,
      category: "Movie Scripts & Subtitles",
      fallbackDefinition: `Contextual dialogue expression from ${movieTitle}.`,
      tags: [movieTitle, "Dialogue", "Script"]
    });
  },

  /**
   * Processes podcast transcript snippet.
   */
  ingestPodcastSnippet: function (rawText, targetPhrase, podcastName = "Podcast Transcript") {
    return this._ingestGeneric({
      rawText,
      targetPhrase,
      category: "Podcasts & Transcripts",
      fallbackDefinition: `Natural audio transcript expression from ${podcastName}.`,
      tags: [podcastName, "Podcast", "Audio Transcript"]
    });
  },

  /**
   * Processes Google Drive Journal entry or pasted document text.
   */
  ingestGoogleDriveJournal: function (rawText, targetPhrase) {
    return this._ingestGeneric({
      rawText,
      targetPhrase,
      category: "Personal Daily Journals",
      fallbackDefinition: `Personal narrative reflection from Google Drive journal.`,
      tags: ["Google Drive", "Journal", "Personal"]
    });
  },

  /**
   * Processes an AI PM technical interview scenario snippet (Pillar 3).
   */
  ingestAIPMInterview: function (rawText, targetPhrase) {
    return this._ingestGeneric({
      rawText,
      targetPhrase,
      category: "AI PM Technical Interviews",
      fallbackDefinition: `Technical AI PM interview usage of "${(targetPhrase || "").trim()}".`,
      tags: ["AI PM", "Technical Interview", "Custom Ingest"]
    });
  },

  /**
   * Processes a curated song lyric line (Pillar 5).
   */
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
   * Manually adds a single Personal Error Log entry (Pillar 6) -- a lighter-weight
   * alternative to bulk-syncing the whole 28_english_learning_feedback.md file below.
   */
  ingestErrorLogManual: async function (incorrectText, correctedText, targetPhrase) {
    const cleanTarget = (targetPhrase || "").trim();
    const cleanWrong = (incorrectText || "").trim();
    const cleanCorrected = (correctedText || "").trim();

    if (!cleanWrong || !cleanCorrected || !cleanTarget) {
      return { status: "INVALID_INPUT", card: null, message: "Please fill in the incorrect text, corrected sentence, and target phrase." };
    }

    const duplicate = this._findDuplicate(cleanTarget);
    if (duplicate) {
      return {
        status: "DUPLICATE",
        card: duplicate,
        message: `"${cleanTarget}" is already in your deck (${duplicate.category}, Box ${duplicate.box_level}) -- skipped so you don't get a duplicate card.`
      };
    }

    const clozeTemplate = this._buildCloze(cleanCorrected, cleanTarget);
    if (!clozeTemplate) {
      return {
        status: "MISSING_TARGET_IN_TEXT",
        card: null,
        message: `Your corrected sentence doesn't contain "${cleanTarget}" word-for-word -- fix the sentence or the target phrase so Cloze mode has something to blank out.`
      };
    }

    if (!this._hasEnoughContext(clozeTemplate)) {
      return {
        status: "NO_SENTENCE_CONTEXT",
        card: null,
        message: `The corrected sentence needs real context around "${cleanTarget}", not just the bare word -- write out the full corrected sentence.`
      };
    }

    const enriched = await this.enrichCardData(cleanTarget, `Personal correction: "${cleanWrong}" -> "${cleanCorrected}"`);

    const card = window.StorageEngine.addCard({
      target_phrase: cleanTarget,
      category: "Personal Error Log",
      definition: enriched.definition,
      ipa: enriched.ipa,
      c1_synonyms: enriched.synonyms,
      cloze_template: clozeTemplate,
      context_sentence: cleanCorrected,
      soft_hedging_contrast: cleanWrong,
      executive_directness: cleanCorrected,
      tags: ["Feedback Log", "Manual Entry"]
    });

    return { status: "ADDED", card, message: `"${cleanTarget}" added to your deck.` };
  },

  /**
   * Parses 28_english_learning_feedback.md's structure into card data (does not touch storage).
   * Expected block shape, repeated under "### N. Title" headings:
   *   * ❌ **Label:** *"wrong text"*
   *   * ✅ **Label:** *"correct text with **bolded target term(s)**"*
   * Blocks that don't match this shape, or where the bolded target term doesn't actually
   * appear in the corrected sentence, are skipped rather than turned into a broken card.
   */
  parseFeedbackLogMarkdown: function (text) {
    const results = [];
    if (!text) return results;

    const normalized = text.replace(/\r\n/g, "\n");
    const blocks = normalized.split(/\n###\s+/).slice(1);

    blocks.forEach((block) => {
      const headingMatch = block.match(/^(\d+)\.\s*(.+)/);
      if (!headingMatch) return;
      const sectionNumber = headingMatch[1];
      const title = headingMatch[2].trim();

      const wrongMatch = block.match(/❌[^\n]*?\*"([^"]+)"\*/);
      const rightMatch = block.match(/✅[^\n]*?\*"([^"]+)"\*/);
      if (!wrongMatch || !rightMatch) return; // skip entries that don't match the expected format

      const wrongText = wrongMatch[1].trim();
      const rightRaw = rightMatch[1].trim();

      const boldMatch = rightRaw.match(/\*\*(.*?)\*\*/);
      const targetPhrase = (boldMatch ? boldMatch[1] : rightRaw).trim();
      const cleanSentence = rightRaw.replace(/\*\*/g, "");

      const clozeTemplate = this._buildCloze(cleanSentence, targetPhrase);
      if (!clozeTemplate || !this._hasEnoughContext(clozeTemplate)) return; // no usable sentence context -- skip rather than fake it

      results.push({
        source_id: `feedback_${sectionNumber}`,
        target_phrase: targetPhrase,
        category: "Personal Error Log",
        definition: `Personal correction log: ${title}`,
        cloze_template: clozeTemplate,
        context_sentence: cleanSentence,
        soft_hedging_contrast: wrongText,
        executive_directness: cleanSentence,
        tags: ["Feedback Log", "Personal Error Log", title]
      });
    });

    return results;
  },

  /**
   * Syncs 28_english_learning_feedback.md content into the Leitner deck. Browsers can't
   * silently read arbitrary local files (security sandboxing), so this takes text already
   * read via a user-initiated <input type="file"> picker -- see app.js. Safe to re-run:
   * entries already imported (matched by source_id, or by an exact existing target phrase)
   * are skipped, not duplicated.
   */
  syncFeedbackLog: async function (text) {
    const parsed = this.parseFeedbackLogMarkdown(text);
    const added = [];
    const skipped = [];

    for (const item of parsed) {
      const alreadyImported = window.StorageEngine.cardExistsBySourceId(item.source_id);
      const duplicatePhrase = this._findDuplicate(item.target_phrase);
      if (alreadyImported || duplicatePhrase) {
        skipped.push(item.target_phrase);
        continue;
      }
      const enriched = await this.enrichCardData(item.target_phrase, item.definition);
      const card = window.StorageEngine.addCard({
        ...item,
        ipa: enriched.ipa,
        c1_synonyms: enriched.synonyms
      });
      added.push(card);
    }

    return { added, skipped, totalParsed: parsed.length };
  }
};
