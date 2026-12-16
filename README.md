# Repère PC — suivi des prix d’occasion

Tableau de bord français pour suivre la RAM, les cartes mères, les GPU et les CPU neufs et d’occasion. Le site affiche des relevés locaux et agrège automatiquement des annonces publiques d’eBay France.

## Mise en ligne

Le dépôt doit être public. Le workflow `Deploy site to GitHub Pages` tente d’activer Pages automatiquement et publie le site à :

`https://enzo22578.github.io/suivi-prix-pc-occasion/`

Le workflow se lance à chaque mise à jour de `main`. Si l’activation automatique est refusée, choisissez **GitHub Actions** comme source dans **Settings → Pages**, puis relancez le workflow.

## Activer la collecte eBay

1. Créez une application et ses identifiants dans le programme développeur eBay.
2. Dans **Settings → Secrets and variables → Actions**, ajoutez une seule fois `EBAY_CLIENT_ID` et `EBAY_CLIENT_SECRET`.
3. Lancez **Actions → Collect new and used market prices → Run workflow** une première fois ; les collectes suivantes et leur publication sur le site sont automatiques, tous les jours.

Le collecteur utilise l’API officielle Browse d’eBay France pour relever des annonces neuves et d’occasion à prix fixe : kits RAM 32 Go DDR4/DDR5, cartes mères B550/B650, plusieurs GPU GeForce/Radeon et CPU Ryzen/Core. Le site compare les annonces actives, les médianes quotidiennes, et permet de filtrer neuf/occasion et de consulter les courbes sur 30 jours, 90 jours, 1 an ou 2 ans. Les relevés sont conservés jusqu’à 730 jours.

L’historique de deux ans se constitue à partir du premier relevé automatique. L’API ne fournit pas les prix passés des annonces actives : il est impossible de remonter dans le temps avant l’activation ou de remplir cette période avec des chiffres réels. Une clé développeur eBay doit être créée et ajoutée une fois ; aucune collecte eBay n’est possible sans cette autorisation.

## Limites des sources

Les prix eBay ne représentent pas tout le marché français. La collecte ne couvre ni les annonces Leboncoin ni les ventes finalisées : Leboncoin ne fournit pas de flux public officiel pour cette application. Un bouton ouvre ses résultats de recherche, mais ces annonces ne sont pas incluses automatiquement dans les courbes. L’état, les frais de livraison et la disponibilité doivent être vérifiés avant achat.

Les relevés ajoutés manuellement sont enregistrés dans le stockage local du navigateur et ne sont pas partagés entre appareils. Les données eBay publiées sont visibles par tous les visiteurs du site.

## Lancer en local

Le site utilise `fetch` pour lire `data/market.json` : servez le dossier avec un serveur HTTP local, par exemple `python3 -m http.server 8000`, puis ouvrez `http://localhost:8000`. Le collecteur utilise uniquement Node.js (version 24 ou ultérieure) et aucune dépendance externe.
