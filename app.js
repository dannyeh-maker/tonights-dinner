import {
  BUILTIN_RECIPES,
  CUISINES,
  INGREDIENT_CATEGORIES,
  WEEKDAYS,
} from './recipes.js';

const APP_VERSION = 'v2.8';
const STORAGE_KEY = 'tonights_dinner_proto_v1';

const SERVING_PRESETS = {
  1: { label: '1 人獨享', short: '👤 1 人', dishes: 1, soups: 1, includeSide: false, scale: 0.5 },
  2: { label: '夫妻 2 人', short: '👫 夫妻 2 人', dishes: 2, soups: 1, includeSide: false, scale: 1 },
  3: { label: '3 人小家庭', short: '👨‍👩‍👦 3 人', dishes: 3, soups: 1, includeSide: false, scale: 1.5 },
  4: { label: '4 人家庭', short: '👨‍👩‍👧‍👦 4 人', dishes: 4, soups: 1, includeSide: true, scale: 2 },
  6: { label: '6 人聚餐', short: '🏮 6 人聚餐', dishes: 5, soups: 1, includeSide: true, scale: 3 },
};

function getServingPreset(servings) {
  return SERVING_PRESETS[servings] || SERVING_PRESETS[2];
}

function defaultMealSettings() {
  return {
    servings: 2,
    stapleMode: 'rice', // 'rice' | 'noodle' | 'dumpling' | 'one_dish'
    dishCount: 2,
    greensCount: 0, // 0 = 不特別指定, 1 = 選配 1 道青菜, 2 = 選配 2 道青菜
    soupCount: 1,
    includeSide: false,
    cuisines: [], // empty = all cuisines mixed
    vegMode: 'ovo-lacto', // 'ovo-lacto' | 'vegan'
    vegNoAllium: false,
    vegNoSpicy: false,
    includeBreakfast: true,
    breakfastCuisine: 'all',
    avoidRecent: true,
    overwriteWeek: true,
  };
}

const WHEEL_PALETTE = [
  '#E76F51',
  '#E9A84C',
  '#5C8D6B',
  '#D97757',
  '#6B8E9B',
  '#C85A32',
  '#8B7AA8',
  '#7FA16E',
];

function daysAgoISO(daysAgo) {
  const d = new Date();
  d.setHours(19, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString();
}

function getTodayWeekdayKey() {
  const map = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  return map[new Date().getDay()];
}

function getTodayDisplayLabel() {
  const now = new Date();
  const wk = ['日', '一', '二', '三', '四', '五', '六'][now.getDay()];
  return `今天 ${now.getMonth() + 1}/${now.getDate()}（週${wk}）`;
}

function createInitialState() {
  return {
    customRecipes: [],
    favorites: ['r01', 'r02', 'r07', 'r10'],
    avoidDays: 7,
    mealSettings: defaultMealSettings(),
    weeklyBreakfast: {
      mon: ['r83'],
      tue: [],
      wed: ['r90'],
      thu: [],
      fri: ['r85'],
      sat: [],
      sun: [],
    },
    weeklyPlan: {
      mon: ['r01', 'r05', 'r101'],
      tue: [],
      wed: ['r02', 'r113'],
      thu: [],
      fri: ['r04'],
      sat: [],
      sun: [],
    },
    history: [
      { id: 'h1', recipeId: 'r03', cookedAt: daysAgoISO(1) },
      { id: 'h2', recipeId: 'r08', cookedAt: daysAgoISO(3) },
      { id: 'h3', recipeId: 'r11', cookedAt: daysAgoISO(5) },
    ],
    checkedShopping: {},
    extraShoppingItems: [
      { id: 'ex1', name: '鮮奶', qty: '1 瓶' },
    ],
    hidePantry: false,
    fridgeState: {
      diet: 'all', // 'all' | 'meat' | 'veg'
      selected: ['雞蛋', '番茄', '高麗菜', '白飯'],
    },
    familyAvoid: {
      presets: [], // array of preset keys e.g. ['beef', 'bitter_melon']
      custom: [], // array of custom keywords e.g. ['香菜', '秋葵']
    },
  };
}

function loadState() {
  const init = createInitialState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return init;
    const parsed = JSON.parse(raw);
    const mergedWeeklyBreakfast = {
      mon: [],
      tue: [],
      wed: [],
      thu: [],
      fri: [],
      sat: [],
      sun: [],
      ...(parsed.weeklyBreakfast || {}),
    };
    return {
      ...init,
      ...parsed,
      mealSettings: { ...defaultMealSettings(), ...(parsed.mealSettings || {}) },
      weeklyBreakfast: mergedWeeklyBreakfast,
      fridgeState: {
        diet: parsed.fridgeState?.diet || 'all',
        selected: Array.isArray(parsed.fridgeState?.selected)
          ? parsed.fridgeState.selected
          : ['雞蛋', '番茄', '高麗菜', '白飯'],
      },
      familyAvoid: {
        presets: Array.isArray(parsed.familyAvoid?.presets) ? parsed.familyAvoid.presets : [],
        custom: Array.isArray(parsed.familyAvoid?.custom) ? parsed.familyAvoid.custom : [],
      },
    };
  } catch {
    return init;
  }
}

let state = loadState();

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

// Runtime UI state
const ui = {
  activeTab: 'wheel',
  homeMode: 'combo',
  activeSubtab: 'recipes',
  currentCombo: {
    breakfast: null,
    dishes: [],
    soups: [],
  },
  wheelFilters: {
    mealType: 'all',
    time: 'all',
    cuisine: 'all',
    difficulty: 'all',
    avoidRecent: true,
    favoritesOnly: false,
  },
  wheelPool: [],
  wheelRotation: 0,
  isSpinning: false,
  lastWinnerId: null,
  libraryFilters: {
    search: '',
    mealType: 'all',
    scope: 'all',
    cuisine: 'all',
  },
  pickDayRecipeId: null,
  pickDayMode: 'single', // 'single' | 'combo'
  pickRecipeTargetDay: null,
  pickRecipeSlot: 'main', // 'main' | 'breakfast'
  customPhotoDataUrl: '',
  fridgeCategory: 'produce',
  fridgeTier: 'all', // 'all' | 'ready' | 'almost'
  oneBowl: {
    diet: 'all', // 'all' | 'meat' | 'veg'
    type: 'all', // 'all' | 'noodle_soup' | 'dry_noodle' | 'risotto'
    servings: 1,
    fastOnly: false,
    currentId: 'r229',
  },
  steamer: {
    diet: 'all', // 'all' | 'meat' | 'veg'
    baseType: 'soup', // 'soup' | 'rice'
    rackCount: 2, // 1 | 2 | 3
    baseId: null,
    racks: [], // ordered from top rack down
  },
};

// Helpers
function getAllRecipes() {
  return [...state.customRecipes, ...BUILTIN_RECIPES];
}

function getMealType(recipe) {
  const valid = ['breakfast', 'soup', 'side', 'banquet', 'main'];
  return valid.includes(recipe?.mealType) ? recipe.mealType : 'main';
}

function isGreensDish(recipe) {
  if (!recipe) return false;
  if (recipe.isGreens) return true;
  if (getMealType(recipe) !== 'main') return false;
  const name = recipe.name || '';
  if (
    /^(蒜香清炒高麗菜|培根炒高麗菜|蛤蜊絲瓜|油亮塔香茄子|破布子蒜炒水蓮|彩椒腰果炒時蔬|起司白醬焗烤雙菇花椰菜|乾煸四季豆炒香菇素肉燥|樹子破布子清蒸鮮蔬高麗菜捲|金沙鹹蛋苦瓜炒杏鮑菇|鹹蛋苦瓜)$/.test(
      name
    )
  ) {
    return true;
  }
  if (recipe.isCustom && /(炒青菜|燙青菜|川燙|清炒|地瓜葉|空心菜|高麗菜|大陸妹|青江菜|菠菜|水蓮|花椰菜|娃娃菜)/.test(name)) {
    return true;
  }
  return false;
}

function getOneBowlType(recipe) {
  if (!recipe) return null;
  if (recipe.oneBowlType) return recipe.oneBowlType;
  const mt = getMealType(recipe);
  if (mt !== 'main' && mt !== 'banquet') return null;
  const name = recipe.name || '';
  if (/(牛肉麵|湯麵|鍋燒|松阪豬麵線|煨麵)/.test(name)) return 'noodle_soup';
  if (/(義大利麵|筆管麵|炒烏龍|拌麵|雜菜冬粉|冬粉煲)/.test(name)) return 'dry_noodle';
  if (/(燉飯|高麗菜飯|炊飯|炒飯|拌飯|丼|咖哩雞肉飯|素咖哩飯|鰻魚飯)/.test(name)) {
    return 'risotto';
  }
  return null;
}

function isOneBowlDish(recipe) {
  return Boolean(getOneBowlType(recipe));
}

function getSteamerRole(recipe) {
  if (!recipe) return null;
  if (recipe.cookerRole) return recipe.cookerRole;
  const mt = getMealType(recipe);
  if (mt === 'soup') return 'pot_soup';
  const id = recipe.id;
  if (['r66', 'r130', 'r164'].includes(id)) return 'pot_rice';
  if (recipe.isSteamDish) return isGreensDish(recipe) ? 'steam_veg' : 'steam_main';
  if (['r21', 'r59', 'r131', 'r135', 'r137', 'r202'].includes(id)) return 'steam_main';
  if (['r217', 'r219', 'r226', 'r228'].includes(id)) return 'steam_veg';
  if (recipe.isCustom && /(電鍋|清蒸|蒸魚|蒸蛋|蒸豆腐|炊飯|燉飯)/.test(recipe.name || '')) {
    return isGreensDish(recipe) ? 'steam_veg' : 'steam_main';
  }
  return null;
}

function isSteamerCompatibleDish(recipe) {
  const role = getSteamerRole(recipe);
  return role === 'steam_main' || role === 'steam_veg' || role === 'pot_rice';
}

function renderMealBadge(recipe) {
  const mt = getMealType(recipe);
  if (mt === 'breakfast') return '<span class="tag breakfast">☀️ 早餐</span>';
  if (mt === 'soup') return '<span class="tag soup">🍲 煲湯</span>';
  if (mt === 'side') return '<span class="tag side">🥗 小菜</span>';
  if (mt === 'banquet') return '<span class="tag banquet">🏮 辦桌菜</span>';
  const badges = [];
  if (recipe?.isSteamDish) badges.push('<span class="tag steamer">⚡ 電鍋無油蒸</span>');
  if (isGreensDish(recipe)) badges.push('<span class="tag greens">🥬 炒燙青菜</span>');
  if (!badges.length && isOneBowlDish(recipe)) badges.push('<span class="tag onebowl">🍜 一碗搞定</span>');
  return badges.join('');
}

function getMealPrefix(recipe) {
  const mt = getMealType(recipe);
  if (mt === 'breakfast') return '☀️ 早餐 · ';
  if (mt === 'soup') return '🍲 煲湯 · ';
  if (mt === 'side') return '🥗 小菜 · ';
  if (mt === 'banquet') return '🏮 辦桌菜 · ';
  if (recipe?.isSteamDish) return '⚡ 電鍋無油 · ';
  if (isGreensDish(recipe)) return '🥬 青菜 · ';
  return '';
}

function getRecipeById(id) {
  return getAllRecipes().find((r) => r.id === id) || null;
}

function isFavorite(id) {
  return state.favorites.includes(id);
}

function calendarDaysAgo(isoStr) {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const d = new Date(isoStr);
  const targetStart = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.max(0, Math.round((todayStart - targetStart) / (1000 * 60 * 60 * 24)));
}

function getLastCookedDaysAgo(recipeId) {
  const entries = state.history
    .filter((h) => h.recipeId === recipeId)
    .sort((a, b) => new Date(b.cookedAt) - new Date(a.cookedAt));
  if (!entries.length) return null;
  return calendarDaysAgo(entries[0].cookedAt);
}

function isRecentlyCooked(recipeId) {
  const days = getLastCookedDaysAgo(recipeId);
  return days !== null && days < state.avoidDays;
}

function formatDaysAgo(days) {
  if (days === null) return '';
  if (days === 0) return '今天吃過';
  if (days === 1) return '昨天吃過';
  return `${days} 天前吃過`;
}

