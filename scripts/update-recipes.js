#!/usr/bin/env node
// Weekly recipe updater. Run by .github/workflows/update-recipes.yml (or `npm run update-recipes`).
//
// Finds new recipes from BBC Good Food, olive magazine, The Happy Foodie, Waitrose, Ocado, The Guardian
// (including Yotam Ottolenghi's column) and ottolenghi.co.uk (all free to read, no account or API key
// needed). Recipes are found on listing pages, RSS feeds and the sites' own sitemaps. It reads their
// schema.org Recipe data (or the article text for Guardian pieces), and appends them to data/recipes.json with
// nutrition per serving. Publisher nutrition is used when the page has it; otherwise it is
// estimated from the ingredients.
//
// Every recipe is sorted into breakfast / lunch / dinner, vegan / veggie / fish / meat and a cuisine
// (lib/classify.js). Only proper meals with a working photo and nutrition are kept: desserts, drinks,
// baking, sauces and anything without a picture are skipped.
//
// Only titles, ingredient lists, timings, nutrition, a short description and links are stored.
// The method stays on the publisher's site and the app links to it.
//
// Options:  --offline   fetch nothing; just re-sort and re-check the recipes already in the library
// Env:      MAX_NEW_PER_SOURCE (default 15), MAX_LIBRARY (default 800)

