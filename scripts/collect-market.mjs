import { readFile, writeFile } from "node:fs/promises";

const DATA_FILE = new URL("../data/market.json", import.meta.url);
const MAX_HISTORY_DAYS = 730;
const SEARCHES = [
  { category: "ram", model: "32 Go DDR4", query: "32GB DDR4 desktop RAM kit" },
  { category: "ram", model: "32 Go DDR5", query: "32GB DDR5 desktop RAM kit" },
  { category: "motherboard", model: "B550 AM4 DDR4", query: "B550 AM4 motherboard" },
  { category: "motherboard", model: "B650 AM5 DDR5", query: "B650 AM5 motherboard" },
  { category: "gpu", model: "GeForce RTX 3060", query: "GeForce RTX 3060" },
  { category: "gpu", model: "GeForce RTX 4060", query: "GeForce RTX 4060" },
  { category: "gpu", model: "GeForce RTX 4070", query: "GeForce RTX 4070" },
  { category: "gpu", model: "Radeon RX 6600", query: "Radeon RX 6600" },
  { category: "gpu", model: "Radeon RX 6700 XT", query: "Radeon RX 6700 XT" },
  { category: "gpu", model: "Radeon RX 7800 XT", query: "Radeon RX 7800 XT" },
  { category: "cpu", model: "Ryzen 5 5600", query: "AMD Ryzen 5 5600" },
  { category: "cpu", model: "Ryzen 7 5700X3D", query: "AMD Ryzen 7 5700X3D" },
  { category: "cpu", model: "Ryzen 5 7600", query: "AMD Ryzen 5 7600" },
  { category: "cpu", model: "Ryzen 7 7800X3D", query: "AMD Ryzen 7 7800X3D" },
  { category: "cpu", model: "Core i5-12400F", query: "Intel Core i5 12400F" },
  { category: "cpu", model: "Core i5-14600KF", query: "Intel Core i5 14600KF" }
];
const CONDITIONS = [
  { key: "used", ebayFilter: "USED", label: "Occasion" },
  { key: "new", ebayFilter: "NEW", label: "Neuf" }
];

const today = new Date().toISOString().slice(0, 10);
const current = JSON.parse(await readFile(DATA_FILE, "utf8"));

if (!process.env.EBAY_CLIENT_ID || !process.env.EBAY_CLIENT_SECRET) {
  current.status = "needs_credentials";
  current.message = "Ajoutez EBAY_CLIENT_ID et EBAY_CLIENT_SECRET dans Settings > Secrets and variables > Actions.";
  await writeFile(DATA_FILE, `${JSON.stringify(current, null, 2)}\n`);
  console.log("eBay collection skipped: API credentials are not configured.");
  process.exit(0);
}

async function getAccessToken() {
  const credentials = Buffer.from(`${process.env.EBAY_CLIENT_ID}:${process.env.EBAY_CLIENT_SECRET}`).toString("base64");
  const response = await fetch("https://api.ebay.com/identity/v1/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      scope: "https://api.ebay.com/oauth/api_scope"
    })
  });
  if (!response.ok) throw new Error(`eBay token request failed: HTTP ${response.status}`);
  const body = await response.json();
  if (typeof body.access_token !== "string") throw new Error("eBay token response did not contain an access token.");
  return body.access_token;
}

async function fetchListings(accessToken, search, condition) {
  const url = new URL("https://api.ebay.com/buy/browse/v1/item_summary/search");
  url.searchParams.set("q", search.query);
  url.searchParams.set("limit", "50");
  url.searchParams.set("filter", `buyingOptions:{FIXED_PRICE},itemLocationCountry:FR,conditions:{${condition.ebayFilter}}`);
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "X-EBAY-C-MARKETPLACE-ID": "EBAY_FR",
      "X-EBAY-C-ENDUSERCTX": "contextualLocation=country=FR"
    }
  });
  if (!response.ok) throw new Error(`eBay search for "${search.model}" failed: HTTP ${response.status}`);
  const body = await response.json();
  return (body.itemSummaries || [])
    .filter((item) => item.title && item.itemWebUrl && item.price?.currency === "EUR" && Number(item.price.value) > 0)
    .map((item) => {
      const shippingOption = item.shippingOptions?.find((option) => option.shippingCost?.currency === "EUR");
      return {
        category: search.category,
        model: search.model,
        marketCondition: condition.key,
        title: item.title,
        price: Number(item.price.value),
        shipping: shippingOption ? Number(shippingOption.shippingCost.value) : null,
        condition: item.condition || "État non précisé",
        url: item.itemWebUrl,
        observedAt: today
      };
    });
}

function median(values) {
  const ordered = [...values].sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
}

const listings = [];
const observations = [...(current.observations || [])];

try {
  const accessToken = await getAccessToken();
  for (const search of SEARCHES) {
    for (const condition of CONDITIONS) {
      const results = await fetchListings(accessToken, search, condition);
      listings.push(...results);
      const prices = results.map((item) => item.price);
      if (prices.length) {
        const prior = observations.find((point) =>
          point.date === today && point.category === search.category &&
          point.model === search.model && point.marketCondition === condition.key
        );
        const point = {
          date: today,
          category: search.category,
          model: search.model,
          marketCondition: condition.key,
          medianPrice: median(prices),
          listingCount: prices.length
        };
        if (prior) Object.assign(prior, point);
        else observations.push(point);
      }
    }
  }

  const cutoff = new Date(Date.now() - MAX_HISTORY_DAYS * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  current.status = "live";
  current.message = "Relevé quotidien des annonces publiques neuves et d’occasion sur eBay France (API Browse officielle). Les courbes conservent jusqu’à deux ans de données collectées.";
  current.updatedAt = new Date().toISOString();
  current.listings = listings;
  current.observations = observations
    .filter((point) => point.date >= cutoff)
    .sort((a, b) => a.date.localeCompare(b.date) || a.category.localeCompare(b.category) || a.model.localeCompare(b.model));

  await writeFile(DATA_FILE, `${JSON.stringify(current, null, 2)}\n`);
  console.log(`Collected ${listings.length} current eBay listings and ${current.observations.length} daily observations.`);
} catch (error) {
  current.status = "error";
  current.message = `Échec de la collecte eBay : ${error.message}. Les derniers relevés réussis sont conservés.`;
  await writeFile(DATA_FILE, `${JSON.stringify(current, null, 2)}\n`);
  throw error;
}
