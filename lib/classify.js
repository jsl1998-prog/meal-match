// Shared by the app (browser) and the weekly recipe updater (Node).
// Sorts a recipe into a meal (breakfast / lunch / dinner), a diet (vegan / veggie / fish / meat)
// and a cuisine, and spots things that aren't meals at all (desserts, drinks, baking, sauces).

export const MEALS = [
  { id: "breakfast", label: "Breakfast", icon: "🍳" },
  { id: "lunch", label: "Lunch", icon: "🥪" },
  { id: "dinner", label: "Dinner", icon: "🍽️" },
];

export const DIETS = [
  { id: "vegan", label: "Vegan", icon: "🌱" },
  { id: "veggie", label: "Veggie", icon: "🥕" },
  { id: "fish", label: "Fish", icon: "🐟" },
  { id: "meat", label: "Meat", icon: "🥩" },
];

// Each cuisine: words that point to it. Title/keyword hits count more than ingredient hits.
// Ingredient-only clues (soy sauce, feta...) are weaker, so a dish needs a couple of them.
export const CUISINES = [
  { id: "Italian", icon: "🇮🇹", words: ["italian", "pasta", "spaghetti", "penne", "linguine", "tagliatelle", "rigatoni", "pappardelle", "orecchiette", "fusilli", "lasagne", "lasagna", "risotto", "gnocchi", "pesto", "carbonara", "bolognese", "ragu", "arrabbiata", "puttanesca", "cacciatore", "saltimbocca", "focaccia", "pizza", "polenta", "parmigiana", "cannelloni", "ravioli", "tortellini", "minestrone", "bruschetta", "caponata", "osso buco", "arancini", "frittata", "panzanella", "farfalle", "conchiglie", "paccheri", "orzo"], weak: ["parmesan", "mozzarella", "ricotta", "mascarpone", "prosciutto", "pancetta", "pecorino", "burrata", "basil", "balsamic", "cavolo nero"] },
  { id: "Greek", icon: "🇬🇷", words: ["greek", "souvlaki", "moussaka", "gyros", "spanakopita", "tzatziki", "kleftiko", "stifado", "horiatiki", "gemista", "pastitsio", "keftedes", "dolmades"], weak: ["feta", "halloumi", "oregano", "kalamata"] },
  { id: "Spanish", icon: "🇪🇸", words: ["spanish", "paella", "tapas", "patatas bravas", "gazpacho", "romesco", "albondigas", "migas", "pisto", "fabada", "croquetas", "tortilla espanola", "spanish omelette", "catalan", "basque"], weak: ["chorizo", "smoked paprika", "manchego", "sherry vinegar", "saffron", "serrano"] },
  { id: "French", icon: "🇫🇷", words: ["french", "gratin", "dauphinoise", "bourguignon", "coq au vin", "ratatouille", "nicoise", "confit", "bearnaise", "cassoulet", "provencal", "croque", "quiche", "tartiflette", "boulangere", "bouillabaisse", "pistou", "galette", "beurre blanc", "fricassee", "rillettes", "normandy", "lyonnaise"], weak: ["gruyere", "comte", "tarragon", "dijon", "creme fraiche", "brie", "camembert", "puy lentils"] },
  { id: "Mediterranean", icon: "🫒", words: ["mediterranean", "provencal", "sicilian", "tuscan", "cypriot", "maltese"], weak: ["olives", "capers", "artichoke", "sun-dried tomato", "sundried tomato", "roasted peppers", "oregano", "feta", "lemon", "olive oil", "courgette", "aubergine"] },
  { id: "Middle Eastern", icon: "🧆", words: ["middle eastern", "lebanese", "persian", "iranian", "turkish", "israeli", "palestinian", "syrian", "levantine", "shawarma", "falafel", "hummus", "houmous", "tabbouleh", "fattoush", "shakshuka", "kofta", "kofte", "kebab", "maftoul", "freekeh", "mujadara", "baba ganoush", "labneh", "manakish", "fatteh", "musakhan", "pide", "lahmacun", "borek", "kibbeh"], weak: ["tahini", "za'atar", "zaatar", "sumac", "pomegranate molasses", "baharat", "dukkah", "pitta", "bulgur", "pomegranate", "aleppo", "urfa", "pul biber", "date syrup"] },
  { id: "North African", icon: "🍲", words: ["moroccan", "tunisian", "algerian", "egyptian", "north african", "tagine", "tajine", "chermoula", "harira", "koshari", "brik", "bastilla", "pastilla"], weak: ["ras el hanout", "harissa", "preserved lemon", "couscous", "apricots", "cinnamon"] },
  { id: "Indian", icon: "🍛", words: ["indian", "curry", "dal", "dhal", "daal", "tikka", "masala", "biryani", "korma", "saag", "sag aloo", "tandoori", "bhaji", "pakora", "samosa", "chana", "aloo", "vindaloo", "jalfrezi", "madras", "balti", "keema", "rogan josh", "dopiaza", "bhuna", "makhani", "butter chicken", "paneer", "kedgeree", "raita", "chaat", "dosa", "idli", "sambar", "kerala", "goan", "bengali", "punjabi", "kitchari", "khichdi", "pilau", "naan", "chapati", "paratha", "roti"], weak: ["garam masala", "turmeric", "curry leaves", "cumin seeds", "mustard seeds", "fenugreek", "cardamom", "ghee", "nigella seeds", "asafoetida", "coriander", "curry powder", "tamarind", "ginger", "chilli powder"] },
  { id: "Chinese", icon: "🥢", words: ["chinese", "sichuan", "szechuan", "cantonese", "hunan", "char siu", "kung pao", "chow mein", "lo mein", "chop suey", "dim sum", "dumplings", "wonton", "bao", "mapo", "sweet and sour", "sweet & sour", "black bean sauce", "egg fried rice", "fried rice", "crispy chilli beef", "hoisin duck", "peking", "dan dan", "congee", "lion's head", "hot and sour", "stir-fry", "stir fry", "stir-fried"], weak: ["soy sauce", "hoisin", "five-spice", "five spice", "oyster sauce", "shaoxing", "rice wine", "doubanjiang", "chilli oil", "chili oil", "star anise", "sichuan peppercorns", "pak choi", "bok choy", "water chestnuts", "black vinegar", "chinkiang", "sesame oil", "rice vinegar", "egg noodles", "spring onions", "ginger"] },
  { id: "Japanese", icon: "🍱", words: ["japanese", "teriyaki", "katsu", "ramen", "udon", "soba", "sushi", "tempura", "yakitori", "gyoza", "donburi", "okonomiyaki", "tonkatsu", "onigiri", "yakisoba", "miso soup", "chirashi", "karaage", "nikujaga", "oyakodon", "poke"], weak: ["miso", "mirin", "sake", "furikake", "dashi", "nori", "ponzu", "togarashi", "shichimi", "edamame", "pickled ginger", "wasabi", "panko", "kewpie", "yuzu", "sushi rice"] },
  { id: "Korean", icon: "🇰🇷", words: ["korean", "bibimbap", "bulgogi", "kimchi", "japchae", "tteokbokki", "galbi", "kimbap", "jjigae", "bossam", "korean fried chicken"], weak: ["gochujang", "gochugaru", "doenjang"] },
  { id: "Thai", icon: "🇹🇭", words: ["thai", "pad thai", "green curry", "red curry", "yellow curry", "massaman", "panang", "tom yum", "tom kha", "larb", "laab", "som tam", "pad see ew", "pad kra pao", "khao soi", "satay"], weak: ["fish sauce", "lemongrass", "thai basil", "kaffir lime", "makrut lime", "lime leaves", "galangal", "thai curry paste", "green curry paste", "red curry paste", "coconut milk", "rice noodles", "palm sugar", "bird's eye chilli"] },
  { id: "Vietnamese", icon: "🇻🇳", words: ["vietnamese", "pho", "banh mi", "bun cha", "nuoc cham", "summer rolls", "rice paper rolls", "bun bo"], weak: ["rice paper", "fish sauce", "vermicelli", "lemongrass"] },
  { id: "South East Asian", icon: "🍜", words: ["malaysian", "indonesian", "singapore", "filipino", "burmese", "laksa", "rendang", "nasi goreng", "mee goreng", "gado gado", "adobo", "sambal", "char kway teow", "satay", "laab", "mohinga"], weak: ["kecap manis", "shrimp paste", "belacan", "candlenut", "pandan", "tamarind"] },
  { id: "Mexican", icon: "🌮", words: ["mexican", "tex-mex", "taco", "tacos", "burrito", "enchilada", "enchiladas", "quesadilla", "fajita", "fajitas", "nachos", "guacamole", "salsa", "chilli con carne", "chili con carne", "pico de gallo", "tostada", "tostadas", "mole", "huevos rancheros", "chilaquiles", "carnitas", "barbacoa", "elote", "pozole", "tinga", "refried beans"], weak: ["tortilla", "tortillas", "chipotle", "jalapeno", "black beans", "lime", "avocado", "coriander", "cumin", "sweetcorn", "ancho", "smoked paprika", "kidney beans"] },
  { id: "American", icon: "🍔", words: ["american", "burger", "burgers", "cheeseburger", "mac and cheese", "mac 'n' cheese", "mac & cheese", "bbq", "barbecue", "pulled pork", "buffalo", "cornbread", "hot dog", "sloppy joe", "cajun", "creole", "gumbo", "jambalaya", "philly", "meatloaf", "clam chowder", "cobb salad", "pancakes", "waffles", "hash browns", "grits", "ranch", "nashville", "southern fried", "fried chicken", "coleslaw", "brisket", "reuben", "po' boy", "biscuits and gravy"], weak: ["maple syrup", "cheddar", "pickles", "hot sauce", "smoked paprika", "brioche buns", "burger buns", "ketchup"] },
  { id: "British", icon: "🇬🇧", words: ["british", "english", "scottish", "welsh", "irish", "shepherd's pie", "shepherds pie", "cottage pie", "fish pie", "toad in the hole", "sausage and mash", "bangers", "fish and chips", "fish & chips", "ploughman's", "kedgeree", "scotch egg", "rarebit", "full english", "jacket potato", "jacket potatoes", "yorkshire pudding", "bubble and squeak", "cornish pasty", "pasty", "pie and mash", "steak pie", "chicken pie", "hotpot", "lancashire", "toastie", "roast chicken", "sunday roast", "roast beef", "bacon sandwich", "beans on toast", "cauliflower cheese", "colcannon", "stovies", "cullen skink", "porridge", "crumpets", "kippers", "pork pie", "faggots", "scouse", "stew and dumplings", "dumplings"], weak: ["pie", "ale", "stout", "worcestershire sauce", "mustard", "cheddar", "swede", "parsnip", "leeks", "peas", "gravy", "mashed potato", "mash"] },
  { id: "Caribbean", icon: "🌴", words: ["caribbean", "jamaican", "trinidadian", "jerk", "rice and peas", "rice & peas", "curry goat", "ackee", "saltfish", "roti", "doubles", "callaloo", "oxtail", "escovitch", "pepperpot"], weak: ["scotch bonnet", "plantain", "allspice", "pimento", "kidney beans", "coconut milk", "thyme"] },
];
export const CUISINE_OTHER = { id: "Other", icon: "🌍" };
export const cuisineInfo = id => CUISINES.find(c => c.id === id) || CUISINE_OTHER;

