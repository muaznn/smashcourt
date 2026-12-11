<?php
/**
 * ADMIN DASHBOARD – one page, six tabs (Overview, Climate, Energy, Bookings,
 * Events, Settings). The tabs are switched in JavaScript (assets/js/admin.js);
 * all data comes from the JSON APIs in /api.
 */
require_once __DIR__ . '/../lib/helpers.php';
require_once __DIR__ . '/../lib/layout.php';
require_admin_page();
$user = $_SESSION['admin_user'] ?? 'admin';
$daylight = current_theme() === 'light';   // Daylight uses the per-device card layout on Overview
$simple = current_theme() === 'simple';    // Simplified puts every control on the court layout itself
$courtUi = current_theme() === 'court';    // Centre Court: card dashboard + the 3D Court tab
$tabs = [
    'overview' => ['home', 'Overview'],
    'climate'  => ['thermo', 'Climate'],
    'energy'   => ['bolt', 'Energy'],
    'bookings' => ['calendar', 'Bookings'],
    'events'   => ['list', 'Events'],
    'settings' => ['settings', 'Settings'],
];
if ($courtUi) $tabs = array_slice($tabs, 0, 1, true) + ['court3d' => ['cube', '3D Court']] + array_slice($tabs, 1, null, true);
?>
<!doctype html>
<html lang="en" <?= theme_attrs() ?>>
<head><?php page_head('Dashboard', '..', true); ?></head>
<body>
<div class="shell">

  <header class="topbar glass">
    <a class="brand" href="#overview"><?= brand_mark() ?><span class="brand-name">SMASH<b>COURT</b></span></a>
    <nav class="nav" aria-label="Dashboard sections">
      <?php foreach ($tabs as $id => [$ic, $label]): ?>
        <a href="#<?= $id ?>" data-tab="<?= $id ?>"><i data-icon="<?= $ic ?>"></i><span><?= $label ?></span></a>
      <?php endforeach; ?>
    </nav>
    <div class="top-actions">
      <span class="link-pill" id="linkPill" title="Court controller connection"><span class="led"></span><span id="linkTxt">Connecting…</span></span>
      <a class="icon-btn" href="#events" data-goto-alerts aria-label="Alerts"><i data-icon="bell"></i><span class="dot" id="alertDot" hidden>0</span></a>
      <a class="icon-btn hide-sm" href="simulator.php" aria-label="Virtual Maker UNO (simulator)" title="Virtual Maker UNO"><i data-icon="chip"></i></a>
      <a class="icon-btn hide-sm" href="logout.php" aria-label="Log out <?= h($user) ?>" title="Log out <?= h($user) ?>"><i data-icon="logout"></i></a>
    </div>
  </header>

  <main>
    <!-- ================= OVERVIEW ================= -->
    <section data-view="overview" aria-labelledby="h-overview">
      <h1 class="sr-only" id="h-overview">Overview</h1>
      <?php if ($simple): include __DIR__ . '/_overview_simple.php'; elseif ($courtUi): include __DIR__ . '/_overview_court.php'; elseif (!$daylight): ?>
      <div class="grid overview">

        <?php $flowClass = 'a-flow'; include __DIR__ . '/_flow_card.php'; ?>

        <article class="glass hero-card a-hero">
          <h2 class="display" id="courtName" style="margin:0">Court 1</h2>
          <div class="hero-chips" id="heroChips"></div>
          <div class="court-stage" id="courtStage"></div>
          <div class="ctrl">
            <div class="ctrl-label">Light<small id="lightWhy">–</small></div>
            <div class="seg" id="segLight" role="group" aria-label="Light mode">
              <button data-mode="AUTO" aria-pressed="false">AUTO</button><button data-mode="ON" aria-pressed="false">ON</button><button data-mode="OFF" aria-pressed="false">OFF</button>
            </div>
          </div>
          <div class="ctrl">
            <div class="ctrl-label">Fan<small id="fanWhy">–</small></div>
            <div class="seg" id="segFan" role="group" aria-label="Fan mode">
              <button data-mode="AUTO" aria-pressed="false">AUTO</button><button data-mode="ON" aria-pressed="false">ON</button><button data-mode="OFF" aria-pressed="false">OFF</button>
            </div>
          </div>
          <p class="muted" style="margin:0;font-size:11.5px;text-align:center">Changes reach the court on its next sync (about 5 s).</p>
        </article>

        <article class="glass card a-det">
          <div class="card-head"><h2 class="card-title">Live readings</h2><span class="chip" id="lastSync"><i data-icon="clock"></i>–</span></div>
          <div class="details" id="details"></div>
        </article>

        <article class="glass card a-hlth tone-lime">
          <div class="card-head"><h2 class="card-title">Court health</h2><span class="badge" id="healthLabel">–</span></div>
          <div class="health">
            <div class="ring-wrap"><div id="healthRing"></div><div class="ring-center"><b id="healthScore">–</b><span>of 100</span></div></div>
            <ul class="legend-list" id="healthParts"></ul>
          </div>
        </article>

        <article class="glass card a-alrt">
          <div class="card-head"><h2 class="card-title">Alerts</h2><button class="btn small light" id="ackBtn" hidden><i data-icon="check"></i>Acknowledge</button></div>
          <div class="alerts" id="alerts"></div>
        </article>

        <article class="glass card a-day">
          <div class="card-head"><h2 class="card-title">Today</h2><a class="btn small" href="#bookings">Bookings<i data-icon="arrowRight"></i></a></div>
          <div class="stack" style="gap:12px" id="todayBox"></div>
        </article>

        <article class="glass card a-clim">
          <div class="card-head"><h2 class="card-title">Hall climate</h2><span class="badge" id="climBadge">–</span></div>
          <div class="gauge"><div id="tempGauge"></div><div class="gauge-center"><b id="gaugeVal">–</b><span id="gaugeSub">–</span></div></div>
          <div class="gauge-scale"><span>20 °C</span><span>40 °C</span></div>
        </article>
      </div>
      <?php else: include __DIR__ . '/_overview_daylight.php'; endif; ?>
    </section>

