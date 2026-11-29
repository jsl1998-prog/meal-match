// Quick checks for ingredient parsing, shopping list building and recipe extraction.
// Run with: node scripts/test-ingredients.js
import assert from "node:assert/strict";
import { buildShoppingList, estimateNutrition, fromSchemaNutrition, parseIngredient } from "../lib/ingredients.js";
import { classify } from "../lib/classify.js";
import { extractFeedLinks, extractLinks, findRecipeJsonLd, finishRecipe, ingredientsFromArticle, isoMinutes, recheck, servingsFrom, SOURCES } from "./update-recipes.js";

let passed = 0;
const src = name => SOURCES.find(x => x.name === name);
const test = (name, fn) => { fn(); passed++; console.log("ok  " + name); };

test("parses quantities, units and categories", () => {
  const cases = [
    ["2 x 400g cans chopped tomatoes", "Chopped tomatoes", "store", 800],
    ["1 large onion, finely chopped", "Onions", "veg", 150],
    ["4 boneless, skinless chicken thighs", "Chicken thighs", "meat", 400],
    ["150g frozen peas", "Frozen peas", "frozen", 150],
    ["½ tsp ground cumin", "Ground cumin", "store", 2.5],
    ["juice of 1 lemon", "Lemons", "veg", 30],
    ["1½ tbsp olive oil", "Olive oil", "store", 22.5],
    ["2 salmon fillets", "Salmon", "meat", 260],
    ["a small bunch of coriander, chopped", "Coriander", "veg", 30],
    ["200g frozen spinach", "Spinach", "frozen", 200],
    ["1.2 litres hot vegetable stock", "Vegetable stock", "store", 1200],
  ];
  for (const [line, label, cat, grams] of cases) {
    const p = parseIngredient(line);
    assert.equal(p.label, label, line);
    assert.equal(p.cat, cat, line);
    assert.equal(p.grams, grams, line);
  }
});

test("merges and scales the shopping list", () => {
  const list = buildShoppingList([
    { recipe: { title: "A", servings: 2, ingredients: ["1 onion", "2 tbsp olive oil", "salt and pepper"] }, servings: 4 },
    { recipe: { title: "B", servings: 4, ingredients: ["1 onion, sliced", "300g chicken breast", "1 tsp olive oil"] }, servings: 4 },
  ]);
  const get = l => list.find(i => i.label === l);
  assert.equal(get("Onions").amount, "3");
  assert.deepEqual(get("Onions").sources, ["A", "B"]);
  assert.equal(get("Olive oil").amount, "4¼ tbsp"); // 4 tbsp + 1 tsp
  assert.equal(get("Chicken breasts").amount, "300g");
  assert.equal(get("Salt"), undefined, "salt is left off the list");
});

test("estimates nutrition per serving", () => {
  const n = estimateNutrition(["400g chicken breast", "200g rice", "1 tbsp olive oil"], 2);
  assert.ok(n.kcal > 650 && n.kcal < 750, `kcal ${n.kcal}`);
  assert.ok(n.protein > 50, `protein ${n.protein}`);
});

test("reads publisher nutrition (schema.org)", () => {
  const n = fromSchemaNutrition({ calories: "412 calories", proteinContent: "31g protein", fatContent: "14g", saturatedFatContent: "4g", carbohydrateContent: "38g", sugarContent: "9g", fiberContent: "7g", sodiumContent: "1.2g" });
  assert.deepEqual(n, { kcal: 412, protein: 31, carbs: 38, fat: 14, saturates: 4, fibre: 7, sugar: 9, salt: 1.2 });
});

