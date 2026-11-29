import { CATEGORIES, NUTRIENT_LABELS, buildShoppingList, categorise, parseIngredient } from "./lib/ingredients.js";
import { CloudStore, LocalStore, keyOf } from "./lib/sync.js";
import { CUISINES, DIETS, MEALS, classify, cuisineInfo } from "./lib/classify.js";

// ---------- device settings ----------
const SETTINGS_KEY = "mm-settings";
const settings = Object.assign(
  { mode: "local", db: "", code: "", me: "a", turn: "a", yesDir: "left", deckMeal: "all", deckDiet: "all", deckCuisine: "all", onboarded: false },
  safeRead(SETTINGS_KEY, {}),
);
function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch {} }
function safeRead(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }

let store = makeStore();
function makeStore() {
  return settings.mode === "cloud" && settings.db && settings.code ? new CloudStore(settings.db, settings.code) : new LocalStore();
}

// ---------- recipes ----------
let library = { recipes: [], updatedAt: null };
const byId = new Map();
const WEEK = 7 * 864e5;
const isNew = r => r.addedAt && Date.now() - new Date(r.addedAt).getTime() < WEEK;

async function loadRecipes() {
  try {
    const res = await fetch("data/recipes.json", { cache: "no-cache" });
    library = await res.json();
  } catch {
    toast("Couldn't load the recipe library. Check your connection.");
  }
  // Only recipes with a photo are shown. Older copies of the file may lack categories, so fill them in.
  library.recipes = (library.recipes || []).filter(r => r.image).map(r => (r.meals && r.diet && r.cuisine ? r : { ...r, ...classify(r, r.hints || {}) }));
  byId.clear();
  for (const r of library.recipes) byId.set(keyOf(r.id), r);
}

// Photos that fail to load take the recipe out of the deck and library for this session.
const brokenPics = new Set();
let brokenTimer = 0;
window.mmPicFailed = img => {
  const rid = img.dataset.rid;
  img.outerHTML = `<div class="placeholder">🍽️</div>`;
  // Offline, every photo fails: that's not the recipe's fault, so keep it.
  if (!rid || brokenPics.has(rid) || !navigator.onLine) return;
  brokenPics.add(rid);
  clearTimeout(brokenTimer);
  brokenTimer = setTimeout(() => { if (!dragging && tab !== "meals" && tab !== "shop") render(); }, 400);
};
const showable = r => !brokenPics.has(keyOf(r.id));

// ---------- household helpers ----------
const me = () => (store.kind === "local" ? settings.turn : settings.me);
const partnerOf = id => (id === "a" ? "b" : "a");
const nameOf = id => store.get(`members/${id}/name`) || (id === "a" ? "Person 1" : "Person 2");
const initial = id => nameOf(id).trim()[0]?.toUpperCase() || "?";
const votesFor = rid => store.get(`votes/${rid}`) || {};
const isYes = v => typeof v === "number" && v > 0;

function planIds() {
  const votes = store.get("votes") || {};
  const added = store.get("added") || {};
  const ids = new Map();
  for (const [rid, v] of Object.entries(votes)) if (isYes(v.a) && isYes(v.b)) ids.set(rid, Math.max(v.a, v.b));
  for (const [rid, t] of Object.entries(added)) if (!ids.has(rid)) ids.set(rid, t);
  return [...ids.entries()].filter(([rid]) => byId.has(rid)).sort((x, y) => y[1] - x[1]).map(([rid]) => rid);
}
const isMatch = rid => { const v = votesFor(rid); return isYes(v.a) && isYes(v.b); };
// Meals only go on the shopping list once you pick them (🛒 on the meal list).
const inBasket = rid => !!store.get(`basket/${rid}`);
const basketIds = () => planIds().filter(inBasket);
const servingsFor = rid => store.get(`servings/${rid}`) || byId.get(rid)?.servings || 4;

// ---------- utils ----------
const $ = (sel, el = document) => el.querySelector(sel);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmtTime = m => (!m ? "" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60}` : ""}`);
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const isVeggie = r => r.diet === "vegan" || r.diet === "veggie";
const isQuick = r => r.totalTime && r.totalTime <= 30;
const dietInfo = id => DIETS.find(d => d.id === id);
const mealInfo = id => MEALS.find(m => m.id === id);

function pic(r, cls = "") {
  if (r.image) return `<img src="${esc(r.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" class="${cls}" data-rid="${esc(keyOf(r.id))}" onerror="mmPicFailed(this)">`;
  return `<div class="placeholder alt${hash(r.id) % 4}">🍽️</div>`;
}
function sourceLine(r) {
  return r.author && !r.source.includes(r.author) ? `${esc(r.author.replace(/^By /i, ""))} · ${esc(r.source)}` : esc(r.source);
}

// ---------- categories ----------
// f = { meal, diet, cuisine }, each "all" or an id. "Veggie" includes vegan dishes, since they suit vegetarians too.
function fitsCategory(r, f, skip = "") {
  if (skip !== "meal" && f.meal !== "all" && !(r.meals || []).includes(f.meal)) return false;
  if (skip !== "diet" && f.diet !== "all" && !(r.diet === f.diet || (f.diet === "veggie" && r.diet === "vegan"))) return false;
  if (skip !== "cuisine" && f.cuisine !== "all" && r.cuisine !== f.cuisine) return false;
  return true;
}

// Three rows of chips: meal, diet, then cuisines that actually have recipes for the chosen meal and diet.
function categoryChips(f, pool) {
  const n = (key, val) => pool.filter(r => fitsCategory(r, { ...f, [key]: val }, "")).length;
  const chip = (key, id, label, count) => `<button class="chip" data-cat-key="${key}" data-cat-val="${esc(id)}" aria-pressed="${f[key] === id}">${label}${count != null ? ` <span class="n">${count}</span>` : ""}</button>`;
  const meals = [chip("meal", "all", "All meals"), ...MEALS.map(m => chip("meal", m.id, `${m.icon} ${m.label}`, n("meal", m.id)))].join("");
  const diets = [chip("diet", "all", "All diets"), ...DIETS.map(d => chip("diet", d.id, `${d.icon} ${d.label}`, n("diet", d.id)))].join("");
  const cuisineCounts = new Map();
  for (const r of pool) if (fitsCategory(r, f, "cuisine")) cuisineCounts.set(r.cuisine, (cuisineCounts.get(r.cuisine) || 0) + 1);
  const order = [...CUISINES.map(c => c.id), "Other"];
  const cuisines = [chip("cuisine", "all", "🌍 All cuisines"), ...order.filter(id => cuisineCounts.get(id) || f.cuisine === id)
    .map(id => chip("cuisine", id, `${cuisineInfo(id).icon} ${id === "Other" ? "Other" : id}`, cuisineCounts.get(id) || 0))].join("");
  return `<div class="chips" role="group" aria-label="Meal">${meals}</div><div class="chips" role="group" aria-label="Diet">${diets}</div><div class="chips" role="group" aria-label="Cuisine">${cuisines}</div>`;
}
function wireCategoryChips(view, f, onChange) {
  view.querySelectorAll("[data-cat-key]").forEach(b => b.addEventListener("click", () => {
    f[b.dataset.catKey] = b.dataset.catVal;
    onChange();
  }));
}
function categoryTags(r) {
  const d = dietInfo(r.diet), c = cuisineInfo(r.cuisine);
  return [
    ...(r.meals || []).map(m => `<span class="tag">${mealInfo(m)?.icon || ""} ${mealInfo(m)?.label || m}</span>`),
    d ? `<span class="tag">${d.icon} ${d.label}</span>` : "",
    r.cuisine && r.cuisine !== "Other" ? `<span class="tag">${c.icon} ${esc(r.cuisine)}</span>` : "",
  ].join("");
}

