# ☕🦕 PRD & Technical SPEC: Theasaurus (Project Tea-Saurus)

> **Document Version:** 1.0.0  
> **Project Name:** `Theasaurus` (Project Tea-Saurus ☕🦕)  
> **Date:** July 29, 2026  
> **Author:** Bettina (AI Product & Data Engineering Lead)  
> **Status:** Draft / Approved for Phase 1 Prototype  
> **Target Outcome:** Reactivate and solidify C1/C2 native fluency by October 2026 through active recall, spaced repetition, and real-world personal inputs.

---

## 📄 SECTION 1: Product Requirement Document (PRD)

### 1.1 Executive Summary & Problem Statement
Generic language apps (Duolingo, Anki) fail advanced learners (C1/C2) because they rely on passive recognition and generic, childish sentences ("The cat is under the table"). Passive reading of correction logs is equally inefficient for long-term retrieval. 

**C2 Mastery Engine (LingoFlow)** is a personalized, local web application designed to transform real-world personal inputs (technical AI PM interview prompts, NYT journalism, movie scripts, personal daily journals) into an interactive **Active Recall & Spaced Repetition (Cloze & Production)** engine.

---

### 1.2 Target User Persona
* **User Profile:** Senior Data/AI Product Lead preparing for top-tier international roles (US/UK/EU).
* **Core Need:** Re-activate dormant C2 English fluency, eliminate real-time lexical retrieval blocks during technical discussions, and master high-level journalistic and corporate idioms.
* **Non-Negotiable Constraint:** Zero generic fluff. Every exercise must use real, high-value, personal context.

---

### 1.3 The 7 Content Input Pillars
The system accepts and indexes 7 distinct categories of real-world text inputs:
1. **NYT Journalistic Clippings:** Real-world idioms (*"just broke ground"*, *"stave off"*, *"spearhead"*).
2. **Iconic Movie Scripts & Subtitles:** Contextual dialogue from films (*Love Actually, The Holiday, Four Weddings and a Funeral*).
3. **AI PM Technical Interview Simulations:** Scenario-based questions on RAG, agent orchestration, and data science trade-offs.
4. **Personal Daily Journals:** Everyday narratives (cooking, life reflections, personal boundaries).
5. **Curated Song Lyrics:** Strictly filtered for grammatical coherence (excluding non-standard gibberish).
6. **Personal Error & Feedback Log:** Direct integration with `28_english_learning_feedback.md`.
7. **Podcasts & Audio Transcripts:** Tech & business podcast expressions, conversational idioms, and interview transcripts (*The Daily, Lex Fridman, Latent Space, BBC 6 Minute English*).

---

### 1.4 Key Features & Functional Requirements

#### 🎯 Feature 1: Cloze Deletion Mode (Fill-in-the-Blanks)
* Displays real sentence contexts with C1/C2 target words or idioms omitted (e.g., *"A new semiconductor plant just _______ about an hour away."*).
* User types the missing word or selects from a curated C1 synonym list.

#### 🎯 Feature 2: Englishtown-Style Production Challenge & Mastery Track
* Prompts the user to generate an original sentence using a target idiom in a technical or personal scenario.
* Evaluates sentence correctness, grammar, and natural C1 phrasing.
* **Mastery Criteria:** A word is ONLY marked as **`MASTERED`** after 3 successful active productions across spaced intervals (Day 1 ➔ Day 4 ➔ Day 10).

#### 🔊 Feature 3: Native British Audio Shadowing (Web Speech API)
* Uses native browser audio (`window.speechSynthesis` with `en-GB` voice engine) to read correct target sentences out loud.
* Allows instant repetition for shadowing practice at controllable speeds ($0.8\times, 1.0\times, 1.2\times$).

#### 📖 Feature 4: OneLook & Datamuse Synonym Upgrade Engine
* Integrates free real-time API lookups (`Datamuse API` + `Free Dictionary API`).
* Automatically suggests C1/C2 vocabulary upgrades for basic words (e.g., *hard* ➔ *arduous / grueling / demanding*; *remove* ➔ *purge / strip out*).

