/* =====================================================================
   SmashCourt – animated model court (the "product shot" of the dashboard).
   Mirrors the foam-board model: LED strip on the ceiling, PIR on the
   left wall, DHT22 beside it, fan on the right wall.
   SC.court(el) → update({light, fan, motion, buzzer, online, temp})
   ===================================================================== */
(function () {
  const svg = `
<svg viewBox="0 0 400 280" role="img" aria-label="Model badminton court">
  <style>
    .ct-cone, .ct-glow, .ct-floorlit, .ct-player, .ct-pulse, .ct-alarm { opacity: 0; transition: opacity .6s ease; }
    .light-on .ct-cone { opacity: .55; } .light-on .ct-glow { opacity: 1; } .light-on .ct-floorlit { opacity: .55; }
    .light-on .ct-strip { fill: var(--ct-strip-on, #f7ffe0); filter: drop-shadow(0 0 6px #e9ffb0) drop-shadow(0 0 16px rgba(200,240,90,.8)); }
    .ct-strip { fill: var(--ct-strip-off, #39413c); transition: fill .4s; }
    .motion .ct-player { opacity: 1; }
    .motion .ct-pulse { animation: ctPulse 1.6s ease-out infinite; }
    .motion .ct-pulse.p2 { animation-delay: .5s; }
    .motion .ct-pir { fill: #c8f05a; }
    .ct-pir { fill: #8a948d; transition: fill .3s; }
    .ct-blades { transform-origin: 350px 104px; transform-box: view-box; }
    .fan-on .ct-blades { animation: ctSpin .5s linear infinite; }
    .fan-on .ct-fanring { stroke: #3987e5; }
    .fan-on .ct-air { opacity: .7; animation: ctAir 1.2s linear infinite; }
    .ct-air { opacity: 0; stroke-dasharray: 6 10; transition: opacity .4s; }
    .alarm .ct-alarm { opacity: 1; animation: ctBlink .7s steps(2) infinite; }
    .offline { filter: grayscale(.85) brightness(.75); }
    @keyframes ctSpin { to { transform: rotate(360deg); } }
    @keyframes ctPulse { 0% { opacity: .9; transform: scale(.4); } 100% { opacity: 0; transform: scale(1.3); } }
    @keyframes ctAir { to { stroke-dashoffset: 32; } }
    @keyframes ctBlink { 50% { opacity: .25; } }
    .ct-pulse { transform-origin: 46px 112px; transform-box: view-box; }
    .ct-tag { font: 800 8px Manrope, system-ui, sans-serif; letter-spacing: 1.2px; fill: var(--muted, #8a948d); }
    .ct-temp { font: 700 11px var(--f-display), system-ui, sans-serif; fill: var(--text, #eef1ec); }
  </style>
  <defs>
    <linearGradient id="ctFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--ct-floor1,#1b5e47)"/><stop offset="1" style="stop-color:var(--ct-floor2,#0f3328)"/></linearGradient>
    <linearGradient id="ctWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--ct-wall1,#1a2022)"/><stop offset="1" style="stop-color:var(--ct-wall2,#131819)"/></linearGradient>
    <linearGradient id="ctCone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4ffd6" stop-opacity=".9"/><stop offset="1" stop-color="#c8f05a" stop-opacity="0"/></linearGradient>
    <radialGradient id="ctLit" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="#e9ffc2" stop-opacity=".55"/><stop offset="1" stop-color="#e9ffc2" stop-opacity="0"/></radialGradient>
    <pattern id="ctNet" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 0L4 4M4 0L0 4" stroke="#e8ece6" stroke-width=".5" opacity=".55"/></pattern>
  </defs>

  <!-- hall: back wall, side walls -->
  <polygon points="96,18 304,18 304,112 96,112" fill="url(#ctWall)"/>
  <polygon points="10,4 96,18 96,112 10,262" style="fill:var(--ct-side,#151b1c)"/>
  <polygon points="390,4 304,18 304,112 390,262" style="fill:var(--ct-side,#151b1c)"/>
  <polyline points="10,4 96,18 304,18 390,4" fill="none" style="stroke:rgba(var(--ink-rgb),.08)"/>

  <!-- floor + court -->
  <polygon points="96,112 304,112 390,262 10,262" fill="url(#ctFloor)"/>
  <polygon class="ct-floorlit" points="96,112 304,112 390,262 10,262" fill="url(#ctLit)"/>
  <g fill="none" stroke="#eef3ea" stroke-width="1.4" opacity=".85">
    <polygon points="118,120 282,120 352,250 48,250"/>
    <line x1="124" y1="120" x2="57" y2="250"/><line x1="276" y1="120" x2="343" y2="250"/>
    <line x1="200" y1="120" x2="200" y2="150"/><line x1="200" y1="196" x2="200" y2="250"/>
    <line x1="111" y1="150" x2="289" y2="150"/><line x1="92" y1="196" x2="308" y2="196"/>
    <line x1="114" y1="126" x2="286" y2="126"/><line x1="51" y1="244" x2="349" y2="244"/>
  </g>
  <!-- net -->
  <rect x="99" y="156" width="202" height="16" fill="url(#ctNet)"/>
  <line x1="99" y1="156" x2="301" y2="156" stroke="#f2f5ef" stroke-width="2"/>
  <line x1="99" y1="156" x2="99" y2="173" stroke="#cfd5cc" stroke-width="2.5"/>
  <line x1="301" y1="156" x2="301" y2="173" stroke="#cfd5cc" stroke-width="2.5"/>

  <!-- players (appear on motion) -->
  <g class="ct-player" fill="#f2f5ef">
    <circle cx="160" cy="203" r="5.5"/><path d="M153 228 156 210h8l3 18h-4l-1.5-8-1.5 8z"/><path d="M166 210l9-9" stroke="#f2f5ef" stroke-width="2" stroke-linecap="round"/><ellipse cx="177" cy="199" rx="3.5" ry="2.4" fill="none" stroke="#f2f5ef" stroke-width="1.4"/>
    <circle cx="236" cy="131" r="4"/><path d="M231 149 233 136h6l2 13h-3l-1-6-1 6z"/>
    <path d="M200 142l3 -3 3 3-3 1.5z" fill="#fff"/>
  </g>

  <!-- light cone + LED strip (ceiling) -->
  <polygon class="ct-cone" points="128,30 272,30 340,232 60,232" fill="url(#ctCone)"/>
  <ellipse class="ct-glow" cx="200" cy="30" rx="120" ry="14" fill="#e9ffb0" opacity=".25" style="filter:blur(6px)"/>
  <rect class="ct-strip" x="124" y="25" width="152" height="7" rx="3.5"/>
  <text class="ct-tag" x="200" y="15" text-anchor="middle">LED STRIP · RELAY 1</text>

  <!-- PIR + DHT22 on the left wall -->
  <circle class="ct-pulse" cx="46" cy="112" r="22" fill="none" stroke="#c8f05a" stroke-width="1.5"/>
  <circle class="ct-pulse p2" cx="46" cy="112" r="22" fill="none" stroke="#c8f05a" stroke-width="1.5"/>
  <rect x="36" y="104" width="20" height="16" rx="3" style="fill:var(--ct-box,#252c2e);stroke:rgba(var(--ink-rgb),.18)"/>
  <circle class="ct-pir" cx="46" cy="112" r="5.5"/>
  <text class="ct-tag" x="46" y="96" text-anchor="middle">PIR</text>
  <rect x="34" y="140" width="24" height="18" rx="3" fill="#e9ece6" style="stroke:rgba(var(--ink-rgb),.15)"/>
  <g stroke="#9aa39c" stroke-width="1"><line x1="38" y1="145" x2="54" y2="145"/><line x1="38" y1="149" x2="54" y2="149"/><line x1="38" y1="153" x2="54" y2="153"/></g>
  <text class="ct-tag" x="46" y="170" text-anchor="middle">DHT22</text>
  <text class="ct-temp ct-temp-val" x="46" y="186" text-anchor="middle">–</text>

  <!-- fan on the right wall -->
  <circle class="ct-fanring" cx="350" cy="104" r="21" style="fill:var(--ct-box,#1d2426);stroke:rgba(var(--ink-rgb),.22)" stroke-width="2"/>
  <g class="ct-blades" style="fill:var(--ct-blade,#c9d0c8)">
    <path d="M350 104c-2-8 1-15 6-16 4 0 4 7-3 13z"/><path d="M350 104c8-2 15 1 16 6 0 4-7 4-13-3z"/>
    <path d="M350 104c2 8-1 15-6 16-4 0-4-7 3-13z"/><path d="M350 104c-8 2-15-1-16-6 0-4 7-4 13 3z"/>
  </g>
  <circle cx="350" cy="104" r="3.5" style="fill:var(--ct-hub,#0d1112)"/>
  <g class="ct-air" stroke="#7fb3f0" stroke-width="1.6" fill="none" stroke-linecap="round">
    <path d="M326 96 Q300 92 280 100"/><path d="M326 108 Q298 108 274 118"/><path d="M328 120 Q304 126 286 138"/>
  </g>
  <text class="ct-tag" x="350" y="140" text-anchor="middle">FAN · RELAY 2</text>

  <!-- buzzer alarm -->
  <g class="ct-alarm">
    <rect x="2" y="2" width="396" height="270" rx="16" fill="none" stroke="#d03b3b" stroke-width="3"/>
    <circle cx="370" cy="30" r="12" fill="#d03b3b"/><path d="M370 23v8M370 35v.5" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>
  </g>
</svg>`;

  SC.court = function (el) {
    el.innerHTML = svg;
    const root = el.querySelector('svg');
    const tempEl = el.querySelector('.ct-temp-val');
    return function update(s) {
      root.classList.toggle('light-on', !!s.light);
      root.classList.toggle('fan-on', !!s.fan);
      root.classList.toggle('motion', !!s.motion);
      root.classList.toggle('alarm', !!s.buzzer);
      root.classList.toggle('offline', s.online === false);
      tempEl.textContent = s.temp === null || s.temp === undefined ? '–' : `${(+s.temp).toFixed(1)}°C`;
    };
  };
})();
