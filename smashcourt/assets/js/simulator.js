/* =====================================================================
   SmashCourt – virtual Maker UNO.
   Same logic as the Arduino sketch (v3 plan §3.4):
     loop every 1 s : read sensors → decide light → decide fan → heat check → fault check
     every 5 s      : GET sync.php with readings + queued events, parse the reply
     3 failed syncs : OFFLINE → light follows PIR only, last thresholds kept
   ===================================================================== */
(function () {
  const { $, $$, icon, num, toast, api } = SC;
  $$('[data-icon]').forEach((e) => { e.outerHTML = icon(e.dataset.icon); });

  const PIR_HOLD_MS = 5000;      // HC-SR501 keeps OUT high a few seconds after movement
  const SYNC_MS = 5000;
  const HYST = 0.5;              // °C – fan switches off 0.5 °C below the threshold (stops relay chatter)

  // values from the server reply (defaults = last known thresholds)
  const cfg = { B: 0, LM: 0, FM: 0, TF: 30, TW: 33, TO: 30, FC: 100, AK: 0, PC: 0 };
  const s = {
    running: false, offline: false, fails: 0,
    temp: 28, hum: 68, pirUntil: 0, lastMotion: -1e12,
    light: 0, fan: 0, buzzer: 0, current: 0.01,
    heatActive: false, faultActive: false, lowCount: 0,
    flicker: false, heatTarget: null, events: [], lastUnbooked: 0, lastReply: '–',
  };
  const court = SC.court($('#simCourt'));
  let loopT = null, syncT = null;

  /* ---------- serial monitor ---------- */
  const serial = $('#serial');
  function log(line, color) {
    const d = new Date();
    const ts = `${SC.pad(d.getHours())}:${SC.pad(d.getMinutes())}:${SC.pad(d.getSeconds())}`;
    const el = document.createElement('div');
    el.textContent = `${ts}  ${line}`;
    if (color) el.style.color = color;
    serial.append(el);
    while (serial.children.length > 300) serial.firstChild.remove();
    serial.scrollTop = serial.scrollHeight;
  }
  $('#clearLog').onclick = () => { serial.innerHTML = ''; };
  const queue = (e, why) => { s.events.push(e); log(`[EVENT] ${e}${why ? ' – ' + why : ''}`, '#c8f05a'); };

  /* ---------- sensors ---------- */
  const motionNow = () => Date.now() < s.pirUntil || $('#holdMotion').checked;
  $('#waveBtn').onclick = () => { s.pirUntil = Date.now() + PIR_HOLD_MS; log('PIR: motion (hand wave)'); };
  $('#tempR').oninput = (e) => { s.temp = +e.target.value; s.heatTarget = null; };
  $('#humR').oninput = (e) => { s.hum = +e.target.value; };
  $('#heatBtn').onclick = () => { s.heatTarget = Math.max(35, s.temp + 3); log('Hair-dryer on the DHT22…'); };
  $('#coolBtn').onclick = () => { s.heatTarget = 27.5; log('Letting the sensor cool…'); };
  $('#flickerBtn').onclick = () => { s.flicker = true; log('LED strip flickers (next reading is abnormal)'); };
  $('#stripOk').onchange = (e) => log(e.target.checked ? 'LED strip plugged back in' : 'LED strip UNPLUGGED', e.target.checked ? '' : '#ec835a');
  $('#wifiOk').onchange = (e) => log(e.target.checked ? 'Wi-Fi back' : 'Wi-Fi lost (server unreachable)', e.target.checked ? '' : '#ec835a');

  /* ---------- the 1-second loop (same order as the Arduino loop) ---------- */
  function tick() {
    const now = Date.now();

    // auto-pilot: drift the readings like a real evening on court
    if ($('#autoPilot').checked) {
      const playing = cfg.B && Math.random() < 0.85;
      if (playing) s.pirUntil = now + 2000;
      else if (!cfg.B && Math.random() < 0.006) { s.pirUntil = now + 4000; log('PIR: someone walked in'); }
      if (s.heatTarget === null) {
        const target = 28.6 + (s.light ? 1.6 : 0) - (s.fan ? 1.2 : 0) + Math.sin(now / 90000) * 0.8;
        s.temp += (target - s.temp) * 0.01 + (Math.random() - 0.5) * 0.05;
        s.hum = Math.max(40, Math.min(90, 76 - (s.temp - 26) * 2.2 + (Math.random() - 0.5)));
      }
    }
    if (s.heatTarget !== null) {
      s.temp += Math.sign(s.heatTarget - s.temp) * Math.min(0.25, Math.abs(s.heatTarget - s.temp));
      if (Math.abs(s.heatTarget - s.temp) < 0.05) s.heatTarget = null;
    }
    s.temp = Math.round(s.temp * 10) / 10;

    const m = motionNow();
    if (m) s.lastMotion = now;
    const booked = !!cfg.B;

    // 4. light decision
    let wantLight;
    if (cfg.LM === 1) wantLight = 1;
    else if (cfg.LM === 2) wantLight = 0;
    else wantLight = (booked || s.offline) && now - s.lastMotion <= cfg.TO * 1000 ? 1 : 0;
    if (m && !booked && !s.offline && cfg.LM === 0 && now - s.lastUnbooked > 60000) {
      s.lastUnbooked = now;
      queue('UNBOOKED_PRESENCE', 'motion but no booking, light stays OFF');
    }
    if (wantLight !== s.light) {
      s.light = wantLight;
      queue(s.light ? 'LIGHT_ON' : 'LIGHT_OFF', cfg.LM ? 'override' : s.light ? (s.offline ? 'offline: PIR only' : 'booked + motion') : 'no motion / not booked');
    }

    // ACS712 reading
    if (s.light && $('#stripOk').checked) {
      s.current = 0.6 + (Math.random() - 0.5) * 0.02;
      if (s.flicker) { s.current = 0.45; s.flicker = false; }
    } else {
      s.current = s.light ? 0.02 + Math.random() * 0.01 : Math.random() * 0.015;
    }

    // 5. fan decision (with pre-cool from the server's prediction)
    let wantFan;
    if (cfg.FM === 1) wantFan = 1;
    else if (cfg.FM === 2) wantFan = 0;
    else if (!s.offline && cfg.PC) wantFan = 1;
    else wantFan = s.fan ? (s.temp >= cfg.TF - HYST ? 1 : 0) : (s.temp >= cfg.TF ? 1 : 0);
    if (wantFan !== s.fan) {
      s.fan = wantFan;
      queue(s.fan ? 'FAN_ON' : 'FAN_OFF', cfg.FM ? 'override' : `${num(s.temp)} °C${cfg.PC && s.fan ? ' (pre-cool)' : ''}`);
    }

    // 6. heat check
    if (s.temp >= cfg.TW && !s.heatActive) { s.heatActive = true; cfg.AK = 0; queue('HEAT_WARNING', `${num(s.temp)} °C ≥ ${cfg.TW} °C`); }
    else if (s.temp < cfg.TW - HYST && s.heatActive) { s.heatActive = false; log('Heat warning cleared'); }

    // 7. fault check: relay ON but current < FC for 3 readings
    if (s.light && s.current < cfg.FC / 1000) {
      s.lowCount++;
      if (s.lowCount === 3 && !s.faultActive) { s.faultActive = true; cfg.AK = 0; queue('LIGHT_FAULT', `${num(s.current, 2)} A < ${cfg.FC} mA`); }
    } else { s.lowCount = 0; if (s.faultActive) { s.faultActive = false; log('Light fault cleared'); } }

    s.buzzer = (s.heatActive || s.faultActive) && !cfg.AK ? 1 : 0;
    render(m);
  }

  /* ---------- the 5-second sync (what the ESP-01 sends) ---------- */
  async function sync() {
    const ev = s.events.splice(0);
    const q = new URLSearchParams({ c: 1, t: num(s.temp, 1), h: num(s.hum, 0), i: num(s.current, 3), m: motionNow() ? 1 : 0, l: s.light, f: s.fan, z: s.buzzer, src: 'sim' });
    if (ev.length) q.set('e', ev.join(','));
    const url = `${SC.base}/api/sync.php?${q}`;
    log(`> GET /api/sync.php?${q}`, '#8aa0a8');
    try {
      if (!$('#wifiOk').checked) throw new Error('no Wi-Fi');
      const res = await fetch(url, { cache: 'no-store' });
      const txt = (await res.text()).trim();
      if (!res.ok || !txt.startsWith('B')) {
        if (txt === 'ERR,SIM_OFF') { log('< ERR,SIM_OFF – simulator is blocked in Settings', '#ff8b8b'); stop(); return; }
        throw new Error(txt || res.status);
      }
      log(`< ${txt}`, '#eef1ec');
      parseReply(txt);
      s.fails = 0;
      if (s.offline) { s.offline = false; log('ONLINE again – logging resumes', '#c8f05a'); }
    } catch (e) {
      s.events.unshift(...ev.filter((x) => !['UNBOOKED_PRESENCE'].includes(x))); // keep state events for later
      s.fails++;
      log(s.fails <= 3 ? `! sync failed (${e.message}) – try ${s.fails}/3` : `! sync failed (${e.message}) – still offline`, "#ec835a");
      if (s.fails >= 3 && !s.offline) { s.offline = true; log('OFFLINE – light follows PIR only, last thresholds kept', '#fab219'); }
    }
    render(motionNow());
  }

  function parseReply(txt) {
    s.lastReply = txt;
    txt.split(',').forEach((part) => {
      const k = part.match(/^[A-Z]+/)?.[0];
      const v = parseFloat(part.slice(k?.length || 0));
      if (k && k in cfg && !Number.isNaN(v)) cfg[k] = v;
    });
    if (cfg.AK && s.buzzer) log('AK1 – alert acknowledged, buzzer off', '#c8f05a');
  }

  /* ---------- UI ---------- */
  const MODES = ['AUTO', 'ON', 'OFF'];
  function render(m) {
    $('#tempV').textContent = `${num(s.temp)} °C`;
    if (document.activeElement !== $('#tempR')) $('#tempR').value = s.temp;
    $('#humV').textContent = `${num(s.hum, 0)} %`;
    $('#humR').value = s.hum;
    court({ light: s.light, fan: s.fan, motion: m, buzzer: s.buzzer, online: true, temp: s.temp });
    const pb = $('#pirBadge');
    pb.className = `badge ${m ? 'accent' : ''}`; pb.textContent = m ? 'PIR HIGH' : 'PIR idle';
    $('#modeBadge').textContent = `Light ${MODES[cfg.LM]} · Fan ${MODES[cfg.FM]}`;
    const bb = $('#bookedBadge');
    bb.className = `badge ${s.offline ? 'warning' : cfg.B ? 'accent' : ''}`;
    bb.textContent = s.offline ? 'OFFLINE – PIR only' : cfg.B ? 'Booked now (B1)' : 'Not booked (B0)';
    const rel = [
      ['bulb', 'Relay 1 · light', s.light ? 'ON' : 'OFF', s.light],
      ['fan', 'Relay 2 · fan', s.fan ? (cfg.PC ? 'ON (pre-cool)' : 'ON') : 'OFF', s.fan],
      ['bolt', 'ACS712', `${num(s.current, 2)} A`, s.light && s.current > cfg.FC / 1000],
      ['speaker', 'Buzzer D8', s.buzzer ? 'BEEPING' : 'silent', s.buzzer],
    ];
    $('#relays').innerHTML = rel.map(([ic, k, v, on]) => `<div class="d"><div><div class="k">${k}</div><div class="v">${v}</div></div><span class="ic ${on ? 'on' : ''}" ${ic === 'speaker' && on ? 'style="background:rgba(208,59,59,.25);color:#ff8b8b"' : ''}>${icon(ic)}</span></div>`).join('');
    const pill = $('#simPill');
    pill.classList.toggle('on', s.running && !s.offline);
    pill.classList.toggle('off', s.running && s.offline);
    $('#simPillTxt').textContent = !s.running ? 'Stopped' : s.offline ? 'Offline mode' : 'Running';
  }

  function start() {
    if (s.running) return;
    s.running = true;
    log('setup(): relays OFF, ESP-01 joined Wi-Fi, calibrating ACS712 zero…', '#c8f05a');
    loopT = setInterval(tick, 1000);
    sync();
    syncT = setInterval(sync, SYNC_MS);
    $('#runBtn').innerHTML = `${icon('pause')}Stop`;
    $('#runBtn').classList.remove('primary');
    render(false);
  }
  function stop() {
    s.running = false;
    clearInterval(loopT); clearInterval(syncT);
    log('Stopped (board unplugged) – the dashboard will show it offline after 15 s', '#fab219');
    $('#runBtn').innerHTML = `${icon('play')}Start`;
    $('#runBtn').classList.add('primary');
    render(false);
  }
  $('#runBtn').onclick = () => (s.running ? stop() : start());

  $('#walkInBtn').onclick = async () => {
    const d = new Date();
    try {
      const r = await api('bookings.php', { body: { action: 'create', name: 'Walk-in (demo)', phone: '0123456789', date: SC.isoDate(d), start: `${SC.pad(d.getHours())}:00` } });
      toast(`Booked ${r.booking.start}–${r.booking.end} · ${r.booking.code}`);
      log(`Admin booked ${r.booking.start}–${r.booking.end} – next reply will say B1`, '#c8f05a');
    } catch (e) { toast(e.message, 'err'); }
  };

  window.addEventListener('beforeunload', () => s.running && stop());
  render(false);
  log('Virtual Maker UNO ready. Press Start.');
})();
