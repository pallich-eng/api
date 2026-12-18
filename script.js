'use strict';

// ---------- Допоміжні функції ----------

async function getJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
  return response.json();
}

// Створює елемент. Текст вставляємо через append, а не innerHTML,
// щоб дані з чужих API не могли виконатись як код.
function el(tag, className = '', ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function formatNumber(value, digits) {
  return value.toLocaleString('uk-UA', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function randomInt(max) {
  return Math.floor(Math.random() * max);
}

function pickRandom(list, count) {
  const copy = [...list];
  const picked = [];
  while (picked.length < count && copy.length) {
    picked.push(copy.splice(randomInt(copy.length), 1)[0]);
  }
  return picked;
}

// ---------- Погода: Open-Meteo ----------

const CITIES = [
  { name: 'Одеса', lat: 46.4825, lon: 30.7233 },
  { name: 'Дніпро', lat: 48.4647, lon: 35.0462 },
];

// Коди погоди WMO: [найбільший код групи, значок, опис]
const WEATHER_CODES = [
  [0, '☀️', 'Ясно'],
  [1, '🌤️', 'Переважно ясно'],
  [2, '⛅', 'Мінлива хмарність'],
  [3, '☁️', 'Хмарно'],
  [48, '🌫️', 'Туман'],
  [57, '🌦️', 'Мряка'],
  [65, '🌧️', 'Дощ'],
  [67, '🌧️', 'Крижаний дощ'],
  [77, '🌨️', 'Сніг'],
  [82, '🌧️', 'Зливи'],
  [86, '🌨️', 'Снігопад'],
  [99, '⛈️', 'Гроза'],
];

async function loadWeather() {
  const params = new URLSearchParams({
    latitude: CITIES.map((city) => city.lat).join(','),
    longitude: CITIES.map((city) => city.lon).join(','),
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max',
    wind_speed_unit: 'ms',
    timezone: 'Europe/Kyiv',
    forecast_days: 2,
  });
  const forecasts = await getJson(`https://api.open-meteo.com/v1/forecast?${params}`);

  const cities = forecasts.map(({ daily }, i) => {
    const days = ['Сьогодні', 'Завтра'].map((label, d) => {
      const [, icon, description] =
        WEATHER_CODES.find(([maxCode]) => daily.weather_code[d] <= maxCode) ?? [0, '', 'Невідомо'];
      const min = formatTemp(daily.temperature_2m_min[d]);
      const max = formatTemp(daily.temperature_2m_max[d]);
      return el('div', '',
        el('p', 'muted', label),
        el('p', 'icon', icon),
        el('p', 'temp', `${min} … ${max}`),
        el('p', '', description),
        el('p', 'muted', `Опади: ${daily.precipitation_probability_max[d]}%`),
        el('p', 'muted', `Вітер: до ${Math.round(daily.wind_speed_10m_max[d])} м/с`));
    });
    return el('div', '', el('h3', '', CITIES[i].name), el('div', 'days', ...days));
  });
  return el('div', 'cities', ...cities);
}

function formatTemp(value) {
  const rounded = Math.round(value);
  if (rounded === 0) return '0°';
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded)}°`;
}

// ---------- Курс валют: НБУ ----------

async function loadRates() {
  // Без дати НБУ ввечері віддає вже завтрашній курс, тому просимо саме сьогоднішній.
  // Локаль sv-SE дає формат РРРР-ММ-ДД.
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Kyiv' }).replaceAll('-', '');
  const list = await getJson(
    `https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?date=${today}&json`);
  const usd = list.find((item) => item.cc === 'USD');
  const eur = list.find((item) => item.cc === 'EUR');
  if (!usd || !eur) throw new Error('НБУ не повернув курс');

  const row = (name, value) => el('li', '', el('span', '', name), el('strong', '', value));

  return el('div', '',
    el('ul', 'rows',
      row('1 долар США', `${formatNumber(usd.rate, 2)} грн`),
      row('1 євро', `${formatNumber(eur.rate, 2)} грн`),
      row('1 євро в доларах', `$${formatNumber(eur.rate / usd.rate, 4)}`)),
    el('p', 'muted', `Офіційний курс на ${usd.exchangedate}`));
}

// ---------- Криптовалюти: CoinGecko ----------

const COINS = [
  ['bitcoin', 'Bitcoin (BTC)'],
  ['ethereum', 'Ethereum (ETH)'],
  ['binancecoin', 'BNB'],
  ['ripple', 'XRP'],
  ['solana', 'Solana (SOL)'],
];

async function loadCrypto() {
  const params = new URLSearchParams({
    ids: COINS.map(([id]) => id).join(','),
    vs_currencies: 'usd',
    include_24hr_change: true,
  });
  const prices = await getJson(`https://api.coingecko.com/api/v3/simple/price?${params}`);

  const rows = COINS.map(([id, name]) => {
    const { usd, usd_24h_change: change } = prices[id];
    const value = el('strong', '', `$${formatNumber(usd, usd < 10 ? 4 : 2)}`);
    if (Number.isFinite(change)) {
      const sign = change < 0 ? '−' : '+';
      value.append(el('span', `change ${change < 0 ? 'down' : 'up'}`,
        `${sign}${formatNumber(Math.abs(change), 2)}%`));
    }
    return el('li', '', el('span', '', name), value);
  });
  return el('div', '',
    el('ul', 'rows', ...rows),
    el('p', 'muted', 'Відсотки: зміна за 24 години'));
}

// ---------- Золото: Gold API, нафта: OilPriceAPI ----------

async function loadCommodities() {
  // allSettled: якщо одне з двох API не відповість, друге все одно покажемо.
  const [gold, oil] = await Promise.allSettled([
    getJson('https://api.gold-api.com/price/XAU'),
    getOilPrices(),
  ]);
  if (gold.status === 'rejected' && oil.status === 'rejected') throw gold.reason;
  [gold, oil].forEach((result) => result.reason && console.warn(result.reason));

  const row = (name, unit, price) => el('li', '',
    el('span', '', name, ' ', el('span', 'muted', unit)),
    el('strong', '', Number.isFinite(price) ? `$${formatNumber(price, 2)}` : 'немає даних'));

  const content = el('div', '',
    el('ul', 'rows',
      row('Золото', 'за унцію', gold.value?.price),
      row('Нафта Brent', 'за барель', oil.value?.brent),
      row('Нафта WTI', 'за барель', oil.value?.wti)));
  if (oil.value) {
    const time = new Date(oil.value.time).toLocaleString('uk-UA', {
      timeZone: 'Europe/Kyiv', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
    });
    content.append(el('p', 'muted', `Ціна нафти станом на ${time} за Києвом`));
  }
  return content;
}

// Без ключа OilPriceAPI дозволяє 25 запитів на добу,
// тому зберігаємо відповідь у браузері на годину.
async function getOilPrices() {
  const HOUR = 60 * 60 * 1000;
  try {
    const saved = JSON.parse(localStorage.getItem('oil'));
    if (saved && Date.now() - saved.savedAt < HOUR) return saved;
  } catch { /* сховище недоступне: просто робимо запит */ }

  const { data } = await getJson('https://api.oilpriceapi.com/v1/demo/prices');
  const find = (code) => data.prices.find((item) => item.code === code);
  const brent = find('BRENT_CRUDE_USD');
  const wti = find('WTI_USD');
  if (!brent || !wti) throw new Error('OilPriceAPI не повернув ціну нафти');

  const result = { brent: brent.price, wti: wti.price, time: brent.observed_at, savedAt: Date.now() };
  try {
    localStorage.setItem('oil', JSON.stringify(result));
  } catch { /* не критично */ }
  return result;
}

// ---------- Котячий факт: MeowFacts ----------

async function loadCat() {
  const { data } = await getJson('https://meowfacts.herokuapp.com/?lang=ukr');
  return el('p', 'fact', data[0]);
}

// ---------- Столиці: CountriesNow ----------

// У списку API є й залежні території, а нам потрібні лише країни.
const TERRITORIES = new Set((
  'AX AS AI AQ AW BM BQ BV IO KY CX CC CK CW FK FO GF PF TF GI GL GP GU GG HM HK IM JE MO MQ MS ' +
  'YT NC NU NF MP PN PR RE BL SH MF PM SX GS SJ TK TC UM VG VI WF EH').split(' '));

// Назви, яких геокодер не знаходить за написанням CountriesNow,
// та столиці, які в CountriesNow застаріли (Бурунді, Шрі-Ланка).
const CAPITAL_FIXES = {
  AD: 'Андорра-ла-Велья', AG: 'Сент-Джонс', BB: 'Бриджтаун', BI: 'Гітега', CH: 'Берн',
  CL: 'Сантьяго', FM: 'Палікір', GD: 'Сент-Джорджес', GN: 'Конакрі', GQ: 'Малабо',
  GT: 'Гватемала', IL: 'Єрусалим', IN: 'Нью-Делі', IR: 'Тегеран', IS: 'Рейк\'явік',
  JM: 'Кінгстон', KW: 'Ель-Кувейт', KZ: 'Астана', LI: 'Вадуц', LK: 'Шрі-Джаяварденепура-Котте',
  LY: 'Триполі', MC: 'Монако', MD: 'Кишинів', PA: 'Панама', PS: 'Східний Єрусалим',
  PT: 'Лісабон', PW: 'Нгерулмуд', RS: 'Белград', SG: 'Сінгапур', SS: 'Джуба',
  TD: 'Нджамена', TJ: 'Душанбе', TV: 'Фунафуті', UA: 'Київ', VA: 'Ватикан',
};

const countryNames = new Intl.DisplayNames('uk', { type: 'region' });
let countriesCache; // список великий, тому завантажуємо його один раз

async function loadCapitals() {
  if (!countriesCache) {
    const { data } = await getJson('https://countriesnow.space/api/v0.1/countries/capital');
    countriesCache = data.filter((country) => country.capital && !TERRITORIES.has(country.iso2));
  }

  const rows = await Promise.all(pickRandom(countriesCache, 5).map(async ({ iso2, capital }) => {
    const flag = el('img');
    flag.src = `https://flagcdn.com/${iso2.toLowerCase()}.svg`;
    flag.alt = '';
    return el('li', '',
      flag,
      el('span', '', countryNames.of(iso2)),
      el('strong', '', await translateCapital(capital, iso2)));
  }));
  return el('ul', 'rows', ...rows);
}

// CountriesNow знає столиці лише англійською; українську назву дає геокодер Open-Meteo.
async function translateCapital(name, countryCode) {
  if (CAPITAL_FIXES[countryCode]) return CAPITAL_FIXES[countryCode];
  try {
    const params = new URLSearchParams({ name, countryCode, language: 'uk', count: 10 });
    const { results = [] } = await getJson(`https://geocoding-api.open-meteo.com/v1/search?${params}`);
    const capital = results.find((place) => place.feature_code === 'PPLC'); // PPLC = столиця
    return capital ? capital.name : name;
  } catch {
    return name;
  }
}

// ---------- Картина: Art Institute of Chicago ----------

async function loadArt() {
  try {
    return await paintingFromMuseum();
  } catch (error) {
    // Cloudflare музею блокує частину мереж. Тоді беремо картину
    // з тієї ж колекції, але з Wikimedia Commons.
    console.warn('API музею недоступне, використовую Wikimedia Commons:', error);
    return paintingFromCommons();
  }
}

async function paintingFromMuseum() {
  const params = new URLSearchParams({
    'query[term][artwork_type_id]': 1, // 1 = живопис
    fields: 'id,title,image_id,artist_display,date_display,is_public_domain',
    limit: 20,
    page: 1 + randomInt(100),
  });
  const { data, config } = await getJson(`https://api.artic.edu/api/v1/artworks/search?${params}`);
  const [art] = pickRandom(data.filter((item) => item.image_id && item.is_public_domain), 1);
  if (!art) throw new Error('На цій сторінці немає картин із зображенням');

  return renderPainting({
    image: `${config.iiif_url}/${art.image_id}/full/843,/0/default.jpg`,
    title: art.title,
    details: [art.artist_display, art.date_display].filter(Boolean).join(', '),
    link: `https://www.artic.edu/artworks/${art.id}`,
    source: 'API музею',
  });
}

async function paintingFromCommons() {
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: 2,
    origin: '*',
    generator: 'search',
    gsrsearch: 'incategory:"Paintings in the Art Institute of Chicago" intitle:"Art Institute of Chicago"',
    gsrnamespace: 6,
    gsrsort: 'random',
    gsrlimit: 50, // відповідь кешується, тому беремо багато й вибираємо самі
    prop: 'imageinfo',
    iiprop: 'url',
    iiurlwidth: 960,
  });
  const { query } = await getJson(`https://commons.wikimedia.org/w/api.php?${params}`);
  const [page] = pickRandom((query?.pages ?? []).filter((item) => item.imageinfo?.[0]?.thumburl), 1);
  if (!page) throw new Error('Wikimedia Commons не повернула картину');

  // Назва файлу: "File:Автор - Назва - 1933.10 - Art Institute of Chicago.jpg"
  const parts = page.title.replace(/^File:/, '').replace(/\.\w+$/, '').split(' - ');
  const hasAuthor = parts.length >= 4;
  return renderPainting({
    image: page.imageinfo[0].thumburl,
    title: hasAuthor ? parts.slice(1, -2).join(' - ') : parts[0],
    details: hasAuthor ? parts[0].replace(/^Anonymous$/, 'Невідомий автор') : '',
    link: page.imageinfo[0].descriptionurl,
    source: 'Wikimedia Commons',
  });
}