test("extracts a schema.org recipe from a page", () => {
  const html = `<html><head><script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage"},{"@type":"Recipe","name":"Smoky chickpea stew","recipeYield":"Serves 4","totalTime":"PT45M","image":{"url":"https://example.com/a.jpg"},"recipeIngredient":["1 tbsp olive oil","1 onion, chopped","400g can chickpeas","400g can chopped tomatoes","1 tsp smoked paprika"],"nutrition":{"calories":"320 calories","proteinContent":"12g"},"author":{"name":"Test Cook"}}]}</script></head></html>`;
  const ld = findRecipeJsonLd(html);
  assert.equal(ld.name, "Smoky chickpea stew");
  assert.equal(servingsFrom(ld.recipeYield), 4);
  assert.equal(isoMinutes(ld.totalTime), 45);
  assert.equal(isoMinutes("PT1H10M"), 70);
  const base = { url: "https://www.bbcgoodfood.com/recipes/smoky-chickpea-stew", urlSlug: "smoky-chickpea-stew", title: ld.name, servings: 4, ingredients: ld.recipeIngredient, nutrition: ld.nutrition };
  const r = finishRecipe(src("BBC Good Food"), { ...base, image: ld.image.url, hints: { meal: "dinner" } });
  assert.equal(r.id, "bbc-smoky-chickpea-stew");
  assert.equal(r.nutritionSource, "BBC Good Food");
  assert.equal(r.diet, "vegan");
  assert.deepEqual(r.meals, ["dinner"]);
  assert.equal(finishRecipe(src("BBC Good Food"), base), null, "no picture, not used");
});

test("pulls ingredient lines out of a Guardian-style article", () => {
  const body = `<p>This is a lovely, simple supper. It takes very little time.</p><p><strong>Serves 4</strong></p>
    <p>3 tbsp olive oil<br>2 red onions, peeled and finely sliced<br>4 garlic cloves, crushed<br>1 tsp ground cumin<br>2 x 400g tins chickpeas, drained<br>200g feta, crumbled<br>Salt and black pepper</p>
    <p>Heat the oil in a large pan and fry the onions for 10 minutes. Add the garlic.</p>`;
  const lines = ingredientsFromArticle(body);
  assert.ok(lines.includes("3 tbsp olive oil"));
  assert.ok(lines.includes("2 x 400g tins chickpeas, drained"));
  assert.ok(!lines.some(l => l.startsWith("Heat")));
  assert.ok(lines.length >= 6, lines.join(" | "));
});

test("finds recipe links on listing pages and feeds", () => {
  const html = `<a href="/recipes/chicken-tikka">x</a><a href="/recipes/collection/easy">y</a><a href="https://www.bbcgoodfood.com/recipes/dal?x=1">z</a>`;
  assert.deepEqual(extractLinks(html, "https://www.bbcgoodfood.com/recipes/collection/easy", src("BBC Good Food").link), ["https://www.bbcgoodfood.com/recipes/chicken-tikka", "https://www.bbcgoodfood.com/recipes/dal"]);
  const rss = `<rss><channel><item><title>A</title><link>https://www.theguardian.com/food/2026/nov/21/yotam-ottolenghi-winter-recipes</link></item></channel></rss>`;
  assert.deepEqual(extractFeedLinks(rss, src("The Guardian").link), ["https://www.theguardian.com/food/2026/nov/21/yotam-ottolenghi-winter-recipes"]);
  const atom = `<feed><entry><title>B</title><link rel="alternate" href="https://ottolenghi.co.uk/blogs/recipes/roasted-squash"/></entry></feed>`;
  assert.deepEqual(extractFeedLinks(atom, src("Ottolenghi").link), ["https://ottolenghi.co.uk/blogs/recipes/roasted-squash"]);
  assert.deepEqual(extractLinks(`<a href="/recipes/lamb-kofta">k</a>`, "https://www.ottolenghi.co.uk/recipes", src("Ottolenghi").link), ["https://www.ottolenghi.co.uk/recipes/lamb-kofta"]);
});

test("recognises recipe links on the new sites", () => {
  const yes = {
    "olive": ["https://www.olivemagazine.com/recipes/vegan/vegan-chilli/", "https://www.olivemagazine.com/recipes/quick-and-easy/prawn-linguine"],
    "The Happy Foodie": ["https://thehappyfoodie.co.uk/recipes/ultimate-tomato-pasta/"],
    "Waitrose": ["https://www.waitrose.com/ecom/recipes/chicken-tikka-masala"],
    "Ocado": ["https://www.ocado.com/recipes/chicken-fajitas/12345", "https://www.ocado.com/webshop/recipes/pesto-pasta/678"],
  };
  const no = {
    "olive": ["https://www.olivemagazine.com/recipes/collection/best-vegan-recipes/"],
    "Waitrose": ["https://www.waitrose.com/ecom/recipes/collections/quick-dinners"],
    "Ocado": ["https://www.ocado.com/recipes/search"],
  };
  for (const [name, urls] of Object.entries(yes)) for (const u of urls) assert.ok(src(name).link.test(u), `${name}: ${u}`);
  for (const [name, urls] of Object.entries(no)) for (const u of urls) assert.ok(!src(name).link.test(u), `${name} should skip ${u}`);
});