function toast(msg, ms = 2600) {
  document.querySelectorAll(".toast").forEach(t => t.remove());
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = msg; t.setAttribute("role", "status");
  document.body.append(t);
  setTimeout(() => t.remove(), ms);
}

// Only touch the page when what it shows has changed. A partner's swipe or a reconnect to the
// shared database then doesn't rebuild the screen (which made photos flash, like a reload).
const lastHtml = new WeakMap();
function setHtml(el, html) {
  if (lastHtml.get(el) === html && el.childElementCount) return false;
  el.innerHTML = html;
  lastHtml.set(el, html);
  return true;
}

// ---------- tabs ----------
let tab = "swipe";
document.querySelectorAll("nav.tabs button").forEach(b => b.addEventListener("click", () => showTab(b.dataset.tab)));
function showTab(name) {
  tab = name;
  try { localStorage.setItem("mm-tab", name); } catch {}
  document.querySelectorAll("nav.tabs button").forEach(b => b.setAttribute("aria-selected", String(b.dataset.tab === name)));
  document.querySelectorAll(".view").forEach(v => (v.hidden = v.id !== `view-${name}`));
  $("#page-title").textContent = { swipe: "Meal Match", meals: "Meal list", shop: "Shopping list", recipes: "Recipes" }[name];
  render();
  scrollTo(0, 0);
}

function render() {
  renderBadges();
  renderStatus();
  if (tab === "swipe") renderSwipe();
  if (tab === "meals") renderMeals();
  if (tab === "shop") renderShop();
  if (tab === "recipes") renderRecipes();
}

function renderBadges() {
  const n = planIds().length;
  const mb = $("#meals-badge"); mb.hidden = !n; mb.textContent = n;
  const left = shoppingItems().filter(i => !i.checked).length;
  const sb = $("#shop-badge"); sb.hidden = !left; sb.textContent = left;
}

function renderStatus() {
  const el = $("#sync-status");
  if (store.kind === "local") { el.innerHTML = ""; return; }
  const label = { live: "Synced", connecting: "Connecting…", offline: "Offline", denied: "Sync blocked" }[store.status] || "";
  el.innerHTML = `<span class="status-dot ${store.status}"></span> ${label}`;
}

// ---------- swipe ----------
let dragging = false;
let lastVote = null;

const deckFilter = () => ({ meal: settings.deckMeal, diet: settings.deckDiet, cuisine: settings.deckCuisine });
const deckFilterOn = () => settings.deckMeal !== "all" || settings.deckDiet !== "all" || settings.deckCuisine !== "all";

// Recipes this person hasn't swiped on yet (before the meal/diet/cuisine filter).
function unswiped() {
  const my = me(), votes = store.get("votes") || {};
  return library.recipes.filter(r => showable(r) && votes[keyOf(r.id)]?.[my] == null);
}

// The cards on screen stay put until swiped, even if a partner's votes would now rank others higher.
let onScreen = [];

function deck() {
  const my = me(), other = partnerOf(my);
  const votes = store.get("votes") || {};
  const history = store.get("history") || {};
  const week = Math.floor(Date.now() / WEEK);
  const f = deckFilter();
  return unswiped()
    .filter(r => fitsCategory(r, f))
    .map(r => {
      const rid = keyOf(r.id), v = votes[rid] || {};
      // Ones your partner already liked come first, then this week's new recipes, then a weekly shuffle.
      const score = (isYes(v[other]) ? 4 : 0) + (isNew(r) ? 2 : 0) - (history[rid] ? 3 : 0) + (hash(rid + week) % 1000) / 1000;
      return { r, score };
    })
    .sort((a, b) => b.score - a.score)
    .map(x => x.r)
    .sort((a, b) => pinRank(a) - pinRank(b));
}
function pinRank(r) { const i = onScreen.indexOf(keyOf(r.id)); return i < 0 ? onScreen.length : i; }

function renderSwipe() {
  if (dragging) return;
  const view = $("#view-swipe");
  const my = me();
  const cards = deck();
  const yesLeft = settings.yesDir === "left";
  const whoPill = store.kind === "local"
    ? `<button class="pill" id="switch-turn" aria-label="Switch who is swiping"><span class="avatar ${my}">${esc(initial(my))}</span>${esc(nameOf(my))} is swiping <span class="muted">⇄</span></button>`
    : `<div class="pill"><span class="avatar ${my}">${esc(initial(my))}</span>${esc(nameOf(my))}</div>`;
  const f = deckFilter();
  const filters = categoryChips(f, unswiped());

  let body;
  if (!library.recipes.length) {
    body = `<div class="empty"><div class="big">⏳</div><h3>Loading recipes…</h3></div>`;
  } else if (!cards.length) {
    body = `<div class="empty"><div class="big">🎉</div><h3>You've seen everything</h3>
      <p class="muted">New recipes arrive every week.${store.kind === "local" ? ` Pass the phone to ${esc(nameOf(partnerOf(my)))}!` : ""}</p>
      ${deckFilterOn() ? `<button class="btn secondary" id="clear-deck-filter">Show all meals, diets &amp; cuisines</button>` : ""}</div>`;
  } else {
    onScreen = cards.slice(0, 3).map(r => keyOf(r.id));
    const top = cards.slice(0, 3).reverse();
    body = `<div class="deck-wrap" id="deck">${top.map((r, i) => cardHtml(r, top.length - 1 - i)).join("")}</div>
      <div class="actions">
        ${yesLeft ? yesBtn() : noBtn()}
        <button class="round small" id="undo" aria-label="Undo last swipe" ${lastVote ? "" : "disabled"}>↩︎</button>
        ${yesLeft ? noBtn() : yesBtn()}
      </div>
      <p class="hint muted">Swipe <b>${yesLeft ? "left" : "right"}</b> for yes, <b>${yesLeft ? "right" : "left"}</b> for no. Tap a card for the full recipe.</p>`;
  }
  if (!setHtml(view, `<div class="who">${whoPill}<span class="small muted">${cards.length} to go</span></div>
    <div class="filters">${filters}</div>${body}`)) return;

  $("#switch-turn", view)?.addEventListener("click", () => {
    settings.turn = partnerOf(settings.turn); saveSettings(); lastVote = null; render();
    toast(`Over to ${nameOf(settings.turn)} 👋`);
  });
  wireCategoryChips(view, f, () => {
    Object.assign(settings, { deckMeal: f.meal, deckDiet: f.diet, deckCuisine: f.cuisine });
    // A cuisine with nothing left after changing meal or diet would leave an empty deck, so drop it.
    if (settings.deckCuisine !== "all" && !unswiped().some(r => fitsCategory(r, deckFilter()))) settings.deckCuisine = "all";
    saveSettings(); lastVote = null; renderSwipe();
  });
  $("#clear-deck-filter", view)?.addEventListener("click", () => { Object.assign(settings, { deckMeal: "all", deckDiet: "all", deckCuisine: "all" }); saveSettings(); renderSwipe(); });
  $("#yes-btn", view)?.addEventListener("click", () => flingTop(true));
  $("#no-btn", view)?.addEventListener("click", () => flingTop(false));
  $("#undo", view)?.addEventListener("click", undo);
  const topCard = view.querySelector('.card[data-depth="0"]');
  if (topCard) attachDrag(topCard);
}