async function renderPainting({ image, title, details, link, source }) {
  const img = el('img');
  img.alt = title;
  img.src = image;
  await img.decode(); // показуємо картку, коли зображення вже завантажене

  const anchor = el('a', '', title);
  anchor.href = link;
  return el('figure', '',
    img,
    el('figcaption', '',
      el('p', '', anchor),
      el('p', 'muted', details),
      el('p', 'muted', `Завантажено через: ${source}`)));
}

// ---------- AI-асистент ----------
// Браузер звертається до нашої функції /api/assistant, а вона вже до моделі. Ключ є лише там.

const ASSISTANT_MODES = {
  helper: {
    greeting: 'Вітаю! Я AI-помічник: поясню складне, підкажу ідею, допоможу з текстом, перекладом чи кодом. Про що розповісти?',
    label: 'Ваше питання',
    placeholder: 'Наприклад: як приготувати борщ на двох?',
    waiting: 'Думаю…',
    topics: {
      'Що таке API?': 'Поясни простими словами, що таке API, і наведи приклад із життя.',
      'Ідея на вечерю': 'Запропонуй просту вечерю на двох за 30 хвилин.',
      'Написати листа': 'Склади короткий ввічливий лист керівнику з проханням про відпустку на тиждень.',
      'Вивчити англійську': 'Склади план на тиждень, щоб підтягнути розмовну англійську по 20 хвилин на день.',
    },
  },
  jokes: {
    greeting: 'Шоб ви були здорові! Про шо вам розказати: за Одесу, за котів чи за той штучний інтелект?',
    label: 'Або замовте свій анекдот',
    placeholder: 'Кіт купує рибу на Привозі',
    waiting: 'Зараз, зараз, згадую…',
    topics: Object.fromEntries(['Одеса', 'Одеський гумор', 'Штучний інтелект', 'Коти', 'Собаки']
      .map((topic) => [topic, `Розкажи анекдот. Тема: ${topic}`])),
  },
};
const REMEMBERED_MESSAGES = 6; // стільки попередніх реплік надсилаємо разом із новим питанням

