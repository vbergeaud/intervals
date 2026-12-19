import React, { useState, useEffect, useRef, useCallback } from "react";
import SingMode, { VOICE_TYPES } from "./SingMode";
import RhythmMode from "./RhythmMode";

// ============================================================
// Données de solfège
// ============================================================

// Noms des notes selon la langue (l'allemand utilise H pour Si)
const NOTE_NAMES_BY_LANG = {
  fr: ["Do", "Do#", "Ré", "Ré#", "Mi", "Fa", "Fa#", "Sol", "Sol#", "La", "La#", "Si"],
  en: ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"],
  es: ["Do", "Do#", "Re", "Re#", "Mi", "Fa", "Fa#", "Sol", "Sol#", "La", "La#", "Si"],
  de: ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "H"],
};

// Nom MIDI -> fréquence
const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

const INTERVALS = [
  {
    id: "m2", semitones: 1, short: "m2",
    names: { fr: "Seconde mineure", en: "Minor second", es: "Segunda menor", de: "Kleine Sekunde" },
    songsUp: "Les Dents de la Mer (thème, en montant)",
    songsDown: "Pour Élise (début, en descendant)",
  },
  {
    id: "M2", semitones: 2, short: "M2",
    names: { fr: "Seconde majeure", en: "Major second", es: "Segunda mayor", de: "Große Sekunde" },
    songsUp: "Happy Birthday (notes 2 et 3, en montant)",
    songsDown: "Frère Jacques (fin de phrase : Mi-Ré-Do)",
  },
  {
    id: "m3", semitones: 3, short: "m3",
    names: { fr: "Tierce mineure", en: "Minor third", es: "Tercera menor", de: "Kleine Terz" },
    songsUp: "Greensleeves (début)",
    songsDown: "Hey Jude (début)",
  },
  {
    id: "M3", semitones: 4, short: "M3",
    names: { fr: "Tierce majeure", en: "Major third", es: "Tercera mayor", de: "Große Terz" },
    songsUp: "Oh When the Saints (début)",
    songsDown: "Symphonie n°40 de Mozart (début)",
  },
  {
    id: "P4", semitones: 5, short: "P4",
    names: { fr: "Quarte juste", en: "Perfect fourth", es: "Cuarta justa", de: "Reine Quarte" },
    songsUp: "La Marseillaise (Do→Sol)",
    songsDown: "Summertime (début)",
  },
  {
    id: "tritone", semitones: 6, short: "TT",
    names: { fr: "Triton", en: "Tritone", es: "Tritono", de: "Tritonus" },
    songsUp: "Maria (West Side Story)",
    songsDown: "Blue Seven (Sonny Rollins)",
  },
  {
    id: "P5", semitones: 7, short: "P5",
    names: { fr: "Quinte juste", en: "Perfect fifth", es: "Quinta justa", de: "Reine Quinte" },
    songsUp: "Star Wars (fanfare, Do→Sol)",
    songsDown: "Feelings (début)",
  },
  {
    id: "m6", semitones: 8, short: "m6",
    names: { fr: "Sixte mineure", en: "Minor sixth", es: "Sexta menor", de: "Kleine Sexte" },
    songsUp: "The Entertainer (début)",
    songsDown: "We Are the Champions (début)",
  },
  {
    id: "M6", semitones: 9, short: "M6",
    names: { fr: "Sixte majeure", en: "Major sixth", es: "Sexta mayor", de: "Große Sexte" },
    songsUp: "My Way (début)",
    songsDown: "My Way (début, chanté à l'envers)",
  },
  {
    id: "m7", semitones: 10, short: "m7",
    names: { fr: "Septième mineure", en: "Minor seventh", es: "Séptima menor", de: "Kleine Septime" },
    songsUp: "Somewhere (West Side Story, refrain)",
    songsDown: "Somewhere (refrain, chanté à l'envers)",
  },
  {
    id: "M7", semitones: 11, short: "M7",
    names: { fr: "Septième majeure", en: "Major seventh", es: "Séptima mayor", de: "Große Septime" },
    songsUp: "Take On Me (refrain)",
    songsDown: "Take On Me (refrain, chanté à l'envers)",
  },
  {
    id: "P8", semitones: 12, short: "P8",
    names: { fr: "Octave", en: "Octave", es: "Octava", de: "Oktave" },
    songsUp: "Somewhere Over the Rainbow (notes 1 et 2)",
    songsDown: "Willow Weep for Me (début)",
  },
];

// ============================================================
// Niveaux de difficulté croissante
// ============================================================

const LEVELS = [
  {
    id: 1, direction: "up", harmonic: false, questions: 10,
    pool: ["m2", "M2", "m3", "M3"],
    names: { fr: "Secondes & Tierces", en: "Seconds & Thirds", es: "Segundas y terceras", de: "Sekunden & Terzen" },
    descriptions: {
      fr: "Intervalles ascendants parmi les plus courants. Idéal pour débuter.",
      en: "Ascending intervals among the most common. Perfect for beginners.",
      es: "Intervalos ascendentes de los más comunes. Ideal para empezar.",
      de: "Aufsteigende Intervalle, die häufigsten. Ideal für Anfänger.",
    },
  },
  {
    id: 2, direction: "up", harmonic: false, questions: 10,
    pool: ["P4", "tritone", "P5"],
    names: { fr: "Quartes & Quintes", en: "Fourths & Fifths", es: "Cuartas y quintas", de: "Quarten & Quinten" },
    descriptions: {
      fr: "Quarte, triton et quinte, joués en montant.",
      en: "Fourth, tritone and fifth, played upward.",
      es: "Cuarta, tritono y quinta, en ascenso.",
      de: "Quarte, Tritonus und Quinte, aufsteigend.",
    },
  },
  {
    id: 3, direction: "up", harmonic: false, questions: 10,
    pool: ["m6", "M6", "m7", "M7", "P8"],
    names: { fr: "Sixtes & Septièmes", en: "Sixths & Sevenths", es: "Sextas y séptimas", de: "Sexten & Septimen" },
    descriptions: {
      fr: "Les intervalles larges, en montant.",
      en: "The wider intervals, played upward.",
      es: "Los intervalos más amplios, en ascenso.",
      de: "Die großen Intervalle, aufsteigend.",
    },
  },
  {
    id: 4, direction: "down", harmonic: false, questions: 12,
    pool: ["m2", "M2", "m3", "M3", "P4", "tritone", "P5", "m6", "M6", "m7", "M7", "P8"],
    names: {
      fr: "Tous intervalles, descendants",
      en: "All intervals, descending",
      es: "Todos los intervalos, descendentes",
      de: "Alle Intervalle, absteigend",
    },
    descriptions: {
      fr: "Tous les intervalles, cette fois joués de haut en bas.",
      en: "All intervals, this time played top to bottom.",
      es: "Todos los intervalos, esta vez de arriba abajo.",
      de: "Alle Intervalle, diesmal von oben nach unten.",
    },
  },
  {
    id: 5, direction: "both", harmonic: false, questions: 12,
    pool: ["m2", "M2", "m3", "M3", "P4", "tritone", "P5", "m6", "M6", "m7", "M7", "P8"],
    names: {
      fr: "Ascendants et descendants",
      en: "Ascending and descending",
      es: "Ascendentes y descendentes",
      de: "Aufsteigend und absteigend",
    },
    descriptions: {
      fr: "Direction aléatoire : montée ou descente, à l'oreille.",
      en: "Random direction: up or down, by ear.",
      es: "Dirección aleatoria: subida o bajada, de oído.",
      de: "Zufällige Richtung: auf oder ab, nach Gehör.",
    },
  },
  {
    id: 6, direction: "up", harmonic: true, questions: 12,
    pool: ["m3", "M3", "P4", "P5", "m6", "M6", "P8"],
    names: { fr: "Harmonique", en: "Harmonic", es: "Armónicos", de: "Harmonisch" },
    descriptions: {
      fr: "Les deux notes sont jouées simultanément. Le niveau expert.",
      en: "Both notes are played simultaneously. The expert level.",
      es: "Las dos notas suenan a la vez. El nivel experto.",
      de: "Beide Töne erklingen gleichzeitig. Das Expertenlevel.",
    },
  },
];

// ============================================================
// Traductions de l'interface
// ============================================================

