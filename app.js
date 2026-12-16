"use strict";

const STORAGE_KEY = "repere-pc-offers-v1";
const CATEGORIES = {
  ram: { label: "RAM", color: "#b7ee78" },
  motherboard: { label: "Carte mère", color: "#e5a56b" },
  gpu: { label: "GPU", color: "#88b8ee" },
  cpu: { label: "CPU", color: "#d49be8" }
};
const SERIES_COLORS = [
  "#b7ee78", "#e5a56b", "#88b8ee", "#d49be8", "#ed818d", "#5fcab9",
  "#ecc967", "#8d9af3", "#f39862", "#7ebc8d", "#c68be0", "#71c6e8",
  "#d1a96c", "#e47ba9", "#a4c86c", "#84a5dc"
];
const DAY = 24 * 60 * 60 * 1000;
const money = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 2 });
let offers = loadOffers();
let activeCategory = "all";
let activeCondition = "all";
let rangeDays = 90;
let marketFeed = { status: "loading", message: "", updatedAt: null, listings: [], observations: [] };

const $ = (selector) => document.querySelector(selector);
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[character]);

function loadOffers() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(stored)) return [];
    return stored.filter((offer) => {
      if (!offer || typeof offer.id !== "string" ||
          !Object.hasOwn(CATEGORIES, offer.category) ||
          typeof offer.model !== "string" || !offer.model.trim() ||
          !Number.isFinite(Number(offer.price)) || Number(offer.price) <= 0 ||
          typeof offer.url !== "string" || Number.isNaN(Date.parse(offer.observedAt))) return false;
      try {
        return ["http:", "https:"].includes(new URL(offer.url).protocol);
      } catch {
        return false;
      }
    });
  } catch (error) {
    console.error("Impossible de lire les relevés enregistrés.", error);
    return [];
  }
}

function saveOffers() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(offers));
    return true;
  } catch (error) {
    console.error("Impossible d’enregistrer les relevés.", error);
    $("#form-message").textContent = "Enregistrement impossible : vérifiez l’espace disponible dans votre navigateur.";
    return false;
  }
}

function visibleOffers() {
  const query = $("#model-filter").value.trim().toLocaleLowerCase("fr");
  const cutoff = Date.now() - rangeDays * DAY;
  return offers.filter((offer) => {
    const date = new Date(`${offer.observedAt}T12:00:00`).getTime();
    return (activeCategory === "all" || offer.category === activeCategory) &&
      (!query || offer.model.toLocaleLowerCase("fr").includes(query)) &&
      date >= cutoff && date <= Date.now() + DAY;
  });
}

function median(values) {
  if (!values.length) return null;
  const ordered = [...values].sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
}

function updateMetrics(filtered) {
  const activeListings = visibleMarketListings();
  const marketPrices = activeListings.map((item) => Number(item.price));
  const allPrices = [...filtered.map((offer) => Number(offer.price)), ...marketPrices];
  $("#metric-count").textContent = String(activeListings.length + filtered.length);
  $("#nav-count").textContent = String(offers.length);
  $("#selection-count").textContent = `${filtered.length} annonce${filtered.length > 1 ? "s" : ""}`;
  if (!allPrices.length) {
    $("#metric-lowest").textContent = "—";
    $("#metric-lowest-caption").textContent = "aucune annonce pour cette sélection";
    $("#metric-median").textContent = "—";
    return;
  }
  const lowestPrice = Math.min(...allPrices);
  const lowestMarket = activeListings.find((item) => Number(item.price) === lowestPrice);
  const lowestOffer = filtered.find((offer) => Number(offer.price) === lowestPrice);
  $("#metric-lowest").textContent = money.format(lowestPrice);
  $("#metric-lowest-caption").textContent = lowestMarket
    ? `${lowestMarket.model} · eBay ${lowestMarket.marketCondition === "new" ? "neuf" : "occasion"}`
    : `${lowestOffer.model} · relevé personnel`;
  $("#metric-median").textContent = money.format(median(allPrices));
}