const chat = document.getElementById('chat');
const topics = document.getElementById('topics');
const askForm = document.getElementById('ask-form');
const askInput = document.getElementById('ask-input');
const modeButtons = document.querySelectorAll('#modes button');

let mode;
let busy = false;
// Для кожного режиму своя розмова: бульбашки на екрані та історія для моделі.
const conversations = Object.fromEntries(Object.entries(ASSISTANT_MODES)
  .map(([name, { greeting }]) => [name, { bubbles: [el('p', 'bubble', greeting)], history: [] }]));

function setMode(name) {
  mode = name;
  const { label, placeholder, topics: modeTopics } = ASSISTANT_MODES[name];
  modeButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.mode === name)));
  document.getElementById('ask-label').textContent = label;
  askInput.placeholder = placeholder;
  topics.replaceChildren(...Object.entries(modeTopics).map(([title, question]) => {
    const button = el('button', '', title);
    button.type = 'button';
    button.addEventListener('click', () => ask(question));
    return button;
  }));
  chat.replaceChildren(...conversations[name].bubbles);
  chat.scrollTop = chat.scrollHeight;
}

function setBusy(value) {
  busy = value;
  document.querySelectorAll('#modes button, #topics button, #ask-form button')
    .forEach((button) => { button.disabled = value; });
}

