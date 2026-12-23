// ====== 1. УТИЛИТЫ ======

// Определение "сегодня" с учётом правила: день начинается в 04:00
function getTodayDate() {
  const now = new Date();
  const adjustedDate = new Date(now.getTime() - 4 * 60 * 60 * 1000);
  return adjustedDate.toISOString().split('T')[0];
}

// ====== 2. БАЗА ДАННЫХ ======

const DB_NAME = 'ChinesePWA_DB';
const DB_VERSION = 2; // Увеличили версию для добавления слов

let db = null;

function initDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      db = request.result;
      resolve(db);
    };

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains('words')) {
        db.createObjectStore('words', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('sentences')) {
        db.createObjectStore('sentences', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    };
  });
}

// Запрос постоянного хранилища
async function requestPersistentStorage() {
  if (navigator.storage && navigator.storage.persist) {
    const isPersisted = await navigator.storage.persist();
    console.log('Постоянное хранилище:', isPersisted);
    return isPersisted;
  }
  return false;
}

// ====== 3. РАБОТА СО СЛОВАМИ ======

function getAllWords() {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(['words'], 'readonly');
    const store = transaction.objectStore('words');
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function saveWord(word) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(['words'], 'readwrite');
    const store = transaction.objectStore('words');
    const request = store.put(word);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

// ====== 4. FSRS ======

// Глобальная переменная для FSRS
let fsrsInstance = null;

function initFSRS() {
  if (typeof FSRS !== 'undefined') {
    fsrsInstance = FSRS.createEmptyCard();
    console.log('FSRS инициализирован');
  } else {
    console.error('FSRS не загружен');
  }
}

// ====== 5. СТАРТОВЫЕ ДАННЫЕ (HSK 1) ======

const STARTER_WORDS = [
  { id: 1, hanzi: '我', pinyin: 'wǒ', translation: 'я', hsk: 1, type: 'pronoun', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 2, hanzi: '你', pinyin: 'nǐ', translation: 'ты', hsk: 1, type: 'pronoun', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 3, hanzi: '他', pinyin: 'tā', translation: 'он', hsk: 1, type: 'pronoun', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 4, hanzi: '她', pinyin: 'tā', translation: 'она', hsk: 1, type: 'pronoun', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 5, hanzi: '我们', pinyin: 'wǒmen', translation: 'мы', hsk: 1, type: 'pronoun', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 6, hanzi: '你们', pinyin: 'nǐmen', translation: 'вы (мн.ч.)', hsk: 1, type: 'pronoun', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 7, hanzi: '他们', pinyin: 'tāmen', translation: 'они', hsk: 1, type: 'pronoun', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 8, hanzi: '这', pinyin: 'zhè', translation: 'этот', hsk: 1, type: 'pronoun', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 9, hanzi: '那', pinyin: 'nà', translation: 'тот', hsk: 1, type: 'pronoun', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 10, hanzi: '哪', pinyin: 'nǎ', translation: 'какой', hsk: 1, type: 'pronoun', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 11, hanzi: '谁', pinyin: 'shuí', translation: 'кто', hsk: 1, type: 'pronoun', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 12, hanzi: '什么', pinyin: 'shénme', translation: 'что', hsk: 1, type: 'pronoun', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 13, hanzi: '多少', pinyin: 'duōshao', translation: 'сколько', hsk: 1, type: 'pronoun', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 14, hanzi: '几', pinyin: 'jǐ', translation: 'сколько (до 10)', hsk: 1, type: 'pronoun', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 15, hanzi: '怎么', pinyin: 'zěnme', translation: 'как', hsk: 1, type: 'pronoun', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 16, hanzi: '怎么样', pinyin: 'zěnmeyàng', translation: 'как (оценка)', hsk: 1, type: 'pronoun', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 17, hanzi: '一', pinyin: 'yī', translation: 'один', hsk: 1, type: 'number', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 18, hanzi: '二', pinyin: 'èr', translation: 'два', hsk: 1, type: 'number', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 19, hanzi: '三', pinyin: 'sān', translation: 'три', hsk: 1, type: 'number', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 20, hanzi: '四', pinyin: 'sì', translation: 'четыре', hsk: 1, type: 'number', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 21, hanzi: '五', pinyin: 'wǔ', translation: 'пять', hsk: 1, type: 'number', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 22, hanzi: '六', pinyin: 'liù', translation: 'шесть', hsk: 1, type: 'number', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 23, hanzi: '七', pinyin: 'qī', translation: 'семь', hsk: 1, type: 'number', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 24, hanzi: '八', pinyin: 'bā', translation: 'восемь', hsk: 1, type: 'number', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 25, hanzi: '九', pinyin: 'jiǔ', translation: 'девять', hsk: 1, type: 'number', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 26, hanzi: '十', pinyin: 'shí', translation: 'десять', hsk: 1, type: 'number', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 27, hanzi: '百', pinyin: 'bǎi', translation: 'сто', hsk: 1, type: 'number', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 28, hanzi: '零', pinyin: 'líng', translation: 'ноль', hsk: 1, type: 'number', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 29, hanzi: '两', pinyin: 'liǎng', translation: 'два (перед счётным словом)', hsk: 1, type: 'number', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 30, hanzi: '第', pinyin: 'dì', translation: '-ый (порядковый)', hsk: 1, type: 'number', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 31, hanzi: '好', pinyin: 'hǎo', translation: 'хороший', hsk: 1, type: 'adjective', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 32, hanzi: '大', pinyin: 'dà', translation: 'большой', hsk: 1, type: 'adjective', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 33, hanzi: '小', pinyin: 'xiǎo', translation: 'маленький', hsk: 1, type: 'adjective', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 34, hanzi: '多', pinyin: 'duō', translation: 'много', hsk: 1, type: 'adjective', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 35, hanzi: '少', pinyin: 'shǎo', translation: 'мало', hsk: 1, type: 'adjective', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 36, hanzi: '冷', pinyin: 'lěng', translation: 'холодный', hsk: 1, type: 'adjective', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 37, hanzi: '热', pinyin: 'rè', translation: 'горячий', hsk: 1, type: 'adjective', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 38, hanzi: '高兴', pinyin: 'gāoxìng', translation: 'радостный', hsk: 1, type: 'adjective', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 39, hanzi: '漂亮', pinyin: 'piàoliang', translation: 'красивый', hsk: 1, type: 'adjective', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 40, hanzi: '忙', pinyin: 'máng', translation: 'занятой', hsk: 1, type: 'adjective', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 41, hanzi: '是', pinyin: 'shì', translation: 'быть, являться', hsk: 1, type: 'verb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 42, hanzi: '有', pinyin: 'yǒu', translation: 'иметь', hsk: 1, type: 'verb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 43, hanzi: '看', pinyin: 'kàn', translation: 'смотреть', hsk: 1, type: 'verb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 44, hanzi: '听', pinyin: 'tīng', translation: 'слушать', hsk: 1, type: 'verb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 45, hanzi: '说', pinyin: 'shuō', translation: 'говорить', hsk: 1, type: 'verb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 46, hanzi: '读', pinyin: 'dú', translation: 'читать', hsk: 1, type: 'verb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 47, hanzi: '写', pinyin: 'xiě', translation: 'писать', hsk: 1, type: 'verb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 48, hanzi: '吃', pinyin: 'chī', translation: 'есть', hsk: 1, type: 'verb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 49, hanzi: '喝', pinyin: 'hē', translation: 'пить', hsk: 1, type: 'verb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 50, hanzi: '去', pinyin: 'qù', translation: 'идти', hsk: 1, type: 'verb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 51, hanzi: '来', pinyin: 'lái', translation: 'приходить', hsk: 1, type: 'verb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 52, hanzi: '做', pinyin: 'zuò', translation: 'делать', hsk: 1, type: 'verb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 53, hanzi: '买', pinyin: 'mǎi', translation: 'покупать', hsk: 1, type: 'verb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 54, hanzi: '开', pinyin: 'kāi', translation: 'открывать', hsk: 1, type: 'verb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 55, hanzi: '坐', pinyin: 'zuò', translation: 'сидеть', hsk: 1, type: 'verb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 56, hanzi: '住', pinyin: 'zhù', translation: 'жить', hsk: 1, type: 'verb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 57, hanzi: '学习', pinyin: 'xuéxí', translation: 'учиться', hsk: 1, type: 'verb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 58, hanzi: '工作', pinyin: 'gōngzuò', translation: 'работать', hsk: 1, type: 'verb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 59, hanzi: '叫', pinyin: 'jiào', translation: 'называться', hsk: 1, type: 'verb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 60, hanzi: '认识', pinyin: 'rènshi', translation: 'знать (человека)', hsk: 1, type: 'verb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] }
];

