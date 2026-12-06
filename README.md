# Geekothèque

Application de collection personnelle avec stockage local et synchronisation manuelle entre appareils via Firebase Authentication et Cloud Firestore.

## Configuration Firebase (offre Spark)

1. Dans Firebase Console, active **Authentication > Sign-in method > Email/Password**. L’application demande une vérification d’adresse avant d’autoriser la synchronisation.
2. Crée une application Web dans les paramètres du projet et récupère la **clé Web API** et l’**ID du projet**.
3. Crée ou conserve la base Cloud Firestore par défaut en mode natif. Aucun bucket Storage n’est utilisé. Ne relie pas de compte de facturation et ne passe pas au forfait Blaze.
4. Dans **Firestore > Rules**, colle le contenu de `firestore.rules`, vérifie l’adresse `do060976@gmail.com`, puis publie les règles. Les règles décrites précédemment au niveau du seul chemin `/documents` ne couvraient pas les documents des collections ; il faut ces règles explicites pour `objets`, `univers` et `photos`. Les lectures et écritures restent refusées à tous les autres comptes.
5. Pour un essai local, copie `.env.example` vers `.env.local` et renseigne `VITE_FIREBASE_API_KEY` et `VITE_FIREBASE_PROJECT_ID`.
6. Dans GitHub, ajoute ces deux mêmes valeurs dans **Settings > Secrets and variables > Actions > Variables**. Le workflow les injecte au moment de la compilation. La clé Web API est une configuration client publique ; aucune clé de compte de service ne doit apparaître dans l’application.
7. Lance l’application, crée le compte Firebase `do060976@gmail.com` si nécessaire, confirme le lien reçu par e-mail, puis connecte-toi sur chaque appareil et lance **Synchroniser maintenant**. Fais une sauvegarde JSON depuis chaque appareil avant la toute première fusion.

## Données et photos

La collection reste disponible hors ligne dans IndexedDB sur chaque appareil. Les fiches sont stockées dans `objets` et `univers`; les photos synchronisées séparément dans `photos`. La synchronisation est manuelle. Les fiches utilisent leur date de modification pour fusionner les changements et des marqueurs de suppression pour propager les suppressions.

Les originaux photo ne quittent pas l’appareil où ils ont été ajoutés. Pour la synchronisation, l’application réduit une copie à 1280 pixels maximum et vise moins de 700 Ko par photo. Les appareils synchronisés récupèrent cette version réduite. Les photos impossibles à réduire sous la limite sont signalées et restent intactes localement. Firebase Storage n’est pas utilisé.

Firestore limite un document à 1 MiB. Le forfait Spark inclut une base gratuite avec 1 GiB stocké, 50 000 lectures, 20 000 écritures et 20 000 suppressions par jour, ainsi que 10 GiB de transfert sortant par mois. Au-delà des quotas Spark, le service est suspendu pour le reste de la période plutôt que facturé automatiquement ; l’application reste locale jusqu’à la reprise. Ces quotas sont partagés avec les autres usages du même projet. Consulte la page officielle des [quotas Firestore](https://firebase.google.com/docs/firestore/quotas) et de la [tarification Firestore](https://firebase.google.com/docs/firestore/pricing).

## Sauvegarde

Utilise régulièrement **Sauvegarder** pour télécharger une copie JSON. Une modification de schéma IndexedDB peut affecter les données locales ; ce projet ne change pas la version de la base locale lors de la conversion Firebase.
