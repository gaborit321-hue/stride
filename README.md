# STRIDE 🏃 — Carte de running (PWA)

Application mobile **PWA** (Progressive Web App) : suivi GPS en temps réel de vos courses, carte réaliste (OpenStreetMap), allure, distance, durée, historique et objectifs hebdomadaires. Installable sur iPhone et Android depuis le navigateur, fonctionne hors-ligne (app shell mis en cache).

## Fonctionnalités
- **Carte live** — position GPS en direct, tracé du parcours qui se dessine, allure / distance / durée / vitesse.
- **Résumé de course** — stats complètes + tracé, sauvegardé automatiquement.
- **Historique** — toutes vos sorties avec mini-carte, total de la semaine.
- **Profil & objectifs** — anneau de progression hebdo, totaux, série de semaines.
- **Installable** — s'ajoute à l'écran d'accueil, plein écran, sans barre de navigateur.
- **Mode démo** — si le GPS est refusé (ex. sur ordinateur), un parcours simulé se lance pour tester.

## Fichiers
```
app/
├── index.html            # structure des 5 écrans
├── styles.css            # design (noir/blanc minimaliste, accent bleu électrique)
├── app.js                # logique : GPS, carte Leaflet, stats, stockage local
├── manifest.webmanifest  # métadonnées PWA (nom, couleurs, icônes)
├── sw.js                 # service worker (cache hors-ligne)
└── icons/
    ├── icon-192.png      # icône PWA
    ├── icon-512.png      # icône PWA (maskable)
    ├── icon-180.png      # apple-touch-icon
    └── icon-32.png       # favicon
```
Aucune dépendance à installer : Leaflet est chargé via CDN.

## Publier sur GitHub Pages (gratuit)
1. Crée un dépôt sur GitHub, ex. `stride`.
2. Pousse le contenu du dossier `app/` **à la racine** du dépôt :
   ```bash
   git init
   git add .
   git commit -m "STRIDE PWA"
   git branch -M main
   git remote add origin https://github.com/<ton-user>/stride.git
   git push -u origin main
   ```
3. Sur GitHub : **Settings → Pages → Source : `main` / `/root`** → Save.
4. L'app est en ligne sur `https://<ton-user>.github.io/stride/`.

> ⚠️ La géolocalisation exige **HTTPS** : GitHub Pages fournit HTTPS automatiquement. ✅

## Installer sur le téléphone
- **iPhone (Safari)** : Partager → « Sur l'écran d'accueil ».
- **Android (Chrome)** : menu ⋮ → « Installer l'application ».

## Tester en local
La géoloc marche sur `localhost` :
```bash
cd app
python3 -m http.server 8000
# puis ouvre http://localhost:8000
```

## Notes techniques
- Données stockées en local (`localStorage`) — aucune donnée envoyée sur un serveur.
- Le dénivelé est estimé (l'API web n'expose pas d'altimètre fiable) ; les calories sont approximées (~68 kcal/km).
- Carte & tuiles : © OpenStreetMap.