const UI = {
  fr: {
    appTitle: "Dictée d'intervalles",
    subtitle: "Entraînez votre oreille à reconnaître les intervalles musicaux, du plus simple au plus difficile.",
    intervalsModeTitle: "Dictée d'intervalles",
    intervalsModeDesc: "Écoutez deux notes jouées par l'appli et identifiez l'intervalle entre elles.",
    singModeTitle: "Chanter juste",
    singModeDesc: "L'appli joue des notes et écoute votre voix pour vérifier que vous chantez juste.",
    levelsTitle: "Choisissez un niveau",
    backHome: "← Accueil",
    singNotesWord: "notes",
    singCueTag: "Avec amorce",
    singNoCueTag: "Sans amorce",
    singHardTag: "Grands écarts",
    singPlayCue: "▶ Jouer l'amorce",
    singListenBtn: "🎤 Chanter la note",
    singStopBtn: "■ Arrêter l'écoute",
    singListening: "Écoute en cours… chantez !",
    singListeningHint: "Pour une note seule, lancez l'écoute puis chantez-la. Pour une mélodie, faites une seule prise : chantez toutes les notes distinctement, puis terminez l'écoute pour recevoir deux scores, pour les notes et pour les intervalles.",
    singLiveLabel: "Note détectée",
    singCentsUnit: "cents",
    singCorrect: "Juste !",
    singTooHigh: "Trop haut",
    singTooLow: "Trop bas",
    singTargetNote: "Note à chanter :",
    singMelodyLabel: "Mélodie :",
    singScoreLabel: "Score",
    singDoneTitle: "Niveau terminé !",
    singReplayBtn: "↻ Rejouer ce niveau",
    singAllLevelsBtn: "← Tous les niveaux",
    singMicDenied: "Accès au micro refusé : autorisez le micro dans les réglages du navigateur ou de l'app pour utiliser ce mode.",
    singMicUnsupported: "Ce navigateur ne permet pas d'accéder au micro.",
    singContinuousTag: "1 prise micro",
    singMelodyBtn: "🎤 Chanter la mélodie",
    singFinishBtn: "■ Terminer et analyser",
    singListeningMelody: "Écoute en cours… chantez toutes les notes, puis terminez.",
    singContinuousTitle: "Toute la mélodie, en une seule prise",
    singContinuousHint: "Chantez chaque note distinctement en la tenant environ une seconde, puis appuyez sur « Terminer et analyser ».",
    singNotesScore: "Justesse des notes",
    singIntervalsScore: "Justesse des intervalles",
    singIntervalsWord: "intervalles",
    singDetectedCount: "{expected} notes attendues, {detected} détectées. Marquez une courte pause entre les notes et tenez-les bien.",
    singNoNotesDetected: "Aucune hauteur n'a été détectée : vérifiez le micro et réessayez.",
    singMissingNote: "Non détectée",
    singExpected: "Attendu :",
    singSung: "Chanté :",
    singSemitonesWord: "demi-tons",
    singRetryBtn: "↻ Réessayer cette mélodie",
    voiceLabel: "Type de voix",
    voiceHint: "Définit la tessiture des notes à chanter dans le mode « Chanter juste » (modifiable dans les paramètres).",
    rhythmModeTitle: "Rythme",
    rhythmModeDesc: "Écoutez un rythme et reproduisez-le en chantant ou en tapant.",
    rhythmHint: "Après le compte à rebours, chantez le rythme (ex. « ta ») ou tapez-le sur l'écran : chaque coup est noté.",
    rhythmListenBtn: "▶ Écouter le rythme",
    rhythmListening: "Écoutez bien…",
    rhythmYourTurn: "À vous : chantez ou tapez le rythme !",
    rhythmTapBtn: "🥁 Tapez ici",
    rhythmPatternLabel: "La partition :",
    rhythmHitWord: "coups justes",
    levelWord: "Niveau",
    questionsWord: "questions",
    questionWord: "Question",
    harmonicTag: "Harmonique",
    descendingTag: "Descendant",
    mixedTag: "Mixte ↑↓",
    listenUp: "Intervalle joué de bas en haut. Lequel est-ce ?",
    listenDown: "Intervalle joué de haut en bas. Lequel est-ce ?",
    listenHarmonic: "Les deux notes sont jouées ensemble. Quel intervalle entendez-vous ?",
    replayBtn: "▶︎ Réécouter",
    backMenu: "← Menu",
    correctMsg: "🎉 Correct !",
    wasMsg: "❌ C'était",
    youAnsweredMsg: "Vous avez répondu :",
    refLabel: "Chant de référence :",
    notesLabel: "Notes jouées",
    together: "ensemble",
    ascending: "ascendant",
    descending: "descendant",
    nextBtn: "Question suivante →",
    resultsBtn: "Voir les résultats →",
    onLabel: "sur",
    bestStreakLabel: "Meilleure série :",
    verdict100: "Parfait ! Oreille absolue ? 🏆",
    verdict80: "Excellent ! 🌟",
    verdict50: "Bien, continuez 💪",
    verdictElse: "Courage, la pratique fait tout 🎯",
    replayLevelBtn: "↻ Rejouer ce niveau",
    mainMenuBtn: "Menu principal",
    detailLabel: "Détail par intervalle",
    historyTitle: "📈 Historique des résultats",
    clearBtn: "Effacer",
    noHistory: "Aucun résultat enregistré pour l'instant. Terminez un niveau pour voir apparaître vos progrès ici.",
    bestWord: "meilleur",
    lastWord: "dernier",
    attemptS: "essai",
    attemptP: "essais",
    lastGameLabel: "Dernière partie :",
    tipTitle: "💡 Méthode conseillée",
    tipText: "Associez chaque intervalle à un air connu (indiqué après chaque réponse) : c'est la méthode des « chants de référence », la plus efficace pour ancrer les intervalles.",
    statsTitle: "Statistiques",
    settingsTitle: "Paramètres",
    shareTitle: "Partager",
    aboutTitle: "À propos",
    volumeLabel: "Volume",
    delayLabel: "Délai entre les deux notes",
    langLabel: "Langue",
    delayTip: "Astuce : commencez avec un délai long, puis réduisez-le quand vous êtes à l'aise pour vous entraîner à des intervalles joués rapidement.",
    shareIntro: "Copiez un résumé de vos progrès à partager avec vos amis ou votre professeur de solfège :",
    shareBtn: "Copier mes scores",
    copiedBtn: "✓ Copié !",
    statsEmpty: "Aucune partie enregistrée pour l'instant.",
    gamesPlayed: "parties jouées",
    avgBestLabel: "moyenne des records",
    masteredLabel: "niveaux maîtrisés (≥ 80 %)",
    about1: "Dictée d'intervalles est un entraîneur d'oreille musicale : il vous fait écouter des intervalles (la distance entre deux notes) et vous demande de les identifier, avec une difficulté progressive.",
    about2: "Les sons sont générés en direct par votre navigateur via l'API Web Audio : aucun fichier audio, aucun serveur, tout fonctionne hors ligne.",
    about3: "L'historique de vos résultats est stocké localement dans votre navigateur (localStorage).",
    version: "Version 1.0 · Fait avec React ❤️",
    dateLocale: "fr-FR",
    shareEmpty: "🎵 Je m'entraîne à la dictée d'intervalles musicaux ! Rejoins-moi pour muscler ton oreille.",
    shareHeader: "🎵 Dictée d'intervalles — mes scores :",
    shareFooter: "À toi de jouer, essaie de faire mieux !",
  },
  en: {
    appTitle: "Interval Dictation",
    subtitle: "Train your ear to recognise musical intervals, from the easiest to the hardest.",
    intervalsModeTitle: "Interval dictation",
    intervalsModeDesc: "Listen to two notes played by the app and identify the interval between them.",
    singModeTitle: "Sing in tune",
    singModeDesc: "The app plays notes and listens to your voice to check that you sing in tune.",
    levelsTitle: "Choose a level",
    backHome: "← Home",
    singNotesWord: "notes",
    singCueTag: "With cue",
    singNoCueTag: "No cue",
    singHardTag: "Wide leaps",
    singPlayCue: "▶ Play the cue",
    singListenBtn: "🎤 Sing the note",
    singStopBtn: "■ Stop listening",
    singListening: "Listening… sing!",
    singListeningHint: "For a single note, start listening and sing it. For a melody, record one take: sing every note distinctly, then stop listening to get two scores, for notes and intervals.",
    singLiveLabel: "Detected note",
    singCentsUnit: "cents",
    singCorrect: "In tune!",
    singTooHigh: "Too high",
    singTooLow: "Too low",
    singTargetNote: "Note to sing:",
    singMelodyLabel: "Melody:",
    singScoreLabel: "Score",
    singDoneTitle: "Level complete!",
    singReplayBtn: "↻ Replay this level",
    singAllLevelsBtn: "← All levels",
    singMicDenied: "Microphone access denied: allow the microphone in the browser or app settings to use this mode.",
    singMicUnsupported: "This browser does not allow microphone access.",
    singContinuousTag: "1 mic take",
    singMelodyBtn: "🎤 Sing the melody",
    singFinishBtn: "■ Finish and analyse",
    singListeningMelody: "Listening… sing all the notes, then finish.",
    singContinuousTitle: "The whole melody, in one take",
    singContinuousHint: "Sing each note distinctly and hold it for about one second, then press “Finish and analyse”.",
    singNotesScore: "Note accuracy",
    singIntervalsScore: "Interval accuracy",
    singIntervalsWord: "intervals",
    singDetectedCount: "{expected} notes expected, {detected} detected. Leave a short gap between notes and hold each one clearly.",
    singNoNotesDetected: "No pitch was detected: check your microphone and try again.",
    singMissingNote: "Not detected",
    singExpected: "Expected:",
    singSung: "Sung:",
    singSemitonesWord: "semitones",
    singRetryBtn: "↻ Retry this melody",
    voiceLabel: "Voice type",
    voiceHint: "Sets the range of notes to sing in the Sing in tune mode (editable in settings).",
    rhythmModeTitle: "Rhythm",
    rhythmModeDesc: "Listen to a rhythm and play it back by singing or tapping.",
    rhythmHint: "After the count-in, sing the rhythm (e.g. “ta”) or tap it on the screen: every hit is scored.",
    rhythmListenBtn: "▶ Play the rhythm",
    rhythmListening: "Listen carefully…",
    rhythmYourTurn: "Your turn: sing or tap the rhythm!",
    rhythmTapBtn: "🥁 Tap here",
    rhythmPatternLabel: "The score:",
    rhythmHitWord: "hits in time",
    levelWord: "Level",
    questionsWord: "questions",
    questionWord: "Question",
    harmonicTag: "Harmonic",
    descendingTag: "Descending",
    mixedTag: "Mixed ↑↓",
    listenUp: "Interval played bottom to top. Which one is it?",
    listenDown: "Interval played top to bottom. Which one is it?",
    listenHarmonic: "Both notes are played together. Which interval do you hear?",
    replayBtn: "▶︎ Play again",
    backMenu: "← Menu",
    correctMsg: "🎉 Correct!",
    wasMsg: "❌ It was",
    youAnsweredMsg: "You answered:",
    refLabel: "Reference song:",
    notesLabel: "Notes played",
    together: "together",
    ascending: "ascending",
    descending: "descending",
    nextBtn: "Next question →",
    resultsBtn: "See results →",
    onLabel: "on",
    bestStreakLabel: "Best streak:",
    verdict100: "Perfect! Absolute pitch? 🏆",
    verdict80: "Excellent! 🌟",
    verdict50: "Good, keep going 💪",
    verdictElse: "Keep at it, practice makes perfect 🎯",
    replayLevelBtn: "↻ Replay this level",
    mainMenuBtn: "Main menu",
    detailLabel: "Breakdown by interval",
    historyTitle: "📈 Results history",
    clearBtn: "Clear",
    noHistory: "No results saved yet. Finish a level to see your progress here.",
    bestWord: "best",
    lastWord: "last",
    attemptS: "attempt",
    attemptP: "attempts",
    lastGameLabel: "Last game:",
    tipTitle: "💡 Recommended method",
    tipText: "Associate each interval with a well-known tune (shown after each answer): this \"reference song\" method is the most effective way to memorise intervals.",
    statsTitle: "Statistics",
    settingsTitle: "Settings",
    shareTitle: "Share",
    aboutTitle: "About",
    volumeLabel: "Volume",
    delayLabel: "Delay between the two notes",
    langLabel: "Language",
    delayTip: "Tip: start with a long delay, then shorten it as you improve to train on intervals played quickly.",
    shareIntro: "Copy a summary of your progress to share with friends or your music teacher:",
    shareBtn: "Copy my scores",
    copiedBtn: "✓ Copied!",
    statsEmpty: "No game recorded yet.",
    gamesPlayed: "games played",
    avgBestLabel: "average of bests",
    masteredLabel: "levels mastered (≥ 80%)",
    about1: "Interval Dictation is an ear trainer: it plays intervals (the distance between two notes) and asks you to identify them, with progressive difficulty.",
    about2: "Sounds are generated live by your browser via the Web Audio API: no audio files, no server, everything works offline.",
    about3: "Your results history is stored locally in your browser (localStorage).",
    version: "Version 1.0 · Made with React ❤️",
    dateLocale: "en-GB",
    shareEmpty: "🎵 I'm training my musical interval recognition! Join me and strengthen your ear.",
    shareHeader: "🎵 Interval Dictation — my scores:",
    shareFooter: "Your turn, try to beat me!",
  },
  es: {
    appTitle: "Dictado de intervalos",
    subtitle: "Entrena tu oído para reconocer los intervalos musicales, del más fácil al más difícil.",
    intervalsModeTitle: "Dictado de intervalos",
    intervalsModeDesc: "Escucha dos notas tocadas por la app e identifica el intervalo entre ellas.",
    singModeTitle: "Cantar afinado",
    singModeDesc: "La app toca notas y escucha tu voz para comprobar que cantas afinado.",
    levelsTitle: "Elige un nivel",
    backHome: "← Inicio",
    singNotesWord: "notas",
    singCueTag: "Con referencia",
    singNoCueTag: "Sin referencia",
    singHardTag: "Saltos grandes",
    singPlayCue: "▶ Tocar la referencia",
    singListenBtn: "🎤 Cantar la nota",
    singStopBtn: "■ Detener la escucha",
    singListening: "Escuchando… ¡canta!",
    singListeningHint: "Para una nota sola, inicia la escucha y cántala. Para una melodía, haz una sola toma: canta cada nota con claridad y termina la escucha para recibir dos puntuaciones, para las notas y para los intervalos.",
    singLiveLabel: "Nota detectada",
    singCentsUnit: "centones",
    singCorrect: "¡Afinado!",
    singTooHigh: "Demasiado alto",
    singTooLow: "Demasiado bajo",
    singTargetNote: "Nota que cantar:",
    singMelodyLabel: "Melodía:",
    singScoreLabel: "Puntuación",
    singDoneTitle: "¡Nivel terminado!",
    singReplayBtn: "↻ Repetir este nivel",
    singAllLevelsBtn: "← Todos los niveles",
    singMicDenied: "Acceso al micrófono denegado: permite el micrófono en los ajustes del navegador o de la app para usar este modo.",
    singMicUnsupported: "Este navegador no permite el acceso al micrófono.",
    singContinuousTag: "1 toma de micro",
    singMelodyBtn: "🎤 Cantar la melodía",
    singFinishBtn: "■ Terminar y analizar",
    singListeningMelody: "Escuchando… canta todas las notas y después termina.",
    singContinuousTitle: "Toda la melodía, en una sola toma",
    singContinuousHint: "Canta cada nota con claridad y manténla durante un segundo, luego pulsa «Terminar y analizar».",
    singNotesScore: "Afinación de las notas",
    singIntervalsScore: "Precisión de los intervalos",
    singIntervalsWord: "intervalos",
    singDetectedCount: "{expected} notas esperadas, {detected} detectadas. Haz una pausa corta entre notas y mantén cada una con claridad.",
    singNoNotesDetected: "No se detectó ninguna altura: comprueba el micrófono e inténtalo de nuevo.",
    singMissingNote: "No detectada",
    singExpected: "Esperado:",
    singSung: "Cantado:",
    singSemitonesWord: "semitonos",
    singRetryBtn: "↻ Reintentar esta melodía",
    voiceLabel: "Tipo de voz",
    voiceHint: "Define el registro de las notas a cantar en el modo Cantar afinado (editable en los ajustes).",
    rhythmModeTitle: "Ritmo",
    rhythmModeDesc: "Escucha un ritmo y repítelo cantando o tocando.",
    rhythmHint: "Tras la cuenta atrás, canta el ritmo (p. ej. «ta») o tócalo en la pantalla: cada golpe se puntúa.",
    rhythmListenBtn: "▶ Tocar el ritmo",
    rhythmListening: "Escucha bien…",
    rhythmYourTurn: "¡Tu turno: canta o toca el ritmo!",
    rhythmTapBtn: "🥁 Toca aquí",
    rhythmPatternLabel: "La partitura:",
    rhythmHitWord: "golpes justos",
    levelWord: "Nivel",
    questionsWord: "preguntas",
    questionWord: "Pregunta",
    harmonicTag: "Armónico",
    descendingTag: "Descendente",
    mixedTag: "Mixto ↑↓",
    listenUp: "Intervalo tocado de abajo arriba. ¿Cuál es?",
    listenDown: "Intervalo tocado de arriba abajo. ¿Cuál es?",
    listenHarmonic: "Las dos notas suenan a la vez. ¿Qué intervalo escuchas?",
    replayBtn: "▶︎ Repetir",
    backMenu: "← Menú",
    correctMsg: "🎉 ¡Correcto!",
    wasMsg: "❌ Era",
    youAnsweredMsg: "Has respondido:",
    refLabel: "Canción de referencia:",
    notesLabel: "Notas tocadas",
    together: "juntas",
    ascending: "ascendente",
    descending: "descendente",
    nextBtn: "Pregunta siguiente →",
    resultsBtn: "Ver resultados →",
    onLabel: "en",
    bestStreakLabel: "Mejor racha:",
    verdict100: "¡Perfecto! ¿Oído absoluto? 🏆",
    verdict80: "¡Excelente! 🌟",
    verdict50: "Bien, sigue así 💪",
    verdictElse: "Ánimo, la práctica lo es todo 🎯",
    replayLevelBtn: "↻ Repetir este nivel",
    mainMenuBtn: "Menú principal",
    detailLabel: "Detalle por intervalo",
    historyTitle: "📈 Historial de resultados",
    clearBtn: "Borrar",
    noHistory: "Aún no hay resultados guardados. Termina un nivel para ver aquí tus progresos.",
    bestWord: "mejor",
    lastWord: "último",
    attemptS: "intento",
    attemptP: "intentos",
    lastGameLabel: "Última partida:",
    tipTitle: "💡 Método recomendado",
    tipText: "Asocia cada intervalo con una melodía conocida (se indica tras cada respuesta): es el método de las «canciones de referencia», el más eficaz para memorizar los intervalos.",
    statsTitle: "Estadísticas",
    settingsTitle: "Ajustes",
    shareTitle: "Compartir",
    aboutTitle: "Acerca de",
    volumeLabel: "Volumen",
    delayLabel: "Pausa entre las dos notas",
    langLabel: "Idioma",
    delayTip: "Consejo: empieza con una pausa larga y acórtala cuando te sientas cómodo, para practicar intervalos rápidos.",
    shareIntro: "Copia un resumen de tus progresos para compartirlo con tus amigos o tu profesor de solfeo:",
    shareBtn: "Copiar mis puntuaciones",
    copiedBtn: "✓ ¡Copiado!",
    statsEmpty: "Ninguna partida registrada por ahora.",
    gamesPlayed: "partidas jugadas",
    avgBestLabel: "media de récords",
    masteredLabel: "niveles dominados (≥ 80 %)",
    about1: "Dictado de intervalos es un entrenador de oído musical: escuchas intervalos (la distancia entre dos notas) y debes identificarlos, con dificultad progresiva.",
    about2: "Los sonidos los genera tu navegador en directo mediante la API Web Audio: sin archivos de audio, sin servidor, todo funciona sin conexión.",
    about3: "El historial de tus resultados se guarda localmente en tu navegador (localStorage).",
    version: "Versión 1.0 · Hecho con React ❤️",
    dateLocale: "es-ES",
    shareEmpty: "🎵 ¡Estoy entrenando el reconocimiento de intervalos musicales! Únete y fortalece tu oído.",
    shareHeader: "🎵 Dictado de intervalos — mis puntuaciones:",
    shareFooter: "¡Te toca a ti, intenta superarme!",
  },
  de: {
    appTitle: "Intervall-Diktat",
    subtitle: "Trainiere dein Gehör, musikalische Intervalle zu erkennen, vom einfachsten bis zum schwersten.",
    intervalsModeTitle: "Intervall-Diktat",
    intervalsModeDesc: "Höre zwei von der App gespielte Töne und identifiziere das Intervall dazwischen.",
    singModeTitle: "Sauber singen",
    singModeDesc: "Die App spielt Töne und hört deine Stimme an, um zu prüfen, ob du sauber singst.",
    levelsTitle: "Wähle ein Level",
    backHome: "← Start",
    singNotesWord: "Noten",
    singCueTag: "Mit Einsatz",
    singNoCueTag: "Ohne Einsatz",
    singHardTag: "Große Sprünge",
    singPlayCue: "▶ Einsatz spielen",
    singListenBtn: "🎤 Ton singen",
    singStopBtn: "■ Anhören stoppen",
    singListening: "Hört zu… sing!",
    singListeningHint: "Bei einem einzelnen Ton startest du die Aufnahme und singst ihn. Bei einer Melodie nimmst du alles in einem Durchgang auf: Singe jeden Ton deutlich und beende die Aufnahme für zwei Bewertungen, für Töne und Intervalle.",
    singLiveLabel: "Erkannter Ton",
    singCentsUnit: "Cent",
    singCorrect: "Sauber!",
    singTooHigh: "Zu hoch",
    singTooLow: "Zu tief",
    singTargetNote: "Zu singender Ton:",
    singMelodyLabel: "Melodie:",
    singScoreLabel: "Punkte",
    singDoneTitle: "Level geschafft!",
    singReplayBtn: "↻ Level wiederholen",
    singAllLevelsBtn: "← Alle Level",
    singMicDenied: "Mikrofonzugriff verweigert: erlaube das Mikrofon in den Browser- oder App-Einstellungen, um diesen Modus zu nutzen.",
    singMicUnsupported: "Dieser Browser erlaubt keinen Mikrofonzugriff.",
    singContinuousTag: "1 Mikrofonaufnahme",
    singMelodyBtn: "🎤 Melodie singen",
    singFinishBtn: "■ Beenden und analysieren",
    singListeningMelody: "Aufnahme läuft… singe alle Töne und beende dann.",
    singContinuousTitle: "Die ganze Melodie in einer Aufnahme",
    singContinuousHint: "Singe jeden Ton deutlich und halte ihn etwa eine Sekunde, dann drücke „Beenden und analysieren“.",
    singNotesScore: "Tongenauigkeit",
    singIntervalsScore: "Intervallgenauigkeit",
    singIntervalsWord: "Intervalle",
    singDetectedCount: "{expected} Töne erwartet, {detected} erkannt. Mache eine kurze Pause zwischen den Tönen und halte jeden deutlich.",
    singNoNotesDetected: "Keine Tonhöhe erkannt: Prüfe das Mikrofon und versuche es erneut.",
    singMissingNote: "Nicht erkannt",
    singExpected: "Erwartet:",
    singSung: "Gesungen:",
    singSemitonesWord: "Halbtöne",
    singRetryBtn: "↻ Diese Melodie wiederholen",
    voiceLabel: "Stimmtyp",
    voiceHint: "Legt den Tonumfang der zu singenden Töne im Modus „Sauber singen“ fest (änderbar in den Einstellungen).",
    rhythmModeTitle: "Rhythmus",
    rhythmModeDesc: "Höre einen Rhythmus an und spiele ihn singend oder durch Tippen nach.",
    rhythmHint: "Nach dem Einzählen singe den Rhythmus (z. B. „ta“) oder tippe ihn auf den Bildschirm: jeder Schlag wird bewertet.",
    rhythmListenBtn: "▶ Rhythmus abspielen",
    rhythmListening: "Hör gut zu…",
    rhythmYourTurn: "Du bist dran: singe oder tippe den Rhythmus!",
    rhythmTapBtn: "🥁 Hier tippen",
    rhythmPatternLabel: "Die Partitur:",
    rhythmHitWord: "richtige Treffer",
    levelWord: "Level",
    questionsWord: "Fragen",
    questionWord: "Frage",
    harmonicTag: "Harmonisch",
    descendingTag: "Absteigend",
    mixedTag: "Gemischt ↑↓",
    listenUp: "Intervall von unten nach oben. Welches ist es?",
    listenDown: "Intervall von oben nach unten. Welches ist es?",
    listenHarmonic: "Beide Töne erklingen zusammen. Welches Intervall hörst du?",
    replayBtn: "▶︎ Nochmal hören",
    backMenu: "← Menü",
    correctMsg: "🎉 Richtig!",
    wasMsg: "❌ Es war",
    youAnsweredMsg: "Deine Antwort:",
    refLabel: "Referenzlied:",
    notesLabel: "Gespielte Töne",
    together: "zusammen",
    ascending: "aufsteigend",
    descending: "absteigend",
    nextBtn: "Nächste Frage →",
    resultsBtn: "Ergebnisse ansehen →",
    onLabel: "bei",
    bestStreakLabel: "Beste Serie:",
    verdict100: "Perfekt! Absolutes Gehör? 🏆",
    verdict80: "Ausgezeichnet! 🌟",
    verdict50: "Gut, weiter so 💪",
    verdictElse: "Mut, Übung macht den Meister 🎯",
    replayLevelBtn: "↻ Level wiederholen",
    mainMenuBtn: "Hauptmenü",
    detailLabel: "Details je Intervall",
    historyTitle: "📈 Ergebnisverlauf",
    clearBtn: "Löschen",
    noHistory: "Noch keine Ergebnisse gespeichert. Schließe ein Level ab, um hier deine Fortschritte zu sehen.",
    bestWord: "Bestes",
    lastWord: "Letztes",
    attemptS: "Versuch",
    attemptP: "Versuche",
    lastGameLabel: "Letztes Spiel:",
    tipTitle: "💡 Empfohlene Methode",
    tipText: "Verbinde jedes Intervall mit einer bekannten Melodie (nach jeder Antwort angezeigt): die \"Referenzlieder\"-Methode ist der wirksamste Weg, Intervalle zu verankern.",
    statsTitle: "Statistiken",
    settingsTitle: "Einstellungen",
    shareTitle: "Teilen",
    aboutTitle: "Über",
    volumeLabel: "Lautstärke",
    delayLabel: "Abstand zwischen den beiden Tönen",
    langLabel: "Sprache",
    delayTip: "Tipp: Beginne mit großem Abstand und verkürze ihn später, um schnell gespielte Intervalle zu üben.",
    shareIntro: "Kopiere eine Zusammenfassung deiner Fortschritte für Freunde oder deine Musiklehrkraft:",
    shareBtn: "Meine Ergebnisse kopieren",
    copiedBtn: "✓ Kopiert!",
    statsEmpty: "Noch kein Spiel gespeichert.",
    gamesPlayed: "Spiele gespielt",
    avgBestLabel: "Durchschnitt der Rekorde",
    masteredLabel: "Level gemeistert (≥ 80 %)",
    about1: "Intervall-Diktat ist ein Gehörtrainer: Du hörst Intervalle (den Abstand zwischen zwei Tönen) und sollst sie erkennen, mit steigendem Schwierigkeitsgrad.",
    about2: "Die Klänge erzeugt dein Browser direkt über die Web-Audio-API: keine Audiodateien, kein Server, alles funktioniert offline.",
    about3: "Dein Ergebnisverlauf wird lokal in deinem Browser gespeichert (localStorage).",
    version: "Version 1.0 · Mit React gebaut ❤️",
    dateLocale: "de-DE",
    shareEmpty: "🎵 Ich trainiere Intervallerkennung! Mach mit und stärke dein Gehör.",
    shareHeader: "🎵 Intervall-Diktat — meine Ergebnisse:",
    shareFooter: "Jetzt bist du dran, versuch es besser!",
  },
};