const yesBtn = () => `<button class="round yes" id="yes-btn" aria-label="Yes, let's have it">♥<span>YES</span></button>`;
const noBtn = () => `<button class="round no" id="no-btn" aria-label="No thanks">✕<span>NOPE</span></button>`;

function cardHtml(r, depth) {
  const yesSide = settings.yesDir === "left" ? "left" : "right";
  const noSide = yesSide === "left" ? "right" : "left";
  const n = r.nutrition;
  const tags = [
    isNew(r) ? `<span class="tag new">New this week</span>` : "",
    n ? `<span class="tag">${n.kcal} kcal</span>` : "",
    categoryTags(r),
  ].join("");
  // Stamps sit on the side the card is moving away from, like a label being revealed.
  return `<article class="card ${depth === 1 ? "behind" : depth === 2 ? "behind2" : ""}" data-depth="${depth}" data-id="${esc(keyOf(r.id))}">
    <div class="media">${pic(r)}</div><div class="shade"></div>
    ${depth === 0 ? `<div class="stamp yes ${noSide}">Yes!</div><div class="stamp no ${yesSide}">Nope</div><div class="info-hint">i</div>` : ""}
    <div class="info"><h2>${esc(r.title)}</h2>
      <div class="meta"><span>${sourceLine(r)}</span>${r.totalTime ? `<span>⏱ ${fmtTime(r.totalTime)}</span>` : ""}<span>👥 Serves ${r.servings}</span></div>
      <div class="tags">${tags}</div></div></article>`;
}

function attachDrag(card) {
  let startX = 0, startY = 0, dx = 0, dy = 0, t0 = 0, active = false;
  const yesStamp = $(".stamp.yes", card), noStamp = $(".stamp.no", card);
  const yesSign = settings.yesDir === "left" ? -1 : 1;
  card.addEventListener("pointerdown", e => {
    if (e.button > 0) return;
    active = true; dragging = true; startX = e.clientX; startY = e.clientY; dx = dy = 0; t0 = performance.now();
    card.setPointerCapture(e.pointerId); card.style.transition = "none";
  });
  card.addEventListener("pointermove", e => {
    if (!active) return;
    dx = e.clientX - startX; dy = e.clientY - startY;
    card.style.transform = `translate(${dx}px, ${dy * 0.35}px) rotate(${dx / 14}deg)`;
    const p = Math.min(1, Math.abs(dx) / 100);
    yesStamp.style.opacity = Math.sign(dx) === yesSign ? p : 0;
    noStamp.style.opacity = Math.sign(dx) === -yesSign ? p : 0;
  });
  const end = () => {
    if (!active) return;
    active = false;
    const v = Math.abs(dx) / Math.max(1, performance.now() - t0);
    if (Math.abs(dx) > 100 || (v > 0.6 && Math.abs(dx) > 40)) {
      fling(card, Math.sign(dx) === yesSign, Math.sign(dx));
    } else {
      dragging = false;
      card.style.transition = "transform .25s cubic-bezier(.2,1.4,.4,1)";
      card.style.transform = "";
      yesStamp.style.opacity = noStamp.style.opacity = 0;
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) openRecipe(card.dataset.id);
    }
  };
  card.addEventListener("pointerup", end);
  card.addEventListener("pointercancel", end);
}

function flingTop(yes) {
  const card = document.querySelector('#deck .card[data-depth="0"]');
  if (!card) return;
  const yesSign = settings.yesDir === "left" ? -1 : 1;
  const stamp = $(yes ? ".stamp.yes" : ".stamp.no", card);
  if (stamp) stamp.style.opacity = 1;
  fling(card, yes, yes ? yesSign : -yesSign);
}

function fling(card, yes, dir) {
  dragging = true;
  card.style.transition = "transform .3s ease-in";
  card.style.transform = `translate(${dir * (innerWidth + 200)}px, 40px) rotate(${dir * 30}deg)`;
  const next = card.parentElement.querySelector('.card[data-depth="1"]');
  if (next) { next.style.transition = "transform .3s"; next.classList.remove("behind"); }
  setTimeout(() => { dragging = false; vote(card.dataset.id, yes); }, 260);
}

function vote(rid, yes) {
  const my = me();
  const prev = votesFor(rid)[my];
  lastVote = { rid, prev, who: my };
  store.set(`votes/${rid}/${my}`, yes ? Date.now() : -Date.now());
  if (yes && isYes(votesFor(rid)[partnerOf(my)])) celebrate(rid);
  render();
}

function undo() {
  if (!lastVote) return;
  store.set(`votes/${lastVote.rid}/${lastVote.who}`, lastVote.prev ?? null);
  seenMatches.delete(lastVote.rid);
  lastVote = null;
  render();
}

addEventListener("keydown", e => {
  if (tab !== "swipe" || document.querySelector(".sheet.open") || /input|textarea/i.test(e.target.tagName)) return;
  if (e.key === "ArrowLeft") flingTop(settings.yesDir === "left");
  if (e.key === "ArrowRight") flingTop(settings.yesDir !== "left");
});

// ---------- matches ----------
const seenMatches = new Set(safeRead("mm-seen-matches", []));
function saveSeen() { try { localStorage.setItem("mm-seen-matches", JSON.stringify([...seenMatches])); } catch {} }

function checkNewMatches() {
  const votes = store.get("votes") || {};
  const current = Object.keys(votes).filter(isMatch);
  const fresh = current.filter(rid => !seenMatches.has(rid) && byId.has(rid));
  if (fresh.length) celebrate(fresh[0], fresh.length);
  // Forget matches that were removed so they can be celebrated again.
  for (const rid of [...seenMatches]) if (!current.includes(rid)) seenMatches.delete(rid);
  saveSeen();
}

