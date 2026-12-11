<?php
/**
 * Overview – Daylight layout: one card per court component, each with its
 * own control (like a smart-home dashboard). Filled by renderDay() in
 * assets/js/admin.js. Night Court keeps the control-room layout.
 *
 *   Court light  – on/off switch + Auto chip           (light mode)
 *   Fan          – on/off switch + Auto chip + start °C (fan mode, temp_fan_on)
 *   Climate      – DHT22 gauge, humidity, 5-min forecast (sensor, read-only)
 *   Motion (PIR) – presence + "light off after" slider  (no_motion_timeout_s)
 *   Buzzer       – silence switch + "sounds at" °C      (ack, temp_warning)
 *   Controller   – link stats + virtual-UNO switch       (simulator_enabled)
 */
?>
<div class="grid dayview">

  <!-- Court scene with floating controls (like the isometric house) -->
  <article class="glass card d-scene">
    <div class="card-head">
      <h2 class="card-title" id="courtName">Court 1</h2>
      <span class="chip" id="dBookChip">–</span>
    </div>
    <div class="scene">
      <div class="court-stage" id="courtStage"></div>
      <div class="float-pill fp-1">
        <div><b>Court light</b><span id="fpLight">–</span></div>
        <button class="tgl" data-ctl="light" role="switch" aria-checked="false" aria-label="Court light on or off"></button>
      </div>
      <div class="float-pill fp-2">
        <div><b>Fan</b><span id="fpFan">–</span></div>
        <button class="tgl" data-ctl="fan" role="switch" aria-checked="false" aria-label="Fan on or off"></button>
      </div>
      <div class="float-pill fp-3">
        <div><b>Players</b><span id="fpMotion">–</span></div>
        <span class="led-dot" id="fpMotionDot" aria-hidden="true"></span>
      </div>
    </div>
    <h3 class="act-title">Activity today</h3>
    <div class="act-bars" id="actBars"></div>
  </article>

  <!-- Smart devices (lime panel) -->
  <section class="glass card tone-lime d-devices" aria-labelledby="h-dev">
    <div class="card-head">
      <h2 class="display dev-title" id="h-dev">Smart devices</h2>
      <div class="pager"><button type="button" id="devPrev" aria-label="Previous device"><i data-icon="arrowRight"></i></button><button type="button" id="devNext" aria-label="Next device"><i data-icon="arrowRight"></i></button></div>
    </div>
    <div class="dev-row" id="devRow">

      <article class="dev-card" data-dev="light">
        <div class="dev-head"><h3>Court light</h3><button class="tgl" data-ctl="light" role="switch" aria-checked="false" aria-label="Court light on or off"></button></div>
        <div class="dev-chips"><button type="button" class="chip-btn" data-auto="light" aria-pressed="false">Auto mode</button><span class="chip" id="dLightWhy">–</span></div>
        <div class="dev-art" id="artLamp">
          <svg viewBox="0 0 180 120" aria-hidden="true">
            <defs>
              <linearGradient id="lampShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9d6d0"/><stop offset="1" stop-color="#a8a29a"/></linearGradient>
              <linearGradient id="lampBeam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3c4" stop-opacity=".9"/><stop offset="1" stop-color="#fff3c4" stop-opacity="0"/></linearGradient>
            </defs>
            <line x1="90" y1="0" x2="90" y2="34" stroke="#3b403d" stroke-width="2"/>
            <polygon class="art-beam" points="58,70 122,70 160,120 20,120" fill="url(#lampBeam)"/>
            <rect x="84" y="32" width="12" height="8" rx="2" fill="#4a4f4c"/>
            <path d="M52 70 C54 48 70 38 90 38 C110 38 126 48 128 70 Z" fill="url(#lampShade)"/>
            <rect x="50" y="68" width="80" height="5" rx="2.5" fill="#8c867e"/>
            <ellipse class="art-bulb" cx="90" cy="73" rx="22" ry="4.5" fill="#cfcac2"/>
          </svg>
        </div>
        <div class="dev-foot"><b id="dLightW">–</b><span id="dLightSub">–</span></div>
        <div class="meter-bar"><i id="dLightBar"></i></div>
      </article>

      <article class="dev-card" data-dev="fan">
        <div class="dev-head"><h3>Ventilation fan</h3><button class="tgl" data-ctl="fan" role="switch" aria-checked="false" aria-label="Fan on or off"></button></div>
        <div class="dev-chips"><button type="button" class="chip-btn" data-auto="fan" aria-pressed="false">Auto mode</button><span class="chip" id="dFanWhy">–</span></div>
        <div class="dev-art" id="artFan">
          <svg viewBox="0 0 180 120" aria-hidden="true">
            <rect x="80" y="96" width="20" height="16" rx="3" fill="#c9cdca"/>
            <rect x="62" y="110" width="56" height="6" rx="3" fill="#b5bab6"/>
            <circle cx="90" cy="54" r="44" fill="#f4f5f4" stroke="#cfd4d0" stroke-width="3"/>
            <g stroke="#d9ddda" stroke-width="1.2" fill="none"><circle cx="90" cy="54" r="34"/><circle cx="90" cy="54" r="22"/><path d="M46 54h88M90 10v88M59 23l62 62M121 23l-62 62"/></g>
            <g class="art-blades">
              <path d="M90 54c-4-16 2-30 12-31 8 0 8 14-6 26z" fill="#9aa39c"/>
              <path d="M90 54c16-4 30 2 31 12 0 8-14 8-26-6z" fill="#9aa39c"/>
              <path d="M90 54c4 16-2 30-12 31-8 0-8-14 6-26z" fill="#9aa39c"/>
              <path d="M90 54c-16 4-30-2-31-12 0-8 14-8 26 6z" fill="#9aa39c"/>
            </g>
            <circle cx="90" cy="54" r="7" fill="#1c1e1d"/>
          </svg>
        </div>
        <div class="dev-foot"><span>Starts at</span>
          <div class="stepper" data-setting="temp_fan_on" data-min="20" data-max="45" data-step="0.5">
            <button type="button" data-d="-1" aria-label="Lower fan start temperature">−</button><b id="dFanTF">–</b><button type="button" data-d="1" aria-label="Raise fan start temperature">+</button>
          </div>
        </div>
        <div class="meter-bar"><i id="dFanBar"></i></div>
      </article>

      <article class="dev-card" data-dev="climate">
        <div class="dev-head"><h3>Hall climate</h3><span class="chip">DHT22</span></div>
        <div class="dev-chips"><span class="chip" id="dHum">–</span><span class="chip" id="dPred">–</span></div>
        <div class="dev-gauge"><div id="tempGauge"></div><div class="gauge-center"><b id="gaugeVal">–</b><span class="chip accent" id="gaugeSub">Current</span></div></div>
        <div class="dev-foot"><span id="climNote">–</span></div>
      </article>
    </div>
  </section>

  <!-- Court controller (like "Front camera") -->
  <article class="glass card d-ctrl">
    <div class="dev-head"><h3 class="card-title">Court controller</h3><button class="tgl dark" data-ctl="sim" role="switch" aria-checked="false" aria-label="Allow the virtual Maker UNO"></button></div>
    <div class="dev-chips"><span class="chip accent">Maker UNO + ESP-01</span><span class="chip" id="dSimTxt">–</span></div>
    <div class="dev-art art-board">
      <svg viewBox="0 0 220 110" aria-hidden="true">
        <rect x="14" y="18" width="128" height="80" rx="8" fill="#1f6fb2"/>
        <rect x="14" y="18" width="128" height="80" rx="8" fill="none" stroke="#165a92" stroke-width="2"/>
        <rect x="22" y="22" width="112" height="6" rx="2" fill="#0f1a24" opacity=".85"/>
        <rect x="22" y="88" width="80" height="6" rx="2" fill="#0f1a24" opacity=".85"/>
        <rect x="58" y="44" width="46" height="18" rx="2" fill="#17202a"/>
        <rect x="18" y="56" width="22" height="16" rx="2" fill="#c8ccd0"/>
        <circle cx="122" cy="40" r="4" fill="#cfd6dc"/><circle class="art-led" cx="118" cy="74" r="3.2" fill="#9be15d"/>
        <rect x="152" y="40" width="54" height="36" rx="4" fill="#1c1e1d"/>
        <path d="M160 48h10v-4h6v4h6v-4h6v4h10" fill="none" stroke="#c8a84a" stroke-width="2"/>
        <rect x="186" y="60" width="12" height="10" rx="1.5" fill="#2d3330"/>
        <g class="art-waves" fill="none" stroke="#3f8a12" stroke-width="2.4" stroke-linecap="round"><path d="M171 31a10 10 0 0 1 14 0"/><path d="M165 24a19 19 0 0 1 26 0"/><path d="M159 17a28 28 0 0 1 38 0"/></g>
      </svg>
    </div>
    <div class="stat-pills" id="dCtrlStats"></div>
  </article>

  <!-- Power usage (forest) -->
  <article class="glass card tone-dark d-power">
    <div class="card-head"><h2 class="display dev-title">Power usage</h2><span class="chip">Week</span></div>
    <div class="chart" id="chWeek"></div>
  </article>

  <?php $flowClass = 'd-flow'; include __DIR__ . '/_flow_card.php'; ?>

  <!-- Your court under control (lime) -->
  <article class="glass card tone-lime d-hlth">
    <div class="hlth-grid">
      <div>
        <h2 class="display dev-title">Your court<br>under control</h2>
        <div class="avatars" id="dAvatars"></div>
        <p class="dim" id="dBookCount" style="margin:6px 0 0;font-size:12.5px">–</p>
      </div>
      <div class="ring-wrap big"><div id="healthRing"></div><div class="ring-center"><b id="healthScore">–</b><span class="chip ring-chip" id="healthLabel">–</span></div></div>
    </div>
  </article>

  <!-- Motion sensor -->
  <article class="glass card d-pir">
    <div class="dev-head"><h3 class="card-title">Motion sensor</h3><span class="chip">PIR HC-SR501</span></div>
    <div class="dev-art art-small" id="artPir">
      <svg viewBox="0 0 160 90" aria-hidden="true">
        <circle class="art-pulse" cx="80" cy="46" r="30" fill="none" stroke="#3f8a12" stroke-width="2"/>
        <circle class="art-pulse p2" cx="80" cy="46" r="30" fill="none" stroke="#3f8a12" stroke-width="2"/>
        <rect x="52" y="52" width="56" height="28" rx="5" fill="#2f7d55"/>
        <path d="M58 54a22 22 0 0 1 44 0z" fill="#f4f5f4" stroke="#d3d8d4" stroke-width="2"/>
        <g stroke="#d3d8d4" stroke-width="1.2"><path d="M80 32v22M68 36l6 18M92 36l-6 18"/></g>
      </svg>
    </div>
    <div class="dev-status"><b id="dPirState">–</b><span id="dPirSub">–</span></div>
    <label class="range-ctl" for="dTimeout"><span>Light off after no motion</span><b id="dTimeoutVal">–</b></label>
    <input type="range" id="dTimeout" min="10" max="120" step="5" value="30" aria-label="No-motion timeout in seconds">
  </article>

  <!-- Buzzer -->
  <article class="glass card d-buz">
    <div class="dev-head"><h3 class="card-title">Buzzer</h3><button class="tgl alarm" data-ctl="buzzer" role="switch" aria-checked="false" aria-label="Buzzer – switch off to silence"></button></div>
    <div class="dev-chips"><span class="chip" id="dBuzHeat">–</span><span class="chip" id="dBuzFault">Light fault</span></div>
    <div class="dev-art art-small" id="artBuzzer">
      <svg viewBox="0 0 160 90" aria-hidden="true">
        <g class="art-sound" fill="none" stroke="#d03b3b" stroke-width="2.6" stroke-linecap="round"><path d="M112 30a24 24 0 0 1 0 30"/><path d="M122 22a36 36 0 0 1 0 46"/><path d="M48 30a24 24 0 0 0 0 30"/><path d="M38 22a36 36 0 0 0 0 46"/></g>
        <ellipse cx="80" cy="62" rx="26" ry="8" fill="#141716"/>
        <rect x="54" y="30" width="52" height="32" fill="#1c1e1d"/>
        <ellipse cx="80" cy="30" rx="26" ry="8" fill="#2d3330"/>
        <circle cx="80" cy="30" r="3" fill="#0d0f0e"/>
        <text x="64" y="50" font-size="10" font-weight="800" fill="#6c736e">+</text>
      </svg>
    </div>
    <div class="dev-foot"><span>Sounds at</span>
      <div class="stepper" data-setting="temp_warning" data-min="25" data-max="50" data-step="0.5">
        <button type="button" data-d="-1" aria-label="Lower heat warning temperature">−</button><b id="dBuzTW">–</b><button type="button" data-d="1" aria-label="Raise heat warning temperature">+</button>
      </div>
    </div>
  </article>

  <!-- Alerts -->
  <article class="glass card d-alrt">
    <div class="card-head"><h2 class="card-title">Alerts</h2><button class="btn small light" id="ackBtn" hidden><i data-icon="check"></i>Acknowledge</button></div>
    <div class="alerts" id="alerts"></div>
  </article>
</div>