function formatNumber(n) {
  const rounded = Math.round(n * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function scaleAmount(amount, unit, scale) {
  const num = Number(amount) || 0;
  if (!num || scale === 1) return num;
  const raw = num * scale;
  const cleanUnit = (unit || '').trim();
  if ((cleanUnit === '克' || cleanUnit === '毫升') && raw >= 40) {
    return Math.round(raw / 10) * 10;
  }
  return Math.max(0.5, Math.round(raw * 2) / 2);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getYoutubeRecipeUrl(recipe) {
  if (recipe?.videoUrl && /^https?:\/\//i.test(recipe.videoUrl.trim())) {
    return recipe.videoUrl.trim();
  }
  const query = `${recipe?.name || ''} 做法 食譜`.trim();
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

function getRecipeImageUrl(recipe) {
  if (!recipe) return '';
  if (recipe.imageUrl && String(recipe.imageUrl).trim()) {
    return String(recipe.imageUrl).trim();
  }
  if (!recipe.isCustom && /^r\d+$/.test(recipe.id)) {
    return `./images/dishes/${recipe.id}.jpg`;
  }
  return '';
}

function renderDishThumb(recipe, cls = 'dish-thumb') {
  const url = getRecipeImageUrl(recipe);
  const emoji = escapeHtml(recipe?.emoji || '🍲');
  if (!url) {
    return `<div class="${cls}">${emoji}</div>`;
  }
  return `
    <div class="${cls}">
      <img
        src="${escapeHtml(url)}"
        alt="${escapeHtml(recipe?.name || '')}"
        loading="lazy"
        decoding="async"
        data-dish-img="thumb"
        data-fallback-emoji="${emoji}"
      />
    </div>
  `;
}

function renderRecipeCardCover(recipe) {
  const url = getRecipeImageUrl(recipe);
  const emoji = escapeHtml(recipe?.emoji || '🍲');
  if (!url) {
    return `
      <div class="recipe-card-cover" data-open-detail="${recipe.id}">
        <div class="recipe-card-cover-fallback">${emoji}</div>
      </div>
    `;
  }
  return `
    <div class="recipe-card-cover" data-open-detail="${recipe.id}">
      <img
        src="${escapeHtml(url)}"
        alt="${escapeHtml(recipe.name)}成品照"
        loading="lazy"
        decoding="async"
        data-dish-img="cover"
        data-fallback-emoji="${emoji}"
      />
    </div>
  `;
}

function renderDishHero(recipe, cls = 'detail-hero-photo') {
  const url = getRecipeImageUrl(recipe);
  if (!url) return '';
  const emoji = escapeHtml(recipe?.emoji || '🍲');
  return `
    <div class="${cls}">
      <img
        src="${escapeHtml(url)}"
        alt="${escapeHtml(recipe.name)}成品照"
        decoding="async"
        data-dish-img="hero"
        data-fallback-emoji="${emoji}"
      />
    </div>
  `;
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}

function haptic(pattern = 10) {
  try {
    if (
      navigator.vibrate &&
      (!navigator.userActivation || navigator.userActivation.hasBeenActive)
    ) {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore on unsupported browsers (e.g. iOS Safari)
  }
}

// ==========================================
// NAVIGATION & MODALS
// ==========================================
function switchTab(tabName, silent = false) {
  if (!silent) haptic(8);
  ui.activeTab = tabName;
  document.querySelectorAll('.tab-panel').forEach((p) => {
    p.classList.toggle('active', p.id === `tab-${tabName}`);
  });
  document.querySelectorAll('.nav-btn, .m-nav-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tabName);
  });
  if (tabName === 'wheel') drawWheel();
  if (tabName === 'fridge') renderFridgeTab();
  if (tabName === 'weekly') renderWeekly();
  if (tabName === 'shopping') renderShopping();
  if (tabName === 'library') {
    renderLibrary();
    renderHistory();
  }
}

function openModal(id) {
  const modal = document.getElementById(id);
  const card = modal.querySelector('.modal-card');
  if (card) card.style.transform = '';
  modal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeModal(id) {
  const modal = document.getElementById(id);
  modal.classList.add('hidden');
  const anyOpen = Array.from(document.querySelectorAll('.modal-backdrop')).some(
    (m) => !m.classList.contains('hidden')
  );
  if (!anyOpen) document.body.style.overflow = '';
}

function updateNavBadges() {
  const weeklyDishCount =
    Object.values(state.weeklyPlan).reduce((sum, arr) => sum + arr.length, 0) +
    Object.values(state.weeklyBreakfast).reduce((sum, arr) => sum + arr.length, 0);
  document.getElementById('weeklyCountBadge').textContent = weeklyDishCount;
  const mWeekly = document.getElementById('mWeeklyBadge');
  if (mWeekly) {
    mWeekly.textContent = weeklyDishCount;
    mWeekly.classList.toggle('zero', weeklyDishCount === 0);
  }

  const shopItems = computeShoppingItems();
  const remaining = shopItems.filter((it) => !state.checkedShopping[it.key]).length;
  document.getElementById('shoppingCountBadge').textContent = remaining;
  const mShop = document.getElementById('mShoppingBadge');
  if (mShop) {
    mShop.textContent = remaining;
    mShop.classList.toggle('zero', remaining === 0);
  }
}

// ==========================================
// TAB 1A: SERVINGS-BASED COMBO COMPOSER (依人數配菜)
// ==========================================
function matchesSelectedCuisines(recipe, cuisines) {
  if (!cuisines || cuisines.length === 0) return true;
  if (cuisines.includes('banquet') && getMealType(recipe) === 'banquet') return true;
  return cuisines.includes(recipe.cuisine);
}

// ===== Vegetarian (素食) attributes & strict guards =====
const EGG_DAIRY_RE = /(蛋|奶|起司|乳酪|優格)/;
const ALLIUM_RE = /(蒜|蔥|韭|蕗蕎|興渠)/; // 五辛：蔥、蒜、韭、蕗蕎、興渠（洋蔥含「蔥」字）
const SPICY_RE = /(辣|胡椒|花椒|泡菜)/;

function isVegRecipe(recipe) {
  return recipe?.cuisine === '素食料理';
}

function isVegMode(cuisines) {
  return Array.isArray(cuisines) && cuisines.includes('素食料理');
}

function getVegAttrs(recipe) {
  const names = (recipe?.ingredients || []).map((i) => i.name).join(' ');
  return {
    vegType: recipe?.vegType || (EGG_DAIRY_RE.test(names) ? 'ovo-lacto' : 'vegan'),
    hasAllium: ALLIUM_RE.test(names),
    spicy: SPICY_RE.test(names),
  };
}

function passesVegFilters(recipe, s = state.mealSettings) {
  if (!isVegRecipe(recipe)) return false;
  const a = getVegAttrs(recipe);
  if (s.vegMode === 'vegan' && a.vegType !== 'vegan') return false;
  if (s.vegNoAllium && a.hasAllium) return false;
  if (s.vegNoSpicy && a.spicy) return false;
  return true;
}

function renderVegBadges(recipe) {
  if (!isVegRecipe(recipe)) return '';
  const a = getVegAttrs(recipe);
  const typeBadge =
    a.vegType === 'vegan'
      ? '<span class="tag vegan">🌱 純素</span>'
      : '<span class="tag ovolacto">🥚 蛋奶素</span>';
  const alliumBadge = a.hasAllium
    ? '<span class="tag allium">🧄 含五辛</span>'
    : '<span class="tag noallium">🌿 無五辛</span>';
  return `${typeBadge}${alliumBadge}`;
}

function getVegSearchKeywords(recipe) {
  if (!isVegRecipe(recipe)) return '';
  const a = getVegAttrs(recipe);
  const typeKw = a.vegType === 'vegan' ? '純素 全素 植物性' : '蛋奶素 奶蛋素';
  const alliumKw = a.hasAllium ? '含五辛 五辛素' : '無五辛 不含五辛';
  const spicyKw = a.spicy ? '辣 辛辣' : '不辣 清淡';
  return `素食 蔬食 吃素 ${typeKw} ${alliumKw} ${spicyKw}`;
}

// ===== Global Family Food Avoidance / Allergy Blacklist (v2.6) =====
const FAMILY_AVOID_PRESETS = [
  { key: 'beef', label: '🐄 不吃牛', short: '不吃牛', re: /(牛肉|牛五花|牛肋|牛腱|牛丼|雪濃牛)/ },
  { key: 'crustacean', label: '🦐 不吃蝦蟹（甲殼）', short: '蝦蟹', re: /(白蝦|草蝦|大蝦|蝦仁|櫻花蝦|醉蝦|蝦球|鮮蝦|螃蟹|蟹)/ },
  { key: 'shellfish', label: '🦪 不吃貝類中卷（蛤蜊鮮蚵）', short: '蛤蜊鮮蚵', re: /(蛤蜊|鮮蚵|蚵仔|中卷|透抽|干貝|烏魚子)/ },
  { key: 'fish', label: '🐟 不吃魚', short: '不吃魚', re: /(鮭魚|鱈魚|鯖魚|鱸魚|黃金魚|黃魚|魚片|吻仔魚|小魚乾|鮪魚|魚板)/ },
  { key: 'offal', label: '🐷 不吃內臟／血糕', short: '內臟血糕', re: /(大腸|豬肝|腰花|豬肚|豬血|鴨血)/ },
  { key: 'spicy', label: '🌶️ 不吃辣', short: '不吃辣', re: /(辣|麻婆|泡菜|剁椒|宮保|紅油)/ },
  { key: 'bitter_melon', label: '🥒 不吃苦瓜', short: '苦瓜', re: /苦瓜/ },
  { key: 'eggplant', label: '🍆 不吃茄子', short: '茄子', re: /茄子/ },
  { key: 'bell_pepper', label: '🫑 不吃青椒／彩椒', short: '青椒彩椒', re: /(青椒|彩椒|甜椒)/ },
  { key: 'taro', label: '🍠 不吃芋頭', short: '芋頭', re: /芋頭/ },
  { key: 'nuts', label: '🥜 堅果花生過敏', short: '堅果花生', re: /(花生|腰果|核桃|松子|胡麻|芝麻醬)/ },
];

const FAMILY_AVOID_MAP = new Map(FAMILY_AVOID_PRESETS.map((p) => [p.key, p]));

function passesFamilyAvoid(recipe) {
  const fa = state.familyAvoid;
  if (!fa) return true;
  const presets = fa.presets || [];
  const custom = fa.custom || [];
  if (!presets.length && !custom.length) return true;

  const text = `${recipe?.name || ''} ${(recipe?.ingredients || []).map((i) => i.name).join(' ')}`;
  for (const key of presets) {
    const p = FAMILY_AVOID_MAP.get(key);
    if (p && p.re.test(text)) return false;
  }
  for (const word of custom) {
    const clean = String(word || '').trim();
    if (clean && text.toLowerCase().includes(clean.toLowerCase())) return false;
  }
  return true;
}

function getActiveAvoidLabels() {
  const fa = state.familyAvoid || { presets: [], custom: [] };
  const labels = [];
  (fa.presets || []).forEach((k) => {
    const p = FAMILY_AVOID_MAP.get(k);
    if (p) labels.push(p.short);
  });
  (fa.custom || []).forEach((w) => {
    if (w) labels.push(w);
  });
  return labels;
}

function renderAvoidBars() {
  const labels = getActiveAvoidLabels();
  const isEmpty = labels.length === 0;
  const html = isEmpty
    ? `
      <div class="avoid-bar is-empty">
        <div class="avoid-bar-left">
          <span class="avoid-bar-title">🚫 家庭固定忌口：未設定</span>
          <span class="muted sm-text">（可設定不吃牛、海鮮過敏、苦瓜、茄子…）</span>
        </div>
        <button type="button" class="avoid-open-btn" data-open-avoid="1">⚙️ 設定忌口</button>
      </div>
    `
    : `
      <div class="avoid-bar">
        <div class="avoid-bar-left">
          <span class="avoid-bar-title">🚫 已自動避開：</span>
          ${labels.map((l) => `<span class="avoid-pill">${escapeHtml(l)}</span>`).join('')}
        </div>
        <button type="button" class="avoid-open-btn" data-open-avoid="1">⚙️ 修改 (${labels.length})</button>
      </div>
    `;
  document.querySelectorAll('[data-avoid-slot]').forEach((slot) => {
    slot.innerHTML = html;
  });
}

function renderAvoidModal() {
  const fa = state.familyAvoid || { presets: [], custom: [] };
  const presetEl = document.getElementById('avoidPresetChips');
  if (presetEl) {
    presetEl.innerHTML = FAMILY_AVOID_PRESETS.map(
      (p) =>
        `<button type="button" class="chip ${fa.presets.includes(p.key) ? 'active' : ''}" data-avoid-preset="${p.key}">${p.label}</button>`
    ).join('');
  }

  const customEl = document.getElementById('customAvoidList');
  if (customEl) {
    customEl.innerHTML = (fa.custom || []).length
      ? fa.custom
          .map(
            (w) => `
            <span class="fridge-sel-pill">
              <span>🚫 ${escapeHtml(w)}</span>
              <button type="button" data-remove-custom-avoid="${escapeHtml(w)}" aria-label="移除${escapeHtml(w)}">✕</button>
            </span>
          `
          )
          .join('')
      : `<span class="muted sm-text">尚無自訂忌口字詞</span>`;
  }

  const impactEl = document.getElementById('avoidImpactSummary');
  if (impactEl) {
    const all = getAllRecipes();
    const blocked = all.filter((r) => !passesFamilyAvoid(r)).length;
    const labels = getActiveAvoidLabels();
    impactEl.textContent =
      labels.length === 0
        ? `目前尚未設定任何家庭忌口（全站 ${all.length} 道料理皆可推薦）`
        : `已啟用 ${labels.length} 項忌口條件，全站自動幫你過濾掉 ${blocked} 道含忌口食材的料理（剩餘 ${all.length - blocked} 道安全推薦）`;
  }
}

function onFamilyAvoidChanged() {
  saveState();
  renderAvoidBars();
  renderAvoidModal();
  generateMealCombo(false);
  refreshWheelPool(true);
  renderFridgeTab();
  renderOneBowlTab();
  generateSteamerCombo(false);
  renderLibrary();
}

function openAvoidFoodModal() {
  renderAvoidModal();
  openModal('avoidFoodModal');
}

// ===== Staple Selection & Anti-Clash Rules (v2.5) =====
const STAPLE_MODES = {
  rice: {
    short: '🍚 配白飯',
    banner: '🍚 今日主食：家裡煮白飯（已自動排除炒飯／義麵等澱粉主菜，且不配鴨血糕／米血糕）',
    hint: '✓ 已煮白飯：自動排除炒飯、義大利麵、烏龍麵、油飯，且不配鴨血糕／米血糕',
  },
  noodle: {
    short: '🍜 配白麵',
    banner: '🍜 今日主食：家裡煮白麵（已自動排除炒飯／義麵／油飯等澱粉主食與麵線冬粉湯）',
    hint: '✓ 已煮白麵：自動排除炒飯、丼飯、油飯、義大利麵、湯麵，並避開麵線／冬粉湯',
  },
  dumpling: {
    short: '🥟 吃水餃',
    banner: '🥟 今日主食：水餃／鍋貼（已嚴格避開扁食湯／餛飩湯，改配清爽小菜與百搭好湯）',
    hint: '✓ 吃水餃／鍋貼：自動改配清爽小菜／快炒時蔬＋百搭湯，嚴格避開扁食湯、餛飩湯！',
  },
  one_dish: {
    short: '🍝 一盤搞定',
    banner: '🍝 今日主食：一盤主食搞定（直接抽炒飯／義麵／丼飯／拌麵，同桌絕不重複雙澱粉）',
    hint: '✓ 免另外煮飯：直接抽 1 道炒飯／義大利麵／丼飯／拌麵／煎餃，多道時自動搭小菜或配菜',
  },
};

function isStarchMainDish(recipe) {
  const name = recipe?.name || '';
  if (
    /(炒飯|拌飯|丼|油飯|米糕|咖哩.*飯|鰻魚飯|義大利麵|筆管麵|烏龍麵|拌麵|湯麵|牛肉麵|麵線|冬粉煲|粉絲煲|雜菜冬粉|炒年糕|水餃|煎餃|鍋貼)/.test(
      name
    )
  ) {
    return true;
  }
  if (recipe?.isCustom) {
    const ings = (recipe.ingredients || []).map((i) => i.name).join(' ');
    if (/(義大利麵|筆管麵|烏龍麵|關廟麵|拉麵|麵線|水餃|鍋貼|年糕)/.test(ings)) return true;
  }
  return false;
}

function isBloodRiceCakeDish(recipe) {
  const name = recipe?.name || '';
  const text = `${name} ${(recipe?.ingredients || []).map((i) => i.name).join(' ')}`;
  return /(鴨血糕|豬血糕|米血糕|米血|紫菜糕|糯米腸)/.test(text) || /年糕/.test(name);
}

function isDumplingDish(recipe) {
  const text = `${recipe?.name || ''} ${(recipe?.ingredients || []).map((i) => i.name).join(' ')}`;
  return /(水餃|煎餃|鍋貼)/.test(text);
}

function isWontonOrDumplingClashSoup(recipe) {
  const text = `${recipe?.name || ''} ${(recipe?.ingredients || []).map((i) => i.name).join(' ')}`;
  return /(扁食|餛飩|雲吞|水餃|湯圓|麵線|冬粉|粉絲|烏龍|拉麵|泡麵)/.test(text);
}

function isNoodleClashSoup(recipe) {
  const text = `${recipe?.name || ''} ${(recipe?.ingredients || []).map((i) => i.name).join(' ')}`;
  return /(麵線|冬粉|粉絲|烏龍|拉麵|泡麵)/.test(text);
}

function isDumplingCompanionDish(recipe) {
  const mt = getMealType(recipe);
  if (mt === 'side') return true;
  if (mt !== 'main') return false;
  if (isStarchMainDish(recipe) || isBloodRiceCakeDish(recipe)) return false;
  return (
    (recipe.time || 20) <= 25 &&
    /(高麗菜|空心菜|水蓮|絲瓜|苦瓜|花椰菜|時蔬|茄子|四季豆|豆腐|炒蛋|滑蛋|菜脯蛋|烘蛋|玉子燒|杏鮑菇|雙菇)/.test(
      recipe.name || ''
    )
  );
}

function allowsDishForStaple(recipe, stapleMode) {
  if (stapleMode === 'rice') {
    return !isStarchMainDish(recipe) && !isBloodRiceCakeDish(recipe);
  }
  if (stapleMode === 'noodle') {
    return !isStarchMainDish(recipe);
  }
  if (stapleMode === 'dumpling') {
    return isDumplingCompanionDish(recipe);
  }
  return true;
}

function allowsSoupForStaple(recipe, stapleMode, hasDumplingMain = false) {
  if (stapleMode === 'dumpling' || hasDumplingMain) {
    return !isWontonOrDumplingClashSoup(recipe);
  }
  if (stapleMode === 'noodle' || stapleMode === 'one_dish') {
    return !isNoodleClashSoup(recipe);
  }
  return true;
}

function pickFromPool(primaryPool, fallbackPool, excludeSet, avoidRecent, dayExclude = null) {
  const filterFresh = (arr) =>
    arr.filter((r) => !excludeSet.has(r.id) && (!avoidRecent || !isRecentlyCooked(r.id)));
  const filterNonDup = (arr) => arr.filter((r) => !excludeSet.has(r.id));

  let candidates = filterFresh(primaryPool);
  if (!candidates.length) candidates = filterNonDup(primaryPool);
  if (!candidates.length && fallbackPool) candidates = filterFresh(fallbackPool);
  if (!candidates.length && fallbackPool) candidates = filterNonDup(fallbackPool);
  // Last resort (e.g. small vegan pools over 7 days): allow weekly repeats, never same-day duplicates
  if (!candidates.length && dayExclude) {
    candidates = primaryPool.filter((r) => !dayExclude.has(r.id));
  }
  if (!candidates.length) return null;

  return candidates[Math.floor(Math.random() * candidates.length)];
}

function pickBreakfastRecipe(breakfastCuisine, excludeSet, avoidRecent, dayExclude = new Set()) {
  const allBreakfasts = getAllRecipes().filter(
    (r) => getMealType(r) === 'breakfast' && passesFamilyAvoid(r)
  );
  const vegForced = breakfastCuisine === '素食料理' || isVegMode(state.mealSettings.cuisines);
  if (vegForced) {
    // Strict guard: never fall back to non-vegetarian breakfasts
    const vegPool = allBreakfasts.filter((r) => passesVegFilters(r));
    return pickFromPool(vegPool, null, excludeSet, avoidRecent, dayExclude);
  }
  const preferred =
    breakfastCuisine && breakfastCuisine !== 'all'
      ? allBreakfasts.filter((r) => r.cuisine === breakfastCuisine)
      : allBreakfasts;
  return pickFromPool(preferred, allBreakfasts, excludeSet, avoidRecent, dayExclude);
}

function pickMainOrBanquetRecipe(
  cuisines,
  excludeSet,
  avoidRecent,
  dayExclude = null,
  stapleMode = state.mealSettings.stapleMode || 'rice'
) {
  const all = getAllRecipes().filter((r) => passesFamilyAvoid(r));
  const dishOk = (r) => allowsDishForStaple(r, stapleMode === 'one_dish' ? 'rice' : stapleMode);

  if (isVegMode(cuisines)) {
    const vegMains = all.filter((r) => {
      const mt = getMealType(r);
      const typeOk =
        stapleMode === 'dumpling' ? mt === 'side' || mt === 'main' : mt === 'main' || mt === 'banquet';
      return typeOk && passesVegFilters(r) && dishOk(r);
    });
    return pickFromPool(vegMains, null, excludeSet, avoidRecent, dayExclude);
  }

  if (stapleMode === 'dumpling') {
    const primaryDump = all.filter(
      (r) => isDumplingCompanionDish(r) && matchesSelectedCuisines(r, cuisines)
    );
    const fallbackDump = all.filter((r) => isDumplingCompanionDish(r));
    return pickFromPool(primaryDump, fallbackDump, excludeSet, avoidRecent, dayExclude);
  }

  const onlyBanquet = cuisines.length === 1 && cuisines[0] === 'banquet';
  const primaryBase = onlyBanquet
    ? all.filter((r) => getMealType(r) === 'banquet' && dishOk(r))
    : all.filter((r) => {
        const mt = getMealType(r);
        return (mt === 'main' || mt === 'banquet') && dishOk(r) && matchesSelectedCuisines(r, cuisines);
      });
  const fallbackBase = all.filter((r) => {
    const mt = getMealType(r);
    return (mt === 'main' || mt === 'banquet') && dishOk(r);
  });
  return pickFromPool(primaryBase, fallbackBase, excludeSet, avoidRecent, dayExclude);
}

function pickOneDishStarchRecipe(cuisines, excludeSet, avoidRecent, dayExclude = null) {
  const all = getAllRecipes().filter((r) => {
    const mt = getMealType(r);
    return (mt === 'main' || mt === 'banquet') && isStarchMainDish(r) && passesFamilyAvoid(r);
  });
  if (isVegMode(cuisines)) {
    const vegStarch = all.filter((r) => passesVegFilters(r));
    return pickFromPool(vegStarch, null, excludeSet, avoidRecent, dayExclude);
  }
  const preferred = all.filter((r) => matchesSelectedCuisines(r, cuisines));
  return pickFromPool(preferred, all, excludeSet, avoidRecent, dayExclude);
}

function pickSideRecipe(cuisines, excludeSet, avoidRecent, dayExclude = null) {
  const allSides = getAllRecipes().filter((r) => getMealType(r) === 'side' && passesFamilyAvoid(r));
  if (isVegMode(cuisines)) {
    const vegSides = allSides.filter((r) => passesVegFilters(r));
    return pickFromPool(vegSides, null, excludeSet, avoidRecent, dayExclude);
  }
  const preferred = allSides.filter((r) => matchesSelectedCuisines(r, cuisines));
  return pickFromPool(preferred, allSides, excludeSet, avoidRecent, dayExclude);
}

function pickGreensRecipe(cuisines, excludeSet, avoidRecent, dayExclude = null) {
  const allGreens = getAllRecipes().filter((r) => isGreensDish(r) && passesFamilyAvoid(r));
  if (isVegMode(cuisines)) {
    const vegGreens = allGreens.filter((r) => passesVegFilters(r));
    return pickFromPool(vegGreens, null, excludeSet, avoidRecent, dayExclude);
  }
  const preferred = allGreens.filter((r) => matchesSelectedCuisines(r, cuisines));
  return pickFromPool(preferred, allGreens, excludeSet, avoidRecent, dayExclude);
}

function pickSoupRecipe(
  cuisines,
  excludeSet,
  avoidRecent,
  dayExclude = null,
  stapleMode = state.mealSettings.stapleMode || 'rice',
  hasDumplingMain = false
) {
  const allSoups = getAllRecipes().filter(
    (r) =>
      getMealType(r) === 'soup' &&
      passesFamilyAvoid(r) &&
      allowsSoupForStaple(r, stapleMode, hasDumplingMain)
  );
  if (isVegMode(cuisines)) {
    const vegSoups = allSoups.filter((r) => passesVegFilters(r));
    return pickFromPool(vegSoups, null, excludeSet, avoidRecent, dayExclude);
  }
  const preferred = allSoups.filter((r) => matchesSelectedCuisines(r, cuisines));
  return pickFromPool(preferred, allSoups, excludeSet, avoidRecent, dayExclude);
}

function vegPanelHtml() {
  const s = state.mealSettings;
  const pool = getAllRecipes().filter((r) => passesVegFilters(r));
  const count = (kind) =>
    pool.filter((r) => {
      const m = getMealType(r);
      return kind === 'main' ? m === 'main' || m === 'banquet' : m === kind;
    }).length;
  return `
    <div class="veg-panel">
      <div class="veg-panel-head">🥬 素食細項設定 <span class="veg-lock">已鎖定只配素食</span></div>
      <div class="chip-row compact">
        <button type="button" class="chip ${s.vegMode !== 'vegan' ? 'active' : ''}" data-veg-mode="ovo-lacto">🥚 蛋奶素（可吃蛋奶）</button>
        <button type="button" class="chip ${s.vegMode === 'vegan' ? 'active' : ''}" data-veg-mode="vegan">🌱 純素／全素（不含蛋奶）</button>
      </div>
      <div class="chip-row compact">
        <button type="button" class="chip ${s.vegNoAllium ? 'active' : ''}" data-veg-toggle="vegNoAllium">🚫 忌五辛（蔥蒜韭洋蔥）</button>
        <button type="button" class="chip ${s.vegNoSpicy ? 'active' : ''}" data-veg-toggle="vegNoSpicy">🌶️ 不吃辣／辛香料</button>
      </div>
      <div class="veg-panel-count">
        符合條件：主菜 ${count('main')}（含炒燙青菜 ${pool.filter((r) => isGreensDish(r)).length}）・小菜 ${count('side')}・煲湯 ${count('soup')}・早餐 ${count('breakfast')} 道
      </div>
    </div>
  `;
}

function renderVegPanels() {
  const s = state.mealSettings;
  const comboVeg = isVegMode(s.cuisines) || s.breakfastCuisine === '素食料理';
  const visibility = {
    combo: comboVeg,
    autofill: comboVeg,
    wheel: ui.wheelFilters.cuisine === '素食料理',
    library: ui.libraryFilters.cuisine === '素食料理',
    fridge: state.fridgeState?.diet === 'veg',
    onebowl: ui.oneBowl.diet === 'veg',
    steamer: ui.steamer.diet === 'veg',
  };
  const html = vegPanelHtml();
  document.querySelectorAll('[data-veg-slot]').forEach((slot) => {
    slot.innerHTML = visibility[slot.dataset.vegSlot] ? html : '';
  });
}

function onVegSettingsChanged() {
  saveState();
  renderVegPanels();
  const s = state.mealSettings;
  if (isVegMode(s.cuisines) || s.breakfastCuisine === '素食料理') generateMealCombo(false);
  if (ui.wheelFilters.cuisine === '素食料理') refreshWheelPool(true);
  if (ui.libraryFilters.cuisine === '素食料理') renderLibrary();
  if (state.fridgeState?.diet === 'veg') renderFridgeTab();
  if (ui.oneBowl.diet === 'veg') renderOneBowlTab();
  if (ui.steamer.diet === 'veg') generateSteamerCombo(false);
}

function buildDayCombo(settings, weekUsedBreakfast = new Set(), weekUsedDinner = new Set()) {
  const dayBreakfast = [];
  const dayDishes = [];
  const daySoups = [];

  if (settings.includeBreakfast) {
    const bf = pickBreakfastRecipe(
      settings.breakfastCuisine,
      weekUsedBreakfast,
      settings.avoidRecent
    );
    if (bf) {
      dayBreakfast.push(bf.id);
      weekUsedBreakfast.add(bf.id);
    }
  }

  const localUsed = new Set(weekUsedDinner);
  const dayUsed = new Set();
  const stapleMode = settings.stapleMode || 'rice';
  const dishTotal = Math.max(1, Number(settings.dishCount) || 2);
  const requestedGreens = Math.max(0, Number(settings.greensCount) || 0);

  if (stapleMode === 'one_dish') {
    // Slot 0: exactly ONE standalone starch main dish (fried rice / pasta / udon / donburi / dumplings)
    const firstStarch = pickOneDishStarchRecipe(
      settings.cuisines,
      localUsed,
      settings.avoidRecent,
      dayUsed
    );
    if (firstStarch) {
      dayDishes.push(firstStarch.id);
      localUsed.add(firstStarch.id);
      dayUsed.add(firstStarch.id);
      weekUsedDinner.add(firstStarch.id);
    }
    const extraSlots = Math.max(0, dishTotal - 1);
    const greensSlots = Math.min(requestedGreens, extraSlots);
    const otherSlots = extraSlots - greensSlots;

    for (let i = 0; i < otherSlots; i++) {
      const preferSide = i === 0 && settings.includeSide;
      const comp = preferSide
        ? pickSideRecipe(settings.cuisines, localUsed, settings.avoidRecent, dayUsed)
        : pickMainOrBanquetRecipe(
            settings.cuisines,
            localUsed,
            settings.avoidRecent,
            dayUsed,
            'rice'
          );
      if (comp) {
        dayDishes.push(comp.id);
        localUsed.add(comp.id);
        dayUsed.add(comp.id);
        weekUsedDinner.add(comp.id);
      }
    }
    for (let g = 0; g < greensSlots; g++) {
      const gp = pickGreensRecipe(settings.cuisines, localUsed, settings.avoidRecent, dayUsed);
      if (gp) {
        dayDishes.push(gp.id);
        localUsed.add(gp.id);
        dayUsed.add(gp.id);
        weekUsedDinner.add(gp.id);
      }
    }
  } else if (stapleMode === 'dumpling') {
    const greensSlots = Math.min(requestedGreens, dishTotal);
    const otherSlots = dishTotal - greensSlots;
    for (let i = 0; i < otherSlots; i++) {
      const pick =
        i === 0
          ? pickSideRecipe(settings.cuisines, localUsed, settings.avoidRecent, dayUsed) ||
            pickMainOrBanquetRecipe(
              settings.cuisines,
              localUsed,
              settings.avoidRecent,
              dayUsed,
              'dumpling'
            )
          : pickMainOrBanquetRecipe(
              settings.cuisines,
              localUsed,
              settings.avoidRecent,
              dayUsed,
              'dumpling'
            );
      if (pick) {
        dayDishes.push(pick.id);
        localUsed.add(pick.id);
        dayUsed.add(pick.id);
        weekUsedDinner.add(pick.id);
      }
    }
    for (let g = 0; g < greensSlots; g++) {
      const gp = pickGreensRecipe(settings.cuisines, localUsed, settings.avoidRecent, dayUsed);
      if (gp) {
        dayDishes.push(gp.id);
        localUsed.add(gp.id);
        dayUsed.add(gp.id);
        weekUsedDinner.add(gp.id);
      }
    }
  } else {
    // 'rice' or 'noodle': user-chosen greensCount + optional side + main dishes
    const greensSlots = Math.min(requestedGreens, dishTotal);
    const remainAfterGreens = dishTotal - greensSlots;
    const wantSide = settings.includeSide && remainAfterGreens >= 1 && dishTotal >= 2;
    const mainTarget = wantSide ? remainAfterGreens - 1 : remainAfterGreens;

    for (let i = 0; i < mainTarget; i++) {
      const pick = pickMainOrBanquetRecipe(
        settings.cuisines,
        localUsed,
        settings.avoidRecent,
        dayUsed,
        stapleMode
      );
      if (pick) {
        dayDishes.push(pick.id);
        localUsed.add(pick.id);
        dayUsed.add(pick.id);
        weekUsedDinner.add(pick.id);
      }
    }

    for (let g = 0; g < greensSlots; g++) {
      const gp = pickGreensRecipe(settings.cuisines, localUsed, settings.avoidRecent, dayUsed);
      if (gp) {
        dayDishes.push(gp.id);
        localUsed.add(gp.id);
        dayUsed.add(gp.id);
        weekUsedDinner.add(gp.id);
      }
    }

    if (wantSide) {
      const sidePick = pickSideRecipe(settings.cuisines, localUsed, settings.avoidRecent, dayUsed);
      if (sidePick) {
        dayDishes.push(sidePick.id);
        localUsed.add(sidePick.id);
        dayUsed.add(sidePick.id);
        weekUsedDinner.add(sidePick.id);
      }
    }
  }

  const hasDumplingMain = dayDishes.some((id) => isDumplingDish(getRecipeById(id)));
  const soupTotal = Math.max(0, Number(settings.soupCount) || 0);
  for (let i = 0; i < soupTotal; i++) {
    const sp = pickSoupRecipe(
      settings.cuisines,
      localUsed,
      settings.avoidRecent,
      dayUsed,
      stapleMode,
      hasDumplingMain
    );
    if (sp) {
      daySoups.push(sp.id);
      localUsed.add(sp.id);
      dayUsed.add(sp.id);
      weekUsedDinner.add(sp.id);
    }
  }

  return {
    breakfast: dayBreakfast[0] || null,
    dishes: dayDishes,
    soups: daySoups,
  };
}

function generateMealCombo(animateToast = false) {
  const s = state.mealSettings;
  const result = buildDayCombo(s, new Set(), new Set());
  ui.currentCombo = result;
  renderComboStage();
  if (animateToast) {
    const preset = getServingPreset(s.servings);
    showToast(`已為「${preset.label}」重新配好 ${s.dishCount} 菜 ${s.soupCount} 湯！`);
  }
}

function swapComboSlot(kind, index = 0) {
  haptic(8);
  const s = state.mealSettings;
  if (kind === 'breakfast') {
    const exclude = new Set(ui.currentCombo.breakfast ? [ui.currentCombo.breakfast] : []);
    const next = pickBreakfastRecipe(s.breakfastCuisine, exclude, s.avoidRecent);
    if (next) {
      ui.currentCombo.breakfast = next.id;
      renderComboStage();
      showToast(`早餐已換成「${next.name}」`);
    }
    return;
  }

  const stapleMode = s.stapleMode || 'rice';
  const exclude = new Set([...ui.currentCombo.dishes, ...ui.currentCombo.soups]);
  if (kind === 'dish') {
    const oldId = ui.currentCombo.dishes[index];
    const oldRecipe = getRecipeById(oldId);
    const isOldSide = oldRecipe && getMealType(oldRecipe) === 'side';
    const isOldGreens = oldRecipe && isGreensDish(oldRecipe) && (Number(s.greensCount) || 0) > 0;
    let next = null;
    if (stapleMode === 'one_dish' && index === 0) {
      next = pickOneDishStarchRecipe(s.cuisines, exclude, s.avoidRecent);
    } else if (isOldGreens) {
      next = pickGreensRecipe(s.cuisines, exclude, s.avoidRecent);
    } else if (isOldSide) {
      next = pickSideRecipe(s.cuisines, exclude, s.avoidRecent);
    } else {
      next = pickMainOrBanquetRecipe(
        s.cuisines,
        exclude,
        s.avoidRecent,
        null,
        stapleMode === 'one_dish' ? 'rice' : stapleMode
      );
    }
    if (next) {
      ui.currentCombo.dishes[index] = next.id;
      // If new dish is dumplings, ensure existing soups don't clash with wonton/bianshi
      if (isDumplingDish(next)) {
        ui.currentCombo.soups = ui.currentCombo.soups.map((sid) => {
          const sr = getRecipeById(sid);
          if (sr && isWontonOrDumplingClashSoup(sr)) {
            const safeSp = pickSoupRecipe(s.cuisines, exclude, s.avoidRecent, null, 'dumpling', true);
            return safeSp ? safeSp.id : sid;
          }
          return sid;
        });
      }
      renderComboStage();
      showToast(`已單獨替換為「${next.name}」`);
    }
  } else if (kind === 'soup') {
    const hasDumplingMain = ui.currentCombo.dishes.some((id) => isDumplingDish(getRecipeById(id)));
    const next = pickSoupRecipe(
      s.cuisines,
      exclude,
      s.avoidRecent,
      null,
      stapleMode,
      hasDumplingMain
    );
    if (next) {
      ui.currentCombo.soups[index] = next.id;
      renderComboStage();
      showToast(`湯品已換成「${next.name}」`);
    }
  }
}

function syncComboControlsUI() {
  const s = state.mealSettings;
  const preset = getServingPreset(s.servings);

  const stapleKey = s.stapleMode || 'rice';
  const stapleMeta = STAPLE_MODES[stapleKey] || STAPLE_MODES.rice;

  document.getElementById('comboSummaryBadge').textContent =
    `${s.servings} 人 · ${stapleMeta.short} · ${s.dishCount} 菜 ${s.soupCount} 湯${s.includeBreakfast ? ' ＋早餐' : ''}`;
  document.getElementById('comboAvoidDaysLabel').textContent = state.avoidDays;
  document.getElementById('comboStageTitle').textContent =
    `為「${preset.label}」配好的菜單（${s.dishCount} 菜 ${s.soupCount} 湯）`;

  document.querySelectorAll('#comboServingsChips .chip').forEach((c) => {
    c.classList.toggle('active', Number(c.dataset.servings) === s.servings);
  });
  document.querySelectorAll('#comboStapleChips .chip').forEach((c) => {
    c.classList.toggle('active', c.dataset.staple === stapleKey);
  });
  const hintEl = document.getElementById('comboStapleRuleHint');
  if (hintEl) hintEl.textContent = stapleMeta.hint;
  document.querySelectorAll('#comboDishCountChips .chip').forEach((c) => {
    c.classList.toggle('active', Number(c.dataset.dishes) === s.dishCount);
  });
  document.querySelectorAll('#comboGreensCountChips .chip').forEach((c) => {
    c.classList.toggle('active', Number(c.dataset.greens) === (Number(s.greensCount) || 0));
  });
  document.querySelectorAll('#comboSoupCountChips .chip').forEach((c) => {
    c.classList.toggle('active', Number(c.dataset.soups) === s.soupCount);
  });
  document.querySelectorAll('#comboCuisineChips .chip').forEach((c) => {
    const val = c.dataset.value;
    if (val === 'all') {
      c.classList.toggle('active', s.cuisines.length === 0);
    } else {
      c.classList.toggle('active', s.cuisines.includes(val));
    }
  });
  document.querySelectorAll('#comboBreakfastCuisineChips .chip').forEach((c) => {
    c.classList.toggle('active', c.dataset.value === s.breakfastCuisine);
  });

  document.getElementById('comboIncludeSideToggle').checked = !!s.includeSide;
  document.getElementById('comboIncludeBreakfastToggle').checked = !!s.includeBreakfast;
  document.getElementById('comboAvoidRecentToggle').checked = !!s.avoidRecent;
  document
    .getElementById('comboBreakfastCuisineWrap')
    .classList.toggle('hidden', !s.includeBreakfast);
  renderVegPanels();
  renderAvoidBars();
}

function renderComboDishRow(recipeId, kind, idx) {
  const r = getRecipeById(recipeId);
  if (!r) return '';
  return `
    <div class="combo-dish-row">
      <div class="combo-dish-left" data-open-detail="${r.id}">
        ${renderDishThumb(r)}
        <div style="min-width:0">
          <div class="combo-dish-name">${escapeHtml(r.name)}</div>
          <div class="tag-row" style="margin-top:4px">
            ${renderMealBadge(r)}
            <span class="tag cuisine">${escapeHtml(r.cuisine)}</span>
            ${renderVegBadges(r)}
            <span class="tag">⏱️ ${r.time} 分</span>
            <span class="tag">${escapeHtml(r.difficulty)}</span>
          </div>
        </div>
      </div>
      <div class="combo-dish-actions">
        <a
          class="yt-btn sm"
          href="${escapeHtml(getYoutubeRecipeUrl(r))}"
          target="_blank"
          rel="noopener noreferrer"
          title="在 YouTube 搜尋「${escapeHtml(r.name)}」做法影片"
        >▶ YT</a>
        <button class="secondary-btn sm" data-swap-kind="${kind}" data-swap-idx="${idx}" title="只換掉這一道">
          🔄 換一道
        </button>
      </div>
    </div>
  `;
}

function renderComboStage() {
  syncComboControlsUI();
  const area = document.getElementById('comboResultArea');
  if (!area) return;

  const s = state.mealSettings;
  const stapleMeta = STAPLE_MODES[s.stapleMode || 'rice'] || STAPLE_MODES.rice;
  const groups = [
    `<div class="combo-staple-banner"><span>${escapeHtml(stapleMeta.banner)}</span></div>`,
  ];

  if (s.includeBreakfast && ui.currentCombo.breakfast) {
    groups.push(`
      <div class="combo-group breakfast-group">
        <div class="combo-group-head">
          <span>☀️ 獨立早餐</span>
          <span>1 道</span>
        </div>
        ${renderComboDishRow(ui.currentCombo.breakfast, 'breakfast', 0)}
      </div>
    `);
  }

  if (ui.currentCombo.dishes.length > 0) {
    groups.push(`
      <div class="combo-group">
        <div class="combo-group-head">
          <span>🍽️ 正餐菜色${s.greensCount > 0 ? `（含選配 ${Math.min(s.greensCount, ui.currentCombo.dishes.length)} 道青菜）` : ''}${s.includeSide && s.dishCount >= 2 ? '（含開胃小菜）' : ''}</span>
          <div style="display:flex;align-items:center;gap:8px">
            <button type="button" class="mini-pill-btn greens-pick-btn" data-pick-combo-greens="1">+ 🥬 自選青菜</button>
            <span>${ui.currentCombo.dishes.length} 菜</span>
          </div>
        </div>
        ${ui.currentCombo.dishes.map((id, i) => renderComboDishRow(id, 'dish', i)).join('')}
      </div>
    `);
  }

  if (ui.currentCombo.soups.length > 0) {
    groups.push(`
      <div class="combo-group soup-group">
        <div class="combo-group-head">
          <span>🍲 搭配煲湯</span>
          <span>${ui.currentCombo.soups.length} 湯</span>
        </div>
        ${ui.currentCombo.soups.map((id, i) => renderComboDishRow(id, 'soup', i)).join('')}
      </div>
    `);
  }

  area.innerHTML = groups.join('');
}

function assignComboToDay(dayKey, alsoLogCooked = false) {
  const { breakfast, dishes, soups } = ui.currentCombo;
  if (breakfast) {
    if (!state.weeklyBreakfast[dayKey]) state.weeklyBreakfast[dayKey] = [];
    if (!state.weeklyBreakfast[dayKey].includes(breakfast)) {
      state.weeklyBreakfast[dayKey].push(breakfast);
    }
  }
  const mainList = [...dishes, ...soups];
  if (!state.weeklyPlan[dayKey]) state.weeklyPlan[dayKey] = [];
  mainList.forEach((id) => {
    if (!state.weeklyPlan[dayKey].includes(id)) {
      state.weeklyPlan[dayKey].push(id);
    }
  });

  if (alsoLogCooked) {
    const allIds = [...(breakfast ? [breakfast] : []), ...mainList];
    const nowIso = new Date().toISOString();
    allIds.forEach((rid) => {
      state.history.unshift({
        id: `h_${Date.now()}_${rid}`,
        recipeId: rid,
        cookedAt: nowIso,
      });
    });
  }

  saveState();
  updateNavBadges();
  renderWeekly();
  renderShopping();
  renderLibrary();
  renderHistory();
  refreshWheelPool(false);

  const dayLabel = WEEKDAYS.find((d) => d.key === dayKey)?.label || '今天';
  showToast(
    alsoLogCooked
      ? `已將這組配菜加入${dayLabel}並記入下廚紀錄！`
      : `已將整組配菜（含早餐／湯）加入${dayLabel}菜單！`
  );
}

// ==========================================
// TAB 1C: SINGLE / RENTER ONE-BOWL NOODLES & RISOTTO (單身一碗搞定)
// ==========================================
function getOneBowlCandidates() {
  const ob = ui.oneBowl;
  return getAllRecipes().filter((r) => {
    const obType = getOneBowlType(r);
    if (!obType) return false;
    if (!passesFamilyAvoid(r)) return false;
    if (ob.diet === 'veg' && !passesVegFilters(r)) return false;
    if (ob.diet === 'meat' && isVegRecipe(r)) return false;
    if (ob.type !== 'all' && obType !== ob.type) return false;
    if (ob.fastOnly && (r.time || 20) > 20) return false;
    return true;
  });
}

function renderOneBowlTab() {
  const ob = ui.oneBowl;
  document.querySelectorAll('#obDietChips .chip').forEach((c) => {
    c.classList.toggle('active', c.dataset.obDiet === ob.diet);
  });
  document.querySelectorAll('#obTypeChips .chip').forEach((c) => {
    c.classList.toggle('active', c.dataset.obType === ob.type);
  });
  document.querySelectorAll('#obServingsChips .chip').forEach((c) => {
    c.classList.toggle('active', Number(c.dataset.obServings) === ob.servings);
  });
  const fastToggle = document.getElementById('obFastOnlyToggle');
  if (fastToggle) fastToggle.checked = !!ob.fastOnly;

  renderVegPanels();
  renderAvoidBars();

  const candidates = getOneBowlCandidates();
  const badge = document.getElementById('oneBowlCountBadge');
  if (badge) badge.textContent = `符合 ${candidates.length} 道`;

  const spotEl = document.getElementById('oneBowlSpotlightArea');
  const gridEl = document.getElementById('oneBowlQuickGrid');
  if (!spotEl || !gridEl) return;

  if (!candidates.length) {
    spotEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">🍜</div>
        <h3>目前條件下沒有符合的一碗料理</h3>
        <p class="muted">試試關閉「只看 20 分鐘快煮」或切換一碗分類！</p>
      </div>
    `;
    gridEl.innerHTML = '';
    return;
  }

  let current = candidates.find((r) => r.id === ob.currentId);
  if (!current) {
    current = candidates[0];
    ob.currentId = current.id;
  }

  const scale = ob.servings === 1 ? 0.5 : 1;
  const scaleLabel = ob.servings === 1 ? '1 人獨享份量（0.5x）' : '2 人共食份量（1x）';
  const obTypeLabel = {
    noodle_soup: '🍜 熱湯麵／鍋燒',
    dry_noodle: '🥢 乾拌麵／炒麵',
    risotto: '🍲 燉飯／丼炒飯',
  }[getOneBowlType(current)] || '🍜 一碗搞定';

  spotEl.innerHTML = `
    <div class="onebowl-spotlight-card">
      ${renderDishHero(current, 'result-photo-box')}
      <div class="result-top">
        <div class="result-emoji">${current.emoji}</div>
        <div class="result-meta">
          <h3>${escapeHtml(current.name)}</h3>
          <div class="tag-row">
            <span class="tag onebowl">${obTypeLabel}</span>
            <span class="tag cuisine">${escapeHtml(current.cuisine)}</span>
            ${renderVegBadges(current)}
            <span class="tag">⏱️ ${current.time} 分鐘</span>
            <span class="tag">${escapeHtml(current.difficulty)}</span>
          </div>
        </div>
      </div>
      <p class="result-summary">${escapeHtml(current.summary || '')}</p>
      <div style="font-size:0.82rem;font-weight:700;margin:10px 0 6px;color:var(--text-muted)">
        🥬 所需食材（已為你換算成 ${scaleLabel}）：
      </div>
      <div class="result-ingredients">
        ${(current.ingredients || [])
          .map(
            (ing) =>
              `<span class="ing-pill">${escapeHtml(ing.name)} ${formatNumber(scaleAmount(ing.amount, ing.unit, scale))}${escapeHtml(ing.unit)}</span>`
          )
          .join('')}
      </div>
      <div class="result-actions">
        <button type="button" class="primary-btn" data-ob-cook="${current.id}">✓ 決定今晚煮這碗</button>
        <button type="button" class="secondary-btn" data-open-pick-day="${current.id}">📅 加入一週菜單</button>
        <button type="button" class="line-share-btn" data-ob-share="${current.id}">📤 分享（LINE）</button>
        <button type="button" class="ghost-btn" data-open-detail="${current.id}">查看完整步驟</button>
        <a class="yt-btn" href="${escapeHtml(getYoutubeRecipeUrl(current))}" target="_blank" rel="noopener noreferrer">▶ YT 做法</a>
      </div>
    </div>
  `;

  gridEl.innerHTML = candidates
    .map(
      (r) => `
      <button type="button" class="onebowl-mini-card ${r.id === current.id ? 'active' : ''}" data-ob-pick="${r.id}">
        ${renderDishThumb(r, 'dish-thumb sm')}
        <div style="min-width:0">
          <div class="onebowl-mini-name">${escapeHtml(r.name)}</div>
          <div class="onebowl-mini-meta">${escapeHtml(r.cuisine)} · ⏱️ ${r.time} 分</div>
        </div>
      </button>
    `
    )
    .join('');
}

function pickRandomOneBowl() {
  haptic(10);
  const candidates = getOneBowlCandidates();
  if (!candidates.length) return;
  const pool = candidates.length > 1 ? candidates.filter((r) => r.id !== ui.oneBowl.currentId) : candidates;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  ui.oneBowl.currentId = pick.id;
  renderOneBowlTab();
  showToast(`🍜 為你抽出：「${pick.name}」！`);
}

// ==========================================
// TAB 1D: TATUNG STEAMER MULTI-TIER OIL-FREE COOKING (電鍋無油一鍋多菜)
// ==========================================
function getSteamerCandidates(role) {
  const st = ui.steamer;
  return getAllRecipes().filter((r) => {
    if (!passesFamilyAvoid(r)) return false;
    if (st.diet === 'veg' && !passesVegFilters(r)) return false;
    if (st.diet === 'meat' && isVegRecipe(r)) return false;
    return getSteamerRole(r) === role;
  });
}

function pickSteamerItem(role, excludeIds = new Set()) {
  const pool = getSteamerCandidates(role);
  const nonDup = pool.filter((r) => !excludeIds.has(r.id));
  const list = nonDup.length ? nonDup : pool;
  if (!list.length) return null;
  return list[Math.floor(Math.random() * list.length)];
}

function generateSteamerCombo(toast = false) {
  const st = ui.steamer;
  const used = new Set();
  const baseRole = st.baseType === 'rice' ? 'pot_rice' : 'pot_soup';
  const base = pickSteamerItem(baseRole, used);
  if (base) used.add(base.id);

  const rackCount = Math.max(1, Math.min(3, Number(st.rackCount) || 2));
  const racks = [];

  if (rackCount === 1) {
    const main = pickSteamerItem('steam_main', used) || pickSteamerItem('steam_veg', used);
    if (main) {
      used.add(main.id);
      racks.push({ layerLabel: '⬆️ 上層蒸架（無油蒸菜）', role: getSteamerRole(main), recipeId: main.id });
    }
  } else if (rackCount === 2) {
    const veg = pickSteamerItem('steam_veg', used);
    if (veg) used.add(veg.id);
    const main = pickSteamerItem('steam_main', used);
    if (main) used.add(main.id);
    if (veg) racks.push({ layerLabel: '🔝 最上層蒸架（無油蒸時蔬）', role: 'steam_veg', recipeId: veg.id });
    if (main) racks.push({ layerLabel: '⏺️ 中層蒸架（無油蒸主菜）', role: 'steam_main', recipeId: main.id });
  } else {
    const veg = pickSteamerItem('steam_veg', used);
    if (veg) used.add(veg.id);
    const main1 = pickSteamerItem('steam_main', used);
    if (main1) used.add(main1.id);
    const main2 = pickSteamerItem('steam_main', used) || pickSteamerItem('steam_veg', used);
    if (main2) used.add(main2.id);
    if (veg) racks.push({ layerLabel: '🔝 第三層蒸架（無油蒸青菜）', role: 'steam_veg', recipeId: veg.id });
    if (main1) racks.push({ layerLabel: '⏺️ 第二層蒸架（無油蒸主菜 1）', role: 'steam_main', recipeId: main1.id });
    if (main2) racks.push({ layerLabel: '⬇️ 第一層蒸架（無油蒸主菜 2）', role: getSteamerRole(main2), recipeId: main2.id });
  }

  st.baseId = base ? base.id : null;
  st.racks = racks;
  renderSteamerTab();
  if (toast) showToast('⚡ 已為你重新配好「電鍋無油一鍋多菜」疊煮菜單！');
}

function swapSteamerSlot(kind, idx = 0) {
  haptic(8);
  const st = ui.steamer;
  const used = new Set([st.baseId, ...st.racks.map((x) => x.recipeId)].filter(Boolean));
  if (kind === 'base') {
    const baseRole = st.baseType === 'rice' ? 'pot_rice' : 'pot_soup';
    const next = pickSteamerItem(baseRole, used);
    if (next) {
      st.baseId = next.id;
      renderSteamerTab();
      showToast(`底鍋已換成「${next.name}」`);
    }
    return;
  }
  const slot = st.racks[idx];
  if (!slot) return;
  const next = pickSteamerItem(slot.role, used);
  if (next) {
    slot.recipeId = next.id;
    renderSteamerTab();
    showToast(`已替換該層蒸菜為「${next.name}」`);
  }
}

function renderSteamerTab() {
  const st = ui.steamer;
  document.querySelectorAll('#stDietChips .chip').forEach((c) => {
    c.classList.toggle('active', c.dataset.stDiet === st.diet);
  });
  document.querySelectorAll('#stBaseChips .chip').forEach((c) => {
    c.classList.toggle('active', c.dataset.stBase === st.baseType);
  });
  document.querySelectorAll('#stRackCountChips .chip').forEach((c) => {
    c.classList.toggle('active', Number(c.dataset.stRacks) === st.rackCount);
  });
  renderVegPanels();
  renderAvoidBars();

  const baseName = st.baseType === 'rice' ? '1 炊飯' : '1 湯';
  const badge = document.getElementById('steamerSummaryBadge');
  if (badge) badge.textContent = `${baseName} ＋ ${st.racks.length} 蒸菜（零油煙）`;
  const titleEl = document.getElementById('steamerStageTitle');
  if (titleEl) titleEl.textContent = `電鍋一次搞定「${baseName} ＋ ${st.racks.length} 道無油蒸菜」`;

  const baseRecipe = getRecipeById(st.baseId);
  const topVeg = st.racks.map((x) => getRecipeById(x.recipeId)).find((r) => r && isGreensDish(r));
  const noteEl = document.getElementById('steamerTimingNote');
  if (noteEl && baseRecipe) {
    const baseTime = baseRecipe.time || 30;
    const isRootVeg = topVeg && /(南瓜|山藥)/.test(topVeg.name);
    if (baseTime >= 25 && topVeg && !isRootVeg) {
      noteEl.innerHTML = `⏱️ <strong>電鍋疊煮小撇步：</strong>底鍋「${escapeHtml(baseRecipe.name)}」需約 ${baseTime} 分鐘，請先放底鍋與蒸魚／豆腐／滑雞一起蒸；<strong>最後 10 分鐘再把最上層「${escapeHtml(topVeg.name)}」架上去</strong>，青菜才會翠綠爽脆不發黃！`;
    } else {
      noteEl.innerHTML = `⏱️ <strong>一鍵同時出爐：</strong>外鍋加 1～1.5 杯水，底層放「${escapeHtml(baseRecipe.name)}」與上層蒸架從頭一起蒸到底，跳起免開油鍋立刻開動！`;
    }
  }

  const area = document.getElementById('steamerResultArea');
  if (!area) return;

  const rowHtml = (r, kind, idx) => `
    <div class="combo-dish-row">
      <div class="combo-dish-left" data-open-detail="${r.id}">
        ${renderDishThumb(r)}
        <div style="min-width:0">
          <div class="combo-dish-name">${escapeHtml(r.name)}</div>
          <div class="tag-row" style="margin-top:4px">
            <span class="tag steamer">⚡ 無油清蒸</span>
            ${renderMealBadge(r)}
            <span class="tag cuisine">${escapeHtml(r.cuisine)}</span>
            ${renderVegBadges(r)}
            <span class="tag">⏱️ ${r.time} 分</span>
          </div>
        </div>
      </div>
      <div class="combo-dish-actions">
        <a class="yt-btn sm" href="${escapeHtml(getYoutubeRecipeUrl(r))}" target="_blank" rel="noopener noreferrer">▶ YT</a>
        <button type="button" class="secondary-btn sm" data-st-swap="${kind}" data-st-idx="${idx}">🔄 換這層</button>
      </div>
    </div>
  `;

  const htmlBlocks = [];
  st.racks.forEach((rack, idx) => {
    const r = getRecipeById(rack.recipeId);
    if (!r) return;
    htmlBlocks.push(`
      <div class="combo-group steamer-layer-group">
        <div class="combo-group-head">
          <span>${rack.layerLabel}</span>
          <span>不沾油</span>
        </div>
        ${rowHtml(r, 'rack', idx)}
      </div>
    `);
  });

  if (baseRecipe) {
    const baseHead = st.baseType === 'rice' ? '⬇️ 底層內鍋（電鍋高麗菜炊飯）' : '⬇️ 底層內鍋（同時煲好一鍋湯）';
    htmlBlocks.push(`
      <div class="combo-group steamer-layer-group base-layer">
        <div class="combo-group-head">
          <span>${baseHead}</span>
          <span>一鍋同步</span>
        </div>
        ${rowHtml(baseRecipe, 'base', 0)}
      </div>
    `);
  }

  area.innerHTML = htmlBlocks.join('');
}

function assignSteamerToDay(dayKey, alsoLogCooked = false) {
  const st = ui.steamer;
  const ids = [...st.racks.map((x) => x.recipeId), st.baseId].filter(Boolean);
  if (!state.weeklyPlan[dayKey]) state.weeklyPlan[dayKey] = [];
  ids.forEach((id) => {
    if (!state.weeklyPlan[dayKey].includes(id)) {
      state.weeklyPlan[dayKey].push(id);
    }
  });
  if (alsoLogCooked) {
    const nowIso = new Date().toISOString();
    ids.forEach((rid) => {
      state.history.unshift({ id: `h_${Date.now()}_${rid}`, recipeId: rid, cookedAt: nowIso });
    });
  }
  saveState();
  updateNavBadges();
  renderWeekly();
  renderShopping();
  renderLibrary();
  renderHistory();
  const dayLabel = WEEKDAYS.find((d) => d.key === dayKey)?.label || '今天';
  showToast(
    alsoLogCooked
      ? `⚡ 已將這鍋電鍋疊煮加入${dayLabel}並記入下廚紀錄！`
      : `⚡ 已將這鍋電鍋無油菜單加入${dayLabel}一週菜單！`
  );
}

function shareSteamerCombo() {
  haptic(10);
  const st = ui.steamer;
  const baseRecipe = getRecipeById(st.baseId);
  const lines = [
    '⚡ 今晚電鍋無油「一鍋多菜」菜單',
    '━━━━━━━━━━━━━━',
  ];
  st.racks.forEach((rack) => {
    const r = getRecipeById(rack.recipeId);
    if (r) lines.push(`${rack.layerLabel}：${r.emoji} ${r.name}`);
  });
  if (baseRecipe) {
    lines.push(`⬇️ 底層內鍋：${baseRecipe.emoji} ${baseRecipe.name}`);
  }
  lines.push('━━━━━━━━━━━━━━');
  lines.push('💬 零油煙電鍋一次出爐，今晚吃這鍋好嗎？');
  shareOrCopyMenuText('今晚電鍋無油菜單', lines.join('\n'), '📤 已複製電鍋一鍋多菜菜單！可直接貼到 LINE 囉');
}

// ==========================================
// TAB 1: DINNER WHEEL
// ==========================================
function getFilteredWheelCandidates() {
  const f = ui.wheelFilters;
  return getAllRecipes().filter((r) => {
    if (f.mealType === 'greens') {
      if (!isGreensDish(r)) return false;
    } else if (f.mealType === 'onebowl') {
      if (!isOneBowlDish(r)) return false;
    } else if (f.mealType === 'steamer') {
      if (!isSteamerCompatibleDish(r)) return false;
    } else if (f.mealType !== 'all' && getMealType(r) !== f.mealType) {
      return false;
    }
    if (f.time === '15' && r.time > 15) return false;
    if (f.time === '25' && r.time > 25) return false;
    if (f.time === 'slow' && r.time <= 25) return false;
    if (f.cuisine !== 'all') {
      if (f.cuisine === '素食料理') {
        if (!passesVegFilters(r)) return false;
      } else if (r.cuisine !== f.cuisine) {
        return false;
      }
    }
    if (f.difficulty !== 'all' && r.difficulty !== f.difficulty) return false;
    if (!passesFamilyAvoid(r)) return false;
    if (f.avoidRecent && isRecentlyCooked(r.id)) return false;
    if (f.favoritesOnly && !isFavorite(r.id)) return false;
    return true;
  });
}

function refreshWheelPool(shuffle = false) {
  const matches = getFilteredWheelCandidates();
  document.getElementById('wheelMatchCount').textContent = `符合 ${matches.length} 道`;
  document.getElementById('avoidDaysLabel').textContent = state.avoidDays;

  let pool = [...matches];
  if (shuffle || pool.length > 8) {
    // Fisher-Yates shuffle
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
  }
  ui.wheelPool = pool.slice(0, 8);

  const isEmpty = ui.wheelPool.length === 0;
  document.getElementById('wheelEmptyNotice').classList.toggle('hidden', !isEmpty);
  document.getElementById('spinWheelBtn').disabled = isEmpty || ui.isSpinning;
  document.getElementById('spinCenterBtn').disabled = isEmpty || ui.isSpinning;
  document.getElementById('shufflePoolBtn').disabled = matches.length <= 1 || ui.isSpinning;

  drawWheel();
}

function drawWheel() {
  const canvas = document.getElementById('dinnerWheel');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const size = 380;
  if (canvas.width !== size * dpr) {
    canvas.width = size * dpr;
    canvas.height = size * dpr;
  }
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2 - 6;
  const pool = ui.wheelPool;

  if (pool.length === 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#efe7dc';
    ctx.fill();
    ctx.fillStyle = '#8b7e72';
    ctx.font = '600 16px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('請調整左側篩選條件', cx, cy - 50);
    ctx.restore();
    return;
  }

  const sliceAngle = (Math.PI * 2) / pool.length;

  pool.forEach((recipe, idx) => {
    const start = ui.wheelRotation + idx * sliceAngle;
    const end = start + sliceAngle;

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, start, end);
    ctx.closePath();
    ctx.fillStyle = WHEEL_PALETTE[idx % WHEEL_PALETTE.length];
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Label
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(start + sliceAngle / 2);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';

    const label =
      recipe.name.length > 7 ? `${recipe.name.slice(0, 7)}…` : recipe.name;
    ctx.font = '700 14px "Noto Sans TC", sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = 3;
    ctx.fillText(`${recipe.emoji} ${label}`, radius - 16, 0);
    ctx.restore();
  });

  ctx.restore();
}

function spinWheel() {
  if (ui.isSpinning || ui.wheelPool.length === 0) return;

  ui.isSpinning = true;
  document.getElementById('spinWheelBtn').disabled = true;
  document.getElementById('spinCenterBtn').disabled = true;
  document.getElementById('shufflePoolBtn').disabled = true;
  document.getElementById('wheelResultCard').classList.add('hidden');

  const n = ui.wheelPool.length;
  const sliceAngle = (Math.PI * 2) / n;

  // Pick a random winner (avoid exact same last winner if >1 item)
  let targetIdx = Math.floor(Math.random() * n);
  if (n > 1 && ui.wheelPool[targetIdx].id === ui.lastWinnerId) {
    targetIdx = (targetIdx + 1 + Math.floor(Math.random() * (n - 1))) % n;
  }

  // Pointer sits at -Math.PI / 2 (12 o'clock)
  // We want targetIdx slice center to align with -Math.PI / 2 (with slight natural jitter)
  const jitter = (Math.random() - 0.5) * sliceAngle * 0.55;
  const desiredMod =
    ((-Math.PI / 2 - (targetIdx + 0.5) * sliceAngle + jitter) % (Math.PI * 2) +
      Math.PI * 2) %
    (Math.PI * 2);

  const currentMod =
    ((ui.wheelRotation % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  let delta = desiredMod - currentMod;
  if (delta <= 0) delta += Math.PI * 2;

  const extraSpins = (5 + Math.floor(Math.random() * 3)) * Math.PI * 2;
  const startRotation = ui.wheelRotation;
  const totalDelta = extraSpins + delta;
  const duration = 3400;
  const startTime = performance.now();
  let lastTickIdx = -1;
  haptic(15);

  function animate(now) {
    const t = Math.min(1, (now - startTime) / duration);
    // Cubic ease-out
    const eased = 1 - Math.pow(1 - t, 3);
    ui.wheelRotation = startRotation + totalDelta * eased;
    drawWheel();

    // Subtle tactile tick as each slice passes the top pointer
    const pointerAngle = 1.5 * Math.PI;
    const relNow =
      (((pointerAngle - ui.wheelRotation) % (Math.PI * 2)) + Math.PI * 2) %
      (Math.PI * 2);
    const curIdx = Math.floor(relNow / sliceAngle) % n;
    if (curIdx !== lastTickIdx && t > 0.35 && t < 0.98) {
      lastTickIdx = curIdx;
      haptic(5);
    }

    if (t < 1) {
      requestAnimationFrame(animate);
    } else {
      ui.isSpinning = false;
      document.getElementById('spinWheelBtn').disabled = false;
      document.getElementById('spinCenterBtn').disabled = false;
      document.getElementById('shufflePoolBtn').disabled = false;

      const winner = ui.wheelPool[curIdx];
      ui.lastWinnerId = winner.id;
      haptic([18, 45, 28]);
      showWheelWinner(winner);
    }
  }

  requestAnimationFrame(animate);
}

function showWheelWinner(recipe) {
  const photoWrap = document.getElementById('resPhotoWrap');
  if (photoWrap) {
    photoWrap.innerHTML = renderDishHero(recipe, 'result-photo-box');
  }
  document.getElementById('resEmoji').textContent = recipe.emoji;
  document.getElementById('resName').textContent = recipe.name;
  document.getElementById('resSummary').textContent = recipe.summary || '今晚就輕鬆煮這道！';

  const tagsEl = document.getElementById('resTags');
  tagsEl.innerHTML = `
    ${renderMealBadge(recipe)}
    <span class="tag cuisine">${escapeHtml(recipe.cuisine)}</span>
    ${renderVegBadges(recipe)}
    <span class="tag">⏱️ ${recipe.time} 分鐘</span>
    <span class="tag">${escapeHtml(recipe.difficulty)}</span>
    ${isFavorite(recipe.id) ? '<span class="tag recent">❤️ 我的收藏</span>' : ''}
  `;

  const ingsEl = document.getElementById('resIngredients');
  ingsEl.innerHTML = recipe.ingredients
    .map(
      (ing) =>
        `<span class="ing-pill">${escapeHtml(ing.name)} ${formatNumber(ing.amount)}${escapeHtml(ing.unit)}</span>`
    )
    .join('');

  const ytBtn = document.getElementById('resYoutubeBtn');
  if (ytBtn) {
    ytBtn.href = getYoutubeRecipeUrl(recipe);
  }

  const card = document.getElementById('wheelResultCard');
  card.classList.remove('hidden');
  card.dataset.recipeId = recipe.id;
}

// ==========================================
// TAB 1.5: FRIDGE-CLEARING & LATE-NIGHT SUBSTITUTION (清冰箱料理)
// ==========================================
const FRIDGE_CATEGORIES = [
  {
    key: 'produce',
    label: '🥬 蔬菜根莖',
    items: [
      { label: '高麗菜', re: /高麗菜/ },
      { label: '青菜', re: /(青江菜|菠菜|空心菜|龍鬚菜|過貓|西洋菜|美生菜)/ },
      { label: '花椰菜', re: /(花椰菜|青花菜)/ },
      { label: '大白菜', re: /(大白菜|白菜)/ },
      { label: '番茄', re: /(番茄|牛番茄|小番茄)/ },
      { label: '馬鈴薯', re: /馬鈴薯/ },
      { label: '紅蘿蔔', re: /紅蘿蔔/ },
      { label: '白蘿蔔', re: /白蘿蔔/ },
      { label: '地瓜／南瓜', re: /(地瓜|南瓜|芋頭|山藥)/ },
      { label: '小黃瓜／櫛瓜', re: /(小黃瓜|黃瓜|櫛瓜)/ },
      { label: '茄子', re: /茄子/ },
      { label: '苦瓜／絲瓜', re: /(苦瓜|絲瓜|冬瓜)/ },
      { label: '四季豆／秋葵', re: /(四季豆|秋葵|豆芽)/ },
      { label: '玉米／玉米筍', re: /(玉米|玉米筍)/ },
      { label: '九層塔', re: /九層塔/ },
      { label: '洋蔥', re: /洋蔥/, allium: true },
      { label: '蔥／蒜', re: /(青蔥|蔥|蒜頭|蒜苗|韭)/, allium: true },
    ],
  },
  {
    key: 'tofu_mushroom',
    label: '🍄 菇類豆品',
    items: [
      { label: '豆腐', re: /(豆腐|板豆腐|嫩豆腐|雞蛋豆腐)/ },
      { label: '豆包／豆皮', re: /(豆包|豆皮|腐竹)/ },
      { label: '豆干／素雞', re: /(豆干|干絲|素雞|素肉)/ },
      { label: '杏鮑菇', re: /杏鮑菇/ },
      { label: '香菇', re: /(香菇|乾香菇|鮮香菇)/ },
      { label: '鴻喜菇／蘑菇', re: /(鴻喜菇|蘑菇|雪白菇|雙菇)/ },
      { label: '金針菇', re: /金針菇/ },
      { label: '猴頭菇', re: /猴頭菇/ },
      { label: '黑木耳', re: /(木耳|白木耳|銀耳)/ },
      { label: '毛豆', re: /毛豆/ },
      { label: '蓮藕／竹筍', re: /(蓮藕|竹筍|筍|牛蒡)/ },
      { label: '海帶／紫菜', re: /(海帶|紫菜|海苔)/ },
    ],
  },
  {
    key: 'egg_staple',
    label: '🥚 蛋奶主食',
    items: [
      { label: '雞蛋', re: /雞蛋/, eggDairy: true },
      { label: '鹹蛋／皮蛋', re: /(鹹蛋|皮蛋)/, eggDairy: true },
      { label: '起司／乳酪', re: /(起司|乳酪)/, eggDairy: true },
      { label: '鮮奶／奶油', re: /(鮮奶|奶油|鮮奶油)/, eggDairy: true },
      { label: '豆漿', re: /豆漿/ },
      { label: '白飯', re: /(白飯|白米|糯米)/ },
      { label: '麵條', re: /(關廟麵|拉麵|烏龍麵|油麵|手工麵線|麵線)/ },
      { label: '義大利麵', re: /(義大利麵|筆管麵)/ },
      { label: '冬粉', re: /冬粉/ },
      { label: '吐司／麵包', re: /(吐司|麵包)/ },
      { label: '蛋餅皮／捲餅', re: /(蛋餅皮|餅皮|蔥油餅)/ },
      { label: '蘿蔔糕／年糕', re: /(蘿蔔糕|年糕)/ },
      { label: '冷凍水餃', re: /(水餃|煎餃|鍋貼)/ },
      { label: '燕麥／小米', re: /(燕麥|小米)/ },
    ],
  },
  {
    key: 'meat_seafood',
    label: '🥩 肉類海鮮',
    meatOnly: true,
    items: [
      { label: '豬肉', re: /(豬五花|豬絞肉|豬肉|豬里肌|松阪豬|鹹豬肉|梅花豬)/, isMeat: true },
      { label: '排骨', re: /排骨/, isMeat: true },
      { label: '雞肉', re: /(雞腿|雞胸|雞肉|雞塊|雞翅)/, isMeat: true },
      { label: '牛肉', re: /(牛肉|牛五花|牛肋|牛腱)/, isMeat: true },
      { label: '鴨肉', re: /鴨肉/, isMeat: true },
      { label: '培根／火腿', re: /(培根|火腿|香腸|熱狗|午餐肉)/, isMeat: true },
      { label: '蝦／蝦仁', re: /(白蝦|草蝦|大蝦|蝦仁|櫻花蝦)/, isMeat: true },
      { label: '蛤蜊／鮮蚵', re: /(蛤蜊|鮮蚵)/, isMeat: true },
      { label: '鮭魚', re: /鮭魚/, isMeat: true },
      { label: '魚／鱈魚／鯖魚', re: /(鱈魚|鯖魚|鱸魚|魚片|黃魚|吻仔魚|小魚乾|鮪魚|魚板)/, isMeat: true },
      { label: '中卷／海鮮', re: /(中卷|透抽|干貝|烏魚子)/, isMeat: true },
      { label: '韓式泡菜', re: /泡菜/ },
    ],
  },
];

// Built-in lookup map from chip label -> matcher info
const FRIDGE_ITEM_MAP = new Map();
FRIDGE_CATEGORIES.forEach((cat) => {
  cat.items.forEach((item) => FRIDGE_ITEM_MAP.set(item.label, item));
});

// Basic home pantry seasonings assumed available at home
const PANTRY_BASIC_RE =
  /^(鹽|海鹽|砂糖|冰糖|紅冰糖.*|糖|蜂蜜.*|楓糖.*|醬油|醬油膏|素蠔油.*|蠔油|烏醋|白醋|米酒|香油|黑麻油|橄欖油|食用油|沙拉油|太白粉|地瓜粉.*|中筋麵粉|低筋麵粉|水|白胡椒.*|黑胡椒|五香粉|八角|肉桂粉|花椒.*|辣油|韓式辣椒粉|乾辣椒|味醂|番茄醬|素沙茶醬|沙茶醬|豆腐乳|破布子.*)$/;

function buildMatcherForToken(token) {
  const preset = FRIDGE_ITEM_MAP.get(token);
  if (preset) return preset.re;
  if (token === '泡麵') return /(泡麵|拉麵|關廟麵|麵)/;
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(escaped, 'i');
}

function getEffectiveFridgeTokens() {
  const raw = state.fridgeState?.selected || [];
  const diet = state.fridgeState?.diet || 'all';
  const s = state.mealSettings;
  return raw.filter((tok) => {
    const meta = FRIDGE_ITEM_MAP.get(tok);
    if (diet === 'veg') {
      if (meta?.isMeat) return false;
      if (s.vegMode === 'vegan' && (meta?.eggDairy || EGG_DAIRY_RE.test(tok))) return false;
      if (s.vegNoAllium && (meta?.allium || ALLIUM_RE.test(tok))) return false;
    }
    return true;
  });
}

function isSkippableGarnish(ingName, recipe) {
  const title = recipe.name || '';
  if (/(芝麻|海苔|枸杞|紅棗|話梅|月桂葉|當歸|芡實|百合)/.test(ingName)) {
    const core = ingName.slice(0, 2);
    return !title.includes(core);
  }
  if (/(香菜|芹菜|檸檬)/.test(ingName) && !title.includes(ingName.slice(0, 2))) {
    return true;
  }
  if (/(老薑|嫩薑|薑)/.test(ingName) && !title.includes('薑') && !title.includes('三杯') && !title.includes('麻油')) {
    return true;
  }
  if (/(青蔥|蔥|蒜頭|辣椒)/.test(ingName) && !title.includes('蔥') && !title.includes('蒜') && !title.includes('辣')) {
    return true;
  }
  if (/(紅蘿蔔|彩椒)/.test(ingName) && !title.includes('紅蘿蔔') && !title.includes('彩椒')) {
    return true;
  }
  return false;
}

// Culinary substitution families for late-night cooking when shops are closed
function getSubstitutionTip(ingName, activeTokens, isVegDish) {
  const s = state.mealSettings;
  const veganMode = isVegDish && s.vegMode === 'vegan';
  const noAllium = isVegDish && s.vegNoAllium;

  const hasInFridge = (candidates) =>
    activeTokens.find((tok) => {
      const re = buildMatcherForToken(tok);
      return candidates.some((c) => re.test(c)) && !re.test(ingName);
    });

  // 1. Mushrooms swap with any other mushroom / wood ear / tofu skin
  if (/(杏鮑菇|香菇|鴻喜菇|蘑菇|金針菇|猴頭菇)/.test(ingName)) {
    const alt = hasInFridge(['杏鮑菇', '香菇', '鴻喜菇', '金針菇', '猴頭菇', '黑木耳', '豆包']);
    if (alt) {
      return { inFridge: true, text: `缺「${ingName}」👉 直接用你冰箱的「${alt}」頂替，照樣吸飽醬汁變新口感！` };
    }
    return { inFridge: false, text: `缺「${ingName}」：深夜可改用任意鮮菇、黑木耳、豆包或板豆腐塊替代` };
  }

  // 2. Tofu / soy family swap
  if (/(豆腐|豆包|豆皮|豆干|素雞)/.test(ingName)) {
    const cands = veganMode
      ? ['板豆腐', '嫩豆腐', '豆包', '豆干', '素雞', '杏鮑菇']
      : ['板豆腐', '嫩豆腐', '豆包', '豆干', '雞蛋'];
    const alt = hasInFridge(cands);
    if (alt) {
      return { inFridge: true, text: `缺「${ingName}」👉 直接用你冰箱的「${alt}」頂替，風味一樣超搭！` };
    }
    return {
      inFridge: false,
      text: veganMode
        ? `缺「${ingName}」：板豆腐、豆包、豆干或厚切杏鮑菇都可互相替換`
        : `缺「${ingName}」：可改用豆干、豆包，或直接打 2 顆雞蛋煎香吸醬汁`,
    };
  }

  // 3. Leafy / stir-fry greens swap
  if (/(高麗菜|青江菜|菠菜|空心菜|龍鬚菜|大白菜|花椰菜|美生菜|四季豆|秋葵|水蓮)/.test(ingName)) {
    const alt = hasInFridge(['高麗菜', '青江菜', '菠菜', '花椰菜', '大白菜', '小黃瓜', '四季豆']);
    if (alt) {
      return { inFridge: true, text: `缺「${ingName}」👉 直接換成你冰箱的「${alt}」，大火快炒一樣清甜！` };
    }
    return { inFridge: false, text: `缺「${ingName}」：可換冰箱任意葉菜、豆芽菜或冷凍蔬菜` };
  }

  // 4. Basil / herbs
  if (/九層塔/.test(ingName)) {
    if (noAllium) {
      return { inFridge: false, text: `缺「九層塔」：可改用老薑片煸黑麻油或少許香椿醬，變身麻油薑香風味！` };
    }
    const alt = hasInFridge(['青蔥', '洋蔥']);
    if (alt) {
      return { inFridge: true, text: `缺「九層塔」👉 改放你冰箱的「${alt}」爆香，變身蔥香家常風味！` };
    }
    return { inFridge: false, text: `缺「九層塔」：可改放蔥段、香菜，或純用老薑＋麻油爆香變麻油風味` };
  }

  // 5. Alliums (蔥/蒜/洋蔥)
  if (/(洋蔥|青蔥|蔥|蒜頭|蒜苗)/.test(ingName)) {
    return { inFridge: false, text: `缺「${ingName}」：可改用老薑片、九層塔或起鍋淋少許黑麻油／香油提香` };
  }

  // 6. Cream / Milk / Coconut milk
  if (/(鮮奶油|椰漿|鮮奶)/.test(ingName)) {
    const alt = veganMode ? hasInFridge(['豆漿']) : hasInFridge(['鮮奶', '起司', '豆漿']);
    if (alt) {
      return { inFridge: true, text: `缺「${ingName}」👉 用你冰箱的「${alt}」替代，變身清爽濃醇風味！` };
    }
    return {
      inFridge: false,
      text: veganMode
        ? `缺「${ingName}」：可用無糖濃豆漿加少許橄欖油替代，變身日式豆乳白醬風！`
        : `缺「${ingName}」：可用鮮奶＋1 片起司（或無糖濃豆漿）煮出濃郁奶香`,
    };
  }

  // 7. Cheese
  if (/(起司|乳酪)/.test(ingName)) {
    return {
      inFridge: false,
      text: veganMode
        ? `缺「${ingName}」：可淋胡麻醬或撒熟白芝麻增添堅果濃香`
        : `缺「${ingName}」：可改淋半熟滑蛋液或少許美乃滋增加滑順濃郁感`,
    };
  }

  // 8. Noodles / Pasta / Vermicelli / Rice / Wraps
  if (/(麵|冬粉|白飯|白米|糯米|吐司|麵包|餅皮|蘿蔔糕|年糕|燕麥|小米)/.test(ingName)) {
    const alt = hasInFridge(['白飯', '麵條', '義大利麵', '冬粉', '吐司', '蛋餅皮', '燕麥', '泡麵']);
    if (alt) {
      return { inFridge: true, text: `缺「${ingName}」👉 直接改配你有的「${alt}」，變身蓋飯／拌麵新吃法！` };
    }
    return { inFridge: false, text: `缺「${ingName}」：宵夜可改用泡麵麵體、冬粉、吐司，或直接淋在熱白飯上變燴飯！` };
  }

  // 9. Eggs (only in non-vegan recipes)
  if (/(雞蛋|鹹蛋|皮蛋)/.test(ingName) && !veganMode) {
    const alt = hasInFridge(['板豆腐', '嫩豆腐', '豆包']);
    if (alt) {
      return { inFridge: true, text: `缺「${ingName}」👉 可改用你冰箱的「${alt}」壓碎拌炒或切塊吸汁！` };
    }
    return { inFridge: false, text: `缺「${ingName}」：可改用嫩豆腐、豆包切條一起煨煮照樣滑嫩下飯` };
  }

  // 10. Meat & Seafood (only in non-veg recipes)
  if (!isVegDish && MEAT_FALLBACK_RE.test(ingName)) {
    const alt = hasInFridge(['豬肉', '雞肉', '牛肉', '培根', '蝦仁', '蛤蜊', '雞蛋', '板豆腐', '杏鮑菇']);
    if (alt) {
      return { inFridge: true, text: `缺「${ingName}」👉 直接換成你冰箱的「${alt}」，同款醬汁照炒一樣超香！` };
    }
    return { inFridge: false, text: `缺「${ingName}」：深夜沒這款肉可改用雞蛋、培根、鮪魚罐頭，或切塊豆腐鮮菇替代！` };
  }

  // 11. Specialty sauces (胡麻醬 / 咖哩 / 味噌 / 泡菜 / 辣豆瓣)
  if (/胡麻醬|芝麻醬/.test(ingName)) {
    return { inFridge: false, text: `缺「${ingName}」：可用花生醬＋醬油＋少許醋與熱水調開，一秒自製香濃麻醬！` };
  }
  if (/咖哩/.test(ingName)) {
    return { inFridge: false, text: `缺「${ingName}」：可改用醬油＋糖＋少許麻油／奶油燉煮，變身日式馬鈴薯燉菜風！` };
  }
  if (/味噌|大醬/.test(ingName)) {
    return { inFridge: false, text: `缺「${ingName}」：可改用醬油＋少許糖與香油煮成台式清甜蔬菜湯底` };
  }
  if (/豆瓣醬/.test(ingName)) {
    return { inFridge: false, text: `缺「${ingName}」：可改用醬油膏＋少許辣椒或黑胡椒，變身家常紅燒風味` };
  }

  // Generic fallback for any other single missing ingredient
  return { inFridge: false, text: `缺「${ingName}」：深夜可省略或用冰箱相近蔬菜／菇豆類自由替換，微調醬油鹹甜即可` };
}

const MEAT_FALLBACK_RE = /(豬|牛|雞|鴨|排骨|培根|火腿|蝦|蛤蜊|鮮蚵|鮭魚|鱈魚|鯖魚|鱸魚|魚|中卷|干貝|烏魚子)/;

function evaluateRecipeForFridge(recipe, activeTokens) {
  const matchers = activeTokens.map((t) => ({ token: t, re: buildMatcherForToken(t) }));
  const isVeg = isVegRecipe(recipe);

  const matched = [];
  const skippable = [];
  const missingCore = [];

  for (const ing of recipe.ingredients || []) {
    const name = ing.name;
    const hit = matchers.find((m) => m.re.test(name));
    if (hit) {
      matched.push(name);
      continue;
    }
    if (PANTRY_BASIC_RE.test(name)) {
      continue;
    }
    if (isSkippableGarnish(name, recipe)) {
      skippable.push(name);
      continue;
    }
    missingCore.push(name);
  }

  if (matched.length === 0) return null;

  const subTips = missingCore.map((m) => ({
    ing: m,
    ...getSubstitutionTip(m, activeTokens, isVeg),
  }));
  const unresolvedCount = subTips.filter((t) => !t.inFridge).length;

  let tier = 'more';
  let badgeClass = 'more';
  let badgeText = `🛒 還差 ${missingCore.length} 樣食材`;

  if (missingCore.length === 0) {
    tier = 'ready';
    badgeClass = 'ready';
    badgeText = '🔥 不用買！馬上能開火';
  } else if (unresolvedCount === 0 && missingCore.length <= 2) {
    tier = 'ready';
    badgeClass = 'sub';
    badgeText = '🔄 冰箱現有食材可頂替開火！';
  } else if (missingCore.length <= 2) {
    tier = 'almost';
    badgeClass = 'almost';
    badgeText = `🌙 只差 ${missingCore.length} 樣・可替代變身`;
  }

  const totalCore = matched.length + missingCore.length;
  const ratio = totalCore > 0 ? matched.length / totalCore : 1;

  return {
    recipe,
    tier,
    badgeClass,
    badgeText,
    matched,
    skippable,
    missingCore,
    subTips,
    unresolvedCount,
    ratio,
  };
}

function renderFridgeTab() {
  const diet = state.fridgeState?.diet || 'all';
  const s = state.mealSettings;
  const selected = state.fridgeState?.selected || [];
  const activeTokens = getEffectiveFridgeTokens();

  // Sync diet chips
  document.querySelectorAll('#fridgeDietChips .chip').forEach((c) => {
    c.classList.toggle('active', c.dataset.fridgeDiet === diet);
  });
  renderVegPanels();

  // Filter visible categories (hide meat_seafood when diet === 'veg')
  const visibleCats = FRIDGE_CATEGORIES.filter((cat) => !(diet === 'veg' && cat.meatOnly));
  if (!visibleCats.some((c) => c.key === ui.fridgeCategory)) {
    ui.fridgeCategory = visibleCats[0].key;
  }

  const catTabsEl = document.getElementById('fridgeCatTabs');
  if (catTabsEl) {
    catTabsEl.innerHTML = visibleCats
      .map(
        (cat) =>
          `<button type="button" class="fridge-cat-btn ${cat.key === ui.fridgeCategory ? 'active' : ''}" data-fridge-cat="${cat.key}">${cat.label}</button>`
      )
      .join('');
  }

  const currentCat = visibleCats.find((c) => c.key === ui.fridgeCategory) || visibleCats[0];
  const visibleItems = currentCat.items.filter((item) => {
    if (diet === 'veg') {
      if (s.vegMode === 'vegan' && item.eggDairy) return false;
      if (s.vegNoAllium && item.allium) return false;
    }
    return true;
  });

  const quickChipsEl = document.getElementById('fridgeQuickChips');
  if (quickChipsEl) {
    quickChipsEl.innerHTML = visibleItems
      .map(
        (item) =>
          `<button type="button" class="chip ${selected.includes(item.label) ? 'active' : ''}" data-fridge-toggle-item="${escapeHtml(item.label)}">${escapeHtml(item.label)}</button>`
      )
      .join('');
  }

  const countBadge = document.getElementById('fridgeSelectedCountBadge');
  if (countBadge) countBadge.textContent = `已選 ${activeTokens.length} 樣`;

  const basketEl = document.getElementById('fridgeSelectedList');
  if (basketEl) {
    if (!activeTokens.length) {
      basketEl.innerHTML = `<span class="muted sm-text">尚未勾選食材 — 點上方分類按鈕或輸入食材即可開始配對！</span>`;
    } else {
      basketEl.innerHTML = activeTokens
        .map(
          (tok) => `
          <span class="fridge-sel-pill">
            <span>${escapeHtml(tok)}</span>
            <button type="button" data-fridge-remove-item="${escapeHtml(tok)}" aria-label="移除${escapeHtml(tok)}">✕</button>
          </span>
        `
        )
        .join('');
    }
  }

  document.querySelectorAll('#fridgeTierChips .chip').forEach((c) => {
    c.classList.toggle('active', c.dataset.fridgeTier === ui.fridgeTier);
  });

  const summaryEl = document.getElementById('fridgeMatchSummary');
  const resultsEl = document.getElementById('fridgeResultsList');
  if (!resultsEl) return;

  if (!activeTokens.length) {
    if (summaryEl) summaryEl.textContent = '請從左側點選至少 1 樣冰箱現有食材';
    resultsEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">🧊</div>
        <h3>打開冰箱看看還剩什麼吧！</h3>
        <p class="muted">勾選 1～5 樣現有食材，馬上幫你找出不用出門買就能開火、或深夜換個材料就能變身的好菜。</p>
      </div>
    `;
    return;
  }

  // Candidate pool filtered strictly by 葷 / 素 mode (and dumpling -> no wonton/bianshi soup clash!)
  const hasFridgeDumpling = activeTokens.some((t) => /(水餃|煎餃|鍋貼)/.test(t));
  const candidates = getAllRecipes().filter((r) => {
    if (!passesFamilyAvoid(r)) return false;
    if (diet === 'veg' && !passesVegFilters(r)) return false;
    if (diet === 'meat' && isVegRecipe(r)) return false;
    if (hasFridgeDumpling && getMealType(r) === 'soup' && isWontonOrDumplingClashSoup(r)) {
      return false;
    }
    return true;
  });

  const evaluated = candidates
    .map((r) => evaluateRecipeForFridge(r, activeTokens))
    .filter(Boolean)
    .sort((a, b) => {
      const tierOrder = { ready: 0, almost: 1, more: 2 };
      if (tierOrder[a.tier] !== tierOrder[b.tier]) return tierOrder[a.tier] - tierOrder[b.tier];
      if (a.unresolvedCount !== b.unresolvedCount) return a.unresolvedCount - b.unresolvedCount;
      if (b.matched.length !== a.matched.length) return b.matched.length - a.matched.length;
      return b.ratio - a.ratio;
    });

  const readyCount = evaluated.filter((x) => x.tier === 'ready').length;
  const almostCount = evaluated.filter((x) => x.tier === 'almost').length;

  const filtered = evaluated.filter((x) => {
    if (ui.fridgeTier === 'ready') return x.tier === 'ready';
    if (ui.fridgeTier === 'almost') return x.tier === 'almost';
    return true;
  });

  if (summaryEl) {
    summaryEl.textContent = `找到 ${evaluated.length} 道可做料理：🔥 馬上開火 ${readyCount} 道 · 🌙 差 1～2 樣可替代 ${almostCount} 道`;
  }

  if (!filtered.length) {
    resultsEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">🌙</div>
        <h3>這個分類下暫無完全符合的菜色</h3>
        <p class="muted">試試切換到「全部推薦」或多勾選 1～2 樣常備食材（如：雞蛋、豆腐、白飯、麵條）！</p>
      </div>
    `;
    return;
  }

  resultsEl.innerHTML = filtered
    .slice(0, 36)
    .map((item) => {
      const r = item.recipe;
      const showSubBox = item.subTips.length > 0 && item.missingCore.length <= 3;
      return `
        <article class="fridge-card tier-${item.tier}">
          <div class="fridge-card-top">
            <div class="fridge-card-left" data-open-detail="${r.id}">
              ${renderDishThumb(r)}
              <div style="min-width:0">
                <strong style="font-size:1rem">${escapeHtml(r.name)}</strong>
                <div class="tag-row" style="margin-top:4px">
                  ${renderMealBadge(r)}
                  <span class="tag cuisine">${escapeHtml(r.cuisine)}</span>
                  ${renderVegBadges(r)}
                  <span class="tag">⏱️ ${r.time} 分</span>
                </div>
              </div>
            </div>
            <span class="fridge-tier-badge ${item.badgeClass}">${item.badgeText}</span>
          </div>

          <div class="fridge-ing-line">
            <span class="muted">✅ 冰箱已有：</span>
            ${item.matched.map((m) => `<span class="fridge-have-pill">${escapeHtml(m)}</span>`).join('')}
            ${
              item.missingCore.length
                ? `<span class="muted" style="margin-left:4px">➕ 缺少：</span>${item.missingCore
                    .map((m) => `<span class="fridge-miss-pill">${escapeHtml(m)}</span>`)
                    .join('')}`
                : ''
            }
          </div>

          ${
            item.skippable.length
              ? `<div class="fridge-skip-note">👌 少 <strong>${escapeHtml(item.skippable.join('、'))}</strong> 沒關係：屬提香／配色配角，深夜可直接省略照煮！</div>`
              : ''
          }

          ${
            showSubBox
              ? `
              <div class="fridge-sub-box">
                <div class="fridge-sub-title">🔄 深夜免出門・替代食材＆變身風味建議：</div>
                ${item.subTips.map((t) => `<div>• ${escapeHtml(t.text)}</div>`).join('')}
              </div>
            `
              : ''
          }

          <div class="fridge-card-actions">
            <button type="button" class="secondary-btn sm" data-open-detail="${r.id}">📖 查看做法與成品照</button>
            <button type="button" class="primary-btn sm" data-fridge-cook="${r.id}">✓ 決定煮這道</button>
            <button type="button" class="ghost-btn sm" data-open-pick-day="${r.id}">📅 排入菜單</button>
            ${
              item.missingCore.length
                ? `<button type="button" class="ghost-btn sm" data-fridge-buy="${r.id}" data-missing="${escapeHtml(item.missingCore.join('|'))}">🛒 補買缺料 (${item.missingCore.length})</button>`
                : ''
            }
          </div>
        </article>
      `;
    })
    .join('');
}

function toggleFridgeItem(label) {
  const clean = label.trim();
  if (!clean) return;
  const arr = state.fridgeState.selected;
  const idx = arr.indexOf(clean);
  if (idx >= 0) arr.splice(idx, 1);
  else arr.push(clean);
  saveState();
  renderFridgeTab();
}

function addMissingIngredientsToShopping(recipeId, missingList) {
  const r = getRecipeById(recipeId);
  let addedCount = 0;
  missingList.forEach((name) => {
    const exists = state.extraShoppingItems.some((x) => x.name === name);
    if (!exists) {
      const ingObj = r?.ingredients?.find((i) => i.name === name);
      state.extraShoppingItems.push({
        id: `ex_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        qty: ingObj ? `${formatNumber(ingObj.amount)} ${ingObj.unit}` : '',
      });
      addedCount++;
    }
  });
  saveState();
  updateNavBadges();
  renderShopping();
  showToast(
    addedCount > 0
      ? `已將缺少的 ${addedCount} 項食材加入採買清單！`
      : '這些缺少的食材已經在採買清單裡囉！'
  );
}

// ==========================================
// TAB 2: WEEKLY MENU PLANNER (BREAKFAST + DINNER)
// ==========================================
function addRecipeToDay(dayKey, recipeId, forceSlot = null) {
  const recipe = getRecipeById(recipeId);
  const slot =
    forceSlot || (recipe && getMealType(recipe) === 'breakfast' ? 'breakfast' : 'main');

  if (slot === 'breakfast') {
    if (!state.weeklyBreakfast[dayKey]) state.weeklyBreakfast[dayKey] = [];
    if (state.weeklyBreakfast[dayKey].includes(recipeId)) {
      showToast('這一天已經排過這道早餐囉！');
      return;
    }
    state.weeklyBreakfast[dayKey].push(recipeId);
  } else {
    if (!state.weeklyPlan[dayKey]) state.weeklyPlan[dayKey] = [];
    if (state.weeklyPlan[dayKey].includes(recipeId)) {
      showToast('這一天已經排過這道菜囉！');
      return;
    }
    state.weeklyPlan[dayKey].push(recipeId);
  }

  saveState();
  updateNavBadges();
  renderWeekly();
  const dayLabel = WEEKDAYS.find((d) => d.key === dayKey)?.label || '';
  showToast(
    `已將「${recipe?.name}」加入${dayLabel}${slot === 'breakfast' ? '早餐' : '正餐'}`
  );
}

function removeRecipeFromDay(dayKey, recipeId, slot = 'main') {
  if (slot === 'breakfast') {
    state.weeklyBreakfast[dayKey] = (state.weeklyBreakfast[dayKey] || []).filter(
      (id) => id !== recipeId
    );
  } else {
    state.weeklyPlan[dayKey] = (state.weeklyPlan[dayKey] || []).filter(
      (id) => id !== recipeId
    );
  }
  saveState();
  updateNavBadges();
  renderWeekly();
}

function pickSmartRecipeForDay(dayKey) {
  const alreadyThisWeek = new Set(Object.values(state.weeklyPlan).flat());
  const stapleMode = state.mealSettings.stapleMode || 'rice';
  const dayExisting = (state.weeklyPlan[dayKey] || []).map((id) => getRecipeById(id)).filter(Boolean);
  const alreadyHasStarchToday = dayExisting.some((r) => isStarchMainDish(r));
  if (stapleMode === 'one_dish' && !alreadyHasStarchToday) {
    return pickOneDishStarchRecipe(
      state.mealSettings.cuisines,
      alreadyThisWeek,
      state.mealSettings.avoidRecent
    );
  }
  return pickMainOrBanquetRecipe(
    state.mealSettings.cuisines,
    alreadyThisWeek,
    state.mealSettings.avoidRecent,
    null,
    stapleMode === 'one_dish' ? 'rice' : stapleMode
  );
}

function pickSmartSoupForDay(dayKey) {
  const alreadyThisWeek = new Set(Object.values(state.weeklyPlan).flat());
  const dayExisting = (state.weeklyPlan[dayKey] || []).map((id) => getRecipeById(id)).filter(Boolean);
  const hasDumplingToday = dayExisting.some((r) => isDumplingDish(r));
  return pickSoupRecipe(
    state.mealSettings.cuisines,
    alreadyThisWeek,
    state.mealSettings.avoidRecent,
    null,
    state.mealSettings.stapleMode || 'rice',
    hasDumplingToday
  );
}

function pickSmartBreakfastForDay(dayKey) {
  const alreadyThisWeek = new Set(Object.values(state.weeklyBreakfast).flat());
  return pickBreakfastRecipe(
    state.mealSettings.breakfastCuisine,
    alreadyThisWeek,
    state.mealSettings.avoidRecent
  );
}

function syncAutoFillModalUI() {
  const s = state.mealSettings;
  document.getElementById('afAvoidDaysLabel').textContent = state.avoidDays;

  document.querySelectorAll('#afServingsChips .chip').forEach((c) => {
    c.classList.toggle('active', Number(c.dataset.servings) === s.servings);
  });
  document.querySelectorAll('#afStapleChips .chip').forEach((c) => {
    c.classList.toggle('active', c.dataset.staple === (s.stapleMode || 'rice'));
  });
  document.querySelectorAll('#afDishCountChips .chip').forEach((c) => {
    c.classList.toggle('active', Number(c.dataset.dishes) === s.dishCount);
  });
  document.querySelectorAll('#afGreensCountChips .chip').forEach((c) => {
    c.classList.toggle('active', Number(c.dataset.greens) === (Number(s.greensCount) || 0));
  });
  document.querySelectorAll('#afSoupCountChips .chip').forEach((c) => {
    c.classList.toggle('active', Number(c.dataset.soups) === s.soupCount);
  });
  document.querySelectorAll('#afCuisineChips .chip').forEach((c) => {
    const val = c.dataset.value;
    if (val === 'all') {
      c.classList.toggle('active', s.cuisines.length === 0);
    } else {
      c.classList.toggle('active', s.cuisines.includes(val));
    }
  });
  document.querySelectorAll('#afBreakfastCuisineChips .chip').forEach((c) => {
    c.classList.toggle('active', c.dataset.value === s.breakfastCuisine);
  });

  document.getElementById('afIncludeSideToggle').checked = !!s.includeSide;
  document.getElementById('afIncludeBreakfastToggle').checked = !!s.includeBreakfast;
  document.getElementById('afAvoidRecentToggle').checked = !!s.avoidRecent;
  document.getElementById('afOverwriteToggle').checked = !!s.overwriteWeek;
  document
    .getElementById('afBreakfastCuisineWrap')
    .classList.toggle('hidden', !s.includeBreakfast);
  renderVegPanels();
}

function openAutoFillWeekModal() {
  syncAutoFillModalUI();
  openModal('autoFillWeekModal');
}

function autoFillWeek() {
  const s = state.mealSettings;
  const overwrite = !!s.overwriteWeek;

  const weekUsedBreakfast = new Set(
    overwrite ? [] : Object.values(state.weeklyBreakfast).flat()
  );
  const weekUsedDinner = new Set(
    overwrite ? [] : Object.values(state.weeklyPlan).flat()
  );

  let filledDays = 0;
  WEEKDAYS.forEach((d) => {
    const existingMain = state.weeklyPlan[d.key] || [];
    const existingBf = state.weeklyBreakfast[d.key] || [];
    const needMain = overwrite || existingMain.length === 0;
    const needBf = s.includeBreakfast && (overwrite || existingBf.length === 0);

    if (!needMain && !needBf) return;

    const combo = buildDayCombo(
      { ...s, includeBreakfast: needBf },
      weekUsedBreakfast,
      weekUsedDinner
    );

    if (needBf && combo.breakfast) {
      state.weeklyBreakfast[d.key] = [combo.breakfast];
    } else if (overwrite && !s.includeBreakfast) {
      state.weeklyBreakfast[d.key] = [];
    }

    if (needMain) {
      state.weeklyPlan[d.key] = [...combo.dishes, ...combo.soups];
    }
    filledDays++;
  });

  saveState();
  updateNavBadges();
  renderWeekly();
  renderShopping();
  renderComboStage();
  closeModal('autoFillWeekModal');

  const preset = getServingPreset(s.servings);
  if (filledDays > 0) {
    showToast(
      `已依「${preset.label} · ${s.dishCount}菜${s.soupCount}湯${s.includeBreakfast ? '＋早餐' : ''}」排好 ${filledDays} 天不重複菜單！`
    );
  } else {
    showToast('本週 7 天都已經排滿囉（可勾選「覆蓋已排天數」重排）！');
  }
}

function renderPlannedDishItem(id, dayKey, slot) {
  const r = getRecipeById(id);
  if (!r) return '';
  return `
    <div class="planned-dish">
      <div class="planned-dish-info" data-open-detail="${r.id}">
        <span class="planned-dish-emoji">${r.emoji}</span>
        <div style="min-width:0">
          <div class="planned-dish-name">${escapeHtml(r.name)}</div>
          <div class="planned-dish-sub">${getMealPrefix(r)}${escapeHtml(r.cuisine)} · ${r.time} 分</div>
        </div>
      </div>
      <div class="planned-dish-btns">
        <button class="icon-btn cooked" data-mark-cooked="${r.id}" title="標記已煮（記入紀錄）">✓</button>
        <button class="icon-btn" data-remove-day="${dayKey}" data-remove-id="${r.id}" data-remove-slot="${slot}" title="移除">✕</button>
      </div>
    </div>
  `;
}

function renderWeekly() {
  const todayKey = getTodayWeekdayKey();
  const grid = document.getElementById('weeklyGrid');

  let daysFilled = 0;
  let totalBreakfasts = 0;
  let totalDishes = 0;

  grid.innerHTML = WEEKDAYS.map((day) => {
    const bfIds = state.weeklyBreakfast[day.key] || [];
    const mainIds = state.weeklyPlan[day.key] || [];
    if (bfIds.length > 0 || mainIds.length > 0) daysFilled++;
    totalBreakfasts += bfIds.length;
    totalDishes += mainIds.length;

    const bfHtml =
      bfIds.length === 0
        ? `<div class="day-breakfast-empty">尚未安排早餐</div>`
        : bfIds.map((id) => renderPlannedDishItem(id, day.key, 'breakfast')).join('');

    const dishesHtml =
      mainIds.length === 0
        ? `<div class="day-empty">尚未安排正餐</div>`
        : mainIds.map((id) => renderPlannedDishItem(id, day.key, 'main')).join('');

    return `
      <div class="day-card ${day.key === todayKey ? 'is-today' : ''}">
        <div class="day-header">
          <div class="day-title-wrap">
            <span class="day-badge">${day.label}</span>
            ${day.key === todayKey ? '<span class="today-pill">今天</span>' : ''}
          </div>
          <span class="muted sm-text">${bfIds.length} 早餐 · ${mainIds.length} 正餐</span>
        </div>

        <div class="day-zone breakfast-zone">
          <div class="day-zone-head">
            <span>☀️ 早餐</span>
            <div class="day-zone-mini-actions">
              <button class="mini-pill-btn" data-pick-breakfast-day="${day.key}">+ 選早餐</button>
              <button class="mini-pill-btn" data-random-breakfast-day="${day.key}">🎲 隨機</button>
            </div>
          </div>
          ${bfHtml}
        </div>

        <div class="day-zone">
          <div class="day-zone-head">
            <span>🌙 正餐（菜色＋煲湯）</span>
          </div>
          <div class="day-dishes">${dishesHtml}</div>
        </div>

        <div class="day-footer">
          <button class="secondary-btn sm" data-pick-for-day="${day.key}">+ 選菜</button>
          <button class="ghost-btn sm" data-pick-greens-day="${day.key}">🥬 選青菜</button>
          <button class="ghost-btn sm" data-random-for-day="${day.key}">🎲 隨機</button>
          <button class="ghost-btn sm" data-soup-for-day="${day.key}">🍲 配湯</button>
        </div>
      </div>
    `;
  }).join('');

  const preset = getServingPreset(state.mealSettings.servings);
  const shopItems = computeShoppingItems();
  document.getElementById('weeklyServingsStat').textContent =
    `${preset.short}（${preset.scale}x 份量）`;
  document.getElementById('weeklyDaysFilled').textContent = `${daysFilled} / 7 天`;
  document.getElementById('weeklyDishesTotal').textContent =
    `${totalBreakfasts} 早餐 · ${totalDishes} 道`;
  document.getElementById('weeklyIngredientsTotal').textContent = `${shopItems.length} 項食材`;
}

// ===== Share Menu to Family LINE Group (v2.6) =====
async function shareOrCopyMenuText(title, text, copiedMsg) {
  let copied = false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      copied = true;
    } else {
      fallbackCopy(text);
      copied = true;
    }
  } catch {
    try {
      fallbackCopy(text);
      copied = true;
    } catch {
      copied = false;
    }
  }

  const isMobileTouch = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  if (isMobileTouch && navigator.share) {
    try {
      await navigator.share({ title, text });
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') {
        if (copied) showToast(copiedMsg);
        return;
      }
    }
  }

  if (copied) {
    showToast(copiedMsg);
  }
}

