<?php
/**
 * PUBLIC PAGE (no login) – live court status, 1-hour slot booking,
 * and "My booking" lookup/cancel with phone + booking code.
 * Built mobile-first: players open http://<laptop-ip>/smashcourt on their phone.
 */
require_once __DIR__ . '/lib/helpers.php';
require_once __DIR__ . '/lib/layout.php';
?>
<!doctype html>
<html lang="en" <?= theme_attrs() ?>>
<head><?php page_head('Book a court', '.'); ?></head>
<body class="public">
<div class="shell" style="max-width:1180px">
  <header class="topbar glass">
    <a class="brand" href="./"><?= brand_mark() ?><span class="brand-name">SMASH<b>COURT</b></span></a>
    <span class="spacer"></span>
    <div class="top-actions">
      <span class="link-pill" id="pubPill"><span class="led"></span><span id="pubPillTxt">Loading…</span></span>
      <a class="icon-btn" href="admin/login.php" aria-label="Admin login" title="Admin"><i data-icon="user"></i></a>
    </div>
  </header>

  <div class="grid pub-grid">
    <!-- live court -->
    <article class="glass hero-card pub-hero">
      <div class="row" style="justify-content:space-between">
        <span class="card-title" style="margin:0" id="pubCourtName">Court 1</span>
        <span class="chip" id="pubClock"><i data-icon="clock"></i>–</span>
      </div>
      <h1 class="display pub-status" id="pubStatus">–</h1>
      <p class="dim" id="pubSub" style="margin:-6px 0 0;text-align:center">–</p>
      <div class="court-stage" id="pubCourt"></div>
      <div class="pub-stats" id="pubStats"></div>
    </article>

    <div class="stack">
      <!-- booking -->
      <article class="glass card" id="bookCard">
        <div class="card-head">
          <h2 class="display" style="margin:0;font-size:22px">Book a slot</h2>
          <span class="chip"><i data-icon="clock"></i>1 hour · free</span>
        </div>
        <div class="days" id="pDays"></div>
        <div class="row" style="justify-content:space-between;margin:16px 0 10px">
          <b id="pDayTitle" style="font-size:13px">–</b>
          <div class="slot-legend"><span><i style="background:var(--accent)"></i>Free</span><span><i style="background:var(--serious)"></i>Taken</span></div>
        </div>
        <div class="slots" id="pSlots"></div>

        <form id="pForm" class="stack" style="gap:12px;margin-top:18px" hidden>
          <div class="pub-picked" id="pPicked"></div>
          <div class="form-grid">
            <div class="field"><label for="pName">Your name</label><input class="input" id="pName" autocomplete="name" maxlength="60" required></div>
            <div class="field"><label for="pPhone">Phone number</label><input class="input" id="pPhone" type="tel" inputmode="tel" autocomplete="tel" placeholder="012-345 6789" required></div>
          </div>
          <p class="form-msg err" id="pMsg" role="alert"></p>
          <div class="row"><button type="button" class="btn" id="pCancelPick">Back</button><span class="spacer"></span><button class="btn primary" type="submit" id="pSubmit"><i data-icon="check"></i>Confirm booking</button></div>
        </form>

        <div id="pDone" hidden></div>
      </article>

      <!-- my booking -->
      <article class="glass card">
        <div class="card-head"><h2 class="card-title">My booking</h2></div>
        <form id="lkForm" class="form-grid" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;align-items:end">
          <div class="field"><label for="lkPhone">Phone</label><input class="input" id="lkPhone" type="tel" inputmode="tel" placeholder="012-345 6789" required></div>
          <div class="field"><label for="lkCode">Booking code</label><input class="input mono" id="lkCode" placeholder="SC-7K2P" maxlength="7" required style="text-transform:uppercase"></div>
          <button class="btn" type="submit"><i data-icon="search"></i>Find</button>
        </form>
        <p class="form-msg err" id="lkMsg" role="alert"></p>
        <div id="lkResult"></div>
      </article>

      <!-- how it works -->
      <article class="glass card tone-lime">
        <div class="card-head"><h2 class="card-title">How this court saves energy</h2></div>
        <ul class="how">
          <li><i data-icon="calendar"></i><span><b>Your booking unlocks the lights.</b> They switch on when the motion sensor sees players during your slot.</span></li>
          <li><i data-icon="motion"></i><span><b>No players, no light.</b> If nobody moves for a while, the lights turn off by themselves.</span></li>
          <li><i data-icon="fan"></i><span><b>Cooler games.</b> A fan starts automatically when the hall gets warm, sometimes early, from a 5-minute temperature forecast.</span></li>
        </ul>
      </article>
    </div>
  </div>
</div>
<script src="assets/js/core.js?v=14"></script>
<script src="assets/js/court.js?v=14"></script>
<script src="assets/js/public.js?v=14"></script>
</body>
</html>