const LANG_LABELS = { fr: "Français", en: "English", es: "Español", de: "Deutsch" };

// ============================================================
// Moteur audio (Web Audio API)
// ============================================================

function useAudioEngine() {
  const ctxRef = useRef(null);

  const getCtx = useCallback(() => {
    if (!ctxRef.current) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctxRef.current = new AC();
    }
    if (ctxRef.current.state === "suspended") {
      ctxRef.current.resume();
    }
    return ctxRef.current;
  }, []);

  // Joue une note avec une enveloppe douce façon piano
  const playNote = useCallback(
    (ctx, freq, startTime, dur = 1.1, gain = 0.22) => {
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g = ctx.createGain();

      osc.type = "triangle";
      osc2.type = "sine";
      osc.frequency.value = freq;
      osc2.frequency.value = freq * 2; // harmonique pour richesse

      const g2 = ctx.createGain();
      g2.gain.value = 0.25;
      osc2.connect(g2);
      g2.connect(g);
      osc.connect(g);
      g.connect(ctx.destination);

      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.exponentialRampToValueAtTime(gain, startTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

      osc.start(startTime);
      osc2.start(startTime);
      osc.stop(startTime + dur + 0.05);
      osc2.stop(startTime + dur + 0.05);
    },
    []
  );

  // Joue un intervalle : mélodique (notes successives) ou harmonique (simultané)
  const playInterval = useCallback(
    (lowMidi, highMidi, { harmonic = false, direction = "up", volume = 1, gap = 0.8 } = {}) => {
      const ctx = getCtx();
      const t0 = ctx.currentTime + 0.05;
      const f1 = midiToFreq(lowMidi);
      const f2 = midiToFreq(highMidi);

      if (harmonic) {
        playNote(ctx, f1, t0, 1.6, 0.22 * volume);
        playNote(ctx, f2, t0, 1.6, 0.22 * volume);
      } else if (direction === "down") {
        playNote(ctx, f2, t0, 1.0, 0.22 * volume);
        playNote(ctx, f1, t0 + gap, 1.2, 0.22 * volume);
      } else {
        playNote(ctx, f1, t0, 1.0, 0.22 * volume);
        playNote(ctx, f2, t0 + gap, 1.2, 0.22 * volume);
      }
    },
    [getCtx, playNote]
  );

  const playSingle = useCallback(
    (midi) => {
      const ctx = getCtx();
      playNote(ctx, midiToFreq(midi), ctx.currentTime + 0.05, 1.0);
    },
    [getCtx, playNote]
  );

  // Joue un rythme : compte à rebours puis le pattern ; renvoie le timestamp
  // performance.now() du début du pattern
  const playRhythm = useCallback(
    (bpm, onsets, countIn = 4, volume = 1) => {
      const ctx = getCtx();
      const beat = 60 / bpm;
      const t0 = ctx.currentTime + 0.1;
      const click = (t, accent) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "square";
        osc.frequency.value = accent ? 1600 : 1050;
        g.gain.setValueAtTime((accent ? 0.22 : 0.13) * volume, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.08);
      };
      for (let i = 0; i < countIn; i++) click(t0 + i * beat, i === 0);
      const patternStart = t0 + countIn * beat;
      onsets.forEach((o) => click(patternStart + o * beat, o === 0));
      return performance.now() + (patternStart - ctx.currentTime) * 1000;
    },
    [getCtx]
  );

  // Petit clic sec (réponse à un tap sur l'écran en mode rythme)
  const playClick = useCallback(
    (volume = 1) => {
      const ctx = getCtx();
      const t = ctx.currentTime + 0.02;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "square";
      osc.frequency.value = 1400;
      g.gain.setValueAtTime(0.15 * volume, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.06);
    },
    [getCtx]
  );

  return { playInterval, playSingle, playRhythm, playClick };
}

