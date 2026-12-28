# Coin Pusher II

Jouer : http://127.0.0.1:3000/?pusher=2

Première machine conservée : http://127.0.0.1:3000/?pusher=1

## Correction de l'ancienne variante

Le précédent habillage « Overdrive » et ses bonus de mots ne sont plus le comportement actif. Des tests avaient validé les ajouts, sans établir leur fidélité à la référence Unity ni leur qualité visuelle.

La deuxième machine reprend maintenant l'organisation observée dans l'original : champ de clous central, cinq rouleaux au-dessus, roue horizontale à six trous et bille à gauche, bras automatique et bac de prix à droite, stock à pousser en dessous. Le rendu est indépendant, pas un réemploi des assets ou du code propriétaire.

## Frappe et mécanismes

- Un mot normal propre donne une pièce, admise physiquement en haut du champ de clous. Sa trajectoire latérale vient des contacts réels, pas d'une animation choisissant son prix à l'avance.
- Trois silver propres donnent un cycle de pince automatique : prise par joint, transport, relâchement vers1,25 s, cycle d'environ2 s.
- Trois gold propres donnent une roue : une vraie bille tombe dans un vrai trou de la roue horizontale. Le trou est enregistré au passage du plan physique, puis le gain est distribué.
- Français/anglais via Settings → Language. Catégories normal/silver/gold : 60/28/12 ; les bandes de rang d'origine restent 1–200/201–1000/1001–10000. La première machine reste à 3 mots normaux par pièce et 86/12/2.
- Le voyant BONUS balaie les cinq positions B/O/N/U/S. Seule une pièce passant au capteur actuellement éclairé valide une lettre. Les cinq lettres déclenchent les cinq rouleaux.
- Les résultats des rouleaux sont choisis avant leur arrêt, comme dans la référence observée ; leurs moteurs amènent les vrais corps tournants aux faces correspondantes. Pas de téléportation de roulette ou de choix de résultat après un faux « presque gagné ».
- Les prix vont réellement dans la machine. Les cartes RGB, pièces argent et billes d'or ont leurs parcours de collecte ; les billes d'or collectées donnent un tour gratuit. Le distributeur de tours utilise une file de pièces physiques, pas un crédit de score instantané.

Les coups de flipper tous les cinq mots, l'accélération à vingt mots, les tours automatiques par caractères et les gains supplémentaires de mots rares ont été retirés. Le seul lien direct entre frappe et récompenses reste celui annoncé ci-dessus. Les mots corrigés après faute ne donnent pas de récompense propre ; le score classique reste un point par mot validé.

## Stock, rendu et limites

250 objets physiques au démarrage, dont trois tours de huit pièces, au maximum500 objets suivis ; la bille temporaire de roulette et les pièces mécaniques sont séparées. Les pièces ont des orientations et un placement légèrement variés, avec stabilité vérifiée. Les rails décoratifs qui promettaient une collision inexistante sont supprimés. Les mots conservent Roboto et disposent d'un contour sombre sur ce cabinet clair. Les formes visibles de la roue utilisent exactement les sommets de ses collisions, y compris la cuvette, ses trous et sa bordure inclinée.

Cette version reste une réimplémentation indépendante, pas une identité binaire ou de trajectoires avec Unity. Le plateau supérieur est maintenant lui-même mobile, avec sa face frontale affleurante, au-dessus du plateau inférieur fixe. Le champ de clous a été reculé pour l'alimenter réellement ; le rendu suit les mêmes positions. Le déplacement1,4 sur4 secondes conserve une friction positive et produit un transfert naturel, sans impulsions cachées. Il ne certifie pas l'amplitude ni la cadence exactes de Unity. Des collectes/pertes naturelles à vide sont possibles, sans vidage brutal du stock au démarrage. Les probabilités et la table précise des fruits de l'original n'ont pas été mesurées : la calibration propre utilise quatre symboles et des paiements physiques9/15/30 pour trois/quatre/cinq correspondances. La roue reprend les trois trous or et les trois RGB : or vers file de tour et jackpot argent, couleur vers alimentation selon progression lecteur. Les paramètres du coffre et les durées de protections restent une calibration de l'adaptation, pas une parité exhaustive certifiée.

Pause, Settings et page masquée arrêtent la simulation active. Tilt et HOLD moteur restent disponibles dans Settings ou Page Up / Page Down, avec délais actifs. Chaque machine conserve son portefeuille, ses compteurs et ses admissions en attente ; un refus de chargement, une pause ou un pool plein ne perd pas une récompense acquise. Les événements de mots sont ordonnés et non rejoués après acceptation. Le plateau et les actions physiques déjà acceptées ne sont toujours pas sauvegardés après fermeture/rechargement. Le portefeuille est local et modifiable, sans argent réel.

## Correction des contacts du plateau

Le défaut signalé ensuite était bien physique, pas seulement visuel : pièces initialement imbriquées dans la face, plateau traversant une paroi pleine, pénétrations pendant les chutes et nouvelles pièces parfois créées à l’intérieur de pièces déjà présentes. La correction ajoute un passage réel dans le carter, dégage le stock initial, refuse une admission encombrée sans perdre son crédit et utilise120Hz avec détection prédictive uniquement sur cette seconde machine. La première garde son profil physique initial.

La validation de contact inspecte les formes tournées à chaque sous-pas natif sur quatre seeds, pas seulement les tailles des meshes ou les collectes. Rapport courant : `shelf-physics-verification.json`. Les anciens rapports de rendu et de comparaison ne suffisaient pas à établir une physique correcte.

## Exécution et vérification

    npm run build
    npm start

Après édition du C, avec Emscripten activé ou EMCC configuré :

    npm run build:deluxe
    npm run build

    node --test tests/*.test.js
    node --experimental-vm-modules --test tests/pusher-reference-behavior.test.js
    NODE_PATH=/chemin/playwright/node_modules node scripts/test-pusher-deluxe-browser.cjs
    KR_TEST_PUSHER=2 NODE_PATH=/chemin/playwright/node_modules node scripts/test-pusher-native-resilience.cjs

Le lecteur C/TypeScript exige l'ABI4 et70 flottants, afin de refuser un ancien module incompatible. Le build contrôle aussi les empreintes de source/binaire. Les tests natifs exécutent le vrai C/WASM et le vrai PhysX ; les tests visuels utilisent aussi Three/Raycaster pour vérifier les trous et les bords réellement ouverts. Les activations contrôlées de capteurs ne sont pas présentées comme des fréquences naturelles de gain.

Les mesures locales GPU et les captures à jour sont consignées dans le rapport de correction, séparément des anciens fichiers `overdrive-*` qui décrivent une version rejetée. Un test de capacité construit une disposition sans chevauchement de500 objets, pas une partie naturellement arrivée à cet état. Aucun résultat de bureau n'est une garantie de FPS mobile.

Rien n'est poussé ou déployé. Les réglages de long terme et l'appréciation du design restent à éprouver en jouant ; des tests verts ne constituent pas une validation du goût de l'utilisateur.
