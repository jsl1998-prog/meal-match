#!/usr/bin/env node
// Weekly recipe updater. Run by .github/workflows/update-recipes.yml (or `npm run update-recipes`).
//
// Finds new recipes from BBC Good Food, The Guardian (including Yotam Ottolenghi's column) and
// ottolenghi.co.uk, reads their schema.org Recipe data (or the article text for Guardian pieces),
// and appends them to data/recipes.json with nutrition per serving. Publisher nutrition is used
// when the page has it; otherwise it is estimated from the ingredients.
//
// Only titles, ingredient lists, timings, nutrition, a short description and links are stored.
// The method stays on the publisher's site and the app links to it.
//
// Options:  --offline   only rebuild the starter recipes, fetch nothing
// Env:      MAX_NEW_PER_SOURCE (default 8), MAX_LIBRARY (default 600),
//           GUARDIAN_API_KEY (optional; the public "test" key is used otherwise)

import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { estimateNutrition, fromSchemaNutrition, matchEntry, parseIngredient, slug } from "../lib/ingredients.js";
import house from "../data/house-recipes.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "data", "recipes.json");
const OFFLINE = process.argv.includes("--offline");
const MAX_NEW = +(process.env.MAX_NEW_PER_SOURCE || 8);
const MAX_LIBRARY = +(process.env.MAX_LIBRARY || 600);
const GUARDIAN_KEY = process.env.GUARDIAN_API_KEY || "test";
const UA = "Mozilla/5.0 (compatible; MealMatchRecipeBot/1.0; personal meal planner, weekly)";
const TODAY = new Date().toISOString().slice(0, 10);

const SOURCES = [
  {
    name: "BBC Good Food", prefix: "bbc",
    listings: [
      "https://www.bbcgoodfood.com/recipes/collection/healthy-dinner-recipes",
      "https://www.bbcgoodfood.com/recipes/collection/easy-dinner-recipes",
      "https://www.bbcgoodfood.com/recipes/collection/quick-and-healthy-recipes",
      "https://www.bbcgoodfood.com/recipes/collection/budget-dinner-recipes",
      "https://www.bbcgoodfood.com/recipes/collection/family-meal-recipes",
      "https://www.bbcgoodfood.com/recipes/collection/vegetarian-dinner-recipes",
    ],
    link: /^https:\/\/www\.bbcgoodfood\.com\/recipes\/(?!collection\/|category\/)[a-z0-9-]+\/?$/,
  },
  {
    name: "The Guardian", prefix: "guardian",
    guardianApi: [
      { tag: "tone/recipes", q: "Ottolenghi" },
      { tag: "tone/recipes" },
    ],
    feeds: [
      "https://www.theguardian.com/profile/yotamottolenghi/rss",
      "https://www.theguardian.com/tone/recipes/rss",
    ],
    link: /^https:\/\/www\.theguardian\.com\/(food|lifeandstyle)\/\d{4}\/[a-z]{3}\/\d{2}\/[a-z0-9-]+$/,
  },
  {
    name: "Ottolenghi", prefix: "ottolenghi",
    listings: ["https://ottolenghi.co.uk/recipes"],
    link: /^https:\/\/ottolenghi\.co\.uk\/recipes\/[a-z0-9-]+\/?$/,
  },
];

// ---------- helpers ----------

const sleep = ms => new Promise(r => setTimeout(r, ms));
const robotsCache = new Map();

async function fetchText(url, { accept = "text/html,application/xhtml+xml", skipRobots = false } = {}) {
  if (!skipRobots && !(await allowedByRobots(url))) throw new Error("disallowed by robots.txt");
  await sleep(1200); // be polite
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: accept, "Accept-Language": "en-GB,en;q=0.9" }, signal: ctrl.signal, redirect: "follow" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally { clearTimeout(t); }
}

