# Meal Match 🍽️💞

A meal planner for two. You each swipe on dinners. When you **both** say yes, the meal goes on your meal list, and the shopping list builds itself, sorted into **Fruit & veg, Meat & fish, Stored (cupboard & fridge) and Frozen**.

- **Swipe:** left = yes by default, as asked. You can flip this in ⚙️ Settings. Use ↩︎ to undo. Recipes your partner already liked come first, then the week's new ones.
- **Meal list:** your matches, plus anything you add from the library. You can change servings per meal (the shopping amounts scale with it), tick meals off as cooked and "Finish week" to start fresh.
- **Shopping list:** amounts are merged across recipes (e.g. 2 onions + 1 onion = 3). Tick items off, add extras (they're sorted into a section automatically), move items between sections with ⇅, and share or copy the list.
- **Recipes:** search and filter (new this week, BBC Good Food, The Guardian, Ottolenghi, veggie, quick, under 500 kcal). Every recipe shows nutrition per serving: calories, protein, carbs, fat, saturates, fibre, sugars and salt.
- Installs to your home screen and works offline.

## Swiping together

- **One shared phone:** works straight away. Tap the name at the top of the Swipe screen to pass it over.
- **Each on your own phone:** one of you creates a free Firebase Realtime Database (Settings → "Each on our own" shows the 4 steps, about 5 minutes) and sends the other the invite link. Swipes, the meal list and shopping ticks then sync live. Each household has a random 12-character code, and only people with the invite link can find it.

## New recipes every week

`.github/workflows/update-recipes.yml` runs every Monday (and whenever you press **Run workflow** on the Actions tab). It runs `scripts/update-recipes.js`, which:

1. finds new recipes on **BBC Good Food** collection pages, in **The Guardian** (Open Platform API, falling back to RSS, including Yotam Ottolenghi's column) and on **ottolenghi.co.uk**,
2. reads each page's schema.org Recipe data (or the ingredient lines in Guardian articles),
3. uses the publisher's nutrition figures where the page gives them (BBC Good Food does), and otherwise estimates them from the ingredients using the built-in table in `lib/ingredients.js`,
4. adds up to 8 new recipes per source to `data/recipes.json` and commits the file.

The app stores titles, ingredients, timings, nutrition and a link. The method stays on the publisher's site behind a "Read the recipe on …" button, which keeps the published file clear of their copyrighted text. The 24 starter recipes ("Our kitchen") were written for this app and include full methods.

Optional: add a free Guardian API key as a repository secret named `GUARDIAN_API_KEY` (from open-platform.theguardian.com). Without one, the shared `test` key is used.

## Run it

Serve this folder over HTTPS. Turn on GitHub Pages (Settings → Pages → Deploy from branch → `main` / root) and it's at `https://<username>.github.io/<repo>/`. Locally: `npx serve .` or `python3 -m http.server`.

- `npm test`: parser, shopping list and scraper checks
- `npm run update-recipes`: fetch new recipes now
- `npm run build-offline`: rebuild only the starter recipes

After changing app files, bump `VERSION` in `sw.js` so installed copies update. The weekly workflow does this for you.
