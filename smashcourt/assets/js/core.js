/* =====================================================================
   SmashCourt – shared helpers (all pages). Exposes one global: SC
   ===================================================================== */
(function () {
  const base = document.querySelector('meta[name="sc-base"]')?.content || '.';
  const csrf = document.querySelector('meta[name="csrf-token"]')?.content || '';

  /* ---------- tiny DOM helpers ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- API ---------- */
  async function api(path, opts = {}) {
    const init = { headers: { Accept: 'application/json' }, credentials: 'same-origin' };
    if (opts.body !== undefined) {
      init.method = 'POST';
      init.headers['Content-Type'] = 'application/json';
      if (opts.admin !== false && csrf) init.headers['X-CSRF-Token'] = csrf;
      init.body = JSON.stringify(opts.body);
    }
    let res;
    try {
      res = await fetch(`${base}/api/${path}`, init);
    } catch (e) {
      throw new Error('Cannot reach the server. Is XAMPP (Apache) running?');
    }
    let data = null;
    try { data = await res.json(); } catch (e) { /* not JSON */ }
    if (res.status === 401 && opts.redirect !== false) { location.href = `${base}/admin/login.php`; }
    if (!res.ok || !data || data.ok === false) {
      const err = new Error(data?.error || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  /* ---------- formatting ---------- */
  const num = (v, dp = 1) => (v === null || v === undefined || Number.isNaN(+v) ? '–' : (+v).toFixed(dp));
  const pad = (n) => String(n).padStart(2, '0');
  const toDate = (s) => (s instanceof Date ? s : new Date(typeof s === 'number' ? s : String(s).replace(' ', 'T')));
  const time = (s) => { const d = toDate(s); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const timeSec = (s) => { const d = toDate(s); return `${time(d)}:${pad(d.getSeconds())}`; };
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dayLabel = (s) => { const d = toDate(s); return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
  const isoDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  function ago(sec) {
    if (sec === null || sec === undefined) return 'never';
    if (sec < 5) return 'just now';
    if (sec < 60) return `${Math.round(sec)} s ago`;
    if (sec < 3600) return `${Math.round(sec / 60)} min ago`;
    if (sec < 86400) return `${Math.round(sec / 3600)} h ago`;
    return `${Math.round(sec / 86400)} d ago`;
  }
  function relTime(s) { return ago((Date.now() - toDate(s).getTime()) / 1000); }
  function rm(v) { return v < 0.01 && v > 0 ? `RM ${(+v).toFixed(4)}` : `RM ${(+v).toFixed(2)}`; }
  function mins(m) { m = Math.round(m); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; }

  /* ---------- icons (24×24 line icons) ---------- */
  const P = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-6h4v6"/>',
    thermo: '<path d="M14 14.8V5a2 2 0 1 0-4 0v9.8a4 4 0 1 0 4 0Z"/><path d="M12 9v7"/>',
    drop: '<path d="M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11Z"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
    settings: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2.2"/><circle cx="10" cy="17" r="2.2"/>',
    bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 16l-4-4 4-4M6 12h10"/>',
    bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z"/>',
    fan: '<circle cx="12" cy="12" r="1.6"/><path d="M12 10.4c0-3 1-6.4 3.6-6.4 2.4 0 2.4 3.6-.6 5.2M13.6 12c3 0 6.4 1 6.4 3.6 0 2.4-3.6 2.4-5.2-.6M12 13.6c0 3-1 6.4-3.6 6.4-2.4 0-2.4-3.6.6-5.2M10.4 12c-3 0-6.4-1-6.4-3.6 0-2.4 3.6-2.4 5.2.6"/>',
    motion: '<circle cx="13" cy="4.5" r="1.8"/><path d="m9 21 2.5-6 2.5 2.5V21M8 11l3-3.5 3 1.5 2.5 3M11 8l-1.5 5.5"/>',
    wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.2" r=".9"/>',
    wifiOff: '<path d="M3 3l18 18M8.5 16a5 5 0 0 1 7 0M5.5 12.5a9.4 9.4 0 0 1 3.3-2M2.5 9a14 14 0 0 1 4-2.6M14 7.2a14 14 0 0 1 7.5 1.8"/><circle cx="12" cy="19.2" r=".9"/>',
    alert: '<path d="M12 4 2.8 19.5h18.4L12 4Z"/><path d="M12 10v4.5M12 17.2v.3"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.8 2.8L16.2 9.6"/>',
    plug: '<path d="M9 3v5M15 3v5M6.5 8h11v3a5.5 5.5 0 0 1-11 0V8ZM12 16.5V21"/>',
    chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9.5 9.5h5v5h-5zM9 2.5V6M15 2.5V6M9 18v3.5M15 18v3.5M2.5 9H6M2.5 15H6M18 9h3.5M18 15h3.5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    download: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
    play: '<path d="M7 4.5v15l12-7.5-12-7.5Z"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    sparkle: '<path d="M12 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7Z"/><path d="M19 15.5c.3 1.5 1 2.2 2.5 2.5-1.5.3-2.2 1-2.5 2.5-.3-1.5-1-2.2-2.5-2.5 1.5-.3 2.2-1 2.5-2.5Z"/>',
    trend: '<path d="M3 17 9.5 10.5l4 4L21 7"/><path d="M15 7h6v6"/>',
    leaf: '<path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15"/><path d="M5 19c3-4 6-6.5 9.5-8.5"/>',
    shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6L12 3Z"/>',
    speaker: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
    copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 8.5V6a2.5 2.5 0 0 0-2.5-2.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
    hand: '<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10.5v-6a1.5 1.5 0 0 1 3 0v6M14 10.5V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7 6.5 6.5 0 0 1-5.3-2.8L2.5 15a1.5 1.5 0 0 1 2.4-1.8L8 16"/>',
    cube: '<path d="M12 2.8 20 7.3v9.4l-8 4.5-8-4.5V7.3l8-4.5Z"/><path d="M4 7.3l8 4.5 8-4.5M12 11.8v9.4"/>',
    court: '<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M4 12h16M12 3v18M4 7.5h16M4 16.5h16"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4"/>',
  };
  function icon(name, extra = '') {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${P[name] || ''}</svg>`;
  }

  /* ---------- event metadata (icon + severity + label) ---------- */
  const EVENTS = {
    LIGHT_ON: ['bulb', 'good', 'Light ON'],
    LIGHT_OFF: ['bulb', '', 'Light OFF'],
    FAN_ON: ['fan', 'good', 'Fan ON'],
    FAN_OFF: ['fan', '', 'Fan OFF'],
    HEAT_WARNING: ['thermo', 'critical', 'Heat warning'],
    LIGHT_FAULT: ['plug', 'critical', 'Light fault'],
    UNBOOKED_PRESENCE: ['motion', 'warning', 'Unbooked presence'],
    CURRENT_ANOMALY: ['trend', 'warning', 'Current anomaly'],
    OVERRIDE: ['settings', '', 'Admin override'],
    ALERT_ACK: ['checkCircle', 'good', 'Alert acknowledged'],
    DEVICE_OFFLINE: ['wifiOff', 'warning', 'Device offline'],
    DEVICE_ONLINE: ['wifi', 'good', 'Device online'],
    PRE_COOL: ['sparkle', 'good', 'Pre-cool (prediction)'],
  };
  const eventMeta = (t) => EVENTS[t] || ['list', '', t];

  /* ---------- toasts ---------- */
  function toast(msg, kind = 'ok') {
    let box = $('.toasts');
    if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('role', 'status'); document.body.append(box); }
    const t = document.createElement('div');
    t.className = `toast ${kind}`;
    t.innerHTML = `${icon(kind === 'ok' ? 'checkCircle' : 'alert')}<span>${esc(msg)}</span>`;
    box.append(t);
    setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, kind === 'ok' ? 2600 : 4200);
  }

  /* ---------- confirm dialog ---------- */
  function confirmBox(title, text, okLabel = 'Confirm', danger = false) {
    return new Promise((resolve) => {
      const back = document.createElement('div');
      back.className = 'modal-back';
      back.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="cfm-t">
        <h3 id="cfm-t">${esc(title)}</h3><p class="dim" style="margin:8px 0 20px">${esc(text)}</p>
        <div class="row" style="justify-content:flex-end"><button class="btn" data-v="0">Cancel</button>
        <button class="btn ${danger ? 'danger' : 'primary'}" data-v="1">${esc(okLabel)}</button></div></div>`;
      const done = (v) => { back.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
      const onKey = (e) => { if (e.key === 'Escape') done(false); };
      back.addEventListener('click', (e) => { if (e.target === back) done(false); const b = e.target.closest('[data-v]'); if (b) done(b.dataset.v === '1'); });
      document.addEventListener('keydown', onKey);
      document.body.append(back);
      back.querySelector('[data-v="1"]').focus();
    });
  }

  /* ---------- polling that pauses when the tab is hidden ---------- */
  function poll(fn, ms) {
    let timer = null, stopped = false;
    const run = async () => {
      if (stopped) return;
      try { await fn(); } catch (e) { console.warn(e); }
      if (!stopped) timer = setTimeout(run, document.hidden ? ms * 4 : ms);
    };
    run();
    return { stop() { stopped = true; clearTimeout(timer); }, now() { clearTimeout(timer); run(); } };
  }

  window.SC = { base, csrf, $, $$, esc, api, num, pad, time, timeSec, dayLabel, isoDate, ago, relTime, rm, mins, toDate, DAYS, MONTHS, icon, eventMeta, toast, confirmBox, poll };
})();
