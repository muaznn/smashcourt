/* =====================================================================
   SmashCourt – admin dashboard logic.
   Polls api/status.php every 3 s for the live view; each tab loads its
   own history from api/history.php, api/bookings.php or api/events.php.
   ===================================================================== */
(function () {
  const { $, $$, api, icon, esc, num, time, dayLabel, isoDate, ago, relTime, rm, mins, toast, confirmBox } = SC;
  // Colours come from the active theme's CSS tokens (Night Court or Daylight).
  const cssVar = (name, el = document.documentElement) => getComputedStyle(el).getPropertyValue(name).trim();
  const C = {
    temp: cssVar('--s-temp'), hum: cssVar('--s-hum'), power: cssVar('--s-power'), accent: cssVar('--accent'),
    good: '#0ca30c', warning: '#fab219', serious: '#ec835a', critical: '#d03b3b', muted: cssVar('--muted'),
  };

  $$('[data-icon]').forEach((e) => { e.outerHTML = icon(e.dataset.icon); });

  let st = null;                 // latest status
  let view = null;
  const loaders = {};            // per-tab loader functions
  const timers = {};

  /* =================================================================
     Router (hash → tab)
     ================================================================= */
  function route() {
    const tab = (location.hash || '#overview').slice(1).split('?')[0];
    const target = $(`[data-view="${tab}"]`) ? tab : 'overview';
    if (target === view) return;
    view = target;
    $$('[data-view]').forEach((s) => { s.hidden = s.dataset.view !== target; });
    $$('[data-tab]').forEach((a) => { if (a.dataset.tab === target) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    Object.values(timers).forEach((t) => t.stop && t.stop());
    window.scrollTo({ top: 0 });
    if (loaders[target]) loaders[target]();
  }
  window.addEventListener('hashchange', route);
  $('[data-goto-alerts]').addEventListener('click', () => { pendingEventFilter = 'HEAT_WARNING,LIGHT_FAULT,UNBOOKED_PRESENCE,CURRENT_ANOMALY,DEVICE_OFFLINE'; });

  /* =================================================================
     Live status (every 3 s, all tabs)
     ================================================================= */
  const court = SC.court($('#courtStage'));
  let lastAlertCount = null;     // null = first load, don't toast old alerts

  const statusPoll = SC.poll(async () => {
    st = await api('status.php');
    SC.lastStatus = st;                                                   // the 3D Court page reads this
    window.dispatchEvent(new CustomEvent('sc:status', { detail: st }));
    renderTop();
    if (view === 'overview') renderOv();
    if (view === 'settings') renderSettingsLive();
  }, 3000);

  function renderTop() {
    const d = st.device;
    const pill = $('#linkPill');
    pill.classList.toggle('on', d.online);
    pill.classList.toggle('off', !d.online);
    const sim = d.source === 'sim' ? ' <span class="src">SIM</span>' : '';
    $('#linkTxt').innerHTML = d.online
      ? `Online<span class="txt-long"> · ${ago(d.age_s)}</span>${sim}`
      : (d.last_seen ? `Offline<span class="txt-long"> · ${ago(d.age_s)}</span>` : 'No device yet');
    const n = st.alerts.reduce((a, x) => a + x.count, 0);
    const dot = $('#alertDot');
    dot.hidden = n === 0;
    dot.textContent = n > 9 ? '9+' : n;
    if (n > lastAlertCount && lastAlertCount !== null) {
      const crit = st.alerts.find((a) => a.severity === 'critical');
      if (crit) toast(`${SC.eventMeta(crit.type)[2]}: ${crit.description}`, 'err');
    }
    lastAlertCount = n;
  }

  /* =================================================================
     OVERVIEW
     ================================================================= */
  const DAY = !!$('.dayview');   // Daylight theme renders the per-device card layout
  const segLight = $('#segLight'), segFan = $('#segFan');
  [[segLight, 'light'], [segFan, 'fan']].filter(([seg]) => seg).forEach(([seg, target]) => {
    seg.addEventListener('click', async (e) => {
      const b = e.target.closest('button[data-mode]');
      if (!b || b.getAttribute('aria-pressed') === 'true') return;
      setSeg(seg, b.dataset.mode);   // move the slider straight away; the next poll confirms it
      seg.classList.add('busy');
      try {
        await api('control.php', { body: { action: 'mode', target, mode: b.dataset.mode } });
        toast(`${target === 'light' ? 'Light' : 'Fan'} set to ${b.dataset.mode}. The court follows on its next sync.`);
      } catch (err) { toast(err.message, 'err'); }
      statusPoll.now();
      seg.classList.remove('busy');
    });
  });

  // ✓ on one alert row (Centre Court) – acknowledge just that alert type
  $('#alerts').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-ack]'); if (!b) return;
    b.disabled = true; b.closest('.alert').classList.add('leaving');
    try {
      const r = await api('control.php', { body: { action: 'ack', type: b.dataset.ack } });
      toast(r.silenced ? 'Alert done – buzzer silenced.' : 'Alert done.');
      statusPoll.now();
    } catch (err) { b.disabled = false; b.closest('.alert').classList.remove('leaving'); toast(err.message, 'err'); }
  });
  $('#ackBtn').addEventListener('click', async () => {
    try {
      const r = await api('control.php', { body: { action: 'ack' } });
      toast(CRT ? 'All alerts done – buzzer silenced.' : `${r.acknowledged} alert(s) acknowledged – buzzer silenced.`);
      lastAlertCount = 0;
      statusPoll.now();
    } catch (err) { toast(err.message, 'err'); }
  });

  function setSeg(seg, mode) { $$('button', seg).forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode ? 'true' : 'false')); }

  function lightReason() {
    const r = st.reading, m = st.modes.light;
    if (!st.device.online) return 'device offline';
    if (m === 'ON') return 'forced ON';
    if (m === 'OFF') return 'forced OFF';
    if (r.light_state) return 'booked + motion';
    if (!st.booking.now) return 'no booking now';
    return 'waiting for motion';
  }
  function fanReason() {
    const r = st.reading, m = st.modes.fan, s = st.settings;
    if (!st.device.online) return 'device offline';
    if (m !== 'AUTO') return `forced ${m}`;
    if (r.precool) return 'pre-cool';
    return r.fan_state ? `≥ ${num(s.temp_fan_on, 1)} °C` : `below ${num(s.temp_fan_on, 1)} °C`;
  }

  /** When the controller is offline its last relay/motion states are stale, so show them as off. */
  function liveState() {
    const r = st.reading;
    if (st.device.online) return r;
    return { ...r, light_state: 0, fan_state: 0, motion: 0, buzzer: 0, precool: 0, current_a: 0, power_w: 0 };
  }

  function renderOverview() {
    const r = liveState(), s = st.settings, d = st.device;
    $('#courtName').textContent = st.court.name;
    court({ light: r.light_state, fan: r.fan_state, motion: r.motion, buzzer: r.buzzer, online: d.online, temp: st.reading.temperature });
    setSeg(segLight, st.modes.light);
    setSeg(segFan, st.modes.fan);
    $('#lightWhy').textContent = lightReason();
    $('#fanWhy').textContent = fanReason();

    // chips
    const bn = st.booking.now, bx = st.booking.next;
    let chips = '';
    chips += bn
      ? `<span class="chip solid">${icon('calendar')}Booked ${bn.start}–${bn.end}</span>`
      : `<span class="chip">${icon('calendar')}${bx ? `Next ${bx.date === isoDate() ? '' : dayLabel(bx.date).split(',')[0] + ' '}${bx.start}` : 'No upcoming bookings'}</span>`;
    if (!d.online) chips += `<span class="badge warning">${icon('wifiOff')}Controller offline</span>`;
    else chips += r.motion ? `<span class="chip accent">${icon('motion')}Players detected</span>` : `<span class="chip">${icon('motion')}Court empty</span>`;
    if (r.buzzer) chips += `<span class="badge critical">${icon('speaker')}BUZZER</span>`;
    $('#heroChips').innerHTML = chips;

    renderFlow();

    // details
    const raw = st.reading;
    const det = [
      ['thermo', 'Temperature', raw.temperature === null ? '–' : `${num(raw.temperature)} °C`, raw.fan_state],
      ['drop', 'Humidity', raw.humidity === null ? '–' : `${num(raw.humidity, 0)} %`, false],
      ['motion', 'Motion (PIR)', raw.motion ? 'Detected' : 'None', raw.motion],
      ['bolt', 'Light current', `${num(raw.current_a, 2)} A`, raw.light_state],
      ['bulb', 'Light power', `${num(raw.power_w, 1)} W`, raw.light_state],
      ['wifi', 'Controller', d.online ? (d.source === 'sim' ? 'Virtual UNO' : (d.ip || 'Online')) : 'Offline', d.online],
    ];
    $('#details').innerHTML = det.map(([ic, k, v, on]) => `<div class="d"><div><div class="k">${k}</div><div class="v">${esc(v)}</div></div><span class="ic ${on ? 'on' : ''}">${icon(ic)}</span></div>`).join('');
    $('#lastSync').innerHTML = `${icon('clock')}${d.last_seen ? `Last sync ${time(d.last_seen)}` : 'No data yet'}`;

    // health
    const h = st.health;
    $('#healthScore').textContent = h.score;
    const lab = $('#healthLabel');
    lab.className = `badge ${h.score >= 85 ? 'good' : h.score >= 70 ? 'accent' : h.score >= 50 ? 'warning' : 'critical'}`;
    lab.textContent = h.label;
    const parts = [
      { label: 'Climate', value: h.climate, color: C.temp, hint: 'temp & humidity comfort' },
      { label: 'Device', value: h.device, color: C.hum, hint: 'link & data uptime' },
      { label: 'Lighting', value: h.lighting, color: C.power, hint: 'faults & anomalies' },
    ];
    SC.charts.ring($('#healthRing'), { score: h.score, parts });
    $('#healthParts').innerHTML = parts.map((p) => `<li><span class="sw" style="background:${p.color}"></span><span>${p.label} <span class="muted" style="font-size:11px">· ${p.hint}</span></span><span class="val">${p.value}</span><span class="meter"><i style="width:${p.value}%;background:${p.color}"></i></span></li>`).join('');

    // alerts
    $('#ackBtn').hidden = st.alerts.length === 0;
    $('#alerts').innerHTML = st.alerts.length
      ? st.alerts.map((a) => {
        const [ic, , label] = SC.eventMeta(a.type);
        return `<div class="alert ${a.severity}"><span class="ai">${icon(ic)}</span><div><div class="row" style="gap:8px"><b>${label}</b>${a.count > 1 ? `<span class="badge">×${a.count}</span>` : ''}<span class="spacer"></span><time>${relTime(a.created_at)}</time></div><p>${esc(a.description)}</p></div></div>`;
      }).join('')
      : `<div class="empty">${icon('checkCircle')}All clear – no open alerts.</div>`;

    // today
    const t = st.today, p = st.prediction;
    const bookLine = bn
      ? `<b>Now:</b> ${bn.start}–${bn.end} · ${esc(st.booking.now_detail?.name || '')} <span class="mono muted">${esc(st.booking.now_detail?.code || '')}</span>`
      : bx ? `<b>Next:</b> ${bx.date === isoDate() ? 'today' : dayLabel(bx.date)} ${bx.start}–${bx.end} · ${esc(st.booking.next_detail?.name || '')}` : 'No upcoming bookings.';
    $('#todayBox').innerHTML = `
      <div class="row" style="gap:14px">
        <div><div class="big-num" style="font-size:30px">${st.booking.today_count}</div><div class="cap">Bookings today</div></div>
        <div><div class="big-num" style="font-size:30px">${t.saved_pct === null ? '–' : Math.round(t.saved_pct) + '<small>%</small>'}</div><div class="cap">Light energy saved</div></div>
      </div>
      <p style="margin:0;font-size:12.5px">${bookLine}</p>
      <p class="dim" style="margin:0;font-size:12.5px">${t.booked_min > 0 ? `Light ON ${Math.round(t.booked_light_min)} of ${Math.round(t.booked_min)} booked minutes → saved ${num(t.saved_wh, 1)} Wh.` : 'Energy saved appears once a booked slot has run today.'}</p>`;

    // energy foot
    $('#todayWh').innerHTML = `${num(t.wh, 1)}<small>Wh</small>`;
    $('#todayRm').textContent = rm(t.rm);

    // climate gauge
    SC.charts.gauge($('#tempGauge'), { value: r.temperature, min: 20, max: 40, label: 'Temperature gauge',
      marks: [{ v: s.temp_fan_on, label: 'FAN', color: C.hum }, { v: s.temp_warning, label: 'WARN', color: C.critical }] });
    $('#gaugeVal').textContent = r.temperature === null ? '–' : `${num(r.temperature)}°C`;
    $('#gaugeSub').textContent = `Humidity ${r.humidity === null ? '–' : num(r.humidity, 0) + ' %'}${p ? ` · 5 min → ${num(p.predicted)} °C` : ''}`;
    const cb = $('#climBadge');
    if (r.temperature === null) { cb.className = 'badge'; cb.textContent = 'No data'; }
    else if (r.temperature >= s.temp_warning) { cb.className = 'badge critical'; cb.innerHTML = `${icon('alert')}Too hot`; }
    else if (r.temperature >= s.temp_fan_on) { cb.className = 'badge warning'; cb.innerHTML = `${icon('fan')}Warm – fan`; }
    else { cb.className = 'badge good'; cb.innerHTML = `${icon('check')}Comfortable`; }
  }

  /* ----- energy flow wires ----- */
  let flowSpark = [];
  function renderFlow() {
    const r = liveState(), d = st.device;
    const states = { light: !!r.light_state, fan: !!r.fan_state, buzzer: !!r.buzzer, link: d.online };
    const vals = {
      light: r.light_state ? `${num(r.power_w, 1)} W · ${num(r.current_a, 2)} A` : `OFF · ${num(r.current_a, 2)} A`,
      fan: r.fan_state ? (r.precool ? 'ON · PRE-COOL' : 'ON') : 'OFF',
      buzzer: r.buzzer ? 'ALARM' : 'SILENT',
      link: d.online ? (d.source === 'sim' ? 'SIMULATED' : 'ONLINE') : 'OFFLINE',
    };
    const fault = r.light_state && r.current_a < st.settings.fault_current_ma / 1000;
    if (fault) vals.light = `FAULT · ${num(r.current_a, 2)} A`;
    states.lightFault = fault;
    $$('#ports .port').forEach((p) => {
      const k = p.dataset.port;
      const alarm = (k === 'buzzer' && states.buzzer) || (k === 'light' && fault);
      p.classList.toggle('on', states[k] && !alarm);
      p.classList.toggle('alarm', alarm);
      $('.p-val', p).textContent = vals[k];
    });
    $('#flowLoad').textContent = `${num(r.power_w, 1)} W`;
    $('#flowSource').classList.toggle('idle', !(r.light_state || r.fan_state));
    drawWires(states);
  }
  function drawWires(states) {
    const wrap = $('#flowWrap'), svg = $('#flowSvg');
    const W = wrap.clientWidth, H = wrap.clientHeight;
    const src = $('#flowSource');
    const sx = src.offsetLeft + src.offsetWidth, sy = src.offsetTop; // top:50% + translateY(-50%) → offsetTop is the visual centre
    const ports = $$('#ports .port');
    const px = $('#ports').offsetLeft - 10;
    let g = `<defs><linearGradient id="wireOn" x1="0" x2="1"><stop offset="0" stop-color="#c8f05a"/><stop offset="1" stop-color="#9fd13a" stop-opacity=".85"/></linearGradient></defs>`;
    const order = ['light', 'fan', 'buzzer', 'link'];
    ports.forEach((p, i) => {
      const k = order[i];
      const py = p.offsetTop + p.offsetHeight / 2;
      const spread = (i - 1.5) * 9;
      const y0 = sy + spread;
      const mid = sx + (px - sx) * 0.5;
      const path = `M${sx - 4},${y0} C${mid},${y0} ${mid},${py} ${px},${py}`;
      const on = states[k];
      const red = (k === 'buzzer' && on) || (k === 'light' && states.lightFault);
      g += `<path class="wire ${on ? 'on' : 'off'}" d="${path}" style="${red ? 'stroke:#d03b3b;filter:drop-shadow(0 0 8px rgba(208,59,59,.5))' : ''}${k !== 'light' && k !== 'fan' ? ';stroke-width:6' : ''}"/>`;
      g += `<path class="spark ${on ? 'on' : ''}" d="${path}"/>`;
    });
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = g;
  }
  if ($('#flowWrap')) new ResizeObserver(() => st && view === 'overview' && renderFlow()).observe($('#flowWrap'));

  async function loadSpark() {
    try {
      const h = await api('history.php?type=power&range=1h');
      flowSpark = h.points.map((p) => p[2]);
      SC.charts.spark($('#loadSpark'), { data: flowSpark, color: C.accent });
    } catch (e) { /* ignore */ }
  }
  /* =================================================================
     OVERVIEW – Daylight layout: one card per component, each with its own control
     ================================================================= */
  const setTgl = (b, on, disabled = false) => { if (!b) return; b.setAttribute('aria-checked', on ? 'true' : 'false'); b.disabled = disabled; };
  const pending = {};            // stepper values the admin is still adjusting
  let timeoutDirty = false;

  async function setMode(target, mode) {
    try {
      await api('control.php', { body: { action: 'mode', target, mode } });
      toast(`${target === 'light' ? 'Court light' : 'Fan'} → ${mode}${mode === 'AUTO' ? ' (sensors decide)' : ''}. The court follows on its next sync.`);
    } catch (err) { toast(err.message, 'err'); }
    statusPoll.now();
  }
  async function saveSetting(key, value, label) {
    try {
      await api('control.php', { body: { action: 'settings', [key]: value } });
      toast(label);
    } catch (err) { toast(err.message, 'err'); }
    delete pending[key];
    statusPoll.now();
  }

  function renderAlerts() {
    $('#ackBtn').hidden = st.alerts.length === 0;
    $('#alerts').innerHTML = st.alerts.length
      ? st.alerts.map((a) => {
        const [ic, , label] = SC.eventMeta(a.type);
        const tick = CRT ? `<button class="al-done" data-ack="${a.type}" title="Mark ${label} as done" aria-label="Mark ${label} as done">${icon('check')}</button>` : '';
        return `<div class="alert ${a.severity}${CRT ? ' has-tick' : ''}"><span class="ai">${icon(ic)}</span><div><div class="row" style="gap:8px"><b>${label}</b>${a.count > 1 ? `<span class="badge">×${a.count}</span>` : ''}<span class="spacer"></span><time>${relTime(a.created_at)}</time></div><p>${esc(a.description)}</p></div>${tick}</div>`;
      }).join('')
      : `<div class="empty">${icon('checkCircle')}All clear – no open alerts.</div>`;
  }

  function renderDay() {
    const r = liveState(), s = st.settings, d = st.device, m = st.modes, t = st.today, p = st.prediction;
    const on = d.online;
    $('#courtName').textContent = st.court.name;
    court({ light: r.light_state, fan: r.fan_state, motion: r.motion, buzzer: r.buzzer, online: on, temp: st.reading.temperature });

    const bn = st.booking.now, bx = st.booking.next;
    $('#dBookChip').innerHTML = `${icon('calendar')}${bn ? `Booked ${bn.start}–${bn.end}` : bx ? `Next ${bx.date === isoDate() ? '' : SC.DAYS[new Date(bx.date).getDay()] + ' '}${bx.start}` : 'No bookings'}`;

    // switches show the real relay state; Auto chips show the mode
    $$('.tgl[data-ctl="light"]').forEach((b) => setTgl(b, r.light_state));
    $$('.tgl[data-ctl="fan"]').forEach((b) => setTgl(b, r.fan_state));
    setTgl($('.tgl[data-ctl="sim"]'), s.simulator_enabled);
    setTgl($('.tgl[data-ctl="buzzer"]'), r.buzzer, !r.buzzer);
    $$('[data-auto]').forEach((b) => b.setAttribute('aria-pressed', m[b.dataset.auto] === 'AUTO' ? 'true' : 'false'));
    const how = (mode) => (mode === 'AUTO' ? 'auto' : 'manual');
    $('#fpLight').textContent = on ? `${r.light_state ? 'On' : 'Off'} · ${how(m.light)}` : 'offline';
    $('#fpFan').textContent = on ? `${r.fan_state ? 'On' : 'Off'} · ${how(m.fan)}` : 'offline';
    $('#fpMotion').textContent = on ? (r.motion ? 'Detected' : 'Court empty') : 'offline';
    $('#fpMotionDot').classList.toggle('on', on && !!r.motion);

    // activity today (share of the day so far)
    const now = new Date();
    const elapsed = Math.max(1, now.getHours() * 60 + now.getMinutes());   // today's figures count from midnight
    const pct = (v) => Math.max(0, Math.min(100, Math.round((100 * v) / elapsed)));
    const acts = [['Light on', pct(t.light_on_min), 'var(--accent)'], ['Fan on', pct(t.fan_on_min), 'var(--s-temp)'], ['Booked', pct(t.booked_min), 'var(--forest)']];
    $('#actBars').innerHTML = acts.map(([k, v, c]) => `<div class="act" style="flex:${Math.max(v, 24)}"><i style="background:${c}"></i><span>${k} · ${v}%</span></div>`).join('');

    // court light
    const fault = r.light_state && r.current_a < s.fault_current_ma / 1000;
    $('#dLightWhy').textContent = lightReason();
    $('#dLightW').textContent = r.light_state ? `${num(r.power_w, 1)} W` : 'Off';
    $('#dLightSub').textContent = fault ? `fault – only ${num(r.current_a, 2)} A` : `${num(r.current_a, 2)} A · ${mins(t.light_on_min)} today`;
    $('#dLightBar').style.width = `${Math.min(100, (r.power_w / 7.2) * 100)}%`;
    $('#artLamp').classList.toggle('on', !!r.light_state && !fault);
    $('#artLamp').classList.toggle('fault', !!fault);

    // fan
    $('#dFanWhy').textContent = fanReason();
    if (pending.temp_fan_on === undefined) $('#dFanTF').textContent = `${num(s.temp_fan_on, 1)} °C`;
    const tNow = st.reading.temperature;
    $('#dFanBar').style.width = `${tNow === null ? 0 : Math.max(0, Math.min(100, ((tNow - 20) / (s.temp_fan_on - 20)) * 100))}%`;
    $('#artFan').classList.toggle('on', !!r.fan_state);

    // climate (DHT22)
    SC.charts.gauge($('#tempGauge'), { value: tNow, min: 20, max: 40, label: 'Temperature gauge',
      marks: [{ v: s.temp_fan_on, label: 'FAN', color: C.hum }, { v: s.temp_warning, label: 'WARN', color: C.critical }] });
    $('#gaugeVal').textContent = tNow === null ? '–' : `${num(tNow)}°C`;
    $('#dHum').textContent = `Humidity ${st.reading.humidity === null ? '–' : num(st.reading.humidity, 0) + ' %'}`;
    $('#dPred').textContent = p ? `5 min → ${num(p.predicted)} °C` : 'Forecast –';
    $('#climNote').textContent = tNow === null ? 'No reading yet' : tNow >= s.temp_warning ? 'Too hot – heat warning' : tNow >= s.temp_fan_on ? 'Warm – fan cooling the hall' : 'Comfortable for play';

    // motion sensor
    $('#artPir').classList.toggle('on', on && !!r.motion);
    $('#dPirState').textContent = !on ? 'Sensor offline' : r.motion ? 'Players detected' : 'Court empty';
    $('#dPirSub').textContent = `${t.unbooked} unbooked visit(s) today`;
    if (!timeoutDirty) $('#dTimeout').value = s.no_motion_timeout_s;
    $('#dTimeoutVal').textContent = `${$('#dTimeout').value} s`;

    // buzzer
    $('#artBuzzer').classList.toggle('on', !!r.buzzer);
    const heatOpen = st.alerts.some((a) => a.type === 'HEAT_WARNING'), faultOpen = st.alerts.some((a) => a.type === 'LIGHT_FAULT');
    $('#dBuzHeat').textContent = `Heat ≥ ${num(s.temp_warning, 1)} °C`;
    $('#dBuzHeat').classList.toggle('chip-alert', heatOpen);
    $('#dBuzFault').classList.toggle('chip-alert', faultOpen);
    if (pending.temp_warning === undefined) $('#dBuzTW').textContent = `${num(s.temp_warning, 1)} °C`;

    // controller
    $('#dSimTxt').textContent = on ? (d.source === 'sim' ? 'Virtual UNO' : 'Real device') : 'Offline';
    $('.art-board').classList.toggle('on', on);
    $('#dCtrlStats').innerHTML = [
      [on ? 'wifi' : 'wifiOff', on ? 'Online' : 'Offline', 'Wi-Fi link'],
      ['clock', d.last_seen ? ago(d.age_s) : 'never', 'last sync'],
      ['shield', `${st.health.device}%`, 'link quality'],
    ].map(([ic, v, k]) => `<div class="stat-pill"><span class="sp-ic">${icon(ic)}</span><div><b>${v}</b><span>${k}</span></div></div>`).join('');

    // health
    const h = st.health;
    $('#healthScore').textContent = `${h.score}%`;
    $('#healthLabel').innerHTML = `${icon(h.score >= 70 ? 'shield' : 'alert')}${h.label}`;
    SC.charts.ring($('#healthRing'), { score: h.score, parts: [
      { label: 'Climate', value: h.climate, color: C.temp }, { label: 'Device', value: h.device, color: C.hum }, { label: 'Lighting', value: h.lighting, color: C.power }] });
    const names = st.booking.today || [];
    const tints = ['#0e3b16', '#eb6834', '#2a78d6', '#7a4fd6', '#c2410c'];
    $('#dAvatars').innerHTML = names.slice(0, 4).map((b, i) => `<span class="av" style="background:${tints[i % tints.length]}" title="${esc(b.name)} · ${b.start}">${esc(b.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase())}</span>`).join('')
      + `<a class="av add" href="#bookings" aria-label="Bookings">${icon('calendar')}</a>`;
    $('#dBookCount').textContent = `${names.length} booking(s) today${bx ? ` · next ${bx.start}` : ''}`;

    renderFlow();
    renderAlerts();
    $('#todayWh').innerHTML = `${num(t.wh, 1)}<small>Wh</small>`;
    $('#todayRm').textContent = rm(t.rm);
  }

  if (DAY) {
    // every device card owns its control
    document.querySelector('.dayview').addEventListener('click', async (e) => {
      const tg = e.target.closest('.tgl');
      if (tg && !tg.disabled) {
        const isOn = tg.getAttribute('aria-checked') === 'true';
        const ctl = tg.dataset.ctl;
        if (ctl === 'light' || ctl === 'fan') { $$(`.tgl[data-ctl="${ctl}"]`).forEach((b) => setTgl(b, !isOn)); return setMode(ctl, isOn ? 'OFF' : 'ON'); }
        if (ctl === 'buzzer' && isOn) return $('#ackBtn').click();
        if (ctl === 'sim') {
          setTgl(tg, !isOn);
          try { await api('control.php', { body: { action: 'simulator', enabled: !isOn } }); toast(!isOn ? 'Virtual UNO allowed.' : 'Virtual UNO blocked – only the real device can sync.'); }
          catch (err) { toast(err.message, 'err'); }
          return statusPoll.now();
        }
      }
      const au = e.target.closest('[data-auto]');
      if (au && au.getAttribute('aria-pressed') !== 'true') return setMode(au.dataset.auto, 'AUTO');
      const sb = e.target.closest('.stepper button');
      if (sb) {
        const box = sb.closest('.stepper'), key = box.dataset.setting, step = +box.dataset.step;
        const cur = pending[key] ?? st.settings[key];
        const next = Math.max(+box.dataset.min, Math.min(+box.dataset.max, Math.round((cur + step * +sb.dataset.d) * 10) / 10));
        pending[key] = next;
        $('b', box).textContent = `${num(next, 1)} °C`;
        clearTimeout(box._t);
        box._t = setTimeout(() => saveSetting(key, next, key === 'temp_fan_on' ? `Fan now starts at ${num(next, 1)} °C.` : `Buzzer now sounds at ${num(next, 1)} °C.`), 700);
      }
    });
    $('#dTimeout').addEventListener('input', (e) => { timeoutDirty = true; $('#dTimeoutVal').textContent = `${e.target.value} s`; });
    $('#dTimeout').addEventListener('change', async (e) => { await saveSetting('no_motion_timeout_s', +e.target.value, `Light now turns off after ${e.target.value} s with no motion.`); timeoutDirty = false; });
    const row = $('#devRow');
    const pageBy = (dir) => row.scrollBy({ left: dir * (row.querySelector('.dev-card').offsetWidth + 14), behavior: 'smooth' });
    $('#devPrev').addEventListener('click', () => pageBy(-1));
    $('#devNext').addEventListener('click', () => pageBy(1));
  }

  /* =================================================================
     OVERVIEW – Simplified layout: one big court, controls sit on the court
     ================================================================= */
  function renderSimple() {
    const r = liveState(), s = st.settings, d = st.device, m = st.modes, t = st.today;
    const on = d.online, raw = st.reading;
    $('#courtName').textContent = st.court.name;
    court({ light: r.light_state, fan: r.fan_state, motion: r.motion, buzzer: r.buzzer, online: on, temp: raw.temperature });

    const bn = st.booking.now, bx = st.booking.next;
    const bc = $('#sBookChip');
    bc.className = `chip${bn ? ' accent' : ''}`;
    bc.innerHTML = `${icon('calendar')}${bn ? `Booked ${bn.start}–${bn.end}` : bx ? `Next ${bx.date === isoDate() ? '' : SC.DAYS[new Date(bx.date).getDay()] + ' '}${bx.start}` : 'No bookings'}`;

    // light + fan: slider shows the mode, the line under the name shows what the relay is doing and why
    setSeg(segLight, m.light);
    setSeg(segFan, m.fan);
    const fault = r.light_state && r.current_a < s.fault_current_ma / 1000;
    $('#sLight').textContent = !on ? 'offline' : fault ? `Fault · ${num(r.current_a, 2)} A` : r.light_state ? `On · ${num(r.power_w, 1)} W` : `Off · ${lightReason()}`;
    $('#sFan').textContent = !on ? 'offline' : `${r.fan_state ? 'On' : 'Off'} · ${fanReason()}`;
    $('[data-pod="light"]').classList.toggle('is-on', on && !!r.light_state && !fault);
    $('[data-pod="light"]').classList.toggle('is-alarm', !!fault);
    $('[data-pod="fan"]').classList.toggle('is-on', on && !!r.fan_state);

    // sensors
    $('#sPir').textContent = !on ? 'offline' : r.motion ? 'Detected' : 'Court empty';
    $('#sPirDot').classList.toggle('on', on && !!r.motion);
    $('[data-pod="pir"]').classList.toggle('is-on', on && !!r.motion);
    const tNow = raw.temperature;
    $('#sTemp').textContent = tNow === null ? '– °C' : `${num(tNow)} °C`;
    $('#sHum').textContent = `Humidity ${raw.humidity === null ? '–' : num(raw.humidity, 0) + ' %'}`;
    const dht = $('[data-pod="dht"]');
    dht.classList.toggle('is-alarm', tNow !== null && tNow >= s.temp_warning);
    dht.classList.toggle('is-warm', tNow !== null && tNow >= s.temp_fan_on && tNow < s.temp_warning);

    // buzzer
    $('#sBuz').textContent = r.buzzer ? 'Alarm sounding' : `Silent · sounds at ${num(s.temp_warning, 1)} °C`;
    $('[data-pod="buzzer"]').classList.toggle('is-alarm', !!r.buzzer);
    $('#sSilence').hidden = !r.buzzer && st.alerts.length === 0;

    // activity today (share of the day so far)
    const now = new Date();
    const elapsed = Math.max(1, now.getHours() * 60 + now.getMinutes());
    const pct = (v) => Math.max(0, Math.min(100, Math.round((100 * v) / elapsed)));
    const acts = [['Light on', pct(t.light_on_min), 'var(--accent)'], ['Fan on', pct(t.fan_on_min), 'var(--s-temp)'], ['Booked', pct(t.booked_min), 'var(--forest)']];
    $('#actBars').innerHTML = acts.map(([k, v, c]) => `<div class="act" style="flex:${Math.max(v, 24)}"><i style="background:${c}"></i><span>${k} · ${v}%</span></div>`).join('');

    // at a glance
    const h = st.health;
    $('#healthScore').textContent = h.score;
    $('#healthLabel').innerHTML = `${icon(h.score >= 70 ? 'shield' : 'alert')}${h.label}`;
    SC.charts.ring($('#healthRing'), { score: h.score, parts: [
      { label: 'Climate', value: h.climate, color: C.temp }, { label: 'Device', value: h.device, color: C.hum }, { label: 'Lighting', value: h.lighting, color: C.power }] });
    const p = st.prediction;
    $('#sGlance').innerHTML = [
      ['Bookings today', `${st.booking.today_count}`],
      ['Light energy', `${num(t.wh, 1)} Wh · ${rm(t.rm)}`],
      ['Energy saved', t.saved_pct === null ? '–' : `${Math.round(t.saved_pct)} %`],
      ['In 5 minutes', p ? `${num(p.predicted)} °C` : '–'],
      ['Controller', on ? (d.source === 'sim' ? 'Virtual UNO' : 'Online') : 'Offline'],
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');

    renderAlerts();
  }

  /* =================================================================
     OVERVIEW – Centre Court layout: court + booker, energy flow, devices, activity
     ================================================================= */
  function renderCourtUi() {
    const r = liveState(), s = st.settings, d = st.device, t = st.today, raw = st.reading, p = st.prediction;
    const on = d.online;
    $('#courtName').textContent = st.court.name;
    court({ light: r.light_state, fan: r.fan_state, motion: r.motion, buzzer: r.buzzer, online: on, temp: raw.temperature });

    // who is on court (above the drawing)
    const bn = st.booking.now, bx = st.booking.next;
    $('#cBooker').classList.toggle('live', !!bn);
    if (bn) {
      $('#cBookerK').textContent = 'Booked now by';
      $('#cBookerName').textContent = st.booking.now_detail?.name || 'Booked';
      $('#cBookerTime').innerHTML = `${icon('clock')}${bn.start}–${bn.end}`;
    } else {
      $('#cBookerK').textContent = 'Court free';
      $('#cBookerName').textContent = bx ? `Next: ${st.booking.next_detail?.name || 'booking'}` : 'No upcoming bookings';
      $('#cBookerTime').innerHTML = bx ? `${icon('calendar')}${bx.date === isoDate() ? 'Today' : SC.DAYS[new Date(bx.date).getDay()]} ${bx.start}` : `${icon('calendar')}–`;
    }
    let chips = '';
    if (!on) chips += `<span class="badge warning">${icon('wifiOff')}Controller offline</span>`;
    else chips += r.motion ? `<span class="chip accent">${icon('motion')}Players detected</span>` : `<span class="chip">${icon('motion')}Court empty</span>`;
    if (raw.temperature !== null) chips += `<span class="chip">${icon('thermo')}${num(raw.temperature)} °C</span>`;
    if (r.buzzer) chips += `<span class="badge critical">${icon('speaker')}Buzzer</span>`;
    $('#cChips').innerHTML = chips;

    // devices
    const tile = (k) => $(`[data-tile="${k}"]`);
    const fault = r.light_state && r.current_a < s.fault_current_ma / 1000;
    setSeg(segLight, st.modes.light);
    setSeg(segFan, st.modes.fan);
    $('#cLightVal').textContent = !on ? 'Offline' : fault ? 'Fault' : r.light_state ? `${num(r.power_w, 1)} W` : 'Off';
    $('#cLightSub').textContent = fault ? `only ${num(r.current_a, 2)} A flowing` : `${lightReason()} · ${mins(t.light_on_min)} today`;
    tile('light').classList.toggle('is-on', on && !!r.light_state && !fault);
    tile('light').classList.toggle('is-alarm', !!fault);
    $('#cFanVal').textContent = !on ? 'Offline' : r.fan_state ? (r.precool ? 'Pre-cool' : 'On') : 'Off';
    $('#cFanSub').textContent = `${fanReason()} · ${mins(t.fan_on_min)} today`;
    tile('fan').classList.toggle('is-on', on && !!r.fan_state);
    $('#cBuzVal').textContent = r.buzzer ? 'Alarm' : 'Silent';
    $('#cBuzSub').textContent = `Sounds at ${num(s.temp_warning, 1)} °C or on a light fault`;
    tile('buzzer').classList.toggle('is-alarm', !!r.buzzer);
    $('#cSilence').disabled = !r.buzzer && st.alerts.length === 0;
    const tNow = raw.temperature;
    $('#cTempVal').textContent = tNow === null ? '–' : `${num(tNow)} °C`;
    $('#cTempSub').textContent = `Humidity ${raw.humidity === null ? '–' : num(raw.humidity, 0) + ' %'}${p ? ` · 5 min → ${num(p.predicted)} °C` : ''}`;
    $('#cTempBar').style.width = `${tNow === null ? 0 : Math.max(0, Math.min(100, ((tNow - 20) / (s.temp_warning - 20)) * 100))}%`;
    tile('dht').classList.toggle('is-alarm', tNow !== null && tNow >= s.temp_warning);
    tile('dht').classList.toggle('is-warm', tNow !== null && tNow >= s.temp_fan_on && tNow < s.temp_warning);
    $('#cPirVal').textContent = !on ? 'Offline' : r.motion ? 'Players' : 'Empty';
    $('#cPirSub').textContent = `${t.unbooked} unbooked visit(s) today`;
    $('#cPirDot').classList.toggle('on', on && !!r.motion);
    $('#cPirNote').textContent = `Light off after ${s.no_motion_timeout_s} s with no motion`;
    tile('pir').classList.toggle('is-on', on && !!r.motion);

    // today's summary
    const now = !on ? 'Controller offline' : r.motion && r.light_state ? 'Game on – light ON' : r.motion ? 'Players on court' : bn ? 'Booked – waiting for players' : 'Court idle';
    $('#cSummary').innerHTML = [
      [now, 'Right now'],
      [`${st.booking.today_count}`, 'Bookings today'],
      [mins(t.light_on_min), 'Light on today'],
      [`${num(t.wh, 1)} Wh`, `Energy · ${rm(t.rm)}`],
      [t.saved_pct === null ? '–' : `${Math.round(t.saved_pct)} %`, 'Light energy saved'],
    ].map(([v, k]) => `<div><b>${esc(v)}</b><span>${k}</span></div>`).join('');

    renderFlow();
    renderAlerts();
    $('#todayWh').innerHTML = `${num(t.wh, 1)}<small>Wh</small>`;
    $('#todayRm').textContent = rm(t.rm);
  }

  let feedTop = null;   // newest event id already shown
  async function loadFeed() {
    const r = await api('events.php?limit=12');
    const evs = r.events;
    $('#cFeed').innerHTML = evs.length ? evs.map((e) => {
      const [ic, sev, label] = SC.eventMeta(e.event_type);
      const fresh = feedTop !== null && +e.id > feedTop;
      return `<li class="${sev}${fresh ? ' fresh' : ''}"><time title="${esc(e.created_at)}">${e.created_at.slice(0, 10) === isoDate() ? e.created_at.slice(11, 16) : e.created_at.slice(5, 10).replace('-', '/')}</time><span class="fi">${icon(ic)}</span><div><b>${label}</b><p>${esc(e.description)}</p></div></li>`;
    }).join('') : '<li class="empty">Nothing has happened at the court yet.</li>';
    if (evs.length) feedTop = Math.max(feedTop ?? 0, ...evs.map((e) => +e.id));
  }

  const SIMPLE = !!$('.simview');
  const CRT = !!$('.cview');
  function renderOv() { (CRT ? renderCourtUi : SIMPLE ? renderSimple : DAY ? renderDay : renderOverview)(); }
  if (SIMPLE) $('#sSilence').addEventListener('click', () => $('#ackBtn').click());
  if (CRT) $('#cSilence').addEventListener('click', () => $('#ackBtn').click());

  const chWeek = DAY || SIMPLE ? SC.charts.line($('#chWeek')) : null;   // Centre Court has no power card
  async function loadWeek() {
    if (!chWeek) return;
    const r = await api('history.php?type=daily&days=7');
    const pts = r.days.map((x) => [new Date(`${x.date}T12:00`).getTime(), x.wh]);
    const col = cssVar('--s-power', $('#chWeek'));
    chWeek({ series: [{ name: 'Light energy', color: col, unit: 'Wh', dp: 1, data: pts }], smooth: true, area: true, areaOpacity: 0.55, zero: true,
      markers: [{ x: pts[pts.length - 1][0], y: pts[pts.length - 1][1], color: col, label: 'Today' }], label: 'Light energy per day, last 7 days' });
  }

  loaders.overview = () => {
    if (st) renderOv();
    loadSpark();
    loadWeek().catch(() => {});
    timers.overview = SC.poll(() => { loadSpark(); return loadWeek().catch(() => {}); }, 30000);
    if (CRT) timers.feed = SC.poll(() => loadFeed(), 6000);
  };

  /* =================================================================
     CLIMATE
     ================================================================= */
  const chTemp = SC.charts.line($('#chTemp'));
  const chHum = SC.charts.line($('#chHum'));
  const chFanDays = SC.charts.bar($('#chFanDays'));
  let climRange = '1h';
  $('#climRange').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    climRange = b.dataset.r;
    $$('#climRange button').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
    loadClimate();
  });

  async function loadClimate() {
    const [h, daily] = await Promise.all([api(`history.php?type=climate&range=${climRange}`), api('history.php?type=daily&days=7')]);
    const pts = h.points;
    const gapMs = h.bucket_s * 3000;
    const temp = pts.map((p) => [p[0], p[1]]);
    const hum = pts.map((p) => [p[0], p[2]]);
    const pr = h.prediction;
    const last = temp.filter((p) => p[1] !== null).pop();
    const showProj = pr && last && Date.now() - last[0] < 120000 && ['15m', '1h', '6h'].includes(climRange);
    chTemp({
      series: [{ name: 'Temperature', color: C.temp, unit: '°C', dp: 1, data: temp }],
      thresholds: [{ value: h.thresholds.fan, label: `Fan ${h.thresholds.fan} °C`, color: C.hum }, { value: h.thresholds.warning, label: `Warning ${h.thresholds.warning} °C`, color: C.critical }],
      projection: showProj ? { color: C.temp, points: [last, [Date.now() + pr.horizon_min * 60000, pr.predicted]] } : null,
      gapMs, area: true, label: 'Temperature over time',
    });
    chHum({
      series: [{ name: 'Humidity', color: C.hum, unit: '%', dp: 0, data: hum }],
      thresholds: [{ value: 70, label: '70 %', color: C.muted }, { value: 40, label: '40 %', color: C.muted }],
      gapMs, area: true, label: 'Humidity over time',
    });
    const days = daily.days;
    chFanDays({ data: days.map((d, i) => ({ label: SC.DAYS[new Date(d.date).getDay()], value: d.fan_on_min / 60, tip: `<div class="t">${dayLabel(d.date)}</div><div class="r"><i style="background:${C.hum}"></i>Fan running<b>${mins(d.fan_on_min)}</b></div><div class="r"><i style="background:${C.critical}"></i>Heat warnings<b>${d.heat_warnings}</b></div>` })),
      color: C.hum, unit: 'h', dp: 1, name: 'Fan hours', highlight: days.length - 1, label: 'Fan hours per day' });

    const vals = temp.map((p) => p[1]).filter((v) => v !== null);
    const hv = hum.map((p) => p[1]).filter((v) => v !== null);
    const r = st?.reading || {};
    const today = days[days.length - 1];
    $('#climStats').innerHTML = [
      ['thermo', 'Temperature', r.temperature === null || r.temperature === undefined ? '–' : num(r.temperature), '°C', vals.length ? `Range ${num(Math.min(...vals))}–${num(Math.max(...vals))} °C in view` : 'No readings in view'],
      ['drop', 'Humidity', r.humidity === null || r.humidity === undefined ? '–' : num(r.humidity, 0), '%', hv.length ? `Average ${num(hv.reduce((a, b) => a + b, 0) / hv.length, 0)} % in view` : '–'],
      ['sparkle', 'In 5 minutes', pr ? num(pr.predicted) : '–', '°C', pr ? `${pr.slope_per_min >= 0 ? 'Rising' : 'Falling'} ${num(Math.abs(pr.slope_per_min), 2)} °C/min` : 'Needs 1 min of live data'],
      ['fan', 'Fan today', mins(today.fan_on_min), '', `${today.heat_warnings} heat warning(s) today`],
    ].map(([ic, k, v, u, s]) => `<div class="glass stat"><div class="k">${icon(ic)}${k}</div><div class="v">${v}<small>${u}</small></div><div class="s">${s}</div></div>`).join('');

    const pc = pr && st?.prediction?.precool;
    $('#predBox').innerHTML = pr ? `
      <div class="big-num" style="font-size:40px">${num(pr.predicted)}<small>°C in ${pr.horizon_min} min</small></div>
      <p class="dim" style="font-size:12.5px;margin:12px 0">Straight-line fit (linear regression) over the last ${pr.samples} readings: the temperature is ${pr.slope_per_min >= 0 ? 'rising' : 'falling'} by <b>${num(Math.abs(pr.slope_per_min), 3)} °C/min</b>.</p>
      <div class="row" style="gap:8px">${pc ? `<span class="badge good">${icon('fan')}Pre-cool ON</span>` : `<span class="badge">${icon('fan')}Pre-cool off</span>`}<span class="dim" style="font-size:12px">${pc ? 'Fan started early before the room gets hot.' : `Starts the fan early if the prediction reaches ${num(st?.settings.temp_fan_on)} °C.`}</span></div>
      <p class="muted" style="font-size:11.5px;margin:14px 0 0">temp(t) = a + b·t, fitted on 10 min of data; predicted = a + b·300 s.</p>`
      : `<div class="empty">${icon('clock')}The prediction needs at least one minute of live readings from the court.</div>`;
  }
  loaders.climate = () => { loadClimate().catch((e) => toast(e.message, 'err')); timers.climate = SC.poll(() => loadClimate(), 15000); };

  /* =================================================================
     ENERGY
     ================================================================= */
  const chPower = SC.charts.line($('#chPower'));
  const chDaily = SC.charts.bar($('#chDaily'));
  const chAnom = SC.charts.line($('#chAnom'));
  let powRange = '1h';
  $('#powRange').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    powRange = b.dataset.r;
    $$('#powRange button').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
    loadEnergy();
  });

  async function loadEnergy() {
    const [h, daily, an] = await Promise.all([
      api(`history.php?type=power&range=${powRange}`), api('history.php?type=daily&days=7'), api('history.php?type=anomaly&range=6h')]);
    const faultW = h.fault_a * 12;
    chPower({
      series: [{ name: 'Power', color: cssVar('--s-power', $('#chPower')), unit: 'W', dp: 2, data: h.points.map((p) => [p[0], p[2]]) }],
      thresholds: [{ value: faultW, label: `Fault < ${num(faultW, 1)} W`, color: C.critical }],
      gapMs: h.bucket_s * 3000, area: true, zero: true, label: 'Light power over time',
      extraTip: (i) => { const p = h.points[i]; return p ? `<div class="r"><i style="background:transparent;border:1px solid ${cssVar('--s-power', $('#chPower'))}"></i>Current<b>${num(p[1], 3)} A</b></div>` : ''; },
    });
    $('#powNote').textContent = 'W = A × 12 V';

    const days = daily.days;
    chDaily({
      data: days.map((d) => ({
        label: SC.DAYS[new Date(d.date).getDay()], sub: `${new Date(d.date).getDate()}`, value: d.wh,
        tip: `<div class="t">${dayLabel(d.date)}</div><div class="r"><i style="background:${C.power}"></i>Energy<b>${num(d.wh, 1)} Wh</b></div><div class="r"><i style="background:transparent"></i>Cost (est.)<b>${rm(d.rm)}</b></div><div class="r"><i style="background:transparent"></i>Light ON<b>${mins(d.light_on_min)}</b></div><div class="r"><i style="background:transparent"></i>Saved<b>${d.saved_pct === null ? '–' : Math.round(d.saved_pct) + ' %'}</b></div>`,
      })),
      color: C.power, unit: 'Wh', dp: 1, name: 'Energy', highlight: days.length - 1, label: 'Light energy per day',
    });

    const t = days[days.length - 1];
    const sum = (k) => days.reduce((a, d) => a + (d[k] || 0), 0);
    const bookedAll = sum('booked_min'), onAll = sum('booked_light_min');
    $('#enStats').innerHTML = [
      ['bolt', 'Energy today', num(t.wh, 1), 'Wh', `${num(sum('wh'), 1)} Wh in 7 days`],
      ['leaf', 'Saved today', t.saved_pct === null ? '–' : Math.round(t.saved_pct), t.saved_pct === null ? '' : '%', t.booked_min ? `${num(t.saved_wh, 1)} Wh not used` : 'No booked slot has run yet'],
      ['bulb', 'Light ON today', mins(t.light_on_min), '', `${Math.round(t.booked_min)} booked min so far`],
      ['sparkle', 'Est. cost today', rm(t.rm).replace('RM ', ''), 'RM', `${rm(sum('rm'))} in 7 days @ RM ${num(daily.tariff_rm_kwh, 3)}/kWh`],
    ].map(([ic, k, v, u, s]) => `<div class="glass stat"><div class="k">${icon(ic)}${k}</div><div class="v">${v}<small>${u}</small></div><div class="s">${s}</div></div>`).join('');

    const pct = bookedAll ? Math.round(100 * (bookedAll - onAll) / bookedAll) : null;
    $('#savedBox').innerHTML = `
      <div class="big-num" style="font-size:44px">${pct === null ? '–' : pct}<small>% saved · 7 days</small></div>
      <div style="margin:16px 0 6px;height:10px;border-radius:6px;background:rgba(255,255,255,.08);overflow:hidden;display:flex;gap:2px">
        <i style="width:${bookedAll ? (100 * onAll) / bookedAll : 0}%;background:${C.power};border-radius:6px 0 0 6px"></i></div>
      <div class="legend"><span><i style="background:${C.power}"></i>Light ON ${mins(onAll)}</span><span><i style="background:rgba(var(--ink-rgb),.2)"></i>Booked ${mins(bookedAll)}</span></div>
      <p class="dim" style="font-size:12.5px;margin:14px 0 0">A manual court keeps the light on for the whole booked slot. SmashCourt switches it off when nobody moves for ${st?.settings.no_motion_timeout_s ?? 30} s, saving <b>${num(sum('saved_wh'), 1)} Wh</b> (${rm(sum('saved_rm'))}) this week on the model court.</p>`;

    // anomaly chart
    const ap = an.points;
    chAnom({
      series: [{ name: 'Current', color: C.power, unit: 'A', dp: 3, data: ap.map((p) => [p[0], p[1]]) }],
      bands: [{ color: C.power, data: ap.map((p) => [p[0], p[2] === null ? null : p[2] - p[3], p[2] === null ? null : p[2] + p[3]]) }],
      markers: ap.filter((p) => p[4]).map((p) => ({ x: p[0], y: p[1], color: C.warning, label: 'Outside 3σ' })),
      gapMs: 600000, label: 'Light current with normal band', empty: 'No light-ON readings in the last 6 h',
    });
    $('#anomNote').textContent = `${an.events.length} anomaly event(s) in the last 6 h. Each new reading is compared with the mean ± ${an.sigma}σ of the previous ${an.window} light-ON readings.`;

    $('#dailyTbl').innerHTML = `<thead><tr><th>Day</th><th class="num">Energy</th><th class="num">Cost (est.)</th><th class="num">Light ON</th><th class="num">Booked</th><th class="num">Saved</th><th class="num">Fan</th><th>Alerts</th></tr></thead><tbody>${days.slice().reverse().map((d) => `
      <tr><td class="nowrap">${dayLabel(d.date)}</td><td class="num">${num(d.wh, 1)} Wh</td><td class="num">${rm(d.rm)}</td><td class="num">${mins(d.light_on_min)}</td><td class="num">${mins(d.booked_min)}</td>
      <td class="num">${d.saved_pct === null ? '–' : Math.round(d.saved_pct) + ' %'}</td><td class="num">${mins(d.fan_on_min)}</td>
      <td>${[d.heat_warnings && `<span class="badge critical">${icon('thermo')}${d.heat_warnings} heat</span>`, d.light_faults && `<span class="badge critical">${icon('plug')}${d.light_faults} fault</span>`, d.anomalies && `<span class="badge warning">${icon('trend')}${d.anomalies} anomaly</span>`, d.unbooked && `<span class="badge warning">${icon('motion')}${d.unbooked} unbooked</span>`].filter(Boolean).join(' ') || '<span class="muted">–</span>'}</td></tr>`).join('')}</tbody>`;
    $('#dlSensors').href = `${SC.base}/api/events.php?export=sensors&from=${days[0].date}&to=${t.date}`;
  }
  loaders.energy = () => { loadEnergy().catch((e) => toast(e.message, 'err')); timers.energy = SC.poll(() => loadEnergy(), 20000); };

  /* =================================================================
     BOOKINGS
     ================================================================= */
  let bkDate = isoDate(), bkFilter = 'upcoming', bkAll = [], bkSel = null;
  async function loadSlots() {
    const r = await api(`bookings.php?date=${bkDate}`);
    $('#bkDays').innerHTML = r.days.map((d) => {
      const dt = new Date(d.date);
      return `<button class="day" data-d="${d.date}" aria-pressed="${d.date === bkDate}"><div class="dw">${d.date === isoDate() ? 'Today' : SC.DAYS[dt.getDay()]}</div><div class="dn">${dt.getDate()}</div><div class="df">${d.free} free</div></button>`;
    }).join('');
    $('#bkSlots').innerHTML = r.slots.map((s, i) => {
      const lbl = { free: 'Free', booked: 'Booked', live: 'In use', past: 'Closed', done: 'Played' }[s.state];
      return `<button class="slot ${s.state} ${bkSel === s.start ? 'selected' : ''}" data-i="${i}" ${s.state === 'past' ? 'disabled' : ''}>
        <span class="st">${s.start}</span> <span class="se">– ${s.end}</span>
        ${s.booking ? `<span class="who">${esc(s.booking.name)}</span>` : ''}<span class="ss">${lbl}</span></button>`;
    }).join('');
    $('#bkSlots').onclick = (e) => {
      const b = e.target.closest('.slot'); if (!b || b.disabled) return;
      const s = r.slots[+b.dataset.i];
      bkSel = s.start;
      $$('#bkSlots .slot').forEach((x) => x.classList.toggle('selected', x === b));
      showSlot(s);
    };
  }
  function showSlot(s) {
    const side = $('#bkSide');
    $('#bkSideTitle').textContent = `${dayLabel(bkDate)} · ${s.start}–${s.end}`;
    if (s.booking) {
      const b = s.booking;
      side.innerHTML = `<div class="stack" style="gap:12px">
        <div class="row"><span class="badge ${b.status === 'CONFIRMED' ? 'accent' : ''}">${b.status}</span><span class="mono dim">${esc(b.code)}</span></div>
        <div><div class="big-num" style="font-size:22px;text-transform:none;font-family:var(--f-body);font-weight:700">${esc(b.name)}</div>
        <p class="dim" style="margin:4px 0 0">${icon('phone', 'style="width:14px;height:14px;vertical-align:-2px"')} ${esc(b.phone)}</p></div>
        <p class="muted" style="font-size:12px;margin:0">Booked ${relTime(b.created_at)} via ${b.source === 'web' ? 'the public page' : b.source}.</p>
        ${b.status === 'CONFIRMED' ? `<button class="btn danger" id="bkCancel">${icon('x')}Cancel this booking</button>` : ''}</div>`;
      const c = $('#bkCancel');
      if (c) c.onclick = async () => {
        if (!(await confirmBox('Cancel booking?', `${b.name} · ${s.start}–${s.end}. The slot becomes free again.`, 'Cancel booking', true))) return;
        try { await api('bookings.php', { body: { action: 'cancel', id: b.id } }); toast('Booking cancelled.'); bkSel = null; refreshBookings(); side.innerHTML = '<p class="dim">Pick a slot.</p>'; }
        catch (e) { toast(e.message, 'err'); }
      };
    } else if (s.state === 'free') {
      side.innerHTML = `<form class="stack" style="gap:12px" id="bkAdd">
        <p class="dim" style="margin:0">Add a walk-in or phone booking.</p>
        <div class="field"><label for="ba_n">Name</label><input class="input" id="ba_n" required maxlength="60" autocomplete="off"></div>
        <div class="field"><label for="ba_p">Phone</label><input class="input" id="ba_p" required inputmode="tel" placeholder="012-345 6789" autocomplete="off"></div>
        <p class="form-msg err" id="ba_m"></p>
        <button class="btn primary" type="submit">${icon('calendar')}Book ${s.start}–${s.end}</button></form>`;
      $('#bkAdd').onsubmit = async (e) => {
        e.preventDefault();
        try {
          const r = await api('bookings.php', { body: { action: 'create', name: $('#ba_n').value, phone: $('#ba_p').value, date: bkDate, start: s.start } });
          toast(`Booked – code ${r.booking.code}`);
          refreshBookings();
          showSlot({ ...s, state: 'booked', booking: r.booking });
        } catch (err) { $('#ba_m').textContent = err.message; }
      };
    } else {
      side.innerHTML = '<p class="dim">This slot has already started.</p>';
    }
  }
  $('#bkDays').addEventListener('click', (e) => {
    const b = e.target.closest('.day'); if (!b) return;
    bkDate = b.dataset.d; bkSel = null;
    $('#bkSide').innerHTML = '<p class="dim">Pick a slot to see who booked it, cancel it, or add a walk-in booking.</p>';
    $('#bkSideTitle').textContent = 'Selected slot';
    loadSlots();
  });
  async function loadBkList() {
    const r = await api('bookings.php?list=1');
    bkAll = r.bookings;
    renderBkList();
  }
  function renderBkList() {
    const q = $('#bkSearch').value.trim().toLowerCase();
    const now = Date.now();
    let rows = bkAll.filter((b) => {
      const end = new Date(`${b.date}T${b.end}`).getTime();
      if (bkFilter === 'cancelled') return b.status === 'CANCELLED';
      if (b.status === 'CANCELLED') return false;
      return bkFilter === 'upcoming' ? end > now : end <= now;
    });
    if (q) rows = rows.filter((b) => `${b.name} ${b.phone} ${b.code}`.toLowerCase().includes(q));
    if (bkFilter === 'upcoming') rows.reverse();
    $('#bkTbl').innerHTML = `<thead><tr><th>Date</th><th>Time</th><th>Name</th><th>Phone</th><th>Code</th><th>Status</th><th></th></tr></thead><tbody>${rows.length ? rows.slice(0, 100).map((b) => `
      <tr><td class="nowrap">${dayLabel(b.date)}</td><td class="nowrap">${b.start}–${b.end}</td><td>${esc(b.name)}${b.source === 'seed' ? ' <span class="badge">demo</span>' : ''}</td><td class="mono">${esc(b.phone)}</td><td class="mono">${esc(b.code)}</td>
      <td><span class="badge ${b.status === 'CONFIRMED' ? 'accent' : b.status === 'CANCELLED' ? 'critical' : ''}">${b.status}</span></td>
      <td style="text-align:right">${b.status === 'CONFIRMED' ? `<button class="btn small" data-cancel="${b.id}">Cancel</button>` : ''}</td></tr>`).join('') : '<tr><td colspan="7" class="empty">No bookings here.</td></tr>'}</tbody>`;
  }
  $('#bkTbl').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-cancel]'); if (!b) return;
    const bk = bkAll.find((x) => x.id === +b.dataset.cancel);
    if (!(await confirmBox('Cancel booking?', `${bk.name} · ${dayLabel(bk.date)} ${bk.start}–${bk.end}`, 'Cancel booking', true))) return;
    try { await api('bookings.php', { body: { action: 'cancel', id: bk.id } }); toast('Booking cancelled.'); refreshBookings(); }
    catch (err) { toast(err.message, 'err'); }
  });
  $('#bkSearch').addEventListener('input', renderBkList);
  $('#bkFilter').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    bkFilter = b.dataset.f;
    $$('#bkFilter button').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
    renderBkList();
  });
  function refreshBookings() { return Promise.all([loadSlots(), loadBkList()]).catch((e) => toast(e.message, 'err')); }
  loaders.bookings = () => { refreshBookings(); timers.bookings = SC.poll(() => loadSlots(), 30000); };

  /* =================================================================
     EVENTS
     ================================================================= */
  let evType = '', evOldest = null, pendingEventFilter = null;
  const today = isoDate();
  $('#exFrom').value = isoDate(new Date(Date.now() - 6 * 86400000));
  $('#exTo').value = today;
  const setExport = () => { $('#exEvents').href = `${SC.base}/api/events.php?export=events&from=${$('#exFrom').value}&to=${$('#exTo').value}`; };
  $('#exFrom').addEventListener('change', setExport); $('#exTo').addEventListener('change', setExport); setExport();

  function evRow(e) {
    const [ic, sev, label] = SC.eventMeta(e.event_type);
    return `<tr><td class="nowrap mono" title="${esc(e.created_at)}">${e.created_at.slice(5, 16).replace('-', '/')}<span class="muted">:${e.created_at.slice(17, 19)}</span></td>
      <td><span class="ev-type ${sev}"><span class="ei">${icon(ic)}</span>${label}</span></td><td>${esc(e.description)}</td>
      <td><span class="badge">${e.source}</span></td><td>${['HEAT_WARNING', 'LIGHT_FAULT', 'UNBOOKED_PRESENCE', 'CURRENT_ANOMALY', 'DEVICE_OFFLINE'].includes(e.event_type) ? (+e.acknowledged ? `<span class="badge good">${icon('check')}ack</span>` : '<span class="badge warning">open</span>') : ''}</td></tr>`;
  }
  async function loadEvents(more = false) {
    const q = new URLSearchParams({ limit: 60 });
    if (evType) q.set('type', evType);
    if (more && evOldest) q.set('before', evOldest);
    const r = await api(`events.php?${q}`);
    const head = '<thead><tr><th>Time</th><th>Event</th><th>Details</th><th>Source</th><th>Alert</th></tr></thead>';
    const rows = r.events.map(evRow).join('');
    if (more) $('#evTbl tbody').insertAdjacentHTML('beforeend', rows);
    else $('#evTbl').innerHTML = `${head}<tbody>${rows || '<tr><td colspan="5" class="empty">No events yet.</td></tr>'}</tbody>`;
    evOldest = r.events.length ? r.events[r.events.length - 1].id : evOldest;
    $('#evMore').hidden = r.events.length < 60;
    const t = r.today;
    const c = (...k) => k.reduce((a, x) => a + (t[x] || 0), 0);
    $('#evStats').innerHTML = [
      ['alert', 'Alerts today', c('HEAT_WARNING', 'LIGHT_FAULT', 'UNBOOKED_PRESENCE', 'CURRENT_ANOMALY', 'DEVICE_OFFLINE'), `${c('HEAT_WARNING')} heat · ${c('LIGHT_FAULT')} fault · ${c('UNBOOKED_PRESENCE')} unbooked`],
      ['bulb', 'Light switches', c('LIGHT_ON', 'LIGHT_OFF'), `${c('LIGHT_ON')} ON · ${c('LIGHT_OFF')} OFF today`],
      ['fan', 'Fan switches', c('FAN_ON', 'FAN_OFF'), `${c('PRE_COOL')} pre-cool start(s)`],
      ['list', 'Readings stored', r.totals.readings.toLocaleString(), `${r.totals.events.toLocaleString()} events · ${r.totals.demo_readings.toLocaleString()} demo rows`],
    ].map(([ic, k, v, s]) => `<div class="glass stat"><div class="k">${icon(ic)}${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`).join('');
    return r;
  }
  $('#evFilters').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    evType = b.dataset.t; evOldest = null;
    $$('#evFilters button').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
    loadEvents();
  });
  $('#evMore').addEventListener('click', () => loadEvents(true));
  loaders.events = () => {
    if (pendingEventFilter !== null) {
      evType = pendingEventFilter; pendingEventFilter = null;
      $$('#evFilters button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.t === evType ? 'true' : 'false'));
    }
    evOldest = null;
    loadEvents().catch((e) => toast(e.message, 'err'));
    timers.events = SC.poll(() => { if (!evOldest || $('#evTbl tbody')?.children.length <= 60) return loadEvents(); }, 10000);
  };

  /* =================================================================
     SETTINGS
     ================================================================= */
  let formFilled = false;
  function fillForm() {
    const s = st.settings, f = $('#setForm');
    f.temp_fan_on.value = s.temp_fan_on; f.temp_warning.value = s.temp_warning;
    f.no_motion_timeout_s.value = s.no_motion_timeout_s; f.fault_current_ma.value = s.fault_current_ma;
    f.court_name.value = s.court_name; f.booking_days_ahead.value = s.booking_days_ahead;
    f.open_hour.value = s.open_hour; f.close_hour.value = s.close_hour; f.tariff_rm_kwh.value = s.tariff_rm_kwh;
    formFilled = true;
  }
  function renderSettingsLive() {
    if (!formFilled) fillForm();
    $('#replyLine').textContent = st.reply_preview;
    $('#simEnabled').checked = !!st.settings.simulator_enabled;
  }
  async function loadDemoCounts() {
    const r = await api('events.php?limit=1');
    $('#demoCounts').innerHTML = `<b>${r.totals.readings.toLocaleString()}</b> readings stored, <b>${r.totals.demo_readings.toLocaleString()}</b> of them demo/simulator rows.`;
  }
  $('#setForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, msg = $('#setMsg');
    const body = { action: 'settings' };
    ['temp_fan_on', 'temp_warning', 'no_motion_timeout_s', 'fault_current_ma', 'court_name', 'booking_days_ahead', 'open_hour', 'close_hour', 'tariff_rm_kwh'].forEach((k) => { body[k] = f[k].value; });
    try {
      const r = await api('control.php', { body });
      msg.className = 'form-msg ok'; msg.textContent = r.changed ? 'Saved. The court picks this up on its next sync.' : 'Nothing changed.';
      formFilled = false; statusPoll.now();
    } catch (err) { msg.className = 'form-msg err'; msg.textContent = err.message; }
  });
  $('#simEnabled').addEventListener('change', async (e) => {
    try { await api('control.php', { body: { action: 'simulator', enabled: e.target.checked } }); toast(e.target.checked ? 'Simulator allowed.' : 'Simulator blocked – only the real device can sync.'); }
    catch (err) { toast(err.message, 'err'); e.target.checked = !e.target.checked; }
  });
  $('#seedBtn').addEventListener('click', async () => {
    if (!(await confirmBox('Load demo history?', 'Fills the last 7 days with demo readings, events and bookings (tagged "seed"). Existing demo history is replaced. Real data is never touched.', 'Load demo data'))) return;
    const b = $('#seedBtn'); b.disabled = true; b.textContent = 'Generating…';
    try { const r = await api('control.php', { body: { action: 'seed_demo', days: 7 } }); toast(`Added ${r.readings.toLocaleString()} readings, ${r.events} events, ${r.bookings} bookings.`); loadDemoCounts(); }
    catch (err) { toast(err.message, 'err'); }
    b.disabled = false; b.innerHTML = `${icon('refresh')}Load 7-day demo history`;
  });
  $('#resetBtn').addEventListener('click', async () => {
    if (!(await confirmBox('Reset demo data?', 'Deletes every simulator and seed row (readings, events, demo bookings). Data from the real device stays. This cannot be undone.', 'Delete demo data', true))) return;
    try { const r = await api('control.php', { body: { action: 'reset_demo' } }); toast(`Removed ${r.deleted_readings.toLocaleString()} readings, ${r.deleted_events} events, ${r.deleted_bookings} bookings.`); loadDemoCounts(); }
    catch (err) { toast(err.message, 'err'); }
  });
  $('#pwForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const m = $('#pwMsg');
    try { await api('control.php', { body: { action: 'password', current: $('#pw1').value, next: $('#pw2').value } }); m.className = 'form-msg ok'; m.textContent = 'Password changed.'; e.target.reset(); }
    catch (err) { m.className = 'form-msg err'; m.textContent = err.message; }
  });
  /* ----- appearance (theme) ----- */
  const theme = document.documentElement.dataset.ui || document.documentElement.dataset.theme || 'dark';
  $$('#themePick [data-theme-opt]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.themeOpt === theme ? 'true' : 'false'));
  $('#themePick').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-theme-opt]');
    if (!b || b.dataset.themeOpt === theme) return;
    try {
      await api('control.php', { body: { action: 'theme', theme: b.dataset.themeOpt } });
      location.reload(); // every page reads the theme when it loads
    } catch (err) { toast(err.message, 'err'); }
  });

  loaders.settings = () => { if (st) renderSettingsLive(); loadDemoCounts().catch(() => {}); };

  route();
})();
