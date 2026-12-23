// 1. Определение "сегодня" с учетом правила: день начинается в 04:00
function getTodayDate() {
  const now = new Date();
  // Вычитаем 4 часа, чтобы с 00:00 до 04:00 считался вчерашний день
  const adjustedDate = new Date(now.getTime() - 4 * 60 * 60 * 1000);
  return adjustedDate.toISOString().split('T')[0]; // формат YYYY-MM-DD
}

// 2. Базовая структура IndexedDB
const DB_NAME = 'ChinesePWA_DB';
const DB_VERSION = 1;

function initDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      // Хранилище для слов
      if (!db.objectStoreNames.contains('words')) {
        db.createObjectStore('words', { keyPath: 'id' });
      }
      // Хранилище для предложений
      if (!db.objectStoreNames.contains('sentences')) {
        db.createObjectStore('sentences', { keyPath: 'id' });
      }
      // Хранилище для настроек и состояния
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    };
  });
}

// 3. Запрос на постоянное хранилище (чтобы браузер не удалил данные при нехватке места)
async function requestPersistentStorage() {
  if (navigator.storage && navigator.storage.persist) {
    const isPersisted = await navigator.storage.persist();
    console.log('Постоянное хранилище запрошено:', isPersisted);
    return isPersisted;
  }
  return false;
}

// 4. Инициализация приложения
async function initApp() {
  const statusMsg = document.getElementById('status-message');
  const errorMsg = document.getElementById('error-message');

  try {
    // Инициализация БД
    const db = await initDB();
    console.log('IndexedDB успешно открыта. Сегодняшняя дата по правилам:', getTodayDate());

    // Запрос постоянного хранилища
    await requestPersistentStorage();

    statusMsg.textContent = 'Приложение готово! База данных создана, хранилище защищено.';
    statusMsg.style.display = 'block';
  } catch (error) {
    console.error('Ошибка инициализации:', error);
    errorMsg.textContent = 'Ошибка: ' + error.message;
    errorMsg.style.display = 'block';
  }
}

// Запуск при загрузке
document.addEventListener('DOMContentLoaded', initApp);

// 5. Регистрация Service Worker для офлайн-работы
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/chinese-pwa/sw.js')
      .then(reg => console.log('Service Worker зарегистрирован:', reg.scope))
      .catch(err => console.error('Ошибка регистрации SW:', err));
  });
}
