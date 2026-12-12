# 🎵 Dictée d'intervalles

Entraîneur d'oreille musicale : l'application joue des intervalles (la distance entre deux notes) et vous demande de les identifier, avec une difficulté progressive. Idéal pour le solfège et l'entraînement auditif.

## ✨ Fonctionnalités

- **6 niveaux de difficulté croissante** : secondes/tierces, quartes/quintes, sixtes/septièmes, intervalles descendants, direction mixte, et intervalles harmoniques (deux notes simultanées).
- **Sons générés en direct** via l'API Web Audio (aucun fichier audio, fonctionne hors ligne).
- **Portée en clé de Sol** affichée après chaque réponse, avec noms des notes.
- **Chants de référence** (airs connus) affichés après chaque réponse, adaptés au sens joué (montant/descendant).
- **Suivi de progression** : score, série en cours, statistiques par intervalle, historique des résultats par niveau (localStorage).
- **Multilingue** : Français, English, Español, Deutsch (avec les conventions de nommage des notes de chaque langue).
- **Paramètres** : volume, délai entre les notes, langue.
- **Partage** de vos scores en un clic.

## 🚀 Lancer en local

```bash
npm install
npm run dev
```

Puis ouvrez l'URL affichée (http://localhost:5173).

## 📦 Build de production

```bash
npm run build
npm run preview
```

## 🌐 Déploiement GitHub Pages

Un workflow GitHub Actions est fourni (`.github/workflows/deploy.yml`). Pour activer le site :

1. Dans **Settings → Pages**, choisissez **Source : GitHub Actions**.
2. Poussez sur `main` : le site sera publié sur `https://vbergeaud.github.io/dictee-intervalles/`.

## 🧩 Structure du code

Tout le code de l'application tient dans `src/App.jsx` :

- `INTERVALS` : définition des 12 intervalles (noms multilingues, chants de référence).
- `LEVELS` : les 6 niveaux d'exercice.
- `UI` : dictionnaire de traductions FR/EN/ES/DE.
- `useAudioEngine` : moteur Web Audio (synthèse des notes).
- `Staff` : rendu SVG de la portée en clé de Sol.
- `App` : écrans menu / quiz / résultats.

## 📝 Licence

MIT