function celebrate(rid, count = 1) {
  const votes = store.get("votes") || {};
  for (const id of Object.keys(votes)) if (isMatch(id)) seenMatches.add(id);
  seenMatches.add(rid);
  saveSeen();
  const r = byId.get(rid);
  if (!r || document.querySelector(".match")) return;
  const el = document.createElement("div");
  el.className = "match";
  el.innerHTML = `<div class="box" role="dialog" aria-label="It's a match">
    <div style="font-size:40px">💞</div><h2>It's a match!</h2>
    <p class="muted">${esc(nameOf("a"))} and ${esc(nameOf("b"))} both want</p>
    <div class="pics"><div>${pic(r)}</div></div>
    <h3 style="font-size:20px;margin-bottom:6px">${esc(r.title)}</h3>
    <p class="small muted">Added to your meal list${count > 1 ? ` (plus ${count - 1} more new match${count > 2 ? "es" : ""})` : ""}. Tap 🛒 there when you want it on the shopping list.</p>
    <div class="row" style="margin-top:16px"><button class="btn secondary" style="flex:1" data-act="keep">Keep swiping</button><button class="btn" style="flex:1" data-act="list">See meal list</button></div></div>`;
  document.body.append(el);
  confetti();
  el.addEventListener("click", e => {
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (e.target === el || act) { el.remove(); if (act === "list") showTab("meals"); }
  });
}

function confetti() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const colours = ["#e4572e", "#2f9e6b", "#e9a23b", "#5b7fd6", "#e07a8f"];
  for (let i = 0; i < 60; i++) {
    const c = document.createElement("div");
    c.className = "confetti";
    c.style.left = Math.random() * 100 + "vw";
    c.style.background = colours[i % colours.length];
    c.style.animationDuration = 1.6 + Math.random() * 1.6 + "s";
    c.style.animationDelay = Math.random() * 0.4 + "s";
    c.style.borderRadius = i % 2 ? "50%" : "2px";
    document.body.append(c);
    setTimeout(() => c.remove(), 3800);
  }
}

// ---------- meal list ----------
function renderMeals() {
  const view = $("#view-meals");
  const ids = planIds();
  const cooked = store.get("cooked") || {};
  if (!ids.length) {
    if (!setHtml(view, `<div class="empty"><div class="big">🍽️</div><h3>No meals yet</h3>
      <p class="muted">When you both swipe yes on a recipe it lands here. You can also add any recipe from the library.</p>
      <button class="btn" id="go-swipe">Start swiping</button></div>`)) return;
    $("#go-swipe").onclick = () => showTab("swipe");
    return;
  }
  const meals = ids.map(id => byId.get(id));
  const withN = meals.filter(r => r.nutrition);
  const avg = k => (withN.length ? Math.round(withN.reduce((s, r) => s + r.nutrition[k], 0) / withN.length) : "–");
  const picked = ids.filter(inBasket).length;
  if (!setHtml(view, `<div class="summary">
      <div><b>${ids.length}</b><span>meal${ids.length === 1 ? "" : "s"} planned</span></div>
      <div><b>${picked}</b><span>on shopping list</span></div>
      <div><b>${avg("kcal")}</b><span>avg kcal / serving</span></div></div>
    ${picked < ids.length ? `<div class="row" style="margin:-4px 0 10px"><span class="small muted" style="flex:1">Tap 🛒 on a meal to add its ingredients to the shopping list.</span>
      <button class="btn ghost small" id="basket-all">Add all</button></div>` : ""}
    ${meals.map(r => {
      const rid = keyOf(r.id), s = servingsFor(rid), done = !!cooked[rid], basket = inBasket(rid);
      return `<div class="meal ${done ? "cooked" : ""}" data-id="${esc(rid)}">
        <div class="thumb">${pic(r)}</div>
        <div class="body"><button class="title" data-act="open">${esc(r.title)}</button>
          <div class="sub">${isMatch(rid) ? "💞 Matched" : "➕ Added"} · ${r.nutrition ? `${r.nutrition.kcal} kcal` : ""}${r.totalTime ? ` · ${fmtTime(r.totalTime)}` : ""}</div>
          <div class="stepper"><button data-act="less" aria-label="Fewer servings">−</button><span>${s} serving${s === 1 ? "" : "s"}</span><button data-act="more" aria-label="More servings">+</button></div></div>
        <div class="side"><button class="mini basket ${basket ? "on" : ""}" data-act="basket" aria-pressed="${basket}" aria-label="${basket ? "Take off" : "Put on"} the shopping list" title="${basket ? "On the shopping list" : "Add to shopping list"}">🛒</button>
          <button class="mini ${done ? "on" : ""}" data-act="cooked" aria-label="Mark cooked" title="Cooked">✓</button>
          <button class="mini" data-act="remove" aria-label="Remove from meal list" title="Remove">✕</button></div></div>`;
    }).join("")}
    <div class="row" style="margin-top:6px"><button class="btn secondary" style="flex:1" id="to-shop">🛒 Shopping list</button>
      <button class="btn ghost" id="finish-week">Finish week</button></div>
    <p class="small muted">“Finish week” clears this list and the shopping list. Those recipes go back into the deck later, behind ones you haven't tried.</p>`)) return;

  view.querySelectorAll(".meal").forEach(row => row.addEventListener("click", e => {
    const act = e.target.closest("[data-act]")?.dataset.act, rid = row.dataset.id;
    if (act === "open") openRecipe(rid);
    if (act === "less" || act === "more") store.set(`servings/${rid}`, Math.max(1, Math.min(16, servingsFor(rid) + (act === "more" ? 1 : -1))));
    if (act === "cooked") store.set(`cooked/${rid}`, cooked[rid] ? null : true);
    if (act === "basket") {
      const r = byId.get(rid), on = !inBasket(rid);
      store.set(`basket/${rid}`, on ? true : null);
      toast(on ? `${r.title} added to the shopping list` : `${r.title} taken off the shopping list`);
    }
    if (act === "remove") removeFromPlan(rid);
    if (act) render();
  }));
  $("#to-shop").onclick = () => showTab("shop");
  $("#finish-week").onclick = finishWeek;
  $("#basket-all", view)?.addEventListener("click", () => { for (const rid of ids) if (!inBasket(rid)) store.set(`basket/${rid}`, true); toast("All meals added to the shopping list"); render(); });
}

function removeFromPlan(rid) {
  const r = byId.get(rid);
  store.set(`votes/${rid}`, null);
  store.set(`added/${rid}`, null);
  store.set(`servings/${rid}`, null);
  store.set(`cooked/${rid}`, null);
  store.set(`basket/${rid}`, null);
  toast(`Removed ${r?.title ?? "meal"}`);
}

function finishWeek() {
  const ids = planIds();
  if (!ids.length || !confirm(`Clear ${ids.length} meal${ids.length === 1 ? "" : "s"} and the shopping list for a fresh week?`)) return;
  const now = Date.now();
  for (const rid of ids) {
    store.set(`history/${rid}`, now);
    store.set(`votes/${rid}`, null);
    store.set(`added/${rid}`, null);
    store.set(`servings/${rid}`, null);
    store.set(`cooked/${rid}`, null);
    store.set(`basket/${rid}`, null);
  }
  store.set("shop", null);
  toast("Fresh week! Time to swipe 🔥");
  render();
}