// ====== 6. ЭКРАНЫ ======

function showScreen(screenName) {
  const app = document.getElementById('app');
  app.innerHTML = '';

  if (screenName === 'today') {
    showTodayScreen(app);
  } else if (screenName === 'words') {
    showWordsScreen(app);
  }
}

async function showTodayScreen(app) {
  app.innerHTML = '<h2>Сегодня</h2><p>Загрузка...</p>';

  const words = await getAllWords();
  const newWords = words.filter(w => w.fsrsState === 'new' || w.fsrsState === 'unknown');
  const reviewWords = words.filter(w => w.fsrsState === 'learning' || w.fsrsState === 'known');

  app.innerHTML = `
    <h2>Сегодня</h2>
    <div style="margin: 20px 0;">
      <p><strong>Новых слов:</strong> ${newWords.length}</p>
      <p><strong>На повторении:</strong> ${reviewWords.length}</p>
    </div>
    <button onclick="startLesson()">Начать урок</button>
    <button onclick="showScreen('words')">Мои слова</button>
  `;
}

async function showWordsScreen(app) {
  app.innerHTML = '<h2>Мои слова</h2><p>Загрузка...</p>';

  const words = await getAllWords();

  let html = '<h2>Мои слова</h2>';
  html += `<p>Всего слов: ${words.length}</p>`;
  html += '<div style="margin-top: 20px;">';

  words.forEach(word => {
    html += `
      <div style="border: 1px solid #ddd; padding: 10px; margin: 10px 0; border-radius: 8px;">
        <div style="font-size: 24px; font-weight: bold;">${word.hanzi}</div>
        <div style="color: #666;">${word.pinyin}</div>
        <div>${word.translation}</div>
        <div style="font-size: 12px; color: #999; margin-top: 5px;">
          Статус: ${word.fsrsState} | HSK: ${word.hsk}
        </div>
      </div>
    `;
  });

  html += '</div>';
  html += '<button onclick="showScreen(\'today\')">Назад</button>';

  app.innerHTML = html;
}

