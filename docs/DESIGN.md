# Interface — repères de la refonte (phase 7)

Retour après un mois d'utilisation sur iPhone : « trop lent, trop compliqué, pas intuitif ».
Cette page résume les choix faits pour y répondre ; à relire avant de toucher à une page.

## Rapidité

- Fonctions Vercel à Dublin (`vercel.json` → `dub1`), à côté de Supabase (Irlande).
  Avant, elles tournaient aux États-Unis : chaque échange avec la base traversait l'Atlantique.
- Les pages lancent leurs lectures en parallèle (`Promise.all`), pas les unes après les autres.
- `experimental.staleTimes.dynamic = 30` : revenir sur un onglet visité il y a moins de 30 s
  est instantané. Toute action serveur vide ce cache, donc rien de périmé après une saisie.

## Navigation

Quatre onglets, dans l'ordre d'usage : **Aujourd'hui**, **Séances**, **Cuisine**, **Progrès**.
Le profil et les réglages sont derrière l'avatar en haut à droite.
« Cuisine » regroupe Menu, Courses, Recettes, Journal et Aliments, et s'ouvre sur le menu.

## Règles d'écran

- **Une chose principale par écran**, en haut, avec une seule action évidente
  (Démarrer la séance, J'ai mangé, la pesée).
- **Les options rares se cachent** derrière « Plus » ou « … » (déplacer, superset, prix, notes…).
- **Pas de paragraphe d'explication** sous les titres. Si un écran a besoin d'un mode d'emploi,
  c'est l'écran qu'il faut simplifier.
- En séance, seul l'exercice en cours est déplié ; les autres tiennent sur une ligne.
- Le menu montre un jour à la fois (bande des 7 jours au-dessus).
- Les fonctions IA non activées ne s'affichent pas.

## Identité visuelle : « disques de compétition »

| Jeton        | Clair     | Usage                              |
| ------------ | --------- | ---------------------------------- |
| `background` | `#f1f2f4` | fond « craie »                     |
| `ink`        | `#15171c` | blocs forts (séance du jour)       |
| `primary`    | `#d4301f` | rouge du disque de 25 kg : actions |
| `weight`     | `#1f55d6` | tout ce qui concerne le poids      |
| `kitchen`    | `#1d8152` | cuisine, repas, courses            |
| `record`     | `#c98a00` | records                            |

Police unique : **Archivo** (axe de largeur). Titres et chiffres en version étroite
(`font-condensed`, `font-stretch` 75–80 %), texte courant en largeur normale.
Aucune couleur en dur : tout passe par les jetons de `src/app/globals.css`.
