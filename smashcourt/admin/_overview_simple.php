<?php
/**
 * Overview – Simplified layout: one big court, and every component is
 * controlled right where it sits on the court (like a smart-home floor plan).
 * Filled by renderSimple() in assets/js/admin.js.
 *
 *   Court light (LED strip, top)   – AUTO | ON | OFF slider   (light mode)
 *   Fan (right wall)               – AUTO | ON | OFF slider   (fan mode)
 *   PIR (left wall)                – players detected / empty (sensor, read-only)
 *   DHT22 (left wall)              – temperature · humidity   (sensor, read-only)
 *   Buzzer (top right)             – silent / alarm + Silence (ack)
 *
 * The sliders reuse #segLight / #segFan, so they share the Night Court
 * click handler (api/control.php {action:"mode"}).
 */
$tri = function (string $id, string $label) { ?>
  <div class="seg tri" id="<?= $id ?>" role="group" aria-label="<?= $label ?> mode">
    <button data-mode="AUTO" aria-pressed="false">AUTO</button><button data-mode="ON" aria-pressed="false">ON</button><button data-mode="OFF" aria-pressed="false">OFF</button>
  </div>
<?php };
?>
<div class="grid simview">

  <!-- The court layout with its controls -->
  <article class="glass card s-court">
    <div class="card-head">
      <div>
        <h2 class="display s-title" id="courtName">Court 1</h2>
        <p class="s-sub">Tap AUTO, ON or OFF under a device. The court follows on its next sync (about 5 s).</p>
      </div>
      <span class="chip" id="sBookChip">–</span>
    </div>

    <div class="s-layout">
      <div class="s-stage">
        <div class="court-stage" id="courtStage"></div>

        <div class="pod pod-light" data-pod="light">
          <div class="pod-head"><span class="pod-ic"><i data-icon="bulb"></i></span><div><b>Court light</b><span id="sLight">–</span></div></div>
          <?php $tri('segLight', 'Court light'); ?>
        </div>

        <div class="pod pod-fan" data-pod="fan">
          <div class="pod-head"><span class="pod-ic"><i data-icon="fan"></i></span><div><b>Fan</b><span id="sFan">–</span></div></div>
          <?php $tri('segFan', 'Fan'); ?>
        </div>

        <div class="pod pod-pir sensor" data-pod="pir">
          <div class="pod-head"><span class="pod-ic"><i data-icon="motion"></i></span><div><b>Players</b><span id="sPir">–</span></div><span class="led-dot" id="sPirDot" aria-hidden="true"></span></div>
        </div>

        <div class="pod pod-dht sensor" data-pod="dht">
          <div class="pod-head"><span class="pod-ic"><i data-icon="thermo"></i></span><div><b id="sTemp">–</b><span id="sHum">–</span></div></div>
        </div>

        <div class="pod pod-buz sensor" data-pod="buzzer">
          <div class="pod-head"><span class="pod-ic"><i data-icon="speaker"></i></span><div><b>Buzzer</b><span id="sBuz">–</span></div></div>
          <button type="button" class="btn small light pod-btn" id="sSilence" hidden><i data-icon="check"></i>Silence</button>
        </div>
      </div>
    </div>

    <div class="s-activity">
      <h3 class="act-title">Activity today</h3>
      <div class="act-bars" id="actBars"></div>
    </div>
  </article>

  <!-- At a glance (lime): health + the key numbers that used to be separate cards -->
  <article class="glass card tone-lime s-glance">
    <div class="card-head"><h2 class="card-title">Court at a glance</h2><span class="chip ring-chip" id="healthLabel">–</span></div>
    <div class="s-glance-body">
      <div class="ring-wrap"><div id="healthRing"></div><div class="ring-center"><b id="healthScore">–</b><span>health</span></div></div>
      <dl class="s-kv" id="sGlance"></dl>
    </div>
  </article>

  <!-- Power usage (forest) -->
  <article class="glass card tone-dark s-power">
    <div class="card-head"><h2 class="card-title">Power usage</h2><span class="chip">Week</span></div>
    <div class="chart" id="chWeek"></div>
  </article>

  <!-- Alerts -->
  <article class="glass card s-alrt">
    <div class="card-head"><h2 class="card-title">Alerts</h2><button class="btn small light" id="ackBtn" hidden><i data-icon="check"></i>Acknowledge</button></div>
    <div class="alerts" id="alerts"></div>
  </article>
</div>