// ---------- shopping list ----------
function shoppingItems() {
  const meals = basketIds().map(rid => ({ recipe: byId.get(rid), servings: servingsFor(rid) }));
  const checked = store.get("shop/checked") || {};
  const moved = store.get("shop/moved") || {};
  const items = buildShoppingList(meals).map(i => ({ ...i, id: keyOf(i.key), cat: moved[keyOf(i.key)] || i.cat }));
  for (const [id, x] of Object.entries(store.get("shop/extras") || {})) {
    items.push({ id, key: id, label: x.text, cat: moved[id] || x.cat, amount: "", sources: ["Added by you"], extra: true });
  }
  const hidden = store.get("shop/hidden") || {};
  for (const i of items) i.checked = !!checked[i.id];
  // "Clear ticked" hides bought items until the amount needed changes (e.g. a new meal needs more).
  return items.filter(i => i.extra || hidden[i.id] !== (i.amount || "-"));
}

function renderShop() {
  const view = $("#view-shop");
  const items = shoppingItems();
  const keepInput = $("#extra-input", view)?.value || "";
  const focused = document.activeElement?.id === "extra-input";
  if (!basketIds().length && !items.length) {
    const planned = planIds().length;
    if (!setHtml(view, `<div class="empty"><div class="big">🛒</div><h3>Nothing to buy yet</h3>
      <p class="muted">${planned ? `You have ${planned} meal${planned === 1 ? "" : "s"} planned. Tap 🛒 on the ones you want to shop for and their ingredients appear here.` : "Pick meals on the meal list with 🛒 and their ingredients appear here."}</p>
      ${planned ? `<button class="btn" id="go-meals">Choose meals</button>` : ""}</div>`)) return;
    $("#go-meals", view)?.addEventListener("click", () => showTab("meals"));
    return;
  }
  const left = items.filter(i => !i.checked).length;
  if (!setHtml(view, `<div class="row" style="margin-bottom:10px"><span class="muted small">${left} of ${items.length} left · from ${basketIds().length} meal${basketIds().length === 1 ? "" : "s"}</span><span class="spacer"></span>
      <button class="btn ghost small" id="share-list">Share</button><button class="btn ghost small" id="clear-ticked">Clear ticked</button></div>
    <form class="add-row" id="extra-form"><input class="input" id="extra-input" placeholder="Add something else (e.g. milk, loo roll)" autocomplete="off" value="${esc(keepInput)}"><button class="btn" aria-label="Add item">＋</button></form>
    ${CATEGORIES.map(c => {
      const list = items.filter(i => i.cat === c.id).sort((a, b) => a.checked - b.checked || a.label.localeCompare(b.label));
      if (!list.length) return "";
      return `<section class="shop-cat"><h3><span>${c.icon}</span>${c.label}${c.hint ? ` <span class="muted small" style="font-weight:500">${c.hint}</span>` : ""}<span class="count">${list.filter(i => !i.checked).length} left</span></h3>
        ${list.map(i => `<div class="item ${i.checked ? "done" : ""}" data-id="${esc(i.id)}">
          <button class="check" data-act="toggle" aria-label="${i.checked ? "Untick" : "Tick"} ${esc(i.label)}">${i.checked ? "✓" : ""}</button>
          <div class="txt" data-act="toggle"><span class="name">${esc(i.label)}</span>${i.amount ? `<span class="amt">${esc(i.amount)}</span>` : ""}
            <div class="from">${esc(i.sources.join(" · "))}</div></div>
          <button class="move" data-act="move" aria-label="Move ${esc(i.label)} to another section">⇅</button></div>`).join("")}</section>`;
    }).join("")}
    <p class="small muted">Tap ⇅ to move an item to another section; it stays there next time.</p>`)) return;

  if (focused) $("#extra-input", view).focus();
  view.querySelectorAll(".item").forEach(row => row.addEventListener("click", e => {
    const act = e.target.closest("[data-act]")?.dataset.act, id = row.dataset.id;
    const item = items.find(i => i.id === id);
    if (act === "toggle") { store.set(`shop/checked/${id}`, item.checked ? null : true); render(); }
    if (act === "move") moveSheet(item);
  }));
  $("#extra-form", view).addEventListener("submit", e => {
    e.preventDefault();
    const input = $("#extra-input", view), text = input.value.trim();
    if (!text) return;
    input.value = "";
    store.set(`shop/extras/x${Date.now().toString(36)}`, { text, cat: categorise(text) });
    render();
    $("#extra-input")?.focus();
  });
  $("#clear-ticked", view).onclick = () => {
    for (const i of items.filter(i => i.checked)) {
      if (i.extra) store.set(`shop/extras/${i.id}`, null);
      store.set(`shop/checked/${i.id}`, null);
      if (!i.extra) store.set(`shop/hidden/${i.id}`, i.amount || "-");
    }
    render();
  };
  $("#share-list", view).onclick = () => shareList(items);
}

function moveSheet(item) {
  openSheet(`<div class="pad"><h3 style="margin-top:8px">Move “${esc(item.label)}” to…</h3>
    ${CATEGORIES.map(c => `<button class="btn ${c.id === item.cat ? "" : "secondary"} block" style="margin-bottom:8px" data-cat="${c.id}">${c.icon} ${c.label}</button>`).join("")}</div>`,
  sheet => sheet.querySelectorAll("[data-cat]").forEach(b => b.addEventListener("click", () => {
    store.set(`shop/moved/${item.id}`, b.dataset.cat);
    closeSheet(); render();
  })));
}

async function shareList(items) {
  const text = CATEGORIES.map(c => {
    const list = items.filter(i => i.cat === c.id && !i.checked);
    return list.length ? `${c.icon} ${c.label}\n${list.map(i => `• ${i.label}${i.amount ? ` (${i.amount})` : ""}`).join("\n")}` : "";
  }).filter(Boolean).join("\n\n");
  try {
    if (navigator.share) await navigator.share({ title: "Shopping list", text });
    else { await navigator.clipboard.writeText(text); toast("Shopping list copied"); }
  } catch { /* cancelled */ }
}

// ---------- recipe library ----------
let libQuery = "", libFilter = "all", libLimit = 40;
const libCat = { meal: "all", diet: "all", cuisine: "all" };
const LIB_FILTERS = [
  ["all", "Any"], ["new", "🆕 New this week"], ["liked", "♥ I liked"], ["quick", "⚡ Quick"], ["light", "🥗 Under 500 kcal"], ["ottolenghi", "Ottolenghi"],
];
// One chip per site in the library, so new sources show up without an app change.
const sourceFilters = () => [...new Set(library.recipes.map(r => r.source))].filter(x => !/ottolenghi/i.test(x)).sort().map(x => [`src:${x}`, x]);

