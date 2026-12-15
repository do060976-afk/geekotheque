# Identification assistée – Geekothèque

## Fonctionnement

1. Ajouter une photo à la fiche de l'objet.
2. Lancer « Identifier avec la photo » : le navigateur lit les inscriptions avec Tesseract (OCR français/anglais).
3. Le texte proposé est prérempli avec les lignes qui semblent les plus informatives ; il reste modifiable.
4. La recherche dépend de la catégorie :
   - Musique & vinyles : MusicBrainz, puis Wikidata en complément ;
   - BD & comics / Livres & magazines : Open Library, puis Wikidata en complément ;
   - autres catégories (dont jouets et timbres) : Wikidata.
5. Choisir une piste pour remplir le nom, et si disponibles la marque/artiste, l'année et la catégorie. Les champs restent modifiables avant enregistrement.

## Limites à connaître

- Ce module ne fait pas encore de reconnaissance visuelle d'objet : il lit les textes visibles sur la photo et interroge des catalogues publics.
- Les résultats sont des pistes, pas des identifications garanties. Vérifier l'édition, le fabricant et l'année avant validation.
- Les recherches dans les catalogues nécessitent une connexion Internet.
- Le moteur OCR est chargé depuis un CDN lors de sa première utilisation ; son fonctionnement hors ligne n'est pas garanti sur un nouvel appareil ou après vidage du cache.
- Aucune clé API ni compte Deezer n'est nécessaire.