function shareComboMenu() {
  haptic(10);
  const s = state.mealSettings;
  const preset = getServingPreset(s.servings);
  const stapleMeta = STAPLE_MODES[s.stapleMode || 'rice'] || STAPLE_MODES.rice;
  const lines = [
    `🍽️ 今晚菜單提案（${preset.label} · ${stapleMeta.short}）`,
    '━━━━━━━━━━━━━━',
  ];

  if (s.includeBreakfast && ui.currentCombo.breakfast) {
    const bf = getRecipeById(ui.currentCombo.breakfast);
    if (bf) lines.push(`☀️ 早餐：${bf.emoji} ${bf.name}（${bf.time}分）`);
  }

  ui.currentCombo.dishes.forEach((id, idx) => {
    const r = getRecipeById(id);
    if (!r) return;
    const mt = getMealType(r);
    const role = mt === 'side' ? '🥗 小菜' : `🥘 菜色${ui.currentCombo.dishes.length > 1 ? ` ${idx + 1}` : ''}`;
    lines.push(`${role}：${r.emoji} ${r.name}（${r.time}分）`);
  });

  ui.currentCombo.soups.forEach((id, idx) => {
    const r = getRecipeById(id);
    if (!r) return;
    lines.push(`🍲 湯品${ui.currentCombo.soups.length > 1 ? ` ${idx + 1}` : ''}：${r.emoji} ${r.name}（${r.time}分）`);
  });

  lines.push('━━━━━━━━━━━━━━');
  lines.push('💬 今晚吃這桌好嗎？想換哪一道跟我說！');

  shareOrCopyMenuText(
    '今晚菜單提案',
    lines.join('\n'),
    '📤 已複製今晚菜單！可直接貼到家庭 LINE 群組問家人囉'
  );
}