async function startLesson() {
  alert('Урок пока в разработке. Переходим к следующему этапу!');
}

// ====== 7. ИНИЦИАЛИЗАЦИЯ ======

async function initApp() {
  const statusMsg = document.getElementById('status-message');
  const errorMsg = document.getElementById('error-message');

  try {
    await initDB();
    console.log('IndexedDB открыта. Сегодня:', getTodayDate());

    await requestPersistentStorage();

    // Проверяем, есть ли слова в базе
    const words = await getAllWords();
    if (words.length === 0) {
      console.log('Добавляем стартовые слова...');
      for (const word of STARTER_WORDS) {
        await saveWord(word);
      }
      console.log(`Добавлено ${STARTER_WORDS.length} слов`);
    } else {
      console.log(`В базе уже ${words.length} слов`);
    }

    // Инициализируем FSRS
    initFSRS();

    statusMsg.textContent = `Приложение готово! Слов в базе: ${words.length || STARTER_WORDS.length}`;
    statusMsg.style.display = 'block';

    // Показываем экран "Сегодня"
    setTimeout(() => showScreen('today'), 1000);

  } catch (error) {
    console.error('Ошибка:', error);
    errorMsg.textContent = 'Ошибка: ' + error.message;
    errorMsg.style.display = 'block';
  }
}

document.addEventListener('DOMContentLoaded', initApp);

// Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/chinese-pwa/sw.js')
      .then(reg => console.log('SW зарегистрирован:', reg.scope))
      .catch(err => console.error('Ошибка SW:', err));
  });
}
