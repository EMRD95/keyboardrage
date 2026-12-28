# Coin Pusher II, correction par comparaison à l'original

## Référence observée

Original Unity local : http://127.0.0.1:18746/ . Capture non masquée : `/home/ubu/.hermes/cache/scratch/original-observe/04-mechanics-5.png`.

Le comportement de référence est observé, pas son code/son art recopié dans KeyboardRage. L'implémentation reste indépendante, C/WASM et PhysX libre.

- Champ de clous central, déviation par contacts, arrivée dans le même stock de pièces.
- BONUS comporte cinq capteurs physiques B/O/N/U/S et un voyant mobile. Une lettre n'est acquise que si une pièce rencontre la bonne position au bon moment. Compléter les cinq lance les rouleaux, pas un simple compteur de mots ou de collectes.
- Cinq rouleaux verticaux, et non trois. Le résultat de l'original est choisi avant leur arrêt animé. Les gains sont distribués sous forme d'objets physiques ; les probabilités et tables exactes n'ont pas été validées.
- Roue horizontale à six trous, trois dorés et R/G/B, avec une bille d'or réelle. Le trou physiquement traversé produit le résultat, pas l'angle d'une roue verticale à cliquet.
- Bras/pince automatique à droite, prise/création de cargaison vers .67 s, lâcher vers1.25 s, fin vers2 s. Le prix rejoint la machine et doit être collecté.
- Distributeur de tour, coffre avec progression RGB et parcours argent séparés du BONUS. Explosion physique des bombes. Pas de flipper automatique ni de surmultiplicateur de frappe.

La collecte de données a aussi utilisé des activations contrôlées et du crédit de test dans une nouvelle session privée de l'original. Cela prouve les séquences, pas leur fréquence naturelle. La vitesse de lecture du clip d'animation moteur ne donne pas à elle seule sa vitesse observée sur un navigateur ralenti.

## Défauts reproduits de l'ancienne v2

- Des rails chromés visuellement pleins longeaient les bords avant, alors que les collisions n'existaient qu'à l'arrière ou lorsque les protections étaient actives. Un test PhysX contrôlé traversait ce rail, contrairement au contrôle avec vraie protection. Le nouveau rendu doit montrer les vrais bords ouverts, ou fournir un support physique correspondant.
- Les mots propres déclenchaient une séquence inventée de coups de flipper, vitesse moteur augmentée et création de tours. Des essais comparables ont montré que cette séquence change les trajectoires, indépendamment des pièces payées. Cela ne prouve pas que chaque cinquième mot provoque des pertes.
- La roue verticale, les trois rouleaux, les tours/remplissages de mots et le distributeur mobile ne reproduisaient pas les mécanismes centraux de l'original. Des tests qui validaient ces ajouts ne pouvaient pas certifier la fidélité demandée.

## Invariants conservés

Première machine inchangée. Deuxième : un mot normal propre donne une pièce ; trois silver une pince, trois gold une roue. Français/anglais via le contrôle existant. Profils et files séparés, débit à admission réelle, plafond physique500, pause/retry sans double crédit. Les files déjà gagnées ne sont pas effacées lors d'une réinitialisation partielle.

## Déjà exercé lors de la correction

`tests/pusher-reference-behavior.test.js` exécute le C et le vrai PhysX : absence d'effet mécanique des anciens seuils de mots, déviation par les clous, plateau supérieur réellement mobile, prise/relâchement depuis le bac droit, vraie bille/trou et BONUS/cinq rouleaux. Le rendu suit le même plateau, la face frontale et le champ de clous reculé. ABI4,70 flottants. Les essais navigateur couvrent la frappe FR/EN, les crédits, la pause et l'isolation des deux machines.

Mesure historique avant la reprise des contacts physiques :120 secondes sans frappe :136 pièces supérieures initiales,100 encore en haut,36 transférées,24 collectes et7 pertes latérales, aucun franchissement arrière bas ni pose non finie. Avec90 lâchers sur150 secondes :72 pièces satisfont un critère de support supérieur sur six échantillons de position/vitesse,68 de celles-ci rejoignent ensuite le bas. Ce critère est une inférence cinématique, pas un callback de contact. Le déplacement1.4/4s est une calibration indépendante ; tables de gains, probabilités et coffre restent partiellement simplifiés. Pas de promesse d'identité numérique avec Unity ni d'approbation esthétique utilisateur.