// ============================================================
// Utilitaires
// ============================================================

const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

function pickQuestion(level) {
  // Note de base entre Do3 (48) et Do4 (60)
  let baseMidi = randInt(48, 60);
  const intervalId = level.pool[randInt(0, level.pool.length - 1)];
  const interval = INTERVALS.find((i) => i.id === intervalId);
  // Ajuste pour que la note haute reste <= Do4 (60)
  baseMidi = Math.min(baseMidi, 60 - interval.semitones);
  let direction = level.direction;
  if (direction === "both") direction = Math.random() < 0.5 ? "up" : "down";
  return { interval, baseMidi, direction, harmonic: level.harmonic };
}

const pct = (a, b) => (b === 0 ? 0 : Math.round((a / b) * 100));

// Historique persistant des résultats (par niveau)
const HISTORY_KEY = "dictee-intervalles-history-v1";
const SETTINGS_KEY = "dictee-intervalles-settings-v1";

function loadHistory() {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveHistory(h) {
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(h));
  } catch {
    /* stockage indisponible : on ignore */
  }
}

function loadSettings() {
  const defaults = { lang: "fr", volume: 0.9, gap: 0.8, voice: "tenor" };
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    const s = raw ? JSON.parse(raw) : {};
    return { ...defaults, ...s };
  } catch {
    return defaults;
  }
}

