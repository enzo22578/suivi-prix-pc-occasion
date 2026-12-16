# Repère PC — suivi des prix d’occasion

Tableau de bord français pour suivre la RAM, les cartes mères, les GPU et les CPU d’occasion. Le site affiche des relevés locaux et peut agréger automatiquement des annonces publiques d’eBay France.

## Mise en ligne

Le dépôt doit être public. Dans **Settings → Pages**, choisissez **GitHub Actions** comme source de déploiement. Le workflow `Deploy site to GitHub Pages` publie ensuite le site à :

`https://enzo22578.github.io/suivi-prix-pc-occasion/`

Le workflow de déploiement se lance à chaque mise à jour de `main`. Si Pages n’est pas encore configuré, le premier déploiement échouera jusqu’à ce que sa source soit réglée sur **GitHub Actions**.

## Activer la collecte eBay

1. Créez des identifiants d’application dans le programme développeur eBay.
2. Dans **Settings → Secrets and variables → Actions**, ajoutez `EBAY_CLIENT_ID` et `EBAY_CLIENT_SECRET`.
3. Lancez **Actions → Collect used-market prices → Run workflow**, ou attendez la collecte quotidienne.

Le collecteur utilise l’API officielle Browse d’eBay France pour relever des annonces d’occasion à prix fixe : kits RAM 32 Go DDR4/DDR5, cartes mères B550/B650, RTX 3060, RX 6700 XT, Ryzen 5 5600 et Core i5-12400F. Il conserve les annonces actives et la médiane quotidienne pendant un an. Les relevés historiques commencent à la première collecte : aucune évolution antérieure n’est inventée.

## Limites des sources et précision

Les prix eBay ne représentent pas tout le marché français. La collecte ne couvre ni les annonces Leboncoin ni les ventes finalisées : Leboncoin ne fournit pas de flux public officiel pour cette application. Un bouton ouvre ses résultats de recherche, mais ces annonces ne sont pas incluses automatiquement dans les courbes. L’état d’une annonce, la livraison et sa disponibilité doivent être vérifiés avant achat.

Les relevés ajoutés manuellement sont enregistrés dans le stockage local du navigateur et ne sont pas partagés entre appareils. Les données eBay publiées sont visibles par tous les visiteurs du site.

## Lancer en local

Le site utilise `fetch` pour lire `data/market.json` : servez le dossier avec un serveur HTTP local, par exemple `python3 -m http.server 8000`, puis ouvrez `http://localhost:8000`. Le collecteur utilise uniquement Node.js (version 20 ou ultérieure) et aucune dépendance externe.