// ---------- text helpers ----------

export function norm(s) {
  return String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’‘]/g, "'").replace(/\s+/g, " ");
}
const esc = w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Whole-word, plural-tolerant match: "taco" matches "tacos", "dal" doesn't match "dalston".
const wordRe = words => new RegExp(`(?:^|[^a-z])(?:${words.map(esc).join("|")})(?:e?s)?(?![a-z])`);
const has = (text, words) => wordRe(words).test(text);
const count = (text, words) => words.reduce((n, w) => n + (wordRe([w]).test(text) ? 1 : 0), 0);

// ---------- diet ----------

const MEAT = ["chicken", "beef", "pork", "lamb", "mutton", "goat", "veal", "venison", "duck", "goose", "turkey", "pheasant", "partridge", "rabbit", "guinea fowl", "quail",
  "bacon", "pancetta", "lardons", "ham", "gammon", "prosciutto", "parma ham", "serrano ham", "salami", "chorizo", "nduja", "'nduja", "sausage", "sausagemeat", "sausage meat",
  "mince", "steak", "brisket", "oxtail", "liver", "kidneys", "black pudding", "pepperoni", "meatballs", "bresaola", "speck", "mortadella", "merguez", "salt beef", "corned beef",
  "pulled pork", "spare ribs", "pork ribs", "beef ribs", "baby back ribs", "lard", "suet", "gelatine", "bone broth", "chicken stock", "beef stock", "lamb stock", "ham stock", "chicken broth", "beef broth", "pork belly", "short rib", "osso buco"];
