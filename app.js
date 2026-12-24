// ====== 1. УТИЛИТЫ ======
function getTodayDate() {
  const now = new Date();
  const adjusted = new Date(now.getTime() - 4 * 60 * 60 * 1000);
  return adjusted.toISOString().split('T')[0];
}
function addDays(dateStr, days) {
  const d = new Date(dateStr + 'T04:00:00');
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}
function daysBetween(d1, d2) {
  const a = new Date(d1 + 'T04:00:00');
  const b = new Date(d2 + 'T04:00:00');
  return Math.floor((b - a) / (1000 * 60 * 60 * 24));
}

// ====== 2. БАЗА ДАННЫХ ======
const DB_NAME = 'ChinesePWA_DB';
const DB_VERSION = 3;
let db = null;

function initDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => { db = req.result; resolve(db); };
    req.onupgradeneeded = (e) => {
      const d = e.target.result;
      if (!d.objectStoreNames.contains('words')) d.createObjectStore('words', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('sentences')) d.createObjectStore('sentences', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('settings')) d.createObjectStore('settings', { keyPath: 'key' });
    };
  });
}
async function requestPersistentStorage() {
  if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist();
  return false;
}
function getAll(store) {
  return new Promise((res, rej) => {
    const r = db.transaction([store], 'readonly').objectStore(store).getAll();
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
function put(store, obj) {
  return new Promise((res, rej) => {
    const r = db.transaction([store], 'readwrite').objectStore(store).put(obj);
    r.onsuccess = () => res(); r.onerror = () => rej(r.error);
  });
}
async function getSetting(key, defaultValue) {
  return new Promise((res, rej) => {
    const r = db.transaction(['settings'], 'readonly').objectStore('settings').get(key);
    r.onsuccess = () => res(r.result ? r.result.value : defaultValue);
    r.onerror = () => rej(r.error);
  });
}
async function setSetting(key, value) {
  return new Promise((res, rej) => {
    const r = db.transaction(['settings'], 'readwrite').objectStore('settings').put({ key, value });
    r.onsuccess = () => res(); r.onerror = () => rej(r.error);
  });
}

// ====== 3. FSRS ======
let scheduler = null;
async function initFSRS() {
  try {
    if (typeof FSRS !== 'undefined' && FSRS.DefaultScheduler) {
      scheduler = await FSRS.DefaultScheduler({ desiredRetention: 0.9 });
      console.log('FSRS готов');
    }
  } catch (e) { console.warn('FSRS не загрузился', e); }
}
function fallbackRate(word, grade) {
  const s = word.stability || 0;
  let ns = grade === 'again' ? 0 : grade === 'hard' ? Math.max(1, s * 1.2) : grade === 'good' ? Math.max(1, s * 2.5) : Math.max(2, s * 4);
  word.stability = Math.round(ns * 100) / 100;
  word.difficulty = Math.min(10, (word.difficulty || 5) + (grade === 'again' ? 1 : grade === 'easy' ? -1 : 0));
  return Math.max(1, Math.round(word.stability));
}
async function applyGrade(word, gradeKey) {
  const now = new Date();
  const map = { again: 1, hard: 2, good: 3, easy: 4 };
  if (scheduler && word.fsrs) {
    try {
      const out = scheduler.review({ card: word.fsrs, grade: map[gradeKey], now });
      word.fsrs = out.card;
      const st = out.card.state;
      const stab = out.card.stability || 0;
      if (st === 0) word.fsrsState = 'new';
      else if (st === 2 && stab >= 21) word.fsrsState = 'known';
      else word.fsrsState = 'learning';
      word.nextReview = (out.card.due ? out.card.due.toISOString().split('T')[0] : addDays(getTodayDate(), fallbackRate(word, gradeKey)));
      word.reps = (word.reps || 0) + 1;
      if (gradeKey === 'again') word.lapses = (word.lapses || 0) + 1;
    } catch (e) { word.nextReview = addDays(getTodayDate(), fallbackRate(word, gradeKey)); }
  } else {
    word.nextReview = addDays(getTodayDate(), fallbackRate(word, gradeKey));
    word.fsrsState = word.stability >= 21 ? 'known' : 'learning';
    word.reps = (word.reps || 0) + 1;
    if (gradeKey === 'again') word.lapses = (word.lapses || 0) + 1;
  }
  word.history = word.history || [];
  word.history.push({ date: now.toISOString(), rating: gradeKey });
  await put('words', word);
}

// ====== 4. ЗВУК ======
function speak(text, rate = 1.0) {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN';
    utterance.rate = rate;
    window.speechSynthesis.speak(utterance);
  } else {
    alert('Ваш браузер не поддерживает озвучку');
  }
}

// ====== 5. ЧЕРТЫ ======
let strokesTimeout = null;
function showStrokes(hanzi, containerId) {
  if (typeof HanziWriter === 'undefined') {
    alert('Библиотека черт не загружена');
    return;
  }
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '<p style="color:#888;">Загрузка...</p>';
  if (strokesTimeout) clearTimeout(strokesTimeout);
  strokesTimeout = setTimeout(() => {
    if (container.innerHTML.includes('Загрузка')) {
      container.innerHTML = '<p style="color:#fd7e14;">⚠️ Данные о порядке написания недоступны</p>';
    }
  }, 3000);
  try {
    const writer = HanziWriter.create(containerId, hanzi, {
      width: 200, height: 200, padding: 5, showOutline: true,
      strokeAnimationSpeed: 1, delayBetweenStrokes: 200, showCharacter: false
    });
    writer.animateCharacter({
      onComplete: () => { if (strokesTimeout) clearTimeout(strokesTimeout); }
    });
  } catch (e) {
    if (strokesTimeout) clearTimeout(strokesTimeout);
    container.innerHTML = '<p style="color:#fd7e14;">⚠️ Данные о порядке написания недоступны</p>';
  }
}

// ====== 6. ЗАПИСЬ ГОЛОСА ======
let mediaRecorder = null, audioChunks = [];
async function startRecording() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    alert('Запись голоса не поддерживается');
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorder = new MediaRecorder(stream);
    audioChunks = [];
    mediaRecorder.ondataavailable = (e) => audioChunks.push(e.data);
    mediaRecorder.onstop = () => {
      const blob = new Blob(audioChunks, { type: 'audio/webm' });
      const url = URL.createObjectURL(blob);
      const audio = document.getElementById('recorded-audio');
      if (audio) { audio.src = url; audio.style.display = 'block'; }
      stream.getTracks().forEach(t => t.stop());
    };
    mediaRecorder.start();
    const btn = document.getElementById('record-btn');
    if (btn) { btn.textContent = '⏹ Остановить'; btn.onclick = stopRecording; }
  } catch (e) { alert('Ошибка доступа к микрофону: ' + e.message); }
}
function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
    const btn = document.getElementById('record-btn');
    if (btn) { btn.textContent = '🎤 Записать'; btn.onclick = startRecording; }
  }
}

