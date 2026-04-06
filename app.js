// ─── Подключение к WebSocket-серверу ──────────────────────────────────────────
let socket = null;

try {
  socket = io('http://localhost:3001');

  socket.on('connect', () => {
    console.log('[WS] Подключён к серверу, id:', socket.id);
  });

  socket.on('disconnect', () => {
    console.log('[WS] Отключён от сервера');
  });

  socket.on('taskAdded', (task) => {
    console.log('[WS] Задача от другого клиента:', task);
    showWsNotification(`Новая задача: ${task.text}`);
  });

} catch (e) {
  console.warn('[WS] Socket.IO недоступен:', e.message);
}

// ─── DOM-элементы ─────────────────────────────────────────────────────────────
const contentDiv = document.getElementById('app-content');
const homeBtn    = document.getElementById('home-btn');
const aboutBtn   = document.getElementById('about-btn');
const toast      = document.getElementById('toast');
const statusDot  = document.getElementById('status-dot');
const statusText = document.getElementById('status-text');

function setActiveButton(pageId) {
  document.querySelectorAll('.tab-nav').forEach(btn => btn.classList.remove('active'));
  document.querySelector(`[data-page="${pageId}"]`).classList.add('active');
}

async function loadContent(page) {
  try {
    const response = await fetch(`/content/${page}.html`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const html = await response.text();
    contentDiv.innerHTML = html;
    if (page === 'home') initNotes();
  } catch (err) {
    contentDiv.innerHTML = `
      <div style="text-align:center;padding:48px 20px;color:#999;">
        <div style="font-size:2rem;margin-bottom:10px;">📡</div>
        <p>Ошибка загрузки страницы.<br>Проверьте соединение.</p>
      </div>`;
    console.error('[App] Ошибка загрузки контента:', err);
  }
}

homeBtn.addEventListener('click', () => { setActiveButton('home');  loadContent('home'); });
aboutBtn.addEventListener('click', () => { setActiveButton('about'); loadContent('about'); });
loadContent('home');

// ─── WebSocket всплывающее уведомление ────────────────────────────────────────

function showWsNotification(message) {
  const el = document.createElement('div');
  el.className = 'ws-notification';
  el.textContent = message;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('ws-notification--visible'));
  setTimeout(() => {
    el.classList.remove('ws-notification--visible');
    setTimeout(() => el.remove(), 300);
  }, 3000);
}

// ─── Push-уведомления ─────────────────────────────────────────────────────────
// Публичный VAPID-ключ — должен совпадать с ключом в server.js
const VAPID_PUBLIC_KEY = 'BLIdJ5uXjQu5742wDQg9c4ZiN2RZXA5WWsZvxpTxVArMZrJia7DO7SbYKwxU1St2OTKimd_sDQaqlp0wrSDACAI';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64  = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const output  = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    output[i] = rawData.charCodeAt(i);
  }
  return output;
}

async function subscribeToPush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
    });
    await fetch('http://localhost:3001/subscribe', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(subscription)
    });
    console.log('[Push] Подписка успешно отправлена на сервер');
  } catch (err) {
    console.error('[Push] Ошибка подписки:', err);
  }
}

async function unsubscribeFromPush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    if (subscription) {
      await subscription.unsubscribe();
      await fetch('http://localhost:3001/unsubscribe', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ endpoint: subscription.endpoint })
      });
      console.log('[Push] Отписка выполнена');
    }
  } catch (err) {
    console.error('[Push] Ошибка отписки:', err);
  }
}

// ─── Инициализация заметок ────────────────────────────────────────────────────

