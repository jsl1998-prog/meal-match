// Shared by the app (browser) and the weekly recipe updater (Node).
// Parses ingredient lines ("2 x 400g cans chopped tomatoes"), sorts them into
// shopping categories, merges them into a shopping list and estimates nutrition.

export const CATEGORIES = [
  { id: "veg", label: "Fruit & veg", icon: "🥬" },
  { id: "meat", label: "Meat & fish", icon: "🥩" },
  { id: "store", label: "Stored", hint: "cupboard & fridge", icon: "🥫" },
  { id: "frozen", label: "Frozen", icon: "🧊" },
];

// [name, category, per-100g: kcal, protein, carbs, fat, saturates, fibre, sugar, salt, extras, aliases]
// extras: grams for one "each" (piece), plus optional can / bunch / handful / bag sizes.
const N = (kcal, protein, carbs, fat, saturates, fibre, sugar, salt) => ({ kcal, protein, carbs, fat, saturates, fibre, sugar, salt });
const HERB = N(36, 3, 6, 0.6, 0, 3.3, 0.9, 0);
const SPICE = N(330, 13, 45, 12, 1, 30, 3, 0.2);
const NUT = N(600, 20, 15, 52, 5, 8, 4, 0);
const BEAN = N(100, 7, 13, 0.5, 0.1, 6, 1, 0.3);
const OIL = N(884, 0, 0, 100, 14, 0, 0, 0);
const PASTA = N(357, 12, 72, 1.5, 0.3, 3, 3, 0);