const FISH = ["fish", "salmon", "cod", "haddock", "hake", "pollock", "pollack", "sea bass", "seabass", "sea bream", "bream", "trout", "tuna", "mackerel", "sardines", "sardine", "anchovy", "anchovies",
  "prawn", "prawns", "shrimp", "crab", "lobster", "mussels", "clams", "scallops", "squid", "calamari", "octopus", "monkfish", "plaice", "sole", "halibut", "tilapia", "basa", "coley",
  "kippers", "fishcakes", "fish cakes", "fish fingers", "smoked haddock", "langoustine", "crayfish", "cockles", "oysters", "whitebait", "fish sauce", "fish stock", "dashi", "bonito", "shrimp paste", "nam pla", "worcestershire sauce", "caesar dressing", "caviar", "roe", "swordfish", "snapper", "gurnard", "turbot", "skate", "eel", "seafood"];
// Animal products that rule out vegan (but not veggie).
const DAIRY_EGG = ["egg", "eggs", "egg yolk", "egg yolks", "egg white", "egg whites", "milk", "butter", "buttermilk", "cream", "double cream", "single cream", "soured cream", "sour cream", "creme fraiche",
  "yogurt", "yoghurt", "labneh", "kefir", "ghee", "honey", "cheese", "cheddar", "parmesan", "parmigiano", "pecorino", "grana padano", "mozzarella", "burrata", "feta", "halloumi", "paneer", "ricotta",
  "mascarpone", "goat's cheese", "goats' cheese", "goats cheese", "gruyere", "comte", "emmental", "brie", "camembert", "stilton", "gorgonzola", "dolcelatte", "taleggio", "manchego", "fontina", "provolone",
  "cream cheese", "cottage cheese", "quark", "mayonnaise", "mayo", "aioli", "custard", "condensed milk", "evaporated milk", "brioche", "egg noodles", "fresh pasta", "meringue", "whey"];