function saveSettings(s) {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* stockage indisponible : on ignore */
  }
}

function buildShareText(history, lang) {
  const t = UI[lang];
  const entries = LEVELS.filter((l) => history[l.id]);
  if (entries.length === 0) {
    return t.shareEmpty;
  }
  const lines = entries.map((l) => {
    const h = history[l.id];
    const n = h.attempts > 1 ? t.attemptP : t.attemptS;
    return `• ${t.levelWord} ${l.id} · ${l.names[lang]} : ${t.bestWord} ${h.best}% (${h.attempts} ${n})`;
  });
  return `${t.shareHeader}\n${lines.join("\n")}\n\n${t.shareFooter}`;
}

// Portée en SVG : affiche les notes jouées (clé de Sol)
const PC_TO_DIATONIC = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6]; // position diatonique par hauteur
const IS_SHARP = [false, true, false, true, false, false, true, false, true, false, true, false];
// Index diatonique de E4 (64), la ligne du bas de la portée de clé de Sol
const E4_DIATONIC = 37;

function noteY(midi, bottomLineY, gap) {
  const octave = Math.floor(midi / 12);
  const idx = 7 * octave + PC_TO_DIATONIC[midi % 12];
  return bottomLineY - (idx - E4_DIATONIC) * (gap / 2);
}

function StaffNote({ midi, x, bottomLineY, gap, color = "#1e293b" }) {
  const y = noteY(midi, bottomLineY, gap);
  const sharp = IS_SHARP[midi % 12];
  const up = y > bottomLineY - 2 * gap; // hampe vers le haut si note basse
  return (
    <g>
      {sharp && (
        <text x={x - 22} y={y + 5} fontSize={16} fill={color} fontWeight="bold">
          ♯
        </text>
      )}
      <ellipse cx={x} cy={y} rx={8} ry={6} fill={color} transform={`rotate(-20 ${x} ${y})`} />
      <line
        x1={x + 7.5}
        y1={y}
        x2={x + 7.5}
        y2={up ? y - 34 : y + 34}
        stroke={color}
        strokeWidth={1.6}
      />
    </g>
  );
}

function Staff({ lowMidi, highMidi, harmonic, labelLow, labelHigh }) {
  const W = 240;
  const H = 150;
  const gap = 11; // espace entre lignes
  const topLineY = 30;
  const bottomLineY = topLineY + 4 * gap;
  const lineXs = [14, W - 14];
  const notesX = harmonic ? [100, 140] : [70, 150];

  // Lignes supplémentaires (Do3/La3 sous la portée, La5 au-dessus)
  const extraLines = (midi, x) => {
    const y = noteY(midi, bottomLineY, gap);
    const lines = [];
    for (let ly = bottomLineY + gap; ly <= y - 1; ly += gap) {
      lines.push(<line key={`l${x}-${ly}`} x1={x - 13} y1={ly} x2={x + 13} y2={ly} stroke="#94a3b8" strokeWidth={1} />);
    }
    for (let ly = topLineY - gap; ly >= y + 1; ly -= gap) {
      lines.push(<line key={`u${x}-${ly}`} x1={x - 13} y1={ly} x2={x + 13} y2={ly} stroke="#94a3b8" strokeWidth={1} />);
    }
    return lines;
  };

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[240px] mx-auto">
      {/* Portée */}
      {[0, 1, 2, 3, 4].map((i) => (
        <line
          key={i}
          x1={lineXs[0]}
          y1={topLineY + i * gap}
          x2={lineXs[1]}
          y2={topLineY + i * gap}
          stroke="#64748b"
          strokeWidth={1}
        />
      ))}
      {/* Clé de Sol */}
      <text x={18} y={topLineY + 3.6 * gap} fontSize={46} fill="#334155" fontFamily="serif">
        &#119070;
      </text>
      {extraLines(lowMidi, notesX[0])}
      {extraLines(highMidi, notesX[1])}
      <StaffNote midi={lowMidi} x={notesX[0]} bottomLineY={bottomLineY} gap={gap} />
      <StaffNote midi={highMidi} x={notesX[1]} bottomLineY={bottomLineY} gap={gap} />
      {/* Noms des notes */}
      <text x={notesX[0]} y={H - 8} textAnchor="middle" fontSize={12} fill="#475569" fontWeight="600">
        {labelLow}
      </text>
      <text x={notesX[1]} y={H - 8} textAnchor="middle" fontSize={12} fill="#475569" fontWeight="600">
        {labelHigh}
      </text>
    </svg>
  );
}

