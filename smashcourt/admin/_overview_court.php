<?php
/**
 * Overview – Centre Court layout (theme 4). Filled by renderCourtUi() in assets/js/admin.js.
 *
 *   row 1  Court (booker's name above the live court drawing) | Energy flow
 *   row 2  Devices – light, fan, buzzer, DHT22, PIR (controls or live state)
 *   row 3  Alerts                     | Court activity – today's summary + live feed
 *
 * The light/fan sliders reuse #segLight / #segFan, so they share the click handler
 * that sends {action:"mode"} to api/control.php.
 */
$tri = function (string $id, string $label) { ?>
  <div class="seg tri" id="<?= $id ?>" role="group" aria-label="<?= $label ?> mode">
    <button data-mode="AUTO" aria-pressed="false">AUTO</button><button data-mode="ON" aria-pressed="false">ON</button><button data-mode="OFF" aria-pressed="false">OFF</button>
  </div>
<?php };
?>
<div class="grid cview">

  <!-- Court + who is playing -->
  <article class="glass card c-court">
    <div class="c-booker" id="cBooker">
      <span class="c-booker-ic"><i data-icon="user"></i></span>
      <div><span class="c-booker-k" id="cBookerK">Court</span><b id="cBookerName">–</b></div>
      <span class="chip" id="cBookerTime">–</span>
    </div>
    <div class="court-stage" id="courtStage"></div>
    <div class="c-court-foot">
      <h2 class="card-title" id="courtName">Court 1</h2>
      <div class="c-chips" id="cChips"></div>
    </div>
  </article>

  <?php $flowClass = 'c-flow'; include __DIR__ . '/_flow_card.php'; ?>

  <!-- Devices -->
  <section class="glass card c-dev" aria-labelledby="h-cdev">
    <div class="card-head"><h2 class="card-title" id="h-cdev">Devices</h2><span class="dim c-note">Changes reach the court on its next sync (about 5 s)</span></div>
    <div class="c-dev-grid">
      <article class="c-tile" data-tile="light">
        <div class="c-tile-head"><span class="c-ic"><i data-icon="bulb"></i></span><div><h3>Court light</h3><span>LED strip · Relay 1</span></div></div>
        <div class="c-val"><b id="cLightVal">–</b><span id="cLightSub">–</span></div>
        <?php $tri('segLight', 'Court light'); ?>
      </article>
      <article class="c-tile" data-tile="fan">
        <div class="c-tile-head"><span class="c-ic"><i data-icon="fan"></i></span><div><h3>Fan</h3><span>Relay 2</span></div></div>
        <div class="c-val"><b id="cFanVal">–</b><span id="cFanSub">–</span></div>
        <?php $tri('segFan', 'Fan'); ?>
      </article>
      <article class="c-tile" data-tile="buzzer">
        <div class="c-tile-head"><span class="c-ic"><i data-icon="speaker"></i></span><div><h3>Buzzer</h3><span>Maker UNO D8</span></div></div>
        <div class="c-val"><b id="cBuzVal">–</b><span id="cBuzSub">–</span></div>
        <button type="button" class="btn small c-tile-btn" id="cSilence" disabled><i data-icon="check"></i>Silence</button>
      </article>
      <article class="c-tile" data-tile="dht">
        <div class="c-tile-head"><span class="c-ic"><i data-icon="thermo"></i></span><div><h3>Climate</h3><span>DHT22</span></div></div>
        <div class="c-val"><b id="cTempVal">–</b><span id="cTempSub">–</span></div>
        <div class="c-meter"><i id="cTempBar"></i></div>
      </article>
      <article class="c-tile" data-tile="pir">
        <div class="c-tile-head"><span class="c-ic"><i data-icon="motion"></i></span><div><h3>Motion</h3><span>PIR HC-SR501</span></div></div>
        <div class="c-val"><b id="cPirVal">–</b><span id="cPirSub">–</span></div>
        <div class="c-live"><span class="led-dot" id="cPirDot"></span><span id="cPirNote">–</span></div>
      </article>
    </div>
  </section>

  <!-- Alerts -->
  <article class="glass card c-alrt">
    <div class="card-head"><h2 class="card-title">Alerts</h2><button class="btn small light" id="ackBtn" hidden><i data-icon="check"></i>All Done</button></div>
    <div class="alerts" id="alerts"></div>
  </article>

  <!-- Court activity: summary + live feed -->
  <article class="glass card c-act">
    <div class="card-head"><h2 class="card-title">Court activity</h2><a class="btn small" href="#events">All events<i data-icon="arrowRight"></i></a></div>
    <div class="c-act-body">
      <div class="c-sum" id="cSummary"></div>
      <ol class="c-feed" id="cFeed"><li class="empty">Loading…</li></ol>
    </div>
  </article>
</div>