// ====== 7. СТАРТОВЫЕ ДАННЫЕ ======
function mk(id, hanzi, pinyin, translation, type, state) {
  return { id, hanzi, pinyin, translation, hsk: 1, type, source: 'HSK1 (ИИ, не проверено)',
    verified: false, dateAdded: getTodayDate(), fsrsState: state,
    stability: state === 'known' ? 30 : state === 'learning' ? 3 : 0,
    difficulty: 5, reps: 0, lapses: 0, fsrs: null,
    nextReview: state === 'new' ? getTodayDate() : addDays(getTodayDate(), state === 'known' ? 30 : 3),
    history: [] };
}
const STARTER_WORDS = [
  mk(1,'我','wǒ','я','pronoun','known'), mk(2,'你','nǐ','ты','pronoun','known'),
  mk(3,'他','tā','он','pronoun','known'), mk(4,'她','tā','она','pronoun','known'),
  mk(5,'我们','wǒmen','мы','pronoun','known'), mk(7,'他们','tāmen','они','pronoun','known'),
  mk(8,'这','zhè','этот','pronoun','known'), mk(9,'那','nà','тот','pronoun','known'),
  mk(11,'谁','shuí','кто','pronoun','learning'), mk(12,'什么','shénme','что','pronoun','learning'),
  mk(41,'是','shì','быть','verb','known'), mk(42,'有','yǒu','иметь','known'),
  mk(43,'看','kàn','смотреть','verb','known'), mk(45,'说','shuō','говорить','verb','known'),
  mk(48,'吃','chī','есть','verb','known'), mk(49,'喝','hē','пить','verb','known'),
  mk(51,'来','lái','приходить','verb','known'), mk(52,'做','zuò','делать','verb','known'),
  mk(57,'学习','xuéxí','учиться','verb','known'), mk(59,'叫','jiào','называться','verb','known'),
  mk(60,'认识','rènshi','знать','verb','learning'),
  mk(31,'好','hǎo','хороший','adjective','known'), mk(38,'高兴','gāoxìng','радостный','adjective','learning'),
  mk(39,'漂亮','piàoliang','красивый','adjective','learning'), mk(40,'忙','máng','занятой','adjective','learning'),
  mk(36,'冷','lěng','холодный','adjective','learning'), mk(37,'热','rè','горячий','adjective','learning'),
  mk(17,'一','yī','один','number','learning'), mk(26,'十','shí','десять','number','learning'),
  mk(14,'几','jǐ','сколько','pronoun','learning'),
  mk(61,'的','de','частица','particle','known'), mk(62,'了','le','частица','particle','known'),
  mk(63,'吗','ma','вопрос','particle','known'), mk(64,'个','gè','счётное','measure','known'),
  mk(65,'不','bù','не','adverb','known'), mk(66,'很','hěn','очень','adverb','known'),
  mk(69,'在','zài','в','preposition','known'), mk(70,'和','hé','и','conjunction','known'),
  mk(71,'学生','xuésheng','студент','noun','new'), mk(72,'老师','lǎoshī','учитель','noun','new'),
  mk(73,'中文','zhōngwén','китайский','noun','new'), mk(74,'书','shū','книга','noun','new'),
  mk(75,'水','shuǐ','вода','noun','new'), mk(76,'饭','fàn','еда','noun','new'),
  mk(77,'家','jiā','дом','noun','new'), mk(78,'名字','míngzi','имя','noun','new'),
  mk(79,'今天','jīntiān','сегодня','noun','new'), mk(80,'明天','míngtiān','завтра','noun','new'),
  mk(81,'朋友','péngyou','друг','noun','new'), mk(82,'爱','ài','любить','verb','new'),
  mk(83,'想','xiǎng','хотеть','verb','new')
];
function ms(id, text, parts, pinyin, translation) {
  return { id, text, parts, pinyin, translation, source: 'ИИ, не проверено', verified: false, hidden: false };
}
const STARTER_SENTENCES = [
  ms(1,'我是学生。',['我','是','学生','。'],'wǒ shì xuésheng.','Я студент.'),
  ms(2,'你是老师吗？',['你','是','老师','吗','？'],'nǐ shì lǎoshī ma?','Ты учитель?'),
  ms(3,'这是中文。',['这','是','中文','。'],'zhè shì zhōngwén.','Это китайский.'),
  ms(4,'我有书。',['我','有','书','。'],'wǒ yǒu shū.','У меня есть книга.'),
  ms(5,'他喝水。',['他','喝','水','。'],'tā hē shuǐ.','Он пьёт воду.'),
  ms(6,'你吃饭。',['你','吃','饭','。'],'nǐ chī fàn.','Ты ешь.'),
  ms(7,'他在家。',['他','在','家','。'],'tā zài jiā.','Он дома.'),
  ms(8,'你叫什么名字？',['你','叫','什么','名字','？'],'nǐ jiào shénme míngzi?','Как тебя зовут?'),
  ms(9,'今天冷。',['今天','冷','。'],'jīntiān lěng.','Сегодня холодно.'),
  ms(10,'明天热。',['明天','热','。'],'míngtiān rè.','Завтра жарко.'),
  ms(11,'我是朋友。',['我','是','朋友','。'],'wǒ shì péngyou.','Я друг.'),
  ms(12,'爱中文。',['爱','中文','。'],'ài zhōngwén.','Люблю китайский.'),
  ms(13,'想朋友。',['想','朋友','。'],'xiǎng péngyou.','Скучаю по другу.')
];