function initNotes() {
  let notes  = JSON.parse(localStorage.getItem('notes') || '[]');
  let filter = 'all';

  const form         = document.getElementById('note-form');
  const input        = document.getElementById('note-input');
  const reminderForm = document.getElementById('reminder-form');
  const reminderText = document.getElementById('reminder-text');
  const reminderTime = document.getElementById('reminder-time');
  const list         = document.getElementById('notes-list');
  const empty        = document.getElementById('empty-state');
  const statTotal    = document.getElementById('stat-total');
  const statDone     = document.getElementById('stat-done');
  const statLeft     = document.getElementById('stat-left');

  function save() { localStorage.setItem('notes', JSON.stringify(notes)); }

  function formatDate(ts) {
    return new Date(ts).toLocaleDateString('ru-RU', { day: '2-digit', month: 'short' });
  }

  function escapeHtml(str) {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function render() {
    const filtered = notes.filter(n => {
      if (filter === 'active') return !n.done;
      if (filter === 'done')   return  n.done;
      return true;
    });

    list.innerHTML = '';
    empty.style.display = filtered.length === 0 ? 'block' : 'none';

    filtered.forEach(note => {
      const li = document.createElement('li');
      li.className = 'note-item' + (note.done ? ' done' : '');
      li.dataset.id = note.id;

      let reminderInfo = '';
      if (note.reminder) {
        const date = new Date(note.reminder);
        reminderInfo = `<br><small>⏰ Напоминание: ${date.toLocaleString()}</small>`;
      }

      li.innerHTML = `
        <div class="note-check ${note.done ? 'checked' : ''}" data-action="toggle" title="Отметить выполненной"></div>
        <span class="note-text">${escapeHtml(note.text)}${reminderInfo}</span>
        <span class="note-date">${formatDate(note.ts)}</span>
        <button class="note-del" data-action="delete" title="Удалить">x</button>
      `;
      list.appendChild(li);
    });

    const doneCount = notes.filter(n => n.done).length;
    statTotal.textContent = notes.length;
    statDone.textContent  = doneCount;
    statLeft.textContent  = notes.length - doneCount;
  }

  function addNote(text, reminderTimestamp = null) {
    const note = { id: Date.now(), text, done: false, ts: Date.now(), reminder: reminderTimestamp };
    notes.unshift(note);
    save();
    render();

    if (reminderTimestamp) {
      if (socket && socket.connected) {
        socket.emit('newReminder', {
          id: note.id,
          text: text,
          reminderTime: reminderTimestamp
        });
      }
    } else {
      if (socket && socket.connected) {
        socket.emit('newTask', { text, timestamp: note.id });
      }
    }
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    addNote(text);
    input.value = '';
    showToast('Заметка добавлена');
  });

  reminderForm.addEventListener('submit', e => {
    e.preventDefault();
    const text     = reminderText.value.trim();
    const datetime = reminderTime.value;
    if (!text || !datetime) return;
    const timestamp = new Date(datetime).getTime();
    if (timestamp <= Date.now()) {
      alert('Дата напоминания должна быть в будущем');
      return;
    }
    addNote(text, timestamp);
    reminderText.value = '';
    reminderTime.value = '';
    showToast('Заметка с напоминанием добавлена');
  });

  list.addEventListener('click', e => {
    const action = e.target.dataset.action;
    if (!action) return;
    const li  = e.target.closest('.note-item');
    const id  = Number(li.dataset.id);
    const idx = notes.findIndex(n => n.id === id);
    if (idx === -1) return;

    if (action === 'toggle') {
      notes[idx].done = !notes[idx].done;
      save();
      render();
    }
    if (action === 'delete') {
      li.style.opacity    = '0';
      li.style.transform  = 'translateX(20px)';
      li.style.transition = 'opacity .25s, transform .25s';
      setTimeout(() => { notes.splice(idx, 1); save(); render(); }, 250);
      showToast('Заметка удалена');
    }
  });

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      filter = btn.dataset.filter;
      render();
    });
  });

  render();
}

// ─── Toast-уведомления ────────────────────────────────────────────────────────

function showToast(msg, duration = 2200) {
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), duration);
}

// ─── Статус сети ──────────────────────────────────────────────────────────────

function updateStatus() {
  if (navigator.onLine) {
    statusDot.className    = 'online';
    statusText.textContent = 'Онлайн — данные синхронизированы';
  } else {
    statusDot.className    = 'offline';
    statusText.textContent = 'Офлайн — работаем из кэша';
    showToast('Офлайн-режим. Данные сохранены локально.');
  }
}

window.addEventListener('online',  updateStatus);
window.addEventListener('offline', updateStatus);
updateStatus();

// ─── Регистрация Service Worker + управление push-кнопками ───────────────────

if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      console.log('[SW] Зарегистрирован, scope:', reg.scope);

      const enableBtn  = document.getElementById('enable-push');
      const disableBtn = document.getElementById('disable-push');

      if (enableBtn && disableBtn) {
        const existing = await reg.pushManager.getSubscription();
        if (existing) {
          enableBtn.style.display  = 'none';
          disableBtn.style.display = 'inline-block';
        }

        enableBtn.addEventListener('click', async () => {
          if (Notification.permission === 'denied') {
            alert('Уведомления запрещены. Разрешите их в настройках браузера.');
            return;
          }
          if (Notification.permission === 'default') {
            const permission = await Notification.requestPermission();
            if (permission !== 'granted') {
              alert('Необходимо разрешить уведомления.');
              return;
            }
          }
          await subscribeToPush();
          enableBtn.style.display  = 'none';
          disableBtn.style.display = 'inline-block';
          showToast('Push-уведомления включены');
        });

        disableBtn.addEventListener('click', async () => {
          await unsubscribeFromPush();
          disableBtn.style.display = 'none';
          enableBtn.style.display  = 'inline-block';
          showToast('Push-уведомления отключены');
        });
      }

    } catch (err) {
      console.error('[SW] Ошибка регистрации:', err);
    }
  });
}