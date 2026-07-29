/**
 * External & Native Browser API Services for Theasaurus (Project Tea-Saurus ☕🦕)
 * Handles Gemini API (gemini-3.6-flash), Datamuse API, Free Dictionary API, Tatoeba API,
 * Web Speech API (en-GB), and Microphone Shadowing Studio.
 */

window.AppServices = {
  /**
   * Retrieves saved Settings from LocalStorage.
   */
  getSettings: function () {
    try {
      const raw = localStorage.getItem("theasaurus_settings");
      if (raw) return JSON.parse(raw);
    } catch (e) {
      console.error("Failed to parse settings:", e);
    }
    return {
      apiKey: "",
      model: "gemini-3.6-flash"
    };
  },

  /**
   * Saves Settings to LocalStorage.
   */
  saveSettings: function (settings) {
    try {
      localStorage.setItem("theasaurus_settings", JSON.stringify(settings));
    } catch (e) {
      console.error("Failed to save settings:", e);
    }
  },

  /**
   * Calls Google Gemini API with Structured Output JSON Schema.
   * Endpoint: POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent
   */
  callGeminiStructured: async function (promptText, responseSchema) {
    const settings = this.getSettings();
    if (!settings.apiKey) {
      throw new Error("Gemini API key is not configured in Settings.");
    }

    const model = settings.model || "gemini-3.6-flash";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    const requestBody = {
      contents: [{ role: "user", parts: [{ text: promptText }] }],
      generationConfig: {
        responseMimeType: "application/json"
      }
    };

    if (responseSchema) {
      requestBody.generationConfig.responseSchema = responseSchema;
    }

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": settings.apiKey
      },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Gemini API error (${response.status}): ${errText}`);
    }

    const data = await response.json();
    if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts[0]) {
      const jsonText = data.candidates[0].content.parts[0].text;
      return JSON.parse(jsonText);
    }

    throw new Error("Invalid response format from Gemini API");
  },

  /**
   * Fetches real example sentences from Tatoeba Public API ($0 Free Tier).
   * Endpoint: GET https://tatoeba.org/en/api_v0/search?from=eng&query={word}
   */
  fetchTatoebaSentences: async function (word) {
    try {
      const cleanWord = encodeURIComponent(word.trim());
      const response = await fetch(`https://tatoeba.org/en/api_v0/search?from=eng&query=${cleanWord}`);
      if (!response.ok) throw new Error("Tatoeba API error");
      const data = await response.json();
      if (data.results && data.results.length > 0) {
        return data.results
          .filter(r => r.text && r.text.toLowerCase().includes(word.toLowerCase()))
          .map(r => ({ text: r.text, source: "tatoeba" }));
      }
      return [];
    } catch (e) {
      console.warn("Tatoeba lookup failed:", e);
      return [];
    }
  },

  /**
   * Fetches real-time synonyms from Datamuse API.
   */
  fetchSynonyms: async function (word) {
    try {
      const cleanWord = encodeURIComponent(word.trim());
      const response = await fetch(`https://api.datamuse.com/words?rel_syn=${cleanWord}&max=10`);
      if (!response.ok) throw new Error("Datamuse API error");
      const data = await response.json();
      return data.map((item) => item.word);
    } catch (err) {
      console.warn("Datamuse API lookup failed:", err);
      return [];
    }
  },

  /**
   * Fetches dictionary definitions and phonetics from Free Dictionary API.
   */
  fetchDictionaryEntry: async function (word) {
    try {
      const cleanWord = encodeURIComponent(word.trim());
      const response = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${cleanWord}`);
      if (!response.ok) throw new Error("Dictionary API entry not found");
      const data = await response.json();
      return data[0];
    } catch (err) {
      console.warn("Dictionary API lookup error:", err);
      return null;
    }
  },

  /**
   * Hybrid Sourcing Engine: Generates ~5 example sentences for a word.
   * Tries Gemini API structured output first; falls back silently to Free Dictionary API + Tatoeba.
   */
  enrichWordSentences: async function (word, category = "General C1") {
    let sentences = [];

    // 1. Try Gemini API if key is present
    const settings = this.getSettings();
    if (settings.apiKey) {
      try {
        const prompt = `Generate 5 sophisticated C1/C2 level English example sentences using the target word/phrase "${word}". Register context: ${category}.`;
        const schema = {
          type: "object",
          properties: {
            sentences: {
              type: "array",
              items: {
                type: "object",
                properties: { text: { type: "string" } },
                required: ["text"]
              }
            }
          },
          required: ["sentences"]
        };

        const result = await this.callGeminiStructured(prompt, schema);
        if (result && result.sentences && result.sentences.length > 0) {
          sentences = result.sentences.map(s => ({ text: s.text, source: "gemini" }));
          return sentences;
        }
      } catch (err) {
        console.warn("Gemini API call failed, falling back to Tier A Free APIs:", err.message);
      }
    }

    // 2. Tier A Free Fallback (Free Dictionary API + Tatoeba)
    try {
      const dictEntry = await this.fetchDictionaryEntry(word);
      if (dictEntry && dictEntry.meanings) {
        dictEntry.meanings.forEach(m => {
          if (m.definitions) {
            m.definitions.forEach(d => {
              if (d.example) {
                sentences.push({ text: d.example, source: "dictionary" });
              }
            });
          }
        });
      }
    } catch (e) {}

    // Add Tatoeba sentences to pad out pool
    const tatoebaSentences = await this.fetchTatoebaSentences(word);
    sentences = sentences.concat(tatoebaSentences);

    // Filter duplicates
    const uniqueMap = new Map();
    sentences.forEach(s => uniqueMap.set(s.text.toLowerCase(), s));
    return Array.from(uniqueMap.values());
  },

  /**
   * Generates ONE fresh sentence pair testing the SAME grammar rule as the given card, in a
   * new context -- this is what actually makes grammar review test rule application instead
   * of memorization of one fixed sentence. Requires a Gemini key; returns null otherwise (the
   * caller falls back to the card's static seed original_wrong/improved_correct pair).
   */
  enrichGrammarVariant: async function (card) {
    const settings = this.getSettings();
    if (!settings.apiKey) return null;

    try {
      const contextChunk = (window.IngestionEngine && window.IngestionEngine.getRandomAlexandriaContext)
        ? window.IngestionEngine.getRandomAlexandriaContext()
        : null;

      const prompt = `You are generating a fresh grammar drill for a C1/C2 English learner.
Grammar rule: "${card.rule_title || card.word}"
Rule explanation: ${(card.grammar_tips || []).join(" ")}
Generate ONE new sentence pair that requires applying this SAME grammar rule in a NEW context --
do not reuse the original example sentence. Provide:
- original_wrong: a plausible sentence a learner might mistakenly write, containing the same type of grammar error.
- improved_correct: the corrected version, properly applying the rule.
${contextChunk ? `Match the register/vocabulary of this real technical writing sample (don't copy it, just match tone): "${contextChunk}"` : "Use a professional/technical register."}`;

      const schema = {
        type: "object",
        properties: {
          original_wrong: { type: "string" },
          improved_correct: { type: "string" }
        },
        required: ["original_wrong", "improved_correct"]
      };

      const result = await this.callGeminiStructured(prompt, schema);
      if (result && result.original_wrong && result.improved_correct) {
        return { original_wrong: result.original_wrong, improved_correct: result.improved_correct, source: "gemini" };
      }
      return null;
    } catch (err) {
      console.warn("Gemini grammar variant generation failed, sticking with seed pair:", err.message);
      return null;
    }
  },

  /**
   * Speaks text using Native Browser Speech Synthesis in British English (en-GB).
   */
  speakBritish: function (text, rate = 1.0) {
    if (!("speechSynthesis" in window)) {
      if (window.showToast) {
        window.showToast("🔇 Speech Synthesis is not supported in this browser.");
      } else {
        alert("Browser Speech Synthesis is not supported in your browser.");
      }
      return;
    }

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = parseFloat(rate) || 1.0;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const britishVoice =
      voices.find((v) => v.lang === "en-GB" || v.name.includes("British") || v.name.includes("UK")) ||
      voices.find((v) => v.lang.startsWith("en"));

    if (britishVoice) {
      utterance.voice = britishVoice;
    } else {
      utterance.lang = "en-GB";
    }

    window.speechSynthesis.speak(utterance);
  },

  mediaRecorder: null,
  audioChunks: [],
  recordedAudioUrl: null,

  startMicrophoneRecording: async function (onStart, onError) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.mediaRecorder = new MediaRecorder(stream);
      this.audioChunks = [];

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.audioChunks.push(event.data);
        }
      };

      this.mediaRecorder.onstop = () => {
        const audioBlob = new Blob(this.audioChunks, { type: "audio/webm" });
        this.recordedAudioUrl = URL.createObjectURL(audioBlob);
        if (this.onRecordingComplete) {
          this.onRecordingComplete(this.recordedAudioUrl);
        }
      };

      this.mediaRecorder.start();
      if (onStart) onStart();
    } catch (err) {
      console.error("Microphone access denied or error:", err);
      if (onError) onError(err);
    }
  },

  stopMicrophoneRecording: function (onComplete) {
    this.onRecordingComplete = onComplete;
    if (this.mediaRecorder && this.mediaRecorder.state !== "inactive") {
      this.mediaRecorder.stop();
      this.mediaRecorder.stream.getTracks().forEach((track) => track.stop());
    }
  }
};

if ("speechSynthesis" in window) {
  window.speechSynthesis.onvoiceschanged = () => {
    window.speechSynthesis.getVoices();
  };
}