async function allowedByRobots(url) {
  const u = new URL(url);
  if (!robotsCache.has(u.host)) {
    let rules = [];
    try {
      const txt = await fetchText(`${u.origin}/robots.txt`, { accept: "text/plain", skipRobots: true });
      let applies = false;
      for (const line of txt.split(/\r?\n/)) {
        const [k, ...rest] = line.split(":");
        const v = rest.join(":").trim();
        if (/^user-agent$/i.test(k.trim())) applies = v === "*" || /mealmatch/i.test(v);
        else if (applies && /^disallow$/i.test(k.trim()) && v) rules.push(v);
      }
    } catch { /* no robots.txt: allowed */ }
    robotsCache.set(u.host, rules);
  }
  return !robotsCache.get(u.host).some(rule => {
    const re = new RegExp("^" + rule.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
    return re.test(u.pathname + u.search);
  });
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
  for (const m of xml.matchAll(/<item>[\s\S]*?<link>([^<]+)<\/link>[\s\S]*?<\/item>/g)) {
    const url = decode(m[1]).replace(/[?#].*$/, "");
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

function deriveTags(ingredients, extra = []) {
  const parsed = ingredients.map(parseIngredient);
  const meaty = parsed.some(p => p.cat === "meat" || ["anchovies", "fish-sauce", "tinned-tuna"].includes(p.entry?.key) || /\b(chicken|beef|fish|lamb) stock\b/.test(p.raw.toLowerCase()));
  const tags = new Set(extra.map(t => String(t).toLowerCase().trim()).filter(t => t && t.length < 24));
  if (!meaty) tags.add("vegetarian");
  else tags.delete("vegetarian");
  return [...tags].slice(0, 6);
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

function finishRecipe(src, r) {
  const ingredients = (r.ingredients || []).map(decode).filter(Boolean).slice(0, 40);
  if (ingredients.length < 4 || !r.title) return null;
  const servings = r.servings || 4;
  const publisher = fromSchemaNutrition(r.nutrition);
  const nutrition = publisher || estimateNutrition(ingredients, servings);
  return {
    id: `${src.prefix}-${slug(r.urlSlug || r.title).slice(0, 60)}`,
    title: decode(r.title).replace(/\s*(recipe|\| .*)$/i, ""),
    source: src.name,
    author: r.author || "",
    url: r.url,
    image: r.image || "",
    description: decode(r.description).slice(0, 280),
    servings,
    totalTime: r.totalTime || null,
    ingredients,
    nutrition,
    nutritionSource: publisher ? src.name : nutrition ? "estimated" : null,
    tags: deriveTags(ingredients, r.tags),
    addedAt: TODAY,
  };
}

async function recipeFromPage(src, url) {
  const html = await fetchText(url);
  const ld = findRecipeJsonLd(html);
  if (ld) {
    return finishRecipe(src, {
      url, urlSlug: url.split("/").filter(Boolean).pop(),
      title: ld.name, description: ld.description || metaContent(html, "og:description"),
      image: imageFrom(ld.image) || metaContent(html, "og:image"),
      servings: servingsFrom(ld.recipeYield), totalTime: isoMinutes(ld.totalTime) || (isoMinutes(ld.prepTime) || 0) + (isoMinutes(ld.cookTime) || 0) || null,
      ingredients: ld.recipeIngredient || ld.ingredients || [], nutrition: ld.nutrition, author: authorFrom(ld.author),
      tags: [].concat(ld.recipeCategory || [], typeof ld.keywords === "string" ? ld.keywords.split(",").slice(0, 3) : []),
    });
  }
  // No structured data: fall back to reading the article text.
  const body = (html.match(/<article[\s\S]*?<\/article>/i) || [html])[0];
  return finishRecipe(src, {
    url, urlSlug: url.split("/").filter(Boolean).pop(),
    title: metaContent(html, "og:title") || decode((html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1]),
    description: metaContent(html, "og:description"), image: metaContent(html, "og:image"),
    servings: servingsFromText(body), ingredients: ingredientsFromArticle(body), author: metaContent(html, "author"),
  });
}

async function guardianFromApi(src, known) {
  const found = [];
  for (const query of src.guardianApi) {
    const params = new URLSearchParams({ "api-key": GUARDIAN_KEY, tag: query.tag, "order-by": "newest", "page-size": "30", "show-fields": "body,thumbnail,byline,trailText" });
    if (query.q) params.set("q", query.q);
    const json = JSON.parse(await fetchText(`https://content.guardianapis.com/search?${params}`, { accept: "application/json", skipRobots: true }));
    for (const item of json.response?.results || []) {
      if (found.length >= MAX_NEW) return found;
      if (known.has(item.webUrl)) continue;
      const f = item.fields || {};
      const r = finishRecipe(src, {
        url: item.webUrl, urlSlug: item.webUrl.split("/").pop(),
        title: item.webTitle, description: f.trailText, image: f.thumbnail, author: f.byline,
        servings: servingsFromText(f.body || ""), ingredients: ingredientsFromArticle(f.body || ""),
      });
      if (r && !known.has(r.id)) { found.push(r); known.add(r.id); known.add(r.url); }
    }
  }
  return found;
}

async function collectFrom(src, known) {
  const found = [];
  if (src.guardianApi) {
    try { found.push(...(await guardianFromApi(src, known))); }
    catch (e) { console.warn(`  Guardian API failed (${e.message}), falling back to RSS`); }
    if (found.length >= MAX_NEW) return found;
  }
  const candidates = [];
  for (const feed of src.feeds || []) {
    try { candidates.push(...extractFeedLinks(await fetchText(feed, { accept: "application/rss+xml,text/xml" }), src.link)); }
    catch (e) { console.warn(`  ${feed}: ${e.message}`); }
  }
  for (const page of src.listings || []) {
    try { candidates.push(...extractLinks(await fetchText(page), page, src.link)); }
    catch (e) { console.warn(`  ${page}: ${e.message}`); }
  }
  // Rotate through listings so each week brings variety rather than the same top-of-page picks.
  const fresh = [...new Set(candidates)].filter(u => !known.has(u));
  const week = Math.floor(Date.now() / (7 * 864e5));
  fresh.sort((a, b) => hash(a + week) - hash(b + week));
  for (const url of fresh) {
    if (found.length >= MAX_NEW) break;
    try {
      const r = await recipeFromPage(src, url);
      if (r && !known.has(r.id)) { found.push(r); known.add(r.id); known.add(url); console.log(`  + ${r.title}`); }
      else console.log(`  - skipped ${url} (no usable recipe data)`);
    } catch (e) { console.warn(`  ${url}: ${e.message}`); }
  }
  return found;
}

function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

function houseRecipes(existing) {
  return house.map(r => {
    const id = `house-${slug(r.title)}`;
    const prev = existing.find(x => x.id === id);
    return {
      id, title: r.title, source: "Meal Match kitchen", author: "", url: "", image: "", emoji: r.emoji,
      description: r.description, servings: r.servings, totalTime: r.totalTime, ingredients: r.ingredients, method: r.method,
      nutrition: estimateNutrition(r.ingredients, r.servings), nutritionSource: "estimated",
      tags: deriveTags(r.ingredients, r.tags), addedAt: prev?.addedAt || TODAY,
    };
  });
}

// ---------- main ----------

export { findRecipeJsonLd, ingredientsFromArticle, finishRecipe, isoMinutes, servingsFrom, extractLinks, extractFeedLinks, decode, SOURCES };

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();

async function main() {

  let existing = [];
  try { existing = JSON.parse(await readFile(OUT, "utf8")).recipes || []; } catch { /* first run */ }
  const scraped = existing.filter(r => !r.id.startsWith("house-"));
  const known = new Set(scraped.flatMap(r => [r.id, r.url]));
  const added = [];

  if (!OFFLINE) {
    for (const src of SOURCES) {
      console.log(`\n${src.name}`);
      try { added.push(...(await collectFrom(src, known))); }
      catch (e) { console.warn(`  failed: ${e.message}`); }
    }
  }

  let all = [...added, ...scraped].sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  if (all.length > MAX_LIBRARY) all = all.slice(0, MAX_LIBRARY);
  const recipes = [...all, ...houseRecipes(existing)];

  for (const r of recipes) if (!r.nutrition) console.warn(`  ! no nutrition for ${r.title}`);
  await writeFile(OUT, JSON.stringify({ updatedAt: new Date().toISOString(), count: recipes.length, recipes }, null, 1) + "\n");
  console.log(`\nAdded ${added.length} new recipe(s). Library now has ${recipes.length}.`);
}