function renderChart(filtered) {
  const svg = $("#price-chart");
  const legend = $("#chart-legend");
  const width = 900;
  const height = 300;
  const margin = { top: 18, right: 16, bottom: 36, left: 56 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const end = Date.now();
  const start = end - rangeDays * DAY;
  const seriesMap = new Map();
  const marketObservations = marketFeed.observations
    .filter((point) =>
      point.date && Object.hasOwn(CATEGORIES, point.category) &&
      Number.isFinite(Number(point.medianPrice)) && Number(point.medianPrice) > 0 &&
      new Date(`${point.date}T12:00:00`).getTime() >= start &&
      new Date(`${point.date}T12:00:00`).getTime() <= end &&
      (activeCategory === "all" || point.category === activeCategory) &&
      (activeCondition === "all" || point.marketCondition === activeCondition) &&
      (!$("#model-filter").value.trim() || point.model.toLocaleLowerCase("fr").includes($("#model-filter").value.trim().toLocaleLowerCase("fr")))
    )
    .map((point) => ({
      category: point.category,
      model: point.model,
      observedAt: point.date,
      price: point.medianPrice,
      marketCondition: point.marketCondition || "used"
    }));
  [...filtered, ...marketObservations].forEach((offer) => {
    const marketCondition = offer.marketCondition || "manual";
    if (activeCondition !== "all" && marketCondition === "manual") return;
    const key = `${offer.category}|${offer.model.trim().toLocaleLowerCase("fr")}|${marketCondition}`;
    if (!seriesMap.has(key)) {
      seriesMap.set(key, { name: offer.model, category: offer.category, marketCondition, days: new Map() });
    }
    const series = seriesMap.get(key);
    const day = offer.observedAt;
    if (!series.days.has(day)) series.days.set(day, []);
    series.days.get(day).push(Number(offer.price));
  });
  const colorByModel = new Map();
  const series = [...seriesMap.values()].map((item) => {
    const modelKey = `${item.category}|${item.name.toLocaleLowerCase("fr")}`;
    if (!colorByModel.has(modelKey)) colorByModel.set(modelKey, SERIES_COLORS[colorByModel.size % SERIES_COLORS.length]);
    return {
      ...item,
      color: colorByModel.get(modelKey),
      points: [...item.days.entries()]
        .map(([date, prices]) => ({ date, value: median(prices) }))
        .sort((a, b) => a.date.localeCompare(b.date))
    };
  });
  const allValues = series.flatMap((item) => item.points.map((point) => point.value));
  const minData = allValues.length ? Math.min(...allValues) : 0;
  const maxData = allValues.length ? Math.max(...allValues) : 100;
  const padding = Math.max((maxData - minData) * 0.14, maxData * 0.08, 5);
  const min = Math.max(0, minData - padding);
  const max = maxData + padding;
  const y = (value) => margin.top + (max - value) / (max - min || 1) * plotHeight;
  const x = (date) => margin.left + (new Date(`${date}T12:00:00`).getTime() - start) / (rangeDays * DAY) * plotWidth;
  const ticks = 4;
  const parts = [];

  for (let index = 0; index <= ticks; index++) {
    const value = min + (max - min) * index / ticks;
    const position = y(value);
    parts.push(`<line x1="${margin.left}" y1="${position}" x2="${width - margin.right}" y2="${position}" stroke="#2b342d" stroke-width="1"/>`);
    parts.push(`<text x="${margin.left - 10}" y="${position + 3}" fill="#829080" text-anchor="end" font-size="10" font-family="DM Mono, monospace">${Math.round(value)} €</text>`);
  }
  for (let index = 0; index <= 4; index++) {
    const date = new Date(start + rangeDays * DAY * index / 4);
    const position = margin.left + plotWidth * index / 4;
    parts.push(`<text x="${position}" y="${height - 9}" fill="#829080" text-anchor="${index === 0 ? "start" : index === 4 ? "end" : "middle"}" font-size="9" font-family="DM Mono, monospace">${date.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" })}</text>`);
  }
  if (series.length) {
    series.forEach((item) => {
      const color = item.color;
      const coordinates = item.points.map((point) => `${x(point.date)},${y(point.value)}`);
      const dash = item.marketCondition === "used" ? ' stroke-dasharray="5 4"' : "";
      if (coordinates.length > 1) {
        parts.push(`<polyline points="${coordinates.join(" ")}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity=".85"${dash}/>`);
      }
      item.points.forEach((point) => {
        const cx = x(point.date);
        const cy = y(point.value);
        const conditionLabel = item.marketCondition === "new" ? "neuf" : item.marketCondition === "used" ? "occasion" : "relevé";
        const title = `${item.name} · ${conditionLabel} · ${money.format(point.value)} · ${point.date}`;
        parts.push(`<circle cx="${cx}" cy="${cy}" r="4" fill="${color}" stroke="#171d18" stroke-width="2"><title>${escapeHtml(title)}</title></circle>`);
      });
    });
  }
  svg.innerHTML = parts.join("");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("aria-label", series.length
    ? `Prix observés sur ${rangeDays} jours pour ${series.length} modèle${series.length > 1 ? "s" : ""}.`
    : "Aucun historique disponible pour cette sélection et cette période.");
  legend.innerHTML = series.map((item) => {
    const conditionLabel = item.marketCondition === "new" ? "neuf" : item.marketCondition === "used" ? "occasion" : "relevé";
    const lineStyle = item.marketCondition === "used" ? "dashed" : "solid";
    return `<span class="legend-item"><span class="legend-swatch ${lineStyle}" style="border-color:${item.color}"></span>${escapeHtml(item.name)} · ${conditionLabel}</span>`;
  }).join("");
  if (!series.length) {
    parts.push(`<text x="${width / 2}" y="${height / 2}" fill="#829080" text-anchor="middle" font-size="12" font-family="DM Sans, sans-serif">L’historique apparaîtra après les premiers relevés quotidiens.</text>`);
    svg.innerHTML = parts.join("");
  }
}

function renderOffers(filtered) {
  const query = $("#offer-search").value.trim().toLocaleLowerCase("fr");
  const list = filtered
    .filter((offer) => !query || `${offer.model} ${CATEGORIES[offer.category].label}`.toLocaleLowerCase("fr").includes(query))
    .sort((a, b) => Number(a.price) - Number(b.price));
  $("#offer-list").innerHTML = list.map((offer) => `
    <div class="offer-row">
      <div class="offer-info">
        <div class="offer-title">${escapeHtml(offer.model)}</div>
        <div class="offer-meta"><span class="category-tag">${escapeHtml(CATEGORIES[offer.category].label)}</span><span>·</span><span>${escapeHtml(offer.condition)}</span><span>·</span><span>${new Date(`${offer.observedAt}T12:00:00`).toLocaleDateString("fr-FR")}</span></div>
      </div>
      <div class="offer-price">${money.format(Number(offer.price))}</div>
      <div class="offer-actions">
        <a class="offer-open" href="${escapeHtml(offer.url)}" target="_blank" rel="noreferrer" aria-label="Ouvrir l’annonce ${escapeHtml(offer.model)}">↗</a>
        <button class="offer-delete" type="button" data-delete="${escapeHtml(offer.id)}" aria-label="Supprimer l’annonce ${escapeHtml(offer.model)}">×</button>
      </div>
    </div>`).join("");
  $("#empty-state").hidden = list.length > 0;
  $("#offer-list").hidden = list.length === 0;
  $("#clear-button").hidden = offers.length === 0;
}

function renderMarket() {
  const updated = marketFeed.updatedAt && !Number.isNaN(Date.parse(marketFeed.updatedAt))
    ? new Date(marketFeed.updatedAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })
    : null;
  $("#market-updated").textContent = updated ? `Relevé : ${updated}` : "Pas encore de relevé";
  if (marketFeed.status === "live") {
    $("#market-status").textContent = `${marketFeed.message || "Annonces publiques récupérées via l’API officielle eBay."} Ces résultats ne représentent pas tout le marché et peuvent expirer.`;
  } else if (marketFeed.status === "needs_credentials") {
    $("#market-status").textContent = "Relevé automatique quotidien du neuf et de l’occasion prêt : ajoutez une seule fois les clés API eBay officielles (EBAY_CLIENT_ID et EBAY_CLIENT_SECRET) aux secrets GitHub Actions. Leboncoin ne propose pas de flux public officiel.";
  } else if (marketFeed.status === "error") {
    $("#market-status").textContent = marketFeed.message || "La dernière collecte automatique a échoué ; les données précédentes restent affichées.";
  } else if (marketFeed.status === "loading") {
    $("#market-status").textContent = "Chargement des données publiques…";
  } else {
    $("#market-status").textContent = marketFeed.message || "Le fichier des données du marché n’est pas disponible.";
  }
  const query = $("#model-filter").value.trim().toLocaleLowerCase("fr");
  const listings = visibleMarketListings().slice(0, 8);
  $("#market-listings").innerHTML = listings.map((item) => {
    const shipping = item.shipping !== null && item.shipping !== undefined && Number.isFinite(Number(item.shipping))
      ? ` · livraison ${money.format(Number(item.shipping))}`
      : "";
    return `<article class="market-listing">
      <div class="market-listing-info">
        <div class="market-listing-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</div>
        <div class="market-listing-meta">${escapeHtml(CATEGORIES[item.category].label)} · ${escapeHtml(item.model)} · ${item.marketCondition === "new" ? "Neuf" : "Occasion"}${shipping}</div>
      </div>
      <span class="market-listing-price">${money.format(Number(item.price))}</span>
      <a class="market-listing-link" href="${escapeHtml(item.url)}" target="_blank" rel="noreferrer" aria-label="Ouvrir cette annonce eBay">↗</a>
    </article>`;
  }).join("");
}