// ====== 8. ГЛАВНОЕ ПРАВИЛО ======
const PUNCT = /[。，、；：！？""''（）【】《》…—\s]/;
function canShowSentence(sentence, currentWord, wordMap, allowUnknown = false) {
  if (sentence.parts.join('') !== sentence.text) return false;
  let newCount = 0;
  for (const part of sentence.parts) {
    if (PUNCT.test(part) || /^\d+$/.test(part)) continue;
    const w = wordMap.get(part);
    if (!w) return false;
    if (!allowUnknown && w.fsrsState === 'unknown') return false;
    if (w.fsrsState === 'new') newCount++;
  }
  if (newCount > 1) return false;
  if (!sentence.parts.includes(currentWord.hanzi)) return false;
  return true;
}
function findSentenceForWord(word, words, sentences, allowUnknown = false) {
  const map = new Map(words.map(w => [w.hanzi, w]));
  for (const s of sentences) if (canShowSentence(s, word, map, allowUnknown)) return s;
  return null;
}

// ====== 9. ЛИМИТЫ ======
async function getDailyStats() {
  const today = getTodayDate();
  const lastActive = await getSetting('lastActiveDate', null);
  const newToday = await getSetting('newToday', 0);
  const reviewToday = await getSetting('reviewToday', 0);
  const dayCount = await getSetting('dayCount', 0);
  if (lastActive && daysBetween(lastActive, today) >= 2) {
    await setSetting('newToday', 0);
    await setSetting('reviewToday', 0);
    return { newToday: 0, reviewToday: 0, dayCount, lastActive: today };
  }
  return { newToday, reviewToday, dayCount, lastActive };
}
async function updateDailyStats(type) {
  const stats = await getDailyStats();
  if (type === 'new') await setSetting('newToday', stats.newToday + 1);
  else if (type === 'review') await setSetting('reviewToday', stats.reviewToday + 1);
  await setSetting('lastActiveDate', getTodayDate());
}
async function getDailyLimit() {
  const custom = await getSetting('newLimit', null);
  if (custom !== null) return custom;
  const stats = await getDailyStats();
  const day = stats.dayCount + 1;
  if (day === 1) return 2;
  if (day === 2) return 3;
  return 4;
}
function checkBrake(reviewCount) {
  if (reviewCount > 60) return { brake: true, message: 'Вы сделали более 60 повторений. Рекомендуется остановиться.' };
  if (reviewCount > 40) return { brake: false, message: 'Вы сделали более 40 повторений. Подумайте об отдыхе.' };
  return { brake: false, message: null };
}

