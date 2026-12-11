<?php /* Energy Flow card – shared by both Overview layouts. $flowClass sets its grid area. */ ?>
        <article class="glass flow-card tone-dark <?= $flowClass ?>">
          <div class="card-head" style="align-items:flex-start">
            <h2 class="display" style="margin:0">Energy<br>Flow</h2>
            <span class="chip accent" id="flowChip"><i data-icon="bolt"></i>12 V supply</span>
          </div>
          <div class="flow-wrap" id="flowWrap">
            <svg class="flow-svg" id="flowSvg" aria-hidden="true"></svg>
            <div class="flow-source" id="flowSource">
              <div class="lbl"><span>LIVE LOAD</span><b id="flowLoad">– W</b></div>
              <div class="bolt"><i data-icon="bolt"></i></div>
            </div>
            <div class="ports" id="ports">
              <div class="port" data-port="light"><div class="p-txt"><div class="p-name">Court light</div><div class="p-val">–</div><div class="p-sub">Relay 1 · via ACS712</div></div><span class="toggle-viz"></span></div>
              <div class="port" data-port="fan"><div class="p-txt"><div class="p-name">Ventilation fan</div><div class="p-val">–</div><div class="p-sub">Relay 2</div></div><span class="toggle-viz"></span></div>
              <div class="port" data-port="buzzer"><div class="p-txt"><div class="p-name">Buzzer</div><div class="p-val">–</div><div class="p-sub">Maker UNO D8</div></div><span class="toggle-viz"></span></div>
              <div class="port" data-port="link"><div class="p-txt"><div class="p-name">Wi-Fi link</div><div class="p-val">–</div><div class="p-sub">ESP-01 → sync.php</div></div><span class="toggle-viz"></span></div>
            </div>
          </div>
          <div class="flow-foot">
            <div><div class="big-num" id="todayWh">–<small>Wh</small></div><div class="cap">Light energy today</div></div>
            <div><div class="big-num" id="todayRm" style="font-size:22px">–</div><div class="cap">Est. cost today</div></div>
            <div style="flex:1;min-width:120px;max-width:220px"><div style="height:36px" id="loadSpark"></div><div class="cap">Light load · last hour</div></div>
          </div>
        </article>