function visibleMarketListings() {
  const query = $("#model-filter").value.trim().toLocaleLowerCase("fr");
  return marketFeed.listings
    .filter((item) =>
      Object.hasOwn(CATEGORIES, item.category) &&
      Number.isFinite(Number(item.price)) && Number(item.price) > 0 &&
      (!query || `${item.model} ${item.title}`.toLocaleLowerCase("fr").includes(query)) &&
      (activeCategory === "all" || item.category === activeCategory) &&
      (activeCondition === "all" || item.marketCondition === activeCondition) &&
      /^https?:$/.test(new URL(item.url).protocol)
    )
    .sort((a, b) => Number(a.price) + Number(a.shipping || 0) - Number(b.price) - Number(b.shipping || 0));
}

function updateSearchLink() {
  const query = $("#model-filter").value.trim() ||
    (activeCategory === "all" ? "composant PC occasion" : `${CATEGORIES[activeCategory].label} occasion`);
  $("#search-link").href = `https://www.leboncoin.fr/recherche?text=${encodeURIComponent(query)}`;
  $("#ebay-search-link").href = `https://www.ebay.fr/sch/i.html?_nkw=${encodeURIComponent(query)}`;
}

function render() {
  const filtered = visibleOffers();
  updateMetrics(filtered);
  renderChart(filtered);
  renderOffers(filtered);
  renderMarket();
  updateSearchLink();
}