// Plant-based look-alikes (oat milk, butter beans, vegetable stock...) are removed before checking.
function stripPlantSafe(line) {
  return line
    .replace(/\b(?:goat'?s'?|goat|sheep'?s'?|cow'?s'?|buffalo)\s+(cheese|milk|curd|yogurt|yoghurt|butter|feta)\b/g, "$1")
    .replace(/\b(?:duck|quail|hen'?s?)\s+eggs?\b/g, "eggs")
    .replace(/\blamb'?s lettuce\b|\bchicken of the woods\b|\bhen of the woods\b/g, " ")
    .replace(/\b(?:cauliflower|celeriac|cabbage|aubergine|mushroom|portobello|tofu|squash|halloumi|beetroot)\s+steaks?\b/g, " ")
    .replace(/\b(tuna|salmon|swordfish|cod|fish)\s+steaks?\b/g, "$1")
    .replace(/\bribs removed\b|\bribs? of celery\b|\bcelery ribs?\b|\bkale ribs?\b/g, " ")
    .replace(/\b(?:vegan|plant[- ]based|dairy[- ]free|non[- ]dairy|meat[- ]free|vegetarian|veggie|quorn|soya|soy|oat|almond|coconut|cashew|rice|hemp)\s+(?:milk|butter|cream|cheese|yogurt|yoghurt|mayo|mayonnaise|egg|eggs|mince|sausages?|burgers?|bacon|chicken|fish sauce|feta|parmesan|cheddar|mozzarella|creme fraiche|yogurt|custard|ghee)\b/g, " ")
    .replace(/\b(?:peanut|almond|cashew|nut|seed|cocoa|shea|apple|sunflower|pumpkin|hazelnut|pistachio)\s+butter\b/g, " ")
    .replace(/\bbutter\s*(?:beans?|nut squash|lettuce|head)\b|\bbutternut\b|\bcream of tartar\b|\bcream crackers?\b|\bcoconut (?:milk|cream|yogurt|yoghurt)\b/g, " ")
    .replace(/\b(?:vegetable|veg|mushroom|miso|dashi-free|vegan)\s+(?:stock|broth|bouillon)\b/g, " ")
    .replace(/\begg[- ]free\b|\begg replacer\b|\bvegan egg\b|\baquafaba\b|\bflax egg\b/g, " ")
    .replace(/\bfish[- ]free\b|\bvegan fish sauce\b/g, " ")
    .replace(/\b(?:chicken|beef)[- ]style\b/g, " ")
    .replace(/\bvegetarian (?:hard cheese|worcestershire sauce)\b/g, "cheese")
    .replace(/\bmushroom ketchup\b/g, " ");
}

export function dietOf(ingredients = [], text = "") {
  const lines = ingredients.map(l => stripPlantSafe(norm(l)));
  const all = lines.join(" | ");
  const t = norm(text);
  if (has(all, MEAT)) return "meat";
  if (has(all, FISH)) return "fish";
  if (has(all, DAIRY_EGG)) {
    // A publisher calling it vegan wins when the only "dairy" is something ambiguous like "cream" or "butter".
    if (/\bvegan\b/.test(t) && !has(all, ["egg", "eggs", "honey", "cheese", "parmesan", "feta", "mozzarella", "paneer", "halloumi", "yogurt", "yoghurt", "milk"])) return "vegan";
    return "veggie";
  }
  return "vegan";
}

// ---------- course & meal ----------

const DRINK = ["cocktail", "cocktails", "mocktail", "smoothie", "milkshake", "lemonade", "punch", "spritz", "martini", "negroni", "margarita", "mojito", "daiquiri", "old fashioned", "sangria", "gin and tonic", "hot chocolate", "latte", "eggnog", "cordial", "iced tea", "frappe", "julep", "sour", "toddy", "mulled wine", "liqueur", "highball", "fizz", "bellini", "drink", "drinks"];
const DESSERT = ["cake", "cakes", "cheesecake", "cupcake", "cupcakes", "brownie", "brownies", "blondie", "blondies", "cookie", "cookies", "biscuit", "biscuits", "shortbread", "tarte tatin", "pudding",
  "crumble", "cobbler", "trifle", "pavlova", "meringue", "meringues", "mousse", "custard", "ice cream", "gelato", "sorbet", "semifreddo", "parfait", "tiramisu", "panna cotta", "creme brulee", "souffle",
  "fudge", "truffles", "toffee", "caramel", "jelly", "fool", "eton mess", "roulade", "sponge", "gateau", "torte", "frangipane", "macarons", "flapjack", "flapjacks", "doughnut", "doughnuts", "churros",
  "profiteroles", "eclairs", "baklava", "strudel", "mince pies", "stollen", "panettone", "pie", "tart", "tarts", "compote", "poached pears", "affogato", "sundae", "granita", "posset", "clafoutis", "bakewell",
  "madeleines", "financiers", "marzipan", "dessert", "desserts", "rocky road", "banoffee", "sticky toffee", "frozen yogurt", "lolly", "lollies", "chocolate bark", "crepes suzette"];
const BAKING = ["bread", "breads", "buns", "bun", "loaf", "loaves", "scones", "scone", "focaccia", "brioche", "sourdough", "babka", "cinnamon rolls", "croissants", "pastries", "danish", "muffins", "crackers",
  "granola bars", "energy balls", "bliss balls", "traybake bars", "soda bread", "bagels", "pretzels", "biscotti", "oatcakes"];
const CONDIMENT = ["jam", "marmalade", "curd", "chutney", "pickle", "pickles", "relish", "ketchup", "dressing", "vinaigrette", "marinade", "stock", "broth base", "gravy", "sauce", "salsa verde", "chimichurri",
  "dip", "spice mix", "spice blend", "seasoning", "rub", "pesto", "butter", "salt", "syrup", "sprinkles", "crisps", "mayonnaise", "aioli", "hot sauce", "chilli oil", "chili oil", "paste", "oil"];
// Dish forms that make a bread or sauce title a meal ("chicken & pesto sandwich", "flatbread pizza").
const MEAL_FORMS = ["sandwich", "sandwiches", "toastie", "toast", "burger", "burgers", "pizza", "salad", "soup", "stew", "pasta", "noodles", "rice", "curry", "bowl", "wrap", "wraps", "pie", "traybake", "bake",
  "with", "and", "&", "chicken", "beef", "pork", "lamb", "fish", "salmon", "prawns", "tofu", "eggs", "egg", "sausage", "sausages", "meatballs", "steak", "halloumi", "beans", "lentils", "chickpeas"];
// Words that make a dish a proper savoury meal even if a dessert word appears (e.g. "tomato tart", "steak pie", "black pudding hash").
const SAVOURY = ["chicken", "beef", "pork", "lamb", "sausage", "bacon", "ham", "fish", "salmon", "prawn", "tuna", "cod", "haddock", "mushroom", "tomato", "onion", "leek", "cheese", "cheddar", "feta",
  "goat's cheese", "spinach", "potato", "squash", "pumpkin", "courgette", "aubergine", "pepper", "lentil", "chickpea", "bean", "tofu", "egg", "eggs", "pasta", "noodle", "curry", "steak",
  "black pudding", "yorkshire pudding", "chorizo", "veg", "vegetable", "vegetables", "kale", "broccoli", "cauliflower", "asparagus", "pea", "peas", "sweetcorn", "pancetta", "shallot", "garlic",
  "chilli", "herb", "salad", "soup", "stew", "cottage", "shepherd's", "fish pie", "pork pie", "pasty", "quiche", "pizza", "sandwich", "toastie", "wrap", "burger", "kebab",
  "dumplings", "naan", "dal", "falafel", "shakshuka", "frittata", "omelette", "hash", "gratin", "risotto", "lasagne", "traybake", "roast", "meatballs", "taco", "ragu", "game", "venison", "duck", "turkey"];
const SAVOURY_INGREDIENT = ["onion", "onions", "garlic", "shallot", "shallots", "stock", "chicken", "beef", "pork", "lamb", "bacon", "fish", "salmon", "prawns", "cheddar", "parmesan", "feta", "tomatoes",
  "chilli", "chillies", "cumin", "soy sauce", "spinach", "potatoes", "leeks", "mushrooms", "peppers", "courgettes", "lentils", "chickpeas", "beans", "tofu", "pasta", "noodles", "kale", "anchovies", "sausages"];
const SWEET_INGREDIENT = ["caster sugar", "icing sugar", "granulated sugar", "brown sugar", "muscovado", "demerara", "golden syrup", "maple syrup", "chocolate", "cocoa", "marzipan", "custard", "vanilla",
  "condensed milk", "jam", "treacle", "self-raising flour", "baking powder", "bicarbonate", "almond extract", "mixed spice", "sultanas", "raisins", "glace cherries", "ground almonds", "sugar"];
const SWEET_BREAKFAST = ["pancake", "pancakes", "porridge", "granola", "overnight oats", "bircher", "waffle", "waffles", "french toast", "chia", "smoothie bowl", "yogurt bowl", "yoghurt bowl", "muesli", "crepes"];

const BREAKFAST = ["breakfast", "brunch", "porridge", "oats", "overnight oats", "bircher", "granola", "muesli", "pancake", "pancakes", "crepes", "waffle", "waffles", "french toast", "eggs benedict",
  "eggs florentine", "eggs royale", "scrambled eggs", "poached eggs", "fried eggs", "boiled eggs", "dippy eggs", "shakshuka", "shakshouka", "huevos rancheros", "full english", "fry-up", "fry up", "kedgeree",
  "breakfast burrito", "smoothie bowl", "acai", "chia pudding", "yogurt bowl", "yoghurt bowl", "bagel", "bagels", "breakfast muffins", "baked eggs", "turkish eggs", "cilbir", "menemen", "egg muffins",
  "avocado toast", "avo toast", "mushrooms on toast", "beans on toast", "hash browns", "breakfast hash", "omelette", "frittata", "kippers", "crumpets", "congee", "chilaquiles"];
const LUNCH = ["lunch", "lunchbox", "packed lunch", "salad", "salads", "soup", "soups", "sandwich", "sandwiches", "sarnie", "toastie", "toasties", "wrap", "wraps", "panini", "baguette", "bagel", "bagels",
  "quesadilla", "flatbread", "flatbreads", "bruschetta", "crostini", "buddha bowl", "grain bowl", "poke", "poke bowl", "rice bowl", "noodle salad", "pasta salad", "couscous salad", "frittata", "quiche",
  "omelette", "tortilla", "jacket potato", "jacket potatoes", "pitta", "pittas", "banh mi", "summer rolls", "rice paper rolls", "sushi", "onigiri", "fritters", "falafel", "hummus", "houmous", "on toast",
  "rarebit", "croque", "ploughman's", "scotch egg", "sausage roll", "pasty", "pasties", "burrito bowl", "taco salad", "nicoise", "caesar", "tabbouleh", "fattoush", "panzanella", "gazpacho", "dal", "laksa", "ramen", "pho", "noodle soup", "chowder", "broth", "bowl", "bowls"];
const DINNER = ["dinner", "supper", "main", "mains", "main course", "traybake", "tray bake", "curry", "stew", "casserole", "pie", "roast", "lasagne", "risotto", "chilli", "bake", "tagine", "pasta",
  "spaghetti", "steak", "stir-fry", "stir fry", "fajitas", "burger", "burgers", "meatballs", "biryani", "korma", "tikka", "massaman", "hotpot", "ragu", "bolognese", "gnocchi", "paella", "noodles", "katsu",
  "teriyaki", "kebabs", "kebab", "skewers", "schnitzel", "goulash", "chilli con carne", "enchiladas", "cottage pie", "shepherd's pie", "fish pie", "sausages", "mash", "one-pot", "one pot", "family"];

// Returns "main", "dessert", "drink" or "other" (sauces, baking, condiments...).
export function courseOf({ title = "", ingredients = [], category = "", keywords = "" }) {
  const t = norm(title), cat = norm([].concat(category).join(" ")), kw = norm([].concat(keywords).join(" "));
  const ing = norm(ingredients.join(" | "));
  const savouryTitle = has(t, SAVOURY);
  const savouryIng = count(ing, SAVOURY_INGREDIENT);
  const sweetIng = count(ing, SWEET_INGREDIENT);

  if (/\b(drinks?|cocktails?|beverages?)\b/.test(cat)) return "drink";
  if (has(t, DRINK) && !/sour cream|sourdough|sweet (and|&) sour|punchy/.test(t) && !savouryTitle && savouryIng <= 1) return "drink";
  if (/\b(desserts?|puddings?|baking|cakes?|treats?|afternoon tea|biscuits?|sweets?|breads?|condiments?|sauces?|dressings?|preserves?|drinks?)\b/.test(cat) && !/\b(main|dinner|lunch|breakfast|brunch|supper|starter|side)\b/.test(cat)) {
    return /\b(desserts?|puddings?|cakes?|treats?|sweets?)\b/.test(cat) ? "dessert" : "other";
  }
  if (has(t, SWEET_BREAKFAST)) return "main";
  if (has(t, DESSERT)) {
    // "Rice pudding" or "plum tart" are desserts even with "rice" in the name: look at what goes in.
    if (sweetIng >= 2 && savouryIng <= 1) return "dessert";
    if (!savouryTitle && savouryIng < 3) return "dessert";
  }
  if (has(t, BAKING) && !has(t, BREAKFAST) && !has(t, MEAL_FORMS.filter(w => !["and", "&", "with", "egg", "eggs"].includes(w)))) return "other";
  // A title that ends in "sauce", "pesto", "dressing"... and has no main ingredient in it is a component, not a meal.
  const lastWords = t.replace(/[^a-z' &-]/g, " ").trim().split(" ").slice(-2).join(" ");
  if (has(lastWords, CONDIMENT) && !has(t, MEAL_FORMS) && ingredients.length <= 12) return "other";
  // A plate of mostly sugar, flour and butter with nothing savoury is a dessert whatever it's called.
  if (sweetIng >= 3 && savouryIng === 0) return "dessert";
  if (/\b(dessert|baking|cake)\b/.test(kw) && savouryIng === 0) return "dessert";
  return "main";
}

export function mealsOf({ title = "", ingredients = [], category = "", keywords = "", description = "", hint = [] }) {
  const t = norm(title), cat = norm([].concat(category).join(" ")), kw = norm([].concat(keywords).join(" ")), d = norm(description);
  const meals = new Set([].concat(hint || []));
  if (/\b(breakfast|brunch)\b/.test(cat) || has(t, BREAKFAST) || /\b(breakfast|brunch)\b/.test(kw)) meals.add("breakfast");
  if (/\blunch\b/.test(cat) || has(t, LUNCH) || /\b(lunch|lunchbox)\b/.test(kw) || /\b(for|at|as a) lunch\b/.test(d)) meals.add("lunch");
  if (/\b(dinner|main|supper)\b/.test(cat) || has(t, DINNER) || /\b(dinner|supper|midweek meal|weeknight)\b/.test(kw + " " + d)) meals.add("dinner");
  // Light egg dishes, frittatas and omelettes work for both breakfast and lunch.
  if (meals.has("breakfast") && has(t, ["omelette", "frittata", "shakshuka", "baked eggs", "turkish eggs", "huevos rancheros", "chilaquiles"])) meals.add("lunch");
  // Hearty soups, salads with protein and noodle bowls double as dinner.
  if (meals.has("lunch") && !meals.has("dinner") && has(t, ["soup", "salad", "bowl", "ramen", "laksa", "pho", "dal", "noodle"]) && has(norm(ingredients.join(" ")), ["chicken", "beef", "pork", "lamb", "salmon", "prawns", "tofu", "lentils", "chickpeas", "beans", "noodles", "rice", "halloumi", "steak", "fish"])) meals.add("dinner");
  if (!meals.size) meals.add("dinner");
  return MEALS.map(m => m.id).filter(id => meals.has(id));
}

// ---------- cuisine ----------

const CUISINE_ALIASES = {
  italian: "Italian", sicilian: "Italian", tuscan: "Italian", greek: "Greek", cypriot: "Greek", spanish: "Spanish", catalan: "Spanish", french: "French", mediterranean: "Mediterranean",
  "middle eastern": "Middle Eastern", lebanese: "Middle Eastern", turkish: "Middle Eastern", persian: "Middle Eastern", israeli: "Middle Eastern", levantine: "Middle Eastern", syrian: "Middle Eastern",
  moroccan: "North African", "north african": "North African", tunisian: "North African", indian: "Indian", "sri lankan": "Indian", pakistani: "Indian", bangladeshi: "Indian", nepalese: "Indian",
  chinese: "Chinese", sichuan: "Chinese", cantonese: "Chinese", japanese: "Japanese", korean: "Korean", thai: "Thai", vietnamese: "Vietnamese", malaysian: "South East Asian", indonesian: "South East Asian",
  filipino: "South East Asian", singaporean: "South East Asian", "south east asian": "South East Asian", "southeast asian": "South East Asian", asian: null,
  mexican: "Mexican", "tex-mex": "Mexican", american: "American", "north american": "American", cajun: "American", british: "British", english: "British", scottish: "British", welsh: "British", irish: "British",
  caribbean: "Caribbean", jamaican: "Caribbean",
};

export function cuisineOf({ title = "", ingredients = [], cuisine = "", keywords = "", description = "", hint = "" }) {
  for (const c of [].concat(cuisine || [])) {
    const k = norm(c).trim();
    if (CUISINE_ALIASES[k]) return CUISINE_ALIASES[k];
  }
  let t = norm(title);
  const kw = norm([].concat(keywords).join(" ")), d = norm(description), ing = norm(ingredients.join(" | "));
  // A title that names the cuisine ("Chinese chicken curry", "Thai fish cakes") settles it.
  const named = t.replace(/french (toast|beans|dressing|fries|mustard|onion)|english (muffins?|mustard)|greek(-style)? (yogurt|yoghurt)|thai basil|turkish delight|swiss chard|brazil nuts?|mexican-style/g, " ");
  for (const [name, id] of Object.entries(CUISINE_ALIASES)) if (id && wordRe([name]).test(named)) return id;
  t = named;
  const scores = new Map();
  for (const c of CUISINES) {
    let s = count(t, c.words) * 4 + count(kw, c.words) * 2 + count(d, c.words) * 1.5 + count(ing, c.words) * 0.5 + count(ing, c.weak) * 0.75 + count(t, c.weak) * 1;
    if (c.id === hint) s += 3;
    if (s) scores.set(c.id, s);
  }
  // "Curry" alone could be Thai, Japanese or Caribbean: let their specific clues win.
  if (scores.has("Indian") && /\bcurry\b/.test(t)) {
    for (const other of ["Thai", "Japanese", "Caribbean", "South East Asian"]) if ((scores.get(other) || 0) >= 2) scores.set("Indian", (scores.get("Indian") || 0) - 4);
  }
  // Mediterranean is the umbrella: only use it when no specific Mediterranean cuisine stands out.
  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  const [best, bestScore] = ranked[0] || [];
  if (!best || bestScore < 2) return CUISINE_OTHER.id;
  if (best === "Mediterranean") {
    const specific = ranked.find(([id, s]) => ["Italian", "Greek", "Spanish", "French"].includes(id) && s >= 3);
    if (specific) return specific[0];
  }
  return best;
}

// ---------- everything at once ----------

export function classify(r, hints = {}) {
  const base = {
    title: r.title, ingredients: r.ingredients || [], description: r.description || "",
    category: hints.category ?? r.hints?.category ?? "", keywords: hints.keywords ?? r.hints?.keywords ?? (r.tags || []).join(", "),
    cuisine: hints.cuisine ?? r.hints?.cuisine ?? "",
  };
  return {
    course: courseOf(base),
    meals: mealsOf({ ...base, hint: hints.meal ?? r.hints?.meal }),
    diet: dietOf(base.ingredients, `${r.title} ${base.keywords} ${base.category}`),
    cuisine: cuisineOf({ ...base, hint: hints.cuisineHint ?? r.hints?.cuisineHint }),
  };
}
