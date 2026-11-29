// Quick checks for ingredient parsing, shopping list building and recipe extraction.
// Run with: node scripts/test-ingredients.js
import assert from "node:assert/strict";
import { buildShoppingList, estimateNutrition, fromSchemaNutrition, parseIngredient } from "../lib/ingredients.js";
import { extractFeedLinks, extractLinks, findRecipeJsonLd, finishRecipe, ingredientsFromArticle, isoMinutes, servingsFrom, SOURCES } from "./update-recipes.js";

let passed = 0;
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
  const r = finishRecipe(SOURCES[0], { url: "https://www.bbcgoodfood.com/recipes/smoky-chickpea-stew", urlSlug: "smoky-chickpea-stew", title: ld.name, servings: 4, ingredients: ld.recipeIngredient, nutrition: ld.nutrition });
  assert.equal(r.id, "bbc-smoky-chickpea-stew");
  assert.equal(r.nutritionSource, "BBC Good Food");
  assert.ok(r.tags.includes("vegetarian"));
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
  assert.deepEqual(extractLinks(html, "https://www.bbcgoodfood.com/recipes/collection/easy", SOURCES[0].link), ["https://www.bbcgoodfood.com/recipes/chicken-tikka", "https://www.bbcgoodfood.com/recipes/dal"]);
  const rss = `<rss><channel><item><title>A</title><link>https://www.theguardian.com/food/2026/nov/21/yotam-ottolenghi-winter-recipes</link></item></channel></rss>`;
  assert.deepEqual(extractFeedLinks(rss, SOURCES[1].link), ["https://www.theguardian.com/food/2026/nov/21/yotam-ottolenghi-winter-recipes"]);
});

console.log(`\n${passed} passed`);
