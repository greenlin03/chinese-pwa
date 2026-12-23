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
  { id: 63, hanzi: '吗
