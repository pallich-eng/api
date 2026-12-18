# Відкриті API

Простий сайт на HTML, CSS і JavaScript без фреймворків і збірки. Ключ API потрібен лише асистенту.
Щоб запустити, відкрийте `index.html` у браузері.

| Блок | API |
| --- | --- |
| Погода в Одесі та Дніпрі на сьогодні й завтра | [Open-Meteo](https://open-meteo.com/) |
| Курс долара та євро | [НБУ](https://bank.gov.ua/ua/open-data/api-dev) |
| Криптовалюти: BTC, ETH, BNB, XRP, SOL | [CoinGecko](https://www.coingecko.com/) |
| Золото | [Gold API](https://gold-api.com/) |
| Нафта Brent і WTI | [OilPriceAPI](https://www.oilpriceapi.com/): без ключа 25 запитів на добу, тому ціна зберігається в браузері на годину |
| Випадковий котячий факт | [MeowFacts](https://github.com/wh-iterabb-it/meowfacts) |
| Столиці 5 випадкових країн | [CountriesNow](https://countriesnow.space/), переклад назв: [Open-Meteo Geocoding](https://open-meteo.com/en/docs/geocoding-api), прапори: [Flagcdn](https://flagcdn.com/) |
| Випадкова картина з Чиказького інституту мистецтв | [Art Institute of Chicago](https://api.artic.edu/docs/), резерв: [Wikimedia Commons](https://commons.wikimedia.org/) |

## AI-асистент

Асистент має два режими: **Помічник** відповідає на будь-які питання й пам'ятає розмову,
**Анекдоти** розказує жарти про Одесу, котів, собак і штучний інтелект.

Чат на сторінці звертається до серверної функції [`api/assistant.js`](api/assistant.js), а вона
до моделі DeepSeek V4.1 Flash на [Deploy](https://docs.deploy.com/). Асистент працює
лише на Vercel: якщо відкрити `index.html` з диска, решта блоків працюватиме, а він ні.

Що потрібно в проєкті на Vercel:

1. Змінна середовища `DEPLOY_API_KEY`. Не додавайте ключ у код чи в репозиторій.
2. База Upstash Redis: **Storage → Create Database → Upstash for Redis**, підключена до
   цього проєкту зі стандартним префіксом. Вона додає `KV_REST_API_URL` і `KV_REST_API_TOKEN`.
3. Новий деплой (**Redeploy**), щоб функція побачила змінні.

Обмеження (змінюються в `LIMITS` на початку `api/assistant.js`):

| Обмеження | Значення |
| --- | --- |
| Запити з одного IP | 15 за добу |
| Витрати на один IP | $0.10 за 30 днів |
| Витрати всього сайту | $1 за добу |
| Довжина повідомлення | 1000 символів |
| Пам'ять розмови | 6 попередніх реплік |

Без Redis асистент не звертається до моделі, щоб не витрачати гроші без обліку.
IP-адреси не зберігаються, лише їхні хеші.

## Картини

API музею захищене Cloudflare і може блокувати деякі мережі. У такому разі сайт
бере картину з тієї ж колекції через Wikimedia Commons.
