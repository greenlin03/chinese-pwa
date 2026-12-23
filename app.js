// ====== 1. УТИЛИТЫ ======

function getTodayDate() {
  const now = new Date();
  const adjustedDate = new Date(now.getTime() - 4 * 60 * 60 * 1000);
  return adjustedDate.toISOString().split('T')[0];
}

// ====== 2. БАЗА ДАННЫХ ======

const DB_NAME = 'ChinesePWA_DB';
const DB_VERSION = 3;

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

async function requestPersistentStorage() {
  if (navigator.storage && navigator.storage.persist) {
    const isPersisted = await navigator.storage.persist();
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

// ====== 4. РАБОТА С ПРЕДЛОЖЕНИЯМИ ======

function getAllSentences() {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(['sentences'], 'readonly');
    const store = transaction.objectStore('sentences');
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function saveSentence(sentence) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(['sentences'], 'readwrite');
    const store = transaction.objectStore('sentences');
    const request = store.put(sentence);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

// ====== 5. ГЛАВНОЕ ПРАВИЛО ======

function canShowSentence(sentence, currentWord, allWords) {
  // 1. Склеенные части == тексту
  const glued = sentence.parts.join('');
  if (glued !== sentence.text) return false;

  const wordMap = new Map(allWords.map(w => [w.hanzi, w]));
  const punctuation = /[。，、；：！？""''（）【】《》…—\s]/;

  // 2. Каждая часть — знак препинания, цифра или слово из базы
  for (const part of sentence.parts) {
    if (punctuation.test(part)) continue;
    if (/^\d+$/.test(part)) continue;
    if (!wordMap.has(part)) return false;
  }

  // 3. Все слова имеют статус new/learning/known (не unknown)
  for (const part of sentence.parts) {
    if (punctuation.test(part) || /^\d+$/.test(part)) continue;
    const word = wordMap.get(part);
    if (word.fsrsState === 'unknown') return false;
  }

  // 4. Не больше одного new слова
  let newCount = 0;
  for (const part of sentence.parts) {
    if (punctuation.test(part) || /^\d+$/.test(part)) continue;
    const word = wordMap.get(part);
    if (word.fsrsState === 'new') newCount++;
  }
  if (newCount > 1) return false;

  // 5. На карточке слова X в предложении есть X
  if (!sentence.parts.includes(currentWord.hanzi)) return false;

  return true;
}

function findSentenceForWord(wordId, allWords, allSentences) {
  const word = allWords.find(w => w.id === wordId);
  if (!word) return null;

  for (const sentence of allSentences) {
    if (canShowSentence(sentence, word, allWords)) {
      return sentence;
    }
  }
  return null;
}

// ====== 6. СТАРТОВЫЕ ДАННЫЕ ======

const GRAMMAR_WORDS = [
  { id: 61, hanzi: '的', pinyin: 'de', translation: 'частица притяж.', hsk: 1, type: 'particle', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 62, hanzi: '了', pinyin: 'le', translation: 'частица заверш.', hsk: 1, type: 'particle', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 63, hanzi: '吗', pinyin: 'ma', translation: 'вопрос. частица', hsk: 1, type: 'particle', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 64, hanzi: '个', pinyin: 'gè', translation: 'счётное слово', hsk: 1, type: 'measure', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 65, hanzi: '不', pinyin: 'bù', translation: 'не', hsk: 1, type: 'adverb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 66, hanzi: '很', pinyin: 'hěn', translation: 'очень', hsk: 1, type: 'adverb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 67, hanzi: '也', pinyin: 'yě', translation: 'тоже', hsk: 1, type: 'adverb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 68, hanzi: '都', pinyin: 'dōu', translation: 'все', hsk: 1, type: 'adverb', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 69, hanzi: '在', pinyin: 'zài', translation: 'в, находиться', hsk: 1, type: 'preposition', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] },
  { id: 70, hanzi: '和', pinyin: 'hé', translation: 'и, с', hsk: 1, type: 'conjunction', source: 'HSK1', verified: false, dateAdded: getTodayDate(), fsrsState: 'unknown', history: [] }
];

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
].concat(GRAMMAR_WORDS);

const STARTER_SENTENCES = [
  { id: 1, text: '你好。', parts: ['你好', '。'], pinyin: 'nǐ hǎo.', translation: 'Привет.', source: 'HSK1', verified: false, hidden: false },
  { id: 2, text: '谢谢。', parts: ['谢谢', '。'], pinyin: 'xièxie.', translation: 'Спасибо.', source: 'HSK1', verified: false, hidden: false },
  { id: 3, text: '再见。', parts: ['再见', '。'], pinyin: 'zàijiàn.', translation: 'До свидания.', source: 'HSK1', verified: false, hidden: false },
  { id: 4, text: '我是学生。', parts: ['我', '是', '学生', '。'], pinyin: 'wǒ shì xuésheng.', translation: 'Я студент.', source: 'HSK1', verified: false, hidden: false },
  { id: 5, text: '你是老师吗？', parts: ['你', '是', '老师', '吗', '？'], pinyin: 'nǐ shì lǎoshī ma?', translation: 'Ты учитель?', source: 'HSK1', verified: false, hidden: false },
  { id: 6, text: '他很好。', parts: ['他', '很', '好', '。'], pinyin: 'tā hěn hǎo.', translation: 'Он хороший.', source: 'HSK1', verified: false, hidden: false },
  { id: 7, text: '她很漂亮。', parts: ['她', '很', '漂亮', '。'], pinyin: 'tā hěn piàoliang.', translation: 'Она красивая.', source: 'HSK1', verified: false, hidden: false },
  { id: 8, text: '我们学习中文。', parts: ['我们', '学习', '中文', '。'], pinyin: 'wǒmen xuéxí zhōngwén.', translation: 'Мы учим китайский.', source: 'HSK1', verified: false, hidden: false },
  { id: 9, text: '你们工作吗？', parts: ['你们', '工作', '吗', '？'], pinyin: 'nǐmen gōngzuò ma?', translation: 'Вы работаете?', source: 'HSK1', verified: false, hidden: false },
  { id: 10, text: '他们很忙。', parts: ['他们', '很', '忙', '。'], pinyin: 'tāmen hěn máng.', translation: 'Они заняты.', source: 'HSK1', verified: false, hidden: false },
  { id: 11, text: '这是什么？', parts: ['这', '是', '什么', '？'], pinyin: 'zhè shì shénme?', translation: 'Что это?', source: 'HSK1', verified: false, hidden: false },
  { id: 12, text: '那是书。', parts: ['那', '是', '书', '。'], pinyin: 'nà shì shū.', translation: 'То книга.', source: 'HSK1', verified: false, hidden: false },
  { id: 13, text: '你是谁？', parts: ['你', '是', '谁', '？'], pinyin: 'nǐ shì shuí?', translation: 'Кто ты?', source: 'HSK1', verified: false, hidden: false },
  { id: 14, text: '我有一本书。', parts: ['我', '有', '一', '本', '书', '。'], pinyin: 'wǒ yǒu yī běn shū.', translation: 'У меня есть книга.', source: 'HSK1', verified: false, hidden: false },
  { id: 15, text: '他有两个苹果。', parts: ['他', '有', '两', '个', '苹果', '。'], pinyin: 'tā yǒu liǎng gè píngguǒ.', translation: 'У него два яблока.', source: 'HSK1', verified: false, hidden: false },
  { id: 16, text: '我看书。', parts: ['我', '看', '书', '。'], pinyin: 'wǒ kàn shū.', translation: 'Я читаю книгу.', source: 'HSK1', verified: false, hidden: false },
  { id: 17, text: '你听音乐吗？', parts: ['你', '听', '音乐', '吗', '？'], pinyin: 'nǐ tīng yīnyuè ma?', translation: 'Ты слушаешь музыку?', source: 'HSK1', verified: false, hidden: false },
  { id: 18, text: '他说中文。', parts: ['他', '说', '中文', '。'], pinyin: 'tā shuō zhōngwén.', translation: 'Он говорит по-китайски.', source: 'HSK1', verified: false, hidden: false },
  { id: 19, text: '我吃饭。', parts: ['我', '吃', '饭', '。'], pinyin: 'wǒ chī fàn.', translation: 'Я ем.', source: 'HSK1', verified: false, hidden: false },
  { id: 20, text: '你喝水吗？', parts: ['你', '喝', '水', '吗', '？'], pinyin: 'nǐ hē shuǐ ma?', translation: 'Ты пьёшь воду?', source: 'HSK1', verified: false, hidden: false },
  { id: 21, text: '我去学校。', parts: ['我', '去', '学校', '。'], pinyin: 'wǒ qù xuéxiào.', translation: 'Я иду в школу.', source: 'HSK1', verified: false, hidden: false },
  { id: 22, text: '他来了。', parts: ['他', '来', '了', '。'], pinyin: 'tā lái le.', translation: 'Он пришёл.', source: 'HSK1', verified: false, hidden: false },
  { id: 23, text: '我做作业。', parts: ['我', '做', '作业', '。'], pinyin: 'wǒ zuò zuòyè.', translation: 'Я делаю домашнее задание.', source: 'HSK1', verified: false, hidden: false },
  { id: 24, text: '你买东西吗？', parts: ['你', '买', '东西', '吗', '？'], pinyin: 'nǐ mǎi dōngxi ma?', translation: 'Ты покупаешь вещи?', source: 'HSK1', verified: false, hidden: false },
  { id: 25, text: '我住在北京。', parts: ['我', '住', '在', '北京', '。'], pinyin: 'wǒ zhù zài běijīng.', translation: 'Я живу в Пекине.', source: 'HSK1', verified: false, hidden: false },
  { id: 26, text: '他和我去。', parts: ['他', '和', '我', '去', '。'], pinyin: 'tā hé wǒ qù.', translation: 'Он идёт со мной.', source: 'HSK1', verified: false, hidden: false },
  { id: 27, text: '我不忙。', parts: ['我', '不', '忙', '。'], pinyin: 'wǒ bù máng.', translation: 'Я не занят.', source: 'HSK1', verified: false, hidden: false },
  { id: 28, text: '她也很高兴。', parts: ['她', '也', '很', '高兴', '。'], pinyin: 'tā yě hěn gāoxìng.', translation: 'Она тоже рада.', source: 'HSK1', verified: false, hidden: false },
  { id: 29, text: '我们都学习。', parts: ['我们', '都', '学习', '。'], pinyin: 'wǒmen dōu xuéxí.', translation: 'Мы все учимся.', source: 'HSK1', verified: false, hidden: false },
  { id: 30, text: '今天很冷。', parts: ['今天', '很', '冷', '。'], pinyin: 'jīntiān hěn lěng.', translation: 'Сегодня холодно.', source: 'HSK1', verified: false, hidden: false },
  { id: 31, text: '明天很热。', parts: ['明天', '很', '热', '。'], pinyin: 'míngtiān hěn rè.', translation: 'Завтра жарко.', source: 'HSK1', verified: false, hidden: false },
  { id: 32, text: '这本书很大。', parts: ['这', '本', '书', '很', '大', '。'], pinyin: 'zhè běn shū hěn dà.', translation: 'Эта книга большая.', source: 'HSK1', verified: false, hidden: false },
  { id: 33, text: '那个房子很小。', parts: ['那', '个', '房子', '很', '小', '。'], pinyin: 'nà gè fángzi hěn xiǎo.', translation: 'Тот дом маленький.', source: 'HSK1', verified: false, hidden: false },
  { id: 34, text: '我认识他。', parts: ['我', '认识', '他', '。'], pinyin: 'wǒ rènshi tā.', translation: 'Я его знаю.', source: 'HSK1', verified: false, hidden: false },
  { id: 35, text: '你叫什么名字？', parts: ['你', '叫', '什么', '名字', '？'], pinyin: 'nǐ jiào shénme míngzi?', translation: 'Как тебя зовут?', source: 'HSK1', verified: false, hidden: false },
  { id: 36, text: '我叫小明。', parts: ['我', '叫', '小明', '。'], pinyin: 'wǒ jiào xiǎomíng.', translation: 'Меня зовут Сяо Мин.', source: 'HSK1', verified: false, hidden: false },
  { id: 37, text: '一，二，三。', parts: ['一', '，', '二', '，', '三', '。'], pinyin: 'yī, èr, sān.', translation: 'Один, два, три.', source: 'HSK1', verified: false, hidden: false },
  { id: 38, text: '十个人。', parts: ['十', '个', '人', '。'], pinyin: 'shí gè rén.', translation: 'Десять человек.', source: 'HSK1', verified: false, hidden: false },
  { id: 39, text: '一百块钱。', parts: ['一', '百', '块', '钱', '。'], pinyin: 'yī bǎi kuài qián.', translation: 'Сто юаней.', source: 'HSK1', verified: false, hidden: false },
  { id: 40, text: '零度。', parts: ['零', '度', '。'], pinyin: 'líng dù.', translation: 'Ноль градусов.', source: 'HSK1', verified: false, hidden: false },
  { id: 41, text: '第一。', parts: ['第', '一', '。'], pinyin: 'dì yī.', translation: 'Первый.', source: 'HSK1', verified: false, hidden: false },
  { id: 42, text: '多少个人？', parts: ['多少', '个', '人', '？'], pinyin: 'duōshao gè rén?', translation: 'Сколько человек?', source: 'HSK1', verified: false, hidden: false },
  { id: 43, text: '几个人？', parts: ['几', '个', '人', '？'], pinyin: 'jǐ gè rén?', translation: 'Сколько человек (до 10)?', source: 'HSK1', verified: false, hidden: false },
  { id: 44, text: '怎么样？', parts: ['怎么样', '？'], pinyin: 'zěnmeyàng?', translation: 'Как дела?', source: 'HSK1', verified: false, hidden: false },
  { id: 45, text: '怎么做？', parts: ['怎么', '做', '？'], pinyin: 'zěnme zuò?', translation: 'Как делать?', source: 'HSK1', verified: false, hidden: false },
  { id: 46, text: '我的书。', parts: ['我', '的', '书', '。'], pinyin: 'wǒ de shū.', translation: 'Моя книга.', source: 'HSK1', verified: false, hidden: false },
  { id: 47, text: '你的笔。', parts: ['你', '的', '笔', '。'], pinyin: 'nǐ de bǐ.', translation: 'Твоя ручка.', source: 'HSK1', verified: false, hidden: false },
  { id: 48, text: '他的车。', parts: ['他', '的', '车', '。'], pinyin: 'tā de chē.', translation: 'Его машина.', source: 'HSK1', verified: false, hidden: false },
  { id: 49, text: '她的衣服。', parts: ['她', '的', '衣服', '。'], pinyin: 'tā de yīfu.', translation: 'Её одежда.', source: 'HSK1', verified: false, hidden: false },
  { id: 50, text: '我们的老师。', parts: ['我们', '的', '老师', '。'], pinyin: 'wǒmen de lǎoshī.', translation: 'Наш учитель.', source: 'HSK1', verified: false, hidden: false }
];

// ====== 7. ЭКРАНЫ ======

function showScreen(screenName) {
  const app = document.getElementById('app');
  app.innerHTML = '';

  if (screenName === 'today') {
    showTodayScreen(app);
  } else if (screenName === 'words') {
    showWordsScreen(app);
  } else if (screenName === 'lesson') {
    showLessonScreen(app);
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

async function showLessonScreen(app) {
  app.innerHTML = '<h2>Урок</h2><p>Загрузка...</p>';

  const words = await getAllWords();
  const sentences = await getAllSentences();

  // Берём первое новое слово для демонстрации
  const newWords = words.filter(w => w.fsrsState === 'new' || w.fsrsState === 'unknown');
  if (newWords.length === 0) {
    app.innerHTML = '<h2>Урок</h2><p>Нет новых слов.</p><button onclick="showScreen(\'today\')">Назад</button>';
    return;
  }

  const currentWord = newWords[0];
  const sentence = findSentenceForWord(currentWord.id, words, sentences);

  let html = '<h2>Урок</h2>';
  html += '<div style="text-align: center; margin: 30px 0;">';
  html += `<div style="font-size: 48px; font-weight: bold;">${currentWord.hanzi}</div>`;
  html += `<div style="color: #666; font-size: 20px;">${currentWord.pinyin}</div>`;
  html += `<div style="margin-top: 10px;">${currentWord.translation}</div>`;
  html += '</div>';

  if (sentence) {
    html += '<div style="background: #f0f0f0; padding: 15px; border-radius: 8px; margin: 20px 0;">';
    html += '<div style="font-size: 18px; margin-bottom: 10px;">Пример в предложении:</div>';
    html += '<div style="font-size: 20px;">';
    sentence.parts.forEach(part => {
      if (part === currentWord.hanzi) {
        html += `<span style="background: yellow; padding: 2px 4px;">${part}</span>`;
      } else {
        html += part;
      }
    });
    html += '</div>';
    html += `<div style="color: #666; margin-top: 10px;">${sentence.pinyin}</div>`;
    html += `<div style="margin-top: 5px;">${sentence.translation}</div>`;
    html += '</div>';
  } else {
    html += '<div style="background: #fff3cd; padding: 15px; border-radius: 8px; margin: 20px 0;">';
    html += '<div>Пока нет предложения только из ваших слов</div>';
    html += '<button style="margin-top: 10px;">Добавить своё</button>';
    html += '<button style="margin-top: 10px;">Составить с ИИ</button>';
    html += '<button style="margin-top: 10px;">Показать с незнакомыми</button>';
    html += '</div>';
  }

  html += '<div style="margin-top: 30px;">';
  html += '<button style="background: #dc3545;">Снова</button>';
  html += '<button style="background: #fd7e14;">Трудно</button>';
  html += '<button style="background: #28a745;">Хорошо</button>';
  html += '<button style="background: #17a2b8;">Легко</button>';
  html += '</div>';
  html += '<button onclick="showScreen(\'today\')">Назад</button>';

  app.innerHTML = html;
}

async function startLesson() {
  showScreen('lesson');
}

// ====== 8. ИНИЦИАЛИЗАЦИЯ ======

async function initApp() {
  const statusMsg = document.getElementById('status-message');
  const errorMsg = document.getElementById('error-message');

  try {
    await initDB();
    await requestPersistentStorage();

    const words = await getAllWords();
    if (words.length === 0) {
      for (const word of STARTER_WORDS) {
        await saveWord(word);
      }
    }

    const sentences = await getAllSentences();
    if (sentences.length === 0) {
      for (const sentence of STARTER_SENTENCES) {
        await saveSentence(sentence);
      }
    }

    statusMsg.textContent = `Готово! Слов: ${words.length || STARTER_WORDS.length}, Предложений: ${sentences.length || STARTER_SENTENCES.length}`;
    statusMsg.style.display = 'block';

    setTimeout(() => showScreen('today'), 1000);

  } catch (error) {
    errorMsg.textContent = 'Ошибка: ' + error.message;
    errorMsg.style.display = 'block';
  }
}

document.addEventListener('DOMContentLoaded', initApp);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/chinese-pwa/sw.js')
      .then(reg => console.log('SW:', reg.scope))
      .catch(err => console.error('SW ошибка:', err));
  });
}
