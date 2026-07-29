/**
 * External & Native Browser API Services for Theasaurus (Project Tea-Saurus ☕🦕)
 * Handles Datamuse API, Free Dictionary API, Web Speech API (en-GB), and Microphone Shadowing Studio.
 */

window.AppServices = {
  /**
   * Fetches real-time synonyms from Datamuse API.
   * Endpoint: GET https://api.datamuse.com/words?rel_syn={word}
   */
  fetchSynonyms: async function (word) {
    try {
      const cleanWord = encodeURIComponent(word.trim());
      const response = await fetch(`https://api.datamuse.com/words?rel_syn=${cleanWord}&max=10`);
      if (!response.ok) throw new Error("Datamuse API error");
      const data = await response.json();
      return data.map((item) => item.word);
    } catch (err) {
      console.warn("Datamuse API lookup failed, falling back to local dataset:", err);
      return [];
    }
  },

  /**
   * Fetches dictionary definitions and phonetics from Free Dictionary API.
   * Endpoint: GET https://api.dictionaryapi.dev/api/v2/entries/en/{word}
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
   * Speaks text using Native Browser Speech Synthesis in British English (en-GB).
   * Supports speed rates: 0.8x, 1.0x, 1.2x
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

    // Cancel any ongoing speech
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = parseFloat(rate) || 1.0;
    utterance.pitch = 1.0;

    // Get available voices and pick British English (en-GB)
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

  // Microphone Shadowing Recording State
  mediaRecorder: null,
  audioChunks: [],
  recordedAudioUrl: null,

  /**
   * Starts recording user microphone input via Web Audio API.
   */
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

  /**
   * Stops recording user microphone input.
   */
  stopMicrophoneRecording: function (onComplete) {
    this.onRecordingComplete = onComplete;
    if (this.mediaRecorder && this.mediaRecorder.state !== "inactive") {
      this.mediaRecorder.stop();
      // Stop stream tracks
      this.mediaRecorder.stream.getTracks().forEach((track) => track.stop());
    }
  }
};

// Ensure voices are loaded asynchronously in Chrome/Safari
if ("speechSynthesis" in window) {
  window.speechSynthesis.onvoiceschanged = () => {
    window.speechSynthesis.getVoices();
  };
}