function shareWheelDish(recipeId) {
  haptic(10);
  const r = getRecipeById(recipeId);
  if (!r) return;
  const lines = [
    '🎡 今晚轉盤抽中這道料理！',
    '━━━━━━━━━━━━━━',
    `${r.emoji} ${r.name}（${r.cuisine} · ${r.time} 分鐘）`,
    r.summary ? `✨ ${r.summary}` : '',
    '━━━━━━━━━━━━━━',
    '💬 今晚就煮這道好不好？',
  ].filter(Boolean);

  shareOrCopyMenuText(
    `今晚煮：${r.name}`,
    lines.join('\n'),
    `📤 已複製「${r.name}」菜單訊息！可直接貼到 LINE 囉`
  );
}

function shareWeeklyMenu() {
  haptic(10);
  const preset = getServingPreset(state.mealSettings.servings);
  const dayBlocks = [];

  WEEKDAYS.forEach((d) => {
    const bfs = (state.weeklyBreakfast[d.key] || [])
      .map((id) => getRecipeById(id))
      .filter(Boolean);
    const mains = (state.weeklyPlan[d.key] || [])
      .map((id) => getRecipeById(id))
      .filter(Boolean);
    if (!bfs.length && !mains.length) return;

    const lines = [`【${d.label}】`];
    if (bfs.length) {
      lines.push(`☀️ 早：${bfs.map((r) => `${r.emoji}${r.name}`).join('、')}`);
    }
    if (mains.length) {
      lines.push(`🌙 晚：${mains.map((r) => `${r.emoji}${r.name}`).join('、')}`);
    }
    dayBlocks.push(lines.join('\n'));
  });

  if (!dayBlocks.length) {
    showToast('本週還沒有排入菜色喔！先排幾道菜再分享給家人吧');
    return;
  }

  const fullText = [
    `📅 本週家庭菜單（${preset.label}份）`,
    '━━━━━━━━━━━━━━',
    dayBlocks.join('\n\n'),
    '━━━━━━━━━━━━━━',
    '💬 有哪天想換菜或不回家吃先跟我說喔！',
  ].join('\n');

  shareOrCopyMenuText(
    '本週家庭菜單',
    fullText,
    '📤 已複製本週完整菜單！可直接貼到家庭 LINE 群組囉'
  );
}