// ====== 10. СОСТОЯНИЕ УРОКА ======
let lessonQueue = [], lessonIndex = 0, lessonMode = 'normal';

async function buildQueue(mode = 'normal') {
  lessonMode = mode;
  const words = await getAll('words');
  const today = getTodayDate();
  const stats = await getDailyStats();
  const limit = await getDailyLimit();
  
  if (mode === 'five-minutes') {
    lessonQueue = words.filter(w => w.fsrsState !== 'known' && (w.nextReview || '') <= today).slice(0, 40);
  } else {
    const news = words.filter(w => w.fsrsState === 'new' || w.fsrsState === 'unknown').slice(0, Math.max(0, limit - stats.newToday));
    const due = words.filter(w => w.fsrsState !== 'known' && w.fsrsState !== 'new' && (w.nextReview || '') <= today);
    lessonQueue = [...news, ...due].slice(0, 40);
  }
  
  if (lessonQueue.length === 0) {
    lessonQueue = words.filter(w => w.fsrsState !== 'known').slice(0, 10);
    if (lessonQueue.length === 0) lessonQueue = words.slice(0, 10);
  }
  lessonIndex = 0;
}

// ====== 11. РЕЗЕРВНАЯ КОПИЯ ======
async function exportBackup() {
  const words = await getAll('words');
  const sentences = await getAll('sentences');
  const settings = await getAll('settings');
  const backup = { version: 1, date: new Date().toISOString(), words, sentences, settings };
  const json = JSON.stringify(backup, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `chinese-pwa-backup-${getTodayDate()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  alert('Резервная копия сохранена!');
}
async function importBackup(file) {
  const text = await file.text();
  const backup = JSON.parse(text);
  if (!backup.words || !backup.sentences) {
    alert('Неверный формат файла');
    return;
  }
  // Создаём резервную копию текущего состояния перед импортом
  await exportBackup();
  alert('Текущее состояние сохранено. Теперь импортируем...');
  for (const w of backup.words) await put('words', w);
  for (const s of backup.sentences) await put('sentences', s);
  for (const st of backup.settings) await put('settings', st);
  alert('Импорт завершён!');
  showScreen('today');
}

// ====== 12. ДОБАВИТЬ СВОЁ ПРЕДЛОЖЕНИЕ ======
function autoSplit(text, wordMap) {
  const parts = [];
  let i = 0;
  while (i < text.length) {
    let matched = false;
    for (let len = 5; len >= 1; len--) {
      const substr = text.substr(i, len);
      if (wordMap.has(substr)) {
        parts.push(substr);
        i += len;
        matched = true;
        break;
      }
    }
    if (!matched) {
      if (PUNCT.test(text[i])) {
        parts.push(text[i]);
        i++;
      } else {
        parts.push(text[i]);
        i++;
      }
    }
  }
  return parts;
}
async function addCustomSentence() {
  const text = prompt('Введите китайское предложение:');
  if (!text) return;
  const words = await getAll('words');
  const wordMap = new Map(words.map(w => [w.hanzi, w]));
  const parts = autoSplit(text, wordMap);
  const pinyin = prompt('Введите пиньинь:');
  if (!pinyin) return;
  const translation = prompt('Введите перевод:');
  if (!translation) return;
  const sentences = await getAll('sentences');
  const id = sentences.length > 0 ? Math.max(...sentences.map(s => s.id)) + 1 : 1;
  const sentence = { id, text, parts, pinyin, translation, source: 'Пользователь', verified: true, hidden: false };
  await put('sentences', sentence);
  alert('Предложение добавлено!');
}

// ====== 13. СОСТАВИТЬ С ИИ ======
async function composeWithAI(word) {
  const query = `Составь простое предложение на китайском (HSK1) со словом ${word.hanzi} (${word.pinyin}, ${word.translation}). Дай пиньинь и перевод на русский.`;
  try {
    await navigator.clipboard.writeText(query);
    alert('Запрос скопирован в буфер обмена! Откройте любой ИИ (ChatGPT, DeepSeek), вставьте запрос, получите предложение, затем вернитесь и нажмите "Добавить своё".');
  } catch (e) {
    alert('Не удалось скопировать. Вот запрос:\n\n' + query);
  }
}

// ====== 14. ЭКРАНЫ ======
function showScreen(name) {
  const app = document.getElementById('app');
  app.innerHTML = '';
  if (name === 'today') showToday(app);
  else if (name === 'words') showWords(app);
  else if (name === 'lesson') showLesson(app);
  else if (name === 'five-minutes') showFiveMinutes(app);
  else if (name === 'settings') showSettings(app);
  else if (name === 'materials') showMaterials(app);
  else if (name === 'about') showAbout(app);
  else if (name === 'word-detail') showWordDetail(app);
}

async function showToday(app) {
  const words = await getAll('words');
  const today = getTodayDate();
  const stats = await getDailyStats();
  const limit = await getDailyLimit();
  const newCount = words.filter(w => w.fsrsState === 'new' || w.fsrsState === 'unknown').length;
  const dueCount = words.filter(w => w.fsrsState !== 'known' && (w.nextReview || '') <= today).length;
  const knownCount = words.filter(w => w.fsrsState === 'known').length;
  const brake = checkBrake(stats.reviewToday);
  
  app.innerHTML = `
    <h2>Сегодня</h2>
    <div style="margin:16px 0;">
      <p><strong>Новых слов:</strong> ${newCount} (лимит сегодня: ${Math.max(0, limit - stats.newToday)})</p>
      <p><strong>На повторении сейчас:</strong> ${dueCount}</p>
      <p><strong>Знаю (known):</strong> ${knownCount}</p>
      <p style="font-size:12px;color:#888;">Повторений сегодня: ${stats.reviewToday}</p>
      ${brake.message ? `<p style="color:${brake.brake ? 'red' : 'orange'};">${brake.message}</p>` : ''}
    </div>
    <button onclick="startLesson()">Начать урок</button>
    <button onclick="startFiveMinutes()">5 минут</button>
    <button onclick="showScreen('words')">Мои слова</button>
    <button onclick="showScreen('materials')">Материалы</button>
    <button onclick="showScreen('settings')">Настройки</button>
    <button onclick="showScreen('about')">О приложении</button>`;
}

async function showWords(app) {
  const words = await getAll('words');
  let h = `<h2>Мои слова</h2><p>Всего: ${words.length}</p><div style="margin-top:16px;">`;
  words.forEach(w => {
    const color = w.fsrsState === 'known' ? '#28a745' : w.fsrsState === 'learning' ? '#fd7e14' : '#6c757d';
    h += `<div style="border:1px solid #ddd;padding:10px;margin:8px 0;border-radius:8px;cursor:pointer;" onclick="showWordDetailScreen(${w.id})">
      <div style="font-size:24px;font-weight:bold;">${w.hanzi}</div>
      <div style="color:#666;">${w.pinyin}</div>
      <div>${w.translation}</div>
      <div style="font-size:12px;color:${color};margin-top:4px;">Статус: ${w.fsrsState} · след.: ${w.nextReview}</div>
    </div>`;
  });
  h += `</div><button onclick="showScreen('today')">Назад</button>`;
  app.innerHTML = h;
}

async function showWordDetailScreen(wordId) {
  const words = await getAll('words');
  const word = words.find(w => w.id === wordId);
  if (!word) return;
  const app = document.getElementById('app');
  const color = word.fsrsState === 'known' ? '#28a745' : word.fsrsState === 'learning' ? '#fd7e14' : '#6c757d';
  app.innerHTML = `
    <h2>Карточка слова</h2>
    <div style="text-align:center;margin:24px 0;">
      <div style="font-size:64px;font-weight:bold;">${word.hanzi}</div>
      <div style="color:#666;font-size:24px;">${word.pinyin}</div>
      <div style="font-size:18px;margin-top:8px;">${word.translation}</div>
      <div style="font-size:14px;color:${color};margin-top:8px;">Статус: ${word.fsrsState}</div>
      <div style="font-size:12px;color:#999;margin-top:4px;">Повторений: ${word.reps || 0} · Пропусков: ${word.lapses || 0}</div>
      <div style="font-size:12px;color:#999;">Следующее повторение: ${word.nextReview}</div>
    </div>
    <div style="display:flex;gap:8px;margin:16px 0;flex-wrap:wrap;">
      <button style="flex:1;min-width:100px;background:#6f42c1;" onclick="speak('${word.hanzi}', 1.0)">🔊 Слушать</button>
      <button style="flex:1;min-width:100px;background:#6f42c1;" onclick="speak('${word.hanzi}', 0.5)">🐢 Медленно</button>
    </div>
    <button style="background:#6f42c1;width:100%;" onclick="showStrokes('${word.hanzi}', 'strokes-detail')">✍️ Показать черты</button>
    <div id="strokes-detail" style="text-align:center;margin:16px 0;"></div>
    <button style="background:#6f42c1;width:100%;" onclick="startRecording()">🎤 Записать голос</button>
    <button id="record-btn" style="background:#6f42c1;width:100%;display:none;" onclick="stopRecording()">⏹ Остановить</button>
    <audio id="recorded-audio" controls style="display:none;width:100%;margin:16px 0;"></audio>
    <button style="background:#2563eb;width:100%;" onclick="window.open('https://bkrs.info/s.php?m=ch&q=${encodeURIComponent(word.hanzi)}', '_blank')">🔗 Открыть в словаре</button>
    <button onclick="showScreen('words')">Назад</button>`;
}

async function showLesson(app) {
  if (!lessonQueue.length) await buildQueue('normal');
  if (lessonQueue.length === 0) { app.innerHTML = '<h2>Урок</h2><p>На сегодня всё повторено 🎉</p><button onclick="showScreen(\'today\')">Назад</button>'; return; }
  if (lessonIndex >= lessonQueue.length) { app.innerHTML = '<h2>Урок</h2><p>Подход завершён!</p><button onclick="showScreen(\'today\')">Назад</button>'; return; }

  const words = await getAll('words');
  const sentences = await getAll('sentences');
  const word = words.find(w => w.id === lessonQueue[lessonIndex].id);
  const sentence = findSentenceForWord(word, words, sentences);

  let h = `<h2>Урок <span style="font-size:14px;color:#888;">(${lessonIndex + 1}/${lessonQueue.length})</span></h2>`;
  h += `<div style="text-align:center;margin:24px 0;">
      <div style="font-size:48px;font-weight:bold;">${word.hanzi}</div>
      <div style="color:#666;font-size:20px;">${word.pinyin}</div>
      <div style="margin-top:8px;">${word.translation}</div>
      <div style="font-size:12px;color:#999;margin-top:4px;">статус: ${word.fsrsState} · ${word.source}</div>
    </div>`;

  h += `<div style="display:flex;gap:8px;margin:16px 0;flex-wrap:wrap;">
      <button style="flex:1;min-width:100px;background:#6f42c1;" onclick="speak('${word.hanzi}', 1.0)">🔊 Слушать</button>
      <button style="flex:1;min-width:100px;background:#6f42c1;" onclick="speak('${word.hanzi}', 0.5)">🐢 Медленно</button>
      <button style="flex:1;min-width:100px;background:#6f42c1;" onclick="showStrokes('${word.hanzi}', 'strokes-container')">✍️ Черты</button>
      <button id="record-btn" style="flex:1;min-width:100px;background:#6f42c1;" onclick="startRecording()">🎤 Записать</button>
    </div>`;
  
  h += `<div id="strokes-container" style="text-align:center;margin:16px 0;"></div>`;
  h += `<audio id="recorded-audio" controls style="display:none;width:100%;margin:16px 0;"></audio>`;

  if (sentence) {
    h += `<div style="background:#eef6ff;padding:14px;border-radius:8px;margin:16px 0;">
      <div style="font-size:13px;color:#2563eb;margin-bottom:8px;">Предложение из ваших слов:</div>
      <div style="font-size:22px;">`;
    sentence.parts.forEach(p => {
      h += p === word.hanzi ? `<span style="background:yellow;padding:2px 4px;border-radius:4px;">${p}</span>` : p;
    });
    h += `</div><div style="color:#666;margin-top:8px;">${sentence.pinyin}</div>
      <div style="margin-top:4px;">${sentence.translation}</div></div>`;
  } else {
    h += `<div style="background:#fff3cd;padding:14px;border-radius:8px;margin:16px 0;">
      <div>Пока нет предложения только из ваших слов</div>
      <button onclick="addCustomSentence()">Добавить своё</button>
      <button onclick="composeWithAI(${JSON.stringify(word).replace(/"/g, '&quot;')})">Составить с ИИ</button>
      <button onclick="showWithUnknown(${word.id})">Показать с незнакомыми</button>
    </div>`;
  }

  h += `<div style="margin-top:24px;">
      <button style="background:#dc3545;" onclick="doRate('again')">Снова</button>
      <button style="background:#fd7e14;" onclick="doRate('hard')">Трудно</button>
      <button style="background:#28a745;" onclick="doRate('good')">Хорошо</button>
      <button style="background:#17a2b8;" onclick="doRate('easy')">Легко</button>
      <button style="background:#6c757d;" onclick="markKnown()">Уже знаю</button>
      <button onclick="showScreen('today')">Назад</button>
    </div>`;
  app.innerHTML = h;
}

async function showWithUnknown(wordId) {
  const words = await getAll('words');
  const sentences = await getAll('sentences');
  const word = words.find(w => w.id === wordId);
  const sentence = findSentenceForWord(word, words, sentences, true);
  if (sentence) {
    alert(`Предложение: ${sentence.text}\nПиньинь: ${sentence.pinyin}\nПеревод: ${sentence.translation}\n\n(Незнакомые слова показаны серым)`);
  } else {
    alert('Даже с незнакомыми словами предложение не найдено.');
  }
}

async function showFiveMinutes(app) {
  if (!lessonQueue.length) await buildQueue('five-minutes');
  if (lessonQueue.length === 0) { app.innerHTML = '<h2>5 минут</h2><p>Нет срочных повторений 🎉</p><button onclick="showScreen(\'today\')">Назад</button>'; return; }
  if (lessonIndex >= lessonQueue.length) { app.innerHTML = '<h2>5 минут</h2><p>Быстрый прогон завершён!</p><button onclick="showScreen(\'today\')">Назад</button>'; return; }

  const words = await getAll('words');
  const word = words.find(w => w.id === lessonQueue[lessonIndex].id);

  let h = `<h2>5 минут <span style="font-size:14px;color:#888;">(${lessonIndex + 1}/${lessonQueue.length})</span></h2>`;
  h += `<div style="text-align:center;margin:24px 0;">
      <div style="font-size:48px;font-weight:bold;">${word.hanzi}</div>
      <div style="color:#666;font-size:20px;">${word.pinyin}</div>
      <div style="margin-top:8px;">${word.translation}</div>
    </div>`;
  h += `<div style="display:flex;gap:8px;margin:16px 0;flex-wrap:wrap;">
      <button style="flex:1;min-width:100px;background:#6f42c1;" onclick="speak('${word.hanzi}', 1.0)">🔊 Слушать</button>
      <button style="flex:1;min-width:100px;background:#6f42c1;" onclick="speak('${word.hanzi}', 0.5)">🐢 Медленно</button>
    </div>`;
  h += `<div style="margin-top:24px;">
      <button style="background:#dc3545;" onclick="doRate('again')">Снова</button>
      <button style="background:#fd7e14;" onclick="doRate('hard')">Трудно</button>
      <button style="background:#28a745;" onclick="doRate('good')">Хорошо</button>
      <button style="background:#17a2b8;" onclick="doRate('easy')">Легко</button>
      <button onclick="showScreen('today')">Назад</button>
    </div>`;
  app.innerHTML = h;
}

async function showMaterials(app) {
  const sentences = await getAll('sentences');
  let h = `<h2>Материалы</h2><p>Всего предложений: ${sentences.length}</p><div style="margin-top:16px;">`;
  sentences.forEach(s => {
    h += `<div style="border:1px solid #ddd;padding:10px;margin:8px 0;border-radius:8px;">
      <div style="font-size:18px;">${s.text}</div>
      <div style="color:#666;">${s.pinyin}</div>
      <div>${s.translation}</div>
      <div style="font-size:12px;color:#999;margin-top:4px;">Источник: ${s.source}</div>
    </div>`;
  });
  h += `</div><button onclick="addCustomSentence()">Добавить своё</button>`;
  h += `<button onclick="showScreen('today')">Назад</button>`;
  app.innerHTML = h;
}

async function showSettings(app) {
  const currentLimit = await getSetting('newLimit', null);
  app.innerHTML = `
    <h2>Настройки</h2>
    <div style="margin:16px 0;">
      <label style="display:block;margin-bottom:8px;"><strong>Лимит новых слов в день (0-5):</strong></label>
      <input type="number" id="newLimit" min="0" max="5" value="${currentLimit !== null ? currentLimit : ''}" style="width:100%;padding:10px;font-size:16px;" placeholder="Оставьте пустым для авто (2→3→4)">
      <button onclick="saveLimit()" style="margin-top:12px;">Сохранить</button>
      <button onclick="resetDay()" style="margin-top:12px;background:#fd7e14;">Сбросить счётчик дня</button>
    </div>
    <div style="margin:16px 0;">
      <button onclick="exportBackup()" style="background:#28a745;">💾 Сохранить резервную копию</button>
      <button onclick="document.getElementById('import-file').click()" style="background:#17a2b8;">📂 Восстановить из копии</button>
      <input type="file" id="import-file" accept=".json" style="display:none;" onchange="importBackup(this.files[0])">
    </div>
    <button onclick="showScreen('today')">Назад</button>`;
}
async function saveLimit() {
  const val = document.getElementById('newLimit').value;
  if (val === '') {
    await setSetting('newLimit', null);
    alert('Лимит сброшен на авто (2→3→4)');
  } else {
    const n = parseInt(val);
    if (n >= 0 && n <= 5) {
      await setSetting('newLimit', n);
      alert(`Лимит установлен: ${n}`);
    } else {
      alert('Введите число от 0 до 5');
    }
  }
  showScreen('settings');
}
async function resetDay() {
  await setSetting('newToday', 0);
  await setSetting('reviewToday', 0);
  alert('Счётчик дня сброшен. Теперь можно пройти новые слова.');
  showScreen('settings');
}

async function showAbout(app) {
  app.innerHTML = `
    <h2>О приложении</h2>
    <div style="margin:16px 0;">
      <p><strong>Китайский PWA</strong> — приложение для изучения путунхуа с умными повторениями (FSRS).</p>
      <p style="font-size:12px;color:#888;">Версия: 1.0</p>
    </div>
    <div style="margin:16px 0;">
      <h3>Используемые библиотеки:</h3>
      <p><strong>ts-fsrs</strong> — алгоритм FSRS для планирования повторений<br>
      Автор: ishiko · Лицензия: MIT<br>
      <a href="https://github.com/open-spaced-repetition/ts-fsrs" target="_blank">github.com/open-spaced-repetition/ts-fsrs</a></p>
      <p><strong>Hanzi Writer</strong> — анимация порядка написания иероглифов<br>
      Автор: Jonathan Chan · Лицензия: MIT<br>
      <a href="https://hanziwriter.org" target="_blank">hanziwriter.org</a></p>
    </div>
    <button onclick="showScreen('today')">Назад</button>`;
}

async function doRate(g) {
  const words = await getAll('words');
  const word = words.find(w => w.id === lessonQueue[lessonIndex].id);
  await applyGrade(word, g);
  await updateDailyStats(word.fsrsState === 'new' ? 'new' : 'review');
  lessonIndex++;
  if (lessonMode === 'five-minutes') showFiveMinutes(document.getElementById('app'));
  else showLesson(document.getElementById('app'));
}
async function markKnown() {
  const words = await getAll('words');
  const word = words.find(w => w.id === lessonQueue[lessonIndex].id);
  word.fsrsState = 'known';
  word.stability = 21;
  word.nextReview = addDays(getTodayDate(), 3 + Math.floor(Math.random() * 5));
  word.history = word.history || [];
  word.history.push({ date: new Date().toISOString(), rating: 'manual_known' });
  await put('words', word);
  await updateDailyStats('review');
  lessonIndex++;
  if (lessonMode === 'five-minutes') showFiveMinutes(document.getElementById('app'));
  else showLesson(document.getElementById('app'));
}
async function startLesson() { await buildQueue('normal'); showScreen('lesson'); }
async function startFiveMinutes() { await buildQueue('five-minutes'); showScreen('five-minutes'); }

// ====== 15. ИНИЦИАЛИЗАЦИЯ ======
async function seedIfEmpty() {
  const words = await getAll('words');
  if (words.length === 0) {
    for (const w of STARTER_WORDS) await put('words', w);
    for (const s of STARTER_SENTENCES) await put('sentences', s);
  }
}
async function initApp() {
  const statusMsg = document.getElementById('status-message');
  const errorMsg = document.getElementById('error-message');
  try {
    await initDB();
    await requestPersistentStorage();
    await initFSRS();
    await seedIfEmpty();
    const w = await getAll('words'), s = await getAll('sentences');
    statusMsg.textContent = `Готово! Слов: ${w.length}, Предложений: ${s.length}`;
    statusMsg.style.display = 'block';
    setTimeout(() => showScreen('today'), 800);
  } catch (e) {
    errorMsg.textContent = 'Ошибка: ' + e.message;
    errorMsg.style.display = 'block';
  }
}
document.addEventListener('DOMContentLoaded', initApp);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/chinese-pwa/sw.js')
      .then(r => console.log('SW:', r.scope)).catch(e => console.error('SW:', e));
  });
}