async function loadMarketFeed() {
  try {
    const response = await fetch("data/market.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const safeUrl = (value) => {
      try {
        return ["http:", "https:"].includes(new URL(value).protocol);
      } catch {
        return false;
      }
    };
    marketFeed = {
      status: ["live", "needs_credentials", "error"].includes(data.status) ? data.status : "unavailable",
      message: typeof data.message === "string" ? data.message : "",
      updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : null,
      listings: Array.isArray(data.listings) ? data.listings.filter((item) =>
        item && Object.hasOwn(CATEGORIES, item.category) && typeof item.model === "string" &&
        typeof item.title === "string" && Number.isFinite(Number(item.price)) &&
        Number(item.price) > 0 && typeof item.url === "string" && safeUrl(item.url)
      ).map((item) => ({ ...item, marketCondition: item.marketCondition === "new" ? "new" : "used" })) : [],
      observations: Array.isArray(data.observations) ? data.observations.filter((point) =>
        point && Object.hasOwn(CATEGORIES, point.category) && typeof point.model === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(point.date) &&
        Number.isFinite(Number(point.medianPrice)) && Number(point.medianPrice) > 0
      ).map((point) => ({ ...point, marketCondition: point.marketCondition === "new" ? "new" : "used" })) : []
    };
  } catch (error) {
    marketFeed = {
      status: "unavailable",
      message: `Impossible de charger le relevé automatique (${error.message}).`,
      updatedAt: null,
      listings: [],
      observations: []
    };
  }
  render();
}

