// ====== НАСТРОЙКИ САЙТА — меняй только здесь ======

// Telegram-ник Клоши БЕЗ @
export const TELEGRAM = 'closhany';

// Канал с портфолио
export const CHANNEL = 'https://t.me/portfolio_closha';

// Заказы: сколько мест всего и сколько уже занято (меняй, когда берут заказы)
export const ORDERS_TOTAL = 8;
export const ORDERS_TAKEN = 3;

// Скин самого Клоши: он на главном экране и во вступлении (в портфолио не показывается)
export const HERO_SKIN = 'skins/closha.png';

// Скины в портфолио. Чтобы добавить новый — положи PNG (64x64) в папку skins/ и допиши строку.
export const SKINS = [
  { file: 'skins/portfolio/work01.png', name: 'Работа 1' },
  { file: 'skins/portfolio/work02.png', name: 'Работа 2', card: 'cards/work02.jpg' },
  { file: 'skins/portfolio/work04.png', name: 'Работа 4', card: 'cards/work04.jpg' },
  { file: 'skins/portfolio/work05.png', name: 'Работа 5', card: 'cards/work05.jpg' },
  { file: 'skins/portfolio/work06.png', name: 'Работа 6' },
  { file: 'skins/portfolio/work07.png', name: 'Работа 7', card: 'cards/work07.jpg' },
  { file: 'skins/portfolio/work08.png', name: 'Работа 8', card: 'cards/work08.jpg' },
  { file: 'skins/portfolio/work09.png', name: 'Работа 9' },
  { file: 'skins/portfolio/work10.png', name: 'Работа 10', card: 'cards/work10.jpg' },
  { file: 'skins/portfolio/work11.png', name: 'Работа 11' },
  { file: 'skins/portfolio/work12.png', name: 'Работа 12' },
  { file: 'skins/portfolio/work13.png', name: 'Работа 13', card: 'cards/work13.jpg' },
  { file: 'skins/portfolio/work14.png', name: 'Работа 14', card: 'cards/work14.jpg' },
  { file: 'skins/portfolio/work15.png', name: 'Работа 15', card: 'cards/work15.jpg' },
  { file: 'skins/portfolio/work16.png', name: 'Работа 16', card: 'cards/work16.jpg' },
  // card — картинка-превью справа от скина (необязательно)
  // Вместо «Работа N» впиши ник автора — он показывается под скином
];
