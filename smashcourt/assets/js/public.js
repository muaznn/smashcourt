/* =====================================================================
   SmashCourt – public booking page.
   ===================================================================== */
(function () {
  const { $, $$, api, icon, esc, num, dayLabel, isoDate, toast, confirmBox } = SC;
  $$('[data-icon]').forEach((e) => { e.outerHTML = icon(e.dataset.icon); });

  /* ---------- live court status (every 5 s) ---------- */
  const court = SC.court($('#pubCourt'));
  SC.poll(async () => {
    const st = await api('status.php', { redirect: false });
    const r = st.reading, d = st.device, b = st.booking;
    $('#pubCourtName').textContent = st.court.name;
    const now = new Date();
    $('#pubClock').innerHTML = `${icon('clock')}${SC.pad(now.getHours())}:${SC.pad(now.getMinutes())}`;
    const open = now.getHours() >= st.court.open_hour && now.getHours() < st.court.close_hour;
    let status, sub;
    if (b.now) { status = 'In use'; sub = `Booked until ${b.now.end}`; }
    else if (!open) { status = 'Closed'; sub = `Open daily ${SC.pad(st.court.open_hour)}:00 – ${SC.pad(st.court.close_hour)}:00`; }
    else { status = 'Available'; sub = b.next ? `Free until ${b.next.date === isoDate() ? b.next.start : 'closing'}` : 'Free for the rest of the day'; }
    $('#pubStatus').textContent = status;
    $('#pubStatus').dataset.state = status.toLowerCase().replace(' ', '-');
    $('#pubSub').textContent = sub;
    const live = d.online;
    court({ light: live && r.light_state, fan: live && r.fan_state, motion: live && r.motion, buzzer: 0, online: live, temp: r.temperature });
    $('#pubStats').innerHTML = [
      ['thermo', 'Temp', r.temperature === null ? '–' : `${num(r.temperature)}°C`],
      ['drop', 'Humidity', r.humidity === null ? '–' : `${num(r.humidity, 0)}%`],
      ['bulb', 'Lights', live ? (r.light_state ? 'On' : 'Off') : '–'],
      ['fan', 'Fan', live ? (r.fan_state ? 'On' : 'Off') : '–'],
    ].map(([ic, k, v]) => `<div><span class="ic">${icon(ic)}</span><b>${v}</b><span>${k}</span></div>`).join('');
    const pill = $('#pubPill');
    pill.classList.toggle('on', live); pill.classList.toggle('off', !live);
    $('#pubPillTxt').textContent = live ? 'Live' : 'Sensors offline';
  }, 5000);

  /* ---------- booking ---------- */
  let date = isoDate(), picked = null, slots = [];
  async function loadSlots() {
    const r = await api(`bookings.php?date=${date}`, { redirect: false });
    slots = r.slots;
    $('#pDays').innerHTML = r.days.map((d) => {
      const dt = new Date(d.date);
      return `<button class="day" data-d="${d.date}" aria-pressed="${d.date === date}"><div class="dw">${d.date === isoDate() ? 'Today' : SC.DAYS[dt.getDay()]}</div><div class="dn">${dt.getDate()}</div><div class="df">${d.free} free</div></button>`;
    }).join('');
    $('#pDayTitle').textContent = dayLabel(date);
    const anyFree = slots.some((s) => s.state === 'free');
    $('#pSlots').innerHTML = slots.map((s, i) => {
      const lbl = { free: 'Book', booked: 'Taken', live: 'In use', past: 'Closed', done: 'Played' }[s.state];
      return `<button class="slot ${s.state} ${picked === s.start ? 'selected' : ''}" data-i="${i}" ${s.state !== 'free' ? 'disabled' : ''} aria-label="${s.start} to ${s.end}, ${lbl}">
        <span class="st">${s.start}</span> <span class="se">– ${s.end}</span><span class="ss">${lbl}</span></button>`;
    }).join('') + (anyFree ? '' : '<p class="dim" style="grid-column:1/-1;margin:4px 0">No free slots on this day – try another date.</p>');
  }
  $('#pDays').addEventListener('click', (e) => {
    const b = e.target.closest('.day'); if (!b) return;
    date = b.dataset.d; picked = null; $('#pForm').hidden = true;
    loadSlots();
  });
  $('#pSlots').addEventListener('click', (e) => {
    const b = e.target.closest('.slot'); if (!b || b.disabled) return;
    const s = slots[+b.dataset.i];
    picked = s.start;
    $$('#pSlots .slot').forEach((x) => x.classList.toggle('selected', x === b));
    $('#pPicked').innerHTML = `${icon('calendar')}<div><b>${dayLabel(date)}</b><span>${s.start} – ${s.end} · Court 1</span></div>`;
    $('#pForm').hidden = false;
    $('#pMsg').textContent = '';
    $('#pName').focus({ preventScroll: true });
    $('#pForm').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  $('#pCancelPick').onclick = () => { picked = null; $('#pForm').hidden = true; $$('#pSlots .slot').forEach((x) => x.classList.remove('selected')); };

  $('#pForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#pSubmit');
    btn.disabled = true;
    try {
      const r = await api('bookings.php', { body: { action: 'create', name: $('#pName').value, phone: $('#pPhone').value, date, start: picked }, admin: false, redirect: false });
      const b = r.booking;
      $('#pForm').hidden = true;
      $('#pDone').hidden = false;
      $('#pDone').innerHTML = `
        <div class="done">
          <span class="done-ic">${icon('check')}</span>
          <h3 class="display">Booked!</h3>
          <p class="dim">${dayLabel(b.date)} · ${b.start}–${b.end}</p>
          <div class="code-big" aria-label="Booking code">${esc(b.code)}</div>
          <p class="muted" style="font-size:12.5px;margin:0 0 16px">Keep this code. With your phone number it lets you view or cancel the booking.</p>
          <div class="row" style="justify-content:center"><button class="btn" id="copyCode">${icon('copy')}Copy code</button><button class="btn primary" id="bookAgain">Book another</button></div>
        </div>`;
      $('#lkPhone').value = $('#pPhone').value; $('#lkCode').value = b.code;
      $('#copyCode').onclick = () => navigator.clipboard?.writeText(b.code).then(() => toast('Code copied.'), () => toast('Copy not allowed here – please write it down.', 'err'));
      $('#bookAgain').onclick = () => { $('#pDone').hidden = true; picked = null; loadSlots(); };
      loadSlots();
    } catch (err) {
      $('#pMsg').textContent = err.message;
      if (err.status === 409) loadSlots();
    }
    btn.disabled = false;
  });

  /* ---------- my booking ---------- */
  function showBooking(b) {
    const can = b.status === 'CONFIRMED' && new Date(`${b.date}T${b.start}`) > new Date();
    $('#lkResult').innerHTML = `
      <div class="pub-picked" style="margin-top:6px">${icon('calendar')}<div><b>${dayLabel(b.date)} · ${b.start}–${b.end}</b><span>${esc(b.name)} · <span class="mono">${esc(b.code)}</span></span></div>
      <span class="badge ${b.status === 'CONFIRMED' ? 'accent' : b.status === 'CANCELLED' ? 'critical' : ''}" style="margin-left:auto">${b.status}</span></div>
      ${can ? `<button class="btn danger small" id="lkCancel" style="margin-top:12px">${icon('x')}Cancel booking</button>` : ''}`;
    const c = $('#lkCancel');
    if (c) c.onclick = async () => {
      if (!(await confirmBox('Cancel this booking?', `${dayLabel(b.date)} · ${b.start}–${b.end}. The slot will be released for other players.`, 'Cancel booking', true))) return;
      try {
        const r = await api('bookings.php', { body: { action: 'cancel', phone: $('#lkPhone').value, code: $('#lkCode').value }, admin: false, redirect: false });
        toast('Booking cancelled.');
        showBooking(r.booking);
        loadSlots();
      } catch (err) { $('#lkMsg').textContent = err.message; }
    };
  }
  $('#lkForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#lkMsg').textContent = ''; $('#lkResult').innerHTML = '';
    try {
      const r = await api('bookings.php', { body: { action: 'lookup', phone: $('#lkPhone').value, code: $('#lkCode').value }, admin: false, redirect: false });
      showBooking(r.booking);
    } catch (err) { $('#lkMsg').textContent = err.message; }
  });

  loadSlots().catch((e) => toast(e.message, 'err'));
  setInterval(() => { if ($('#pForm').hidden && $('#pDone').hidden) loadSlots().catch(() => {}); }, 30000);
})();