$("#offer-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const url = new URL($("#url").value.trim());
  if (!["http:", "https:"].includes(url.protocol)) {
    $("#form-message").textContent = "Le lien doit commencer par https:// ou http://.";
    return;
  }
  const offer = {
    id: globalThis.crypto?.randomUUID
      ? globalThis.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    category: $("#category").value,
    model: $("#model").value.trim(),
    price: Number($("#price").value),
    condition: $("#condition").value,
    url: url.href,
    observedAt: $("#observed-at").value
  };
  if (!Number.isFinite(offer.price) || offer.price <= 0 || !offer.model) {
    $("#form-message").textContent = "Saisissez un modèle et un prix supérieur à zéro.";
    return;
  }
  offers.push(offer);
  if (!saveOffers()) {
    offers.pop();
    return;
  }
  $("#form-message").textContent = "Relevé enregistré sur cet appareil.";
  $("#model").value = "";
  $("#price").value = "";
  $("#url").value = "";
  render();
});

$("#offer-list").addEventListener("click", (event) => {
  const button = event.target.closest("[data-delete]");
  if (!button) return;
  offers = offers.filter((offer) => offer.id !== button.dataset.delete);
  saveOffers();
  render();
});

$("#category-filters").addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  activeCategory = button.dataset.category;
  $("#category-filters").querySelectorAll("button").forEach((item) => item.classList.toggle("selected", item === button));
  render();
});

$("#condition-filters").addEventListener("click", (event) => {
  const button = event.target.closest("[data-condition]");
  if (!button) return;
  activeCondition = button.dataset.condition;
  $("#condition-filters").querySelectorAll("button").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
  render();
});

document.querySelector(".range-switch").addEventListener("click", (event) => {
  const button = event.target.closest("[data-range]");
  if (!button) return;
  rangeDays = Number(button.dataset.range);
  document.querySelectorAll(".range-switch button").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
  render();
});

$("#model-filter").addEventListener("input", render);
$("#offer-search").addEventListener("input", render);
$("#notice-dismiss").addEventListener("click", () => $(".notice").remove());
$("#empty-add-button").addEventListener("click", () => $("#category").focus());

$("#clear-button").addEventListener("click", () => {
  if (!offers.length || !window.confirm("Supprimer tous les relevés enregistrés sur cet appareil ?")) return;
  offers = [];
  if (saveOffers()) render();
});

$("#export-button").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), offers }, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `repere-pc-releves-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 0);
});

const localToday = new Date();
localToday.setMinutes(localToday.getMinutes() - localToday.getTimezoneOffset());
$("#observed-at").value = localToday.toISOString().slice(0, 10);
render();
loadMarketFeed();
setInterval(loadMarketFeed, 60 * 60 * 1000);