test("sorts recipes by meal, diet and cuisine", () => {
  const cases = [
    ["Chinese chicken curry", ["4 chicken breasts", "1 onion", "2 tsp curry powder", "soy sauce", "300ml chicken stock"], { diet: "meat", cuisine: "Chinese", meal: "dinner" }],
    ["Kale saag paneer", ["300g paneer", "500g kale ribs removed", "2 tbsp ghee", "1 onion", "1 tsp cumin seeds", "garam masala"], { diet: "veggie", cuisine: "Indian" }],
    ["Red lentil & coconut dal", ["300g red lentils", "400ml coconut milk", "1 onion", "2 tsp turmeric", "vegetable stock"], { diet: "vegan", cuisine: "Indian" }],
    ["Miso salmon with sesame greens", ["2 salmon fillets", "1 tbsp white miso", "1 tbsp mirin", "pak choi", "rice"], { diet: "fish", cuisine: "Japanese" }],
    ["Creamy courgette lasagne", ["9 lasagne sheets", "2 courgettes", "250g ricotta", "parmesan", "basil"], { diet: "veggie", cuisine: "Italian", meal: "dinner" }],
    ["Overnight oats with berries", ["50g rolled oats", "100ml oat milk", "1 tbsp maple syrup", "berries"], { diet: "vegan", meal: "breakfast" }],
    ["Greek salad with grilled halloumi", ["1 cucumber", "4 tomatoes", "200g halloumi", "kalamata olives", "red onion"], { cuisine: "Greek", meal: "lunch" }],
    ["Smoky bean tacos", ["8 corn tortillas", "2 x 400g cans black beans", "1 tsp chipotle paste", "1 avocado", "1 lime", "vegan mayo"], { diet: "vegan", cuisine: "Mexican" }],
    ["Roasted vegetable & olive traybake", ["2 courgettes", "1 aubergine", "2 red peppers", "kalamata olives", "capers", "olive oil", "oregano"], { cuisine: "Mediterranean" }],
  ];
  for (const [title, ingredients, want] of cases) {
    const c = classify({ title, ingredients });
    assert.equal(c.course, "main", title);
    if (want.diet) assert.equal(c.diet, want.diet, title);
    if (want.cuisine) assert.equal(c.cuisine, want.cuisine, title);
    if (want.meal) assert.ok(c.meals.includes(want.meal), `${title}: ${c.meals}`);
  }
});

test("leaves out desserts, drinks, baking and sauces", () => {
  const out = [
    ["Spiced plum and marzipan tart with creme fraiche", ["4 plums", "100g marzipan", "50g caster sugar", "puff pastry", "creme fraiche"]],
    ["Rice pudding with hibiscus-poached pears", ["100g pudding rice", "1 litre milk", "60g caster sugar", "1 vanilla pod", "4 pears"]],
    ["Bread buns with cheese and apple", ["500g strong white flour", "7g yeast", "100g cheddar", "2 apples", "300ml milk"]],
    ["Cocktail of the week: Mr Fogg's old fashioned adventurer", ["50ml rum", "10ml syrup", "2 dashes bitters", "orange peel"]],
    ["Easy tomato sauce", ["2 x 400g cans tomatoes", "2 garlic cloves", "olive oil", "basil"]],
  ];
  for (const [title, ingredients] of out) assert.notEqual(classify({ title, ingredients }).course, "main", title);
  assert.equal(recheck({ title: "Steak & ale pie", image: "", nutrition: { kcal: 500 }, ingredients: ["steak", "ale", "onion", "pastry"] }), null, "no picture");
  assert.equal(classify({ title: "Steak & ale pie", ingredients: ["800g braising steak", "500ml ale", "1 onion", "puff pastry", "beef stock"] }).course, "main");
});

console.log(`\n${passed} passed`);
