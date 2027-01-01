# Meal Match 🍽️💞

A meal planner for two. You each swipe on breakfasts, lunches and dinners. When you **both** say yes, the meal goes on your meal list, and the shopping list builds itself, sorted into **Fruit & veg, Meat & fish, Stored (cupboard & fridge) and Frozen**.

- **Swipe:** left = yes by default, as asked. You can flip this in ⚙️ Settings. Use ↩︎ to undo. Recipes your partner already liked come first, then the week's new ones. Pick what to swipe on with the chips at the top: **Breakfast / Lunch / Dinner**, **Vegan / Veggie / Fish / Meat** (Veggie includes vegan dishes) and a cuisine such as **Italian, Mediterranean, Greek, Spanish, French, Middle Eastern, North African, Indian, Chinese, Japanese, Korean, Thai, Vietnamese, South East Asian, Mexican, American, British or Caribbean**.
- **Meal list:** your matches, plus anything you add from the library. You can change servings per meal (the shopping amounts scale with it), tick meals off as cooked and "Finish week" to start fresh.
- **Shopping list:** amounts are merged across recipes (e.g. 2 onions + 1 onion = 3). Tick items off, add extras (they're sorted into a section automatically), move items between sections with ⇅, and share or copy the list.
- **Recipes:** browse by meal, diet and cuisine (each chip shows how many recipes it has), search, and filter by new this week, quick, under 500 kcal or site. Every recipe has a photo. Every recipe shows nutrition per serving: calories, protein, carbs, fat, saturates, fibre, sugars and salt.
- Installs to your home screen and works offline.

## Swiping together

- **One shared phone:** works straight away. Tap the name at the top of the Swipe screen to pass it over.
- **Each on your own phone:** one of you creates a free Firebase Realtime Database (Settings → "Each on our own" shows the 4 steps, about 5 minutes) and sends the other the invite link. Swipes, the meal list and shopping ticks then sync live. Each household has a random 12-character code, and only people with the invite link can find it.

## New recipes every week

`.github/workflows/update-recipes.yml` runs every Monday (and whenever you press **Run workflow** on the Actions tab). It runs `scripts/update-recipes.js`, which:

1. finds new recipes on **BBC Good Food** and **olive magazine** collection pages, **The Happy Foodie**, **Waitrose** and **Ocado** recipe pages (via their listing pages and sitemaps), **The Guardian** (public RSS feeds, including Yotam Ottolenghi's column) and **ottolenghi.co.uk**, following each site's robots.txt,
2. reads each page's schema.org Recipe data (or the ingredient lines in Guardian articles),
3. sorts each recipe into breakfast / lunch / dinner, vegan / veggie / fish / meat and a cuisine (`lib/classify.js`), and skips desserts, drinks, baking, sauces and anything without a photo that loads,
4. uses the publisher's nutrition figures where the page gives them (BBC Good Food does), and otherwise estimates them from the ingredients using the built-in table in `lib/ingredients.js`,
5. adds up to 15 new recipes per source to `data/recipes.json` and commits the file. To fetch more in one go, press **Run workflow** and change "How many new recipes to fetch per site".

The app stores titles, ingredients, timings, nutrition, the photo address and a link. The method stays on the publisher's site behind a "Read the recipe on …" button, which keeps the published file clear of their copyrighted text.

All the sources are free to read, and no accounts, API keys or repository secrets are needed.

## Run it

Serve this folder over HTTPS. Turn on GitHub Pages (Settings → Pages → Deploy from branch → `main` / root) and it's at `https://<username>.github.io/<repo>/`. Locally: `npx serve .` or `python3 -m http.server`.

- `npm test`: parser, shopping list and scraper checks
- `npm run update-recipes`: fetch new recipes now
- `npm run build-offline`: re-sort the recipes already in the library without fetching anything

After changing app files, bump `VERSION` in `sw.js` so installed copies update. The weekly workflow does this for you.

## First Fret (guitar app)

`guitar/` holds a separate app that teaches beginner guitar and listens through the microphone. It's at `/guitar/` on the same site. It shares no code or data with Meal Match.

- **Learn:** seven levels, 31 lessons, from holding the guitar and reading tab to barre chords, blues and fingerstyle. Each level opens when the one before is done, or with "Skip ahead".
- **Listen:** names the note or chord being played, and tunes the guitar.
- **Songs:** 17 public-domain or original songs, as chords, tab or both. The app waits for each note, plays it, or scores playing in time. Learners can paste in their own chord sheets.

Where things are: `lib/content.js` (songs and lessons, with the notation explained at the top), `lib/detect.js` (note and chord recognition), `lib/player.js` (song player), `app.js` (screens). Only add songs that are out of copyright. `npm test` checks recognition against a synthesised guitar, and checks every song and lesson. After changing app files, bump `VERSION` in `guitar/sw.js`.