// ============================================================
// Composants UI
// ============================================================

function IntervalButton({ interval, intervalName, state, onClick, disabled }) {
  const styles = {
    idle: "bg-white hover:bg-indigo-50 border-slate-200 text-slate-800",
    correct: "bg-emerald-500 border-emerald-500 text-white",
    wrong: "bg-rose-500 border-rose-500 text-white",
    reveal: "bg-indigo-500 border-indigo-500 text-white",
  };
  const cls = styles[state] || styles.idle;
  return (
    <button
      onClick={() => onClick(interval)}
      disabled={disabled}
      className={`flex flex-col items-center rounded-xl border-2 px-3 py-3 transition-all duration-150 shadow-sm disabled:cursor-default ${cls} ${
        disabled ? "opacity-90" : "active:scale-95 cursor-pointer"
      }`}
    >
      <span className="text-lg font-bold">{interval.short}</span>
      <span className="text-[11px] leading-tight opacity-80">{intervalName}</span>
    </button>
  );
}

// Menu déroulant de la page d'accueil
function HomeMenu({ open, onClose, items }) {
  if (!open) return null;
  return (
    <>
      <button className="fixed inset-0 z-10 cursor-default" onClick={onClose} aria-label="Fermer le menu" />
      <div className="absolute right-0 top-full mt-2 z-20 w-48 bg-slate-800 rounded-xl shadow-xl border border-white/10 overflow-hidden">
        {items.map((it) => (
          <button
            key={it.label}
            onClick={() => {
              onClose();
              it.action();
            }}
            className="w-full text-left px-4 py-3 text-sm hover:bg-white/10 transition-colors cursor-pointer flex items-center gap-2"
          >
            <span>{it.icon}</span> {it.label}
          </button>
        ))}
      </div>
    </>
  );
}

// Fenêtre modale générique
function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <button className="absolute inset-0 cursor-default" onClick={onClose} aria-label="Fermer" />
      <div className="relative bg-slate-800 rounded-2xl border border-white/10 shadow-2xl max-w-md w-full p-6 text-white max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold">{title}</h3>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer text-xl leading-none"
            aria-label="Fermer"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Réglage avec curseur
function SettingSlider({ label, value, min, max, step, format, onChange }) {
  return (
    <div className="mb-5">
      <div className="flex items-center justify-between mb-2">
        <label className="text-sm text-slate-300">{label}</label>
        <span className="text-sm font-semibold tabular-nums text-indigo-300">{format(value)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-indigo-400 cursor-pointer"
      />
    </div>
  );
}

// Sélecteur de langue
function LangPicker({ current, onChange, langLabel, langs }) {
  return (
    <div className="mb-5">
      <label className="text-sm text-slate-300 block mb-2">{langLabel}</label>
      <div className="grid grid-cols-2 gap-2">
        {langs.map((l) => (
          <button
            key={l}
            onClick={() => onChange(l)}
            className={`py-2.5 px-3 rounded-xl text-sm font-medium border-2 transition-all cursor-pointer active:scale-95 ${
              current === l
                ? "bg-indigo-500 border-indigo-500 text-white"
                : "bg-transparent border-slate-600 text-slate-300 hover:border-slate-400"
            }`}
          >
            {LANG_LABELS[l]}
          </button>
        ))}
      </div>
    </div>
  );
}

function VoicePicker({ current, onChange, label, hint, voices, lang }) {
  return (
    <div className="mb-5">
      <label className="text-sm text-slate-300 block mb-2">{label}</label>
      <div className="flex flex-wrap gap-2">
        {voices.map((v) => (
          <button
            key={v.id}
            onClick={() => onChange(v.id)}
            className={`py-2 px-3 rounded-xl text-sm font-medium border-2 transition-all cursor-pointer active:scale-95 ${
              current === v.id
                ? "bg-indigo-500 border-indigo-500 text-white"
                : "bg-transparent border-slate-600 text-slate-300 hover:border-slate-400"
            }`}
          >
            {v.names[lang]}
          </button>
        ))}
      </div>
      {hint && <p className="text-xs text-slate-400 mt-2">{hint}</p>}
    </div>
  );
}

function StatBar({ label, correct, total }) {
  const p = pct(correct, total);
  const color = p >= 80 ? "bg-emerald-500" : p >= 50 ? "bg-amber-400" : "bg-rose-400";
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-8 font-semibold text-slate-600">{label}</span>
      <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
        <div className={`h-full ${color} transition-all duration-300`} style={{ width: `${p}%` }} />
      </div>
      <span className="w-14 text-right text-slate-500 tabular-nums">
        {correct}/{total}
      </span>
    </div>
  );
}

// ============================================================
// App principale
// ============================================================