// ==========================================
// TAB 3: AUTO-AGGREGATED SHOPPING LIST (SCALED BY SERVINGS)
// ==========================================
function computeShoppingItems() {
  const map = new Map();
  const scale = getServingPreset(state.mealSettings.servings).scale;

  const collect = (dayLabel, slotLabel, recipeId) => {
    const recipe = getRecipeById(recipeId);
    if (!recipe) return;
    recipe.ingredients.forEach((ing) => {
      const cleanName = ing.name.trim();
      const cleanUnit = (ing.unit || '').trim();
      const key = `${cleanName}__${cleanUnit}`;
      const scaledAmt = scaleAmount(ing.amount, cleanUnit, scale);
      const srcLabel = `${dayLabel}${slotLabel} ${recipe.name}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          name: cleanName,
          amount: scaledAmt,
          unit: cleanUnit,
          category: ing.category || 'produce',
          sources: [srcLabel],
          isExtra: false,
        });
      } else {
        const item = map.get(key);
        item.amount += scaledAmt;
        if (!item.sources.includes(srcLabel)) {
          item.sources.push(srcLabel);
        }
      }
    });
  };

  WEEKDAYS.forEach((day) => {
    (state.weeklyBreakfast[day.key] || []).forEach((id) =>
      collect(day.label, '早餐', id)
    );
    (state.weeklyPlan[day.key] || []).forEach((id) =>
      collect(day.label, '正餐', id)
    );
  });

  const list = Array.from(map.values());

  // Append manual extra items
  state.extraShoppingItems.forEach((ex) => {
    list.push({
      key: `extra__${ex.id}`,
      extraId: ex.id,
      name: ex.name,
      amount: null,
      unit: ex.qty || '',
      category: 'extra',
      sources: ['手動加入'],
      isExtra: true,
    });
  });

  return list;
}

function renderShopping() {
  const allItems = computeShoppingItems();
  const visibleItems = state.hidePantry
    ? allItems.filter((i) => i.category !== 'pantry')
    : allItems;

  const checkedCount = visibleItems.filter(
    (i) => state.checkedShopping[i.key]
  ).length;
  const pct =
    visibleItems.length === 0
      ? 0
      : Math.round((checkedCount / visibleItems.length) * 100);

  const preset = getServingPreset(state.mealSettings.servings);
  const badge = document.getElementById('shoppingServingsBadge');
  if (badge) {
    badge.textContent = `${preset.short}份量（${preset.scale}x）`;
  }
  document.getElementById('shoppingProgressText').textContent =
    `${checkedCount} / ${visibleItems.length} 項`;
  document.getElementById('shoppingProgressFill').style.width = `${pct}%`;
  document.getElementById('hidePantryToggle').checked = state.hidePantry;

  const container = document.getElementById('shoppingListContainer');

  if (visibleItems.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">🛒</div>
        <h3>採買清單目前是空的</h3>
        <p class="muted">先到「一週菜單」排幾道想煮的晚餐，這裡就會自動幫你彙整好所有食材！</p>
        <button class="primary-btn" style="margin-top:12px" data-jump-tab="weekly">前往一週菜單</button>
      </div>
    `;
    return;
  }

  const groupMeta = {
    ...INGREDIENT_CATEGORIES,
    extra: { label: '額外自訂採買', icon: '🛍️', order: 5 },
  };

  const grouped = {};
  visibleItems.forEach((item) => {
    const cat = groupMeta[item.category] ? item.category : 'produce';
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(item);
  });

  const orderedKeys = Object.keys(grouped).sort(
    (a, b) => groupMeta[a].order - groupMeta[b].order
  );

  container.innerHTML = orderedKeys
    .map((cat) => {
      const meta = groupMeta[cat];
      const items = grouped[cat];
      const rows = items
        .map((item) => {
          const isChecked = !!state.checkedShopping[item.key];
          const qtyText = item.isExtra
            ? item.unit || '1 份'
            : `${formatNumber(item.amount)} ${item.unit}`.trim();

          return `
            <div class="shop-item ${isChecked ? 'checked' : ''}">
              <label class="shop-item-left">
                <input type="checkbox" data-shop-check="${escapeHtml(item.key)}" ${isChecked ? 'checked' : ''} />
                <div>
                  <div class="shop-item-name">${escapeHtml(item.name)}</div>
                  <div class="shop-item-sources">${escapeHtml(item.sources.join(' · '))}</div>
                </div>
              </label>
              <div style="display:flex;align-items:center;gap:6px">
                <span class="shop-item-qty">${escapeHtml(qtyText)}</span>
                ${
                  item.isExtra
                    ? `<button class="icon-btn" data-delete-extra="${item.extraId}" title="刪除">✕</button>`
                    : ''
                }
              </div>
            </div>
          `;
        })
        .join('');

      return `
        <div class="shop-group-card">
          <div class="shop-group-head">
            <span>${meta.icon} ${meta.label}</span>
            <span class="muted sm-text">${items.length} 項</span>
          </div>
          ${rows}
        </div>
      `;
    })
    .join('');
}

function copyShoppingListToClipboard() {
  const items = computeShoppingItems().filter(
    (i) => !(state.hidePantry && i.category === 'pantry')
  );
  if (!items.length) {
    showToast('目前沒有可複製的採買項目');
    return;
  }

  const preset = getServingPreset(state.mealSettings.servings);
  const lines = [`🛒 本週採買清單（${preset.label}份量）`, ''];
  const groupMeta = {
    ...INGREDIENT_CATEGORIES,
    extra: { label: '額外採買', icon: '🛍️', order: 5 },
  };
  const grouped = {};
  items.forEach((it) => {
    const cat = groupMeta[it.category] ? it.category : 'produce';
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(it);
  });

  Object.keys(grouped)
    .sort((a, b) => groupMeta[a].order - groupMeta[b].order)
    .forEach((cat) => {
      lines.push(`${groupMeta[cat].icon} ${groupMeta[cat].label}`);
      grouped[cat].forEach((it) => {
        const mark = state.checkedShopping[it.key] ? '☑' : '☐';
        const qty = it.isExtra
          ? it.unit
          : `${formatNumber(it.amount)}${it.unit}`;
        lines.push(`${mark} ${it.name}${qty ? ` (${qty})` : ''}`);
      });
      lines.push('');
    });

  const text = lines.join('\n').trim();
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard
      .writeText(text)
      .then(() => showToast('已複製採買清單！可以直接貼到 LINE 或備忘錄'))
      .catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
  showToast('已複製採買清單！');
}

// ==========================================
// TAB 4: LIBRARY & HISTORY
// ==========================================
function toggleFavorite(recipeId) {
  if (isFavorite(recipeId)) {
    state.favorites = state.favorites.filter((id) => id !== recipeId);
    showToast('已從收藏移除');
  } else {
    state.favorites.push(recipeId);
    showToast('已加入「我的收藏」拿手菜 ❤️');
  }
  saveState();
  renderLibrary();
  renderHistory();
  refreshWheelPool(false);
}

function logCookedDinner(recipeId, alsoAssignToday = false) {
  const recipe = getRecipeById(recipeId);
  if (!recipe) return;

  state.history.unshift({
    id: `h_${Date.now()}`,
    recipeId,
    cookedAt: new Date().toISOString(),
  });

  if (alsoAssignToday) {
    const todayKey = getTodayWeekdayKey();
    if (getMealType(recipe) === 'breakfast') {
      if (!state.weeklyBreakfast[todayKey].includes(recipeId)) {
        state.weeklyBreakfast[todayKey].push(recipeId);
      }
    } else if (!state.weeklyPlan[todayKey].includes(recipeId)) {
      state.weeklyPlan[todayKey].push(recipeId);
    }
  }

  saveState();
  updateNavBadges();
  refreshWheelPool(false);
  renderWeekly();
  renderLibrary();
  renderHistory();
  showToast(
    `已記錄今晚煮「${recipe.name}」！近 ${state.avoidDays} 天轉盤會自動避開它`
  );
}

function renderLibrary() {
  const f = ui.libraryFilters;
  const q = f.search.trim().toLowerCase();

  const filtered = getAllRecipes().filter((r) => {
    if (f.mealType === 'greens') {
      if (!isGreensDish(r)) return false;
    } else if (f.mealType === 'onebowl') {
      if (!isOneBowlDish(r)) return false;
    } else if (f.mealType === 'steamer') {
      if (!isSteamerCompatibleDish(r)) return false;
    } else if (f.mealType !== 'all' && getMealType(r) !== f.mealType) {
      return false;
    }
    if (f.scope === 'favorites' && !isFavorite(r.id)) return false;
    if (f.scope === 'custom' && !r.isCustom) return false;
    if (f.scope === 'fresh' && isRecentlyCooked(r.id)) return false;
    if (f.cuisine !== 'all') {
      if (f.cuisine === '素食料理') {
        if (!passesVegFilters(r)) return false;
      } else if (r.cuisine !== f.cuisine) {
        return false;
      }
    }
    if (q) {
      const mt = getMealType(r);
      const mealKeywords =
        mt === 'breakfast'
          ? '早餐 元氣早餐 早午餐'
          : mt === 'soup'
            ? '煲湯 湯品 燉湯 湯'
            : mt === 'side'
              ? '開胃小菜 小菜 涼拌 涼菜'
              : mt === 'banquet'
                ? '辦桌菜 辦桌大菜 宴客 大菜'
                : isGreensDish(r)
                  ? '炒青菜 燙青菜 川燙青菜 時蔬 青菜 蔬食 主菜'
                  : isOneBowlDish(r)
                    ? '一碗搞定 單身 租屋 麵食 湯麵 乾拌麵 燉飯 高麗菜飯'
                    : isSteamerCompatibleDish(r)
                      ? '電鍋 無油 清蒸 蒸魚 蒸菜 一鍋多菜'
                      : '主菜 正餐 午晚餐 晚餐';
      const hay = [
        r.name,
        r.cuisine,
        mealKeywords,
        getVegSearchKeywords(r),
        r.summary || '',
        ...r.ingredients.map((i) => i.name),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const allCount = getAllRecipes().length;
  const countInfo = document.getElementById('libraryCountInfo');
  if (countInfo) {
    countInfo.textContent =
      filtered.length === allCount
        ? `共 ${allCount} 道家常菜譜`
        : `篩選結果：顯示 ${filtered.length} / ${allCount} 道菜譜`;
  }

  const grid = document.getElementById('recipeGrid');
  if (!filtered.length) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column:1/-1">
        <div class="empty-state-icon">📖</div>
        <h3>找不到符合條件的菜譜</h3>
        <p class="muted">試試換個關鍵字，或點右上角「+ 新增私房菜」建立自己的拿手菜！</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered
    .map((r) => {
      const fav = isFavorite(r.id);
      const lastDays = getLastCookedDaysAgo(r.id);
      const recentBadge =
        lastDays !== null
          ? `<span class="tag ${lastDays < state.avoidDays ? 'recent' : 'fresh'}">🕒 ${formatDaysAgo(lastDays)}</span>`
          : `<span class="tag fresh">✨ 近期未煮</span>`;

      return `
        <article class="recipe-card">
          ${renderRecipeCardCover(r)}
          <div class="recipe-card-top">
            <div class="recipe-card-title-wrap" data-open-detail="${r.id}">
              <div>
                <h3>${escapeHtml(r.name)}</h3>
                <div class="tag-row" style="margin-top:5px">
                  ${renderMealBadge(r)}
                  <span class="tag cuisine">${escapeHtml(r.cuisine)}</span>
                  ${renderVegBadges(r)}
                  <span class="tag">⏱️ ${r.time} 分</span>
                  ${r.isCustom ? '<span class="tag custom">私房菜</span>' : ''}
                </div>
              </div>
            </div>
            <button class="fav-btn ${fav ? 'is-fav' : ''}" data-toggle-fav="${r.id}" title="${fav ? '取消收藏' : '加入收藏'}">
              ${fav ? '❤️' : '🤍'}
            </button>
          </div>

          <p class="recipe-card-summary">${escapeHtml(r.summary || '點擊查看食材與做法步驟。')}</p>

          <div class="tag-row">
            ${recentBadge}
            <span class="tag">${escapeHtml(r.difficulty)}</span>
            ${!passesFamilyAvoid(r) ? '<span class="tag recent">🚫 含忌口食材</span>' : ''}
          </div>

          <div class="recipe-card-actions">
            <button class="secondary-btn sm" data-open-pick-day="${r.id}">📅 排入菜單</button>
            <button class="ghost-btn sm" data-open-detail="${r.id}">查看做法</button>
            <a
              class="yt-btn sm"
              href="${escapeHtml(getYoutubeRecipeUrl(r))}"
              target="_blank"
              rel="noopener noreferrer"
              title="在 YouTube 看「${escapeHtml(r.name)}」做法"
              style="flex:0 0 auto"
            >▶ YT</a>
          </div>
        </article>
      `;
    })
    .join('');
}

function renderHistory() {
  document.getElementById('statTotalCooked').textContent = state.history.length;
  document.getElementById('statFavoritesCount').textContent = state.favorites.length;

  // Compute most cooked dish
  const counts = {};
  state.history.forEach((h) => {
    counts[h.recipeId] = (counts[h.recipeId] || 0) + 1;
  });
  let topId = null;
  let maxC = 0;
  Object.entries(counts).forEach(([id, c]) => {
    if (c > maxC) {
      maxC = c;
      topId = id;
    }
  });
  const topRecipe = topId ? getRecipeById(topId) : null;
  document.getElementById('statTopDish').textContent = topRecipe
    ? `${topRecipe.emoji} ${topRecipe.name}（${maxC} 次）`
    : '尚無紀錄';

  document.querySelectorAll('.avoid-days-control .chip').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.days) === state.avoidDays);
  });

  const timeline = document.getElementById('historyTimeline');
  if (!state.history.length) {
    timeline.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">🕒</div>
        <h3>還沒有晚餐紀錄</h3>
        <p class="muted">決定今晚菜色並點「決定今晚煮這道」後，紀錄就會出現在這裡。</p>
      </div>
    `;
    return;
  }

  const sorted = [...state.history].sort(
    (a, b) => new Date(b.cookedAt) - new Date(a.cookedAt)
  );

  timeline.innerHTML = sorted
    .map((entry) => {
      const r = getRecipeById(entry.recipeId);
      if (!r) return '';
      const d = new Date(entry.cookedAt);
      const dateStr = `${d.getMonth() + 1}/${d.getDate()}`;
      const diffDays = calendarDaysAgo(entry.cookedAt);
      const withinWindow = diffDays < state.avoidDays;

      return `
        <div class="history-item">
          <div class="history-left" data-open-detail="${r.id}" style="cursor:pointer">
            ${renderDishThumb(r, 'dish-thumb sm')}
            <div>
              <strong>${escapeHtml(r.name)}</strong>
              <div class="history-date">
                ${dateStr}（${formatDaysAgo(diffDays)}）
                ${withinWindow ? '<span class="tag recent" style="margin-left:6px">轉盤自動避開中</span>' : ''}
              </div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:6px">
            <button class="secondary-btn sm" data-open-pick-day="${r.id}">再排一次</button>
            <button class="icon-btn" data-delete-history="${entry.id}" title="刪除這筆紀錄">✕</button>
          </div>
        </div>
      `;
    })
    .join('');
}

// ==========================================
// MODALS: DETAIL, PICK DAY, PICK RECIPE, ADD/EDIT CUSTOM RECIPE
// ==========================================
function openRecipeDetail(recipeId) {
  const r = getRecipeById(recipeId);
  if (!r) return;
  const fav = isFavorite(r.id);
  const lastDays = getLastCookedDaysAgo(r.id);

  const preset = getServingPreset(state.mealSettings.servings);
  const body = document.getElementById('recipeDetailBody');
  body.innerHTML = `
    ${renderDishHero(r, 'detail-hero-photo')}
    <div class="result-top">
      <div class="result-emoji">${r.emoji}</div>
      <div class="result-meta">
        <h3>${escapeHtml(r.name)}</h3>
        <div class="tag-row">
          ${renderMealBadge(r)}
          <span class="tag cuisine">${escapeHtml(r.cuisine)}</span>
          ${renderVegBadges(r)}
          <span class="tag">⏱️ ${r.time} 分鐘</span>
          <span class="tag">${escapeHtml(r.difficulty)}</span>
          ${lastDays !== null ? `<span class="tag recent">${formatDaysAgo(lastDays)}</span>` : ''}
        </div>
      </div>
    </div>
    <p class="result-summary">${escapeHtml(r.summary || '')}</p>

    <div class="detail-section">
      <h4>🥬 所需食材（依 ${preset.label}換算）</h4>
      <div class="detail-ing-grid">
        ${r.ingredients
          .map(
            (i) => `
          <div class="detail-ing-row">
            <span>${escapeHtml(i.name)}</span>
            <strong>${formatNumber(scaleAmount(i.amount, i.unit, preset.scale))} ${escapeHtml(i.unit)}</strong>
          </div>
        `
          )
          .join('')}
      </div>
    </div>

    <div class="detail-section">
      <h4>👩‍🍳 簡易做法</h4>
      <ol class="step-list">
        ${
          r.steps && r.steps.length
            ? r.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')
            : '<li>自由發揮你的拿手步驟！</li>'
        }
      </ol>
      <a
        class="yt-btn full"
        href="${escapeHtml(getYoutubeRecipeUrl(r))}"
        target="_blank"
        rel="noopener noreferrer"
      >
        ▶ ${r.videoUrl ? '開啟指定 YouTube 教學影片 ↗' : `到 YouTube 搜尋「${escapeHtml(r.name)}」做法教學 ↗`}
      </a>
    </div>

    <div class="result-actions" style="margin-top:20px">
      <button class="primary-btn" data-detail-cook="${r.id}">✓ 標記今晚煮這道</button>
      <button class="secondary-btn" data-detail-weekly="${r.id}">📅 加入一週菜單</button>
      <button class="ghost-btn" data-detail-fav="${r.id}">${fav ? '❤️ 已收藏' : '🤍 收藏'}</button>
      ${
        r.isCustom
          ? `
            <button class="ghost-btn" data-edit-custom="${r.id}">✏️ 編輯</button>
            <button class="ghost-btn danger-text" data-delete-custom="${r.id}">刪除</button>
          `
          : ''
      }
    </div>
  `;

  openModal('recipeDetailModal');
}

function openPickDayModal(recipeId, mode = 'single') {
  ui.pickDayMode = mode;
  ui.pickDayRecipeId = recipeId;

  if (mode === 'combo') {
    const s = state.mealSettings;
    document.getElementById('pickDayRecipeLabel').textContent =
      `整組加入：${s.includeBreakfast ? '1 早餐 ＋ ' : ''}${ui.currentCombo.dishes.length} 菜 ${ui.currentCombo.soups.length} 湯`;
  } else if (mode === 'steamer') {
    const baseName = ui.steamer.baseType === 'rice' ? '1 炊飯' : '1 湯';
    document.getElementById('pickDayRecipeLabel').textContent =
      `整鍋電鍋無油加入：${baseName} ＋ ${ui.steamer.racks.length} 道無油蒸菜`;
  } else {
    const r = getRecipeById(recipeId);
    if (!r) return;
    const isBf = getMealType(r) === 'breakfast';
    document.getElementById('pickDayRecipeLabel').textContent =
      `正在安排${isBf ? '（將放入該日早餐區）' : ''}：${r.emoji} ${r.name}`;
  }

  const todayKey = getTodayWeekdayKey();
  document.getElementById('pickDayGrid').innerHTML = WEEKDAYS.map((d) => {
    const bfCount = (state.weeklyBreakfast[d.key] || []).length;
    const mainCount = (state.weeklyPlan[d.key] || []).length;
    return `
      <button class="pick-day-btn" data-confirm-day="${d.key}">
        <span>${d.label}${d.key === todayKey ? '（今天）' : ''}</span>
        <span class="muted sm-text">${bfCount}早·${mainCount}正</span>
      </button>
    `;
  }).join('');

  openModal('pickDayModal');
}

function openPickRecipeModal(dayKey, slot = 'main') {
  ui.pickRecipeTargetDay = dayKey;
  ui.pickRecipeSlot = slot;
  const label = WEEKDAYS.find((d) => d.key === dayKey)?.label || '';
  const titleMap = {
    breakfast: `為${label}選擇「☀️ 早餐」`,
    greens: `為${label}自由選擇「🥬 炒青菜／川燙青菜」`,
    combo_greens: '🥬 自選一道「炒青菜／川燙青菜」放入這桌菜單',
    main: `為${label}選擇正餐菜色或煲湯`,
  };
  document.getElementById('pickRecipeTitle').textContent = titleMap[slot] || titleMap.main;
  document.getElementById('pickRecipeSearch').value = '';
  renderPickRecipeList('');
  openModal('pickRecipeModal');
}

function renderPickRecipeList(query) {
  const q = query.trim().toLowerCase();
  const slot = ui.pickRecipeSlot;
  const isBfSlot = slot === 'breakfast';
  const isGreensSlot = slot === 'greens' || slot === 'combo_greens';

  let baseList = [];
  if (isBfSlot) {
    baseList = getAllRecipes().filter((r) => getMealType(r) === 'breakfast');
  } else if (isGreensSlot) {
    baseList = getAllRecipes().filter((r) => {
      if (!isGreensDish(r) || !passesFamilyAvoid(r)) return false;
      if (slot === 'combo_greens' && isVegMode(state.mealSettings.cuisines)) {
        return passesVegFilters(r);
      }
      return true;
    });
  } else {
    baseList = getAllRecipes().filter((r) => getMealType(r) !== 'breakfast');
  }

  const list = baseList.filter((r) => {
    if (!q) return true;
    const mt = getMealType(r);
    const mealHint =
      mt === 'breakfast'
        ? '早餐'
        : mt === 'soup'
          ? '煲湯 湯品'
          : mt === 'side'
            ? '開胃小菜 涼拌 小菜'
            : mt === 'banquet'
              ? '辦桌菜 辦桌大菜 宴客'
              : '晚餐 主菜';
    return (
      r.name.toLowerCase().includes(q) ||
      r.cuisine.toLowerCase().includes(q) ||
      mealHint.includes(q) ||
      getVegSearchKeywords(r).toLowerCase().includes(q) ||
      r.ingredients.some((i) => i.name.toLowerCase().includes(q))
    );
  });

  const existing =
    slot === 'combo_greens'
      ? ui.currentCombo.dishes || []
      : isBfSlot
        ? state.weeklyBreakfast[ui.pickRecipeTargetDay] || []
        : state.weeklyPlan[ui.pickRecipeTargetDay] || [];

  document.getElementById('pickRecipeList').innerHTML = list
    .map((r) => {
      const daysAgo = getLastCookedDaysAgo(r.id);
      const added = existing.includes(r.id);
      return `
        <div class="pick-recipe-row">
          <div style="display:flex;align-items:center;gap:10px">
            ${renderDishThumb(r, 'dish-thumb sm')}
            <div>
              <strong>${escapeHtml(r.name)}</strong>
              <div class="tag-row" style="margin-top:2px">
                ${renderMealBadge(r)}
                <span class="tag cuisine">${escapeHtml(r.cuisine)}</span>
                ${renderVegBadges(r)}
                <span class="tag">${r.time} 分</span>
                ${
                  daysAgo !== null && daysAgo < state.avoidDays
                    ? `<span class="tag recent">${formatDaysAgo(daysAgo)}</span>`
                    : ''
                }
              </div>
            </div>
          </div>
          <button
            class="${added ? 'ghost-btn' : 'primary-btn'} sm"
            data-select-recipe="${r.id}"
            ${added ? 'disabled' : ''}
          >
            ${added ? '已加入' : '+ 加入'}
          </button>
        </div>
      `;
    })
    .join('');
}

function addIngredientFormRow(data = { name: '', amount: 1, unit: '份', category: 'produce' }) {
  const container = document.getElementById('ingredientRows');
  const row = document.createElement('div');
  row.className = 'ing-row';
  row.innerHTML = `
    <input type="text" class="ing-name" placeholder="食材名（如：豆腐）" value="${escapeHtml(data.name)}" required />
    <input type="number" class="ing-amount" step="0.5" min="0.5" placeholder="數量" value="${data.amount}" required />
    <input type="text" class="ing-unit" placeholder="單位" value="${escapeHtml(data.unit)}" />
    <select class="ing-cat">
      ${Object.entries(INGREDIENT_CATEGORIES)
        .map(
          ([k, v]) =>
            `<option value="${k}" ${k === data.category ? 'selected' : ''}>${v.label}</option>`
        )
        .join('')}
    </select>
    <button type="button" class="icon-btn remove-ing-row" title="移除">✕</button>
  `;
  row.querySelector('.remove-ing-row').addEventListener('click', () => {
    if (container.children.length > 1) row.remove();
  });
  container.appendChild(row);
}

function syncCustomPhotoPreview(url) {
  const wrap = document.getElementById('rfPhotoPreviewWrap');
  const img = document.getElementById('rfPhotoPreview');
  if (!wrap || !img) return;
  if (url) {
    img.src = url;
    wrap.classList.remove('hidden');
  } else {
    img.removeAttribute('src');
    wrap.classList.add('hidden');
  }
}

function compressImageFileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read_failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('decode_failed'));
      img.onload = () => {
        const targetW = 480;
        const targetH = 300;
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        const scale = Math.max(targetW / img.width, targetH / img.height);
        const sw = targetW / scale;
        const sh = targetH / scale;
        const sx = (img.width - sw) / 2;
        const sy = (img.height - sh) / 2;
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function openCustomRecipeForm(editId = null) {
  const form = document.getElementById('customRecipeForm');
  form.reset();
  document.getElementById('ingredientRows').innerHTML = '';
  ui.customPhotoDataUrl = '';

  if (editId) {
    const r = state.customRecipes.find((x) => x.id === editId);
    if (!r) return;
    document.getElementById('recipeFormTitle').textContent = '編輯私房菜';
    document.getElementById('editRecipeId').value = r.id;
    document.getElementById('rfName').value = r.name;
    document.getElementById('rfEmoji').value = r.emoji;
    document.getElementById('rfMealType').value = getMealType(r);
    document.getElementById('rfCuisine').value = r.cuisine;
    document.getElementById('rfTime').value = r.time;
    document.getElementById('rfDiff').value = r.difficulty;
    document.getElementById('rfSummary').value = r.summary || '';
    document.getElementById('rfSteps').value = (r.steps || []).join('\n');
    document.getElementById('rfVideoUrl').value = r.videoUrl || '';
    const existingImg = r.imageUrl || '';
    if (existingImg.startsWith('data:image/')) {
      ui.customPhotoDataUrl = existingImg;
      document.getElementById('rfImageUrl').value = '';
    } else {
      document.getElementById('rfImageUrl').value = existingImg;
    }
    syncCustomPhotoPreview(existingImg);
    (r.ingredients || []).forEach((ing) => addIngredientFormRow(ing));
  } else {
    document.getElementById('recipeFormTitle').textContent = '新增私房菜';
    document.getElementById('editRecipeId').value = '';
    document.getElementById('rfEmoji').value = '🍲';
    document.getElementById('rfMealType').value = 'main';
    document.getElementById('rfTime').value = 20;
    document.getElementById('rfVideoUrl').value = '';
    document.getElementById('rfImageUrl').value = '';
    syncCustomPhotoPreview('');
    addIngredientFormRow({ name: '', amount: 1, unit: '份', category: 'produce' });
    addIngredientFormRow({ name: '', amount: 200, unit: '克', category: 'meat' });
  }

  openModal('addRecipeModal');
}

function saveCustomRecipe(e) {
  e.preventDefault();
  const editId = document.getElementById('editRecipeId').value;
  const name = document.getElementById('rfName').value.trim();
  if (!name) return;

  const ingredients = [];
  document.querySelectorAll('#ingredientRows .ing-row').forEach((row) => {
    const iname = row.querySelector('.ing-name').value.trim();
    if (!iname) return;
    ingredients.push({
      name: iname,
      amount: Number(row.querySelector('.ing-amount').value) || 1,
      unit: row.querySelector('.ing-unit').value.trim() || '份',
      category: row.querySelector('.ing-cat').value,
    });
  });

  const steps = document
    .getElementById('rfSteps')
    .value.split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  const payload = {
    id: editId || `custom_${Date.now()}`,
    name,
    emoji: document.getElementById('rfEmoji').value.trim() || '🍽️',
    mealType: document.getElementById('rfMealType').value || 'main',
    cuisine: document.getElementById('rfCuisine').value,
    time: Number(document.getElementById('rfTime').value) || 20,
    difficulty: document.getElementById('rfDiff').value,
    summary:
      document.getElementById('rfSummary').value.trim() || '專屬私房家常美味。',
    ingredients: ingredients.length
      ? ingredients
      : [{ name: name, amount: 1, unit: '份', category: 'produce' }],
    steps: steps.length ? steps : ['準備食材並依喜好烹調上桌！'],
    imageUrl: ui.customPhotoDataUrl || document.getElementById('rfImageUrl').value.trim(),
    videoUrl: document.getElementById('rfVideoUrl').value.trim(),
    isCustom: true,
  };

  if (editId) {
    state.customRecipes = state.customRecipes.map((r) =>
      r.id === editId ? payload : r
    );
    showToast(`已更新私房菜「${payload.name}」`);
  } else {
    state.customRecipes.unshift(payload);
    if (!state.favorites.includes(payload.id)) {
      state.favorites.push(payload.id);
    }
    showToast(`已新增「${payload.name}」並自動加入收藏 ❤️`);
  }

  saveState();
  closeModal('addRecipeModal');
  renderLibrary();
  refreshWheelPool(false);
}

function deleteCustomRecipe(id) {
  const r = state.customRecipes.find((x) => x.id === id);
  if (!r) return;
  if (!confirm(`確定要刪除自訂私房菜「${r.name}」嗎？`)) return;

  state.customRecipes = state.customRecipes.filter((x) => x.id !== id);
  state.favorites = state.favorites.filter((fid) => fid !== id);
  WEEKDAYS.forEach((d) => {
    state.weeklyPlan[d.key] = (state.weeklyPlan[d.key] || []).filter(
      (rid) => rid !== id
    );
    state.weeklyBreakfast[d.key] = (state.weeklyBreakfast[d.key] || []).filter(
      (rid) => rid !== id
    );
  });
  state.history = state.history.filter((h) => h.recipeId !== id);

  saveState();
  closeModal('recipeDetailModal');
  updateNavBadges();
  renderLibrary();
  renderWeekly();
  refreshWheelPool(false);
  showToast(`已刪除「${r.name}」`);
}

// ==========================================
// INITIALIZATION & EVENT WIRING
// ==========================================
function populateCuisineControls() {
  const wheelCuisines = document.getElementById('wheelCuisineChips');
  const libCuisines = document.getElementById('libraryCuisineChips');
  const rfCuisine = document.getElementById('rfCuisine');
  const comboCuisines = document.getElementById('comboCuisineChips');
  const afCuisines = document.getElementById('afCuisineChips');

  const chipsHtml = [
    '<button class="chip active" data-value="all">全部口味</button>',
    ...CUISINES.map((c) => `<button class="chip" data-value="${c}">${c}</button>`),
  ].join('');

  const multiCuisineChipsHtml = [
    '<button type="button" class="chip active" data-value="all">全部混搭</button>',
    ...CUISINES.map((c) => `<button type="button" class="chip" data-value="${c}">${c}</button>`),
    '<button type="button" class="chip" data-value="banquet">🏮 辦桌大菜</button>',
  ].join('');

  wheelCuisines.innerHTML = chipsHtml;
  libCuisines.innerHTML = chipsHtml;
  rfCuisine.innerHTML = CUISINES.map((c) => `<option value="${c}">${c}</option>`).join('');
  if (comboCuisines) comboCuisines.innerHTML = multiCuisineChipsHtml;
  if (afCuisines) afCuisines.innerHTML = multiCuisineChipsHtml;
}

function bindEvents() {
  // Navigation
  document.querySelectorAll('.nav-btn, .m-nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Phone preview toggle
  const phoneBtn = document.getElementById('togglePhoneModeBtn');
  phoneBtn.addEventListener('click', () => {
    const isPhone = document.body.classList.toggle('phone-preview');
    phoneBtn.querySelector('.btn-label').textContent = isPhone ? '寬螢幕' : '手機預覽';
    drawWheel();
  });

  // Reset demo data
  document.getElementById('resetDemoBtn').addEventListener('click', () => {
    if (!confirm('要將菜單、採買清單與紀錄重設為初始示範資料嗎？')) return;
    state = createInitialState();
    saveState();
    updateNavBadges();
    generateMealCombo(false);
    refreshWheelPool(true);
    renderWeekly();
    renderShopping();
    renderLibrary();
    renderHistory();
    document.getElementById('wheelResultCard').classList.add('hidden');
    showToast('已重設為初始示範資料');
  });

  // Home mode switch (Combo Planner vs Single Wheel)
  document.querySelectorAll('.home-mode-switch .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      haptic(6);
      ui.homeMode = btn.dataset.homemode;
      document.querySelectorAll('.home-mode-switch .seg-btn').forEach((b) =>
        b.classList.toggle('active', b === btn)
      );
      document.querySelectorAll('.homemode-panel').forEach((p) =>
        p.classList.toggle('active', p.id === `homemode-${ui.homeMode}`)
      );
      if (ui.homeMode === 'wheel') drawWheel();
      if (ui.homeMode === 'onebowl') renderOneBowlTab();
      if (ui.homeMode === 'steamer') renderSteamerTab();
    });
  });

  // Helper to apply servings preset (updates recommended dishCount/soupCount)
  function applyServingsChoice(servingsNum) {
    const preset = getServingPreset(servingsNum);
    state.mealSettings.servings = servingsNum;
    state.mealSettings.dishCount = preset.dishes;
    state.mealSettings.soupCount = preset.soups;
    state.mealSettings.includeSide = preset.includeSide;
    saveState();
    renderWeekly();
    renderShopping();
  }

  function toggleMultiCuisine(val) {
    if (val === 'all') {
      state.mealSettings.cuisines = [];
    } else if (val === '素食料理') {
      state.mealSettings.cuisines = state.mealSettings.cuisines.includes('素食料理')
        ? []
        : ['素食料理'];
    } else {
      state.mealSettings.cuisines = state.mealSettings.cuisines.filter((c) => c !== '素食料理');
      const idx = state.mealSettings.cuisines.indexOf(val);
      if (idx >= 0) state.mealSettings.cuisines.splice(idx, 1);
      else state.mealSettings.cuisines.push(val);
    }
    saveState();
  }

  // Delegated vegetarian sub-option & family-avoidance buttons across all tabs & modals
  document.addEventListener('click', (e) => {
    const openAvoidBtn = e.target.closest('[data-open-avoid]');
    if (openAvoidBtn) {
      haptic(6);
      openAvoidFoodModal();
      return;
    }
    const presetAvoidBtn = e.target.closest('[data-avoid-preset]');
    if (presetAvoidBtn) {
      haptic(6);
      const key = presetAvoidBtn.dataset.avoidPreset;
      const arr = state.familyAvoid.presets;
      const idx = arr.indexOf(key);
      if (idx >= 0) arr.splice(idx, 1);
      else arr.push(key);
      onFamilyAvoidChanged();
      return;
    }
    const rmCustomAvoid = e.target.closest('[data-remove-custom-avoid]');
    if (rmCustomAvoid) {
      haptic(6);
      const word = rmCustomAvoid.dataset.removeCustomAvoid;
      state.familyAvoid.custom = state.familyAvoid.custom.filter((w) => w !== word);
      onFamilyAvoidChanged();
      return;
    }
    const modeBtn = e.target.closest('[data-veg-mode]');
    if (modeBtn) {
      haptic(6);
      state.mealSettings.vegMode = modeBtn.dataset.vegMode;
      onVegSettingsChanged();
      return;
    }
    const toggleBtn = e.target.closest('[data-veg-toggle]');
    if (toggleBtn) {
      haptic(6);
      const key = toggleBtn.dataset.vegToggle;
      state.mealSettings[key] = !state.mealSettings[key];
      onVegSettingsChanged();
    }
  });

  // Combo Composer controls
  document.getElementById('comboServingsChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    haptic(8);
    applyServingsChoice(Number(chip.dataset.servings));
    generateMealCombo(false);
  });

  document.getElementById('comboStapleChips')?.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-staple]');
    if (!chip) return;
    haptic(6);
    state.mealSettings.stapleMode = chip.dataset.staple;
    saveState();
    generateMealCombo(false);
  });

  document.getElementById('comboDishCountChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    haptic(6);
    state.mealSettings.dishCount = Number(chip.dataset.dishes);
    saveState();
    generateMealCombo(false);
  });

  document.getElementById('comboGreensCountChips')?.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-greens]');
    if (!chip) return;
    haptic(6);
    state.mealSettings.greensCount = Number(chip.dataset.greens);
    saveState();
    generateMealCombo(false);
  });

  document.getElementById('comboPickGreensBtn')?.addEventListener('click', () => {
    haptic(6);
    openPickRecipeModal(null, 'combo_greens');
  });

  document.getElementById('comboSoupCountChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    haptic(6);
    state.mealSettings.soupCount = Number(chip.dataset.soups);
    saveState();
    generateMealCombo(false);
  });

  document.getElementById('comboCuisineChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    haptic(6);
    toggleMultiCuisine(chip.dataset.value);
    generateMealCombo(false);
  });

  document.getElementById('comboIncludeSideToggle').addEventListener('change', (e) => {
    state.mealSettings.includeSide = e.target.checked;
    saveState();
    generateMealCombo(false);
  });

  document.getElementById('comboIncludeBreakfastToggle').addEventListener('change', (e) => {
    state.mealSettings.includeBreakfast = e.target.checked;
    saveState();
    generateMealCombo(false);
  });

  document.getElementById('comboBreakfastCuisineChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    haptic(6);
    state.mealSettings.breakfastCuisine = chip.dataset.value;
    saveState();
    generateMealCombo(false);
  });

  document.getElementById('comboAvoidRecentToggle').addEventListener('change', (e) => {
    state.mealSettings.avoidRecent = e.target.checked;
    saveState();
    generateMealCombo(false);
  });

  document.getElementById('generateComboBtn').addEventListener('click', () => {
    haptic(12);
    generateMealCombo(true);
  });

  document.getElementById('comboResultArea').addEventListener('click', (e) => {
    const pickGreens = e.target.closest('[data-pick-combo-greens]');
    if (pickGreens) {
      haptic(6);
      return openPickRecipeModal(null, 'combo_greens');
    }
    const swap = e.target.closest('[data-swap-kind]');
    if (swap) {
      return swapComboSlot(swap.dataset.swapKind, Number(swap.dataset.swapIdx));
    }
    const detail = e.target.closest('[data-open-detail]');
    if (detail) return openRecipeDetail(detail.dataset.openDetail);
  });

  document.getElementById('comboAssignDayBtn').addEventListener('click', () => {
    haptic(8);
    openPickDayModal(null, 'combo');
  });

  document.getElementById('customAvoidForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('customAvoidInput');
    const val = input.value.trim();
    if (!val) return;
    if (!state.familyAvoid.custom.includes(val)) {
      state.familyAvoid.custom.push(val);
    }
    input.value = '';
    onFamilyAvoidChanged();
    showToast(`已新增家庭忌口：「${val}」`);
  });

  document.getElementById('clearAllAvoidBtn')?.addEventListener('click', () => {
    haptic(6);
    state.familyAvoid = { presets: [], custom: [] };
    onFamilyAvoidChanged();
    showToast('已清空全部家庭忌口設定');
  });

  document.getElementById('comboCookTodayBtn').addEventListener('click', () => {
    haptic(14);
    assignComboToDay(getTodayWeekdayKey(), true);
  });

  document.getElementById('shareComboMenuBtn')?.addEventListener('click', shareComboMenu);

  // Auto-Fill Week Modal controls
  document.getElementById('afServingsChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    haptic(8);
    applyServingsChoice(Number(chip.dataset.servings));
    syncAutoFillModalUI();
  });

  document.getElementById('afStapleChips')?.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-staple]');
    if (!chip) return;
    haptic(6);
    state.mealSettings.stapleMode = chip.dataset.staple;
    saveState();
    syncAutoFillModalUI();
    generateMealCombo(false);
  });

  document.getElementById('afDishCountChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    haptic(6);
    state.mealSettings.dishCount = Number(chip.dataset.dishes);
    saveState();
    syncAutoFillModalUI();
  });

  document.getElementById('afGreensCountChips')?.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-greens]');
    if (!chip) return;
    haptic(6);
    state.mealSettings.greensCount = Number(chip.dataset.greens);
    saveState();
    syncAutoFillModalUI();
    generateMealCombo(false);
  });

  document.getElementById('afSoupCountChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    haptic(6);
    state.mealSettings.soupCount = Number(chip.dataset.soups);
    saveState();
    syncAutoFillModalUI();
  });

  document.getElementById('afCuisineChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    haptic(6);
    toggleMultiCuisine(chip.dataset.value);
    syncAutoFillModalUI();
  });

  document.getElementById('afIncludeSideToggle').addEventListener('change', (e) => {
    state.mealSettings.includeSide = e.target.checked;
    saveState();
    syncAutoFillModalUI();
  });

  document.getElementById('afIncludeBreakfastToggle').addEventListener('change', (e) => {
    state.mealSettings.includeBreakfast = e.target.checked;
    saveState();
    syncAutoFillModalUI();
  });

  document.getElementById('afBreakfastCuisineChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    haptic(6);
    state.mealSettings.breakfastCuisine = chip.dataset.value;
    saveState();
    syncAutoFillModalUI();
  });

  document.getElementById('afAvoidRecentToggle').addEventListener('change', (e) => {
    state.mealSettings.avoidRecent = e.target.checked;
    saveState();
  });

  document.getElementById('afOverwriteToggle').addEventListener('change', (e) => {
    state.mealSettings.overwriteWeek = e.target.checked;
    saveState();
  });

  document.getElementById('confirmAutoFillWeekBtn').addEventListener('click', () => {
    haptic(14);
    autoFillWeek();
  });

  // One-Bowl Singles / Renters Mode events (v2.8)
  document.getElementById('obDietChips')?.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-ob-diet]');
    if (!chip) return;
    haptic(6);
    ui.oneBowl.diet = chip.dataset.obDiet;
    renderOneBowlTab();
  });
  document.getElementById('obTypeChips')?.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-ob-type]');
    if (!chip) return;
    haptic(6);
    ui.oneBowl.type = chip.dataset.obType;
    renderOneBowlTab();
  });
  document.getElementById('obServingsChips')?.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-ob-servings]');
    if (!chip) return;
    haptic(6);
    ui.oneBowl.servings = Number(chip.dataset.obServings);
    renderOneBowlTab();
  });
  document.getElementById('obFastOnlyToggle')?.addEventListener('change', (e) => {
    ui.oneBowl.fastOnly = e.target.checked;
    renderOneBowlTab();
  });
  document.getElementById('pickOneBowlBtn')?.addEventListener('click', pickRandomOneBowl);
  document.getElementById('oneBowlSpotlightArea')?.addEventListener('click', (e) => {
    const cook = e.target.closest('[data-ob-cook]');
    if (cook) return logCookedDinner(cook.dataset.obCook, true);
    const pickDay = e.target.closest('[data-open-pick-day]');
    if (pickDay) return openPickDayModal(pickDay.dataset.openPickDay);
    const share = e.target.closest('[data-ob-share]');
    if (share) return shareWheelDish(share.dataset.obShare);
    const detail = e.target.closest('[data-open-detail]');
    if (detail) return openRecipeDetail(detail.dataset.openDetail);
  });
  document.getElementById('oneBowlQuickGrid')?.addEventListener('click', (e) => {
    const card = e.target.closest('[data-ob-pick]');
    if (!card) return;
    haptic(6);
    ui.oneBowl.currentId = card.dataset.obPick;
    renderOneBowlTab();
  });

  // Tatung Steamer Multi-Tier Mode events (v2.8)
  document.getElementById('stDietChips')?.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-st-diet]');
    if (!chip) return;
    haptic(6);
    ui.steamer.diet = chip.dataset.stDiet;
    generateSteamerCombo(false);
  });
  document.getElementById('stBaseChips')?.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-st-base]');
    if (!chip) return;
    haptic(6);
    ui.steamer.baseType = chip.dataset.stBase;
    generateSteamerCombo(false);
  });
  document.getElementById('stRackCountChips')?.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-st-racks]');
    if (!chip) return;
    haptic(6);
    ui.steamer.rackCount = Number(chip.dataset.stRacks);
    generateSteamerCombo(false);
  });
  document.getElementById('generateSteamerBtn')?.addEventListener('click', () => {
    haptic(10);
    generateSteamerCombo(true);
  });
  document.getElementById('steamerResultArea')?.addEventListener('click', (e) => {
    const swap = e.target.closest('[data-st-swap]');
    if (swap) return swapSteamerSlot(swap.dataset.stSwap, Number(swap.dataset.stIdx));
    const detail = e.target.closest('[data-open-detail]');
    if (detail) return openRecipeDetail(detail.dataset.openDetail);
  });
  document.getElementById('stAssignDayBtn')?.addEventListener('click', () => {
    haptic(8);
    openPickDayModal(null, 'steamer');
  });
  document.getElementById('stCookTodayBtn')?.addEventListener('click', () => {
    haptic(14);
    assignSteamerToDay(getTodayWeekdayKey(), true);
  });
  document.getElementById('stShareBtn')?.addEventListener('click', shareSteamerCombo);

  // Wheel filters
  document.getElementById('wheelMealChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    haptic(6);
    e.currentTarget.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    ui.wheelFilters.mealType = chip.dataset.value;
    refreshWheelPool(true);
  });

  document.getElementById('wheelTimeChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    e.currentTarget.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    ui.wheelFilters.time = chip.dataset.value;
    refreshWheelPool(false);
  });

  document.getElementById('wheelCuisineChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    e.currentTarget.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    ui.wheelFilters.cuisine = chip.dataset.value;
    renderVegPanels();
    refreshWheelPool(false);
  });

  document.getElementById('wheelDiffChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    e.currentTarget.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    ui.wheelFilters.difficulty = chip.dataset.value;
    refreshWheelPool(false);
  });

  document.getElementById('avoidRecentToggle').addEventListener('change', (e) => {
    ui.wheelFilters.avoidRecent = e.target.checked;
    refreshWheelPool(false);
  });

  document.getElementById('favoritesOnlyToggle').addEventListener('change', (e) => {
    ui.wheelFilters.favoritesOnly = e.target.checked;
    refreshWheelPool(false);
  });

  // Wheel buttons
  document.getElementById('spinWheelBtn').addEventListener('click', spinWheel);
  document.getElementById('spinCenterBtn').addEventListener('click', spinWheel);
  document.getElementById('shufflePoolBtn').addEventListener('click', () => {
    refreshWheelPool(true);
    showToast('已從符合條件的菜色換上一批新候選！');
  });

  // Wheel result actions
  document.getElementById('resCookTonightBtn').addEventListener('click', () => {
    const id = document.getElementById('wheelResultCard').dataset.recipeId;
    if (id) logCookedDinner(id, true);
  });
  document.getElementById('resAddWeeklyBtn').addEventListener('click', () => {
    const id = document.getElementById('wheelResultCard').dataset.recipeId;
    if (id) openPickDayModal(id);
  });
  document.getElementById('resShareDishBtn')?.addEventListener('click', () => {
    const id = document.getElementById('wheelResultCard').dataset.recipeId;
    if (id) shareWheelDish(id);
  });
  document.getElementById('resViewDetailBtn').addEventListener('click', () => {
    const id = document.getElementById('wheelResultCard').dataset.recipeId;
    if (id) openRecipeDetail(id);
  });
  document.getElementById('resSpinAgainBtn').addEventListener('click', spinWheel);

  // Weekly actions
  document.getElementById('autoFillWeekBtn').addEventListener('click', openAutoFillWeekModal);
  document.getElementById('shareWeeklyMenuBtn')?.addEventListener('click', shareWeeklyMenu);
  document.getElementById('clearWeekBtn').addEventListener('click', () => {
    if (!confirm('確定要清空本週所有已排好的早餐與正餐嗎？')) return;
    WEEKDAYS.forEach((d) => {
      state.weeklyPlan[d.key] = [];
      state.weeklyBreakfast[d.key] = [];
    });
    saveState();
    updateNavBadges();
    renderWeekly();
    renderShopping();
    showToast('已清空本週菜單');
  });
  document.getElementById('goShoppingFromWeeklyBtn').addEventListener('click', () => {
    switchTab('shopping');
  });

  document.getElementById('weeklyGrid').addEventListener('click', (e) => {
    const openDetail = e.target.closest('[data-open-detail]');
    if (openDetail) return openRecipeDetail(openDetail.dataset.openDetail);

    const markCooked = e.target.closest('[data-mark-cooked]');
    if (markCooked) return logCookedDinner(markCooked.dataset.markCooked, false);

    const removeBtn = e.target.closest('[data-remove-day]');
    if (removeBtn) {
      return removeRecipeFromDay(
        removeBtn.dataset.removeDay,
        removeBtn.dataset.removeId,
        removeBtn.dataset.removeSlot || 'main'
      );
    }

    const pickBfDay = e.target.closest('[data-pick-breakfast-day]');
    if (pickBfDay) return openPickRecipeModal(pickBfDay.dataset.pickBreakfastDay, 'breakfast');

    const randomBfDay = e.target.closest('[data-random-breakfast-day]');
    if (randomBfDay) {
      haptic(8);
      const dayKey = randomBfDay.dataset.randomBreakfastDay;
      const pick = pickSmartBreakfastForDay(dayKey);
      if (pick) addRecipeToDay(dayKey, pick.id, 'breakfast');
      else showToast('沒有更多可排的早餐囉');
      return;
    }

    const pickForDay = e.target.closest('[data-pick-for-day]');
    if (pickForDay) return openPickRecipeModal(pickForDay.dataset.pickForDay, 'main');

    const pickGreensDay = e.target.closest('[data-pick-greens-day]');
    if (pickGreensDay) return openPickRecipeModal(pickGreensDay.dataset.pickGreensDay, 'greens');

    const randomDay = e.target.closest('[data-random-for-day]');
    if (randomDay) {
      const dayKey = randomDay.dataset.randomForDay;
      const pick = pickSmartRecipeForDay(dayKey);
      if (pick) addRecipeToDay(dayKey, pick.id, 'main');
      else showToast('沒有更多可排的主菜囉');
      return;
    }

    const soupDay = e.target.closest('[data-soup-for-day]');
    if (soupDay) {
      haptic(8);
      const dayKey = soupDay.dataset.soupForDay;
      const pick = pickSmartSoupForDay(dayKey);
      if (pick) addRecipeToDay(dayKey, pick.id, 'main');
      else showToast('沒有更多可配的煲湯囉');
    }
  });

  // Shopping actions
  document.getElementById('copyShoppingListBtn').addEventListener('click', copyShoppingListToClipboard);
  document.getElementById('uncheckAllBtn').addEventListener('click', () => {
    state.checkedShopping = {};
    saveState();
    updateNavBadges();
    renderShopping();
    showToast('已重置所有勾選狀態');
  });
  document.getElementById('hidePantryToggle').addEventListener('change', (e) => {
    state.hidePantry = e.target.checked;
    saveState();
    renderShopping();
  });

  document.getElementById('addExtraItemForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const nameInput = document.getElementById('extraItemName');
    const qtyInput = document.getElementById('extraItemQty');
    const name = nameInput.value.trim();
    if (!name) return;
    state.extraShoppingItems.push({
      id: `ex_${Date.now()}`,
      name,
      qty: qtyInput.value.trim(),
    });
    nameInput.value = '';
    qtyInput.value = '';
    saveState();
    updateNavBadges();
    renderShopping();
    showToast(`已加入「${name}」到採買清單`);
  });

  document.getElementById('shoppingListContainer').addEventListener('change', (e) => {
    const chk = e.target.closest('[data-shop-check]');
    if (!chk) return;
    haptic(10);
    state.checkedShopping[chk.dataset.shopCheck] = chk.checked;
    saveState();
    updateNavBadges();
    renderShopping();
  });

  document.getElementById('shoppingListContainer').addEventListener('click', (e) => {
    const del = e.target.closest('[data-delete-extra]');
    if (del) {
      const id = del.dataset.deleteExtra;
      state.extraShoppingItems = state.extraShoppingItems.filter((x) => x.id !== id);
      saveState();
      updateNavBadges();
      renderShopping();
      return;
    }
    const jump = e.target.closest('[data-jump-tab]');
    if (jump) switchTab(jump.dataset.jumpTab);
  });

  // Library & History subtabs
  document.querySelectorAll('#tab-library .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.activeSubtab = btn.dataset.subtab;
      document.querySelectorAll('#tab-library .seg-btn').forEach((b) =>
        b.classList.toggle('active', b === btn)
      );
      document.querySelectorAll('.subtab-panel').forEach((p) =>
        p.classList.toggle('active', p.id === `subtab-${ui.activeSubtab}`)
      );
    });
  });

  document.getElementById('recipeSearchInput').addEventListener('input', (e) => {
    ui.libraryFilters.search = e.target.value;
    renderLibrary();
  });

  document.getElementById('libraryMealChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    haptic(6);
    e.currentTarget.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    ui.libraryFilters.mealType = chip.dataset.meal;
    renderLibrary();
  });

  document.getElementById('libraryScopeChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    e.currentTarget.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    ui.libraryFilters.scope = chip.dataset.scope;
    renderLibrary();
  });

  document.getElementById('libraryCuisineChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    e.currentTarget.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    ui.libraryFilters.cuisine = chip.dataset.value;
    renderVegPanels();
    renderLibrary();
  });

  document.getElementById('recipeGrid').addEventListener('click', (e) => {
    const favBtn = e.target.closest('[data-toggle-fav]');
    if (favBtn) return toggleFavorite(favBtn.dataset.toggleFav);

    const pickDay = e.target.closest('[data-open-pick-day]');
    if (pickDay) return openPickDayModal(pickDay.dataset.openPickDay);

    const detail = e.target.closest('[data-open-detail]');
    if (detail) return openRecipeDetail(detail.dataset.openDetail);
  });

  document.querySelector('.avoid-days-control').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    state.avoidDays = Number(chip.dataset.days);
    saveState();
    renderHistory();
    renderLibrary();
    refreshWheelPool(false);
    showToast(`已設定避開近 ${state.avoidDays} 天吃過的菜色`);
  });

  document.getElementById('historyTimeline').addEventListener('click', (e) => {
    const del = e.target.closest('[data-delete-history]');
    if (del) {
      state.history = state.history.filter((h) => h.id !== del.dataset.deleteHistory);
      saveState();
      renderHistory();
      renderLibrary();
      refreshWheelPool(false);
      showToast('已刪除該筆晚餐紀錄');
      return;
    }
    const pickDay = e.target.closest('[data-open-pick-day]');
    if (pickDay) return openPickDayModal(pickDay.dataset.openPickDay);

    const detail = e.target.closest('[data-open-detail]');
    if (detail) return openRecipeDetail(detail.dataset.openDetail);
  });

  // Standalone Fridge-Clearing Jump Button & Fridge Tab Events
  document.getElementById('jumpFridgeHeroBtn')?.addEventListener('click', () => {
    switchTab('fridge');
  });

  document.getElementById('fridgeDietChips')?.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-fridge-diet]');
    if (!chip) return;
    haptic(6);
    state.fridgeState.diet = chip.dataset.fridgeDiet;
    saveState();
    renderFridgeTab();
  });

  document.getElementById('fridgeCatTabs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fridge-cat]');
    if (!btn) return;
    haptic(6);
    ui.fridgeCategory = btn.dataset.fridgeCat;
    renderFridgeTab();
  });

  document.getElementById('fridgeQuickChips')?.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-fridge-toggle-item]');
    if (!chip) return;
    haptic(6);
    toggleFridgeItem(chip.dataset.fridgeToggleItem);
  });

  document.getElementById('fridgeCustomForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('fridgeCustomInput');
    const val = input.value.trim();
    if (!val) return;
    if (!state.fridgeState.selected.includes(val)) {
      state.fridgeState.selected.push(val);
      saveState();
    }
    input.value = '';
    renderFridgeTab();
    showToast(`已加入冰箱現有食材：「${val}」`);
  });

  document.getElementById('fridgeSelectedList')?.addEventListener('click', (e) => {
    const rm = e.target.closest('[data-fridge-remove-item]');
    if (!rm) return;
    haptic(6);
    toggleFridgeItem(rm.dataset.fridgeRemoveItem);
  });

  document.getElementById('fridgeTierChips')?.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-fridge-tier]');
    if (!chip) return;
    haptic(6);
    ui.fridgeTier = chip.dataset.fridgeTier;
    renderFridgeTab();
  });

  document.getElementById('fridgeDemoMeatBtn')?.addEventListener('click', () => {
    haptic(8);
    state.fridgeState.diet = 'meat';
    state.fridgeState.selected = ['雞蛋', '豬肉', '高麗菜', '白飯'];
    ui.fridgeTier = 'all';
    saveState();
    renderFridgeTab();
    showToast('已帶入宵夜葷食示範食材（雞蛋、豬肉、高麗菜、白飯）');
  });

  document.getElementById('fridgeDemoVegBtn')?.addEventListener('click', () => {
    haptic(8);
    state.fridgeState.diet = 'veg';
    state.fridgeState.selected = ['豆腐', '杏鮑菇', '高麗菜', '香菇'];
    ui.fridgeTier = 'all';
    saveState();
    renderFridgeTab();
    showToast('已切換素食清冰箱示範（豆腐、杏鮑菇、高麗菜、香菇）');
  });

  document.getElementById('fridgeClearAllBtn')?.addEventListener('click', () => {
    haptic(6);
    state.fridgeState.selected = [];
    saveState();
    renderFridgeTab();
  });

  document.getElementById('fridgeResultsList')?.addEventListener('click', (e) => {
    const detail = e.target.closest('[data-open-detail]');
    if (detail) return openRecipeDetail(detail.dataset.openDetail);

    const cook = e.target.closest('[data-fridge-cook]');
    if (cook) return logCookedDinner(cook.dataset.fridgeCook, true);

    const pickDay = e.target.closest('[data-open-pick-day]');
    if (pickDay) return openPickDayModal(pickDay.dataset.openPickDay);

    const buy = e.target.closest('[data-fridge-buy]');
    if (buy) {
      const missing = (buy.dataset.missing || '').split('|').filter(Boolean);
      return addMissingIngredientsToShopping(buy.dataset.fridgeBuy, missing);
    }
  });

  // Add custom recipe
  document.getElementById('openAddRecipeBtn').addEventListener('click', () => {
    openCustomRecipeForm(null);
  });
  document.getElementById('addIngRowBtn').addEventListener('click', () => {
    addIngredientFormRow();
  });
  document.getElementById('rfPhotoFile').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      ui.customPhotoDataUrl = dataUrl;
      document.getElementById('rfImageUrl').value = '';
      syncCustomPhotoPreview(dataUrl);
    } catch {
      showToast('照片讀取失敗，請換一張試試');
    }
  });
  document.getElementById('rfImageUrl').addEventListener('input', (e) => {
    const url = e.target.value.trim();
    if (url) {
      ui.customPhotoDataUrl = '';
      syncCustomPhotoPreview(url);
    } else if (!ui.customPhotoDataUrl) {
      syncCustomPhotoPreview('');
    }
  });
  document.getElementById('rfClearPhotoBtn').addEventListener('click', () => {
    ui.customPhotoDataUrl = '';
    document.getElementById('rfPhotoFile').value = '';
    document.getElementById('rfImageUrl').value = '';
    syncCustomPhotoPreview('');
  });
  document.getElementById('customRecipeForm').addEventListener('submit', saveCustomRecipe);

  // Graceful fallback if any dish image fails to load
  document.addEventListener(
    'error',
    (e) => {
      const img = e.target;
      if (!(img instanceof HTMLImageElement) || !img.dataset.dishImg) return;
      const emoji = img.dataset.fallbackEmoji || '🍲';
      const parent = img.parentElement;
      if (!parent) return;
      if (img.dataset.dishImg === 'hero') {
        parent.remove();
      } else if (img.dataset.dishImg === 'cover') {
        parent.innerHTML = `<div class="recipe-card-cover-fallback">${emoji}</div>`;
      } else {
        parent.textContent = emoji;
      }
    },
    true
  );

  // Modal close handlers
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal(backdrop.id);
    });
  });

  // Swipe-down-to-dismiss bottom sheet gesture for mobile touch devices
  setupBottomSheetGestures();

  // Recipe detail modal delegation
  document.getElementById('recipeDetailBody').addEventListener('click', (e) => {
    const cook = e.target.closest('[data-detail-cook]');
    if (cook) {
      logCookedDinner(cook.dataset.detailCook, true);
      closeModal('recipeDetailModal');
      return;
    }
    const weekly = e.target.closest('[data-detail-weekly]');
    if (weekly) {
      closeModal('recipeDetailModal');
      openPickDayModal(weekly.dataset.detailWeekly);
      return;
    }
    const fav = e.target.closest('[data-detail-fav]');
    if (fav) {
      toggleFavorite(fav.dataset.detailFav);
      openRecipeDetail(fav.dataset.detailFav);
      return;
    }
    const edit = e.target.closest('[data-edit-custom]');
    if (edit) {
      closeModal('recipeDetailModal');
      openCustomRecipeForm(edit.dataset.editCustom);
      return;
    }
    const del = e.target.closest('[data-delete-custom]');
    if (del) {
      deleteCustomRecipe(del.dataset.deleteCustom);
    }
  });

  // Pick day modal delegation
  document.getElementById('pickDayGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-confirm-day]');
    if (!btn) return;
    if (ui.pickDayMode === 'combo') {
      assignComboToDay(btn.dataset.confirmDay, false);
      closeModal('pickDayModal');
      return;
    }
    if (ui.pickDayMode === 'steamer') {
      assignSteamerToDay(btn.dataset.confirmDay, false);
      closeModal('pickDayModal');
      return;
    }
    if (!ui.pickDayRecipeId) return;
    addRecipeToDay(btn.dataset.confirmDay, ui.pickDayRecipeId);
    closeModal('pickDayModal');
  });

  // Pick recipe modal delegation
  document.getElementById('pickRecipeSearch').addEventListener('input', (e) => {
    renderPickRecipeList(e.target.value);
  });
  document.getElementById('pickRecipeList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-select-recipe]');
    if (!btn) return;
    const pickedId = btn.dataset.selectRecipe;
    const pickedRecipe = getRecipeById(pickedId);
    if (ui.pickRecipeSlot === 'combo_greens') {
      const dishes = ui.currentCombo.dishes || [];
      const existingGreensIdx = dishes.findIndex((id) => isGreensDish(getRecipeById(id)));
      if (existingGreensIdx >= 0) {
        dishes[existingGreensIdx] = pickedId;
      } else if (dishes.length >= (Number(state.mealSettings.dishCount) || 2) && dishes.length > 1) {
        dishes[dishes.length - 1] = pickedId;
      } else {
        dishes.push(pickedId);
      }
      ui.currentCombo.dishes = dishes;
      renderComboStage();
      closeModal('pickRecipeModal');
      showToast(`已選入青菜：「${pickedRecipe?.name || ''}」！`);
      return;
    }
    if (!ui.pickRecipeTargetDay) return;
    const targetSlot = ui.pickRecipeSlot === 'breakfast' ? 'breakfast' : 'main';
    addRecipeToDay(ui.pickRecipeTargetDay, pickedId, targetSlot);
    closeModal('pickRecipeModal');
  });
}

// ==========================================
// MOBILE BOTTOM SHEET GESTURES & PWA LIFECYCLE
// ==========================================
function setupBottomSheetGestures() {
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    const card = backdrop.querySelector('.modal-card');
    if (!card) return;

    let startY = 0;
    let currentY = 0;
    let isDragging = false;

    card.addEventListener(
      'touchstart',
      (e) => {
        if (card.scrollTop > 0) return;
        const isSheetMode =
          window.innerWidth <= 860 || document.body.classList.contains('phone-preview');
        if (!isSheetMode) return;
        startY = e.touches[0].clientY;
        currentY = startY;
        isDragging = true;
        card.classList.add('dragging');
      },
      { passive: true }
    );

    card.addEventListener(
      'touchmove',
      (e) => {
        if (!isDragging) return;
        currentY = e.touches[0].clientY;
        const dy = currentY - startY;
        if (dy > 0) {
          card.style.transform = `translateY(${dy}px)`;
        }
      },
      { passive: true }
    );

    card.addEventListener('touchend', () => {
      if (!isDragging) return;
      isDragging = false;
      card.classList.remove('dragging');
      const dy = currentY - startY;
      if (dy > 90) {
        haptic(8);
        card.style.transform = 'translateY(100%)';
        setTimeout(() => {
          closeModal(backdrop.id);
          card.style.transform = '';
        }, 180);
      } else {
        card.style.transform = '';
      }
    });
  });
}

let deferredInstallPrompt = null;
let waitingWorker = null;

function isStandaloneMode() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function initPWA() {
  const installBtn = document.getElementById('installAppBtn');
  const nativeSection = document.getElementById('nativeInstallSection');
  const triggerNativeBtn = document.getElementById('triggerNativeInstallBtn');
  const offlineBanner = document.getElementById('offlineBanner');
  const updateBanner = document.getElementById('updateBanner');
  const reloadAppBtn = document.getElementById('reloadAppBtn');

  // Hide install button if already running as installed standalone app
  if (isStandaloneMode() && installBtn) {
    installBtn.classList.add('hidden');
  }

  // Capture Android / Chrome / Edge native install prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (installBtn) installBtn.classList.remove('hidden');
    if (nativeSection) nativeSection.classList.remove('hidden');
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if (installBtn) installBtn.classList.add('hidden');
    if (nativeSection) nativeSection.classList.add('hidden');
    closeModal('installGuideModal');
    showToast('🎉 已成功安裝「今晚煮什麼？」到主畫面！');
  });

  if (installBtn) {
    installBtn.addEventListener('click', () => {
      haptic(10);
      if (deferredInstallPrompt) {
        nativeSection?.classList.remove('hidden');
      }
      openModal('installGuideModal');
    });
  }

  if (triggerNativeBtn) {
    triggerNativeBtn.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      haptic(12);
      deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      if (outcome === 'accepted') {
        showToast('正在安裝到主畫面…');
      }
      deferredInstallPrompt = null;
      nativeSection?.classList.add('hidden');
    });
  }

  // Offline / Online awareness
  function syncOnlineStatus() {
    if (!offlineBanner) return;
    offlineBanner.classList.toggle('hidden', navigator.onLine);
  }
  window.addEventListener('online', () => {
    syncOnlineStatus();
    showToast('網路已恢復連線');
  });
  window.addEventListener('offline', syncOnlineStatus);
  syncOnlineStatus();

  // Register Service Worker for offline caching & installability
  if ('serviceWorker' in navigator) {
    let swRegistration = null;
    let isRefreshing = false;

    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          swRegistration = reg;
          if (reg.waiting && navigator.serviceWorker.controller) {
            waitingWorker = reg.waiting;
            updateBanner?.classList.remove('hidden');
          }
          reg.addEventListener('updatefound', () => {
            const newWorker = reg.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', () => {
              if (
                newWorker.state === 'installed' &&
                navigator.serviceWorker.controller
              ) {
                waitingWorker = newWorker;
                updateBanner?.classList.remove('hidden');
              }
            });
          });
        })
        .catch(() => {
          // Non-fatal in restricted contexts
        });
    });

    // Check for updates automatically when returning to the PWA on iPhone/Android
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && swRegistration) {
        swRegistration.update().catch(() => {});
      }
    });

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (isRefreshing) return;
      isRefreshing = true;
      window.location.reload();
    });
  }

  if (reloadAppBtn) {
    reloadAppBtn.addEventListener('click', () => {
      haptic(10);
      reloadAppBtn.disabled = true;
      reloadAppBtn.textContent = '更新中…';
      if (waitingWorker) {
        waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      } else {
        window.location.reload();
      }
    });
  }

  const versionText = document.getElementById('appVersionText');
  if (versionText) {
    versionText.textContent = `今晚煮什麼？ ${APP_VERSION} · ${BUILTIN_RECIPES.length} 道內建食譜`;
  }

  const checkUpdateBtn = document.getElementById('checkUpdateBtn');
  if (checkUpdateBtn) {
    checkUpdateBtn.addEventListener('click', async () => {
      haptic(8);
      if (!('serviceWorker' in navigator)) {
        window.location.reload();
        return;
      }
      checkUpdateBtn.disabled = true;
      checkUpdateBtn.textContent = '檢查中…';
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        if (!reg) {
          showToast(`目前版本：${APP_VERSION}`);
          return;
        }
        await reg.update();
        if (reg.waiting) {
          waitingWorker = reg.waiting;
          updateBanner?.classList.remove('hidden');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else if (reg.installing) {
          showToast('正在下載新版本，請稍候…');
        } else {
          showToast(`✅ 目前已經是最新版本（${APP_VERSION}）！`);
        }
      } catch {
        showToast('目前無法連線檢查更新，請確認網路狀態');
      } finally {
        checkUpdateBtn.disabled = false;
        checkUpdateBtn.textContent = '🔄 檢查更新';
      }
    });
  }
}

function init() {
  document.getElementById('todayBannerChip').textContent = getTodayDisplayLabel();
  populateCuisineControls();
  bindEvents();
  initPWA();
  updateNavBadges();
  generateMealCombo(false);
  generateSteamerCombo(false);
  renderOneBowlTab();
  renderVegPanels();
  renderAvoidBars();
  renderFridgeTab();
  refreshWheelPool(true);
  renderWeekly();
  renderShopping();
  renderLibrary();
  renderHistory();

  // Support PWA home-screen shortcut deep-linking (?tab=wheel|fridge|weekly|shopping|library)
  const tabParam = new URLSearchParams(window.location.search).get('tab');
  if (['wheel', 'fridge', 'weekly', 'shopping', 'library'].includes(tabParam)) {
    switchTab(tabParam, true);
  }
}

init();