function renderRecipes() {
  const view = $("#view-recipes");
  const focused = document.activeElement?.id === "lib-search";
  const my = me();
  const q = libQuery.toLowerCase().trim();
  // The search box and the "Any / New / Quick…" row narrow the pool; the category chips count within it.
  const pool = library.recipes.filter(r => {
    if (!showable(r)) return false;
    if (libFilter === "new" && !isNew(r)) return false;
    if (libFilter === "liked" && !isYes(votesFor(keyOf(r.id))[my])) return false;
    if (libFilter === "quick" && !isQuick(r)) return false;
    if (libFilter === "light" && !(r.nutrition && r.nutrition.kcal < 500)) return false;
    if (libFilter === "ottolenghi" && !/ottolenghi/i.test(r.source + " " + r.author)) return false;
    if (libFilter.startsWith("src:") && r.source !== libFilter.slice(4)) return false;
    if (q && !`${r.title} ${r.description} ${r.ingredients.join(" ")} ${r.author} ${r.cuisine} ${r.diet} ${(r.meals || []).join(" ")} ${(r.tags || []).join(" ")}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const list = pool.filter(r => fitsCategory(r, libCat));
  const newCount = library.recipes.filter(isNew).length;
  const updated = library.updatedAt ? new Date(library.updatedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "";
  const plan = new Set(planIds());
  if (!setHtml(view, `<div class="search"><input class="input" id="lib-search" type="search" placeholder="Search recipes or ingredients" value="${esc(libQuery)}"></div>
    <div class="filters">${categoryChips(libCat, pool)}
    <div class="chips">${[...LIB_FILTERS, ...sourceFilters()].map(([k, l]) => `<button class="chip" data-f="${esc(k)}" aria-pressed="${libFilter === k}">${l}</button>`).join("")}</div></div>
    ${newCount && libFilter === "all" && !q ? `<div class="banner"><span style="font-size:22px">🆕</span><div><b>${newCount} new recipe${newCount === 1 ? "" : "s"} this week</b><br>They're at the front of your swipe deck.</div></div>` : ""}
    <p class="small muted" style="margin:0 0 10px">${list.length} recipe${list.length === 1 ? "" : "s"}${updated ? ` · library updated ${updated}` : ""}</p>
    <div class="grid">${list.slice(0, libLimit).map(r => {
      const rid = keyOf(r.id);
      return `<button class="rcard" data-id="${esc(rid)}"><div class="pic">${pic(r)}${isNew(r) ? `<span class="tag new">New</span>` : ""}${plan.has(rid) ? `<span class="heart">📅 Planned</span>` : ""}</div>
        <div class="t">${esc(r.title)}</div><div class="s">${dietInfo(r.diet)?.icon || ""} ${r.cuisine && r.cuisine !== "Other" ? `${esc(r.cuisine)} · ` : ""}${r.nutrition ? `${r.nutrition.kcal} kcal` : ""}${r.totalTime ? ` · ${fmtTime(r.totalTime)}` : ""}</div></button>`;
    }).join("")}</div>
    ${list.length > libLimit ? `<button class="btn secondary more" id="lib-more">Show more</button>` : ""}
    ${!list.length ? `<div class="empty"><div class="big">🔎</div><h3>No recipes found</h3><p class="muted">Try a different search or filter.</p></div>` : ""}`)) return;

  const search = $("#lib-search", view);
  if (focused) { search.focus(); search.setSelectionRange(search.value.length, search.value.length); }
  search.addEventListener("input", () => { libQuery = search.value; libLimit = 40; renderRecipes(); });
  view.querySelectorAll("[data-f]").forEach(b => b.addEventListener("click", () => { libFilter = b.dataset.f; libLimit = 40; renderRecipes(); }));
  wireCategoryChips(view, libCat, () => { libLimit = 40; renderRecipes(); });
  view.querySelectorAll(".rcard").forEach(c => c.addEventListener("click", () => openRecipe(c.dataset.id)));
  $("#lib-more", view)?.addEventListener("click", () => { libLimit += 40; renderRecipes(); });
}

// ---------- recipe sheet ----------
const RI = { kcal: 2000, protein: 50, carbs: 260, fat: 70, saturates: 20, fibre: 30, sugar: 90, salt: 6 };

function nutritionHtml(r) {
  const n = r.nutrition;
  if (!n) return `<div class="nutri"><b>Nutrition</b><p class="small muted" style="margin:6px 0 0">Not available for this recipe.</p></div>`;
  const cell = k => {
    const v = n[k];
    if (v == null) return "";
    const pct = Math.min(100, Math.round((v / RI[k]) * 100));
    return `<div class="${k === "kcal" ? "kcal" : ""}"><b>${k === "kcal" ? v : `${v}g`}</b><span>${NUTRIENT_LABELS[k]}</span><i><em style="width:${pct}%"></em></i></div>`;
  };
  return `<div class="nutri"><div class="head"><b>Nutrition per serving</b><span>${r.nutritionSource === "estimated" ? "Estimated from ingredients" : `From ${esc(r.nutritionSource)}`}</span></div>
    <div class="ngrid">${["kcal", "protein", "carbs", "fat", "saturates", "fibre", "sugar", "salt"].map(cell).join("")}</div>
    <p class="small muted" style="margin:8px 0 0">Bars show % of an adult's daily reference intake.</p></div>`;
}

function openRecipe(rid) {
  const r = byId.get(rid);
  if (!r) return;
  const inPlan = planIds().includes(rid);
  const myVote = votesFor(rid)[me()];
  openSheet(`<button class="close" data-close aria-label="Close">✕</button>
    <div class="hero">${pic(r)}</div>
    <div class="pad">
      <h2 class="rtitle">${esc(r.title)}</h2>
      <div class="facts"><span>${sourceLine(r)}</span>${r.totalTime ? `<span>⏱ ${fmtTime(r.totalTime)}</span>` : ""}<span>👥 Serves ${r.servings}</span></div>
      <div class="cat-tags">${categoryTags(r)}</div>
      ${r.description ? `<p style="margin:0">${esc(r.description)}</p>` : ""}
      ${nutritionHtml(r)}
      <h3>Ingredients</h3>
      <ul class="ing">${r.ingredients.map(l => `<li><span class="dot ${parseIngredient(l).cat}"></span><span>${esc(l)}</span></li>`).join("")}</ul>
      <h3>Method</h3>
      ${r.method?.length ? `<ol class="steps">${r.method.map(s => `<li>${esc(s)}</li>`).join("")}</ol>`
        : `<p class="muted small">The full method is on ${esc(r.source)}.</p>`}
      ${r.url ? `<a class="btn secondary block" href="${esc(r.url)}" target="_blank" rel="noopener">Read the recipe on ${esc(r.source)} ↗</a>` : ""}
      <p class="small muted" style="margin-top:12px">${myVote == null ? "You haven't swiped on this one yet." : isYes(myVote) ? "You swiped yes on this." : "You swiped no on this."}</p>
      <div class="sticky-actions">
        ${inPlan ? `<div class="row">${inBasket(rid) ? `<button class="btn secondary" style="flex:1" data-act="unbasket">Take off shopping list</button>` : `<button class="btn" style="flex:1" data-act="basket">🛒 Add to shopping list</button>`}
          <button class="btn secondary" data-act="remove">Remove meal</button></div>`
        : `<button class="btn block" data-act="add">＋ Add to meal list</button>`}
      </div>
    </div>`, sheet => {
    sheet.querySelectorAll("[data-act]").forEach(b => b.addEventListener("click", e => {
      const act = e.currentTarget.dataset.act;
      if (act === "add") { store.set(`added/${rid}`, Date.now()); toast(`Added ${r.title} to the meal list`); }
      if (act === "basket") { store.set(`basket/${rid}`, true); toast(`${r.title} added to the shopping list`); }
      if (act === "unbasket") { store.set(`basket/${rid}`, null); toast(`${r.title} taken off the shopping list`); }
      if (act === "remove") removeFromPlan(rid);
      closeSheet(); render();
    }));
  });
}

// ---------- sheet ----------
function openSheet(html, setup) {
  closeSheet(true);
  const root = $("#sheet-root");
  root.innerHTML = `<div class="sheet-backdrop"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  const sheet = $(".sheet", root), back = $(".sheet-backdrop", root);
  requestAnimationFrame(() => { sheet.classList.add("open"); back.classList.add("open"); });
  back.addEventListener("click", () => closeSheet());
  sheet.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => closeSheet()));
  setup?.(sheet);
  document.body.style.overflow = "hidden";
}
function closeSheet(instant) {
  const root = $("#sheet-root");
  document.body.style.overflow = "";
  if (instant) { root.innerHTML = ""; return; }
  $(".sheet", root)?.classList.remove("open");
  $(".sheet-backdrop", root)?.classList.remove("open");
  setTimeout(() => { if (!$(".sheet.open", root)) root.innerHTML = ""; }, 280);
}
addEventListener("keydown", e => { if (e.key === "Escape") closeSheet(); });

// ---------- settings & sync setup ----------
$("#settings-btn").addEventListener("click", openSettings);

function inviteLink() {
  return `${location.origin}${location.pathname}#join=${encodeURIComponent(settings.db)}|${encodeURIComponent(settings.code)}`;
}

function openSettings() {
  const cloud = store.kind === "cloud";
  openSheet(`<div class="pad">
    <h2 style="font-size:24px;margin:6px 0 4px">Settings</h2>
    <label class="field" for="name-a">Names</label>
    <div class="row"><input class="input" id="name-a" value="${esc(nameOf("a"))}" placeholder="Your name"><input class="input" id="name-b" value="${esc(nameOf("b"))}" placeholder="Partner's name"></div>

    <label class="field">Which way is “yes”?</label>
    <div class="seg"><button data-yes="left" aria-pressed="${settings.yesDir === "left"}">⬅︎ Swipe left = yes</button><button data-yes="right" aria-pressed="${settings.yesDir === "right"}">Swipe right = yes ➡︎</button></div>

    <label class="field">How do you swipe?</label>
    <div class="seg"><button data-mode="local" aria-pressed="${!cloud}">📱 One shared phone</button><button data-mode="cloud" aria-pressed="${cloud}">📱📱 Each on our own</button></div>

    <div id="mode-panel">${cloud ? cloudPanel() : `<p class="small muted">Take turns: tap the name at the top of the Swipe screen to switch who's swiping. Everything is saved on this phone.</p>`}</div>

    <div class="card-box"><h3>Recipe library</h3>
      <p class="small muted" style="margin:0">${library.recipes.length} recipes${library.updatedAt ? `, last updated ${new Date(library.updatedAt).toLocaleDateString()}` : ""}. New breakfast, lunch and dinner recipes from BBC Good Food, olive, The Happy Foodie, Waitrose, Ocado, The Guardian and Ottolenghi are added every week. Every recipe has a photo.</p></div>

    <div class="card-box"><h3>Start over</h3>
      <button class="btn secondary block" id="reset-mine">Reset ${esc(nameOf(me()))}'s swipes</button>
      <p class="small muted">Puts every recipe you said no to back in your deck. Your matches stay.</p></div>
  </div>`, sheet => {
    const saveName = id => e => store.set(`members/${id}/name`, e.target.value.trim().slice(0, 30) || null);
    $("#name-a", sheet).addEventListener("change", saveName("a"));
    $("#name-b", sheet).addEventListener("change", saveName("b"));
    sheet.querySelectorAll("[data-yes]").forEach(b => b.addEventListener("click", () => { settings.yesDir = b.dataset.yes; saveSettings(); openSettings(); render(); }));
    sheet.querySelectorAll("[data-mode]").forEach(b => b.addEventListener("click", () => {
      if (b.dataset.mode === "local" && store.kind === "cloud") {
        if (!confirm("Stop syncing on this phone? Your shared data stays in the database, and you can rejoin with the invite link.")) return;
        switchStore({ mode: "local" });
        openSettings();
      } else if (b.dataset.mode === "cloud" && store.kind !== "cloud") {
        $("#mode-panel", sheet).innerHTML = setupPanel();
        wireSetup(sheet);
        sheet.querySelectorAll("[data-mode]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      }
    }));
    if (cloud) wireCloud(sheet);
    $("#reset-mine", sheet).addEventListener("click", () => {
      if (!confirm("Bring back every recipe you swiped no on?")) return;
      const my = me();
      for (const [rid, v] of Object.entries(store.get("votes") || {})) if (v[my] != null && !isYes(v[my])) store.set(`votes/${rid}/${my}`, null);
      toast("Done. Your deck is refilled."); render();
    });
  });
}

function cloudPanel() {
  return `<div class="card-box"><h3>Synced household</h3>
    <p class="small" style="margin:0 0 8px">Status: <span class="status-dot ${store.status}"></span> ${esc(store.status)}</p>
    <label class="field" style="margin-top:0">This phone belongs to</label>
    <div class="seg"><button data-me="a" aria-pressed="${settings.me === "a"}">${esc(nameOf("a"))}</button><button data-me="b" aria-pressed="${settings.me === "b"}">${esc(nameOf("b"))}</button></div>
    <label class="field">Invite link for your partner</label>
    <div class="row"><input class="input small" readonly value="${esc(inviteLink())}" id="invite"><button class="btn" id="copy-invite">Copy</button></div>
    <p class="small muted">Send this to your partner. Opening it on their phone joins this household.</p></div>`;
}

function wireCloud(sheet) {
  sheet.querySelectorAll("[data-me]").forEach(b => b.addEventListener("click", () => { settings.me = b.dataset.me; saveSettings(); lastVote = null; openSettings(); render(); }));
  $("#copy-invite", sheet)?.addEventListener("click", async () => {
    const link = inviteLink();
    try {
      if (navigator.share) await navigator.share({ title: "Join me on Meal Match", text: "Swipe on dinners with me 🍽️", url: link });
      else { await navigator.clipboard.writeText(link); toast("Invite link copied"); }
    } catch { $("#invite", sheet).select(); }
  });
}

function setupPanel() {
  return `<div class="card-box"><h3>Sync two phones (free, ~5 minutes)</h3>
    <p class="small muted" style="margin-top:0">Meal Match uses a free Firebase database you own to share swipes, the meal list and the shopping list live. One of you sets it up once:</p>
    <ol>
      <li>Go to <b>console.firebase.google.com</b>, sign in with a Google account and <b>Create a project</b> (Analytics not needed).</li>
      <li>Open <b>Build → Realtime Database → Create database</b>. Pick a location near you and start in <b>locked mode</b>.</li>
      <li>On the <b>Rules</b> tab, replace everything with this and press <b>Publish</b>:
        <pre class="code">{
  "rules": {
    "households": {
      "$code": { ".read": true, ".write": true }
    }
  }
}</pre></li>
      <li>Copy the database URL from the <b>Data</b> tab. It looks like <code>https://your-project-default-rtdb.europe-west1.firebasedatabase.app</code></li>
    </ol>
    <label class="field" for="db-url">Database URL</label>
    <input class="input" id="db-url" placeholder="https://…firebasedatabase.app" value="${esc(settings.db)}" inputmode="url" autocomplete="off">
    <div class="error" id="db-error" hidden></div>
    <button class="btn block" id="create-household" style="margin-top:10px">Create our household</button>
    <p class="small muted">Your household gets a long random code, which only people with your invite link know. Swipes you've made on this phone come with you.</p>
    <hr style="border:0;border-top:1px solid var(--line);margin:14px 0">
    <label class="field" for="join-link" style="margin-top:0">Partner already set it up? Paste their invite link</label>
    <div class="row"><input class="input" id="join-link" placeholder="https://…#join=…" autocomplete="off"><button class="btn secondary" id="join-btn">Join</button></div>
  </div>`;
}

function wireSetup(sheet) {
  $("#create-household", sheet).addEventListener("click", async e => {
    const url = $("#db-url", sheet).value.trim().replace(/\/+$/, "");
    const err = $("#db-error", sheet);
    err.hidden = true;
    if (!/^https:\/\/[a-z0-9.-]+\.(firebaseio\.com|firebasedatabase\.app)$/i.test(url)) {
      err.textContent = "That doesn't look like a Firebase Realtime Database URL."; err.hidden = false; return;
    }
    e.target.disabled = true; e.target.textContent = "Checking…";
    try {
      await CloudStore.test(url);
      const code = randomCode();
      const snapshot = JSON.parse(JSON.stringify(store.tree));
      switchStore({ mode: "cloud", db: url, code, me: settings.mode === "local" ? settings.turn : "a" });
      // Bring this phone's existing data into the new household.
      for (const [k, v] of Object.entries(snapshot)) store.set(k, v);
      openSettings();
      toast("Household created! Now send your partner the invite link.", 4000);
    } catch (ex) {
      err.textContent = ex.message || "Couldn't reach the database."; err.hidden = false;
      e.target.disabled = false; e.target.textContent = "Create our household";
    }
  });
  $("#join-btn", sheet).addEventListener("click", () => {
    const parsed = parseInvite($("#join-link", sheet).value.trim());
    if (!parsed) return toast("That invite link doesn't look right.");
    joinHousehold(parsed);
  });
}

function randomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return [...bytes].map(b => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");
}

function parseInvite(text) {
  const m = String(text).match(/#?join=([^|]+)\|([a-z0-9]+)/i);
  if (!m) return null;
  return { db: decodeURIComponent(m[1]), code: decodeURIComponent(m[2]) };
}

function joinHousehold({ db, code }) {
  if (!/^https:\/\/[a-z0-9.-]+\.(firebaseio\.com|firebasedatabase\.app)$/i.test(db)) return toast("That invite link doesn't look right.");
  switchStore({ mode: "cloud", db, code, me: "b" });
  settings.onboarded = true; saveSettings();
  closeSheet();
  toast("Joined! Start swiping 🔥", 3000);
  setTimeout(openSettings, 400); // let them confirm which person they are and set their name
}

function switchStore(next) {
  store.close();
  Object.assign(settings, next);
  saveSettings();
  store = makeStore();
  store.subscribe(onStoreChange);
  lastVote = null;
  render();
}

// Before 🛒 existed every planned meal was on the shopping list; keep those so nobody's list empties.
// With sync, wait until the shared data has actually arrived.
function migrateBasket() {
  if (!library.recipes.length || store.get("meta/basketPicking")) return;
  if (store.kind === "cloud" && store.status !== "live") return;
  for (const rid of planIds()) store.set(`basket/${rid}`, true);
  store.set("meta/basketPicking", true);
}

function onStoreChange(info) {
  // Connection status changes only affect the little sync indicator.
  if (info.status) { renderStatus(); if (info.status === "live") migrateBasket(); return; }
  if (info.remote) { migrateBasket(); checkNewMatches(); }
  if (document.querySelector(".sheet.open") && !info.status) { renderBadges(); return; }
  render();
}

// ---------- onboarding ----------
function onboarding() {
  openSheet(`<div class="pad" style="padding-bottom:10px">
    <div style="font-size:48px;text-align:center;margin-top:6px">🍽️💞</div>
    <h2 style="font-size:28px;text-align:center;margin:6px 0">Welcome to Meal Match</h2>
    <p class="muted" style="text-align:center;margin-top:0">Each of you swipes on meals. When you both say yes, it goes on the meal list and the shopping list writes itself.</p>
    <label class="field" for="ob-a">Your name</label><input class="input" id="ob-a" placeholder="e.g. Sam" autocomplete="given-name">
    <label class="field" for="ob-b">Your partner's name</label><input class="input" id="ob-b" placeholder="e.g. Alex">
    <button class="btn block" id="ob-local" style="margin-top:16px">Start on this phone</button>
    <button class="btn secondary block" id="ob-cloud" style="margin-top:8px">Set up sync for two phones</button>
    <p class="small muted" style="text-align:center">You can change this any time in ⚙️ Settings.</p></div>`, sheet => {
    const save = () => {
      const a = $("#ob-a", sheet).value.trim(), b = $("#ob-b", sheet).value.trim();
      if (a) store.set("members/a/name", a.slice(0, 30));
      if (b) store.set("members/b/name", b.slice(0, 30));
      settings.onboarded = true; saveSettings();
    };
    $("#ob-local", sheet).onclick = () => { save(); closeSheet(); render(); };
    $("#ob-cloud", sheet).onclick = () => {
      save(); openSettings();
      const s = $(".sheet");
      $("#mode-panel", s).innerHTML = setupPanel(); wireSetup(s);
      s.querySelectorAll("[data-mode]").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.mode === "cloud")));
    };
  });
}

// ---------- updates ----------
// A new version has taken over in the background: offer a one-tap refresh rather than reloading mid-swipe.
addEventListener("mm-update", () => {
  if (document.querySelector(".update-bar")) return;
  const bar = document.createElement("div");
  bar.className = "update-bar"; bar.setAttribute("role", "status");
  bar.innerHTML = `<span>✨ A new version of Meal Match is ready</span><button>Refresh</button>`;
  bar.querySelector("button").addEventListener("click", () => location.reload());
  document.body.append(bar);
});

// ---------- start ----------
store.subscribe(onStoreChange);
// Phones often reload a home-screen app when you switch back to it, so reopen on the same tab.
const savedTab = (() => { try { return localStorage.getItem("mm-tab"); } catch { return null; } })();
if (["swipe", "meals", "shop", "recipes"].includes(savedTab) && savedTab !== tab) showTab(savedTab); else render();
await loadRecipes();
const invite = parseInvite(location.hash);
if (invite) {
  history.replaceState(null, "", location.pathname);
  if (!(settings.mode === "cloud" && settings.code === invite.code)) joinHousehold(invite);
} else if (!settings.onboarded) onboarding();
migrateBasket();
checkNewMatches();
render();