import { readFile, writeFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { estimateNutrition, fromSchemaNutrition, matchEntry, parseIngredient, slug } from "../lib/ingredients.js";
import { classify } from "../lib/classify.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "data", "recipes.json");
const OFFLINE = process.argv.includes("--offline");
const MAX_NEW = +(process.env.MAX_NEW_PER_SOURCE || 15);
const MAX_LIBRARY = +(process.env.MAX_LIBRARY || 800);
const UA = "Mozilla/5.0 (compatible; MealMatchRecipeBot/1.0; personal meal planner, weekly)";
const TODAY = new Date().toISOString().slice(0, 10);

// Listings can carry hints: which meal or cuisine the page is about. The recipe's own data still decides,
// the hint just tips the balance (e.g. a frittata found on a breakfast page counts as breakfast).
const bbc = (slug, hint = {}) => [`https://www.bbcgoodfood.com/recipes/collection/${slug}`, hint];
const SOURCES = [
  {
    name: "BBC Good Food", prefix: "bbc",
    listings: [
      bbc("healthy-dinner-recipes", { meal: "dinner" }), bbc("easy-dinner-recipes", { meal: "dinner" }), bbc("quick-and-healthy-recipes"),
      bbc("family-meal-recipes", { meal: "dinner" }), bbc("vegetarian-dinner-recipes", { meal: "dinner" }), bbc("cheap-eat-recipes", { meal: "dinner" }),
      bbc("breakfast-recipes", { meal: "breakfast" }), bbc("healthy-breakfast-recipes", { meal: "breakfast" }), bbc("brunch-recipes", { meal: "breakfast" }),
      bbc("lunch-recipes", { meal: "lunch" }), bbc("healthy-lunch-recipes", { meal: "lunch" }),
      bbc("soup-recipes", { meal: "lunch" }), bbc("salad-recipes", { meal: "lunch" }),
      bbc("vegan-recipes"), bbc("vegan-dinner-recipes", { meal: "dinner" }), bbc("fish-recipes"), bbc("healthy-fish-recipes"),
      bbc("italian-recipes", { cuisineHint: "Italian" }), bbc("mediterranean-recipes", { cuisineHint: "Mediterranean" }), bbc("greek-recipes", { cuisineHint: "Greek" }),
      bbc("spanish-recipes", { cuisineHint: "Spanish" }), bbc("french-recipes", { cuisineHint: "French" }), bbc("middle-eastern-recipes", { cuisineHint: "Middle Eastern" }),
      bbc("moroccan-recipes", { cuisineHint: "North African" }), bbc("indian-recipes", { cuisineHint: "Indian" }), bbc("chinese-recipes", { cuisineHint: "Chinese" }),
      bbc("japanese-recipes", { cuisineHint: "Japanese" }), bbc("korean-recipes", { cuisineHint: "Korean" }), bbc("thai-recipes", { cuisineHint: "Thai" }),
      bbc("vietnamese-recipes", { cuisineHint: "Vietnamese" }), bbc("mexican-recipes", { cuisineHint: "Mexican" }), bbc("american-recipes", { cuisineHint: "American" }),
      bbc("british-recipes", { cuisineHint: "British" }), bbc("caribbean-recipes", { cuisineHint: "Caribbean" }),
    ],
    link: /^https:\/\/www\.bbcgoodfood\.com\/recipes\/(?!collection\/|category\/)[a-z0-9-]+\/?$/,
  },
  {
    // Same publisher as BBC Good Food, so the same kind of recipe data.
    name: "olive", prefix: "olive", home: "https://www.olivemagazine.com/recipes/",
    listings: [
      ["https://www.olivemagazine.com/recipes/", {}],
      // Most collection addresses differ from BBC Good Food's; these three exist. The sitemap finds the rest.
      ["https://www.olivemagazine.com/recipes/collection/best-ever-vegan-recipes/", {}],
      ["https://www.olivemagazine.com/recipes/collection/brunch-recipes/", { meal: "breakfast" }],
      ["https://www.olivemagazine.com/recipes/collection/lunch-recipes/", { meal: "lunch" }],
    ],
    sitemapMatch: /recipe/i,
    link: /^https:\/\/www\.olivemagazine\.com\/recipes\/(?!collection\/|recipe-collection\/)[a-z0-9-]+\/[a-z0-9-]+\/?$/,
  },
  {
    name: "The Happy Foodie", prefix: "happyfoodie", home: "https://thehappyfoodie.co.uk/recipes/",
    listings: [
      ["https://thehappyfoodie.co.uk/recipes/", {}],
    ],
    sitemapMatch: /recipe/i,
    link: /^https:\/\/thehappyfoodie\.co\.uk\/recipes\/[a-z0-9-]+\/?$/,
  },
  {
    name: "Waitrose", prefix: "waitrose", home: "https://www.waitrose.com/ecom/recipes",
    listings: [["https://www.waitrose.com/ecom/recipes", {}]],
    sitemapMatch: /recipe/i,
    link: /^https:\/\/www\.waitrose\.com\/ecom\/recipes\/(?!collections?\/|search|tag\/)[a-z0-9-]+\/?$/,
  },
  {
    name: "Ocado", prefix: "ocado", home: "https://www.ocado.com/recipes",
    listings: [["https://www.ocado.com/recipes", {}]],
    sitemapMatch: /recipe/i,
    // Ocado recipe addresses have been /recipes/<slug>/<id> and /webshop/recipes/<slug>/<id>.
    link: /^https:\/\/www\.ocado\.com\/(?:webshop\/)?recipes?\/(?!search|collections?\/|category\/)[a-z0-9-]+(?:\/[a-z0-9-]+)?\/?$/,
  },
  {
    name: "The Guardian", prefix: "guardian",
    feeds: [
      ["https://www.theguardian.com/profile/yotamottolenghi/rss", {}],
      ["https://www.theguardian.com/tone/recipes/rss", {}],
      ["https://www.theguardian.com/food/series/the-new-vegan/rss", {}],
      ["https://www.theguardian.com/food/series/quick-and-easy/rss", {}],
      ["https://www.theguardian.com/food/series/a-kitchen-in-rome/rss", { cuisineHint: "Italian" }],
      ["https://www.theguardian.com/food/series/thomasina-miers-recipes/rss", {}],
    ],
    link: /^https:\/\/www\.theguardian\.com\/(food|lifeandstyle)\/\d{4}\/[a-z]{3}\/\d{2}\/[a-z0-9-]+$/,
  },
  {
    name: "Ottolenghi", prefix: "ottolenghi",
    listings: [["https://ottolenghi.co.uk/recipes", {}], ["https://ottolenghi.co.uk/pages/recipes", {}]],
    feeds: [["https://ottolenghi.co.uk/blogs/recipes.atom", {}]],
    // The shop has moved between plain /recipes/... pages and Shopify-style /blogs/recipes/... ones.
    link: /^https:\/\/(www\.)?ottolenghi\.co\.uk\/(?:blogs\/)?(?:pages\/)?recipes?\/[a-z0-9-]+\/?$/,
  },
];

// ---------- helpers ----------

const sleep = ms => new Promise(r => setTimeout(r, ms));
const robotsCache = new Map();

async function fetchText(url, opts) { return (await fetchPage(url, opts)).text; }

// Returns the page text and the address it ended up at after redirects (for resolving relative links).
async function fetchPage(url, { accept = "text/html,application/xhtml+xml", skipRobots = false } = {}) {
  if (!skipRobots && !(await allowedByRobots(url))) throw new Error("disallowed by robots.txt");
  await sleep(1200); // be polite
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: accept, "Accept-Language": "en-GB,en;q=0.9" }, signal: ctrl.signal, redirect: "follow" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { text: await res.text(), url: res.url || url };
  } finally { clearTimeout(t); }
}

