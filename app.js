/* ===================================================
   Account Tracker — app.js
   =================================================== */

// ── Storage ──────────────────────────────────────────
const STORAGE_KEY = 'accountTracker_v1';

function loadAccounts() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch { return []; }
}

function saveAccounts(arr) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(arr));
}

// ── State ─────────────────────────────────────────────
let accounts = loadAccounts();
let editingId = null;
let deleteId  = null;
let pickerHour = 0;
let pickerMin  = 0;

// ── DOM refs ──────────────────────────────────────────
const emptyState   = document.getElementById('empty-state');
const tableWrap    = document.getElementById('table-wrap');
const tbody        = document.getElementById('accounts-body');
const nextAlert    = document.getElementById('next-alert');
const nextAlertTxt = document.getElementById('next-alert-text');
const notifStatus  = document.getElementById('notif-status');
const notifLabel   = notifStatus.querySelector('.notif-label');

// Modal add/edit
const modalBackdrop = document.getElementById('modal-backdrop');
const modalTitle    = document.getElementById('modal-title');
const modalClose    = document.getElementById('modal-close');
const btnCancel     = document.getElementById('btn-cancel');
const btnSave       = document.getElementById('btn-save');
const inpName       = document.getElementById('inp-name');
const inpUrl        = document.getElementById('inp-url');
const inpTime       = document.getElementById('inp-time');
const inpNotes      = document.getElementById('inp-notes');
const hourDisplay   = document.getElementById('hour-display');
const minDisplay    = document.getElementById('min-display');

// Modal confirm
const confirmBackdrop = document.getElementById('confirm-backdrop');
const confirmClose    = document.getElementById('confirm-close');
const confirmCancel   = document.getElementById('confirm-cancel');
const confirmOk       = document.getElementById('confirm-ok');
const confirmName     = document.getElementById('confirm-name');

// ── Notifications ─────────────────────────────────────
function updateNotifBadge() {
  if (!('Notification' in window)) {
    notifStatus.className = 'notif-status notif-denied';
    notifLabel.textContent = 'No soportado';
    return;
  }
  const p = Notification.permission;
  if (p === 'granted') {
    notifStatus.className = 'notif-status notif-granted';
    notifLabel.textContent = 'Notif. activas';
  } else if (p === 'denied') {
    notifStatus.className = 'notif-status notif-denied';
    notifLabel.textContent = 'Notif. bloqueadas';
  } else {
    notifStatus.className = 'notif-status notif-unknown';
    notifLabel.textContent = 'Notificaciones';
  }
}

function requestNotifPermission() {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'default') {
    Notification.requestPermission().then(() => {
      updateNotifBadge();
      scheduleAll();
    });
  }
}

notifStatus.addEventListener('click', () => {
  if (Notification.permission !== 'granted') requestNotifPermission();
});

updateNotifBadge();

// ── Scheduling ────────────────────────────────────────
let timers = {};

function scheduleAll() {
  // Clear old timers
  Object.values(timers).forEach(clearTimeout);
  timers = {};

  if (Notification.permission !== 'granted') return;

  const now = new Date();

  accounts.forEach(acc => {
    const [h, m] = acc.time.split(':').map(Number);
    const target = new Date();
    target.setHours(h, m, 0, 0);
    if (target <= now) target.setDate(target.getDate() + 1); // next day

    const ms = target - now;
    timers[acc.id] = setTimeout(() => {
      new Notification('⏰ Account Tracker', {
        body: `${acc.name} se activa ahora (${acc.time})`,
        icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><text y="52" font-size="52">⏰</text></svg>',
        tag: acc.id,
        renotify: true
      });
      scheduleAll(); // reschedule for next day
    }, ms);
  });
}

// ── Next alert countdown ──────────────────────────────
function updateNextAlert() {
  if (accounts.length === 0) { nextAlert.style.display = 'none'; return; }

  const now = new Date();
  let minMs = Infinity;
  let minAcc = null;

  accounts.forEach(acc => {
    const [h, m] = acc.time.split(':').map(Number);
    const t = new Date();
    t.setHours(h, m, 0, 0);
    if (t <= now) t.setDate(t.getDate() + 1);
    const ms = t - now;
    if (ms < minMs) { minMs = ms; minAcc = acc; }
  });

  if (!minAcc) { nextAlert.style.display = 'none'; return; }

  nextAlert.style.display = 'flex';

  const totalSec = Math.floor(minMs / 1000);
  const h = Math.floor(totalSec / 3600);
  const min = Math.floor((totalSec % 3600) / 60);
  const sec = totalSec % 60;
  const pad = n => String(n).padStart(2, '0');
  const countdown = h > 0
    ? `${h}h ${pad(min)}min ${pad(sec)}s`
    : `${pad(min)}min ${pad(sec)}s`;

  nextAlertTxt.textContent = `Próxima alerta: ${minAcc.name} a las ${minAcc.time} (en ${countdown})`;
}