<?php if ($courtUi): ?>
    <!-- ================= 3D COURT (Centre Court theme only) ================= -->
    <section data-view="court3d" hidden aria-labelledby="h-court3d">
      <h1 class="sr-only" id="h-court3d">3D Court</h1>
      <div class="c3d" id="court3d">
        <div class="c3d-hud">
          <div class="c3d-time"><b id="c3dClock">--:--</b><span id="c3dPhase">–</span></div>
          <div class="c3d-sun" id="c3dSun">–</div>
        </div>
        <p class="c3d-hint">Drag to rotate · scroll or pinch to zoom · right-drag to move</p>
        <button type="button" class="c3d-reset" id="c3dReset" aria-label="Reset view"><i data-icon="refresh"></i></button>
      </div>
    </section>
<?php endif; ?>

    <!-- ================= CLIMATE ================= -->
    <section data-view="climate" hidden aria-labelledby="h-climate">
      <div class="page-head">
        <div><h1 class="display" id="h-climate">Climate</h1><p>DHT22 temperature and humidity. The fan starts at the fan threshold; the buzzer sounds at the warning threshold.</p></div>
        <div class="range" id="climRange" role="group" aria-label="Time range">
          <button data-r="15m">15 min</button><button data-r="1h" aria-pressed="true">1 h</button><button data-r="6h">6 h</button><button data-r="24h">24 h</button><button data-r="7d">7 d</button>
        </div>
      </div>
      <div class="grid cols-4" id="climStats" style="margin-bottom:16px"></div>
      <div class="grid cols-3">
        <article class="glass card span-2">
          <div class="card-head"><h2 class="card-title">Temperature</h2>
            <div class="legend"><span><i style="background:var(--s-temp)"></i>Temperature</span><span style="color:var(--s-temp)"><i class="dash"></i>5-min prediction</span></div></div>
          <div class="chart tall" id="chTemp"></div>
        </article>
        <article class="glass card tone-lime">
          <div class="card-head"><h2 class="card-title">Prediction</h2><span class="badge accent"><i data-icon="sparkle"></i>Smart</span></div>
          <div id="predBox"></div>
        </article>
        <article class="glass card span-2">
          <div class="card-head"><h2 class="card-title">Humidity</h2><span class="dim" style="font-size:12px">Comfort band 40–70 %</span></div>
          <div class="chart" id="chHum"></div>
        </article>
        <article class="glass card">
          <div class="card-head"><h2 class="card-title">Fan activity</h2></div>
          <div class="chart short" id="chFanDays"></div>
        </article>
      </div>
    </section>

    <!-- ================= ENERGY ================= -->
    <section data-view="energy" hidden aria-labelledby="h-energy">
      <div class="page-head">
        <div><h1 class="display" id="h-energy">Energy</h1><p>ACS712 light current × 12 V = power. Energy is power over time; "saved" compares light-on time with booked time.</p></div>
        <div class="range" id="powRange" role="group" aria-label="Time range">
          <button data-r="15m">15 min</button><button data-r="1h" aria-pressed="true">1 h</button><button data-r="6h">6 h</button><button data-r="24h">24 h</button>
        </div>
      </div>
      <div class="grid cols-4" id="enStats" style="margin-bottom:16px"></div>
      <div class="grid cols-3">
        <article class="glass card span-2 tone-dark">
          <div class="card-head"><h2 class="card-title">Court light power</h2><span class="dim" style="font-size:12px" id="powNote">–</span></div>
          <div class="chart" id="chPower"></div>
        </article>
        <article class="glass card tone-lime">
          <div class="card-head"><h2 class="card-title">Energy saved</h2><span class="badge accent"><i data-icon="leaf"></i>Smart</span></div>
          <div id="savedBox"></div>
        </article>
        <article class="glass card span-2">
          <div class="card-head"><h2 class="card-title">Daily light energy</h2><span class="dim" style="font-size:12px">Wh per day · last 7 days</span></div>
          <div class="chart" id="chDaily"></div>
        </article>
        <article class="glass card">
          <div class="card-head"><h2 class="card-title">Current anomaly</h2><span class="badge accent"><i data-icon="sparkle"></i>Smart</span></div>
          <div class="legend" style="margin-bottom:8px"><span><i style="background:var(--s-power)"></i>Light current</span><span><i style="background:rgba(118,160,26,.4);height:8px"></i>Normal band (mean ± 3σ)</span></div>
          <div class="chart short" id="chAnom"></div>
          <p class="dim" style="font-size:12px;margin:10px 0 0" id="anomNote">–</p>
        </article>
        <article class="glass card span-all">
          <div class="card-head"><h2 class="card-title">Daily summary</h2><a class="btn small" id="dlSensors" href="#"><i data-icon="download"></i>Sensor log CSV</a></div>
          <div class="table-wrap"><table class="tbl" id="dailyTbl"></table></div>
        </article>
      </div>
    </section>

    <!-- ================= BOOKINGS ================= -->
    <section data-view="bookings" hidden aria-labelledby="h-bookings">
      <div class="page-head">
        <div><h1 class="display" id="h-bookings">Bookings</h1><p>1-hour slots. A booking makes the light allowed to switch on when players are detected.</p></div>
        <a class="btn" href="../index.php" target="_blank"><i data-icon="phone"></i>Open public page</a>
      </div>
      <div class="grid cols-3">
        <article class="glass card span-2">
          <div class="card-head"><h2 class="card-title">Slot grid</h2>
            <div class="slot-legend"><span><i style="background:var(--accent)"></i>Free</span><span><i style="background:var(--serious)"></i>Booked</span><span><i style="background:rgba(255,255,255,.25)"></i>Past</span></div></div>
          <div class="days" id="bkDays"></div>
          <div class="slots" id="bkSlots" style="margin-top:14px"></div>
        </article>
        <article class="glass card">
          <div class="card-head"><h2 class="card-title" id="bkSideTitle">Selected slot</h2></div>
          <div id="bkSide"><p class="dim">Pick a slot to see who booked it, cancel it, or add a walk-in booking.</p></div>
        </article>
        <article class="glass card span-all">
          <div class="card-head"><h2 class="card-title">All bookings</h2>
            <div class="row"><input class="input" id="bkSearch" placeholder="Search name, phone or code" style="height:36px;width:220px" aria-label="Search bookings">
            <div class="range" id="bkFilter"><button data-f="upcoming" aria-pressed="true">Upcoming</button><button data-f="past">Past</button><button data-f="cancelled">Cancelled</button></div></div></div>
          <div class="table-wrap"><table class="tbl" id="bkTbl"></table></div>
        </article>
      </div>
    </section>

    <!-- ================= EVENTS ================= -->
    <section data-view="events" hidden aria-labelledby="h-events">
      <div class="page-head">
        <div><h1 class="display" id="h-events">Events</h1><p>Every state change, alert and admin action, with time. This is the log the report's test table can point to.</p></div>
        <div class="row">
          <input class="input" type="date" id="exFrom" style="height:40px" aria-label="Export from">
          <input class="input" type="date" id="exTo" style="height:40px" aria-label="Export to">
          <a class="btn" id="exEvents" href="#"><i data-icon="download"></i>Events CSV</a>
        </div>
      </div>
      <div class="grid cols-4" id="evStats" style="margin-bottom:16px"></div>
      <article class="glass card">
        <div class="card-head"><div class="filters" id="evFilters">
          <button data-t="" aria-pressed="true">All</button>
          <button data-t="HEAT_WARNING,LIGHT_FAULT,UNBOOKED_PRESENCE,CURRENT_ANOMALY,DEVICE_OFFLINE">Alerts</button>
          <button data-t="LIGHT_ON,LIGHT_OFF">Light</button>
          <button data-t="FAN_ON,FAN_OFF,PRE_COOL">Fan</button>
          <button data-t="OVERRIDE,ALERT_ACK">Admin</button>
          <button data-t="DEVICE_ONLINE,DEVICE_OFFLINE">Device</button>
        </div></div>
        <div class="table-wrap"><table class="tbl" id="evTbl"></table></div>
        <div style="text-align:center;margin-top:14px"><button class="btn" id="evMore">Load older events</button></div>
      </article>
    </section>

    <!-- ================= SETTINGS ================= -->
    <section data-view="settings" hidden aria-labelledby="h-settings">
      <div class="page-head"><div><h1 class="display" id="h-settings">Settings</h1><p>Thresholds are sent to the Maker UNO on every sync, so changes apply within about 5 seconds.</p></div></div>
      <div class="grid cols-3">
        <article class="glass card span-all">
          <div class="card-head"><h2 class="card-title">Appearance</h2><span class="dim" style="font-size:12px">Applies to the dashboard, booking page and simulator on every device</span></div>
          <div class="theme-pick" id="themePick" role="group" aria-label="Theme">
            <button class="theme-opt" data-theme-opt="dark" aria-pressed="false"><span class="tp-prev tp-dark"><i></i><i></i><i></i><i></i></span><span class="tp-name">Night Court<span class="tp-check"><i data-icon="check"></i></span></span><span class="tp-sub">Dark control room, frosted glass, lime glow</span></button>
            <button class="theme-opt" data-theme-opt="light" aria-pressed="false"><span class="tp-prev tp-light"><i></i><i></i><i></i><i></i></span><span class="tp-name">Daylight<span class="tp-check"><i data-icon="check"></i></span></span><span class="tp-sub">Light smart-home look, lime and forest cards</span></button>
            <button class="theme-opt" data-theme-opt="simple" aria-pressed="false"><span class="tp-prev tp-simple"><i></i><i></i><i></i><i></i></span><span class="tp-name">Simplified<span class="tp-check"><i data-icon="check"></i></span></span><span class="tp-sub">One big court – control each device right on the layout</span></button>
            <button class="theme-opt" data-theme-opt="court" aria-pressed="false"><span class="tp-prev tp-court"><i></i><i></i><i></i><i></i></span><span class="tp-name">Centre Court<span class="tp-check"><i data-icon="check"></i></span></span><span class="tp-sub">Green and cream court cards, plus an explorable 3D court</span></button>
          </div>
        </article>
        <form class="glass card span-2" id="setForm" novalidate>
          <div class="card-head"><h2 class="card-title">Automation thresholds</h2></div>
          <div class="form-grid">
            <div class="field"><label for="s_fan">Fan ON at</label><div class="input-unit"><input class="input" id="s_fan" name="temp_fan_on" type="number" step="0.1" inputmode="decimal"><span>°C</span></div><span class="hint">AUTO fan starts at this temperature.</span></div>
            <div class="field"><label for="s_warn">Heat warning at</label><div class="input-unit"><input class="input" id="s_warn" name="temp_warning" type="number" step="0.1" inputmode="decimal"><span>°C</span></div><span class="hint">Buzzer + red alert. Must be above the fan level.</span></div>
            <div class="field"><label for="s_to">No-motion timeout</label><div class="input-unit"><input class="input" id="s_to" name="no_motion_timeout_s" type="number" step="1" inputmode="numeric"><span>s</span></div><span class="hint">Light goes off after this long with no motion (30 s demo, 600 s real).</span></div>
            <div class="field"><label for="s_fc">Light fault below</label><div class="input-unit"><input class="input" id="s_fc" name="fault_current_ma" type="number" step="1" inputmode="numeric"><span>mA</span></div><span class="hint">Relay ON but current below this = fault.</span></div>
          </div>
          <div class="card-head" style="margin:24px 0 14px"><h2 class="card-title">Court &amp; booking</h2></div>
          <div class="form-grid">
            <div class="field"><label for="s_name">Court name</label><input class="input" id="s_name" name="court_name" maxlength="40"></div>
            <div class="field"><label for="s_days">Bookable days ahead</label><input class="input" id="s_days" name="booking_days_ahead" type="number" min="1" max="30"></div>
            <div class="field"><label for="s_open">First slot starts</label><div class="input-unit"><input class="input" id="s_open" name="open_hour" type="number" min="0" max="23"><span>:00</span></div></div>
            <div class="field"><label for="s_close">Last slot ends</label><div class="input-unit"><input class="input" id="s_close" name="close_hour" type="number" min="1" max="24"><span>:00</span></div></div>
            <div class="field"><label for="s_tar">Electricity tariff</label><div class="input-unit"><input class="input" id="s_tar" name="tariff_rm_kwh" type="number" step="0.0001" inputmode="decimal"><span>RM/kWh</span></div><span class="hint">An estimate for cost figures – check the current TNB rate.</span></div>
          </div>
          <div class="row" style="margin-top:20px"><p class="form-msg" id="setMsg" role="status"></p><span class="spacer"></span><button class="btn primary" type="submit">Save settings</button></div>
        </form>

        <div class="stack">
          <article class="glass card tone-dark">
            <div class="card-head"><h2 class="card-title">Device reply line</h2></div>
            <p class="dim" style="margin:0 0 10px;font-size:12.5px">What the Maker UNO receives from <span class="mono">sync.php</span> right now:</p>
            <div class="code" id="replyLine">–</div>
            <dl class="kv" style="margin-top:14px">
              <dt>B</dt><dd>booked now (1/0)</dd><dt>LM · FM</dt><dd>light · fan mode: 0 AUTO, 1 ON, 2 OFF</dd>
              <dt>TF · TW</dt><dd>fan-on · warning °C</dd><dt>TO</dt><dd>no-motion timeout (s)</dd>
              <dt>FC</dt><dd>fault current (mA)</dd><dt>AK</dt><dd>alerts acknowledged → buzzer off</dd><dt>PC</dt><dd>pre-cool from prediction</dd>
            </dl>
          </article>
          <article class="glass card">
            <div class="card-head"><h2 class="card-title">Simulator &amp; demo data</h2></div>
            <label class="switch"><input type="checkbox" id="simEnabled"><span class="tr"></span>Allow the virtual Maker UNO</label>
            <p class="dim" style="font-size:12px;margin:10px 0 14px">Turn this off once the real ESP-01 is sending data, so the two never mix. Demo rows are tagged and can be removed at any time.</p>
            <p style="font-size:12.5px;margin:0 0 12px" id="demoCounts">–</p>
            <div class="row">
              <a class="btn small" href="simulator.php"><i data-icon="chip"></i>Open simulator</a>
              <button class="btn small" id="seedBtn"><i data-icon="refresh"></i>Load 7-day demo history</button>
              <button class="btn small danger" id="resetBtn"><i data-icon="x"></i>Reset demo data</button>
            </div>
          </article>
          <form class="glass card" id="pwForm">
            <div class="card-head"><h2 class="card-title">Admin password</h2></div>
            <div class="stack" style="gap:12px">
              <div class="field"><label for="pw1">Current password</label><input class="input" id="pw1" type="password" autocomplete="current-password" required></div>
              <div class="field"><label for="pw2">New password (min 8)</label><input class="input" id="pw2" type="password" autocomplete="new-password" minlength="8" required></div>
              <div class="row"><p class="form-msg" id="pwMsg" role="status"></p><span class="spacer"></span><button class="btn" type="submit">Change password</button></div>
              <a class="btn block" href="logout.php"><i data-icon="logout"></i>Log out</a>
            </div>
          </form>
        </div>
      </div>
    </section>
  </main>
</div>

<nav class="tabbar" aria-label="Dashboard sections">
  <?php foreach ($tabs as $id => [$ic, $label]): ?>
    <a href="#<?= $id ?>" data-tab="<?= $id ?>"><i data-icon="<?= $ic ?>"></i><?= $label ?></a>
  <?php endforeach; ?>
</nav>

<script src="../assets/js/core.js?v=14"></script>
<script src="../assets/js/charts.js?v=14"></script>
<script src="../assets/js/court.js?v=14"></script>
<script src="../assets/js/admin.js?v=16"></script>
<?php if ($courtUi): ?><script type="module" src="../assets/js/court3d.js?v=20"></script>
<?php endif; ?>
</body>
</html>