function addBubble(text, className = '') {
  const bubble = el('p', `bubble ${className}`.trim(), text);
  conversations[mode].bubbles.push(bubble);
  chat.append(bubble);
  chat.scrollTop = chat.scrollHeight;
  return bubble;
}

async function ask(question) {
  if (busy) return;
  setBusy(true);
  const { history } = conversations[mode];
  addBubble(question, 'mine');
  const bubble = addBubble(ASSISTANT_MODES[mode].waiting, 'waiting');

  try {
    const response = await fetch('/api/assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode,
        messages: [
          ...(mode === 'helper' ? history.slice(-REMEMBERED_MESSAGES) : []),
          { role: 'user', content: question },
        ],
      }),
      signal: AbortSignal.timeout(70000),
    });
    const data = await response.json();
    if (response.ok) {
      bubble.textContent = data.answer;
      history.push(
        { role: 'user', content: question },
        { role: 'assistant', content: data.answer.slice(0, 2000) });
      document.getElementById('requests-left').textContent = `Лишилося сьогодні: ${data.remaining}.`;
    } else {
      bubble.textContent = data.message;
      bubble.classList.add('error');
    }
  } catch (error) {
    // Немає інтернету або сервер відповів не тим, чого ми чекали.
    console.error('assistant', error);
    bubble.textContent = navigator.onLine
      ? 'Я вам кричу через увесь двір, а ви не чуєте! Спробуйте ще раз за хвилинку.'
      : 'Інтернет пішов на Ланжерон купатися. Як повернеться, спитайте ще раз.';
    bubble.classList.add('error');
  } finally {
    bubble.classList.remove('waiting');
    setBusy(false);
    // Показуємо початок відповіді, навіть якщо вона довша за вікно чату.
    chat.scrollTop = bubble.offsetTop - chat.offsetTop - 60;
  }
}