setInterval(updateNextAlert, 1000);

// ── Status label ──────────────────────────────────────
function getStatus(timeStr) {
  const now = new Date();
  const [h, m] = timeStr.split(':').map(Number);
  const target = new Date();
  target.setHours(h, m, 0, 0);

  const diffMs = target - now;
  const diffMin = diffMs / 60000;

  if (diffMs < 0) {
    return { cls: 'status-passed', icon: '✓', label: 'Ya pasó hoy' };
  } else if (diffMin <= 60) {
    return { cls: 'status-soon', icon: '⚡', label: 'Próxima' };
  } else {
    return { cls: 'status-later', icon: '·', label: 'Más tarde' };
  }
}

// ── Render ────────────────────────────────────────────
function render() {
  const hasAcc = accounts.length > 0;
  emptyState.style.display = hasAcc ? 'none' : 'block';
  tableWrap.style.display  = hasAcc ? 'block' : 'none';

  if (!hasAcc) { nextAlert.style.display = 'none'; return; }

  tbody.innerHTML = '';

  accounts.forEach((acc, idx) => {
    const st = getStatus(acc.time);
    const tr = document.createElement('tr');
    tr.dataset.id = acc.id;

    // Name cell
    let nameHtml;
    if (acc.url) {
      const safeUrl  = escHtml(acc.url);
      const safeName = escHtml(acc.name);
      nameHtml = `
        <div class="account-name-wrap">
          <a class="account-link" href="${safeUrl}" target="_blank" rel="noopener noreferrer">${safeName}</a>
          <span class="url-badge">🔗 enlace</span>
          ${acc.notes ? `<span class="account-notes">${escHtml(acc.notes)}</span>` : ''}
        </div>`;
    } else {
      nameHtml = `
        <div class="account-name-wrap">
          <span class="account-plain">${escHtml(acc.name)}</span>
          ${acc.notes ? `<span class="account-notes">${escHtml(acc.notes)}</span>` : ''}
        </div>`;
    }

    tr.innerHTML = `
      <td class="td-num">${idx + 1}</td>
      <td>${nameHtml}</td>
      <td class="td-time">
        <span class="time-pill" title="Pulsa para editar la hora" data-action="time" data-id="${acc.id}">
          <span class="time-pill-icon">⏰</span>${acc.time}
        </span>
      </td>
      <td>
        <span class="status-badge ${st.cls}">
          ${st.icon} ${st.label}
        </span>
      </td>
      <td class="td-actions">
        <div class="actions-wrap">
          <button class="btn btn-icon btn-icon-edit" title="Editar" data-action="edit" data-id="${acc.id}">✏️</button>
          <button class="btn btn-icon btn-icon-del" title="Eliminar" data-action="delete" data-id="${acc.id}">🗑️</button>
        </div>
      </td>`;
    tbody.appendChild(tr);
  });

  updateNextAlert();
  scheduleAll();
}

function escHtml(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
          .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

// ── Table click delegation ────────────────────────────
tbody.addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const id = btn.dataset.id;
  const action = btn.dataset.action;

  if (action === 'edit' || action === 'time') openEdit(id);
  if (action === 'delete') openConfirmDelete(id);
});

// ── Add/Edit modal ────────────────────────────────────
function openAdd() {
  editingId = null;
  modalTitle.textContent = 'Añadir cuenta';
  btnSave.textContent = 'Guardar';
  inpName.value  = '';
  inpUrl.value   = '';
  inpNotes.value = '';
  setPickerTime(0, 0);
  syncTimeInputFromPicker();
  openModal();
  setTimeout(() => inpName.focus(), 60);

  // Ask for notification permission on first add
  if (Notification.permission === 'default') requestNotifPermission();
}

function openEdit(id) {
  editingId = id;
  const acc = accounts.find(a => a.id === id);
  if (!acc) return;

  modalTitle.textContent = 'Editar cuenta';
  btnSave.textContent = 'Actualizar';
  inpName.value  = acc.name;
  inpUrl.value   = acc.url || '';
  inpNotes.value = acc.notes || '';

  const [h, m] = acc.time.split(':').map(Number);
  setPickerTime(h, m);
  syncTimeInputFromPicker();
  openModal();
  setTimeout(() => inpName.focus(), 60);
}