#### 🎙️ Feature 5: ELSA-Style IPA Phonetic Breakdown & Shadowing Studio
* Displays exact International Phonetic Alphabet (IPA) transcriptions (e.g., `/ˈɑː.dʒu.əs/`) for target C1/C2 words.
* Interactive shadowing studio with native British (`en-GB`) playback, variable speeds ($0.8\times, 1.0\times, 1.2\times$), and optional Web Audio microphone recorder for self-evaluation.

#### 💼 Feature 6: Executive AI PM Tone & Vocal Directness Studio (Vocal Image Mode)
* Pushes the user to communicate like a Senior Anglo-American AI Product Manager (eliminating soft hedging, passive voice, and indirect phrasing like *"I think maybe..."* or *"we have a small issue"*).
* Direct feedback comparing **Soft/Latino Phrasing** vs **Native C2 Executive Directness** (e.g., *"We must stave off latency spikes"* / *"Let me spearhead the RAG migration"*).

---

## 🏗️ SECTION 2: Technical Specification (SPEC)

### 2.1 System Architecture Diagram

```mermaid
flowchart TD
    subgraph Data & Storage Layer (Cloud / Local)
        A1[Google Drive / Local Storage] -->|Markdown & JSON| B[Input Ingestion Parser]
        A2[28_english_learning_feedback.md] --> B
    end

    subgraph Core Application Engine (Local Browser)
        B --> C[Leitner 5-Box Spaced Repetition Engine]
        C --> D1[Cloze Mode Generator]
        C --> D2[Production Challenge Evaluator]
    end

    subgraph Free External & Native APIs
        E1["Datamuse API (api.datamuse.com)"] <-->|Synonym Lookups| C
        E2["Free Dictionary API (api.dictionaryapi.dev)"] <-->|Definitions & Phonetics| C
        E3["Web Speech API (window.speechSynthesis en-GB)"] <-->|Native Audio| D1 & D2
    end

    subgraph User Interface (Frontend)
        D1 & D2 --> F[Responsive Web UI: HTML5 / CSS3 / JS]
    end
```

---

### 2.2 API Specifications & Endpoints (100% Free, Zero Key)

#### 1. Datamuse Synonym API
* **Endpoint:** `GET https://api.datamuse.com/words?rel_syn={word}`
* **Purpose:** Retrieve exact C1/C2 synonyms ordered by semantic proximity.
* **Sample Response:**
```json
[
  {"word": "purge", "score": 1250},
  {"word": "strip out", "score": 980},
  {"word": "eliminate", "score": 850}
]
```

#### 2. Free Dictionary API (Definitions & MP3 Audio)
* **Endpoint:** `GET https://api.dictionaryapi.dev/api/v2/entries/en/{word}`
* **Purpose:** Fetch dictionary definitions, part of speech, and native MP3 audio files.

#### 3. Native Browser Speech Synthesis
* **Code Implementation:**
```javascript
function speakBritish(text) {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-GB'; // British English Native Voice
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
}
```

---

### 2.3 Spaced Repetition Data Model (Leitner 5-Box State)

```json
{
  "item_id": "vocab_break_ground_01",
  "target_phrase": "break ground",
  "category": "NYT Journalism",
  "c1_synonyms": ["initiate construction", "commence building", "spearhead"],
  "cloze_template": "The tech company just {target} on its new AI research center in Boston.",
  "box_level": 2,
  "last_reviewed": "2026-07-29T08:15:00Z",
  "next_review_due": "2026-08-01T08:15:00Z",
  "mastery_status": "LEARNING",
  "success_streak": 2
}
```

---

## 🗺️ SECTION 3: Implementation Roadmap

| Phase | Target Date | Scope & Deliverables |
| :--- | :--- | :--- |
| **Phase 1: MVP Prototype** | Post-USP / August | Clean single-page Web UI + Cloze Card Mode + Web Speech API (`en-GB`) + Datamuse API. |
| **Phase 2: Local & Drive Integration** | August / September | Sync with `28_english_learning_feedback.md` & Google Drive `.srt`/`.txt` scripts. |
| **Phase 3: AI Production Evaluator** | September | Interactive sentence production challenge with automated C1 grammar & context scoring. |

---
*PRD & SPEC generated and saved to `/Users/evabettinaacostadepaula/astral/astral/Ingles/PRD_SPEC_English_Active_Recall.md`.*
