# Repère PC — suivi des prix d’occasion

Petit tableau de bord en français pour comparer et suivre les prix de RAM, cartes mères, GPU et CPU d’occasion.

## Utilisation

Ouvrir `index.html` dans un navigateur. Ajoutez des annonces avec leur prix, leur modèle, leur date d’observation et leur lien. Les données saisies restent dans le stockage local du navigateur (`localStorage`) ; elles ne sont ni envoyées à un serveur ni partagées entre appareils.

Le tableau de bord affiche les annonces saisies, les prix les plus bas et les médianes observées. Les courbes agrègent les prix par modèle et par jour d’observation. Les liens de recherche ouvrent Leboncoin dans un nouvel onglet.

## À propos de la précision

Leboncoin ne fournit pas ici de flux officiel de prix. Le site ne collecte donc pas automatiquement ses annonces et n’invente pas d’historique : les chiffres et les courbes reflètent uniquement les relevés ajoutés par l’utilisateur. Vérifiez l’état, la compatibilité, les frais de livraison et la disponibilité auprès du vendeur avant un achat. Pour comparer des prix plus fiables, relevez plusieurs annonces comparables sur plusieurs jours.

## Lancer en local

Aucune dépendance ni compilation n’est nécessaire : ouvrez simplement `index.html` dans un navigateur moderne.