const DB_RAW = [
  // Fruit & veg
  ["Onions", "veg", N(40, 1.1, 9, 0.1, 0, 1.7, 4.2, 0), { each: 150 }, ["onion", "onions", "brown onion", "white onion", "yellow onion"]],
  ["Red onions", "veg", N(40, 1.1, 9, 0.1, 0, 1.7, 4.2, 0), { each: 150 }, ["red onion", "red onions"]],
  ["Shallots", "veg", N(72, 2.5, 17, 0.1, 0, 3.2, 8, 0), { each: 30 }, ["shallot", "shallots", "banana shallot", "banana shallots"]],
  ["Spring onions", "veg", N(32, 1.8, 7, 0.2, 0, 2.6, 2.3, 0), { each: 15, bunch: 100 }, ["spring onion", "spring onions", "scallion", "scallions", "green onions"]],
  ["Garlic", "veg", N(149, 6.4, 33, 0.5, 0.1, 2.1, 1, 0), { each: 5, bulb: 50 }, ["garlic", "garlic clove", "garlic cloves", "cloves garlic"]],
  ["Ginger", "veg", N(80, 1.8, 18, 0.8, 0.2, 2, 1.7, 0), { each: 15 }, ["ginger", "fresh ginger", "root ginger"]],
  ["Carrots", "veg", N(41, 0.9, 10, 0.2, 0, 2.8, 4.7, 0.1), { each: 80 }, ["carrot", "carrots"]],
  ["Celery", "veg", N(16, 0.7, 3, 0.2, 0, 1.6, 1.3, 0.2), { each: 40 }, ["celery", "celery stick", "celery sticks"]],
  ["Potatoes", "veg", N(77, 2, 17, 0.1, 0, 2.2, 0.8, 0), { each: 200 }, ["potato", "potatoes", "new potatoes", "baby potatoes", "maris piper", "charlotte potatoes", "floury potatoes", "waxy potatoes"]],
  ["Sweet potatoes", "veg", N(86, 1.6, 20, 0.1, 0, 3, 4.2, 0.1), { each: 250 }, ["sweet potato", "sweet potatoes"]],
  ["Peppers", "veg", N(31, 1, 6, 0.3, 0, 2.1, 4.2, 0), { each: 160 }, ["pepper", "peppers", "red pepper", "red peppers", "yellow pepper", "yellow peppers", "green pepper", "green peppers", "orange pepper", "bell pepper", "bell peppers", "romano pepper", "romano peppers"]],
  ["Chillies", "veg", N(40, 1.9, 9, 0.4, 0, 1.5, 5, 0), { each: 10 }, ["chilli", "chillies", "red chilli", "red chillies", "green chilli", "green chillies", "bird's eye chilli", "jalapeno", "jalapenos", "scotch bonnet"]],
  ["Tomatoes", "veg", N(18, 0.9, 3.9, 0.2, 0, 1.2, 2.6, 0), { each: 120 }, ["tomato", "tomatoes", "vine tomatoes", "plum tomato", "ripe tomatoes"]],
  ["Cherry tomatoes", "veg", N(18, 0.9, 3.9, 0.2, 0, 1.2, 2.6, 0), { each: 15 }, ["cherry tomatoes", "cherry tomato", "baby plum tomatoes"]],
  ["Cucumber", "veg", N(15, 0.7, 3.6, 0.1, 0, 0.5, 1.7, 0), { each: 300 }, ["cucumber", "cucumbers"]],
  ["Courgettes", "veg", N(17, 1.2, 3, 0.3, 0, 1, 2.5, 0), { each: 200 }, ["courgette", "courgettes", "zucchini"]],
  ["Aubergines", "veg", N(25, 1, 6, 0.2, 0, 3, 3.5, 0), { each: 300 }, ["aubergine", "aubergines", "eggplant"]],
  ["Mushrooms", "veg", N(22, 3.1, 3.3, 0.3, 0, 1, 2, 0), { each: 20 }, ["mushroom", "mushrooms", "chestnut mushrooms", "button mushrooms", "portobello mushrooms", "shiitake mushrooms", "oyster mushrooms"]],
  ["Spinach", "veg", N(23, 2.9, 3.6, 0.4, 0, 2.2, 0.4, 0.2), { bag: 200, handful: 30 }, ["spinach", "baby spinach"]],
  ["Kale", "veg", N(49, 4.3, 9, 0.9, 0, 3.6, 2.3, 0.1), { bag: 200, handful: 30 }, ["kale", "cavolo nero"]],
  ["Broccoli", "veg", N(34, 2.8, 7, 0.4, 0, 2.6, 1.7, 0), { each: 350 }, ["broccoli", "tenderstem broccoli", "tenderstem", "purple sprouting broccoli"]],
  ["Cauliflower", "veg", N(25, 1.9, 5, 0.3, 0, 2, 1.9, 0), { each: 600 }, ["cauliflower"]],
  ["Cabbage", "veg", N(25, 1.3, 6, 0.1, 0, 2.5, 3.2, 0), { each: 900 }, ["cabbage", "red cabbage", "savoy cabbage", "white cabbage", "pak choi", "bok choy", "hispi cabbage"]],
  ["Salad leaves", "veg", N(15, 1.4, 2.9, 0.2, 0, 1.3, 0.8, 0), { each: 300, bag: 100, handful: 20 }, ["lettuce", "little gem", "little gem lettuce", "rocket", "salad leaves", "mixed leaves", "watercress", "romaine"]],
  ["Leeks", "veg", N(61, 1.5, 14, 0.3, 0, 1.8, 3.9, 0), { each: 200 }, ["leek", "leeks"]],
  ["Butternut squash", "veg", N(45, 1, 12, 0.1, 0, 2, 2.2, 0), { each: 1000 }, ["butternut squash", "squash", "pumpkin"]],
  ["Avocados", "veg", N(160, 2, 9, 15, 2.1, 6.7, 0.7, 0), { each: 150 }, ["avocado", "avocados"]],
  ["Lemons", "veg", N(29, 1.1, 9, 0.3, 0, 2.8, 2.5, 0), { each: 100 }, ["lemon", "lemons", "lemon juice", "lemon zest", "preserved lemon", "preserved lemons"]],
  ["Limes", "veg", N(30, 0.7, 10, 0.2, 0, 2.8, 1.7, 0), { each: 65 }, ["lime", "limes", "lime juice", "lime zest"]],
  ["Apples", "veg", N(52, 0.3, 14, 0.2, 0, 2.4, 10, 0), { each: 150 }, ["apple", "apples"]],
  ["Bananas", "veg", N(89, 1.1, 23, 0.3, 0.1, 2.6, 12, 0), { each: 120 }, ["banana", "bananas"]],
  ["Berries", "veg", N(50, 0.8, 12, 0.3, 0, 3, 8, 0), { handful: 60 }, ["berries", "blueberries", "raspberries", "strawberries", "blackberries"]],
  ["Green beans", "veg", N(31, 1.8, 7, 0.2, 0, 2.7, 3.3, 0), { handful: 60 }, ["green beans", "fine beans", "runner beans", "french beans", "mangetout", "sugar snap peas"]],
  ["Beetroot", "veg", N(43, 1.6, 10, 0.2, 0, 2.8, 7, 0.2), { each: 100 }, ["beetroot", "beetroots", "beets"]],
  ["Fennel", "veg", N(31, 1.2, 7, 0.2, 0, 3.1, 3.9, 0.1), { each: 250 }, ["fennel", "fennel bulb", "fennel bulbs"]],
  ["Pomegranate", "veg", N(83, 1.7, 19, 1.2, 0, 4, 14, 0), { each: 250 }, ["pomegranate", "pomegranate seeds"]],
  ["Fresh herbs", "veg", HERB, { each: 1, bunch: 30, handful: 10 }, ["coriander", "fresh coriander", "coriander leaves", "parsley", "flat-leaf parsley", "basil", "basil leaves", "mint", "mint leaves", "dill", "thyme", "fresh thyme", "thyme sprigs", "rosemary", "rosemary sprigs", "chives", "sage", "sage leaves", "tarragon", "herbs", "fresh herbs"]],

  // Meat & fish
  ["Chicken breasts", "meat", N(120, 23, 0, 2.6, 0.6, 0, 0, 0.2), { each: 160 }, ["chicken breast", "chicken breasts", "chicken breast fillets", "chicken fillets", "chicken"]],
  ["Chicken thighs", "meat", N(177, 18, 0, 11, 3, 0, 0, 0.2), { each: 100 }, ["chicken thigh", "chicken thighs", "chicken thigh fillets", "boneless chicken thighs", "chicken legs", "chicken drumsticks", "whole chicken"]],
  ["Beef mince", "meat", N(200, 19, 0, 13, 5.5, 0, 0, 0.2), {}, ["beef mince", "minced beef", "lean beef mince", "ground beef"]],
  ["Beef steak", "meat", N(190, 27, 0, 9, 3.6, 0, 0, 0.1), { each: 220 }, ["steak", "steaks", "sirloin steak", "rump steak", "beef steak", "flank steak", "bavette", "braising steak", "stewing beef", "beef brisket", "beef"]],
  ["Pork mince", "meat", N(230, 18, 0, 17, 6.5, 0, 0, 0.2), {}, ["pork mince", "minced pork"]],
  ["Pork", "meat", N(120, 22, 0, 3.5, 1.2, 0, 0, 0.1), { each: 150 }, ["pork tenderloin", "pork fillet", "pork loin", "pork chops", "pork shoulder", "pork belly", "pork steaks", "pork"]],
  ["Sausages", "meat", N(280, 13, 6, 22, 8, 1, 2, 1.6), { each: 65 }, ["sausage", "sausages", "pork sausages"]],
  ["Bacon", "meat", N(290, 15, 1, 25, 9, 0, 0, 3), { each: 25 }, ["bacon", "streaky bacon", "back bacon", "smoked bacon", "pancetta", "lardons", "smoked lardons"]],
  ["Chorizo", "meat", N(455, 24, 2, 38, 14, 0, 1, 4), {}, ["chorizo", "cooking chorizo"]],
  ["Lamb mince", "meat", N(280, 17, 0, 23, 10, 0, 0, 0.2), {}, ["lamb mince", "minced lamb"]],
  ["Lamb", "meat", N(230, 18, 0, 17, 7.5, 0, 0, 0.2), { each: 150 }, ["lamb shoulder", "lamb leg", "leg of lamb", "lamb chops", "lamb neck", "lamb"]],
  ["Turkey mince", "meat", N(150, 20, 0, 8, 2.3, 0, 0, 0.2), {}, ["turkey mince", "minced turkey", "turkey breast"]],
  ["Salmon", "meat", N(208, 20, 0, 13, 3.1, 0, 0, 0.1), { each: 130 }, ["salmon", "salmon fillet", "salmon fillets", "hot-smoked salmon", "smoked salmon"]],
  ["White fish", "meat", N(82, 18, 0, 0.7, 0.1, 0, 0, 0.2), { each: 140 }, ["cod", "cod fillet", "cod fillets", "haddock", "hake", "pollock", "sea bass", "white fish", "white fish fillets", "basa"]],
  ["Prawns", "meat", N(99, 24, 0.2, 0.3, 0.1, 0, 0, 0.6), {}, ["prawn", "prawns", "king prawns", "raw king prawns", "shrimp"]],
  ["Mackerel", "meat", N(305, 19, 0, 25, 5, 0, 0, 2.5), { each: 100 }, ["mackerel", "smoked mackerel", "mackerel fillets"]],

  // Stored: fridge
  ["Butter", "store", N(744, 0.6, 0.6, 82, 52, 0, 0.6, 1.6), {}, ["butter", "unsalted butter", "salted butter"]],
  ["Eggs", "store", N(143, 12.6, 0.7, 9.5, 3.1, 0, 0.4, 0.4), { each: 58 }, ["egg", "eggs", "free-range eggs", "egg yolks", "egg yolk", "egg whites"]],
  ["Milk", "store", N(64, 3.4, 4.8, 3.6, 2.3, 0, 4.8, 0.1), {}, ["milk", "whole milk", "semi-skimmed milk", "oat milk"]],
  ["Double cream", "store", N(445, 1.7, 2.7, 48, 30, 0, 2.7, 0.1), {}, ["double cream", "whipping cream", "heavy cream", "cream"]],
  ["Single cream", "store", N(193, 2.6, 3.9, 19, 12, 0, 3.9, 0.1), {}, ["single cream"]],
  ["Crème fraîche", "store", N(290, 2.4, 2.6, 30, 20, 0, 2.6, 0.1), {}, ["creme fraiche", "half-fat creme fraiche", "soured cream", "sour cream"]],
  ["Yogurt", "store", N(110, 6, 4, 8, 5, 0, 4, 0.1), {}, ["yogurt", "yoghurt", "greek yogurt", "greek yoghurt", "natural yogurt", "natural yoghurt", "greek-style yogurt", "labneh"]],
  ["Cheddar", "store", N(416, 25, 0.1, 35, 22, 0, 0.1, 1.8), {}, ["cheddar", "mature cheddar", "cheese", "grated cheese", "gruyere"]],
  ["Parmesan", "store", N(392, 33, 0, 29, 19, 0, 0, 1.6), {}, ["parmesan", "parmigiano reggiano", "pecorino", "grana padano", "vegetarian hard cheese"]],
  ["Feta", "store", N(264, 14, 4, 21, 15, 0, 4, 2.7), {}, ["feta", "feta cheese"]],
  ["Mozzarella", "store", N(254, 18, 2, 19, 13, 0, 1, 0.5), { each: 125 }, ["mozzarella", "burrata"]],
  ["Halloumi", "store", N(321, 22, 2, 25, 17, 0, 1, 2.7), { each: 225 }, ["halloumi"]],
  ["Ricotta", "store", N(174, 11, 3, 13, 8, 0, 3, 0.2), {}, ["ricotta"]],
  ["Goat's cheese", "store", N(320, 21, 1, 26, 18, 0, 1, 1.6), {}, ["goat's cheese", "goats cheese", "goat cheese"]],
  ["Tofu", "store", N(120, 13, 1.5, 7, 1, 0.5, 0.5, 0), { each: 400 }, ["tofu", "firm tofu", "extra-firm tofu", "silken tofu"]],
  ["Paneer", "store", N(300, 19, 3, 24, 15, 0, 2, 0.1), {}, ["paneer"]],
  ["Gnocchi", "store", N(150, 3.5, 32, 0.5, 0.1, 2, 1, 0.8), {}, ["gnocchi"]],
  ["Puff pastry", "store", N(400, 6, 35, 26, 12, 1.5, 2, 1), { each: 320 }, ["puff pastry", "shortcrust pastry", "filo pastry", "pastry"]],
  ["Pesto", "store", N(450, 5, 5, 45, 7, 1.5, 2, 2.5), {}, ["pesto", "green pesto", "red pesto", "basil pesto"]],
  ["Hummus", "store", N(300, 7, 12, 25, 2.5, 6, 0.5, 0.8), {}, ["hummus", "houmous"]],

  // Stored: cupboard
  ["Olive oil", "store", OIL, {}, ["olive oil", "extra virgin olive oil", "extra-virgin olive oil", "oil"]],
  ["Vegetable oil", "store", OIL, {}, ["vegetable oil", "sunflower oil", "rapeseed oil", "groundnut oil", "coconut oil", "neutral oil"]],
  ["Sesame oil", "store", OIL, {}, ["sesame oil", "toasted sesame oil"]],
  ["Pasta", "store", PASTA, {}, ["pasta", "spaghetti", "penne", "linguine", "rigatoni", "fusilli", "orzo", "tagliatelle", "pappardelle", "macaroni", "conchiglie", "orecchiette", "farfalle", "paccheri", "lasagne sheets", "dried pasta"]],
  ["Rice", "store", N(350, 7, 78, 0.6, 0.2, 1.3, 0.1, 0), {}, ["rice", "basmati rice", "basmati", "jasmine rice", "long-grain rice", "risotto rice", "arborio rice", "carnaroli rice", "brown rice", "sushi rice", "wild rice"]],
  ["Noodles", "store", N(370, 13, 70, 4, 1, 3, 2, 0.3), { each: 75 }, ["noodles", "egg noodles", "rice noodles", "udon noodles", "soba noodles", "ramen noodles", "noodle nests", "vermicelli"]],
  ["Couscous", "store", N(360, 13, 73, 1, 0.2, 5, 0, 0), {}, ["couscous", "giant couscous", "pearl couscous"]],
  ["Bulgur wheat", "store", N(340, 12, 76, 1.3, 0.2, 12, 0.4, 0), {}, ["bulgur", "bulgur wheat", "freekeh"]],
  ["Quinoa", "store", N(368, 14, 64, 6, 0.7, 7, 0, 0), {}, ["quinoa"]],
  ["Oats", "store", N(375, 11, 60, 8, 1.5, 9, 1, 0), {}, ["oats", "rolled oats", "porridge oats"]],
  ["Bread", "store", N(250, 9, 47, 3, 0.6, 3, 4, 1), { each: 40 }, ["bread", "sourdough", "sourdough bread", "baguette", "ciabatta", "crusty bread", "bread slices"]],
  ["Wraps", "store", N(310, 8, 52, 7, 3, 3, 3, 1.2), { each: 60 }, ["tortilla", "tortillas", "tortilla wraps", "wraps", "flour tortillas", "corn tortillas"]],
  ["Flatbreads", "store", N(270, 9, 50, 3, 0.5, 2.5, 2.5, 1), { each: 80 }, ["pitta", "pittas", "pitta bread", "flatbread", "flatbreads", "naan", "naans", "naan bread"]],
  ["Flour", "store", N(341, 10, 72, 1.3, 0.2, 3.1, 1.5, 0), {}, ["flour", "plain flour", "self-raising flour", "strong white flour", "cornflour", "cornstarch"]],
  ["Breadcrumbs", "store", N(380, 12, 72, 4, 1, 4, 4, 1.5), {}, ["breadcrumbs", "panko", "panko breadcrumbs"]],
  ["Sugar", "store", N(400, 0, 100, 0, 0, 0, 100, 0), {}, ["sugar", "caster sugar", "brown sugar", "light brown sugar", "dark brown sugar", "soft brown sugar", "icing sugar", "granulated sugar", "palm sugar", "demerara sugar"]],
  ["Honey", "store", N(304, 0.3, 82, 0, 0, 0, 82, 0), {}, ["honey", "runny honey", "maple syrup", "golden syrup", "agave syrup", "date syrup", "pomegranate molasses"]],
  ["Chopped tomatoes", "store", N(21, 1.1, 3.8, 0.1, 0, 0.9, 3.5, 0.1), { can: 400, each: 400 }, ["chopped tomatoes", "tinned tomatoes", "plum tomatoes", "canned tomatoes", "tinned chopped tomatoes", "cans chopped tomatoes", "tins chopped tomatoes", "whole plum tomatoes", "tinned cherry tomatoes"]],
  ["Passata", "store", N(30, 1.4, 5, 0.2, 0, 1, 4, 0.1), {}, ["passata"]],
  ["Tomato purée", "store", N(76, 4.3, 14, 0.4, 0, 2.8, 11, 0.2), {}, ["tomato puree", "tomato paste", "sun-dried tomato paste"]],
  ["Coconut milk", "store", N(169, 1.4, 3, 17, 15, 0, 2, 0), { can: 400, each: 400 }, ["coconut milk", "light coconut milk", "coconut cream"]],
  ["Stock", "store", N(5, 0.5, 0.3, 0.2, 0.1, 0, 0.2, 0.5), {}, ["stock", "chicken stock", "vegetable stock", "veg stock", "beef stock", "fish stock", "hot stock", "vegetable broth", "chicken broth"]],
  ["Stock cubes", "store", N(250, 10, 20, 15, 7, 0, 5, 45), { each: 10 }, ["stock cube", "stock cubes", "stock pot", "stock pots", "bouillon powder", "vegetable bouillon"]],
  ["Chickpeas", "store", N(115, 7, 13, 2.9, 0.3, 4.6, 0.5, 0.3), { can: 240, each: 240 }, ["chickpeas", "chickpea", "garbanzo beans"]],
  ["Tinned beans", "store", BEAN, { can: 240, each: 240 }, ["beans", "kidney beans", "red kidney beans", "black beans", "cannellini beans", "butter beans", "borlotti beans", "haricot beans", "pinto beans", "baked beans", "white beans", "flageolet beans"]],
  ["Lentils", "store", N(330, 24, 48, 1.5, 0.2, 11, 2, 0), {}, ["lentils", "red lentils", "green lentils", "puy lentils", "brown lentils", "beluga lentils", "split peas", "yellow split peas", "chana dal"]],
  ["Sweetcorn", "store", N(86, 3.2, 19, 1.2, 0, 2, 3, 0.3), { can: 200, each: 200 }, ["sweetcorn", "corn", "corn kernels", "corn on the cob"]],
  ["Tinned tuna", "store", N(109, 25, 0, 1, 0.3, 0, 0, 0.9), { can: 110, each: 110 }, ["tuna", "tinned tuna", "tuna steaks"]],
  ["Anchovies", "store", N(210, 29, 0, 10, 2, 0, 0, 9), { each: 4 }, ["anchovies", "anchovy", "anchovy fillets"]],
  ["Soy sauce", "store", N(53, 8, 5, 0, 0, 0.8, 1, 14.5), {}, ["soy sauce", "light soy sauce", "dark soy sauce", "tamari", "reduced-salt soy sauce", "kecap manis"]],
  ["Fish sauce", "store", N(35, 5, 4, 0, 0, 0, 4, 23), {}, ["fish sauce"]],
  ["Miso", "store", N(200, 12, 26, 6, 1, 5, 6, 11), {}, ["miso", "white miso", "miso paste", "red miso"]],
  ["Tahini", "store", N(595, 17, 21, 54, 7.5, 9, 0.5, 0), {}, ["tahini"]],
  ["Peanut butter", "store", N(600, 25, 13, 50, 10, 6, 6, 1), {}, ["peanut butter", "crunchy peanut butter", "smooth peanut butter", "almond butter"]],
  ["Nuts", "store", NUT, { handful: 30 }, ["nuts", "almonds", "flaked almonds", "ground almonds", "walnuts", "walnut halves", "cashews", "cashew nuts", "pine nuts", "pistachios", "hazelnuts", "peanuts", "pecans", "roasted peanuts", "blanched almonds"]],
  ["Seeds", "store", N(570, 20, 12, 48, 6, 10, 1, 0), {}, ["sesame seeds", "pumpkin seeds", "sunflower seeds", "nigella seeds", "chia seeds", "black sesame seeds", "mixed seeds"]],
  ["Spices", "store", SPICE, { each: 1 }, ["cumin", "ground cumin", "cumin seeds", "ground coriander", "coriander seeds", "paprika", "smoked paprika", "sweet smoked paprika", "turmeric", "ground turmeric", "garam masala", "curry powder", "medium curry powder", "cinnamon", "ground cinnamon", "cinnamon stick", "chilli flakes", "red chilli flakes", "red pepper flakes", "chilli powder", "kashmiri chilli powder", "aleppo chilli flakes", "urfa chilli flakes", "dried oregano", "oregano", "mixed herbs", "dried mixed herbs", "dried thyme", "za'atar", "zaatar", "sumac", "cayenne", "cayenne pepper", "ground ginger", "chinese five-spice", "five-spice", "five spice", "fennel seeds", "nutmeg", "ground nutmeg", "cardamom", "cardamom pods", "bay leaves", "bay leaf", "allspice", "ground allspice", "ras el hanout", "baharat", "star anise", "cloves", "mustard seeds", "black mustard seeds", "fenugreek", "curry leaves", "saffron", "chipotle paste", "chipotle chilli flakes", "cajun seasoning", "fajita seasoning", "dried chilli", "dried chillies", "smoked chilli", "pul biber", "white pepper", "sichuan peppercorns", "vanilla extract"]],
  ["Salt", "store", N(0, 0, 0, 0, 0, 0, 0, 100), {}, ["salt", "sea salt", "flaky sea salt", "sea salt flakes", "table salt", "salt and pepper", "salt and black pepper", "salt & pepper"]],
  ["Black pepper", "store", N(250, 10, 64, 3, 1, 25, 0.6, 0), {}, ["black pepper", "ground black pepper", "black peppercorns", "freshly ground black pepper", "peppercorns"]],
  ["Vinegar", "store", N(20, 0, 1, 0, 0, 0, 0.5, 0), {}, ["vinegar", "red wine vinegar", "white wine vinegar", "cider vinegar", "apple cider vinegar", "rice vinegar", "rice wine vinegar", "sherry vinegar"]],
  ["Balsamic vinegar", "store", N(88, 0.5, 17, 0, 0, 0, 15, 0), {}, ["balsamic vinegar", "balsamic", "balsamic glaze"]],
  ["Mustard", "store", N(140, 7, 6, 9, 0.5, 4, 3, 6), {}, ["mustard", "dijon mustard", "wholegrain mustard", "english mustard"]],
  ["Mayonnaise", "store", N(680, 1, 1, 75, 6, 0, 1, 1.5), {}, ["mayonnaise", "mayo", "light mayonnaise"]],
  ["Harissa", "store", N(140, 3, 13, 8, 1, 6, 8, 3), {}, ["harissa", "rose harissa", "harissa paste"]],
  ["Curry paste", "store", N(130, 2, 12, 8, 1, 3, 6, 6), {}, ["curry paste", "thai green curry paste", "thai red curry paste", "green curry paste", "red curry paste", "tikka paste", "tikka masala paste", "korma paste", "rendang paste", "massaman curry paste"]],
  ["Gochujang", "store", N(230, 4, 50, 2, 0, 2, 30, 7), {}, ["gochujang", "gochujang paste"]],
  ["Hot sauce", "store", N(100, 2, 20, 1, 0, 1, 15, 6), {}, ["hot sauce", "sriracha", "tabasco", "chilli sauce", "sweet chilli sauce", "chilli oil", "crispy chilli oil"]],
  ["Worcestershire sauce", "store", N(80, 0, 20, 0, 0, 0, 10, 3), {}, ["worcestershire sauce", "hoisin sauce", "oyster sauce", "teriyaki sauce", "bbq sauce", "ketchup", "tomato ketchup"]],
  ["Capers", "store", N(23, 2.4, 5, 0.9, 0, 3.2, 0.4, 7), {}, ["capers", "baby capers"]],
  ["Olives", "store", N(145, 1, 4, 15, 2, 3, 0, 3.9), {}, ["olives", "black olives", "green olives", "kalamata olives", "pitted olives"]],
  ["Sun-dried tomatoes", "store", N(210, 5, 23, 13, 1.8, 6, 15, 1.5), {}, ["sun-dried tomatoes", "sundried tomatoes", "semi-dried tomatoes"]],
  ["Roasted peppers (jar)", "store", N(30, 1, 5, 0.5, 0, 2, 4, 0.8), {}, ["roasted peppers", "roasted red peppers", "jarred peppers"]],
  ["Wine", "store", N(82, 0, 2.6, 0, 0, 0, 1, 0), {}, ["wine", "white wine", "red wine", "dry white wine", "dry sherry", "mirin", "shaoxing wine", "rice wine", "sake"]],
  ["Dark chocolate", "store", N(550, 6, 45, 35, 20, 10, 30, 0), {}, ["dark chocolate", "chocolate", "cocoa powder", "cocoa"]],
  ["Dried fruit", "store", N(300, 3, 70, 0.5, 0, 6, 60, 0.1), {}, ["raisins", "sultanas", "dried apricots", "dates", "medjool dates", "dried cranberries", "currants", "barberries", "prunes"]],
  ["Water", "store", N(0, 0, 0, 0, 0, 0, 0, 0), {}, ["water", "boiling water", "cold water", "ice"]],

  // Frozen
  ["Frozen peas", "frozen", N(81, 5.4, 14, 0.4, 0, 5.1, 5.7, 0), {}, ["peas", "frozen peas", "petits pois", "garden peas"]],
  ["Frozen edamame", "frozen", N(121, 12, 9, 5, 0.6, 5, 2, 0), {}, ["edamame", "edamame beans", "soya beans", "broad beans"]],
  ["Ice cream", "frozen", N(200, 3.5, 24, 10, 6, 0, 21, 0.1), {}, ["ice cream", "vanilla ice cream"]],
];

