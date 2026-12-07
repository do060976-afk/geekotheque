# Geekothèque

Application de collection personnelle avec stockage local et synchronisation multi-appareils via Firebase Authentication et Cloud Firestore.

## Configuration Firebase (offre Spark)

1. Active **Authentication > Sign-in method > Email/Password**. L’application exige une adresse e-mail vérifiée pour le compte administrateur.
2. Crée ou conserve l’application Web Firebase et renseigne `VITE_FIREBASE_API_KEY` et `VITE_FIREBASE_PROJECT_ID` dans la configuration de compilation.
3. Crée ou conserve la base Cloud Firestore par défaut en mode natif. Aucun bucket Storage n’est utilisé. Ne relie pas de compte de facturation et ne passe pas au forfait Blaze.
4. Colle le contenu de `firestore.rules` dans **Firestore > Rules** et publie-le. Les règles autorisent la lecture publique des fiches et photos ; seules les écritures du compte vérifié `do060976@gmail.com` sont permises.
5. Pour un essai local, copie `.env.example` vers `.env.local`. Pour GitHub Pages, ajoute les valeurs dans **Settings > Secrets and variables > Actions > Variables**. Le workflow les transmet au build et vérifie leur présence.
6. Connecte-toi au compte administrateur et synchronise la collection. Fais une sauvegarde JSON avant la première synchronisation de chaque appareil.

## Mode visiteur et partage

Une fois connecté comme administrateur, clique **Partager en visiteur** pour copier un lien public. Les visiteurs peuvent consulter et rechercher les fiches sans compte ; l’application masque les commandes de modification. Les règles Firestore refusent également les écritures provenant des visiteurs.

Tout ce qui est synchronisé dans Firestore devient publiquement lisible, y compris les notes et les photos. Ne synchronise pas d’informations privées. La lecture publique consomme les quotas gratuits Firestore selon le nombre de consultations.

## Données et photos

La collection reste disponible hors ligne dans IndexedDB sur chaque appareil. Les fiches se trouvent dans `objets` et `univers`; les photos synchronisées séparément dans `photos`. La synchronisation est manuelle. Les dates de modification servent à fusionner les fiches et les marqueurs de suppression propagent les suppressions.

Les originaux photo ne quittent pas l’appareil où ils ont été ajoutés. L’application envoie une copie réduite à 1280 pixels maximum et vise moins de 700 Ko par photo. Les appareils synchronisés récupèrent cette version réduite. Les photos impossibles à réduire sous la limite sont signalées et restent intactes localement. Firebase Storage n’est pas utilisé.

Firestore limite un document à 1 MiB. Le forfait Spark inclut 1 GiB de stockage, 50 000 lectures, 20 000 écritures et 20 000 suppressions par jour, ainsi que 10 GiB de transfert sortant par mois. Au-delà des quotas Spark, le service est suspendu pour le reste de la période plutôt que facturé automatiquement. Consulte les [quotas Firestore](https://firebase.google.com/docs/firestore/quotas) et la [tarification Firestore](https://firebase.google.com/docs/firestore/pricing).

## Sauvegarde

Utilise régulièrement **Sauvegarder** pour télécharger une copie JSON. La conversion Firebase ne change pas la version de la base locale IndexedDB.

## Quiz avec sources en ligne

Le quiz peut enrichir les questions avec des faits structurés de Wikidata (créateurs, dates, pays, genre, studio, musique). Il utilise l’identifiant Wikidata déjà renseigné dans une fiche ou cherche un titre correspondant. Chaque question en ligne affiche un lien vers sa source. Les résultats sont mis en cache dans le navigateur ; si la source ne répond pas ou si une fiche n’existe pas, le quiz garde les questions fondées sur la collection et l’encyclopédie locales. Cette consultation est en lecture seule et ne modifie pas Firebase.