modeButtons.forEach((button) => {
  button.addEventListener('click', () => setMode(button.dataset.mode));
});

askForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const question = askInput.value.trim();
  if (!question || busy) return;
  askInput.value = '';
  ask(question);
});

// Enter надсилає, Shift+Enter додає новий рядок.
askInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    askForm.requestSubmit();
  }
});

setMode('helper');

// ---------- Запуск ----------

const LOADERS = {
  weather: loadWeather,
  rates: loadRates,
  crypto: loadCrypto,
  commodities: loadCommodities,
  cat: loadCat,
  capitals: loadCapitals,
  art: loadArt,
};

// Кожен блок завантажується окремо: якщо одне API впаде, решта працюватиме.
async function load(name) {
  const box = document.getElementById(name);
  const button = document.querySelector(`[data-reload="${name}"]`);
  if (button) button.disabled = true;
  if (!box.querySelector('ul, figure, .fact')) {
    box.replaceChildren(el('p', 'muted', 'Завантаження…'));
  }
  try {
    box.replaceChildren(await LOADERS[name]());
  } catch (error) {
    console.error(name, error);
    const retry = el('button', '', 'Спробувати ще раз');
    retry.type = 'button';
    retry.addEventListener('click', () => load(name));
    box.replaceChildren(el('p', 'error', 'Не вдалося завантажити дані.'), retry);
  } finally {
    if (button) button.disabled = false;
  }
}

document.querySelectorAll('[data-reload]').forEach((button) => {
  button.addEventListener('click', () => load(button.dataset.reload));
});

Object.keys(LOADERS).forEach(load);
