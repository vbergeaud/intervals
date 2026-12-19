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
- **Chant en une seule prise** pour les mélodies : segmentation automatique des notes, avec deux scores sur 100 pour la justesse des notes et celle des intervalles.

## 🚀 Lancer en local

```bash
npm install
npm run dev
```

Puis ouvrez l'URL affichée (http://localhost:5173).

## ✅ Tests

```bash
npm test
```

Les tests couvrent notamment la segmentation des notes chantées et les scores distincts des notes et des intervalles.

## 📦 Build de production

```bash
npm run build
npm run preview
```

## 🌐 Déploiement GitHub Pages

Un workflow GitHub Actions est fourni (`.github/workflows/deploy.yml`). Pour activer le site :

1. Dans **Settings → Pages**, choisissez **Source : GitHub Actions**.
2. Poussez sur `main` : le site sera publié sur `https://vbergeaud.github.io/intervals/`.

## 📱 Application mobile (Capacitor)

L'app peut être publiée sur le Google Play Store et l'App Store d'Apple grâce à [Capacitor](https://capacitorjs.com/) :

```bash
npm install
npx cap add android   # et/ou: npx cap add ios
npm run mobile:build  # build Vite + copie dans les projets natifs (cap sync)
npm run mobile:android # ouvre Android Studio
npm run mobile:ios     # ouvre Xcode (macOS requis)
```

- `capacitor.config.js` : `appId: com.vbergeaud.intervals`, `webDir: dist`.
- Le `base: "./"` de Vite rend le build compatible Capacitor et GitHub Pages.
- Les dossiers `android/`, `ios/` et `.capacitor/` sont ignorés par git.
- Mode « Chanter juste » (micro) : après `npx cap add android` / `npx cap add ios`, ajouter la permission micro dans le projet natif —
  - Android : `<uses-permission android:name="android.permission.RECORD_AUDIO" />` dans `android/app/src/main/AndroidManifest.xml` ;
  - iOS : clé `NSMicrophoneUsageDescription` (ex. « Cette app écoute votre voix pour vérifier la justesse de vos notes. ») dans `ios/App/App/Info.plist`.
- Publication : AAB signé via Android Studio pour Google Play (25 $, compte Play Console) ; archive Xcode + App Store Connect pour l'App Store (99 $/an, compte Apple Developer).


## 🧩 Structure du code

Les principaux modules de l'application React sont :

- `INTERVALS` : définition des 12 intervalles (noms multilingues, chants de référence).
- `LEVELS` : les 6 niveaux d'exercice.
- `UI` : dictionnaire de traductions FR/EN/ES/DE.
- `useAudioEngine` : moteur Web Audio (synthèse des notes).
- `Staff` : rendu SVG de la portée en clé de Sol.
- `pitch.js` : détection de hauteur (autocorrélation) pour le mode chant.
- `singAnalysis.js` : segmentation d'une prise continue et scores séparés des notes et des intervalles.
- `SingMode.jsx` : pan « Chanter juste » (micro + vérification de justesse, 4 niveaux).
- `App` : écrans accueil / niveaux / quiz / chant / résultats.

## 📝 Licence

MIT
