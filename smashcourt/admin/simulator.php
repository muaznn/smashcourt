<?php
/**
 * VIRTUAL MAKER UNO – runs the same rules as the Arduino sketch in the
 * browser and talks to api/sync.php exactly like the ESP-01 does
 * (GET every 5 s, one-line reply). Use it to rehearse the demo before the
 * hardware is ready. Every row it creates is tagged source = 'sim'.
 */
require_once __DIR__ . '/../lib/helpers.php';
require_once __DIR__ . '/../lib/layout.php';
require_admin_page();
?>
<!doctype html>
<html lang="en" <?= theme_attrs() ?>>
<head><?php page_head('Virtual Maker UNO', '..', true); ?></head>
<body>
<div class="shell">
  <header class="topbar glass">
    <a class="brand" href="index.php#overview"><?= brand_mark() ?><span class="brand-name">SMASH<b>COURT</b></span></a>
    <span class="chip accent" style="margin-left:6px"><i data-icon="chip"></i>Simulator</span>
    <span class="spacer"></span>
    <div class="top-actions">
      <span class="link-pill" id="simPill"><span class="led"></span><span id="simPillTxt">Stopped</span></span>
      <a class="btn" href="index.php#overview"><i data-icon="home"></i><span class="txt-long">Dashboard</span></a>
    </div>
  </header>

  <div class="page-head">
    <div>
      <h1 class="display">Virtual Maker&nbsp;UNO</h1>
      <p>Stands in for the real board: same light, fan, heat and fault rules, same <span class="mono">sync.php</span> request every 5 s. Open the dashboard in another tab (or on your phone) to watch it react.</p>
    </div>
    <div class="row">
      <label class="switch"><input type="checkbox" id="autoPilot"><span class="tr"></span>Auto-pilot</label>
      <button class="btn primary" id="runBtn"><i data-icon="play"></i>Start</button>
    </div>
  </div>

  <div class="grid cols-3">
    <!-- sensors -->
    <article class="glass card">
      <div class="card-head"><h2 class="card-title">Sensors</h2><span class="badge" id="pirBadge">PIR idle</span></div>
      <div class="stack" style="gap:18px">
        <div class="row">
          <button class="btn primary" id="waveBtn"><i data-icon="hand"></i>Wave at PIR</button>
          <label class="switch"><input type="checkbox" id="holdMotion"><span class="tr"></span>Players on court</label>
        </div>
        <div class="field">
          <label for="tempR">DHT22 temperature · <span id="tempV" class="mono">28.0 °C</span></label>
          <input type="range" id="tempR" min="20" max="40" step="0.1" value="28" style="accent-color:#e0662f">
          <div class="row"><button class="btn small" id="heatBtn"><i data-icon="thermo"></i>Hair-dryer (heat up)</button><button class="btn small" id="coolBtn">Cool down</button></div>
        </div>
        <div class="field">
          <label for="humR">DHT22 humidity · <span id="humV" class="mono">68 %</span></label>
          <input type="range" id="humR" min="30" max="95" step="1" value="68" style="accent-color:#3987e5">
        </div>
        <div class="stack" style="gap:10px">
          <label class="switch"><input type="checkbox" id="stripOk" checked><span class="tr"></span>LED strip plugged in</label>
          <label class="switch"><input type="checkbox" id="wifiOk" checked><span class="tr"></span>Wi-Fi / server reachable</label>
          <button class="btn small" id="flickerBtn" style="align-self:flex-start"><i data-icon="trend"></i>Flicker once (anomaly)</button>
        </div>
      </div>
    </article>

    <!-- board + court -->
    <article class="glass card">
      <div class="card-head"><h2 class="card-title">Outputs</h2><span class="badge" id="modeBadge">–</span></div>
      <div class="court-stage" id="simCourt"></div>
      <div class="details" id="relays" style="margin-top:10px"></div>
      <div style="margin-top:14px" class="stack">
        <div class="row" style="justify-content:space-between"><span class="dim" style="font-size:12px">Server says</span><span class="badge" id="bookedBadge">–</span></div>
        <button class="btn small" id="walkInBtn"><i data-icon="calendar"></i>Book this hour as walk-in</button>
      </div>
    </article>

    <!-- serial monitor -->
    <article class="glass card tone-dark">
      <div class="card-head"><h2 class="card-title">Serial monitor</h2><button class="btn small" id="clearLog">Clear</button></div>
      <div class="code" id="serial" style="height:430px;overflow:auto;white-space:pre-wrap;color:#cfe8a4;font-size:11.5px;line-height:1.55"></div>
    </article>
  </div>
</div>
<script src="../assets/js/core.js?v=14"></script>
<script src="../assets/js/court.js?v=14"></script>
<script src="../assets/js/simulator.js?v=14"></script>
</body>
</html>