export default function App() {
  const [screen, setScreen] = useState("home"); // home | levels | sing | rhythm | quiz | results
  const [level, setLevel] = useState(null);
  const [question, setQuestion] = useState(null);
  const [qIndex, setQIndex] = useState(0);
  const [answered, setAnswered] = useState(null); // {given, correct:bool}
  const [stats, setStats] = useState({}); // intervalId -> {correct, total}
  const [score, setScore] = useState({ correct: 0, total: 0 });
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [modal, setModal] = useState(null); // "about" | "settings" | "share" | "stats"
  const [shareCopied, setShareCopied] = useState(false);
  const [settings, setSettings] = useState(loadSettings);
  const [history, setHistory] = useState(loadHistory);
  const { playInterval, playSingle, playRhythm, playClick } = useAudioEngine();

  const lang = UI[settings.lang] ? settings.lang : "fr";
  const t = UI[lang];
  const NOTE_NAMES = NOTE_NAMES_BY_LANG[lang];

  // Persistance (hors phase de rendu)
  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  const recordResult = (lvl, sc, best) => {
    setHistory((h) => {
      const cur = h[lvl.id] || { attempts: 0, best: 0, last: 0, lastDate: null };
      const p = pct(sc.correct, sc.total);
      return {
        ...h,
        [lvl.id]: {
          attempts: cur.attempts + 1,
          best: Math.max(cur.best, p),
          last: p,
          lastBestStreak: best,
          lastDate: new Date().toISOString(),
        },
      };
    });
  };

  const clearHistory = () => {
    setHistory({});
  };

  const goHome = () => {
    setMenuOpen(false);
    setModal(null);
    setScreen("home");
  };

  const startLevel = (lvl) => {
    setLevel(lvl);
    setQuestion(pickQuestion(lvl));
    setQIndex(0);
    setAnswered(null);
    setStats({});
    setScore({ correct: 0, total: 0 });
    setStreak(0);
    setBestStreak(0);
    setMenuOpen(false);
    setScreen("quiz");
  };

  // Rejoue la question automatiquement quand une nouvelle question arrive
  useEffect(() => {
    if (screen === "quiz" && question && !answered) {
      const t = setTimeout(() => {
        playInterval(question.baseMidi, question.baseMidi + question.interval.semitones, {
          harmonic: question.harmonic,
          direction: question.direction,
          volume: settings.volume,
          gap: settings.gap,
        });
      }, 150);
      return () => clearTimeout(t);
    }
  }, [screen, question, qIndex, answered, settings]);

  const replay = () => {
    if (!question) return;
    playInterval(question.baseMidi, question.baseMidi + question.interval.semitones, {
      harmonic: question.harmonic,
      direction: question.direction,
      volume: settings.volume,
      gap: settings.gap,
    });
  };

  const answer = (interval) => {
    if (answered) return;
    const isCorrect = interval.id === question.interval.id;
    const correctId = question.interval.id;

    setStats((s) => {
      const cur = s[correctId] || { correct: 0, total: 0 };
      return { ...s, [correctId]: { correct: cur.correct + (isCorrect ? 1 : 0), total: cur.total + 1 } };
    });
    setScore((sc) => ({ correct: sc.correct + (isCorrect ? 1 : 0), total: sc.total + 1 }));
    const ns = isCorrect ? streak + 1 : 0;
    setStreak(ns);
    setBestStreak(Math.max(bestStreak, ns));
    setAnswered({ given: interval.id, correct: isCorrect });
  };

  const next = () => {
    if (qIndex + 1 >= level.questions) {
      recordResult(level, score, bestStreak);
      setScreen("results");
      return;
    }
    setQIndex((i) => i + 1);
    setQuestion(pickQuestion(level));
    setAnswered(null);
  };

  const levelTitle = (lvl) => `${t.levelWord} ${lvl.id} · ${lvl.names[lang]}`;

  // ---------------- HOME / NIVEAUX ----------------
  if (screen === "home" || screen === "levels") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-900 p-6 text-white">
        <div className="max-w-2xl mx-auto">
          {/* En-tête : logo ou retour + menu */}
          <div className="flex items-center justify-between pt-4">
            {screen === "home" ? (
              <span className="text-4xl">🎵</span>
            ) : (
              <button
                onClick={() => setScreen("home")}
                className="p-2.5 -ml-2.5 text-sm font-semibold text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
              >
                {t.backHome}
              </button>
            )}
            <div className="relative">
              <button
                onClick={() => setMenuOpen((o) => !o)}
                className="p-2.5 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
                aria-label="Menu"
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <line x1="4" y1="6" x2="20" y2="6" />
                  <line x1="4" y1="12" x2="20" y2="12" />
                  <line x1="4" y1="18" x2="20" y2="18" />
                </svg>
              </button>
              <HomeMenu
                open={menuOpen}
                onClose={() => setMenuOpen(false)}
                items={[
                  { icon: "📊", label: t.statsTitle, action: () => setModal("stats") },
                  { icon: "⚙️", label: t.settingsTitle, action: () => setModal("settings") },
                  { icon: "🔗", label: t.shareTitle, action: () => { setShareCopied(false); setModal("share"); } },
                  { icon: "ℹ️", label: t.aboutTitle, action: () => setModal("about") },
                ]}
              />
            </div>
          </div>

          {screen === "home" ? (
            <>
              <div className="text-center mb-8 mt-4">
                <h1 className="text-3xl font-bold mb-2">🎵 {t.appTitle}</h1>
                <p className="text-indigo-200">{t.subtitle}</p>
              </div>

              <div className="space-y-4">
                <button
                  onClick={() => setScreen("levels")}
                  className="w-full flex items-center gap-4 text-left bg-white/10 hover:bg-white/20 backdrop-blur rounded-2xl px-5 py-5 transition-all duration-150 cursor-pointer active:scale-[0.99] border border-white/10"
                >
                  <span className="text-3xl">🎶</span>
                  <span className="flex-1">
                    <span className="block font-semibold text-lg">{t.intervalsModeTitle}</span>
                    <span className="block text-sm text-indigo-200 mt-1">{t.intervalsModeDesc}</span>
                  </span>
                  <span className="text-2xl text-indigo-300">→</span>
                </button>
                <button
                  onClick={() => setScreen("sing")}
                  className="w-full flex items-center gap-4 text-left bg-white/10 hover:bg-white/20 backdrop-blur rounded-2xl px-5 py-5 transition-all duration-150 cursor-pointer active:scale-[0.99] border border-white/10"
                >
                  <span className="text-3xl">🎤</span>
                  <span className="flex-1">
                    <span className="block font-semibold text-lg">{t.singModeTitle}</span>
                    <span className="block text-sm text-indigo-200 mt-1">{t.singModeDesc}</span>
                  </span>
                  <span className="text-2xl text-indigo-300">→</span>
                </button>
                <button
                  onClick={() => setScreen("rhythm")}
                  className="w-full flex items-center gap-4 text-left bg-white/10 hover:bg-white/20 backdrop-blur rounded-2xl px-5 py-5 transition-all duration-150 cursor-pointer active:scale-[0.99] border border-white/10"
                >
                  <span className="text-3xl">🥁</span>
                  <span className="flex-1">
                    <span className="block font-semibold text-lg">{t.rhythmModeTitle}</span>
                    <span className="block text-sm text-indigo-200 mt-1">{t.rhythmModeDesc}</span>
                  </span>
                  <span className="text-2xl text-indigo-300">→</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="text-center mb-8 mt-4">
                <h1 className="text-2xl font-bold mb-2">🎶 {t.intervalsModeTitle}</h1>
                <p className="text-indigo-200">{t.levelsTitle}</p>
              </div>

              <div className="space-y-3">
            {LEVELS.map((lvl) => (
              <button
                key={lvl.id}
                onClick={() => startLevel(lvl)}
                className="w-full text-left bg-white/10 hover:bg-white/20 backdrop-blur rounded-2xl px-5 py-4 transition-all duration-150 cursor-pointer active:scale-[0.99] border border-white/10"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{levelTitle(lvl)}</span>
                  <span className="text-xs bg-white/20 rounded-full px-2.5 py-1">
                    {lvl.questions} {t.questionsWord}
                  </span>
                </div>
                <div className="text-sm text-indigo-200 mt-1">{lvl.descriptions[lang]}</div>
                <div className="flex gap-2 mt-2">
                  {lvl.harmonic && (
                    <span className="text-[10px] uppercase tracking-wide bg-rose-500/30 text-rose-200 rounded px-1.5 py-0.5">
                      {t.harmonicTag}
                    </span>
                  )}
                  {lvl.direction === "down" && (
                    <span className="text-[10px] uppercase tracking-wide bg-sky-500/30 text-sky-200 rounded px-1.5 py-0.5">
                      {t.descendingTag}
                    </span>
                  )}
                  {lvl.direction === "both" && (
                    <span className="text-[10px] uppercase tracking-wide bg-sky-500/30 text-sky-200 rounded px-1.5 py-0.5">
                      {t.mixedTag}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>

          {/* Historique des résultats */}
          <div className="mt-8 bg-white/5 rounded-2xl p-5 border border-white/10">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-white">{t.historyTitle}</h3>
              {Object.keys(history).length > 0 && (
                <button
                  onClick={clearHistory}
                  className="text-xs text-indigo-300 hover:text-white cursor-pointer underline underline-offset-2"
                >
                  {t.clearBtn}
                </button>
              )}
            </div>
            {Object.keys(history).length === 0 ? (
              <p className="text-sm text-indigo-300">{t.noHistory}</p>
            ) : (
              <div className="space-y-2.5">
                {LEVELS.filter((l) => history[l.id]).map((l) => {
                  const h = history[l.id];
                  const d = h.lastDate ? new Date(h.lastDate) : null;
                  const dateStr = d
                    ? d.toLocaleDateString(t.dateLocale, { day: "numeric", month: "short" }) +
                      " · " +
                      d.toLocaleTimeString(t.dateLocale, { hour: "2-digit", minute: "2-digit" })
                    : "";
                  const color = h.best >= 80 ? "bg-emerald-400" : h.best >= 50 ? "bg-amber-400" : "bg-rose-400";
                  return (
                    <div key={l.id} className="text-sm">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-indigo-100">{levelTitle(l)}</span>
                        <span className="text-xs text-indigo-300 tabular-nums">
                          {t.bestWord} : <span className="text-white font-semibold">{h.best}%</span>
                          {h.attempts > 1 && <span className="ml-2">{t.lastWord} : {h.last}%</span>}
                          <span className="ml-2 opacity-70">
                            ({h.attempts} {h.attempts > 1 ? t.attemptP : t.attemptS})
                          </span>
                        </span>
                      </div>
                      <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                        <div className={`h-full ${color} transition-all duration-300`} style={{ width: `${h.best}%` }} />
                      </div>
                      {dateStr && (
                        <div className="text-[10px] text-indigo-400 mt-0.5">{t.lastGameLabel} {dateStr}</div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

              <div className="mt-4 bg-white/5 rounded-2xl p-4 text-sm text-indigo-200">
                <p className="font-semibold text-white mb-1">{t.tipTitle}</p>
                <p>{t.tipText}</p>
              </div>
            </>
          )}

          {/* --- Fenêtres modales --- */}
          {modal === "about" && (
            <Modal title={t.aboutTitle} onClose={() => setModal(null)}>
              <div className="space-y-3 text-sm text-slate-300">
                <p>{t.about1}</p>
                <p>{t.about2}</p>
                <p>{t.about3}</p>
                <p className="text-slate-400 text-xs">{t.version}</p>
              </div>
            </Modal>
          )}

          {modal === "settings" && (
            <Modal title={t.settingsTitle} onClose={() => setModal(null)}>
              <LangPicker
                current={settings.lang}
                onChange={(l) => setSettings((s) => ({ ...s, lang: l }))}
                langLabel={t.langLabel}
                langs={["fr", "en", "es", "de"]}
              />
              <VoicePicker
                current={settings.voice}
                onChange={(v) => setSettings((s) => ({ ...s, voice: v }))}
                label={t.voiceLabel}
                hint={t.voiceHint}
                voices={VOICE_TYPES}
                lang={lang}
              />
              <SettingSlider
                label={t.volumeLabel}
                value={settings.volume}
                min={0.2}
                max={1.5}
                step={0.05}
                format={(v) => `${Math.round(v * 100)} %`}
                onChange={(v) => setSettings((s) => ({ ...s, volume: v }))}
              />
              <SettingSlider
                label={t.delayLabel}
                value={settings.gap}
                min={0.3}
                max={1.6}
                step={0.1}
                format={(v) => `${v.toFixed(1)} s`}
                onChange={(v) => setSettings((s) => ({ ...s, gap: v }))}
              />
              <p className="text-xs text-slate-400">{t.delayTip}</p>
            </Modal>
          )}

          {modal === "share" && (
            <Modal title={t.shareTitle} onClose={() => setModal(null)}>
              <p className="text-sm text-slate-300 mb-4">{t.shareIntro}</p>
              <pre className="bg-slate-900 rounded-xl p-4 text-xs whitespace-pre-wrap text-slate-300 max-h-48 overflow-y-auto">
                {buildShareText(history, lang)}
              </pre>
              <button
                onClick={async () => {
                  const text = buildShareText(history, lang);
                  try {
                    if (navigator.share) {
                      await navigator.share({ text });
                    } else {
                      await navigator.clipboard.writeText(text);
                    }
                    setShareCopied(true);
                  } catch {
                    setShareCopied(false);
                  }
                }}
                className="mt-4 w-full bg-indigo-500 hover:bg-indigo-400 rounded-xl py-3 font-semibold cursor-pointer active:scale-[0.98] transition-all"
              >
                {shareCopied ? t.copiedBtn : t.shareBtn}
              </button>
            </Modal>
          )}

          {modal === "stats" && (
            <Modal title={t.statsTitle} onClose={() => setModal(null)}>
              {Object.keys(history).length === 0 ? (
                <p className="text-sm text-slate-300">{t.statsEmpty}</p>
              ) : (
                <div className="space-y-4">
                  {(() => {
                    const entries = LEVELS.filter((l) => history[l.id]);
                    const totalAttempts = entries.reduce((a, l) => a + history[l.id].attempts, 0);
                    const avgBest = Math.round(
                      entries.reduce((a, l) => a + history[l.id].best, 0) / entries.length
                    );
                    const mastered = entries.filter((l) => history[l.id].best >= 80).length;
                    return (
                      <>
                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div className="bg-white/5 rounded-xl p-3">
                            <div className="text-2xl font-bold">{totalAttempts}</div>
                            <div className="text-[11px] text-slate-400">{t.gamesPlayed}</div>
                          </div>
                          <div className="bg-white/5 rounded-xl p-3">
                            <div className="text-2xl font-bold">{avgBest}%</div>
                            <div className="text-[11px] text-slate-400">{t.avgBestLabel}</div>
                          </div>
                          <div className="bg-white/5 rounded-xl p-3">
                            <div className="text-2xl font-bold">
                              {mastered}/{entries.length}
                            </div>
                            <div className="text-[11px] text-slate-400">{t.masteredLabel}</div>
                          </div>
                        </div>
                        <div className="space-y-2">
                          {entries.map((l) => {
                            const h = history[l.id];
                            return (
                              <div key={l.id} className="text-sm">
                                <div className="flex items-center justify-between mb-1">
                                  <span className="text-slate-300">{l.names[lang]}</span>
                                  <span className="text-xs text-slate-400 tabular-nums">
                                    {h.best}% · {h.attempts} {h.attempts > 1 ? t.attemptP : t.attemptS}
                                  </span>
                                </div>
                                <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full ${h.best >= 80 ? "bg-emerald-400" : h.best >= 50 ? "bg-amber-400" : "bg-rose-400"}`}
                                    style={{ width: `${h.best}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}
            </Modal>
          )}
        </div>
      </div>
    );
  }

  // ---------------- SING : chanter juste ----------------
  if (screen === "sing") {
    return (
      <SingMode
        t={t}
        lang={lang}
        noteNames={NOTE_NAMES}
        playSingle={playSingle}
        onExit={goHome}
        voiceId={settings.voice}
      />
    );
  }

  // ---------------- RHYTHM ----------------
  if (screen === "rhythm") {
    return (
      <RhythmMode
        t={t}
        lang={lang}
        onExit={goHome}
        playRhythm={playRhythm}
        playClick={playClick}
        volume={settings.volume}
      />
    );
  }

  // ---------------- QUIZ ----------------
  if (screen === "quiz" && level && question) {
    const pool = level.pool.map((id) => INTERVALS.find((i) => i.id === id));
    const givenInterval = answered ? INTERVALS.find((i) => i.id === answered.given) : null;
    const lowMidi = question.baseMidi;
    const highMidi = question.baseMidi + question.interval.semitones;
    const descending = question.direction === "down" && !question.harmonic;
    const firstMidi = descending ? highMidi : lowMidi;
    const secondMidi = descending ? lowMidi : highMidi;
    const nameOf = (m) => NOTE_NAMES[m % 12];
    const refSong =
      question.direction === "down" && !question.harmonic
        ? question.interval.songsDown
        : question.interval.songsUp;

    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 to-indigo-950 p-4 md:p-6 text-white">
        <div className="max-w-2xl mx-auto">
          {/* Barre du haut */}
          <div className="flex items-center justify-between mb-4">
            <button
              onClick={() => setScreen("levels")}
              className="text-sm text-indigo-300 hover:text-white cursor-pointer"
            >
              {t.backMenu}
            </button>
            <div className="text-sm text-indigo-200 tabular-nums">
              {t.questionWord} {qIndex + 1}/{level.questions}
            </div>
            <div className="text-sm font-semibold tabular-nums">
              ✅ {score.correct} &nbsp;🔥 {streak}
            </div>
          </div>

          {/* Progression */}
          <div className="h-1.5 bg-white/10 rounded-full mb-6 overflow-hidden">
            <div
              className="h-full bg-indigo-400 transition-all duration-300"
              style={{ width: `${pct(qIndex, level.questions)}%` }}
            />
          </div>

          {/* Zone d'écoute */}
          <div className="bg-white/10 backdrop-blur rounded-3xl p-8 mb-6 text-center border border-white/10">
            <div className="text-sm text-indigo-200 mb-4">
              {question.harmonic
                ? t.listenHarmonic
                : question.direction === "down"
                ? t.listenDown
                : t.listenUp}
            </div>
            <button
              onClick={replay}
              className="inline-flex items-center gap-3 bg-indigo-500 hover:bg-indigo-400 rounded-full px-8 py-4 text-lg font-semibold cursor-pointer active:scale-95 transition-all shadow-lg shadow-indigo-500/30"
            >
              {t.replayBtn}
            </button>
          </div>

          {/* Boutons de réponse */}
          <div className={`grid gap-2 ${pool.length > 6 ? "grid-cols-3 md:grid-cols-4" : "grid-cols-2 md:grid-cols-3"}`}>
            {pool.map((iv) => {
              let state = "idle";
              if (answered) {
                if (iv.id === question.interval.id) state = "correct";
                else if (iv.id === answered.given) state = "wrong";
              }
              return (
                <IntervalButton
                  key={iv.id}
                  interval={iv}
                  intervalName={iv.names[lang]}
                  state={state}
                  onClick={answer}
                  disabled={!!answered}
                />
              );
            })}
          </div>

          {/* Feedback */}
          {answered && (
            <div
              className={`mt-6 rounded-2xl p-5 border ${
                answered.correct
                  ? "bg-emerald-500/15 border-emerald-400/40"
                  : "bg-rose-500/15 border-rose-400/40"
              }`}
            >
              <div className="text-lg font-bold mb-1">
                {answered.correct ? t.correctMsg : `${t.wasMsg} ${question.interval.names[lang]}`}
              </div>
              {!answered.correct && givenInterval && (
                <div className="text-sm text-white/70 mb-2">
                  {t.youAnsweredMsg} {givenInterval.names[lang]}
                </div>
              )}
              <div className="text-sm text-white/80">
                <span className="font-semibold">{t.refLabel}</span> {refSong}
              </div>
              <div className="mt-4 pt-4 border-t border-white/10">
                <div className="text-xs uppercase tracking-wide text-indigo-200 mb-2 text-center">
                  {t.notesLabel} (
                  {question.harmonic
                    ? t.together
                    : question.direction === "down"
                    ? t.descending
                    : t.ascending}
                  )
                </div>
                <div className="bg-white rounded-2xl py-3 px-2">
                  <Staff
                    lowMidi={firstMidi}
                    highMidi={secondMidi}
                    harmonic={question.harmonic}
                    labelLow={nameOf(firstMidi)}
                    labelHigh={nameOf(secondMidi)}
                  />
                </div>
              </div>
              <button
                onClick={next}
                className="mt-4 w-full bg-white text-slate-900 font-semibold rounded-xl py-3 cursor-pointer active:scale-[0.98] transition-all"
              >
                {qIndex + 1 >= level.questions ? t.resultsBtn : t.nextBtn}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ---------------- RÉSULTATS ----------------
  if (screen === "results") {
    const p = pct(score.correct, score.total);
    const verdict =
      p === 100 ? t.verdict100 : p >= 80 ? t.verdict80 : p >= 50 ? t.verdict50 : t.verdictElse;
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-950 to-slate-900 p-6 text-white">
        <div className="max-w-2xl mx-auto pt-6">
          <div className="text-center mb-8">
            <div className="text-6xl font-bold mb-2">{p}%</div>
            <div className="text-indigo-200">
              {score.correct}/{score.total} {t.onLabel} « {levelTitle(level)} »
            </div>
            <div className="mt-2 text-lg font-semibold">{verdict}</div>
            <div className="text-sm text-indigo-300 mt-1">{t.bestStreakLabel} {bestStreak} 🔥</div>
          </div>

          <div className="bg-white/10 rounded-2xl p-5 border border-white/10 mb-6">
            <h3 className="font-semibold mb-3 text-sm text-indigo-200">{t.detailLabel}</h3>
            <div className="space-y-2">
              {Object.entries(stats)
                .sort((a, b) => pct(a[1].correct, a[1].total) - pct(b[1].correct, b[1].total))
                .map(([id, s]) => (
                  <StatBar
                    key={id}
                    label={INTERVALS.find((i) => i.id === id)?.short || id}
                    correct={s.correct}
                    total={s.total}
                  />
                ))}
            </div>
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => startLevel(level)}
              className="flex-1 bg-indigo-500 hover:bg-indigo-400 rounded-xl py-3 font-semibold cursor-pointer active:scale-[0.98] transition-all"
            >
              {t.replayLevelBtn}
            </button>
            <button
              onClick={() => setScreen("home")}
              className="flex-1 bg-white/10 hover:bg-white/20 rounded-xl py-3 font-semibold cursor-pointer active:scale-[0.98] transition-all"
            >
              {t.mainMenuBtn}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
