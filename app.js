/* Screens of the demo. All computation is in engine.js. */
(function () {
  'use strict';
  const E = Engine, A = E.ATTRS;
  const NMAX = 20000;
  const SIZES = [200, 500, 2000, 5000, 20000];
  const RATES = [0.05, 0.1, 0.2, 0.3];
  const CURVE = [250, 500, 1000, 2000, 5000, 10000, 20000];
  const CAT = ['education', 'job', 'skills'];
  const $ = id => document.getElementById(id);

  let REL = Object.keys(E.RELATIONS); // the relations of the current dataset: two, or one relation from a file
  // the seeds of the first random m-graphs of the relations of each dataset
  const FIRST = { jobs: [153616, 143073], hospital: [21022, 22023], school: [31003, 32012], file: [41002] };
  let files = null; // the dataset that was made from a file, if any

  const relState = () => ({ preset: 'random', mg: null, undo: null, draws: 0, learned: null, learnedKey: '', use: 'provided' });
  const state = {
    dataset: 'jobs', file: null, askFile: false,
    seed: 205, rate: 0.2, n: 2000, nulls: 'nonrep', active: REL[0],
    rels: {},
    tab: 'relation', showComplete: false, missY: 'income', missX: 'job',
    // rel is the relation of a single-relation query, or the left relation of a join, union or difference
    q: null, s: null,
    costs: { education: 1, job: 1, skills: 1, income: 2 },
    marY: '',
  };
  function startQueries() {
    state.q = { form: 'single', kind: 'agg', rel: REL[0], fn: 'avg', conds: [null, null], groupBy: '', out: ['job', 'skills'], on: ['job', 'skills'], op: 'except', alpha: 0.05, detail: 0 };
    state.s = { rel: REL[0], kind: 'avg', conds: [null, null], H: 133, alpha: 0.25, op: '>=', c: null };
  }
  REL.forEach(name => { state.rels[name] = relState(); });
  startQueries();

  let W = {};
  let memo = {};
  // the m-graph that the methods use: the provided one or the learned one
  const mgOf = name => (state.rels[name].use === 'learned' ? state.rels[name].learned : state.rels[name].mg);
  function world() {
    REL.forEach(name => {
      const w = W[name] || (W[name] = {}), rel = state.rels[name];
      const mg = rel.mg, key = state.seed + '|' + E.mgKey(mg).split('#')[1];
      if (!w.pool || w.poolKey !== key) { w.pool = E.generate(state.seed, NMAX, name, mg.deps); w.poolKey = key; }
      state.n = Math.min(state.n, w.pool.N);
      w.ds = E.inject(w.pool, mg, state.rate, state.nulls);
      // a learned m-graph is dropped when the relation or its missing values change
      const learnedKey = state.seed + '|' + E.mgKey(mg) + '|' + state.rate;
      if (rel.learnedKey !== learnedKey) { rel.learned = null; rel.use = 'provided'; rel.learnedKey = learnedKey; }
      if (rel.use === 'learned') w.ds.mg = E.cloneMg(rel.learned);
      w.stats = E.nullStats(w.ds, state.n);
      // null symbols are numbered in the order in which they appear in the relation
      w.sym = new Map();
      for (let i = 0; i < state.n; i++) for (const a of A) if (w.ds.miss[a][i] && !w.sym.has(w.ds.sym[a][i])) w.sym.set(w.ds.sym[a][i], w.sym.size + 1);
    });
    memo = {};
  }
  const other = name => REL.find(r => r !== name) || name;
  const single = () => REL.length === 1;
  const fromFile = () => state.dataset === 'file';
  // the dependencies of a relation from a file are unknown, so its m-graph contains all of them
  const allDeps = () => E.DEP_OPTIONS.map(e => e.slice());
  // a random m-graph in which the attributes are factorizable; another one at every draw
  function drawMg(name) {
    const rel = state.rels[name];
    rel.draws++; rel.preset = 'random'; rel.undo = null;
    // the first m-graph of each relation is fixed; later ones depend on the data draw and on the number of draws
    rel.mg = E.randomMg(FIRST[state.dataset][REL.indexOf(name)] + 7919 * (state.seed - 205) + 13 * (rel.draws - 1), fromFile() ? allDeps() : undefined);
  }
  function presetMg(id) {
    const mg = E.cloneMg(E.PRESETS[id]);
    return fromFile() ? E.cloneMg({ incomplete: mg.incomplete, causes: mg.causes, deps: allDeps() }) : mg;
  }
  function openDataset(id) {
    state.dataset = id; state.askFile = false;
    E.useDataset(id === 'file' ? files : E.DATASETS[id]);
    REL = Object.keys(E.RELATIONS);
    W = {}; state.rels = {}; REL.forEach(name => { state.rels[name] = relState(); });
    state.active = REL[0]; state.missX = 'job'; state.missY = 'income'; state.marY = '';
    startQueries();
    REL.forEach(drawMg);
    world();
  }

  const valueOf = name => E.RELATIONS[name].value;
  const lab = (name, a) => (a === 'income' ? valueOf(name) : E.NAMES[a]);
  const nameOf = a => E.NAMES[a]; // a categorical attribute has the same name in all relations of a dataset

  // ------------------------------------------------------------ formatting
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const withUnit = (v, text) => (v < 0 ? '−' : '') + E.UNIT.pre + text.replace('-', '') + E.UNIT.post;
  const money = v => (isFinite(v) ? withUnit(v, String(+v.toFixed(1))) : 'n/a');
  const tickMoney = v => withUnit(v, String(+v.toFixed(2)));
  // a sum of the numeric attribute
  const total = v => (!isFinite(v) ? 'n/a' : E.UNIT.post === 'K' ? E.UNIT.pre + (+(v / 1000).toFixed(1)).toLocaleString('en-US') + 'M' : Math.round(v).toLocaleString('en-US'));
  const pct = (v, d) => (isFinite(v) ? (100 * v).toFixed(d === undefined ? 1 : d) + '%' : 'n/a');
  const int = v => Math.round(v).toLocaleString('en-US');
  const setOf = arr => (arr.length ? '{' + arr.join(', ') + '}' : '∅');
  const attrSet = (name, arr) => setOf(arr.map(a => lab(name, a)));
  const R = a => 'R<sub>' + a + '</sub>';
  const valName = (a, v) => E.DOMAIN[a][v];
  const accuracy = (est, truth) => 1 - Math.abs(est - truth) / Math.abs(truth);
  const theta = c => (c ? [c] : []);
  const predLabel = (name, p) => (p.attr === 'income'
    ? valueOf(name) + ' ' + (p.op === '>=' ? '≥ ' : '< ') + E.INCOME_EDGES[p.value] + E.UNIT.post
    : lab(name, p.attr) + ' = ' + valName(p.attr, p.value));
  const factorsText = (name, fs) => '[' + fs.map(f => '(' + setOf(f.Z.map(a => lab(name, a))) + ', ' + setOf(f.X.map(a => lab(name, a))) + ')').join(', ') + ']';
  const chainText = (name, chain) => factorsText(name, chain.map(f => ({ Z: [f.A], X: f.X })));
  const trim = v => String(+v.toFixed(2));
  const kw = s => '<span class="kw">' + s + '</span>';

  function niceTicks(min, max, count) {
    const raw = (max - min || 1) / count, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag, step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
    const ticks = [];
    for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + step * 1e-9; v += step) ticks.push(+(Math.round(v / step) * step).toFixed(6));
    return ticks;
  }

  // --------------------------------------------------------------- m-graph
  let svgCount = 0;
  // the layout follows Figure 1 of the paper; the missingness mechanisms are in the bottom row
  const POS = {
    education: [180, 40], job: [180, 108], skills: [84, 156], income: [276, 156],
    R_education: [300, 40], R_skills: [84, 256], R_job: [180, 256], R_income: [276, 256],
  };
  const LAB = {
    education: [0, -17, 'middle'], job: [16, 4, 'start'], skills: [-16, 4, 'end'], income: [16, 4, 'start'],
    R_education: [0, -14, 'middle'], R_job: [0, 23, 'middle'], R_skills: [0, 23, 'middle'], R_income: [0, 23, 'middle'],
  };
  const BEND = { 'education>R_job': 60, 'skills>R_education': 50 };
  /* opt.name: the relation, for the name of its numeric attribute.
     opt.before: the m-graph before a repair; what the repair removes is drawn faintly.
     opt.hot: MNAR edges to stress, as 'A>B' for A -> R_B.
     opt.only: the attributes to draw; the other attributes and their edges are left out.
     Two attributes are drawn side by side, with the mechanism of the right one above and the
     mechanism of the left one below, so that the curved edges do not cross. */
  function mgraph(mg, opt) {
    opt = opt || {};
    const name = opt.name || REL[0];
    // long names of the columns of a file are shortened; the tooltip has the full name
    const short = (n, text) => { const k = { skills: 10, income: 10 }[n] || 15; return esc(text.length > k ? text.slice(0, k - 1) + '…' : text); };
    const id = 'mg' + (++svgCount), base = opt.before || mg, hot = opt.hot || [], drawn = A.filter(a => !opt.only || opt.only.includes(a));
    const rad = n => (n.slice(0, 2) === 'R_' ? 7 : 10);
    const two = opt.only && drawn.length === 2, l = drawn[0], r = drawn[1];
    const pos = two ? { [l]: [44, 112], [r]: [164, 112], ['R_' + r]: [104, 30], ['R_' + l]: [104, 194] } : POS;
    const labels = two ? { [l]: [0, 27, 'middle'], [r]: [0, -17, 'middle'], ['R_' + r]: [13, 4, 'start'], ['R_' + l]: [-13, 4, 'end'] } : LAB;
    const edge = (u, v, cls, marker) => {
      const p = pos[u], q = pos[v];
      if (two && v.slice(0, 2) === 'R_' && v !== 'R_' + u) { // a quarter of an ellipse from the attribute to the mechanism of the other one
        const up = q[1] < p[1] ? -1 : 1, side = q[0] > p[0] ? 1 : -1, sy = p[1] + up * (rad(u) + 1), ex = q[0] - side * (rad(v) + 6), k = 0.55;
        return `<path class="${cls}" d="M${p[0]},${sy} C${p[0]},${(sy + (q[1] - sy) * k).toFixed(1)} ${(ex - (ex - p[0]) * k).toFixed(1)},${q[1]} ${ex},${q[1]}" marker-end="url(#${id}${marker})"/>`;
      }
      const dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
      const sx = p[0] + ux * (rad(u) + 1), sy = p[1] + uy * (rad(u) + 1);
      const ex = q[0] - ux * (rad(v) + 6), ey = q[1] - uy * (rad(v) + 6);
      const b = BEND[u + '>' + v];
      const d = b ? `M${sx.toFixed(1)},${sy.toFixed(1)} Q${((sx + ex) / 2 - uy * b).toFixed(1)},${((sy + ey) / 2 + ux * b).toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}`
        : `M${sx.toFixed(1)},${sy.toFixed(1)} L${ex.toFixed(1)},${ey.toFixed(1)}`;
      return `<path class="${cls}" d="${d}" marker-end="url(#${id}${marker})"/>`;
    };
    const head = (k, color) => `<marker id="${id}${k}" viewBox="0 0 10 10" refX="5" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto"><path d="M0,1.5 L9,5 L0,8.5 z" style="fill:var(${color})"/></marker>`;
    let box = [0, 0, 360, 290];
    if (opt.only) { // the smallest box with the drawn nodes and their labels
      const xs = [], ys = [];
      drawn.forEach(a => [a].concat(base.incomplete[a] ? ['R_' + a] : []).forEach(n => {
        const p = pos[n], at = labels[n], wide = short(n, lab(name, a)).length * 8 + (n === a ? 0 : 6), x = p[0] + at[0];
        const from = at[2] === 'start' ? x : at[2] === 'end' ? x - wide : x - wide / 2;
        xs.push(p[0] - 12, p[0] + 12, from, from + wide); ys.push(p[1] - 14, p[1] + 14, p[1] + at[1] - 17, p[1] + at[1] + 9);
      }));
      const x0 = Math.min.apply(null, xs), y0 = Math.min.apply(null, ys);
      box = [x0, y0, Math.max.apply(null, xs) - x0, Math.max.apply(null, ys) - y0].map(Math.round);
    }
    let out = `<svg class="mgraph" viewBox="${box.join(' ')}" role="img" aria-label="${opt.only ? 'part of the ' : ''}m-graph of the relation ${name}"><defs>${head('d', '--ink-3')}${head('c', '--accent')}</defs>`;
    base.deps.forEach(e => { if (drawn.includes(e[0]) && drawn.includes(e[1])) out += edge(e[0], e[1], 'dep', 'd'); });
    drawn.forEach(y => {
      if (!base.incomplete[y]) return;
      const gone = mg.incomplete[y] ? '' : ' gone';
      (base.causes[y] || []).filter(x => drawn.includes(x)).forEach(x => {
        const isHot = hot.includes(x + '>' + y);
        out += edge(x, 'R_' + y, 'cause' + (isHot ? ' hot' : '') + gone, 'c');
      });
    });
    const label = (n, text, cls) => {
      const p = pos[n], at = labels[n];
      return `<text class="${cls}" x="${p[0] + at[0]}" y="${p[1] + at[1]}" text-anchor="${at[2]}">${text}</text>`;
    };
    drawn.forEach(a => {
      const t = E.attrType(mg, a), f = E.factorizationOf(mg, a);
      const fill = t === 'complete' ? '--surface' : '--' + t.toLowerCase();
      const tip = lab(name, a) + ': ' + t + (f ? (f.factorizable ? '\nfactorization ' + factorsText(name, f.factors) : '\nnon-factorizable') : '');
      out += `<circle class="node" cx="${pos[a][0]}" cy="${pos[a][1]}" r="10" style="fill:var(${fill})" data-tip="${esc(tip)}"/>` + label(a, short(a, lab(name, a)), '');
      if (base.incomplete[a]) {
        const gone = mg.incomplete[a] ? '' : ' gone';
        out += `<circle class="rnode${gone}" cx="${pos['R_' + a][0]}" cy="${pos['R_' + a][1]}" r="7" data-tip="Missingness mechanism of ${lab(name, a)}"/>` +
          label('R_' + a, `R<tspan dy="3" font-size="10.5">${short('R_' + a, lab(name, a))}</tspan>`, 'rlabel' + gone);
      }
    });
    return out + '</svg>';
  }
  const graphLegend = () => `<div class="legend">
    <span><i class="dot MCAR"></i>MCAR</span><span><i class="dot MAR"></i>MAR</span><span><i class="dot MNAR"></i>MNAR</span><span><i class="dot complete"></i>complete</span>
    <span><i class="key-line"></i>dependency</span><span><i class="key-line cause"></i>cause of missingness</span></div>`;

  // ---------------------------------------------------------------- charts
  const roundedBar = (x, y, w, h) => (w < 5 ? `M${x},${y} h${Math.max(w, 1)} v${h} h${-Math.max(w, 1)} z`
    : `M${x},${y} h${w - 4} a4,4 0 0 1 4,4 v${h - 8} a4,4 0 0 1 -4,4 h${-(w - 4)} z`);

  // horizontal bars; every row has one or two bars
  function barChart(rows, fmt) {
    const Wd = 680, left = 150, right = 80, thick = 12, gap = 2;
    const per = rows[0].bars.length, rowH = per * thick + (per - 1) * gap + 16;
    const max = Math.max.apply(null, rows.map(r => Math.max.apply(null, r.bars.map(b => b.value)))) || 1;
    const ticks = niceTicks(0, max, 4), top = ticks[ticks.length - 1] >= max ? ticks[ticks.length - 1] : max;
    const x = v => left + v / top * (Wd - left - right);
    const H = rows.length * rowH + 28;
    let out = `<div class="scroll"><svg class="chart" viewBox="0 0 ${Wd} ${H}" role="img">`;
    ticks.forEach(t => { out += `<line class="grid" x1="${x(t)}" x2="${x(t)}" y1="0" y2="${H - 24}"/><text x="${x(t)}" y="${H - 8}" text-anchor="middle">${fmt(t)}</text>`; });
    rows.forEach((r, i) => {
      const y0 = i * rowH + 8;
      out += `<text class="lab" x="${left - 10}" y="${y0 + (rowH - 16) / 2 + 4}" text-anchor="end">${esc(r.label)}</text>`;
      r.bars.forEach((b, k) => {
        const y = y0 + k * (thick + gap), w = x(b.value) - left;
        out += `<path class="${b.cls}" d="${roundedBar(left, y, w, thick)}" data-tip="${esc(b.tip)}"/><text class="val" x="${left + w + 6}" y="${y + thick - 2}">${fmt(b.value)}</text>`;
      });
    });
    return out + `<line class="axis" x1="${left}" x2="${left}" y1="0" y2="${H - 24}"/></svg></div>`;
  }

  // one line per answer: ground truth as a tick, SQL semantics and CADE as dots, the interval as a whisker
  function stripChart(rows) {
    const Wd = 680, left = 124, right = 26, rowH = 36, top = 6;
    const vals = [];
    rows.forEach(r => [r.truth, r.sql, r.est, r.lo, r.hi].forEach(v => { if (isFinite(v)) vals.push(v); }));
    let min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    const pad = (max - min) * 0.1 || max * 0.05 || 1;
    min = min >= 0 ? Math.max(0, min - pad) : min - pad; max += pad;
    const x = v => left + (v - min) / (max - min) * (Wd - left - right);
    const H = top + rows.length * rowH + 28, base = top + rows.length * rowH;
    let out = `<div class="scroll"><svg class="chart" viewBox="0 0 ${Wd} ${H}" role="img" aria-label="Answers of SQL semantics and CADE against the ground truth">`;
    niceTicks(min, max, 6).forEach(t => { out += `<line class="grid" x1="${x(t)}" x2="${x(t)}" y1="${top}" y2="${base}"/><text x="${x(t)}" y="${base + 18}" text-anchor="middle">${tickMoney(t)}</text>`; });
    rows.forEach((r, i) => {
      const y = top + i * rowH + rowH / 2;
      out += `<text class="lab" x="${left - 14}" y="${y + 4}" text-anchor="end">${esc(r.label)}</text>`;
      if (isFinite(r.est)) out += `<line class="cade-line" x1="${x(r.lo)}" x2="${x(r.hi)}" y1="${y}" y2="${y}"/><line class="cade-line" x1="${x(r.lo)}" x2="${x(r.lo)}" y1="${y - 5}" y2="${y + 5}"/><line class="cade-line" x1="${x(r.hi)}" x2="${x(r.hi)}" y1="${y - 5}" y2="${y + 5}"/>`;
      if (isFinite(r.truth)) out += `<rect class="truth" x="${x(r.truth) - 1.5}" y="${y - 11}" width="3" height="22" data-tip="Ground truth: ${money(r.truth)}"/>`;
      if (isFinite(r.sql)) out += `<circle class="sql-dot" cx="${x(r.sql)}" cy="${y}" r="5.5" data-tip="SQL semantics: ${money(r.sql)}"/>`;
      if (isFinite(r.est)) out += `<circle class="cade-dot" cx="${x(r.est)}" cy="${y}" r="5.5" data-tip="CADE: ${money(r.est)}\ninterval ${money(r.lo)} to ${money(r.hi)}"/>`;
    });
    return out + `<line class="axis" x1="${left}" x2="${Wd - right}" y1="${base}" y2="${base}"/></svg></div>`;
  }
  const answerLegend = () => `<div class="legend"><span><i class="key-tick"></i>ground truth (complete relations)</span><span><i class="key-dot sql"></i>SQL semantics</span><span><i class="key-dot cade"></i>CADE with its confidence interval</span></div>`;

  function convergenceChart(pts, n) {
    const Wd = 680, H = 262, l = 62, r = 20, t = 18, b = 46;
    const lx = v => Math.log(v), x0 = lx(pts[0].n), x1 = lx(pts[pts.length - 1].n);
    const x = v => l + (lx(v) - x0) / (x1 - x0) * (Wd - l - r);
    const vals = [];
    pts.forEach(p => [p.truth, p.sql, p.est, p.lo, p.hi].forEach(v => { if (isFinite(v)) vals.push(v); }));
    let min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    const pad = (max - min) * 0.08 || 1; min -= pad; max += pad;
    const y = v => t + (max - v) / (max - min) * (H - t - b);
    const path = key => pts.filter(p => isFinite(p[key])).map((p, i) => (i ? 'L' : 'M') + x(p.n).toFixed(1) + ',' + y(p[key]).toFixed(1)).join(' ');
    let out = `<div class="scroll"><svg class="chart" viewBox="0 0 ${Wd} ${H}" role="img" aria-label="Answers as the relations grow">`;
    niceTicks(min, max, 5).forEach(v => { out += `<line class="grid" x1="${l}" x2="${Wd - r}" y1="${y(v)}" y2="${y(v)}"/><text x="${l - 8}" y="${y(v) + 4}" text-anchor="end">${tickMoney(v)}</text>`; });
    pts.forEach(p => { out += `<text x="${x(p.n)}" y="${H - b + 18}" text-anchor="middle">${p.n >= 1000 ? p.n / 1000 + 'K' : p.n}</text>`; });
    out += `<text x="${(l + Wd - r) / 2}" y="${H - 8}" text-anchor="middle">number of tuples in each relation</text>`;
    if (n >= pts[0].n && n <= pts[pts.length - 1].n) {
      const last = n === pts[pts.length - 1].n;
      out += `<line class="axis" x1="${x(n)}" x2="${x(n)}" y1="${t - 4}" y2="${H - b}"/><text x="${x(n) + (last ? -5 : 5)}" y="${t + 4}" text-anchor="${last ? 'end' : 'start'}">current size</text>`;
    }
    const ok = pts.filter(p => isFinite(p.est));
    if (ok.length > 1) out += `<path class="band" d="${ok.map((p, i) => (i ? 'L' : 'M') + x(p.n).toFixed(1) + ',' + y(p.hi).toFixed(1)).join(' ')} ${ok.slice().reverse().map(p => 'L' + x(p.n).toFixed(1) + ',' + y(p.lo).toFixed(1)).join(' ')} z"/>`;
    out += `<path class="truth-line" d="${path('truth')}"/><path class="sql-line" d="${path('sql')}"/><path class="cade-line" d="${path('est')}"/>`;
    pts.forEach(p => {
      if (isFinite(p.sql)) out += `<circle class="sql-dot" cx="${x(p.n)}" cy="${y(p.sql)}" r="4.5"/>`;
      if (isFinite(p.est)) out += `<circle class="cade-dot" cx="${x(p.n)}" cy="${y(p.est)}" r="4.5"/>`;
    });
    pts.forEach((p, i) => {
      const a = i ? (x(pts[i - 1].n) + x(p.n)) / 2 : l, c = i < pts.length - 1 ? (x(p.n) + x(pts[i + 1].n)) / 2 : Wd - r;
      const tip = `${int(p.n)} tuples\nGround truth: ${money(p.truth)}\nSQL semantics: ${money(p.sql)}` + (isFinite(p.est) ? `\nCADE: ${money(p.est)} (${money(p.lo)} to ${money(p.hi)})` : '');
      out += `<rect class="hit" x="${a}" y="${t}" width="${c - a}" height="${H - t - b}" data-tip="${esc(tip)}"/>`;
    });
    return out + `<line class="axis" x1="${l}" x2="${Wd - r}" y1="${H - b}" y2="${H - b}"/></svg></div>`;
  }
  const curveLegend = () => `<div class="legend"><span><i class="key-line" style="border-color:var(--ink)"></i>ground truth</span><span><i class="key-dot sql"></i>SQL semantics</span><span><i class="key-dot cade"></i>CADE</span></div>`;

  function histogram(answers, o) {
    const Wd = 680, H = 252, l = 44, r = 20, t = 44, b = 34;
    const vals = Array.from(answers).filter(isFinite);
    let min = Math.min.apply(null, vals.concat([o.truth])), max = Math.max.apply(null, vals.concat([o.truth]));
    let width;
    if (o.isInt && max - min <= 40) { width = 1; min -= 0.5; max += 0.5; }
    else { const padv = (max - min) * 0.04 || 1; min -= padv; max += padv; width = (max - min) / 24; }
    const bins = new Array(Math.max(1, Math.round((max - min) / width))).fill(0);
    vals.forEach(v => { bins[Math.min(bins.length - 1, Math.floor((v - min) / width))]++; });
    const top = Math.max.apply(null, bins);
    const x = v => l + (v - min) / (max - min) * (Wd - l - r), y = c => t + (1 - c / top) * (H - t - b);
    let out = `<div class="scroll"><svg class="chart" viewBox="0 0 ${Wd} ${H}" role="img" aria-label="Answers of the query on the sampled repairs">`;
    const cx = Math.min(Wd - r, Math.max(l, x(o.c)));
    const ea = o.op === '>=' ? cx : l, eb = o.op === '>=' ? Wd - r : cx;
    if (eb > ea) out += `<rect class="event" x="${ea}" y="${t - 14}" width="${eb - ea}" height="${H - b - t + 14}"/><text class="lab" x="${o.op === '>=' ? Wd - r - 6 : l + 6}" y="${t - 1}" text-anchor="${o.op === '>=' ? 'end' : 'start'}">event A</text>`;
    niceTicks(0, top, 3).forEach(c => { out += `<line class="grid" x1="${l}" x2="${Wd - r}" y1="${y(c)}" y2="${y(c)}"/><text x="${l - 8}" y="${y(c) + 4}" text-anchor="end">${c}</text>`; });
    niceTicks(min, max, 7).forEach(v => { out += `<text x="${x(v)}" y="${H - b + 18}" text-anchor="middle">${o.fmt(v)}</text>`; });
    bins.forEach((c, i) => {
      if (!c) return;
      const a = x(min + i * width) + 1, w = Math.max(1, x(min + (i + 1) * width) - 1 - a);
      const range = o.isInt && width === 1 ? o.fmt(Math.round(min + i + 0.5)) : o.fmt(min + i * width) + ' to ' + o.fmt(min + (i + 1) * width);
      out += `<rect class="cade-fill" x="${a.toFixed(1)}" y="${y(c).toFixed(1)}" width="${w.toFixed(1)}" height="${(H - b - y(c)).toFixed(1)}" rx="2" data-tip="${esc(range + '\n' + c + ' of ' + vals.length + ' repairs')}"/>`;
    });
    const tx = x(o.truth), right = tx > (l + Wd - r) / 2;
    out += `<line class="truth-line" x1="${tx}" x2="${tx}" y1="20" y2="${H - b}"/><text class="lab" x="${tx}" y="13" text-anchor="${right ? 'end' : 'start'}">complete relation: ${o.fmt(o.truth)}</text>`;
    return out + `<line class="axis" x1="${l}" x2="${Wd - r}" y1="${H - b}" y2="${H - b}"/></svg></div>`;
  }

  // probability of each possible answer of a min or max query
  function answerChart(rows, truth, sql) {
    const Wd = 680, H = 236, l = 48, r = 24, t = 16, b = 40;
    const xs = rows.map(p => p.y).concat([truth, sql].filter(isFinite));
    let min = Math.min.apply(null, xs), max = Math.max.apply(null, xs);
    const pad = (max - min) * 0.08 || max * 0.1 || 1; min = min >= 0 ? Math.max(0, min - pad) : min - pad; max += pad;
    const top = Math.max.apply(null, rows.map(p => p.pmf));
    const x = v => l + (v - min) / (max - min) * (Wd - l - r), y = v => t + (1 - v / top) * (H - t - b), base = H - b;
    let out = `<div class="scroll"><svg class="chart" viewBox="0 0 ${Wd} ${H}" role="img" aria-label="Probability of each possible answer">`;
    niceTicks(0, top, 4).forEach(v => { out += `<line class="grid" x1="${l}" x2="${Wd - r}" y1="${y(v)}" y2="${y(v)}"/><text x="${l - 8}" y="${y(v) + 4}" text-anchor="end">${trim(v)}</text>`; });
    niceTicks(min, max, 7).forEach(v => { out += `<text x="${x(v)}" y="${base + 30}" text-anchor="middle">${tickMoney(v)}</text>`; });
    rows.forEach(p => {
      out += `<rect class="cade-fill" x="${(x(p.y) - 4).toFixed(1)}" y="${y(p.pmf).toFixed(1)}" width="8" height="${(base - y(p.pmf)).toFixed(1)}" rx="3" data-tip="${esc(money(p.y) + '\nprobability ' + p.pmf.toFixed(3))}"/>`;
    });
    out += `<line class="axis" x1="${l}" x2="${Wd - r}" y1="${base}" y2="${base}"/>`;
    if (isFinite(truth)) out += `<rect class="truth" x="${x(truth) - 1.5}" y="${base - 2}" width="3" height="16" data-tip="Ground truth: ${money(truth)}"/>`;
    if (isFinite(sql)) out += `<circle class="sql-dot" cx="${x(sql)}" cy="${base + 7}" r="5.5" data-tip="SQL semantics: ${money(sql)}"/>`;
    return out + '</svg></div>';
  }

  // ------------------------------------------------------------------ rail
  function railHTML() {
    const name = state.active, rel = state.rels[name], mg = mgOf(name), v = valueOf(name), learned = rel.use === 'learned';
    const note = rel.preset === 'custom' ? 'Custom m-graph. Edit it in the Relation tab.'
      : rel.preset === 'random' ? 'A random m-graph with factorizable attributes.'
        : E.PRESETS[rel.preset].note.replace(/\{v\}/g, v).replace(/\b(education|job|skills)\b/g, a => nameOf(a));
    const sizes = SIZES.filter(x => x < W[name].pool.N).concat([Math.min(NMAX, W[name].pool.N)]);
    if (!sizes.includes(state.n)) { sizes.push(state.n); sizes.sort((x, y) => x - y); }
    return `
    <header class="brand"><p class="eyebrow">Interactive demo</p><h1>MissQL</h1><p class="tagline">Causality-aware query answering on incomplete data</p></header>
    <section class="block">
      <h2>Incomplete database</h2>
      <div class="field"><span class="label">Dataset</span>
        <div class="seg datasets" id="dataset">${Object.keys(E.DATASETS).map(d => `<button id="dataset-${d}" data-act="dataset" data-arg="${d}" aria-pressed="${d === state.dataset && !state.askFile}" data-tip="Two relations, ${E.DATASETS[d].label}.">${E.DATASETS[d].short}</button>`).join('')}<button id="dataset-file" data-act="dataset" data-arg="file" aria-pressed="${fromFile() || state.askFile}" data-tip="${files ? esc(files.label) : 'Open a CSV file from this computer.'}">CSV file</button></div></div>
      <div class="field"><span class="label">Relation</span>
        <div class="seg">${REL.map(r => `<button id="active-${r}" data-act="active" data-arg="${r}" aria-pressed="${r === name}">${r}</button>`).join('')}</div>
        <p class="hint"><span class="mono">${name}(${A.map(a => esc(lab(name, a))).join(', ')})</span></p></div>
      <div class="field"><span class="label">Causes of missingness in ${name}</span>
        <div class="seg presets">${['mcar', 'mar', 'random', 'mnar', 'mnarnf'].map(id => `<button id="preset-${id}" class="${id.length < 7 && id !== 'mnarnf' && id !== 'mnar' ? 'short' : ''}" data-act="preset" data-arg="${id}" aria-pressed="${rel.preset === id}">${id === 'random' ? 'Random' : E.PRESETS[id].label}</button>`).join('')}</div>
        <p class="hint">${note}</p></div>
      <div class="pair">
        <div class="field"><label for="rate">Missingness rate</label><select id="rate" data-bind="rate">${RATES.map(x => `<option value="${x}" ${x === state.rate ? 'selected' : ''}>${pct(x, 0)}</option>`).join('')}</select></div>
        <div class="field"><label for="size">Tuples per relation</label><select id="size" data-bind="size">${sizes.map(x => `<option value="${x}" ${x === state.n ? 'selected' : ''}>${int(x)}</option>`).join('')}</select></div>
      </div>
      <div class="field"><span class="label">Null symbols</span>
        <div class="seg"><button id="nulls-nonrep" data-act="nulls" data-arg="nonrep" aria-pressed="${state.nulls === 'nonrep'}" data-tip="Every missing value has its own null symbol.">Non-repeating</button><button id="nulls-marked" data-act="nulls" data-arg="marked" aria-pressed="${state.nulls === 'marked'}" data-tip="Tuples with the same unknown value may share a null symbol.">Marked</button></div></div>
      <button class="btn quiet" id="resample" data-act="resample">Draw new relations</button>
    </section>
    <section class="block">
      <h2>${learned ? 'Learned m-graph' : 'M-graph'} of ${name}</h2>
      ${mgraph(mg, { name })}
      ${graphLegend()}
      <div class="attrs">${A.map(a => {
        const t = E.attrType(mg, a), f = E.factorizationOf(mg, a), bad = f && !f.factorizable;
        return `<i class="dot ${t}"></i><span class="name">${esc(lab(name, a))}</span><span class="meta">${t === 'complete' ? '' : pct(W[name].stats.perAttr[a] / state.n) + (bad ? ' ' : ' missing ')}<span class="type ${bad ? 'bad' : ''}">${t}${bad ? ', non-factorizable' : ''}</span></span>`;
      }).join('')}</div>
    </section>`;
  }

  const TABS = [['relation', 'Relation', 'tuples and m-graph'], ['query', 'Query answering', 'CADE'], ['sampling', 'Sampled repairs', 'CAMC'], ['repair', 'Repair', 'MNAR-Repair, MAR-Repair']];
  const notFactorizableIn = name => A.some(a => { const f = E.factorizationOf(mgOf(name), a); return f && !f.factorizable; });
  function tabsHTML() {
    const need = REL.some(notFactorizableIn);
    return TABS.map(t => `<button id="tab-${t[0]}" role="tab" data-act="tab" data-arg="${t[0]}" aria-selected="${state.tab === t[0]}"><b>${t[1]}${t[0] === 'repair' && need ? '<span class="flag">needed</span>' : ''}</b><small>${t[2]}</small></button>`).join('');
  }

  // ---------------------------------------------------------- relation tab
  function relationHTML() {
    const name = state.active, mg = state.rels[name].mg, w = W[name], ds = w.ds, show = 12;
    const cell = (a, i) => {
      const v = a === 'income' ? ds.income[i] + E.UNIT.post : esc(valName(a, ds.code[a][i]));
      if (!ds.miss[a][i]) return v;
      return `<span class="null">⊥<sub>${w.sym.get(ds.sym[a][i])}</sub></span>` + (state.showComplete ? `<span class="hidden-value">${v}</span>` : '');
    };
    let rows = '';
    for (let i = 0; i < Math.min(show, state.n); i++) rows += `<tr><td>${i + 1}</td>${A.map(a => `<td>${cell(a, i)}</td>`).join('')}</tr>`;
    const matrix = `<table class="matrix"><thead><tr><th>Mechanism</th><th>has missing values</th>${A.map(a => `<th>${lab(name, a)}</th>`).join('')}</tr></thead><tbody>${A.map(y =>
      `<tr><td>${R(lab(name, y))}</td><td><input type="checkbox" id="inc-${y}" data-bind="inc" data-arg="${y}" ${mg.incomplete[y] ? 'checked' : ''} aria-label="${lab(name, y)} has missing values"></td>${A.map(x =>
        `<td><input type="checkbox" id="cause-${y}-${x}" data-bind="cause" data-arg="${y}|${x}" ${mg.incomplete[y] && mg.causes[y].includes(x) ? 'checked' : ''} ${mg.incomplete[y] ? '' : 'disabled'} aria-label="${lab(name, x)} is a cause of the missingness of ${lab(name, y)}"></td>`).join('')}</tr>`).join('')}</tbody></table>`;

    const inc = A.filter(a => mg.incomplete[a]);
    let where = '<p>No attribute has missing values.</p>';
    if (inc.length) {
      const y = inc.includes(state.missY) ? state.missY : inc[0], xa = state.missX;
      const bars = E.DOMAIN[xa].map((label, v) => {
        let tot = 0, m = 0;
        for (let i = 0; i < state.n; i++) if (ds.code[xa][i] === v) { tot++; if (ds.miss[y][i]) m++; }
        return { label, bars: [{ value: tot ? m / tot : 0, cls: 'cade-fill', tip: `${lab(name, xa)} ${label}\n${int(m)} of ${int(tot)} values of ${lab(name, y)} are missing` }] };
      });
      let bias = '';
      if (mg.incomplete.income) {
        const r = E.cadeAvg(ds, state.n, [], 0.05);
        bias = `<p>SQL semantics ignores the missing values: <span class="mono">AVG(${valueOf(name)})</span> returns <b>${money(r.sql)}</b>. On the complete relation the answer is <b>${money(r.truth)}</b>.</p>`;
      }
      where = `<div class="row"><label for="missY">Share of missing values of</label><select id="missY" data-bind="missY">${inc.map(a => `<option value="${a}" ${a === y ? 'selected' : ''}>${lab(name, a)}</option>`).join('')}</select>
        <label for="missX">in each group of</label><select id="missX" data-bind="missX">${A.map(a => `<option value="${a}" ${a === xa ? 'selected' : ''}>${lab(name, a)}</option>`).join('')}</select></div>
        ${barChart(bars, v => pct(v, 0))}
        <p class="hint">The groups use the values of the complete relation, which only this demo knows.</p>${bias}`;
    }
    return `${state.askFile || fromFile() ? fileCard() : ''}
    <div class="cols">
      <div class="card">
        <div class="card-head"><h3>${name}, first ${Math.min(show, state.n)} of ${int(state.n)} tuples</h3>
          <label class="check"><input type="checkbox" id="showComplete" data-bind="showComplete" ${state.showComplete ? 'checked' : ''}>Show the hidden values</label></div>
        <div class="scroll"><table class="rel"><thead><tr><th>ID</th>${A.map(a => `<th>${lab(name, a)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
        <p class="hint">${name} has ${E.RELATIONS[name].about}. It has ${int(w.stats.cells)} missing values, ${int(w.stats.symbols)} null symbols${w.stats.shared ? `, ${int(w.stats.shared)} of them shared by two or more tuples` : ''}. The hidden values are used only to report the ground truth.</p>
      </div>
      <div class="card">
        <h3>Causes of missingness in ${name}</h3>
        <p>Tick a cell to make the attribute of the column a cause of the missingness of the attribute of the row. This adds the edge from the column to the mechanism in the m-graph and draws the missing values again. Each relation has its own m-graph.</p>
        <div class="scroll">${matrix}</div>
        <h3>Dependencies between the attributes of ${name}</h3>
        ${fromFile() ? '<p>The dependencies of a relation from a file are unknown, so the m-graph contains all of them.</p>' : `<p>These are the black edges of the m-graph. Changing them draws the complete relation again.</p>
        <div class="row">${E.DEP_OPTIONS.map(e => `<label class="check"><input type="checkbox" id="dep-${e[0]}-${e[1]}" data-bind="dep" data-arg="${e[0]}|${e[1]}" ${mg.deps.some(d => d[0] === e[0] && d[1] === e[1]) ? 'checked' : ''}>${lab(name, e[0])} → ${lab(name, e[1])}</label>`).join('')}</div>`}
      </div>
    </div>
    ${learnCard()}
    <div class="card"><h3>Where the values are missing</h3>${where}</div>`;
  }

  // learning of the m-graph from the incomplete relation
  function learnCard() {
    const name = state.active, rel = state.rels[name], text = e => { const p = e.split('>'); return lab(name, p[0]) + ' → ' + (p[1].slice(0, 2) === 'R_' ? R(lab(name, p[1].slice(2))) : lab(name, p[1])); };
    const head = `<div class="card" id="learn"><div class="card-head"><h3>Learn the m-graph of ${name} from the data</h3>${rel.learned ? `<div class="row"><span class="hint">Answer the queries with the</span><div class="seg"><button id="use-provided" data-act="use" data-arg="provided" aria-pressed="${rel.use === 'provided'}">provided m-graph</button><button id="use-learned" data-act="use" data-arg="learned" aria-pressed="${rel.use === 'learned'}">learned m-graph</button></div></div>` : ''}</div>
      <p>When the m-graph is not known, the system learns it from the incomplete relation with the steps of MVPC. It tests which attributes the missingness of each incomplete attribute depends on, and which attributes depend on each other. It reads only the observed values.</p>`;
    if (!rel.learned) return head + `<div class="row"><button class="btn" id="learn-btn" data-act="learn">Learn the m-graph</button><span class="hint">from the ${int(state.n)} tuples of ${name}</span></div></div>`;
    const c = E.compareMg(rel.learned, rel.mg), row = (what, r) => `<tr><td>${what}</td><td class="r">${r.found.length} of ${r.found.length + r.missed.length}</td><td>${r.missed.map(text).join(', ') || 'none'}</td><td>${r.extra.map(text).join(', ') || 'none'}</td></tr>`;
    return head + `
      <div class="cols"><div><h4>M-graph that generated the missing values</h4>${mgraph(rel.mg, { name })}</div><div><h4>Learned m-graph</h4>${mgraph(rel.learned, { name })}</div></div>
      <div class="scroll"><table><thead><tr><th>Edges</th><th class="r">found</th><th>missed</th><th>added</th></tr></thead><tbody>${row('Causes of missingness', c.cause)}${fromFile() ? '' : row('Dependencies', c.dep)}</tbody></table></div>
      <div class="row"><button class="btn quiet" id="learn-btn" data-act="learn">Learn again from ${int(state.n)} tuples</button><span class="hint">Learned from ${int(rel.learnedN)} tuples at significance level 0.01. ${lab(name, 'income')} is tested through its intervals, and the dependencies are directed in the order of the attributes.</span></div></div>`;
  }

  // a relation from a CSV file of the visitor
  function fileCard() {
    const f = state.file, options = (list, chosen) => list.map(c => `<option value="${c.k}" ${c.k === chosen ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
    let form = '';
    if (f && f.cols) {
      form = `<div class="row">${f.cat.map((k, j) => `<label for="cat-${j}">Attribute ${j + 1}</label><select id="cat-${j}" data-bind="fileCat" data-arg="${j}">${options(f.cols.filter(c => c.usable), k)}</select>`).join('')}
          <label for="num">Numeric attribute</label><select id="num" data-bind="fileNum">${options(f.cols.filter(c => c.numeric), f.num)}</select>
          <button class="btn" id="useFile" data-act="useFile">Use this relation</button></div>`;
    }
    return `<div class="card" id="file-card"><h3>Open a CSV file</h3>
      <p>The first line of the file has the names of the columns. The demo uses three columns as attributes with at most six values each and one numeric column. It leaves out the tuples with missing values in these columns, injects missing values according to the m-graph, and keeps the complete relation to report the ground truth. The file is read in the browser and is not uploaded.</p>
      <div class="row"><input type="file" id="csv" data-bind="csv" accept=".csv,text/csv" aria-label="CSV file">${f && f.name ? `<span class="hint">${esc(f.name)}${f.cols ? `, ${int(f.csv.rows.length)} tuples, ${f.cols.length} columns` : ''}${fromFile() && files.left ? `; ${int(files.left)} tuples were left out` : ''}</span>` : ''}</div>
      ${form}${f && f.error ? `<div class="callout"><p>${esc(f.error)}</p></div>` : ''}</div>`;
  }
  function readFile(name, text) {
    const csv = E.parseCsv(text), cols = E.fileColumns(csv), f = { name, csv };
    const cats = cols.filter(c => c.usable && c.distinct >= 2).sort((x, y) => (x.distinct > 12) - (y.distinct > 12) || x.k - y.k);
    const nums = cols.filter(c => c.numeric && c.distinct >= 6).sort((x, y) => (y.distinct < csv.rows.length) - (x.distinct < csv.rows.length) || y.distinct - x.distinct);
    if (nums.length) f.num = nums[0].k;
    const free = cats.filter(c => c.k !== f.num);
    if (!nums.length || free.length < 3) f.error = 'The file needs one numeric column and three other columns with two or more values.';
    else { f.cols = cols; f.cat = free.slice(0, 3).map(c => c.k); }
    state.file = f;
  }

  // ------------------------------------------------------------- query tab
  function condOptions(name, attr) {
    if (attr === 'income') {
      return E.INCOME_EDGES.map((e, j) => ({ v: '>=|' + j, t: '≥ ' + e + E.UNIT.post })).concat(E.INCOME_EDGES.map((e, j) => ({ v: '<|' + j, t: '< ' + e + E.UNIT.post })));
    }
    return E.DOMAIN[attr].map((label, j) => ({ v: '=|' + j, t: '= ' + esc(label) }));
  }
  // one optional condition; prefix says whose query it belongs to, k is its position
  function condHTML(prefix, k, name, word, qualify) {
    const c = (prefix === 'q' ? state.q : state.s).conds[k];
    return kw(word) + (qualify ? `<span>${name}.</span>` : '') +
      `<select id="${prefix}-attr-${k}" data-bind="condAttr" data-arg="${prefix}|${k}" aria-label="Attribute of condition ${k + 1}"><option value="">no condition</option>${A.map(a => `<option value="${a}" ${c && c.attr === a ? 'selected' : ''}>${lab(name, a)}</option>`).join('')}</select>` +
      (c ? `<select id="${prefix}-val-${k}" data-bind="condVal" data-arg="${prefix}|${k}" aria-label="Value of condition ${k + 1}">${condOptions(name, c.attr).map(o => `<option value="${o.v}" ${o.v === c.op + '|' + c.value ? 'selected' : ''}>${o.t}</option>`).join('')}</select>` : '');
  }
  const relSelect = (id, bind, val) => `<select id="${id}" data-bind="${bind}" aria-label="Relation">${REL.map(r => `<option ${r === val ? 'selected' : ''}>${r}</option>`).join('')}</select>`;
  const checks = (bind, chosen, prefix) => CAT.map(a => `<label class="check"><input type="checkbox" id="${bind}-${a}" data-bind="${bind}" data-arg="${a}" ${chosen.includes(a) ? 'checked' : ''}>${prefix || ''}${nameOf(a)}</label>`).join('');

  const eq = (attr, value) => ({ attr, op: '=', value });
  // the example queries; the labels belong to the dataset
  function examples() {
    const T = REL[0], S = other(T), top = E.INCOME_EDGES.length - 1, atLeast = k => ({ attr: 'income', op: '>=', value: Math.max(0, k) });
    const yes = E.DOMAIN.skills.length - 1, v = valueOf(T);
    const text = (E.DATASETS[state.dataset] || {}).examples || {
      avg: 'Average ' + v, byedu: 'Average ' + v + ' by ' + nameOf('education'), expert: 'Average ' + v + ', ' + nameOf('skills') + ' = ' + valName('skills', yes),
      count: 'Number of tuples, ' + nameOf('skills') + ' = ' + valName('skills', yes), max: 'Largest ' + v + ', ' + nameOf('education') + ' = ' + valName('education', 0),
      who: v + ' ≥ ' + E.INCOME_EDGES[top],
    };
    const one = { form: 'single', kind: 'agg', rel: T, conds: [null, null], groupBy: '' };
    const list = {
      avg: { n: 2000, set: Object.assign({}, one, { fn: 'avg' }) },
      byedu: { n: 2000, set: Object.assign({}, one, { fn: 'avg', groupBy: 'education' }) },
      expert: { n: 2000, set: Object.assign({}, one, { fn: 'avg', conds: [eq('skills', yes), null] }) },
      count: { n: 2000, set: Object.assign({}, one, { fn: 'count', conds: [eq('skills', yes), null] }) },
      join: { n: 2000, two: true, set: { form: 'join', kind: 'agg', rel: S, on: ['job', 'skills'], conds: [null, null] } },
      max: { n: 200, set: Object.assign({}, one, { fn: 'max', conds: [eq('education', 0), null] }) },
      who: { n: 200, set: { form: 'single', kind: 'nonagg', rel: T, out: ['education', 'job'], conds: [atLeast(top), null] } },
      lower: { n: 200, two: true, set: { form: 'join', kind: 'nonagg', rel: T, on: ['education', 'job', 'skills'], out: ['education', 'job'], conds: [atLeast(top), atLeast(top)] } },
      except: { n: 200, two: true, set: { form: 'setop', kind: 'nonagg', rel: T, op: 'except', out: ['education', 'skills'], conds: [atLeast(top - 1), atLeast(top)] } },
    };
    Object.keys(list).forEach(k => { if (list[k].two && single()) delete list[k]; else list[k].label = text[k]; });
    return list;
  }
  const notFactorizable = (name, extra) => `<div class="callout"><p><b>The incomplete attributes that this query uses in ${name} are non-factorizable under its current m-graph.</b> The distributions of their missing values cannot be estimated from the observed data. ${extra || ''}</p><button class="btn" data-act="repairOf" data-arg="${name}">Open Repair for ${name}</button></div>`;
  const sharedNullsFound = () => `<div class="callout"><p><b>Shared marked nulls prevent direct estimation by CADE.</b> For this query, CADE requires that no null symbol occurs in the query attributes of two distinct tuples. Here, some null symbol does. The system samples repairs with CAMC instead.</p><button class="btn" data-act="tab" data-arg="sampling">Open Sampled repairs</button></div>`;

  function queryLine() {
    const q = state.q, T = q.rel, S = other(T), vT = valueOf(T), agg = q.kind === 'agg', grouped = ['avg', 'sum', 'count'].includes(q.fn);
    const pair = `<select id="qrel" data-bind="qrel" aria-label="Joined relations">${REL.map(r => `<option value="${r}" ${r === T ? 'selected' : ''}>${r} JOIN ${other(r)}</option>`).join('')}</select>`;
    if (q.form === 'single') {
      if (!agg) return kw('SELECT DISTINCT') + checks('out', q.out) + kw('FROM') + relSelect('qrel', 'qrel', T) + condHTML('q', 0, T, 'WHERE') + condHTML('q', 1, T, 'AND');
      return kw('SELECT') + (q.groupBy && grouped ? `<span>${nameOf(q.groupBy)},</span>` : '') +
        `<select id="qfn" data-bind="qfn" aria-label="Aggregation function">${['avg', 'sum', 'count', 'min', 'max'].map(f => `<option value="${f}" ${f === q.fn ? 'selected' : ''}>${f.toUpperCase()}</option>`).join('')}</select><span>(${q.fn === 'count' ? '*' : vT})</span>` +
        kw('FROM') + relSelect('qrel', 'qrel', T) + condHTML('q', 0, T, 'WHERE') + condHTML('q', 1, T, 'AND') +
        (grouped ? kw('GROUP BY') + `<select id="groupBy" data-bind="groupBy" aria-label="Group-by attribute"><option value="">no grouping</option>${CAT.map(a => `<option value="${a}" ${q.groupBy === a ? 'selected' : ''}>${nameOf(a)}</option>`).join('')}</select>` : '');
    }
    if (q.form === 'join') {
      return (agg ? kw('SELECT') + `<span>AVG(${T}.${vT})</span>` : kw('SELECT DISTINCT') + checks('out', q.out, T + '.')) +
        kw('FROM') + pair + kw('ON') + checks('on', q.on) + condHTML('q', 0, T, 'WHERE', true) + condHTML('q', 1, S, 'AND', true);
    }
    return kw('SELECT DISTINCT') + checks('out', q.out) + kw('FROM') + relSelect('qrel', 'qrel', T) + condHTML('q', 0, T, 'WHERE') +
      `<select id="qop" data-bind="qop" aria-label="Set operator"><option value="union" ${q.op === 'union' ? 'selected' : ''}>UNION</option><option value="except" ${q.op === 'except' ? 'selected' : ''}>EXCEPT</option></select>` +
      kw('SELECT DISTINCT') + `<span>${CAT.filter(a => q.out.includes(a)).map(nameOf).join(', ') || '…'}</span>` + kw('FROM') + `<span>${S}</span>` + condHTML('q', 1, S, 'WHERE');
  }

  function queryHTML() {
    const q = state.q;
    const ex = examples(), forms = [['single', 'One relation'], ['join', 'Join'], ['setop', 'Union or difference']];
    let result;
    if (q.form === 'single') result = q.kind === 'nonagg' ? projResults() : (q.fn === 'avg' ? avgResults() : q.fn === 'sum' || q.fn === 'count' ? sumCountResults() : minMaxResults());
    else if (q.form === 'join') result = q.kind === 'agg' ? joinAvgResults() : joinProjResults();
    else result = setOpResults();
    return `
    <div class="card">
      <div class="card-head"><h3>Query</h3>
        <div class="row">
          <div class="seg">${forms.map(f => `<button id="form-${f[0]}" data-act="qform" data-arg="${f[0]}" aria-pressed="${q.form === f[0]}" ${f[0] !== 'single' && single() ? 'disabled' : ''}>${f[1]}</button>`).join('')}</div>
          <div class="seg"><button id="kind-agg" data-act="qkind" data-arg="agg" aria-pressed="${q.kind === 'agg'}" ${q.form === 'setop' ? 'disabled' : ''}>Aggregation</button><button id="kind-nonagg" data-act="qkind" data-arg="nonagg" aria-pressed="${q.kind === 'nonagg'}">Non-aggregation</button></div>
        </div></div>
      <div class="query">${queryLine()}</div>
      <div class="chips"><span class="label">Examples</span>${Object.keys(ex).map(k => `<button class="chip" data-act="example" data-arg="${k}">${esc(ex[k].label)}${ex[k].n !== 2000 ? ' · ' + ex[k].n + ' tuples' : ''}</button>`).join('')}</div>
      <div class="row"><label for="alpha">Confidence level</label><select id="alpha" data-bind="alpha">${[0.1, 0.05, 0.01].map(a => `<option value="${a}" ${a === q.alpha ? 'selected' : ''}>${pct(1 - a, 0)}</option>`).join('')}</select>
        <span class="hint">${E.UNIT.note}</span></div>
    </div>
    ${result}`;
  }

  const tiles = (r, level, method) => `<div class="stats">
      <div class="stat"><span class="k"><i class="key-tick"></i>Ground truth</span><span class="v">${money(r.truth)}</span><span class="d">complete relations</span></div>
      <div class="stat"><span class="k"><i class="key-dot sql"></i>SQL semantics</span><span class="v">${money(r.sql)}</span><span class="d">accuracy ${pct(accuracy(r.sql, r.truth))}</span></div>
      <div class="stat"><span class="k"><i class="key-dot cade"></i>${method}</span><span class="v">${money(r.est)}</span><span class="d">accuracy ${pct(accuracy(r.est, r.truth))}</span></div>
      <div class="stat"><span class="k">${level} confidence interval</span><span class="v">${money(r.lo)} to ${money(r.hi)}</span><span class="d">normalized width ${pct((r.hi - r.lo) / Math.abs(r.est))}</span></div>
    </div>`;
  const noCertain = '<p class="hint">The average has no certain answer, since different repairs yield different averages.</p>';
  const weightCell = (v, cls) => `<td class="r"><span class="bar-cell">${pct(v)}<span class="mini-track"><span class="mini ${cls}" style="width:${(Math.min(1, v) * 100).toFixed(1)}%;display:block"></span></span></span></td>`;

  function avgResults() {
    const q = state.q, name = q.rel, ds = W[name].ds, v = valueOf(name), mg = mgOf(name), n = state.n;
    const th = q.conds.filter(Boolean);
    const groups = q.groupBy ? E.DOMAIN[q.groupBy].map((label, k) => ({ label, th: th.concat([eq(q.groupBy, k)]) })) : [{ label: 'answer', th }];
    const res = groups.map(g => Object.assign({ label: g.label, th: g.th }, E.cadeAvg(ds, n, g.th, q.alpha)));
    if (!res[0].ok) {
      return notFactorizable(name, `SQL semantics returns ${res.map(r => money(r.sql)).join(', ')}; the complete relation gives ${res.map(r => money(r.truth)).join(', ')}.`) +
        `<div class="card"><h3>Answers</h3>${answerLegend()}${stripChart(res.map(r => ({ label: r.label, truth: r.truth, sql: r.sql })))}</div>`;
    }
    const good = res.filter(r => !r.empty);
    if (!good.length) return '<div class="callout"><p>No observed tuple satisfies the selection condition.</p></div>';
    const level = pct(1 - q.alpha, 0);
    const summary = !q.groupBy ? tiles(good[0], level, 'CADE')
      : `<div class="scroll"><table><thead><tr><th>${nameOf(q.groupBy)}</th><th class="r">Ground truth</th><th class="r">SQL semantics</th><th class="r">accuracy</th><th class="r">CADE</th><th class="r">accuracy</th><th class="r">${level} confidence interval</th></tr></thead><tbody>${good.map(r =>
        `<tr><td>${r.label}</td><td class="r">${money(r.truth)}</td><td class="r">${money(r.sql)}</td><td class="r">${pct(accuracy(r.sql, r.truth))}</td><td class="r">${money(r.est)}</td><td class="r">${pct(accuracy(r.est, r.truth))}</td><td class="r">${money(r.lo)} to ${money(r.hi)}</td></tr>`).join('')}</tbody></table></div>`;
    const d = Math.min(q.detail, good.length - 1), r = good[d], plan = r.plan, X = plan.X;
    const Wm = r.W.filter(a => mg.incomplete[a]);
    const factors = [{ Z: plan.rest, X }].concat(plan.chain.map(f => ({ Z: [f.A], X: f.X })));
    const cond = r.th.length ? ' | ' + r.th.map(p => predLabel(name, p)).join(', ') : '';
    const picker = q.groupBy ? `<div class="row"><label for="detail">Details for ${nameOf(q.groupBy)} =</label><select id="detail" data-bind="detail">${good.map((g, i) => `<option value="${i}" ${i === d ? 'selected' : ''}>${g.label}</option>`).join('')}</select></div>` : '';
    let outputs = '';
    if (X.length) {
      outputs = `<div class="scroll"><table><thead><tr>${X.map(a => `<th>${lab(name, a)}</th>`).join('')}<th class="r">tuples used</th><th class="r">mean of ${v}</th><th class="r">estimated probability of the group</th><th class="r">share among the observed values</th></tr></thead><tbody>${r.rows.map(g =>
        `<tr>${g.vals.map((x, k) => `<td>${valName(X[k], x)}</td>`).join('')}<td class="r">${int(g.n)}</td><td class="r">${money(g.mu)}</td>${weightCell(g.w, 'cade')}${weightCell(g.share, 'sql')}</tr>`).join('')}</tbody></table></div>
        <p class="hint">SQL semantics averages the observed values, so every group counts by its share among them. CADE weighs every group mean by the estimated probability of the group.</p>`;
    }
    return `
    <div class="card"><h3>Answers</h3>${summary}${answerLegend()}${stripChart(good.map(g => ({ label: g.label, truth: g.truth, sql: g.sql, est: g.est, lo: g.lo, hi: g.hi })))}${Wm.length ? noCertain : ''}</div>
    <div class="card"><div class="card-head"><h3>How CADE answers the query</h3>${picker}</div>
      <dl class="facts">
        <dt>Incomplete query attributes</dt><dd>${Wm.length ? Wm.map(a => lab(name, a) + ' (' + E.attrType(mg, a) + ')').join(', ') : 'none'}</dd>
        <dt>Separating set X</dt><dd class="formula">${attrSet(name, X)}</dd>
        <dt>Factorization</dt><dd class="formula">${factorsText(name, factors)}</dd>
        <dt>Estimator</dt><dd class="formula">${X.length ? `E[${v}${cond}] = Σ<sub>x</sub> E[${v} | X = x${cond.replace(' | ', ', ')}] · P(X = x${cond})` : `X is empty: the observed values of ${v} are a random sample. CADE and SQL semantics return the same answer.`}</dd>
      </dl>
      ${outputs}
      <details class="sql"><summary>Rewritten query</summary><pre>${esc(E.sqlForAvg(plan, r.th, { table: name, value: v }))}</pre></details>
    </div>
    <div class="card"><h3>Answers as the relation grows</h3>
      <p>A consistent estimator converges to the true answer as the observed data grows. The shaded band is the ${level} confidence interval of CADE.</p>
      ${curveLegend()}${convergenceChart(E.convergence(ds, r.th, CURVE, q.alpha), n)}</div>`;
  }

  function sumCountResults() {
    const q = state.q, name = q.rel, ds = W[name].ds, v = valueOf(name), mg = mgOf(name), n = state.n, isSum = q.fn === 'sum', fmt = isSum ? total : int;
    const th = q.conds.filter(Boolean);
    const groups = q.groupBy ? E.DOMAIN[q.groupBy].map((label, k) => ({ label, th: th.concat([eq(q.groupBy, k)]) })) : [{ label: 'answer', th }];
    const res = groups.map(g => Object.assign({ label: g.label }, E.cadeSumCount(ds, n, g.th, q.fn))), r = res[0];
    if (!r.ok) return notFactorizable(name, `SQL semantics returns ${res.map(x => fmt(x.sql)).join(', ')}; the complete relation gives ${res.map(x => fmt(x.truth)).join(', ')}.`);
    const used = r.W.filter(a => mg.incomplete[a]), acc = (x, t) => (t ? pct(accuracy(x, t)) : 'n/a');
    const plan = r.plan || (r.avg && r.avg.plan), chain = plan ? (plan.rest ? [{ Z: plan.rest, X: plan.X }] : []).concat(plan.chain.map(f => ({ Z: [f.A], X: f.X }))) : [];
    const count = r.exact ? 'the condition uses only complete attributes, so the tuples are counted' : '|' + name + '| · P<sub>' + name + '</sub>(condition), where the factor queries estimate the probability of the condition';
    return `
    <div class="card"><h3>Answers</h3>${q.groupBy ? '' : `<div class="stats">
        <div class="stat"><span class="k"><i class="key-tick"></i>Ground truth</span><span class="v">${fmt(r.truth)}</span><span class="d">complete relation</span></div>
        <div class="stat"><span class="k"><i class="key-dot sql"></i>SQL semantics</span><span class="v">${fmt(r.sql)}</span><span class="d">accuracy ${acc(r.sql, r.truth)}</span></div>
        <div class="stat"><span class="k"><i class="key-dot cade"></i>CADE</span><span class="v">${fmt(r.est)}</span><span class="d">accuracy ${acc(r.est, r.truth)}</span></div></div>`}
      ${q.groupBy ? `<div class="scroll"><table><thead><tr><th>${nameOf(q.groupBy)}</th><th class="r">Ground truth</th><th class="r">SQL semantics</th><th class="r">accuracy</th><th class="r">CADE</th><th class="r">accuracy</th></tr></thead><tbody>${res.map(x =>
        `<tr><td>${esc(x.label)}</td><td class="r">${fmt(x.truth)}</td><td class="r">${fmt(x.sql)}</td><td class="r">${acc(x.sql, x.truth)}</td><td class="r">${fmt(x.est)}</td><td class="r">${acc(x.est, x.truth)}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <p class="hint">${isSum ? 'SQL semantics adds only the observed values.' : used.length ? 'SQL semantics counts only the tuples in which the condition is observed to hold.' : 'The query uses no incomplete attribute, so SQL semantics and CADE return the true answer.'}</p>
    </div>
    <div class="card"><h3>How CADE answers the query</h3>
      <dl class="facts">
        <dt>Incomplete query attributes</dt><dd>${used.length ? used.map(a => lab(name, a) + ' (' + E.attrType(mg, a) + ')').join(', ') : 'none'}</dd>
        ${chain.length ? `<dt>Factorization</dt><dd class="formula">${factorsText(name, chain)}</dd>` : ''}
        <dt>Number of tuples</dt><dd>${count}</dd>
        ${isSum ? `<dt>Sum</dt><dd>the number of tuples multiplied by CADE's average of ${v}${q.groupBy ? ' in the group' : `, ${money(r.avg.est)}`}</dd>` : ''}
      </dl>
    </div>`;
  }

  function minMaxResults() {
    const q = state.q, name = q.rel, ds = W[name].ds, v = valueOf(name), isMax = q.fn === 'max';
    const th = q.conds.filter(Boolean);
    const r = E.cadeMinMax(ds, state.n, th, q.fn);
    if (!r.ok) return notFactorizable(name, `SQL semantics returns ${money(r.sql)}; the complete relation gives ${money(r.truth)}.`);
    if (!r.rows.length) return '<div class="callout"><p>The relation has no observed value of ' + v + '.</p></div>';
    const shown = r.rows.filter(x => x.pmf >= 0.002);
    const list = shown.slice().sort((a, b) => b.pmf - a.pmf).slice(0, 8).sort((a, b) => a.y - b.y);
    const side = isMax ? 'at most' : 'at least';
    if (W[name].stats.shared && E.sharedNulls(ds, state.n, r.plan.chain.map(f => f.A).filter(a => mgOf(name).incomplete[a]))) return sharedNullsFound();
    return `
    <div class="card"><h3>Answer</h3>
      <div class="stats">
        <div class="stat"><span class="k"><i class="key-tick"></i>Ground truth</span><span class="v">${money(r.truth)}</span><span class="d">complete relation</span></div>
        <div class="stat"><span class="k"><i class="key-dot sql"></i>SQL semantics</span><span class="v">${money(r.sql)}</span><span class="d">CADE gives it probability ${r.pSql.toFixed(3)}</span></div>
        <div class="stat"><span class="k"><i class="key-dot cade"></i>Most probable answer</span><span class="v">${money(r.mode.y)}</span><span class="d">probability ${r.mode.pmf.toFixed(3)}</span></div>
        <div class="stat"><span class="k">Probability of NULL</span><span class="v">${r.pNull.toFixed(3)}</span><span class="d">no tuple satisfies the condition</span></div>
      </div>
      <div class="legend"><span><i class="key-dot cade"></i>probability that the answer is this value</span><span><i class="key-tick"></i>ground truth</span><span><i class="key-dot sql"></i>SQL semantics</span></div>
      ${shown.length ? answerChart(shown, r.truth, r.sql) : ''}
      <div class="scroll"><table><thead><tr><th class="r">Value of ${v}</th><th class="r">Probability that the answer is this value</th><th class="r">Probability that the answer is ${side} this value</th><th class="r">${pct(1 - q.alpha, 0)} confidence interval</th></tr></thead><tbody>${list.map(x =>
        `<tr><td class="r">${money(x.y)}</td><td class="r">${x.pmf.toFixed(3)}</td><td class="r">${x.cum.toFixed(3)}</td><td class="r">${x.lo.toFixed(3)} to ${x.hi.toFixed(3)}</td></tr>`).join('')}</tbody></table></div>
    </div>
    <div class="card"><h3>How CADE answers the query</h3>
      <dl class="facts">
        <dt>Boolean queries</dt><dd>one per value y of ${v}: does some selected tuple have ${v} ${isMax ? 'greater' : 'less'} than y? The answer is ${side} y exactly when this query is false.</dd>
        <dt>Factorization</dt><dd class="formula">${chainText(name, r.plan.chain)}</dd>
        <dt>Separating sets, X</dt><dd class="formula">${attrSet(name, r.plan.X)}</dd>
      </dl>
      <p class="hint">The possible answers are the observed values of ${v}. A value that no tuple shows cannot be proposed.</p>
    </div>`;
  }

  // table of output tuples with the probability that each is in the result
  function outputTable(head, rows, level, extraHead, baseline) {
    const mark = (v, yes, no) => `<span class="${v ? 'yes' : 'no'}">${v ? yes : no}</span>`;
    return `<div class="scroll"><table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}${(extraHead || []).map(h => `<th class="r">${h}</th>`).join('')}<th>Probability that the tuple is in the result</th><th class="r">${level} confidence interval</th><th class="c">${baseline}</th><th class="c">Complete relations</th></tr></thead><tbody>${rows.map(x =>
      `<tr>${x.cells.map(c => `<td>${c}</td>`).join('')}${(x.extra || []).map(c => `<td class="r">${c}</td>`).join('')}
        <td><span class="bar-cell" style="justify-content:flex-start"><span class="pbar" data-tip="${x.est.toFixed(3)}, interval ${x.lo.toFixed(3)} to ${x.hi.toFixed(3)}"><i style="width:${(x.est * 100).toFixed(1)}%"></i><u style="left:${(x.lo * 100).toFixed(1)}%;width:${((x.hi - x.lo) * 100).toFixed(1)}%"></u></span><span class="num">${x.est.toFixed(3)}</span></span></td>
        <td class="r">${x.lo.toFixed(3)} to ${x.hi.toFixed(3)}</td><td class="c">${mark(x.sql, 'returned', 'not returned')}</td><td class="c">${mark(x.truth, 'in the result', 'not in the result')}</td></tr>`).join('')}</tbody></table></div>`;
  }
  const sortRows = rows => rows.slice().sort((a, b) => (b.est || 0) - (a.est || 0) || (b.truth ? 1 : 0) - (a.truth ? 1 : 0));
  const outCells = (out, y) => (out.length ? y.map((v, k) => valName(out[k], v)) : ['the result is not empty']);
  const outHead = (out, prefix) => (out.length ? out.map(a => (prefix || '') + nameOf(a)) : ['Boolean query']);
  const recall = rows => { const t = rows.filter(x => x.truth).length, s = rows.filter(x => x.truth && x.sql).length; return `<b>${s} of the ${t}</b>`; };
  const boolEstimator = (size) => `P(false) = Π (1 − P(a ${size === 2 ? 'pair of tuples' : 'tuple'} satisfies the query)), estimated as 1 − EXP(${size === 2 ? '|T| · |S|' : '|T|'} · μ̂<sub>L</sub>)`;

  function projResults() {
    const q = state.q, name = q.rel, ds = W[name].ds, th = q.conds.filter(Boolean), out = CAT.filter(a => q.out.includes(a));
    const r = E.cadeProject(ds, state.n, th, out, q.alpha);
    if (!r.plan || !r.ok) return notFactorizable(name);
    if (!r.assumption2) return sharedNullsFound();
    const rows = sortRows(r.rows).map(x => Object.assign({ cells: outCells(out, x.y) }, x));
    return `
    <div class="card"><h3>Output tuples</h3>
      <p>SQL semantics and certain answers return ${recall(r.rows)} tuples that are in the result on the complete relation. CADE reports the probability that each tuple is in the result.</p>
      ${outputTable(outHead(out), rows, pct(1 - q.alpha, 0), null, 'SQL semantics and certain answers')}
    </div>
    <div class="card"><h3>How CADE answers the query</h3>
      <dl class="facts">
        <dt>Boolean queries</dt><dd>one per output tuple y: is some tuple of ${name} selected with output y?</dd>
        <dt>Factorization</dt><dd class="formula">${chainText(name, r.plan.chain)}</dd>
        <dt>Separating sets, X</dt><dd class="formula">${attrSet(name, r.plan.X)}</dd>
        <dt>Estimator</dt><dd class="formula">${boolEstimator(1)}</dd>
      </dl>
    </div>`;
  }

  function joinAvgResults() {
    const q = state.q, T = q.rel, S = other(T), dT = W[T].ds, dS = W[S].ds, J = CAT.filter(a => q.on.includes(a)), n = state.n;
    const thT = theta(q.conds[0]), thS = theta(q.conds[1]), level = pct(1 - q.alpha, 0), v = valueOf(T);
    const r = E.cadeJoinAvg(dT, dS, n, J, thT, thS, q.alpha);
    if (!r.ok) return notFactorizable(r.side, `SQL semantics returns ${money(r.sql)}; the complete relations give ${money(r.truth)}.`);
    if (r.empty) return '<div class="callout"><p>No observed pair of tuples satisfies the join and selection conditions.</p></div>';
    const sql = E.sqlForJoinAvg(r.a, r.b, dT, dS, J, thT, thS);
    const sideFacts = (name, st) => `<dt>${name}</dt><dd class="formula">separating set ${attrSet(name, st.plan.X)}, factorization ${factorsText(name, [{ Z: st.plan.rest, X: st.plan.X }].concat(st.plan.chain.map(f => ({ Z: [f.A], X: f.X }))))}</dd>`;
    return `
    <div class="card"><h3>Answer</h3>${tiles(r, level, 'CADE')}${answerLegend()}${stripChart([{ label: 'answer', truth: r.truth, sql: r.sql, est: r.est, lo: r.lo, hi: r.hi }])}</div>
    <div class="card"><h3>How CADE answers the query</h3>
      <dl class="facts">${sideFacts(T, r.a)}${sideFacts(S, r.b)}
        <dt>Estimator</dt><dd>For each group of ${T}: the mean of ${v}, the probability of the group, and the probability that a tuple of ${S} joins with it. The query does not enumerate the pairs of tuples.</dd>
      </dl>
      <div class="scroll"><table><thead><tr>${J.map(a => `<th>${nameOf(a)}</th>`).join('')}<th class="r">mean of ${v}</th><th class="r">probability in ${T}</th><th class="r">probability in ${S}</th><th class="r">share of the joined pairs, CADE</th><th class="r">share among the observed pairs</th></tr></thead><tbody>${r.byJoin.map(g =>
        `<tr>${g.vals.map((x, k) => `<td>${valName(J[k], x)}</td>`).join('')}<td class="r">${money(g.mu)}</td><td class="r">${pct(g.wT)}</td><td class="r">${pct(g.pS)}</td>${weightCell(g.share, 'cade')}${weightCell(g.sqlShare, 'sql')}</tr>`).join('')}</tbody></table></div>
      <p class="hint">SQL semantics joins the observed tuples, so every join value counts by its share among the observed pairs.</p>
      ${sql ? `<details class="sql"><summary>Rewritten query</summary><pre>${esc(sql)}</pre></details>` : '<p class="hint">The rewritten query is not shown for this m-graph: a separating set contains a numeric attribute, which is discretized first.</p>'}
    </div>
    <div class="card"><h3>Answers as the relations grow</h3>
      <p>Both relations grow together. The shaded band is the ${level} confidence interval of CADE.</p>
      ${curveLegend()}${convergenceChart(E.joinConvergence(dT, dS, J, thT, thS, CURVE, q.alpha), n)}</div>`;
  }

  function joinProjResults() {
    const q = state.q, T = q.rel, S = other(T), J = CAT.filter(a => q.on.includes(a)), out = CAT.filter(a => q.out.includes(a));
    const r = E.cadeJoinProject(W[T].ds, W[S].ds, state.n, J, theta(q.conds[0]), theta(q.conds[1]), out);
    if (!r.ok) return notFactorizable(r.failed);
    if (!r.assumption2) return sharedNullsFound();
    const rows = sortRows(r.rows).map(x => Object.assign({ cells: outCells(out, x.y) }, x));
    return `
    <div class="card"><h3>Output tuples</h3>
      <p>SQL semantics and certain answers return ${recall(r.rows)} tuples that are in the result on the complete relations. CADE reports the probability that each tuple is in the result.</p>
      ${outputTable(outHead(out, T + '.'), rows, pct(1 - q.alpha, 0), null, 'SQL semantics and certain answers')}
    </div>
    <div class="card"><h3>How CADE answers the query</h3>
      <dl class="facts">
        <dt>Boolean queries</dt><dd>one per output tuple y: does some pair of tuples of ${T} and ${S} join with output y?</dd>
        <dt>${T}</dt><dd class="formula">factorization ${chainText(T, r.planT.chain)}, separating sets ${attrSet(T, r.planT.X)}</dd>
        <dt>${S}</dt><dd class="formula">factorization ${chainText(S, r.planS.chain)}, separating sets ${attrSet(S, r.planS.X)}</dd>
        <dt>Estimator</dt><dd class="formula">${boolEstimator(2)}</dd>
      </dl>
      <p class="hint">Tuples with the same observed values have the same probabilities, so the estimator groups them and does not enumerate the pairs.</p>
    </div>`;
  }

  function setOpResults() {
    const q = state.q, T = q.rel, S = other(T), out = CAT.filter(a => q.out.includes(a)), union = q.op === 'union';
    if (!out.length) return '<div class="callout"><p>Select at least one output attribute.</p></div>';
    const r = E.setOpProject(W[T].ds, W[S].ds, state.n, theta(q.conds[0]), theta(q.conds[1]), out, q.op, q.alpha);
    if (!r.ok) return notFactorizable(r.failed);
    if (!r.assumption2) return sharedNullsFound();
    const rows = sortRows(r.rows).map(x => Object.assign({ cells: outCells(out, x.y), extra: [x.pT.toFixed(3), x.pS.toFixed(3)] }, x));
    return `
    <div class="card"><h3>Output tuples</h3>
      <p>SQL semantics returns ${recall(r.rows)} tuples that are in the result on the complete relations${union ? '' : `, and ${r.rows.filter(x => x.sql && !x.truth).length} that are not`}.</p>
      ${outputTable(outHead(out), rows, pct(1 - q.alpha, 0), ['in ' + T, 'in ' + S], 'SQL semantics')}
    </div>
    <div class="card"><h3>How CADE answers the query</h3>
      <dl class="facts">
        <dt>Each side</dt><dd>the probability that the tuple y is in the result of the side, P<sub>${T}</sub>(y) and P<sub>${S}</sub>(y), as for a query on one relation</dd>
        <dt>${T}</dt><dd class="formula">factorization ${chainText(T, r.planT.chain)}</dd>
        <dt>${S}</dt><dd class="formula">factorization ${chainText(S, r.planS.chain)}</dd>
        <dt>Estimator</dt><dd class="formula">${union ? `1 − (1 − P<sub>${T}</sub>(y)) · (1 − P<sub>${S}</sub>(y))` : `P<sub>${T}</sub>(y) · (1 − P<sub>${S}</sub>(y))`}</dd>
      </dl>
      <p class="hint">The two relations share no null symbol, so the two events are independent.</p>
    </div>`;
  }

  // ---------------------------------------------------------- sampling tab
  function samplingHTML() {
    const s = state.s, name = s.rel, ds = W[name].ds, n = state.n, isCount = s.kind === 'count', v = valueOf(name);
    const th = s.conds.filter(Boolean);
    const key = [name, s.kind, JSON.stringify(th), s.H].join('#');
    if (memo.camcKey !== key) {
      const t0 = performance.now();
      memo.camc = E.camc(ds, n, { kind: s.kind, theta: th }, s.H, state.seed * 13 + 5);
      memo.camcMs = performance.now() - t0; memo.camcKey = key; s.c = null;
    }
    const r = memo.camc;
    const sorted = r.ok ? Array.from(r.answers).filter(isFinite).sort((a, b) => a - b) : [];
    if (s.c === null && sorted.length) s.c = +sorted[Math.floor(sorted.length / 2)].toFixed(s.kind === 'avg' ? 1 : 0);
    const form = `<div class="card"><h3>Query and event</h3>
      <div class="query">${kw('SELECT')}<select id="skind" data-bind="skind" aria-label="Query">${['avg', 'sum', 'count', 'min', 'max'].map(k => `<option value="${k}" ${k === s.kind ? 'selected' : ''}>${k.toUpperCase()}(${k === 'count' ? '*' : v})</option>`).join('')}</select>${kw('FROM')}${relSelect('srel', 'srel', name)}${condHTML('s', 0, name, 'WHERE')}${condHTML('s', 1, name, 'AND')}</div>
      <div class="row"><label for="sOp">Event A: the answer is</label><select id="sOp" data-bind="sOp"><option value=">=" ${s.op === '>=' ? 'selected' : ''}>at least</option><option value="<" ${s.op === '<' ? 'selected' : ''}>less than</option></select>
        <input type="number" id="sC" data-bind="sC" step="1" value="${s.c === null ? '' : s.c}" aria-label="Threshold"><span class="hint">${isCount ? 'tuples' : E.UNIT.post === 'K' ? 'thousand dollars' : ''}</span></div>
      <div class="row"><label for="sH">Sampled repairs H</label><select id="sH" data-bind="sH">${[33, 133, 500].map(x => `<option ${x === s.H ? 'selected' : ''}>${x}</option>`).join('')}</select>
        <label for="sAlpha">Confidence level</label><select id="sAlpha" data-bind="sAlpha">${[0.25, 0.1, 0.05].map(a => `<option value="${a}" ${a === s.alpha ? 'selected' : ''}>${pct(1 - a, 0)}</option>`).join('')}</select></div>
    </div>`;
    if (!r.ok) return form + notFactorizable(name, `FactorSampler needs a factorization of ${lab(name, r.attr)}.`);
    if (!sorted.length) return form + '<div class="callout"><p>No tuple satisfies the selection condition in any sampled repair.</p></div>';
    const ev = E.eventProbability(r.answers, s.op, s.c, s.alpha);
    const fmt = isCount ? (x => String(Math.round(x))) : s.kind === 'sum' ? total : money;
    const truthIn = s.op === '>=' ? r.truth >= s.c : r.truth < s.c;
    const shared = E.sharedNulls(ds, n, r.Wm);
    const bundleValue = (a, x) => (a === 'income' ? x + E.UNIT.post : esc(valName(a, x)));
    return form + `
    <div class="card"><h3>Probability of the event</h3>
      <div class="stats">
        <div class="stat"><span class="k">Estimate of P(A)</span><span class="v">${ev.p.toFixed(3)}</span><span class="d">${pct(1 - s.alpha, 0)} confidence interval ${ev.lo.toFixed(3)} to ${ev.hi.toFixed(3)}</span></div>
        <div class="stat"><span class="k">Answer on the complete relation</span><span class="v">${isCount ? int(r.truth) : fmt(r.truth)}</span><span class="d">event A is ${truthIn ? 'true' : 'false'} on it</span></div>
        <div class="stat"><span class="k">Sampling</span><span class="v">${int(r.symbols)} × ${r.H}</span><span class="d">null symbols × repairs, ${memo.camcMs.toFixed(0)} ms</span></div>
      </div>
      <div class="legend"><span><i class="key-dot cade"></i>number of sampled repairs with this answer</span><span><i class="key-band"></i>event A</span><span><i class="key-tick"></i>complete relation</span></div>
      ${histogram(r.answers, { isInt: isCount, c: s.c, op: s.op, truth: r.truth, fmt })}
      <p class="hint">${shared ? 'A null symbol of a query attribute occurs in two or more tuples. CAMC gives all its occurrences the same sampled value and evaluates the query on every sampled repair.' : 'No null symbol of a query attribute is shared between tuples. Choose marked nulls on the left to share them.'}</p>
    </div>
    <div class="cols">
      <div class="card"><h3>Tuple bundles</h3>
        <p>One row per input tuple. A missing cell stores the values sampled for its null symbol, one per repair.</p>
        <div class="scroll"><table class="rel"><thead><tr><th>ID</th><th>attribute</th><th>null</th><th>values in repairs 1 to ${Math.min(6, r.H)}</th></tr></thead><tbody>${r.bundles.map(bd =>
          `<tr><td>${bd.i + 1}</td><td>${lab(name, bd.attr)}</td><td><span class="null">⊥<sub>${W[name].sym.get(bd.sym)}</sub></span></td><td>(${bd.values.map(x => bundleValue(bd.attr, x)).join(', ')}, …)</td></tr>`).join('')}</tbody></table></div>
      </div>
      <div class="card"><h3>FactorSampler</h3>
        <p>For each null symbol, one tuple that holds it is drawn uniformly. The factors are processed in reverse order, and each missing value is copied from a tuple drawn uniformly among the tuples with the same separating-set values.</p>
        <dl class="facts">${r.Wm.length ? r.Wm.map(a => `<dt>${lab(name, a)}</dt><dd class="formula">${chainText(name, r.chains[a])}</dd>`).join('') : '<dt>Query attributes</dt><dd>all complete: every repair gives the same answer.</dd>'}</dl>
      </div>
    </div>`;
  }

  // ------------------------------------------------------------ repair tab
  const ratesOf = name => { const r = {}; A.forEach(a => { r[a] = W[name].stats.perAttr[a] / state.n; }); return r; };
  function repairHTML() {
    const name = state.active, rel = state.rels[name], mg = mgOf(name), edges = E.repairEdges(mg), inc = A.filter(a => mg.incomplete[a]);
    const edgeText = e => lab(name, e[0]) + ' → ' + R(lab(name, e[1]));
    const names = list => list.map(a => lab(name, a));
    const intro = single() ? '' : `<p class="hint">Relations have separate m-graphs and are repaired separately. This page repairs <b>${name}</b>; choose the other relation on the left.</p>`;
    let mnar;
    if (rel.undo) {
      mnar = `<div class="callout ok"><p><b>Repaired ${names(rel.undo.C).join(', ')} in ${name}.</b> In this demo the repaired values come from the complete relation. Any imputation method can supply them. The remaining incomplete attributes are factorizable, so their queries are answered in Query answering.</p>
        <div class="row"><button class="btn" data-act="tab" data-arg="query">Open Query answering</button><button class="btn quiet" data-act="undoRepair">Undo the repair</button></div></div>
        <div class="cols"><div class="card"><h3>Before the repair</h3>${mgraph(rel.undo.shown, { name, hot: E.repairEdges(rel.undo.shown).map(e => e[0] + '>' + e[1]) })}</div><div class="card"><h3>After the repair</h3>${mgraph(mg, { name, before: rel.undo.shown })}</div></div>`;
    } else if (!edges.length) {
      mnar = `<div class="card"><h3>MNAR-Repair</h3><p>Every incomplete attribute of ${name} is factorizable, so no repair is needed. Choose the non-factorizable MNAR m-graph on the left to see a repair.</p></div>`;
    } else {
      const g = E.mnarRepair(mg, state.costs, ratesOf(name)), best = E.minimumRepair(mg, state.costs), after = E.repairGraph(mg, g.C);
      const toMinimum = g.total === best.total ? 'equal to the minimum' : `${(g.total / best.total).toFixed(2)} × the minimum`;
      // the non-factorizable attributes and the attributes whose missingness they cause
      const part = inc.filter(a => !E.isFactorizable(mg, a) || edges.some(e => e.includes(a)));
      // the attributes whose repair alone covers all considered edges and leaves only factorizable attributes
      const alone = part.filter(a => edges.every(e => e.includes(a)) && (x => A.every(b => !x.incomplete[b] || E.isFactorizable(x, b)))(E.repairGraph(mg, [a])));
      const [one, other] = g.C.length === 1 && g.C[0] === alone[1] ? [alone[1], alone[0]] : alone, cost = state.costs, rate = ratesOf(name);
      const why = alone.length !== 2 || part.length !== 2 || g.C[0] !== one ? `Repairing ${names(g.C).join(' and ')} covers all considered MNAR edges, and every remaining incomplete attribute is factorizable.`
        : `Repairing <b>${lab(name, one)}</b> or <b>${lab(name, other)}</b> alone covers both MNAR edges and makes the other attribute factorizable. MNAR-Repair selects ${lab(name, one)} because ${cost[one] < cost[other]
          ? `it costs less (${cost[one]} instead of ${cost[other]}).` : `both cost ${cost[one]} and ${lab(name, one)} has fewer missing values (${pct(rate[one])} and ${pct(rate[other])}).`}`;
      const rows = inc.map(a => {
        const own = edges.filter(e => e.includes(a)), chosen = g.C.includes(a);
        return `<tr${chosen ? ' class="pick"' : ''}><td>${lab(name, a)}</td><td>${E.isFactorizable(mg, a) ? 'yes' : 'no'}</td><td class="nowrap">${own.map(edgeText).join('<br>') || 'none'}</td><td><input type="number" id="cost-${a}" data-bind="cost" data-arg="${a}" min="1" max="10" step="1" value="${state.costs[a]}" aria-label="Repair cost of ${lab(name, a)}"></td><td>${chosen ? '<b>yes</b>' : 'no'}</td></tr>`;
      }).join('');
      const share = (st, a) => { const r = st.table.find(x => x.y === a); return r ? `${trim(r.left)} / ${r.edges} = ${trim(r.left / r.edges)}` : '<span class="no">no edge left</span>'; };
      mnar = `<div class="card" id="mnar-repair"><h3>MNAR-Repair</h3>
        <p>An MNAR edge goes from an incomplete attribute to the missingness mechanism of an incomplete attribute. MNAR-Repair considers only the MNAR edges that start at a non-factorizable attribute. Repairing an attribute, i.e., imputing all its missing values, covers the MNAR edges of the attribute and of its missingness mechanism. MNAR-Repair looks for a set of attributes of minimum total cost that covers all considered edges.</p>
        <div class="repair-top"><figure class="part"><figcaption>${part.every(a => !E.isFactorizable(mg, a)) ? 'Non-factorizable attributes in the m-graph' : 'Attributes of the considered MNAR edges'}</figcaption>${mgraph(mg, { name, only: part })}</figure>
        <div class="scroll"><table class="repair"><thead><tr><th>Incomplete attribute</th><th>Factorizable</th><th>Considered MNAR edges</th><th>Repair cost</th><th>Selected for repair</th></tr></thead><tbody>${rows}</tbody></table></div></div>
        <p class="why">${why}</p>
        <div class="stats">
          <div class="stat"><span class="k">Repair set of MNAR-Repair</span><span class="v">${setOf(names(g.C))}</span><span class="d">total cost ${g.total}, ${toMinimum}</span></div>
          <div class="stat"><span class="k">Minimum total cost</span><span class="v">${best.total}</span><span class="d">found by trying every set of attributes</span></div>
          <button class="btn" data-act="applyRepair">Repair ${names(g.C).join(' and ')}</button></div>
        <details class="sql"><summary>Steps of the algorithm</summary>
          <p style="margin:10px 0">MNAR-Repair uses Clarkson's 2-approximation algorithm, so its total cost is at most 2 times the minimum. The remaining cost of an attribute starts as its repair cost. Each step selects the attribute with the smallest remaining cost per uncovered edge. For each of these edges, this value is subtracted from the remaining cost of the other attribute of the edge. At the end, an attribute is left out if the others already cover all edges.</p>
          <div class="scroll"><table class="steps"><thead><tr><th>Attribute</th>${g.steps.map((st, i) => `<th><span class="top">Step ${i + 1}</span><br>remaining cost / uncovered edges</th>`).join('')}</tr></thead><tbody>
          ${A.filter(a => edges.some(e => e.includes(a))).map(a => `<tr><td>${lab(name, a)}</td>${g.steps.map(st => `<td class="nowrap">${a === st.chosen ? '<b>' + share(st, a) + '</b>' : share(st, a)}</td>`).join('')}</tr>`).join('')}
          <tr class="outcome"><td>Selected attribute</td>${g.steps.map(st => `<td><b>${lab(name, st.chosen)}</b></td>`).join('')}</tr>
          <tr><td>Covered edges</td>${g.steps.map(st => `<td class="nowrap">${st.removed.map(edgeText).join('<br>')}</td>`).join('')}</tr></tbody></table></div>
          <p class="hint" style="margin-top:8px">${g.dropped.length ? `Left out at the end: ${names(g.dropped).join(', ')}.` : 'No attribute is left out at the end.'}</p></details>
      </div>
      <div class="cols" id="repair-graphs"><div class="card"><h3>Current m-graph</h3>${mgraph(mg, { name, hot: edges.map(e => e[0] + '>' + e[1]) })}<div class="legend"><span><i class="key-line cause hot"></i>considered MNAR edge</span></div></div>
        <div class="card"><h3>After repairing ${setOf(names(g.C))}</h3>${mgraph(after, { name, before: mg })}<p class="hint">${A.filter(a => after.incomplete[a]).map(a => lab(name, a) + ' is ' + E.attrType(after, a)).join(', ') || 'No incomplete attribute remains'}. ${A.some(a => after.incomplete[a]) ? 'All of them are factorizable.' : ''}</p></div></div>`;
    }

    const mars = inc.filter(a => E.attrType(mg, a) === 'MAR');
    let mar;
    if (!mars.length) {
      mar = `<div class="card"><h3>MAR-Repair</h3><p>The current m-graph of ${name} has no MAR attribute. Choose the MAR m-graph on the left, or apply MNAR-Repair above.</p></div>`;
    } else {
      const y = mars.includes(state.marY) ? state.marY : mars[0], yn = lab(name, y);
      const m = E.marRepair(W[name].ds, state.n, y, state.seed + 3), X = m.X;
      const fmtEst = x => (y === 'income' ? money(x) : pct(x));
      const what = y === 'income' ? 'AVG(' + yn + ')' : 'Share of ' + yn + ' = ' + valName(y, E.DOMAIN[y].length - 1);
      const label = g => g.vals.map((x, k) => valName(X[k], x)).join(', ');
      mar = `<div class="card"><div class="card-head"><h3>MAR-Repair</h3><div class="row"><label for="marY">MAR attribute</label><select id="marY" data-bind="marY">${mars.map(a => `<option value="${a}" ${a === y ? 'selected' : ''}>${lab(name, a)}</option>`).join('')}</select></div></div>
        <p>The factor query of ${yn} groups the tuples by its separating set ${setOf(names(X))}. MAR-Repair imputes missing values of ${yn} in each group until every group has the same share of missing values, ω<sub>min</sub> = ${pct(m.omegaMin)}. A missing value in group x stays missing with probability ω<sub>min</sub> / ω<sub>x</sub>.</p>
        <div class="stats">
          <div class="stat"><span class="k">Imputed values</span><span class="v">${int(m.imputed)} of ${int(m.missing)}</span><span class="d">${pct(m.missing ? m.imputed / m.missing : 0, 0)} of the missing values of ${yn}</span></div>
          <div class="stat"><span class="k">${what}, observed values</span><span class="v">${fmtEst(m.before)} → ${fmtEst(m.after)}</span><span class="d">before → after the repair, no grouping</span></div>
          <div class="stat"><span class="k">Complete relation</span><span class="v">${fmtEst(m.truth)}</span><span class="d">ground truth</span></div>
        </div>
        <div class="legend"><span><i class="key-dot soft"></i>share of missing ${yn} before</span><span><i class="key-dot cade"></i>after MAR-Repair</span></div>
        ${barChart(m.rows.map(g => ({ label: label(g), bars: [
          { value: g.omega, cls: 'soft-fill', tip: `${label(g)}\nbefore: ${int(g.m)} of ${int(g.n)} missing` },
          { value: g.omegaAfter, cls: 'cade-fill', tip: `${label(g)}\nafter: ${int(g.m - g.imputed)} of ${int(g.n)} missing, ${int(g.imputed)} imputed` }] })), x => pct(x, 0))}
        <p class="hint">After the repair the missingness of ${yn} does not depend on ${names(X).join(', ')}, so ${yn} is MCAR and its factor query needs no grouping. The imputed values come from the complete relation in this demo.</p>
      </div>`;
    }
    return intro + mnar + mar;
  }

  // ---------------------------------------------------------------- events
  function applyExample(k) {
    const ex = examples()[k];
    if (!ex) return;
    Object.assign(state.q, ex.set, { detail: 0 });
    state.q.conds = ex.set.conds.map(c => (c ? Object.assign({}, c) : null));
    ['out', 'on'].forEach(key => { if (ex.set[key]) state.q[key] = ex.set[key].slice(); });
    if (state.n !== ex.n) { state.n = ex.n; world(); }
  }
  function act(name, arg) {
    const rel = state.rels[state.active], q = state.q;
    switch (name) {
      case 'dataset':
        if (arg === 'file') { state.tab = 'relation'; if (!files) state.askFile = true; else if (!fromFile()) openDataset('file'); }
        else if (arg !== state.dataset) openDataset(arg);
        else state.askFile = false;
        break;
      case 'active': state.active = arg; break;
      case 'preset':
        if (arg === 'random') drawMg(state.active);
        else { rel.preset = arg; rel.mg = presetMg(arg); rel.undo = null; }
        world(); break;
      case 'nulls': state.nulls = arg; world(); break;
      case 'resample': state.seed++; REL.forEach(r => { if (state.rels[r].preset === 'random') drawMg(r); }); world(); break;
      case 'tab': state.tab = arg; if (arg !== 'relation') state.askFile = false; break;
      case 'learn':
        rel.use = 'provided'; world();
        rel.learned = E.learnMg(W[state.active].ds, state.n); rel.learnedN = state.n; break;
      case 'use': rel.use = arg; world(); break;
      case 'useFile': {
        const d = E.fileDataset(state.file.csv, state.file.name, state.file.cat, state.file.num);
        if (d.error) { state.file.error = d.error; break; }
        state.file.error = ''; files = d; openDataset('file'); break;
      }
      case 'repairOf': state.active = arg; state.tab = 'repair'; break;
      case 'qform':
        q.form = arg; q.detail = 0; q.conds = [null, null];
        if (arg === 'setop') { q.kind = 'nonagg'; if (!q.out.length) q.out = ['job', 'skills']; }
        break;
      case 'qkind': q.kind = arg; break;
      case 'example': applyExample(arg); break;
      case 'applyRepair': {
        const shown = E.cloneMg(mgOf(state.active)), learned = rel.use === 'learned' ? rel.learned : null, C = E.mnarRepair(shown, state.costs, ratesOf(state.active)).C;
        rel.undo = { mg: E.cloneMg(rel.mg), shown, learned, learnedN: rel.learnedN, preset: rel.preset, C };
        rel.mg = E.repairGraph(rel.mg, C); rel.preset = 'custom'; world();
        if (learned) { rel.learned = E.repairGraph(learned, C); rel.use = 'learned'; world(); }
        break;
      }
      case 'undoRepair': {
        const u = rel.undo;
        rel.mg = u.mg; rel.preset = u.preset; rel.undo = null; world();
        if (u.learned) { rel.learned = u.learned; rel.learnedN = u.learnedN; rel.use = 'learned'; world(); }
        break;
      }
    }
    if (name === 'tab' || name === 'repairOf') { try { history.replaceState(null, '', '#' + state.tab); } catch (e) { /* the page still works without the address */ } }
    render();
  }
  function bind(name, arg, el) {
    const rel = state.rels[state.active], mg = rel.mg, q = state.q, s = state.s;
    const toggle = (list, on) => (on ? list.concat([arg]) : list.filter(a => a !== arg));
    switch (name) {
      case 'csv': {
        const f = el.files[0];
        if (f) f.text().then(text => { readFile(f.name, text); render(); });
        return;
      }
      case 'fileCat': state.file.cat[+arg] = +el.value; state.file.error = new Set(state.file.cat.concat([state.file.num])).size < 4 ? 'Choose four different columns.' : ''; break;
      case 'fileNum': state.file.num = +el.value; state.file.error = new Set(state.file.cat.concat([state.file.num])).size < 4 ? 'Choose four different columns.' : ''; break;
      case 'rate': state.rate = +el.value; world(); break;
      case 'size': state.n = +el.value; world(); break;
      case 'showComplete': state.showComplete = el.checked; break;
      case 'inc':
        mg.incomplete[arg] = el.checked;
        if (el.checked) mg.causes[arg] = []; else delete mg.causes[arg];
        rel.preset = 'custom'; rel.undo = null; world(); break;
      case 'cause': {
        const p = arg.split('|'), list = mg.causes[p[0]].filter(a => a !== p[1]);
        if (el.checked) list.push(p[1]);
        mg.causes[p[0]] = A.filter(a => list.includes(a));
        rel.preset = 'custom'; rel.undo = null; world(); break;
      }
      case 'dep': {
        const p = arg.split('|'), list = mg.deps.filter(d => !(d[0] === p[0] && d[1] === p[1]));
        if (el.checked) list.push(p);
        rel.mg = E.cloneMg({ incomplete: mg.incomplete, causes: mg.causes, deps: list });
        rel.preset = 'custom'; rel.undo = null; world(); break;
      }
      case 'missY': state.missY = el.value; break;
      case 'missX': state.missX = el.value; break;
      case 'condAttr': {
        const p = arg.split('|'), a = el.value;
        (p[0] === 'q' ? q : s).conds[+p[1]] = a ? (a === 'income' ? { attr: a, op: '>=', value: 1 } : { attr: a, op: '=', value: E.DOMAIN[a].length - 1 }) : null;
        q.detail = 0; break;
      }
      case 'condVal': {
        const p = arg.split('|'), x = el.value.split('|'), c = (p[0] === 'q' ? q : s).conds[+p[1]];
        c.op = x[0]; c.value = +x[1]; break;
      }
      case 'qrel': q.rel = el.value; q.detail = 0; break;
      case 'qfn': q.fn = el.value; break;
      case 'qop': q.op = el.value; break;
      case 'groupBy': q.groupBy = el.value; q.detail = 0; break;
      case 'detail': q.detail = +el.value; break;
      case 'out': q.out = toggle(q.out, el.checked); break;
      case 'on': { const next = toggle(q.on, el.checked); if (next.length) q.on = next; break; } // a join needs one attribute
      case 'alpha': q.alpha = +el.value; break;
      case 'srel': s.rel = el.value; break;
      case 'skind': s.kind = el.value; break;
      case 'sH': s.H = +el.value; break;
      case 'sAlpha': s.alpha = +el.value; break;
      case 'sOp': s.op = el.value; break;
      case 'sC': if (el.value !== '' && isFinite(+el.value)) s.c = +el.value; break;
      case 'cost': state.costs[arg] = Math.min(10, Math.max(1, Math.round(+el.value) || 1)); break;
      case 'marY': state.marY = el.value; break;
    }
    render();
  }

  function render() {
    const focus = document.activeElement && document.activeElement.id;
    $('rail').innerHTML = railHTML();
    $('tabs').innerHTML = tabsHTML();
    $('panel').innerHTML = ({ relation: relationHTML, query: queryHTML, sampling: samplingHTML, repair: repairHTML })[state.tab]();
    if (focus && $(focus)) $(focus).focus();
  }

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (el && !el.disabled) act(el.dataset.act, el.dataset.arg);
  });
  document.addEventListener('change', e => {
    const el = e.target.closest('[data-bind]');
    if (el) bind(el.dataset.bind, el.dataset.arg, el);
  });
  const tip = $('tip');
  document.addEventListener('mousemove', e => {
    const el = e.target.closest ? e.target.closest('[data-tip]') : null;
    if (!el) { tip.hidden = true; return; }
    tip.textContent = el.dataset.tip;
    tip.hidden = false;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, e.clientX + 14)) + 'px';
    tip.style.top = (e.clientY + 18 + h > window.innerHeight ? e.clientY - h - 12 : e.clientY + 18) + 'px';
  });
  document.addEventListener('mouseleave', () => { tip.hidden = true; });

  // the address may name a tab (#query), an example query (#ex-join) or the repair example (#repair-example)
  function fromAddress() {
    const h = location.hash.slice(1);
    if (TABS.some(t => t[0] === h)) state.tab = h;
    else if (h.slice(0, 3) === 'ex-' && examples()[h.slice(3)]) { state.tab = 'query'; applyExample(h.slice(3)); }
    else if (h === 'repair-example') {
      const rel = state.rels[REL[0]];
      rel.preset = 'mnarnf'; rel.mg = presetMg('mnarnf'); rel.undo = null;
      state.active = REL[0]; state.tab = 'repair'; world();
    }
  }
  REL.forEach(drawMg);
  world();
  fromAddress();
  window.addEventListener('hashchange', () => { fromAddress(); render(); });
  render();
})();
