
let notes  = JSON.parse(localStorage.getItem('notes') || '[]');
let filter = 'all'; // all | active | done


const form       = document.getElementById('note-form');
const input      = document.getElementById('note-input');
const list       = document.getElementById('notes-list');
const empty      = document.getElementById('empty-state');
const toast      = document.getElementById('toast');
const statusDot  = document.getElementById('status-dot');
const statusText = document.getElementById('status-text');
const statTotal  = document.getElementById('stat-total');
const statDone   = document.getElementById('stat-done');
const statLeft   = document.getElementById('stat-left');


function save() {
  localStorage.setItem('notes', JSON.stringify(notes));
}

function formatDate(ts) {
  const d = new Date(ts);
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: 'short' });
}

function showToast(msg, duration = 2200) {
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), duration);
}


function render() {
  const filtered = notes.filter(n => {
    if (filter === 'active') return !n.done;
    if (filter === 'done')   return  n.done;
    return true;
  });

  list.innerHTML = '';

  if (filtered.length === 0) {
    empty.style.display = 'block';
  } else {
    empty.style.display = 'none';
    filtered.forEach(note => {
      const li = document.createElement('li');
      li.className = 'note-item' + (note.done ? ' done' : '');
      li.dataset.id = note.id;

      li.innerHTML = `
        <div class="note-check ${note.done ? 'checked' : ''}" data-action="toggle" title="Отметить выполненной"></div>
        <span class="note-text">${escapeHtml(note.text)}</span>
        <span class="note-date">${formatDate(note.ts)}</span>
        <button class="note-del" data-action="delete" title="Удалить">✕</button>
      `;

      list.appendChild(li);
    });
  }


  const doneCount = notes.filter(n => n.done).length;
  statTotal.textContent = notes.length;
  statDone.textContent  = doneCount;
  statLeft.textContent  = notes.length - doneCount;
}

function escapeHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

form.addEventListener('submit', e => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) return;

  notes.unshift({ id: Date.now(), text, done: false, ts: Date.now() });
  save();
  render();
  input.value = '';
  showToast('✦ Заметка добавлена');
});


list.addEventListener('click', e => {
  const action = e.target.dataset.action;
  if (!action) return;

  const li = e.target.closest('.note-item');
  const id = Number(li.dataset.id);
  const idx = notes.findIndex(n => n.id === id);
  if (idx === -1) return;

  if (action === 'toggle') {
    notes[idx].done = !notes[idx].done;
    save();
    render();
  }

  if (action === 'delete') {
    
    li.style.opacity = '0';
    li.style.transform = 'translateX(20px)';
    li.style.transition = 'opacity .25s, transform .25s';
    setTimeout(() => {
      notes.splice(idx, 1);
      save();
      render();
    }, 250);
    showToast('🗑 Заметка удалена');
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


function updateStatus() {
  if (navigator.onLine) {
    statusDot.className  = 'online';
    statusText.textContent = 'Онлайн — данные синхронизированы';
  } else {
    statusDot.className  = 'offline';
    statusText.textContent = 'Офлайн — работаем из кэша';
    showToast('📴 Офлайн-режим. Данные сохранены локально.');
  }
}

window.addEventListener('online',  updateStatus);
window.addEventListener('offline', updateStatus);
updateStatus();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      console.log('[SW] Зарегистрирован, scope:', reg.scope);
    } catch (err) {
      console.error('[SW] Ошибка регистрации:', err);
    }
  });
}

render();
