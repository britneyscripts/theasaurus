/**
 * Theasaurus V2 (Project Tea-Saurus ☕🦕) - Pre-seeded Vocabulary & Grammar Rule Cards
 * Covers all 7 Content Input Pillars + Spaced Grammar Drills with IPA phonetics & C2 upgrades.
 */

window.SEED_CARDS = [
  // -------------------------------------------------------------
  // GRAMMAR RULE CARDS (card_type: "GRAMMAR")
  // -------------------------------------------------------------
  {
    id: "grammar_01",
    card_type: "GRAMMAR",
    word: "Prohibited from",
    rule_title: "Preposition with \"Prohibited\" & \"Other than\"",
    original_wrong: "You're totally prohibited on talk to me in other language but English.",
    improved_correct: "You are strictly prohibited from speaking to me in any language other than English.",
    grammar_tips: [
      "Prohibited takes the preposition 'from' followed by a gerund (-ing verb): 'prohibited from speaking'.",
      "For non-inclusive language comparisons, use 'any language other than English' rather than 'in other language but'."
    ],
    grammar_category: "Prepositions",
    category: "Grammar Drills",
    box_level: 1,
    last_reviewed: null,
    next_review_due: new Date().toISOString(),
    mastery_status: "LEARNING",
    success_streak: 0,
    sentences: [
      { text: "Employees are strictly prohibited from sharing credentials in any environment other than production.", source: "seed" }
    ],
    tags: ["Grammar", "Prepositions", "Feedback Log"]
  },
  {
    id: "grammar_02",
    card_type: "GRAMMAR",
    word: "Relatives vs Parents",
    rule_title: "False Friend: \"Parents\" vs \"Relatives\"",
    original_wrong: "We gather every parent we have to celebrate Christmas.",
    improved_correct: "We gather every relative we have to celebrate Christmas.",
    grammar_tips: [
      "'Parents' refers ONLY to mother and father (mãe e pai).",
      "Use 'relatives' or 'extended family' for uncles, aunts, cousins, and grandparents (parentes)."
    ],
    grammar_category: "Word Choice/Collocations",
    category: "Grammar Drills",
    box_level: 1,
    last_reviewed: null,
    next_review_due: new Date().toISOString(),
    mastery_status: "LEARNING",
    success_streak: 0,
    sentences: [
      { text: "During the holidays, extended relatives gather to celebrate traditional family reunions.", source: "seed" }
    ],
    tags: ["Grammar", "False Friend", "Feedback Log"]
  },

  // -------------------------------------------------------------
  // PILLAR 1: NYT Journalistic Clippings
  // -------------------------------------------------------------
  {
    id: "nyt_01",
    card_type: "VOCAB",
    target_phrase: "spearhead",
    word: "spearhead",
    ipa: "/ˈspɪə.hed/",
    category: "NYT Journalism",
    definition: "To lead, initiate, or head an enterprise, movement, or technical initiative.",
    c1_synonyms: ["lead", "champion", "pioneer", "drive", "orchestrate"],
    context_sentence: "The lead data architect will spearhead the new real-time vector search integration.",
    sentences: [
      { text: "The lead data architect will spearhead the new real-time vector search integration.", source: "seed" },
      { text: "She was chosen to spearhead the enterprise RAG migration across EMEA regions.", source: "seed" }
    ],
    soft_hedging_contrast: "We could try to start working on the new vector search if possible.",
    executive_directness: "I will spearhead the real-time vector search integration to maximize query performance.",
    box_level: 1,
    last_reviewed: null,
    next_review_due: new Date().toISOString(),
    mastery_status: "LEARNING",
    success_streak: 0,
    tags: ["NYT", "Leadership", "C2 Idiom"]
  },
  {
    id: "nyt_02",
    card_type: "VOCAB",
    target_phrase: "stave off",
    word: "stave off",
    ipa: "/steɪv ɒf/",
    category: "NYT Journalism",
    definition: "To avert, ward off, or temporarily delay something undesirable.",
    c1_synonyms: ["avert", "ward off", "fend off", "forestall", "prevent"],
    context_sentence: "The engineering team deployed caching clusters to stave off severe API latency degradation.",
    sentences: [
      { text: "The engineering team deployed caching clusters to stave off severe API latency degradation.", source: "seed" }
    ],
    soft_hedging_contrast: "We should maybe add some cache so the system doesn't get slow.",
    executive_directness: "We must immediately deploy Redis caching to stave off latency spikes during peak load.",
    box_level: 1,
    last_reviewed: null,
    next_review_due: new Date().toISOString(),
    mastery_status: "LEARNING",
    success_streak: 0,
    tags: ["NYT", "Journalism", "C2 Verb"]
  },
  {
    id: "nyt_03",
    card_type: "VOCAB",
    target_phrase: "lay the groundwork",
    word: "lay the groundwork",
    ipa: "/leɪ ðə ˈɡraʊnd.wɜːk/",
    category: "NYT Journalism",
    definition: "To prepare the initial foundation or essential preconditions for future progress.",
    c1_synonyms: ["pave the way", "prepare the ground", "establish foundations", "set the stage"],
    context_sentence: "Initial synthetic data benchmarks will lay the groundwork for our multi-agent orchestration roadmap.",
    sentences: [
      { text: "Initial synthetic data benchmarks will lay the groundwork for our multi-agent orchestration roadmap.", source: "seed" }
    ],
    soft_hedging_contrast: "We can do some testing first before we build agents.",
    executive_directness: "Our benchmark suite will lay the groundwork for a robust multi-agent orchestration framework.",
    box_level: 1,
    last_reviewed: null,
    next_review_due: new Date().toISOString(),
    mastery_status: "LEARNING",
    success_streak: 0,
    tags: ["NYT", "Strategy", "Phrasal Idiom"]
  },

  // -------------------------------------------------------------
  // PILLAR 2: Movie Scripts & Subtitles (e.g. Love Actually)
  // -------------------------------------------------------------
  {
    id: "movie_01",
    card_type: "VOCAB",
    target_phrase: "hopeless romantic",
    word: "hopeless romantic",
    ipa: "/ˈhəʊp.ləs rəʊˈmæn.tɪk/",
    category: "Movie Scripts & Subtitles",
    definition: "Someone who holds optimistic, romantic views on love despite realistic odds.",
    c1_synonyms: ["idealist", "romantic fool", "sentimentalist"],
    context_sentence: "Hugh Grant plays a hopeless romantic who stumbles through awkward yet charming conversations.",
    sentences: [
      { text: "Hugh Grant plays a hopeless romantic who stumbles through awkward yet charming conversations.", source: "seed" }
    ],
    soft_hedging_contrast: "He plays a romantic idiot in the film.",
    executive_directness: "Grant portrays a hopeless romantic, navigating complex emotional ties with British charm.",
    box_level: 1,
    last_reviewed: null,
    next_review_due: new Date().toISOString(),
    mastery_status: "LEARNING",
    success_streak: 0,
    tags: ["Love Actually", "Movie Dialogue"]
  },
  {
    id: "movie_02",
    card_type: "VOCAB",
    target_phrase: "intertwined",
    word: "intertwined",
    ipa: "/ˌɪn.təˈtwaɪnd/",
    category: "Movie Scripts & Subtitles",
    definition: "Closely connected, twisted, or woven together into a complex narrative.",
    c1_synonyms: ["intermingled", "woven together", "interconnected"],
    context_sentence: "Love Actually features ten intertwined storylines that converge during the Christmas holiday.",
    sentences: [
      { text: "Love Actually features ten intertwined storylines that converge during the Christmas holiday.", source: "seed" }
    ],
    soft_hedging_contrast: "The movie has a lot of crossed stories about love.",
    executive_directness: "The film skillfully balances ten intertwined storylines surrounding human connection.",
    box_level: 1,
    last_reviewed: null,
    next_review_due: new Date().toISOString(),
    mastery_status: "LEARNING",
    success_streak: 0,
    tags: ["Love Actually", "Narrative Structure"]
  },

  // -------------------------------------------------------------
  // PILLAR 3: AI PM Technical Interview Simulations (thesisUSP Context)
  // -------------------------------------------------------------
  {
    id: "aipm_01",
    card_type: "VOCAB",
    target_phrase: "decouple",
    word: "decouple",
    ipa: "/diːˈkʌp.əl/",
    category: "AI PM Technical Interviews",
    definition: "To separate software components or system layers so they operate independently.",
    c1_synonyms: ["isolate", "disentangle", "separate", "modularize"],
    context_sentence: "To reduce inference latency, we must decouple the feature extraction pipeline from vector retrieval.",
    sentences: [
      { text: "To reduce inference latency, we must decouple the feature extraction pipeline from vector retrieval.", source: "seed" }
    ],
    soft_hedging_contrast: "I think we can split the code into two parts if that makes it faster.",
    executive_directness: "We will decouple vector retrieval from feature extraction to achieve SLA inference targets.",
    box_level: 1,
    last_reviewed: null,
    next_review_due: new Date().toISOString(),
    mastery_status: "LEARNING",
    success_streak: 0,
    tags: ["thesisUSP", "AI Engineering"]
  },
  {
    id: "aipm_02",
    card_type: "VOCAB",
    target_phrase: "mitigate hallucination",
    word: "mitigate hallucination",
    ipa: "/ˈmɪt.ɪ.ɡeɪt həˌluː.sɪˈneɪ.ʃən/",
    category: "AI PM Technical Interviews",
    definition: "To reduce or prevent false or ungrounded generative AI model outputs.",
    c1_synonyms: ["curb false outputs", "minimize generative error", "enforce grounding"],
    context_sentence: "We integrated dense semantic retrieval and re-ranking to mitigate hallucination in our enterprise assistant.",
    sentences: [
      { text: "We integrated dense semantic retrieval and re-ranking to mitigate hallucination in our enterprise assistant.", source: "seed" }
    ],
    soft_hedging_contrast: "We try to make the AI not invent things when talking to users.",
    executive_directness: "By enforcing grounded RAG constraints, we systematically mitigate hallucination risk across enterprise queries.",
    box_level: 1,
    last_reviewed: null,
    next_review_due: new Date().toISOString(),
    mastery_status: "LEARNING",
    success_streak: 0,
    tags: ["thesisUSP", "RAG"]
  }
];
