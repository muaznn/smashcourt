/* =====================================================================
   SmashCourt – hand-made SVG charts (no library, works offline).
   SC.charts.line / bar / gauge / ring / spark
   Rules: one y-axis per chart, hairline solid grid, 2px lines, dashed only
   for thresholds and the prediction, hover crosshair + tooltip.
   ===================================================================== */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const { esc, pad } = SC;

  function niceStep(range, target) {
    const raw = range / Math.max(1, target);
    const mag = 10 ** Math.floor(Math.log10(raw));
    const n = raw / mag;
    return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
  }
  function fmtTime(ms, spanMs) {
    const d = new Date(ms);
    if (spanMs > 2 * 86400000) return `${SC.DAYS[d.getDay()]} ${d.getDate()}`;
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  function fmtFull(ms) {
    const d = new Date(ms);
    return `${SC.DAYS[d.getDay()]} ${d.getDate()} ${SC.MONTHS[d.getMonth()]}, ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  /** Re-render on resize; returns an updater. */
  function mount(el, draw) {
    let opts = null;
    const ro = new ResizeObserver(() => opts && draw(el, opts));
    ro.observe(el);
    return (o) => { opts = o; draw(el, o); };
  }

  /* ------------------------------------------------------------------
     LINE  { series:[{name,color,unit,dp,data:[[ms,v],...]}], yMin, yMax,
             thresholds:[{value,label,color}], projection:{color,points:[[ms,v],[ms,v]]},
             bands:[{data:[[ms,lo,hi]],color}], markers:[{x,y,color,label}],
             gapMs, xMin, xMax, area }
     ------------------------------------------------------------------ */
  function drawLine(el, o) {
    const W = el.clientWidth || 600, H = el.clientHeight || 260;
    const m = { t: 14, r: 16, b: 26, l: 40 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const all = o.series.flatMap((s) => s.data.filter((p) => p[1] !== null));
    const proj = o.projection?.points || [];
    el.innerHTML = '';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', o.label || o.series.map((s) => s.name).join(', '));
    el.append(svg);

    if (!all.length) {
      svg.innerHTML = `<text class="empty-msg" x="${W / 2}" y="${H / 2}">${esc(o.empty || 'No readings in this period yet')}</text>`;
      return;
    }
    const xs = all.map((p) => p[0]).concat(proj.map((p) => p[0]));
    let ys = all.map((p) => p[1]).concat(proj.map((p) => p[1]));
    (o.thresholds || []).forEach((t) => ys.push(t.value));
    (o.bands || []).forEach((b) => b.data.forEach((p) => { if (p[1] !== null) ys.push(p[1], p[2]); }));
    const x0 = o.xMin ?? Math.min(...xs), x1 = o.xMax ?? Math.max(...xs);
    let y0 = o.yMin ?? Math.min(...ys), y1 = o.yMax ?? Math.max(...ys);
    const padY = (y1 - y0) * 0.12 || 1;
    if (o.yMin === undefined) y0 -= padY;
    if (o.yMax === undefined) y1 += padY;
    if (o.zero) y0 = 0;
    const step = niceStep(y1 - y0, 4);
    y0 = Math.floor(y0 / step) * step; y1 = Math.ceil(y1 / step) * step;
    const X = (v) => m.l + ((v - x0) / Math.max(1, x1 - x0)) * iw;
    const Y = (v) => m.t + ih - ((v - y0) / (y1 - y0 || 1)) * ih;

    let g = '';
    const dp = step < 1 ? (step < 0.1 ? 2 : 1) : 0;
    for (let v = y0; v <= y1 + 1e-9; v += step) {
      g += `<line class="grid-line" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/>`;
      g += `<text class="axis-text" x="${m.l - 8}" y="${Y(v) + 3.5}" text-anchor="end">${v.toFixed(dp)}</text>`;
    }
    const span = x1 - x0;
    const ticks = Math.max(2, Math.min(7, Math.floor(iw / 90)));
    for (let i = 0; i <= ticks; i++) {
      const v = x0 + (span * i) / ticks;
      g += `<text class="axis-text" x="${X(v)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === ticks ? 'end' : 'middle'}">${fmtTime(v, span)}</text>`;
    }
    // bands (e.g. mean ± 3σ)
    (o.bands || []).forEach((b) => {
      const pts = b.data.filter((p) => p[1] !== null);
      if (pts.length < 2) return;
      const top = pts.map((p) => `${X(p[0])},${Y(p[2])}`).join(' ');
      const bot = pts.slice().reverse().map((p) => `${X(p[0])},${Y(p[1])}`).join(' ');
      g += `<polygon points="${top} ${bot}" fill="${b.color}" opacity=".14"/>`;
    });
    // thresholds
    (o.thresholds || []).forEach((t) => {
      if (t.value < y0 || t.value > y1) return;
      g += `<line class="thr" x1="${m.l}" x2="${W - m.r}" y1="${Y(t.value)}" y2="${Y(t.value)}" stroke="${t.color}"/>`;
      g += `<text class="thr-label" x="${W - m.r - 4}" y="${Y(t.value) - 6}" text-anchor="end" fill="${t.color}">${esc(t.label)}</text>`;
    });
    // series paths (break the line where readings stop)
    const gap = o.gapMs || Infinity;
    o.series.forEach((s, si) => {
      let d = '', prev = null, areaD = '';
      let segStart = null;
      s.data.forEach((p) => {
        if (p[1] === null) { prev = null; return; }
        const cmd = prev && p[0] - prev[0] <= gap ? 'L' : 'M';
        if (cmd === 'M' && segStart && o.area && prev) areaD += `L${X(prev[0])},${Y(y0)}L${X(segStart[0])},${Y(y0)}Z`;
        if (cmd === 'M') segStart = p;
        d += `${cmd}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`;
        areaD += `${cmd}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`;
        prev = p;
      });
      if (o.area && prev && segStart) areaD += `L${X(prev[0])},${Y(y0)}L${X(segStart[0])},${Y(y0)}Z`;
      if (o.smooth) {               // Catmull-Rom curve through the points (used for the weekly power card)
        const P = s.data.filter((p) => p[1] !== null).map((p) => [X(p[0]), Y(p[1])]);
        if (P.length > 1) {
          const f = (n) => n.toFixed(1);
          d = `M${f(P[0][0])},${f(P[0][1])}`;
          for (let i = 0; i < P.length - 1; i++) {
            const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2;
            const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
            const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
            d += `C${f(c1[0])},${f(c1[1])} ${f(c2[0])},${f(c2[1])} ${f(p2[0])},${f(p2[1])}`;
          }
          areaD = `${d}L${f(P[P.length - 1][0])},${f(Y(y0))}L${f(P[0][0])},${f(Y(y0))}Z`;
        }
      }
      if (o.area && si === 0) {
        g += `<defs><linearGradient id="ar${el.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity="${o.areaOpacity ?? 0.16}"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient></defs>`;
        g += `<path d="${areaD}" fill="url(#ar${el.id})"/>`;
      }
      g += `<path class="series" d="${d}" stroke="${s.color}"/>`;
    });
    if (proj.length === 2) {
      g += `<path class="proj" d="M${X(proj[0][0])},${Y(proj[0][1])}L${X(proj[1][0])},${Y(proj[1][1])}" stroke="${o.projection.color}"/>`;
      g += `<circle cx="${X(proj[1][0])}" cy="${Y(proj[1][1])}" r="4.5" style="fill:var(--surface-solid,#0d1112)" stroke="${o.projection.color}" stroke-width="2"/>`;
    }
    (o.markers || []).forEach((mk) => {
      if (mk.x < x0 || mk.x > x1) return;
      g += `<circle cx="${X(mk.x)}" cy="${Y(mk.y)}" r="5" fill="${mk.color}" style="stroke:var(--surface-solid,#0d1112)" stroke-width="2"><title>${esc(mk.label || '')}</title></circle>`;
    });
    g += `<line class="xhair" y1="${m.t}" y2="${m.t + ih}" visibility="hidden"/>`;
    o.series.forEach((s) => { g += `<circle class="hover-dot" r="5" fill="${s.color}" visibility="hidden"/>`; });
    g += `<rect x="${m.l}" y="${m.t}" width="${iw}" height="${ih}" fill="transparent" class="hit"/>`;
    svg.innerHTML = g;

    // hover layer
    const tip = document.createElement('div');
    tip.className = 'tip'; tip.hidden = true; el.append(tip);
    const xh = svg.querySelector('.xhair');
    const dots = [...svg.querySelectorAll('.hover-dot')];
    const base = o.series[0].data;
    const move = (ev) => {
      const r = svg.getBoundingClientRect();
      const px = ((ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left) * (W / r.width);
      const t = x0 + ((px - m.l) / iw) * span;
      let best = null, bd = Infinity;
      base.forEach((p, i) => { const dd = Math.abs(p[0] - t); if (dd < bd) { bd = dd; best = i; } });
      if (best === null) return;
      const ts = base[best][0];
      xh.setAttribute('x1', X(ts)); xh.setAttribute('x2', X(ts)); xh.setAttribute('visibility', 'visible');
      let rows = '';
      o.series.forEach((s, si) => {
        const p = s.data[best] || s.data.find((q) => q[0] === ts);
        const v = p ? p[1] : null;
        if (v === null || v === undefined) { dots[si].setAttribute('visibility', 'hidden'); return; }
        dots[si].setAttribute('cx', X(ts)); dots[si].setAttribute('cy', Y(v)); dots[si].setAttribute('visibility', 'visible');
        rows += `<div class="r"><i style="background:${s.color}"></i>${esc(s.name)}<b>${(+v).toFixed(s.dp ?? 1)} ${esc(s.unit || '')}</b></div>`;
      });
      if (o.extraTip) rows += o.extraTip(best, ts) || '';
      tip.innerHTML = `<div class="t">${fmtFull(ts)}</div>${rows}`;
      tip.hidden = false;
      const left = (X(ts) / W) * r.width;
      tip.style.left = `${Math.min(Math.max(left, 80), r.width - 80)}px`;
      tip.style.top = `${(Math.min(...o.series.map((s) => { const p = s.data[best]; return p && p[1] !== null ? Y(p[1]) : ih; })) / H) * r.height}px`;
    };
    const leave = () => { tip.hidden = true; xh.setAttribute('visibility', 'hidden'); dots.forEach((d) => d.setAttribute('visibility', 'hidden')); };
    const hit = svg.querySelector('.hit');
    hit.addEventListener('mousemove', move);
    hit.addEventListener('touchmove', move, { passive: true });
    hit.addEventListener('touchstart', move, { passive: true });
    hit.addEventListener('mouseleave', leave);
    hit.addEventListener('touchend', () => setTimeout(leave, 1500));
  }

  /* ------------------------------------------------------------------
     BAR  { data:[{label, sub, value, tip}], color, unit, dp, highlight: index }
     ------------------------------------------------------------------ */
  function drawBar(el, o) {
    const W = el.clientWidth || 600, H = el.clientHeight || 240;
    const m = { t: 22, r: 8, b: 40, l: 40 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    el.innerHTML = '';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', o.label || 'Bar chart');
    el.append(svg);
    const max = Math.max(...o.data.map((d) => d.value), 0);
    const step = niceStep(max || 1, 4);
    const top = Math.max(step, Math.ceil(max / step) * step);
    const Y = (v) => m.t + ih - (v / top) * ih;
    let g = '';
    const dp = step < 1 ? 1 : 0;
    for (let v = 0; v <= top + 1e-9; v += step) {
      g += `<line class="grid-line" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/>`;
      g += `<text class="axis-text" x="${m.l - 8}" y="${Y(v) + 3.5}" text-anchor="end">${v.toFixed(dp)}</text>`;
    }
    const n = o.data.length;
    const slot = iw / n;
    const bw = Math.min(46, slot * 0.56);
    o.data.forEach((d, i) => {
      const cx = m.l + slot * i + slot / 2;
      const h = Math.max(d.value > 0 ? 3 : 0, ih - (Y(d.value) - m.t));
      const y = m.t + ih - h;
      const r = Math.min(4, bw / 2, h);
      const hl = o.highlight === i;
      const fill = hl ? o.color : o.color;
      const op = o.highlight === undefined || hl ? 1 : 0.55;
      // rounded top, square base
      g += `<path d="M${cx - bw / 2},${m.t + ih}V${y + r}Q${cx - bw / 2},${y} ${cx - bw / 2 + r},${y}H${cx + bw / 2 - r}Q${cx + bw / 2},${y} ${cx + bw / 2},${y + r}V${m.t + ih}Z" fill="${fill}" opacity="${op}"/>`;
      if (hl || n <= 8) g += `<text class="axis-text" x="${cx}" y="${y - 7}" text-anchor="middle" style="fill:var(--text-2)">${d.value.toFixed(o.dp ?? 1)}</text>`;
      g += `<text class="axis-text" x="${cx}" y="${H - 22}" text-anchor="middle" style="${hl ? 'fill:var(--text)' : ''}">${esc(d.label)}</text>`;
      if (d.sub) g += `<text class="axis-text" x="${cx}" y="${H - 8}" text-anchor="middle">${esc(d.sub)}</text>`;
      g += `<rect class="hit" data-i="${i}" x="${cx - slot / 2}" y="${m.t}" width="${slot}" height="${ih}" fill="transparent"/>`;
    });
    svg.innerHTML = g;
    const tip = document.createElement('div');
    tip.className = 'tip'; tip.hidden = true; el.append(tip);
    svg.querySelectorAll('.hit').forEach((h) => {
      const show = () => {
        const d = o.data[+h.dataset.i];
        const r = svg.getBoundingClientRect();
        const cx = m.l + slot * +h.dataset.i + slot / 2;
        tip.innerHTML = d.tip || `<div class="t">${esc(d.label)}</div><div class="r"><i style="background:${o.color}"></i>${esc(o.name || '')}<b>${d.value.toFixed(o.dp ?? 1)} ${esc(o.unit || '')}</b></div>`;
        tip.hidden = false;
        tip.style.left = `${Math.min(Math.max((cx / W) * r.width, 90), r.width - 90)}px`;
        tip.style.top = `${(Y(d.value) / H) * r.height}px`;
      };
      h.addEventListener('mouseenter', show);
      h.addEventListener('touchstart', show, { passive: true });
      h.addEventListener('mouseleave', () => { tip.hidden = true; });
    });
  }

  /* ------------------------------------------------------------------
     GAUGE  semicircle  { value, min, max, marks:[{v,label,color}], color }
     ------------------------------------------------------------------ */
  function gauge(el, o) {
    const W = 300, H = 170, cx = 150, cy = 152, R = 128, sw = 18;
    const ang = (v) => Math.PI * (1 - (Math.min(o.max, Math.max(o.min, v)) - o.min) / (o.max - o.min));
    const pt = (a, r) => [cx + r * Math.cos(a), cy - r * Math.sin(a)];
    const arc = (a0, a1, r) => { const [x0, y0] = pt(a0, r), [x1, y1] = pt(a1, r); return `M${x0},${y0}A${r},${r} 0 ${a0 - a1 > Math.PI ? 1 : 0} 1 ${x1},${y1}`; };
    let g = `<defs><linearGradient id="gg${el.id}" x1="0" x2="1"><stop offset="0" style="stop-color:var(--g1,#3987e5)"/><stop offset=".55" style="stop-color:var(--g2,#c8f05a)"/><stop offset="1" style="stop-color:var(--g3,#e0662f)"/></linearGradient></defs>`;
    g += `<path d="${arc(Math.PI, 0, R)}" style="stroke:var(--track,rgba(255,255,255,.08))" stroke-width="${sw}" fill="none" stroke-linecap="round"/>`;
    // ticks
    for (let i = 0; i <= 40; i++) {
      const a = Math.PI * (1 - i / 40);
      const [x0, y0] = pt(a, R - sw / 2 - 8), [x1, y1] = pt(a, R - sw / 2 - (i % 5 ? 12 : 16));
      g += `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" style="stroke:rgba(var(--ink-rgb),${i % 5 ? 0.12 : 0.3})" stroke-width="1.2"/>`;
    }
    if (o.value !== null && o.value !== undefined) {
      g += `<path d="${arc(Math.PI, ang(o.value), R)}" stroke="url(#gg${el.id})" stroke-width="${sw}" fill="none" stroke-linecap="round" style="filter:var(--ring-glow,drop-shadow(0 0 8px rgba(200,240,90,.35)))"/>`;
      const [kx, ky] = pt(ang(o.value), R);
      g += `<circle cx="${kx}" cy="${ky}" r="7" style="fill:var(--knob,#f4f7ef);stroke:var(--surface-solid,#0d1112)" stroke-width="3"/>`;
    }
    (o.marks || []).forEach((mk) => {
      const a = ang(mk.v);
      const [x0, y0] = pt(a, R + sw / 2 + 2), [x1, y1] = pt(a, R + sw / 2 + 10), [tx, ty] = pt(a, R + sw / 2 + 22);
      g += `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="${mk.color}" stroke-width="2.5" stroke-linecap="round"/>`;
      g += `<text x="${tx}" y="${ty + 3}" text-anchor="middle" font-size="10.5" font-weight="800" fill="${mk.color}">${esc(mk.label)}</text>`;
    });
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label || '')}">${g}</svg>`;
  }

  /* ------------------------------------------------------------------
     RING  Court Health: centre score ring + outer ring split in three
     { score, parts:[{label, value, color}] }
     ------------------------------------------------------------------ */
  function ring(el, o) {
    const S = 200, c = 100;
    const arcPath = (r, a0, a1) => {
      const p = (a) => [c + r * Math.sin(a), c - r * Math.cos(a)];
      const [x0, y0] = p(a0), [x1, y1] = p(a1);
      return `M${x0},${y0}A${r},${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1},${y1}`;
    };
    let g = '';
    const rIn = 62, rOut = 86;
    g += `<circle cx="${c}" cy="${c}" r="${rIn}" fill="none" style="stroke:var(--track,rgba(255,255,255,.08))" stroke-width="10"/>`;
    const sc = Math.max(0, Math.min(100, o.score || 0));
    if (sc > 0) g += `<path d="${arcPath(rIn, 0, Math.min(2 * Math.PI - 0.001, (sc / 100) * 2 * Math.PI))}" fill="none" stroke-width="10" stroke-linecap="round" style="stroke:var(--ring-main,#c8f05a);filter:var(--ring-glow,drop-shadow(0 0 6px rgba(200,240,90,.45)))"/>`;
    const gapA = 0.1, third = (2 * Math.PI) / 3;
    o.parts.forEach((p, i) => {
      const a0 = i * third + gapA / 2 - Math.PI / 3, a1 = a0 + third - gapA;
      g += `<path d="${arcPath(rOut, a0, a1)}" fill="none" style="stroke:var(--track,rgba(255,255,255,.08))" stroke-width="5" stroke-linecap="round"/>`;
      const v = Math.max(0, Math.min(100, p.value));
      if (v > 0) g += `<path d="${arcPath(rOut, a0, a0 + (a1 - a0) * (v / 100))}" fill="none" stroke="${p.color}" stroke-width="5" stroke-linecap="round"/>`;
      // curved label, like the reference ring
      const lr = 97, mid = (a0 + a1) / 2, bottom = Math.cos(mid) < 0;
      const la0 = mid - 0.5, la1 = mid + 0.5;
      const pth = bottom
        ? (() => { const q = (a) => [c + lr * Math.sin(a), c - lr * Math.cos(a)]; const [x1, y1] = q(la1), [x0, y0] = q(la0); return `M${x1},${y1}A${lr},${lr} 0 0 0 ${x0},${y0}`; })()
        : arcPath(lr, la0, la1);
      g += `<path id="rl${el.id}${i}" d="${pth}" fill="none"/>`;
      g += `<text font-size="8" font-weight="800" letter-spacing="1.6" fill="var(--muted)" dy="${bottom ? 7 : 0}"><textPath href="#rl${el.id}${i}" startOffset="50%" text-anchor="middle">${esc(p.label.toUpperCase())}</textPath></text>`;
    });
    el.innerHTML = `<svg viewBox="-6 -6 ${S + 12} ${S + 12}" role="img" aria-label="Court health ${sc} of 100">${g}</svg>`;
  }

  /* ------------------------------------------------------------------
     SPARK  tiny line, no axes { data:[v...], color }
     ------------------------------------------------------------------ */
  function spark(el, o) {
    const W = 120, H = 36;
    const d = o.data.filter((v) => v !== null);
    if (d.length < 2) { el.innerHTML = ''; return; }
    const mn = Math.min(...d), mx = Math.max(...d);
    const X = (i) => (i / (d.length - 1)) * W, Y = (v) => H - 4 - ((v - mn) / (mx - mn || 1)) * (H - 8);
    const path = d.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('');
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:100%" aria-hidden="true"><path d="${path}" fill="none" stroke="${o.color}" stroke-width="2" stroke-linecap="round" vector-effect="non-scaling-stroke"/><circle cx="${X(d.length - 1)}" cy="${Y(d[d.length - 1])}" r="3" fill="${o.color}"/></svg>`;
  }

  SC.charts = {
    line: (el) => mount(el, drawLine),
    bar: (el) => mount(el, drawBar),
    gauge, ring, spark,
  };
})();
