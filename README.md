# Morpion à poupées russes

Jeu à deux joueurs, à distance et en temps réel, inspiré de Gobblet.

## Architecture

| Dossier | Rôle |
| --- | --- |
| `src/engine` | Règles du jeu : fonctions pures, sans réseau ni interface. |
| `src/puzzle` | Énigme du jour : banque de positions fabriquée par `scripts/make-puzzles.ts`. |
| `src/ai` | Ordinateur : recherche des coups, exécutée dans le navigateur (Web Worker). |
| `src/shared` | Messages échangés entre le navigateur et le serveur. |
| `src/worker` | Serveur Cloudflare : une instance `GameRoom` (Durable Object) et sa base SQLite par partie. |
| `src/client` | Interface React. Elle n'envoie que des intentions de coup. |
| `tests` | Tests des règles, du serveur et parcours complet à deux navigateurs. |

Le serveur est la seule autorité : il valide chaque coup, l'enregistre, puis envoie à chacun une vue
**sans les pions recouverts**. Chaque case est une pile, dont rien n'est jamais supprimé.

### Résolution d'un déplacement (`applyMove` dans `src/engine/rules.ts`)

1. Le pion est soulevé.
2. Si une ligne adverse apparaît, l'adversaire gagne immédiatement. Le pion reste « en main » (`inHand`) :
   ni une ligne du joueur, ni un blocage sur la case d'arrivée n'y change rien.
3. Sinon le pion est posé, et l'on cherche une ligne du joueur.
4. Sinon la partie est nulle si la même position (pions cachés et trait compris) apparaît pour la troisième fois.

### Plateau 4×4

`src/engine/variants.ts` décrit les deux versions. En 4×4, il faut aligner quatre pions, avec quatre tailles en trois
exemplaires ; le reste ne change pas. Ce réglage vient de parties simulées : il est équilibré et les parties se finissent.

### Classements

Un groupe (`FriendGroup`) a un code, sans compte ni adresse e-mail. Chaque appareil a une identité secrète,
connue du serveur seul. Quand une partie à distance se termine, `GameRoom` la signale aux groupes que les deux
joueurs ont en commun : un navigateur ne peut donc pas s'attribuer de points. Un groupe inactif un an est effacé.

Le classement général (`GlobalRanking`) est public. Le pseudo, obligatoire pour jouer à distance, y entre d'office
à la fin de la première partie. Un joueur absent depuis un an en est retiré.

Le premier joueur est tiré au sort, puis on alterne à chaque revanche.

Contre l'ordinateur, la partie se joue entièrement dans le navigateur avec le même moteur de règles, et
l'ordinateur se souvient des pions recouverts comme un joueur attentif.

## Commandes

Il faut Node.js 22 ou plus récent.

```bash
npm install
npm run dev        # http://localhost:8787
npm test           # règles et serveur
npm run typecheck
npm run e2e        # deux navigateurs jouent une partie
```

`npm run e2e` demande Playwright : `npm install --no-save playwright && npx playwright install chromium`.
`URL=https://votre-adresse npm run e2e` lance le même parcours sur l'application en ligne.

Pour jouer les deux rôles sur un seul ordinateur, ouvrez l'invitation dans une fenêtre privée : le navigateur
retient la place de chaque joueur.

## Mise en ligne

Le plus simple : dans Cloudflare, Workers & Pages, importez ce dépôt GitHub sans changer les réglages.
Chaque modification envoyée sur `main` est ensuite publiée automatiquement.

Depuis un terminal :

```bash
npx wrangler login
npm run deploy
```

La seconde commande affiche l'adresse publique en `workers.dev`.

## Suivi du créateur

La page `/createur` montre les joueurs par jour, ceux qui reviennent, les modes utilisés et les avis. Elle demande un mot
de passe, à enregistrer dans Cloudflare comme **secret** nommé `ADMIN_PASSWORD` (Settings, Variables and Secrets), ou avec
`npx wrangler secret put ADMIN_PASSWORD`. Ne l'écrivez jamais dans ce dépôt, qui est public.

`Insights` ne garde ni pseudo ni adresse. Chaque appareil a un numéro au hasard, distinct de celui des classements, et peut
refuser la mesure depuis `/confidentialite`. Les tests en ligne la refusent aussi, pour ne pas fausser les chiffres.

## Installation sur téléphone

Le site s'installe comme une application (`public/manifest.webmanifest`). Sur Android, ouvrez-le dans Chrome
puis touchez « Installer l'application » sur l'accueil. Le bouton n'apparaît que si le navigateur le permet.

## Bon à savoir

- Statistiques, défis et partie contre l'ordinateur sont enregistrés sur l'appareil, pas sur le serveur.
- La place d'un joueur est liée à un jeton secret gardé dans son navigateur. S'il efface ses données de
  navigation, il ne peut plus reprendre la partie.
- Une partie sans activité pendant sept jours est effacée (`ROOM_LIFETIME_MS`).
- Une fermeture de page est signalée aussitôt à l'adversaire. Une coupure brutale du réseau l'est en
  deux minutes au plus.
