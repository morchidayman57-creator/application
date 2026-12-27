# Mes révisions

Une application de révision pour iPhone : fiches, QCM et répétition espacée en maths,
physique-chimie, espagnol et anglais. Elle s'installe depuis Safari et fonctionne sans connexion.

## Installer l'appli sur l'iPhone

1. Ouvre l'adresse de l'appli dans **Safari**.
2. Touche le bouton **Partager** (un carré avec une flèche vers le haut), puis
   **Sur l'écran d'accueil**, puis **Ajouter**.
3. Ouvre ensuite toujours l'appli avec sa nouvelle icône : Safari et l'icône ne partagent pas
   leurs données.

## Tes cours restent sur ton iPhone

- Ce dépôt est public : il contient seulement l'appli vide, jamais tes cours ni tes résultats.
- **Ne dépose jamais ici un fichier de sauvegarde.** Garde-le dans l'app Fichiers.
- Supprimer l'icône de l'appli efface ses données : exporte une sauvegarde avant, dans **Réglages**.

## Modifier l'appli

Il faut [Node.js](https://nodejs.org) 22 ou plus récent.

| Commande        | Ce qu'elle fait                                                   |
| --------------- | ----------------------------------------------------------------- |
| `npm install`   | installe les outils, une seule fois                               |
| `npm run dev`   | ouvre l'appli sur l'ordinateur pendant qu'on la modifie           |
| `npm test`      | vérifie les révisions, l'import, les formules et les sauvegardes  |
| `npm run build` | prépare l'appli à mettre en ligne, dans le dossier `dist`         |

Chaque changement sur la branche `main` est vérifié, puis publié tout seul sur GitHub Pages
(`.github/workflows/mise-en-ligne.yml`). L'appli propose alors la mise à jour à l'ouverture.

| Dossier          | Contenu                                                               |
| ---------------- | --------------------------------------------------------------------- |
| `src/domain`     | les règles : répétition espacée, corrections, formules, sauvegarde    |
| `src/claude`     | la demande à copier pour Claude et la lecture de sa réponse           |
| `src/data`       | l'enregistrement sur l'iPhone (IndexedDB)                             |
| `src/screens`    | les écrans, construits avec les éléments de `src/components`          |
| `src/platform`   | le lien avec l'iPhone : voix, fichiers, copier-coller                 |
| `tests`          | les vérifications automatiques                                        |