// Broad groups: share nutrition data but stay separate lines on the shopping list.
const SPECIFIC = new Set(["Fresh herbs", "Spices", "Nuts", "Seeds", "Tinned beans", "Curry paste", "Hot sauce", "Worcestershire sauce",
  "Vinegar", "Dried fruit", "Wine", "Lentils", "Pasta", "Rice", "Noodles", "Salad leaves", "Cabbage", "Berries", "Green beans", "White fish",
  "Beef steak", "Pork", "Lamb", "Sugar", "Honey", "Flour", "Vegetable oil", "Stock", "Bread", "Flatbreads", "Mustard", "Soy sauce",
  "Cheddar", "Yogurt", "Double cream", "Crème fraîche", "Milk", "Puff pastry", "Dark chocolate", "Peanut butter"]);

export const INGREDIENTS = DB_RAW.map(([name, cat, nutrition, sizes, aliases]) => ({
  key: slug(name), name, cat, nutrition, sizes, aliases, specific: SPECIFIC.has(name),
}));

// Alias lookup, longest phrase first so "black pepper" beats "pepper".
const ALIASES = INGREDIENTS.flatMap(e => e.aliases.map(a => ({ a: normalise(a), e }))).sort((x, y) => y.a.length - x.a.length);

export function slug(s) {
  return normalise(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
}

export function normalise(s) {
  return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’‘`]/g, "'").replace(/\s+/g, " ").trim();
}

const FRACTIONS = { "½": 0.5, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 0.25, "¾": 0.75, "⅕": 0.2, "⅛": 0.125, "⅜": 0.375, "⅝": 0.625, "⅞": 0.875 };
const WORD_NUMBERS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, half: 0.5, few: 3, couple: 2, generous: 1, small: 1, large: 1, big: 1 };

// unit -> { g: grams per unit (or a sizes key), kind }
const UNITS = [
  [["kg", "kilo", "kilos", "kilogram", "kilograms"], { g: 1000, kind: "mass" }],
  [["g", "gram", "grams", "gr"], { g: 1, kind: "mass" }],
  [["oz", "ounce", "ounces"], { g: 28.35, kind: "mass" }],
  [["lb", "lbs", "pound", "pounds"], { g: 453.6, kind: "mass" }],
  [["l", "litre", "litres", "liter", "liters", "ltr"], { g: 1000, kind: "volume" }],
  [["ml", "millilitre", "millilitres", "milliliter", "milliliters"], { g: 1, kind: "volume" }],
  [["cl"], { g: 10, kind: "volume" }],
  [["tbsp", "tbsps", "tablespoon", "tablespoons", "tbs", "tbl"], { g: 15, kind: "spoon", tsp: 3 }],
  [["tsp", "tsps", "teaspoon", "teaspoons"], { g: 5, kind: "spoon", tsp: 1 }],
  [["cup", "cups", "mug", "mugs"], { g: 240, kind: "volume" }],
  [["pinch", "pinches", "dash", "dashes"], { g: 0.5, kind: "pinch" }],
  [["handful", "handfuls"], { size: "handful", g: 30, kind: "count" }],
  [["bunch", "bunches", "small bunch", "large bunch"], { size: "bunch", g: 30, kind: "count" }],
  [["can", "cans", "tin", "tins"], { size: "can", g: 400, kind: "count" }],
  [["bag", "bags"], { size: "bag", g: 200, kind: "count" }],
  [["pack", "packs", "packet", "packets", "pouch", "pouches", "tub", "tubs", "carton", "cartons"], { g: 250, kind: "count" }],
  [["jar", "jars"], { g: 300, kind: "count" }],
  [["bulb", "bulbs", "head", "heads"], { size: "bulb", g: 50, kind: "count", pieceIfMissing: true }],
  [["clove", "cloves"], { size: "each", g: 5, kind: "count" }],
  [["stick", "sticks", "stalk", "stalks"], { size: "each", g: 40, kind: "count" }],
  [["fillet", "fillets", "breast", "breasts", "thigh", "thighs", "steak", "steaks", "ball", "balls", "block", "blocks", "sheet", "sheets", "nest", "nests"], { size: "each", g: 100, kind: "count" }],
  [["slice", "slices", "rasher", "rashers"], { size: "each", g: 30, kind: "count" }],
  [["sprig", "sprigs", "leaf", "leaves"], { g: 1, kind: "count" }],
  [["knob", "knobs", "thumb", "thumb-sized piece", "thumb-size piece", "piece", "pieces"], { g: 15, kind: "count" }],
  [["splash", "splashes", "drizzle", "glug", "glugs"], { g: 10, kind: "count" }],
  [["sachet", "sachets"], { g: 7, kind: "count" }],
];
const UNIT_LOOKUP = new Map(UNITS.flatMap(([names, u]) => names.map(n => [n, { ...u, name: names[0] }])));
const UNIT_NAMES = [...UNIT_LOOKUP.keys()].sort((a, b) => b.length - a.length).map(u => u.replace(/[-\s]/g, m => (m === " " ? "\\s+" : "\\-")));
const UNIT_RE = new RegExp(`^(${UNIT_NAMES.join("|")})\\b\\.?\\s*(?:of\\s+)?`, "i");
const SIZE_WORDS = /^(?:small|medium|large|big|heaped|level|rounded|generous|good|scant|little|whole|thick|thin|fat)\s+/i;

function parseNumber(str) {
  let s = str.trim();
  for (const [f, v] of Object.entries(FRACTIONS)) s = s.replace(new RegExp(`(\\d)?\\s*${f}`), (_, d) => String((d ? +d : 0) + v));
  const mixed = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return +mixed[1] + mixed[2] / mixed[3];
  const frac = s.match(/^(\d+)\/(\d+)$/);
  if (frac) return frac[1] / frac[2];
  const n = parseFloat(s.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

const NUM = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d*[.,]?\d+\s*[½⅓⅔¼¾⅕⅛⅜⅝⅞]?|[½⅓⅔¼¾⅕⅛⅜⅝⅞])`;
const QTY_RE = new RegExp(`^(${NUM})(?:\\s*(?:-|–|to)\\s*(${NUM}))?\\s*`, "i");

/**
 * Parse one ingredient line.
 * Returns { raw, qty, unit, unitKind, grams, name, entry, key, label, cat }.
 * grams is null when the amount can't be worked out (e.g. "salt, to taste").
 */
export function parseIngredient(raw) {
  let s = normalise(raw).replace(/\*/g, "").replace(/^[-•·▪]\s*/, "");
  let qty = null, unitInfo = null, multiplier = 1;

  // "juice of 1 lemon", "zest and juice of 2 limes"
  const juice = s.match(/^(?:the\s+)?(zest|juice|zest and juice|juice and zest|finely grated zest)\s+(?:of\s+)?(\S+)\s+(.*)$/);
  if (juice) {
    const n = parseNumber(juice[2]) ?? WORD_NUMBERS[juice[2]] ?? 1;
    const rest = juice[3];
    const entry = matchEntry(rest);
    const alias = lastAlias;
    const per = /juice/.test(juice[1]) ? (entry?.key === "limes" ? 20 : 30) : 2;
    return finish(raw, rest, entry, n, { name: entry ? "each" : "", kind: "count" }, n * per, true, alias);
  }

  // "2 x 400g cans ..."
  const times = s.match(/^(\d+)\s*x\s*/);
  if (times) { multiplier = +times[1]; s = s.slice(times[0].length); }

  const q = s.match(QTY_RE);
  if (q) {
    qty = parseNumber(q[1]);
    s = s.slice(q[0].length);
  } else {
    const w = s.match(/^(a|an|one|two|three|four|five|six|half|a few|a couple of|a couple|few|couple)\s+/);
    if (w) { qty = WORD_NUMBERS[w[1].replace(/^a\s+/, "")] ?? 1; s = s.slice(w[0].length); }
  }
  s = s.replace(/^of\s+/, "");
  if (qty != null) s = s.replace(SIZE_WORDS, "").replace(SIZE_WORDS, "");
  const u = s.match(UNIT_RE);
  if (u && (qty != null || /^(pinch|handful|bunch|small bunch|large bunch|splash|drizzle|knob|dash|glug|thumb)/.test(u[1]))) {
    unitInfo = UNIT_LOOKUP.get(u[1].toLowerCase().replace(/\s+/g, " "));
    if (qty == null) qty = 1;
    s = s.slice(u[0].length);
  }
  // "400g can chopped tomatoes": a size followed by a container word
  if (unitInfo && (unitInfo.kind === "mass" || unitInfo.kind === "volume")) {
    const container = s.match(/^(?:can|cans|tin|tins|pack|packs|packet|packets|bag|bags|jar|jars|tub|tubs|pot|pots|block|blocks|carton|cartons|bottle|bottles|pouch|pouches|ball|balls)\s+(?:of\s+)?/);
    if (container) s = s.slice(container[0].length);
  }
  if (qty != null) qty *= multiplier;

  const name = cleanName(s);
  const noParens = s.replace(/\([^)]*\)/g, " ");
  const entry = matchEntry(noParens.split(/,|;/)[0]) || matchEntry(name) || matchEntry(noParens);
  const alias = entry ? lastAlias : "";
  let grams = null;
  if (qty != null) {
    if (!unitInfo) grams = qty * (entry?.sizes.each ?? 100);
    else if (unitInfo.size) grams = qty * (entry?.sizes[unitInfo.size] ?? (unitInfo.size === "each" ? entry?.sizes.each : null) ?? unitInfo.g);
    else grams = qty * unitInfo.g;
  }
  return finish(raw, name, entry, qty, unitInfo, grams, false, alias);
}

function finish(raw, name, entry, qty, unitInfo, grams, isJuice, alias) {
  const frozen = /\bfrozen\b/.test(normalise(raw));
  const cat = frozen ? "frozen" : entry?.cat ?? "store";
  const specific = entry?.specific && alias && !/^(herbs|fresh herbs|beans|nuts|stock|oil)$/.test(alias);
  if (specific) alias = alias.replace(/ (leaves|sprigs|fillets|stick)$/, "").replace(/^fresh /, "");
  const label = entry ? (specific ? capitalise(alias) : entry.name) : capitalise(name || normalise(raw));
  return {
    raw, qty, grams,
    unit: isJuice ? "" : unitInfo ? unitInfo.name : "",
    unitKind: isJuice ? "count" : unitInfo ? unitInfo.kind : qty != null ? "count" : "none",
    tsp: unitInfo?.tsp,
    name, entry, cat, label,
    key: (frozen && entry?.cat !== "frozen" ? "frozen-" : "") + (entry ? entry.key + (specific ? "-" + slug(alias) : "") : slug(name || raw)),
    optional: /\b(optional|to serve|to garnish|for serving)\b/.test(normalise(raw)),
  };
}

function cleanName(s) {
  return s
    .replace(/\([^)]*\)/g, " ")
    .split(/,|;| - | – |\bor\b(?! taste)/)[0]
    .replace(/\b(to taste|plus extra|plus more|to serve|for frying|for drizzling|optional|about|approx\.?|roughly|finely|thinly|coarsely|freshly|chopped|sliced|diced|grated|crushed|minced|peeled|deseeded|halved|quartered|trimmed|drained|rinsed|torn|picked|shredded|julienned|beaten|melted|softened|cubed|cut into.*|at room temperature|bashed|bruised|zested|juiced|squeezed|toasted|cooked|uncooked|dried(?= (?:pasta|noodles))|raw|fresh(?= (?:pasta|noodles))|good-quality|good quality|ripe|skinless|boneless|skin-on|free-range|organic|unwaxed|hot|warm|cold|room-temperature|roughly torn|leftover)\b/g, " ")
    .replace(/[^a-z0-9'&\- ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

let lastAlias = "";
export function matchEntry(name) {
  const n = " " + normalise(name).replace(/[^a-z0-9' ]/g, " ").replace(/\s+/g, " ") + " ";
  for (const { a, e } of ALIASES) {
    if (n.includes(" " + a.replace(/[^a-z0-9' ]/g, " ") + " ")) { lastAlias = a; return e; }
  }
  // Plural fallback ("courgettes" -> "courgette")
  const singular = n.replace(/(\w+?)(es|s) /g, "$1 ");
  if (singular !== n) {
    for (const { a, e } of ALIASES) if (singular.includes(" " + a + " ")) { lastAlias = a; return e; }
  }
  return null;
}

function capitalise(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }

export function categorise(raw) { return parseIngredient(raw).cat; }

const NUTRIENTS = ["kcal", "protein", "carbs", "fat", "saturates", "fibre", "sugar", "salt"];
export const NUTRIENT_LABELS = { kcal: "Calories", protein: "Protein", carbs: "Carbs", fat: "Fat", saturates: "Saturates", fibre: "Fibre", sugar: "Sugars", salt: "Salt" };

/** Estimate nutrition per serving from ingredient lines. Returns null if too little is recognised. */
export function estimateNutrition(lines, servings = 4) {
  const total = Object.fromEntries(NUTRIENTS.map(k => [k, 0]));
  let known = 0, counted = 0;
  for (const line of lines) {
    const p = parseIngredient(line);
    if (p.entry?.key === "water") continue;
    counted++;
    if (!p.entry || p.grams == null) continue;
    known++;
    // Stock is made up from cubes in many recipes; oil for frying is mostly left in the pan.
    let g = p.grams;
    if (/for frying|for greasing/.test(normalise(line))) g *= 0.5;
    for (const k of NUTRIENTS) total[k] += (p.entry.nutrition[k] * g) / 100;
  }
  if (!counted || known / counted < 0.6) return null;
  const per = {};
  for (const k of NUTRIENTS) {
    const v = total[k] / Math.max(1, servings);
    per[k] = k === "kcal" ? Math.round(v) : Math.round(v * 10) / 10;
  }
  return per;
}

/** Normalise publisher nutrition (schema.org NutritionInformation) to our shape. */
export function fromSchemaNutrition(n) {
  if (!n || typeof n !== "object") return null;
  const num = v => { const m = String(v ?? "").replace(",", ".").match(/[\d.]+/); return m ? parseFloat(m[0]) : null; };
  const out = {
    kcal: num(n.calories), protein: num(n.proteinContent), carbs: num(n.carbohydrateContent), fat: num(n.fatContent),
    saturates: num(n.saturatedFatContent), fibre: num(n.fiberContent), sugar: num(n.sugarContent),
    salt: num(n.saltContent ?? n.sodiumContent),
  };
  // schema.org says sodium, BBC Good Food actually puts salt in it; values over 10 are milligrams of sodium.
  if (out.salt != null && out.salt > 10) out.salt = Math.round((out.salt / 1000) * 2.5 * 100) / 100;
  if (out.kcal == null) return null;
  return out;
}

/**
 * Build a shopping list from planned meals.
 * meals: [{ recipe, servings }]; returns items with { key, label, cat, amount, sources, lines }.
 */
export function buildShoppingList(meals) {
  const groups = new Map();
  for (const { recipe, servings } of meals) {
    const factor = (servings || recipe.servings || 4) / (recipe.servings || 4);
    for (const line of recipe.ingredients || []) {
      const p = parseIngredient(line);
      if (["water", "salt", "black-pepper"].includes(p.entry?.key)) continue;
      let g = groups.get(p.key);
      if (!g) groups.set(p.key, (g = { key: p.key, label: p.label, cat: p.cat, amounts: {}, sources: new Set(), lines: [] }));
      g.sources.add(recipe.title);
      g.lines.push(line);
      if (p.qty == null) continue;
      const q = p.qty * factor;
      if (p.unitKind === "mass") add(g.amounts, "g", (p.grams ?? 0) * factor);
      else if (p.unitKind === "volume") add(g.amounts, "ml", (p.grams ?? 0) * factor);
      else if (p.unitKind === "spoon") add(g.amounts, "tsp", q * (p.tsp || 1));
      else if (p.unitKind === "pinch") add(g.amounts, "pinch", q);
      else add(g.amounts, p.unit || "", q);
    }
  }
  return [...groups.values()].map(g => ({ ...g, sources: [...g.sources], amount: formatAmounts(g.amounts, g.key) }));
}

function add(obj, k, v) { obj[k] = (obj[k] || 0) + v; }

function roundNice(v) {
  if (v >= 100) return Math.round(v / 5) * 5;
  if (v >= 10) return Math.round(v);
  return Math.round(v * 4) / 4;
}

function fmtCount(v) {
  const whole = Math.floor(v), frac = v - whole;
  const f = frac >= 0.875 ? [1, ""] : frac >= 0.625 ? [0, "¾"] : frac >= 0.375 ? [0, "½"] : frac >= 0.125 ? [0, "¼"] : [0, ""];
  const w = whole + f[0];
  return (w || !f[1] ? String(w) : "") + f[1] || "1";
}

function plural(unit, v) {
  if (!unit || v <= 1) return unit;
  if (/(ch|sh|s)$/.test(unit)) return unit + "es";
  return unit + "s";
}

export function formatAmounts(amounts, key = "") {
  const parts = [];
  for (const [unit, raw] of Object.entries(amounts)) {
    if (!raw) continue;
    if (unit === "g") parts.push(raw >= 1000 ? `${roundNice(raw / 1000 * 100) / 100}kg` : `${roundNice(raw)}g`);
    else if (unit === "ml") parts.push(raw >= 1000 ? `${roundNice(raw / 1000 * 100) / 100}l` : `${roundNice(raw)}ml`);
    else if (unit === "tsp") parts.push(raw >= 3 ? `${fmtCount(raw / 3)} tbsp` : `${fmtCount(raw)} tsp`);
    else if (unit === "pinch") parts.push(`${fmtCount(raw)} ${plural("pinch", raw)}`);
    else if (unit === "") parts.push(`${fmtCount(Math.ceil(raw * 4) / 4)}`);
    else parts.push(`${fmtCount(raw)} ${plural(unit, raw)}`);
  }
  if (!parts.length && key) return "";
  return parts.join(" + ");
}