function openModal() {
  modalBackdrop.classList.add('open');
}

function closeModal() {
  modalBackdrop.classList.remove('open');
  editingId = null;
}

modalClose.addEventListener('click', closeModal);
btnCancel.addEventListener('click', closeModal);
modalBackdrop.addEventListener('click', e => { if (e.target === modalBackdrop) closeModal(); });

btnSave.addEventListener('click', saveAccount);

function saveAccount() {
  const name = inpName.value.trim();
  if (!name) { inpName.focus(); inpName.style.borderColor = 'var(--red)'; return; }
  inpName.style.borderColor = '';

  const url   = inpUrl.value.trim();
  const notes = inpNotes.value.trim();
  const time  = `${pad(pickerHour)}:${pad(pickerMin)}`;

  if (editingId) {
    const acc = accounts.find(a => a.id === editingId);
    if (acc) { acc.name = name; acc.url = url; acc.notes = notes; acc.time = time; }
  } else {
    accounts.push({ id: uid(), name, url, notes, time });
  }

  saveAccounts(accounts);
  render();
  closeModal();
}

// ── Confirm delete modal ──────────────────────────────
function openConfirmDelete(id) {
  deleteId = id;
  const acc = accounts.find(a => a.id === id);
  confirmName.textContent = acc ? acc.name : '(desconocida)';
  confirmBackdrop.classList.add('open');
}

function closeConfirm() {
  confirmBackdrop.classList.remove('open');
  deleteId = null;
}

confirmClose.addEventListener('click', closeConfirm);
confirmCancel.addEventListener('click', closeConfirm);
confirmBackdrop.addEventListener('click', e => { if (e.target === confirmBackdrop) closeConfirm(); });

confirmOk.addEventListener('click', () => {
  if (!deleteId) return;
  accounts = accounts.filter(a => a.id !== deleteId);
  saveAccounts(accounts);
  render();
  closeConfirm();
});

// ── Time picker ───────────────────────────────────────
function setPickerTime(h, m) {
  pickerHour = ((h % 24) + 24) % 24;
  pickerMin  = ((m % 60) + 60) % 60;
  hourDisplay.textContent = pad(pickerHour);
  minDisplay.textContent  = pad(pickerMin);
}

function syncTimeInputFromPicker() {
  inpTime.value = `${pad(pickerHour)}:${pad(pickerMin)}`;
}

function syncPickerFromTimeInput(val) {
  if (!val) return;
  const [h, m] = val.split(':').map(Number);
  if (!isNaN(h) && !isNaN(m)) setPickerTime(h, m);
}

document.getElementById('hour-up').addEventListener('click', () => {
  setPickerTime(pickerHour + 1, pickerMin);
  syncTimeInputFromPicker();
});
document.getElementById('hour-down').addEventListener('click', () => {
  setPickerTime(pickerHour - 1, pickerMin);
  syncTimeInputFromPicker();
});
document.getElementById('min-up').addEventListener('click', () => {
  setPickerTime(pickerHour, pickerMin + 1);
  syncTimeInputFromPicker();
});
document.getElementById('min-down').addEventListener('click', () => {
  setPickerTime(pickerHour, pickerMin - 1);
  syncTimeInputFromPicker();
});

inpTime.addEventListener('input', () => syncPickerFromTimeInput(inpTime.value));
inpTime.addEventListener('change', () => syncPickerFromTimeInput(inpTime.value));

// ── Keyboard shortcuts ────────────────────────────────
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeModal();
    closeConfirm();
  }
  if (e.key === 'Enter' && modalBackdrop.classList.contains('open')) {
    // Don't trigger on textarea
    if (document.activeElement.tagName !== 'TEXTAREA') saveAccount();
  }
});

// ── Add buttons ───────────────────────────────────────
document.getElementById('btn-add').addEventListener('click', openAdd);
document.getElementById('btn-add-empty').addEventListener('click', openAdd);

// ── Utils ─────────────────────────────────────────────
function pad(n) { return String(n).padStart(2, '0'); }
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ── Status badge auto-refresh every 30s ──────────────
setInterval(() => {
  if (accounts.length > 0) render();
}, 30000);

// ── Init ──────────────────────────────────────────────
render();