// Checks a photo actually loads (right status, an image type) before a recipe is allowed in.
async function imageWorks(url) {
  if (!/^https:\/\//.test(url || "")) return false;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "image/avif,image/webp,image/*,*/*;q=0.5", Range: "bytes=0-2047" }, signal: ctrl.signal, redirect: "follow" });
    const ok = (res.ok || res.status === 206) && /^image\//i.test(res.headers.get("content-type") || "");
    try { await res.body?.cancel(); } catch { /* ignore */ }
    return ok;
  } catch { return false; } finally { clearTimeout(t); }
}

// robots.txt: Allow/Disallow for "*" (or us), longest match wins, plus the Sitemap: lines.
async function robotsFor(origin) {
  if (!robotsCache.has(origin)) {
    const rules = [], sitemaps = [];
    try {
      const txt = await fetchText(`${origin}/robots.txt`, { accept: "text/plain", skipRobots: true });
      let applies = false, lastWasAgent = false;
      for (const line of txt.split(/\r?\n/)) {
        const clean = line.replace(/#.*/, "").trim();
        const i = clean.indexOf(":");
        if (i < 0) continue;
        const k = clean.slice(0, i).trim().toLowerCase(), v = clean.slice(i + 1).trim();
        if (k === "user-agent") {
          const match = v === "*" || /mealmatch/i.test(v);
          applies = lastWasAgent ? applies || match : match;
          lastWasAgent = true;
          continue;
        }
        lastWasAgent = false;
        if (k === "sitemap" && v) sitemaps.push(v);
        else if (applies && (k === "disallow" || k === "allow") && v) rules.push({ allow: k === "allow", path: v });
      }
    } catch { /* no robots.txt: allowed */ }
    robotsCache.set(origin, { rules, sitemaps });
  }
  return robotsCache.get(origin);
}

async function allowedByRobots(url) {
  const u = new URL(url);
  const { rules } = await robotsFor(u.origin);
  const path = u.pathname + u.search;
  let best = null;
  for (const r of rules) {
    const re = new RegExp("^" + r.path.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
    if (re.test(path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
  }
  return !best || best.allow;
}

// Recipe URLs from a site's sitemaps (named in robots.txt, or the usual places). Only follows
// sitemap files whose address matches `want` (e.g. /recipe/), so it doesn't read the whole site.
async function sitemapLinks(src) {
  const origin = new URL(src.home).origin;
  const { sitemaps } = await robotsFor(origin);
  const queue = [...new Set([...sitemaps, ...(src.sitemaps || []), `${origin}/sitemap.xml`, `${origin}/sitemap_index.xml`])];
  console.log(`  robots.txt lists ${sitemaps.length} sitemap(s)${sitemaps.length ? `: ${sitemaps.slice(0, 4).join("  ")}` : ""}`);
  const seen = new Set(), out = new Set();
  let reads = 0;
  while (queue.length && reads < 12 && out.size < 3000) {
    const url = queue.shift();
    if (seen.has(url)) continue;
    seen.add(url);
    let xml;
    try { xml = await fetchXml(url); reads++; } catch (e) { console.warn(`    sitemap ${url}: ${e.message}`); continue; }
    const locs = [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?([^<\]]+?)(?:\]\]>)?\s*<\/loc>/g)].map(m => decode(m[1]));
    if (/<sitemapindex/i.test(xml)) {
      // Recipe sitemaps first; skip product, image, news and category sitemaps.
      const kids = locs.filter(l => src.sitemapMatch.test(l));
      console.log(`    ${url}: index of ${locs.length}, ${kids.length} recipe sitemap(s)`);
      queue.unshift(...kids.sort().reverse());
    } else {
      const before = out.size;
      for (const l of locs) { const u = l.replace(/[?#].*$/, ""); if (src.link.test(u)) out.add(u); }
      if (out.size === before && locs.length) console.log(`    ${url}: ${locs.length} pages, none match; e.g. ${locs.slice(0, 3).join("  ")}`);
    }
  }
  return [...out];
}

async function fetchXml(url) {
  if (!(await allowedByRobots(url))) throw new Error("disallowed by robots.txt");
  await sleep(1200);
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 30000);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/xml,text/xml,*/*" }, signal: ctrl.signal, redirect: "follow" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    return (buf[0] === 0x1f && buf[1] === 0x8b ? gunzipSync(buf) : buf).toString("utf8");
  } finally { clearTimeout(t); }
}

function decode(s) {
  return String(s ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"').replace(/&ndash;/g, "–").replace(/&mdash;/g, "—").replace(/&frac12;/g, "½").replace(/&frac14;/g, "¼").replace(/&frac34;/g, "¾")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/\s+/g, " ").trim();
}

function absolute(href, base) { try { return new URL(decode(href), base).href.replace(/[?#].*$/, ""); } catch { return null; } }

function extractLinks(html, base, pattern) {
  const out = [];
  for (const m of html.matchAll(/href="([^"]+)"/g)) {
    const url = absolute(m[1], base);
    if (url && pattern.test(url) && !out.includes(url)) out.push(url);
  }
  return out;
}

function extractFeedLinks(xml, pattern) {
  const out = [];
  const found = [
    ...[...xml.matchAll(/<item>[\s\S]*?<link>([^<]+)<\/link>[\s\S]*?<\/item>/g)].map(m => m[1]),           // RSS
    ...[...xml.matchAll(/<entry>[\s\S]*?<link[^>]*href="([^"]+)"[\s\S]*?<\/entry>/g)].map(m => m[1]),       // Atom
  ];
  for (const raw of found) {
    const url = decode(raw).replace(/[?#].*$/, "");
    if (pattern.test(url) && !out.includes(url)) out.push(url);
  }
  return out;
}

function findRecipeJsonLd(html) {
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data;
    try { data = JSON.parse(m[1].trim()); } catch { continue; }
    const stack = [data];
    while (stack.length) {
      const node = stack.pop();
      if (!node || typeof node !== "object") continue;
      if (Array.isArray(node)) { stack.push(...node); continue; }
      const type = [].concat(node["@type"] || []);
      if (type.includes("Recipe")) return node;
      if (node["@graph"]) stack.push(node["@graph"]);
      if (node.mainEntity) stack.push(node.mainEntity);
    }
  }
  return null;
}

function metaContent(html, prop) {
  const m = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, "i"))
    || html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`, "i"));
  return m ? decode(m[1]) : "";
}

function isoMinutes(d) {
  const m = String(d || "").match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/);
  if (!m) return null;
  const mins = (+m[1] || 0) * 1440 + (+m[2] || 0) * 60 + (+m[3] || 0);
  return mins || null;
}

function servingsFrom(y) {
  for (const v of [].concat(y ?? [])) {
    const m = String(v).match(/(\d+)/);
    if (m && +m[1] > 0 && +m[1] <= 24) return +m[1];
  }
  return null;
}

function imageFrom(img) {
  const first = [].concat(img ?? [])[0];
  if (!first) return "";
  return typeof first === "string" ? first : first.url || first.contentUrl || "";
}

function authorFrom(a) {
  return [].concat(a ?? []).map(x => (typeof x === "string" ? x : x?.name)).filter(Boolean).join(", ");
}

function cleanTags(extra = []) {
  const skip = /^(vegetarian|vegan|veggie|meat|fish|dinner|lunch|breakfast|brunch|main course|mains?|recipes?)$/;
  const tags = new Set(extra.map(t => String(t).toLowerCase().trim()).filter(t => t && t.length < 24 && !skip.test(t)));
  return [...tags].slice(0, 5);
}

// Guardian articles: pick ingredient-looking lines out of the body.
const QTY_START = /^(\d|[½⅓⅔¼¾⅛]|a |an |one |two |three |four |half |juice |zest |small |large |handful|pinch|bunch|thumb)/i;
function ingredientsFromArticle(html) {
  const lines = html
    .replace(/<\/(p|li|h\d)>|<br\s*\/?>/gi, "\n")
    .split("\n").map(decode).filter(Boolean);
  const out = [];
  for (const line of lines) {
    if (line.length > 90 || /[.!?]$/.test(line) || /\. [A-Z]/.test(line)) continue;
    const words = line.split(" ").length;
    if (QTY_START.test(line) || (words <= 6 && matchEntry(line) && /,|to taste|to serve/.test(line))) {
      if (!/^(serves|makes|prep|cook|for the)/i.test(line)) out.push(line);
    }
  }
  return [...new Set(out)];
}

function servingsFromText(html) {
  const m = decode(html).match(/\b(?:serves|feeds|for)\s+(\d{1,2})\b/i);
  return m ? +m[1] : null;
}

// Turns scraped fields into a library entry, or null if it isn't a usable meal.
// Sets `why` on the returned null-ish result for logging.
function finishRecipe(src, r) {
  const ingredients = (r.ingredients || []).map(decode).filter(Boolean).slice(0, 40);
  if (ingredients.length < 4 || !r.title) return reject("too few ingredients");
  if (!r.image) return reject("no picture");
  const title = cleanTitle(r.title);
  const servings = r.servings || 4;
  const publisher = fromSchemaNutrition(r.nutrition);
  const nutrition = publisher || estimateNutrition(ingredients, servings);
  if (!nutrition || !nutrition.kcal) return reject("no nutrition");
  const hints = compactHints(r.hints);
  const description = decode(r.description).slice(0, 280);
  const c = classify({ title, ingredients, description, tags: r.tags }, hints);
  if (c.course !== "main") return reject(`not a meal (${c.course})`);
  return {
    id: `${src.prefix}-${slug(r.urlSlug || title).slice(0, 60)}`,
    title,
    source: src.name,
    author: r.author || "",
    url: r.url,
    image: r.image,
    description,
    servings,
    totalTime: r.totalTime || null,
    ingredients,
    nutrition,
    nutritionSource: publisher ? src.name : "estimated",
    meals: c.meals,
    diet: c.diet,
    cuisine: c.cuisine,
    tags: cleanTags(r.tags),
    hints,
    addedAt: TODAY,
  };
}

// "Easy Pan Bagnat Recipe by Tim Hayward" -> "Easy Pan Bagnat"; "José Pizarro's José Pizarro's Arroz" -> "José Pizarro's Arroz".
function cleanTitle(t) {
  return decode(t)
    .replace(/\s*\|.*$/, "")
    .replace(/\s+[-–—:]?\s*recipes?\b(\s+(by|from|britain's|for)\b.*)?$/i, "")
    .replace(/\s+recipes?\s+(by|from)\s+.*$/i, "")
    .replace(/^(.{3,40}?)\s+\1(?=\s)/, "$1")
    .trim();
}

function reject(why) { rejected.why = why; return null; }
const rejected = { why: "" };

// Keeps just the bits of publisher metadata the classifier uses, so it can be re-run later.
function compactHints(h = {}) {
  const out = {};
  const list = v => [].concat(v ?? []).flatMap(x => String(x).split(",")).map(x => decode(x).trim()).filter(x => x && x.length < 40);
  if (h.category) out.category = list(h.category).slice(0, 4).join(", ");
  if (h.cuisine) out.cuisine = list(h.cuisine).slice(0, 2).join(", ");
  if (h.keywords) out.keywords = list(h.keywords).slice(0, 8).join(", ");
  if (h.meal) out.meal = h.meal;
  if (h.cuisineHint) out.cuisineHint = h.cuisineHint;
  return Object.keys(out).length ? out : undefined;
}

async function recipeFromPage(src, url, hint = {}) {
  const html = await fetchText(url);
  const ld = findRecipeJsonLd(html);
  if (ld) {
    return finishRecipe(src, {
      hints: { ...hint, category: ld.recipeCategory, cuisine: ld.recipeCuisine, keywords: ld.keywords },
      url, urlSlug: urlSlug(url),
      title: ld.name, description: ld.description || metaContent(html, "og:description"),
      image: imageFrom(ld.image) || metaContent(html, "og:image"),
      servings: servingsFrom(ld.recipeYield), totalTime: isoMinutes(ld.totalTime) || (isoMinutes(ld.prepTime) || 0) + (isoMinutes(ld.cookTime) || 0) || null,
      ingredients: ld.recipeIngredient || ld.ingredients || [], nutrition: ld.nutrition, author: authorFrom(ld.author),
      tags: typeof ld.keywords === "string" ? ld.keywords.split(",").slice(0, 5) : [].concat(ld.keywords || []).slice(0, 5),
    });
  }
  // No structured data: fall back to reading the article text.
  const body = (html.match(/<article[\s\S]*?<\/article>/i) || [html])[0];
  return finishRecipe(src, {
    hints: { ...hint, keywords: metaContent(html, "keywords") },
    url, urlSlug: urlSlug(url),
    title: metaContent(html, "og:title") || decode((html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1]),
    description: metaContent(html, "og:description"), image: metaContent(html, "og:image"),
    servings: servingsFromText(body), ingredients: ingredientsFromArticle(body), author: metaContent(html, "author"),
  });
}

async function collectFrom(src, known) {
  const found = [];
  // One queue per listing/feed, then take from each in turn so breakfast, lunch and every cuisine get a look in.
  const queues = [];
  const seen = new Set();
  const addQueue = (urls, hint, label) => {
    const fresh = urls.filter(u => !known.has(u) && !seen.has(u));
    fresh.forEach(u => seen.add(u));
    console.log(`  ${label}: ${urls.length} links, ${fresh.length} new`);
    if (fresh.length) queues.push({ hint, urls: fresh });
  };
  for (const [feed, hint] of src.feeds || []) {
    try { addQueue(extractFeedLinks(await fetchText(feed, { accept: "application/rss+xml,application/atom+xml,text/xml" }), src.link), hint, feed); }
    catch (e) { console.warn(`  ${feed}: ${e.message}`); }
  }
  for (const [page, hint] of src.listings || []) {
    try {
      const { text, url } = await fetchPage(page);
      const links = extractLinks(text, url, src.link);
      addQueue(links, hint, page);
      // When a page yields nothing, show what recipe-ish links it does have so the pattern can be fixed.
      if (!links.length) {
        const sample = [...new Set([...text.matchAll(/href="([^"]*recipe[^"]*)"/gi)].map(m => absolute(m[1], url)).filter(Boolean))].slice(0, 5);
        if (sample.length) console.log(`    e.g. ${sample.join("  ")}`);
      }
    } catch (e) { console.warn(`  ${page}: ${e.message}`); }
  }
  // Sitemaps list every recipe even on sites whose listing pages are built by JavaScript.
  if (src.sitemapMatch && src.home) {
    try { addQueue(await sitemapLinks(src), {}, "sitemaps"); }
    catch (e) { console.warn(`  sitemaps: ${e.message}`); }
  }
  // Shuffle within each listing by week so each run brings variety rather than the same top-of-page picks.
  const week = Math.floor(Date.now() / (7 * 864e5));
  for (const q of queues) q.urls.sort((a, b) => hash(a + week) - hash(b + week));
  let attempts = 0;
  while (found.length < MAX_NEW && queues.some(q => q.urls.length) && attempts < MAX_NEW * 4) {
    for (const q of queues) {
      if (found.length >= MAX_NEW) break;
      const url = q.urls.shift();
      if (!url) continue;
      attempts++;
      try {
        const r = await recipeFromPage(src, url, q.hint);
        if (!r) { console.log(`  - skipped ${url} (${rejected.why})`); continue; }
        if (known.has(r.id)) continue;
        if (!(await imageWorks(r.image))) { console.log(`  - skipped ${r.title} (picture doesn't load)`); continue; }
        found.push(r); known.add(r.id); known.add(url);
        console.log(`  + ${r.title}  [${r.meals.join("/")} · ${r.diet} · ${r.cuisine}]`);
      } catch (e) { console.warn(`  ${url}: ${e.message}`); }
    }
  }
  return found;
}

// The last part of the address that has letters in it (Ocado puts a number at the end).
function urlSlug(url) { return new URL(url).pathname.split("/").filter(p => /[a-z]/i.test(p)).pop() || ""; }

function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

// Re-sorts a recipe already in the library with the current rules. Returns null if it should go.
function recheck(r) {
  if (!r.image || !r.nutrition?.kcal || (r.ingredients || []).length < 4) return null;
  const c = classify(r, r.hints || {});
  if (c.course !== "main") return null;
  return { ...r, title: cleanTitle(r.title), meals: c.meals, diet: c.diet, cuisine: c.cuisine, tags: cleanTags(r.tags) };
}

// ---------- main ----------

export { findRecipeJsonLd, ingredientsFromArticle, finishRecipe, recheck, sitemapLinks, allowedByRobots, isoMinutes, servingsFrom, extractLinks, extractFeedLinks, decode, SOURCES };

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();

async function main() {
  let existing = [];
  try { existing = JSON.parse(await readFile(OUT, "utf8")).recipes || []; } catch { /* first run */ }
  // Starter recipes had no photos, and anything that no longer passes the rules (no picture, a dessert...) goes.
  const kept = [];
  for (const r of existing.filter(r => !r.id.startsWith("house-"))) {
    const checked = recheck(r);
    if (checked) kept.push(checked); else console.log(`  removed: ${r.title}`);
  }
  const known = new Set(existing.flatMap(r => [r.id, r.url]).filter(Boolean));
  const added = [];

  if (!OFFLINE) {
    for (const src of SOURCES) {
      console.log(`\n${src.name}`);
      try { added.push(...(await collectFrom(src, known))); }
      catch (e) { console.warn(`  failed: ${e.message}`); }
    }
  }

  let recipes = [...added, ...kept].sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  if (recipes.length > MAX_LIBRARY) recipes = recipes.slice(0, MAX_LIBRARY);
  await writeFile(OUT, JSON.stringify({ updatedAt: new Date().toISOString(), count: recipes.length, recipes }, null, 1) + "\n");

  const tally = key => Object.entries(recipes.reduce((m, r) => { for (const v of [].concat(r[key])) m[v] = (m[v] || 0) + 1; return m; }, {})).map(([k, n]) => `${k} ${n}`).join(", ");
  console.log(`\nAdded ${added.length} new recipe(s), removed ${existing.length - kept.length}. Library now has ${recipes.length}.`);
  console.log(`  Meals: ${tally("meals")}\n  Diets: ${tally("diet")}\n  Cuisines: ${tally("cuisine")}`);
}
