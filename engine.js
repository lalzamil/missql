/* Engine of the demo for "Causality-Aware Query Answering on Incomplete Data".

   It builds the relations of a dataset, injects missing values according to an
   m-graph per relation, and runs the methods of the paper on the incomplete
   relations: learning of the m-graph, factorization, CADE for aggregation and
   non-aggregation queries, CAMC, MNAR-Repair and MAR-Repair.

   The complete relations are kept only to inject the missing values and to
   report the ground truth. No method reads a value that is missing. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Engine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------------------------------------------------------------- schema
  /* Every relation of the demo has three categorical attributes and one numeric
     attribute. The engine calls them education, job, skills and income in every
     dataset; NAMES gives the names of the current dataset. DOMAIN, INCOME_EDGES,
     NAMES, UNIT, RELATIONS and CAUSE_WEIGHT describe the current dataset. */
  const ATTRS = ['education', 'job', 'skills', 'income'];
  const DOMAIN = {}, INCOME_EDGES = [], NAMES = {}, UNIT = {}, RELATIONS = {}, CAUSE_WEIGHT = {};
  // dependencies between the attributes (black edges of the m-graph), as in Figure 1 of the paper
  const DATA_EDGES = [['job', 'income'], ['job', 'skills'], ['education', 'skills'], ['education', 'income']];
  // the dependencies that an m-graph of the demo may contain; each goes forward in the order of ATTRS
  const DEP_OPTIONS = [['education', 'job'], ['education', 'skills'], ['education', 'income'], ['job', 'skills'], ['job', 'income'], ['skills', 'income']];

  /* The datasets. The relations of a dataset have the same attributes, except that
     the numeric attribute has its own name (value) in each relation.
     edges: the intervals of the numeric attribute, used when it is in a separating
     set or in a selection condition.
     pExpert and median are indexed by job, then education. pJobBy (indexed by
     education) is used when job depends on education, and skillShift when the
     numeric attribute depends on skills. round: [limit, step] pairs.
     weights: when an attribute is a cause of missingness, a value with a larger
     weight makes the value more likely to be missing. */
  const DATASETS = {
    jobs: {
      short: 'Employees', label: 'Jobs and Offers', origin: 'synthetic',
      names: { education: 'education', job: 'job', skills: 'skills' },
      unit: { pre: '$', post: 'K', note: 'income and salary are stored in thousands of dollars.' },
      domain: { education: ['Undergrad', 'Grad'], job: ['Assistant', 'Consultant', 'Executive'], skills: ['Basic', 'Expert'] },
      edges: [50, 100, 200, 400, 800],
      weights: { education: [0.35, 1.975], job: [0.4, 0.8, 2.6], skills: [0.55, 1.6], income: [0.3, 0.45, 0.8, 1.5, 2.3, 3.0] },
      relations: {
        Jobs: {
          table: 'Jobs', value: 'income', about: 'one tuple per employee', shift: 0,
          pGrad: 0.4, pJob: [0.45, 0.37, 0.18],
          pJobBy: [[0.55, 0.35, 0.10], [0.30, 0.40, 0.30]], skillShift: [0.85, 1.2],
          pExpert: [[0.2, 0.4], [0.45, 0.7], [0.6, 0.85]],
          median: [[38, 55], [80, 125], [380, 700]], spread: [0.28, 0.28, 0.36],
          round: [[200, 5], [Infinity, 25]], min: 15, max: Infinity,
        },
        Offers: {
          table: 'Offers', value: 'salary', about: 'one tuple per job offer', shift: 7777,
          pGrad: 0.5, pJob: [0.35, 0.45, 0.20],
          pJobBy: [[0.45, 0.45, 0.10], [0.25, 0.45, 0.30]], skillShift: [0.88, 1.15],
          pExpert: [[0.3, 0.5], [0.5, 0.75], [0.7, 0.9]],
          median: [[42, 60], [90, 135], [420, 760]], spread: [0.25, 0.25, 0.34],
          round: [[200, 5], [Infinity, 25]], min: 15, max: Infinity,
        },
      },
      examples: {
        avg: 'Average income', byedu: 'Average income by education', expert: 'Average income of experts', count: 'Number of experts',
        join: 'Average salary of the offers that match an employee', max: 'Top income of undergraduates', who: 'Who earns 800K or more?',
        lower: 'High earners with a matching 800K offer', except: 'Profiles with a 400K income and no 800K offer',
      },
    },
    hospital: {
      short: 'Hospital', label: 'Patients and Claims', origin: 'synthetic',
      names: { education: 'smoker', job: 'condition', skills: 'surgery' },
      unit: { pre: '$', post: 'K', note: 'charges and payment are stored in thousands of dollars.' },
      domain: { education: ['No', 'Yes'], job: ['Mild', 'Moderate', 'Severe'], skills: ['No', 'Yes'] },
      edges: [5, 10, 20, 40, 80],
      weights: { education: [0.6, 1.8], job: [0.4, 0.9, 2.5], skills: [0.5, 1.8], income: [0.3, 0.5, 0.8, 1.4, 2.2, 3.0] },
      relations: {
        Patients: {
          table: 'Patients', value: 'charges', about: 'one tuple per patient', shift: 3131,
          pGrad: 0.3, pJob: [0.5, 0.32, 0.18],
          pJobBy: [[0.56, 0.31, 0.13], [0.36, 0.34, 0.30]], skillShift: [0.8, 1.35],
          pExpert: [[0.08, 0.14], [0.3, 0.42], [0.62, 0.78]],
          median: [[4, 5.5], [12, 17], [48, 72]], spread: [0.35, 0.35, 0.4],
          round: [[20, 0.5], [Infinity, 1]], min: 1, max: Infinity,
        },
        Claims: {
          table: 'Claims', value: 'payment', about: 'one tuple per insurance claim', shift: 9091,
          pGrad: 0.35, pJob: [0.4, 0.38, 0.22],
          pJobBy: [[0.46, 0.37, 0.17], [0.29, 0.39, 0.32]], skillShift: [0.82, 1.3],
          pExpert: [[0.1, 0.16], [0.35, 0.45], [0.65, 0.8]],
          median: [[3, 4], [9, 13], [38, 58]], spread: [0.3, 0.32, 0.38],
          round: [[20, 0.5], [Infinity, 1]], min: 1, max: Infinity,
        },
      },
      examples: {
        avg: 'Average charges', byedu: 'Average charges by smoker', expert: 'Average charges of surgery patients', count: 'Number of surgery patients',
        join: 'Average payment of the claims that match a patient', max: 'Largest charges of a non-smoker', who: 'Who is charged 80K or more?',
        lower: 'Charges of 80K or more with a matching 80K payment', except: 'Profiles with 40K charges and no 80K payment',
      },
    },
    school: {
      short: 'School', label: 'Students and Applicants', origin: 'synthetic',
      names: { education: 'scholarship', job: 'program', skills: 'tutoring' },
      unit: { pre: '', post: '', note: 'score and test_score are between 0 and 100.' },
      domain: { education: ['No', 'Yes'], job: ['Arts', 'Science', 'Engineering'], skills: ['No', 'Yes'] },
      edges: [50, 60, 70, 80, 90],
      weights: { education: [0.5, 1.8], job: [0.5, 0.9, 2.2], skills: [0.6, 1.6], income: [0.3, 0.5, 0.8, 1.3, 1.9, 2.6] },
      relations: {
        Students: {
          table: 'Students', value: 'score', about: 'one tuple per student', shift: 5557,
          pGrad: 0.35, pJob: [0.4, 0.35, 0.25],
          pJobBy: [[0.46, 0.34, 0.20], [0.29, 0.37, 0.34]], skillShift: [0.96, 1.05],
          pExpert: [[0.2, 0.3], [0.35, 0.5], [0.5, 0.65]],
          median: [[52, 62], [63, 73], [76, 86]], spread: [0.14, 0.12, 0.1],
          round: [[Infinity, 1]], min: 0, max: 100,
        },
        Applicants: {
          table: 'Applicants', value: 'test_score', about: 'one tuple per applicant', shift: 6449,
          pGrad: 0.25, pJob: [0.35, 0.35, 0.30],
          pJobBy: [[0.4, 0.35, 0.25], [0.2, 0.35, 0.45]], skillShift: [0.95, 1.06],
          pExpert: [[0.25, 0.35], [0.4, 0.5], [0.5, 0.6]],
          median: [[48, 58], [60, 69], [72, 82]], spread: [0.15, 0.13, 0.11],
          round: [[Infinity, 1]], min: 0, max: 100,
        },
      },
      examples: {
        avg: 'Average score', byedu: 'Average score by scholarship', expert: 'Average score of tutored students', count: 'Number of tutored students',
        join: 'Average test_score of the applicants that match a student', max: 'Top score without a scholarship', who: 'Who has a score of 90 or more?',
        lower: 'Scores of 90 or more with a matching applicant', except: 'Profiles with a score of 80 and no applicant with 90',
      },
    },
  };
  const intervals = (edges, post) => ['< ' + edges[0] + post].concat(edges.slice(1).map((e, k) => edges[k] + post + ' to ' + e + post), [edges[edges.length - 1] + post + ' or more']);
  function refill(target, source) { Object.keys(target).forEach(k => { delete target[k]; }); Object.assign(target, source); }
  // makes a dataset the current one
  function useDataset(d) {
    refill(DOMAIN, d.domain); DOMAIN.income = intervals(d.edges, d.unit.post);
    INCOME_EDGES.length = 0; d.edges.forEach(e => INCOME_EDGES.push(e));
    refill(NAMES, d.names); refill(UNIT, d.unit); refill(RELATIONS, d.relations); refill(CAUSE_WEIGHT, d.weights);
    return d;
  }
  useDataset(DATASETS.jobs);

  // m-graphs offered as starting points; the first three are those of Figure 1
  const PRESETS = {
    mcar: {
      label: 'MCAR',
      note: 'No missingness mechanism has a parent.',
      incomplete: { education: false, job: true, skills: true, income: true },
      causes: { job: [], skills: [], income: [] },
    },
    mar: {
      label: 'MAR',
      note: 'The missingness of {v} and skills depends on education, which is complete.',
      incomplete: { education: false, job: true, skills: true, income: true },
      causes: { job: [], skills: ['education'], income: ['education'] },
    },
    mnar: {
      label: 'Factorizable MNAR',
      note: 'The missingness of {v} and skills depends on job, which is incomplete and MCAR.',
      incomplete: { education: false, job: true, skills: true, income: true },
      causes: { job: [], skills: ['job'], income: ['job'] },
    },
    mnarnf: {
      label: 'Non-factorizable MNAR',
      note: 'The missingness of {v} depends on job, and the missingness of job depends on {v}.',
      incomplete: { education: true, job: true, skills: true, income: true },
      causes: { education: [], job: ['education', 'income'], skills: ['education'], income: ['education', 'job'] },
    },
  };

  // --------------------------------------------------------------- helpers
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(r) {
    let u = r(); if (u < 1e-12) u = 1e-12;
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
  }
  function uniq(arr) { return arr.filter((v, i) => arr.indexOf(v) === i); }
  function inOrder(arr) { return ATTRS.filter(a => arr.includes(a)); }
  function incomeBin(v) { let b = 0; for (const e of INCOME_EDGES) if (v >= e) b++; return b; }
  function subsets(arr) {
    const out = [];
    for (let m = 0; m < (1 << arr.length); m++) {
      const s = [];
      for (let j = 0; j < arr.length; j++) if (m & (1 << j)) s.push(arr[j]);
      out.push(s);
    }
    return out.sort((p, q) => p.length - q.length);
  }
  function permutations(arr) {
    if (arr.length <= 1) return [arr.slice()];
    const out = [];
    arr.forEach((x, i) => {
      permutations(arr.slice(0, i).concat(arr.slice(i + 1))).forEach(p => out.push([x].concat(p)));
    });
    return out;
  }
  // quantile of the standard normal distribution
  function zq(p) {
    const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
    const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
    const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
    const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
    const lowTail = q => (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    if (p < 0.02425) return lowTail(Math.sqrt(-2 * Math.log(p)));
    if (p > 1 - 0.02425) return -lowTail(Math.sqrt(-2 * Math.log(1 - p)));
    const q = p - 0.5, r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }

  // --------------------------------------------------------------- m-graph
  function cloneMg(mg) {
    const src = mg.deps || DATA_EDGES;
    const out = { incomplete: {}, causes: {}, deps: DEP_OPTIONS.filter(o => src.some(e => e[0] === o[0] && e[1] === o[1])) };
    ATTRS.forEach(a => {
      out.incomplete[a] = !!mg.incomplete[a];
      if (out.incomplete[a]) out.causes[a] = inOrder(mg.causes[a] || []);
    });
    return out;
  }
  function mgKey(mg) {
    return ATTRS.map(a => (mg.incomplete[a] ? a[0] + ':' + (mg.causes[a] || []).join(',') : '-')).join(';') +
      '#' + (mg.deps || DATA_EDGES).map(e => e[0][0] + e[1][0]).sort().join('');
  }
  // parents of every node: attributes and the missingness mechanisms R_Y
  function parentsOf(mg) {
    const parents = {};
    ATTRS.forEach(a => { parents[a] = []; });
    (mg.deps || DATA_EDGES).forEach(([u, v]) => parents[v].push(u));
    ATTRS.forEach(y => { if (mg.incomplete[y]) parents['R_' + y] = (mg.causes[y] || []).slice(); });
    return parents;
  }
  // d-separation test: is every node of A independent of every node of B given Z?
  function dsep(parents, A, B, Z) {
    const anc = new Set();
    const stack = A.concat(B, Z);
    while (stack.length) {
      const v = stack.pop();
      if (anc.has(v)) continue;
      anc.add(v);
      (parents[v] || []).forEach(p => stack.push(p));
    }
    const adj = {};
    anc.forEach(v => { adj[v] = new Set(); });
    anc.forEach(v => {
      const ps = parents[v] || [];
      ps.forEach(p => { adj[v].add(p); adj[p].add(v); });
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) { adj[ps[i]].add(ps[j]); adj[ps[j]].add(ps[i]); }
    });
    const given = new Set(Z), target = new Set(B), seen = new Set();
    const queue = A.filter(v => !given.has(v));
    while (queue.length) {
      const v = queue.pop();
      if (seen.has(v)) continue;
      seen.add(v);
      if (target.has(v)) return false;
      adj[v].forEach(w => { if (!given.has(w) && !seen.has(w)) queue.push(w); });
    }
    return true;
  }
  function mechanisms(mg, attrs) { return attrs.filter(a => mg.incomplete[a]).map(a => 'R_' + a); }
  function attrType(mg, y) {
    if (!mg.incomplete[y]) return 'complete';
    const ps = mg.causes[y] || [];
    if (!ps.length) return 'MCAR';
    return ps.every(p => !mg.incomplete[p]) ? 'MAR' : 'MNAR';
  }

  // ---------------------------------------------------------- factorization
  const planCache = new Map();

  /* Ordered factors [(A_1, X_1), ..., (A_n, X_n)] whose product gives the joint
     distribution of `target`. Each X_i is a minimal separating set among the
     later attributes: A_i is independent of the other later attributes given
     X_i, and independent of the missingness mechanisms of A_i and X_i given X_i. */
  function chainFor(mg, target, exclude, wide) {
    const ck = 'c|' + mgKey(mg) + '|' + target.join(',') + '|' + exclude.join(',') + (wide ? '|w' : '');
    if (planCache.has(ck)) return planCache.get(ck);
    const parents = parentsOf(mg);
    const extra = ATTRS.filter(a => !exclude.includes(a) && !target.includes(a));
    const less = (p, q) => { for (let k = 0; k < p.length; k++) if (p[k] !== q[k]) return p[k] < q[k]; return false; };
    let best = null;
    for (const add of subsets(extra)) {
      const S = ATTRS.filter(a => target.includes(a) || add.includes(a));
      // among equally small chains, prefer the one that lists an attribute before its causes
      for (const perm of permutations(S.slice().reverse())) {
        const chain = [];
        let size = 0, ok = true;
        for (let i = 0; i < perm.length && ok; i++) {
          const A = perm[i], later = perm.slice(i + 1);
          let found = null;
          for (const X of subsets(later)) {
            const others = later.filter(a => !X.includes(a));
            if (others.length && !dsep(parents, [A], others, X)) continue;
            const R = mechanisms(mg, [A].concat(X));
            if (R.length && !dsep(parents, [A], R, X)) continue;
            found = X; break;
          }
          if (!found) ok = false; else { chain.push({ A, X: inOrder(found) }); size += found.length; }
        }
        if (!ok) continue;
        // wide: fewest incomplete attributes in the separating sets, then fewest
        // attributes of the target in them, so that few tuples are left out
        const inX = uniq([].concat.apply([], chain.map(f => f.X)));
        const score = wide ? [inX.filter(a => mg.incomplete[a]).length, inX.filter(a => target.includes(a)).length, size] : [size];
        if (!best || less(score, best.score)) best = { chain, score };
      }
      if (best && !wide) break;
    }
    const result = best ? best.chain : null;
    planCache.set(ck, result);
    return result;
  }

  /* Separating set X for a query with attributes W (Y is the aggregated
     attribute, or null). Given X, the query attributes outside X are
     independent of the missingness mechanisms of all attributes in W and X,
     and the distribution of X is given by a chain of factors. */
  function planQuery(mg, W, Y) {
    const ck = 'q|' + mgKey(mg) + '|' + W.join(',') + '|' + (Y || '');
    if (planCache.has(ck)) return planCache.get(ck);
    const parents = parentsOf(mg);
    const cand = ATTRS.filter(a => a !== Y);
    let result = null;
    for (const X of subsets(cand)) {
      const rest = W.filter(a => !X.includes(a));
      const R = mechanisms(mg, uniq(W.concat(X)));
      if (R.length && rest.length && !dsep(parents, rest, R, X)) continue;
      const chain = chainFor(mg, X, Y ? [Y] : []);
      if (!chain) continue;
      result = { X, rest: inOrder(rest), chain };
      break;
    }
    planCache.set(ck, result);
    return result;
  }

  // factorization of one incomplete attribute, for display
  function factorizationOf(mg, y) {
    if (!mg.incomplete[y]) return null;
    const plan = planQuery(mg, [y], y);
    if (!plan) return { factorizable: false };
    return { factorizable: true, factors: [{ Z: [y], X: plan.X }].concat(plan.chain.map(f => ({ Z: [f.A], X: f.X }))) };
  }

  /* Factorization of the query attributes W of a non-aggregation query.
     X is the union of the separating sets. The attributes outside X are
     independent of each other given X, so the probability that a tuple with
     observed X satisfies the query is a product of factor-query outputs. */
  function boolPlan(mg, W) {
    const chain = chainFor(mg, inOrder(W), [], true);
    if (!chain) return null;
    const X = inOrder(uniq([].concat.apply([], chain.map(f => f.X))));
    return { chain, X, leaves: chain.filter(f => !X.includes(f.A)), inner: chain.filter(f => X.includes(f.A)) };
  }

  /* A random m-graph: random dependencies, random incomplete attributes and
     random causes of missingness. It is drawn again until the attributes are
     factorizable for every query of the demo, so no repair is needed. */
  function randomMg(seed, depsIn) {
    const r = rng(seed);
    const sets = subsets(ATTRS).filter(s => s.length);
    for (let tries = 0; tries < 400; tries++) {
      const deps = depsIn || DEP_OPTIONS.filter(() => r() < 0.55);
      const incomplete = {}, causes = {};
      ATTRS.forEach(a => { incomplete[a] = r() < 0.7; });
      ATTRS.forEach(y => { causes[y] = ATTRS.filter(x => x !== y && r() < 0.3); });
      const mg = cloneMg({ incomplete, causes, deps });
      if (ATTRS.filter(a => mg.incomplete[a]).length < 2) continue;
      if (!ATTRS.some(a => mg.incomplete[a] && mg.causes[a].length)) continue;
      if (!ATTRS.every(a => { const f = factorizationOf(mg, a); return !f || f.factorizable; })) continue;
      if (sets.every(W => boolPlan(mg, W) && planQuery(mg, W, null) && (!W.includes('income') || planQuery(mg, W, 'income')))) return mg;
    }
    return cloneMg(PRESETS.mnar);
  }

  // ----------------------------------------------------------------- data
  /* Draws the complete relation. deps are the dependencies of its m-graph:
     an attribute depends only on its parents. When a dependency is absent,
     the table of the attribute is averaged over the absent parent. */
  function generate(seed, N, relName, depsIn) {
    const rel = RELATIONS[relName || Object.keys(RELATIONS)[0]], deps = depsIn || DATA_EDGES;
    if (rel.rows) return fromRows(seed, N, rel);
    const has = (u, v) => deps.some(e => e[0] === u && e[1] === v);
    const eJ = has('education', 'job'), eS = has('education', 'skills'), eI = has('education', 'income');
    const jS = has('job', 'skills'), jI = has('job', 'income'), sI = has('skills', 'income');
    const pE = [1 - rel.pGrad, rel.pGrad];
    const average = (table, onJob, onEdu, viaLog) => [0, 1, 2].map(j => [0, 1].map(e => {
      if (onJob && onEdu) return table[j][e];
      let s = 0, w = 0;
      for (let jj = 0; jj < 3; jj++) for (let ee = 0; ee < 2; ee++) {
        if ((onJob && jj !== j) || (onEdu && ee !== e)) continue;
        const wt = (onJob ? 1 : rel.pJob[jj]) * (onEdu ? 1 : pE[ee]);
        s += wt * (viaLog ? Math.log(table[jj][ee]) : table[jj][ee]); w += wt;
      }
      return viaLog ? Math.exp(s / w) : s / w;
    }));
    const pExpert = average(rel.pExpert, jS, eS, false), median = average(rel.median, jI, eI, true);
    const meanSpread = rel.spread.reduce((s, x, j) => s + x * rel.pJob[j], 0);
    const spread = jI ? rel.spread : rel.spread.map(() => meanSpread);
    const base = seed * 1009 + rel.shift;
    const r = rng(base);
    const code = { education: new Uint8Array(N), job: new Uint8Array(N), skills: new Uint8Array(N), income: new Uint8Array(N) };
    const income = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const e = r() < rel.pGrad ? 1 : 0;
      const u = r(), pj = eJ ? rel.pJobBy[e] : rel.pJob;
      const j = u < pj[0] ? 0 : (u < pj[0] + pj[1] ? 1 : 2);
      const s = r() < pExpert[j][e] ? 1 : 0;
      let v = median[j][e] * (sI ? rel.skillShift[s] : 1) * Math.exp(spread[j] * gauss(r));
      const grade = rel.round.find(g => v < g[0])[1]; // pay grades
      v = Math.min(rel.max, Math.max(rel.min, Math.round(v / grade) * grade));
      code.education[i] = e; code.job[i] = j; code.skills[i] = s;
      income[i] = v; code.income[i] = incomeBin(v);
    }
    return Object.assign({ N, seed, rel: rel.table, code, income }, cellDraws(base, N));
  }
  // one random draw per cell decides whether the cell is missing, so a
  // change of the m-graph or of the rate moves as few cells as possible
  function cellDraws(base, N) {
    const U = {}, G = {};
    ATTRS.forEach((a, k) => {
      const ru = rng(base * 31 + 101 + k);
      const u = new Float32Array(N), g = new Float32Array(N);
      for (let i = 0; i < N; i++) { u[i] = ru(); g[i] = ru(); }
      U[a] = u; G[a] = g;
    });
    return { U, G };
  }

  // ------------------------------------------------------- relations from a file
  // text of a CSV file -> { header, rows }
  function parseCsv(text) {
    const rows = [];
    let row = [], cell = '', quoted = false;
    const s = text.replace(/^\uFEFF/, '');
    for (let i = 0; i <= s.length; i++) {
      const c = i < s.length ? s[i] : '\n';
      if (quoted) {
        if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"' && cell === '') quoted = true;
      else if (c === ',') { row.push(cell.trim()); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (cell !== '' || row.length) { row.push(cell.trim()); rows.push(row); }
        row = []; cell = '';
      } else cell += c;
    }
    const header = rows.shift() || [];
    return { header, rows: rows.filter(r => r.length === header.length) };
  }
  const isNull = v => v === '' || /^(na|n\/a|nan|null|none|\?)$/i.test(v);
  const isNumber = v => v !== '' && isFinite(+v);
  // the columns of a file that can be used: numeric columns and columns with few values
  function fileColumns(csv) {
    return csv.header.map((name, k) => {
      const seen = new Set();
      let numeric = true, filled = 0;
      for (const r of csv.rows) {
        if (isNull(r[k])) continue;
        filled++; if (seen.size <= 5000) seen.add(r[k]);
        if (numeric && !isNumber(r[k])) numeric = false;
      }
      return { k, name, distinct: seen.size, numeric: numeric && filled > 0, usable: filled > 0 };
    });
  }
  /* A dataset with one relation from a file: cat = three columns used as
     categories (at most 6 values each; the other values become "other"), num =
     the numeric column. The tuples with a missing value in these columns are left
     out, so the relation is complete before the demo injects missing values. */
  function fileDataset(csv, fileName, cat, num) {
    const idName = v => (v.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'column').replace(/^(\d)/, 'c$1');
    const cols = cat.concat([num]), kept = csv.rows.filter(r => cols.every(k => !isNull(r[k])) && isNumber(r[num]));
    if (kept.length < 200) return { error: 'The file has ' + kept.length + ' tuples without missing values in these columns. The demo needs at least 200.' };
    const values = Float64Array.from(kept, r => +r[num]), sorted = Float64Array.from(values).sort();
    const edges = [];
    for (let k = 1; k < 6; k++) { const e = +sorted[Math.floor(k * sorted.length / 6)].toPrecision(4); if (e > sorted[0] && !edges.includes(e)) edges.push(e); }
    if (edges.length < 2) return { error: 'The numeric column has too few different values.' };
    const slots = ['education', 'job', 'skills'], domain = {}, weights = {}, names = {}, code = {};
    slots.forEach((a, j) => {
      const count = new Map();
      kept.forEach(r => count.set(r[cat[j]], (count.get(r[cat[j]]) || 0) + 1));
      let top = Array.from(count.keys()).sort((x, y) => count.get(y) - count.get(x));
      const rest = top.length > 6; if (rest) top = top.slice(0, 5);
      top.sort((x, y) => (isNumber(x) && isNumber(y) ? x - y : (x < y ? -1 : 1)));
      if (rest) top.push('other');
      const at = new Map(top.map((v, k) => [v, k])), c = new Uint8Array(kept.length), sum = top.map(() => 0), cnt = top.map(() => 0);
      kept.forEach((r, i) => { const v = at.has(r[cat[j]]) ? at.get(r[cat[j]]) : top.length - 1; c[i] = v; sum[v] += values[i]; cnt[v]++; });
      // when the attribute is a cause, the groups with larger values lose more values
      const order = top.map((_, k) => k).sort((x, y) => sum[x] / cnt[x] - sum[y] / cnt[y]);
      domain[a] = top; code[a] = c; names[a] = idName(csv.header[cat[j]]);
      weights[a] = top.map((_, k) => 0.4 * Math.pow(6, top.length > 1 ? order.indexOf(k) / (top.length - 1) : 0));
    });
    weights.income = edges.concat([0]).map((_, k) => 0.4 * Math.pow(6, k / edges.length));
    const table = idName(fileName.replace(/\.[^.]*$/, '')), value = idName(csv.header[num]);
    const taken = new Set([value]);
    slots.forEach(a => { while (taken.has(names[a])) names[a] += '_2'; taken.add(names[a]); });
    return {
      label: fileName, origin: 'file', names, domain, edges, weights, unit: { pre: '', post: '', note: '' },
      left: csv.rows.length - kept.length,
      relations: { [table]: { table, value, about: 'one tuple per row of the file', shift: 0, rows: { code, values } } },
    };
  }
  // the tuples of a file in a random order, at most N of them
  function fromRows(seed, N, rel) {
    const total = rel.rows.values.length, M = Math.min(N, total), r = rng(seed * 1009 + 17);
    const order = Array.from({ length: total }, (_, i) => i);
    for (let i = 0; i < M; i++) { const j = i + Math.floor(r() * (total - i)), t = order[i]; order[i] = order[j]; order[j] = t; }
    const code = {}, income = new Float64Array(M);
    ATTRS.forEach(a => { code[a] = new Uint8Array(M); });
    for (let i = 0; i < M; i++) {
      const k = order[i];
      code.education[i] = rel.rows.code.education[k]; code.job[i] = rel.rows.code.job[k]; code.skills[i] = rel.rows.code.skills[k];
      income[i] = rel.rows.values[k]; code.income[i] = incomeBin(income[i]);
    }
    return Object.assign({ N: M, seed, rel: rel.table, code, income }, cellDraws(seed * 1009 + rel.shift, M));
  }

  /* Injects missing values following the m-graph. The probability that t.Y is
     missing depends on the values that the parents of R_Y take in t.
     nullType 'nonrep': every missing cell has its own null symbol.
     nullType 'marked': similar tuples with the same unknown value of Y may share a symbol. */
  function inject(pool, mgIn, rate, nullType) {
    const mg = cloneMg(mgIn), N = pool.N;
    const miss = {}, sym = {};
    let nSym = 0;
    ATTRS.forEach(y => {
      miss[y] = new Uint8Array(N);
      sym[y] = new Int32Array(N).fill(-1);
      if (!mg.incomplete[y]) return;
      const w = new Float64Array(N);
      let mean = 0;
      for (let i = 0; i < N; i++) {
        let v = 1;
        for (const c of mg.causes[y]) v *= CAUSE_WEIGHT[c][pool.code[c][i]];
        w[i] = v; mean += v;
      }
      mean /= N;
      const open = new Map();
      for (let i = 0; i < N; i++) {
        if (pool.U[y][i] >= Math.min(0.92, rate * w[i] / mean)) continue;
        miss[y][i] = 1;
        if (nullType === 'marked') {
          // tuples share a symbol only if they have the same unknown value of Y
          // and agree on education, job and skills
          const value = [pool.code.education[i], pool.code.job[i], pool.code.skills[i], pool.income[i]].slice(0, y === 'income' ? 4 : 3).join('|');
          const g = open.get(value);
          if (g && g.left > 0) { sym[y][i] = g.id; g.left--; }
          else { sym[y][i] = nSym; open.set(value, { id: nSym, left: Math.floor(pool.G[y][i] * 4) }); nSym++; }
        } else sym[y][i] = nSym++;
      }
    });
    const rel = RELATIONS[pool.rel];
    return { N, table: rel.table, value: rel.value, code: pool.code, income: pool.income, miss, sym, nSym, mg, rate, nullType };
  }

  function nullStats(ds, n) {
    const perAttr = {}, occ = new Map();
    let cells = 0;
    ATTRS.forEach(a => {
      let m = 0;
      for (let i = 0; i < n; i++) if (ds.miss[a][i]) { m++; const k = ds.sym[a][i]; occ.set(k, (occ.get(k) || 0) + 1); }
      perAttr[a] = m; cells += m;
    });
    let sumTk2 = 0, shared = 0;
    occ.forEach(c => { sumTk2 += c * c; if (c > 1) shared++; });
    return { perAttr, cells, symbols: occ.size, sumTk2, shared };
  }
  // true if a null symbol of these attributes occurs in two tuples
  function sharedNulls(ds, n, attrs) {
    for (const a of attrs) {
      const seen = new Set();
      for (let i = 0; i < n; i++) if (ds.miss[a][i]) { const k = ds.sym[a][i]; if (seen.has(k)) return true; seen.add(k); }
    }
    return false;
  }

  // ------------------------------------------------- learning of the m-graph
  // upper tail of the chi-square distribution with df degrees of freedom
  function chiTail(x, df) {
    if (!(x > 0)) return 1;
    const a = df / 2, z = x / 2;
    let g = 0; // logarithm of the gamma function
    { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.001208650973866179, -0.000005395239384953];
      let y = a, t = a + 5.5, sum = 1.000000000190015; t -= (a + 0.5) * Math.log(t);
      for (const k of c) sum += k / ++y;
      g = -t + Math.log(2.5066282746310005 * sum / a); }
    if (z < a + 1) {
      let term = 1 / a, sum = term;
      for (let k = 1; k < 500; k++) { term *= z / (a + k); sum += term; if (term < sum * 1e-14) break; }
      return Math.max(0, 1 - sum * Math.exp(-z + a * Math.log(z) - g));
    }
    let b = z + 1 - a, c = 1e300, d = 1 / b, h = d;
    for (let k = 1; k < 500; k++) {
      const an = -k * (k - a); b += 2;
      d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
      c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
      d = 1 / d; const m = d * c; h *= m;
      if (Math.abs(m - 1) < 1e-14) break;
    }
    return Math.exp(-z + a * Math.log(z) - g) * h;
  }
  /* Conditional independence test (G-test) of x and y given S on the tuples in
     which the attributes of the test are observed (test-wise deletion). x is an
     attribute or the missingness mechanism of an attribute ('R_job'). causes: the
     causes of missingness found so far; when given, the observed tuples are
     weighted so that they represent all tuples. Returns the p-value. */
  function independence(ds, n, x, y, S, causes) {
    const mech = x.slice(0, 2) === 'R_' ? x.slice(2) : null, need = uniq((mech ? [y] : [x, y]).concat(S));
    const factors = [];
    if (causes) { // the attributes of the test, their causes, the causes of these, and so on
      for (let k = 0; k < need.length; k++) {
        const pa = causes[need[k]];
        if (!pa || !pa.length) continue;
        factors.push(need[k]); pa.forEach(p => { if (!need.includes(p)) need.push(p); });
      }
    }
    const rate = factors.map(v => { // probability that v is observed, for each value of its causes
      const tab = new Map(), pa = causes[v];
      for (let i = 0; i < n; i++) {
        if (pa.some(p => ds.miss[p][i])) continue;
        const k = pa.map(p => ds.code[p][i]).join('|'); let c = tab.get(k); if (!c) tab.set(k, c = [0, 0]);
        c[0]++; if (!ds.miss[v][i]) c[1]++;
      }
      return tab;
    });
    const dx = mech ? 2 : DOMAIN[x].length, dy = DOMAIN[y].length, strata = new Map();
    let sw = 0, sw2 = 0;
    for (let i = 0; i < n; i++) {
      if (need.some(a => ds.miss[a][i])) continue;
      let w = 1;
      factors.forEach((v, k) => { const c = rate[k].get(causes[v].map(p => ds.code[p][i]).join('|')); w *= c[0] / c[1]; });
      const key = S.map(a => ds.code[a][i]).join('|');
      let t = strata.get(key); if (!t) strata.set(key, t = new Float64Array(dx * dy));
      t[(mech ? ds.miss[mech][i] : ds.code[x][i]) * dy + ds.code[y][i]] += w;
      sw += w; sw2 += w * w;
    }
    if (!sw) return 1;
    const scale = sw / sw2; // the weighted tuples count as (sum of weights)^2 / (sum of squared weights) tuples
    let g = 0, df = 0;
    strata.forEach(t => {
      const r = new Float64Array(dx), c = new Float64Array(dy);
      let tot = 0;
      for (let a = 0; a < dx; a++) for (let b = 0; b < dy; b++) { r[a] += t[a * dy + b]; c[b] += t[a * dy + b]; tot += t[a * dy + b]; }
      const nr = r.filter(v => v > 0).length, nc = c.filter(v => v > 0).length;
      if (nr < 2 || nc < 2) return;
      df += (nr - 1) * (nc - 1);
      for (let a = 0; a < dx; a++) for (let b = 0; b < dy; b++) { const o = t[a * dy + b]; if (o > 0) g += 2 * scale * o * Math.log(o * tot / (r[a] * c[b])); }
    });
    return df ? chiTail(g, df) : 1;
  }
  /* Learns the m-graph from the incomplete relation with the steps of MVPC
     (Tu et al. 2019) for discrete attributes; the numeric attribute is used
     through its intervals.
     1. Causes of missingness: an edge A -> R_Y stays if A and R_Y are dependent
        given every set of the other candidate causes.
     2. Dependencies: an edge between two attributes stays if they are dependent
        given every set of their neighbours, on the observed tuples.
     3. The dependencies that are left are tested again on weighted tuples, since
        deleting tuples can create dependencies.
     4. The dependencies are directed in the order of the attributes.
     No missing value is read. */
  function learnMg(ds, n, alpha) {
    const level = alpha || 0.01, incomplete = {}, causes = {};
    ATTRS.forEach(a => { incomplete[a] = ds.mg.incomplete[a]; });
    const search = (candidates, test, maxSize) => { // removes a candidate when some set of the others separates it
      let left = candidates.slice();
      for (let size = 0; size <= maxSize; size++) {
        const now = left.slice();
        left = left.filter(a => !subsets(now.filter(b => b !== a)).some(S => S.length === size && test(a, S) > level));
      }
      return left;
    };
    ATTRS.filter(y => incomplete[y]).forEach(y => {
      causes[y] = search(ATTRS.filter(a => a !== y), (a, S) => independence(ds, n, 'R_' + y, a, S), 3);
    });
    const prune = (pairs, weighted) => {
      let left = pairs.slice();
      for (let size = 0; size <= 2; size++) {
        const now = left.slice(), near = (a, b) => uniq([].concat.apply([], now.filter(e => e.includes(a)).map(e => e.filter(v => v !== a)))).filter(v => v !== b);
        left = left.filter(([a, b]) => {
          const sets = subsets(near(a, b)).concat(subsets(near(b, a))).filter(S => S.length === size);
          return !sets.some(S => independence(ds, n, a, b, S, weighted ? causes : null) > level);
        });
      }
      return left;
    };
    const deps = prune(prune(DEP_OPTIONS.map(e => e.slice()), false), true);
    return cloneMg({ incomplete, causes, deps });
  }
  // compares the edges of a learned m-graph with those of the m-graph that generated the missing values
  function compareMg(learned, given) {
    const edges = mg => ({
      cause: [].concat.apply([], ATTRS.filter(y => mg.incomplete[y]).map(y => mg.causes[y].map(x => x + '>R_' + y))),
      dep: mg.deps.map(e => e.join('>')),
    });
    const a = edges(learned), b = edges(given), out = {};
    ['cause', 'dep'].forEach(k => { out[k] = { found: b[k].filter(e => a[k].includes(e)), missed: b[k].filter(e => !a[k].includes(e)), extra: a[k].filter(e => !b[k].includes(e)) }; });
    return out;
  }

  // ------------------------------------------------------------ conditions
  // a condition is {attr, op, value}: '=' on a category, '>=' or '<' on an edge of the numeric attribute
  function predHolds(p, code) {
    if (p.attr === 'income') return p.op === '>=' ? code >= p.value + 1 : code < p.value + 1;
    return code === p.value;
  }
  function predText(p, valueName) {
    if (p.attr === 'income') return (valueName || 'income') + ' ' + p.op + ' ' + INCOME_EDGES[p.value];
    return p.attr + " = '" + DOMAIN[p.attr][p.value].replace(/'/g, "''") + "'";
  }
  function holdsOnComplete(ds, theta, i) {
    for (const p of theta) if (!predHolds(p, ds.code[p.attr][i])) return false;
    return true;
  }
  // SQL semantics: a condition on a missing value is not true
  function holdsOnObserved(ds, theta, i) {
    for (const p of theta) if (ds.miss[p.attr][i] || !predHolds(p, ds.code[p.attr][i])) return false;
    return true;
  }
  function truthAvg(ds, n, theta) {
    let s = 0, c = 0;
    for (let i = 0; i < n; i++) if (holdsOnComplete(ds, theta, i)) { s += ds.income[i]; c++; }
    return c ? s / c : NaN;
  }
  function sqlAvg(ds, n, theta) {
    let s = 0, c = 0;
    for (let i = 0; i < n; i++) if (!ds.miss.income[i] && holdsOnObserved(ds, theta, i)) { s += ds.income[i]; c++; }
    return { value: c ? s / c : NaN, n: c };
  }

  // ------------------------------------------------- distribution of X
  /* Evaluates the factor queries of the chain on the first n tuples and joins
     them: returns the estimated probability of every value of X. */
  function chainDist(ds, n, chain, X) {
    if (!chain.length) return { probs: new Map([['', 1]]), used: n };
    const tabs = chain.map(f => {
      const counts = new Map(), tot = new Map();
      let used = 0;
      for (let i = 0; i < n; i++) {
        if (ds.miss[f.A][i] || f.X.some(x => ds.miss[x][i])) continue;
        const xk = f.X.map(x => ds.code[x][i]).join('|');
        const k = xk + '>' + ds.code[f.A][i];
        counts.set(k, (counts.get(k) || 0) + 1);
        tot.set(xk, (tot.get(xk) || 0) + 1);
        used++;
      }
      return { counts, tot, used };
    });
    const S = chain.map(f => f.A);
    const probs = new Map();
    const assign = {};
    let total = 0;
    (function walk(d) {
      if (d === S.length) {
        let p = 1;
        for (let k = 0; k < chain.length && p > 0; k++) {
          const f = chain[k], xk = f.X.map(x => assign[x]).join('|');
          const t = tabs[k].tot.get(xk);
          p = t ? p * (tabs[k].counts.get(xk + '>' + assign[f.A]) || 0) / t : 0;
        }
        if (p > 0) { const key = X.map(x => assign[x]).join('|'); probs.set(key, (probs.get(key) || 0) + p); total += p; }
        return;
      }
      for (let v = 0; v < DOMAIN[S[d]].length; v++) { assign[S[d]] = v; walk(d + 1); }
    })(0);
    probs.forEach((p, k) => probs.set(k, p / total));
    return { probs, used: Math.min.apply(null, tabs.map(t => t.used)) };
  }

  // ---------------------------------------------- CADE for aggregation queries
  /* q = avg(Y) over the tuples that satisfy theta, Y the numeric attribute.
     Law of total expectation over the separating set X:
     E[Y | theta] = sum over x of E[Y | X = x, theta] P(X = x | theta).
     The modified factor query returns the sample mean in each group X = x.
     The remaining factor queries return P(X = x | theta). */
  function cadeAvg(ds, n, theta, alpha) {
    const mg = ds.mg, Y = 'income';
    const thAttrs = uniq(theta.map(p => p.attr));
    const W = uniq([Y].concat(thAttrs));
    const plan = planQuery(mg, W, Y);
    const truth = truthAvg(ds, n, theta), sql = sqlAvg(ds, n, theta);
    if (!plan) return { ok: false, truth, sql: sql.value, W };
    const X = plan.X;
    const outside = thAttrs.filter(a => !X.includes(a)); // attributes of theta that are not in X
    const groups = new Map();
    for (let i = 0; i < n; i++) {
      if (X.some(x => ds.miss[x][i])) continue;
      const key = X.map(x => ds.code[x][i]).join('|');
      let g = groups.get(key);
      if (!g) groups.set(key, g = { nTh: 0, kTh: 0, cnt: 0, sum: 0, sq: 0 });
      if (outside.some(a => ds.miss[a][i])) continue;
      g.nTh++;
      if (!holdsOnComplete(ds, theta, i)) continue; // all attributes of theta are observed here
      g.kTh++;
      if (!ds.miss[Y][i]) { const y = ds.income[i]; g.cnt++; g.sum += y; g.sq += y * y; }
    }
    const dist = chainDist(ds, n, plan.chain, X);
    const rows = [];
    let wsum = 0, cntAll = 0, kAll = 0;
    groups.forEach((g, key) => {
      const pTheta = g.nTh ? g.kTh / g.nTh : 0;
      const w = (dist.probs.get(key) || 0) * pTheta;
      if (w > 0 && g.cnt > 0) {
        const mu = g.sum / g.cnt;
        const s2 = g.cnt > 1 ? Math.max(0, (g.sq - g.sum * g.sum / g.cnt) / (g.cnt - 1)) : 0;
        rows.push({ key, vals: key === '' ? [] : key.split('|').map(Number), n: g.cnt, mu, s2, w });
        wsum += w; cntAll += g.cnt; kAll += g.kTh;
      }
    });
    if (!rows.length) return { ok: true, empty: true, truth, sql: sql.value, plan, W, rows: [] };
    let est = 0;
    rows.forEach(r => { r.w /= wsum; r.share = r.n / cntAll; est += r.w * r.mu; });
    // variance of the estimate: the group means are independent of each other
    // and of the group weights; the weights of the groups follow the counts
    let within = 0, second = 0;
    rows.forEach(r => { within += r.w * r.w * r.s2 / r.n; second += r.w * r.mu * r.mu; });
    const exactWeights = X.every(a => !mg.incomplete[a]) && outside.every(a => !mg.incomplete[a]);
    const between = exactWeights || rows.length < 2 ? 0 : Math.max(0, second - est * est) / Math.max(1, kAll);
    const se = Math.sqrt(within + between);
    const z = zq(1 - alpha / 2);
    rows.sort((p, q) => (p.key < q.key ? -1 : 1));
    return { ok: true, est, se, lo: est - z * se, hi: est + z * se, truth, sql: sql.value, plan, W, rows, exactWeights };
  }

  function convergence(ds, theta, sizes, alpha) {
    return sizes.filter(s => s <= ds.N).map(s => {
      const r = cadeAvg(ds, s, theta, alpha);
      return { n: s, truth: r.truth, sql: r.sql, est: r.ok && !r.empty ? r.est : NaN, lo: r.lo, hi: r.hi };
    });
  }

  /* q = count(*) or sum(Y) over the tuples that satisfy theta.
     COUNT = |T| P(theta) and SUM = |T| P(theta) q, where q is the answer of
     cadeAvg. When theta uses only complete attributes, the tuples are counted. */
  function cadeSumCount(ds, n, theta, fn) {
    const attrs = uniq(theta.map(p => p.attr)), exact = attrs.every(a => !ds.mg.incomplete[a]);
    let tc = 0, ts = 0, sc = 0, ss = 0;
    for (let i = 0; i < n; i++) {
      if (holdsOnComplete(ds, theta, i)) { tc++; ts += ds.income[i]; }
      if (holdsOnObserved(ds, theta, i)) { sc++; if (!ds.miss.income[i]) ss += ds.income[i]; }
    }
    const out = { ok: true, exact, truth: fn === 'sum' ? ts : tc, sql: fn === 'sum' ? ss : sc, W: uniq((fn === 'sum' ? ['income'] : []).concat(attrs)) };
    let p = sc / n;
    if (!exact) {
      const plan = planQuery(ds.mg, attrs, null);
      if (!plan) return Object.assign(out, { ok: false });
      const X = plan.X, need = uniq(X.concat(attrs)), groups = new Map();
      for (let i = 0; i < n; i++) {
        if (need.some(a => ds.miss[a][i])) continue;
        const k = X.map(a => ds.code[a][i]).join('|'); let g = groups.get(k); if (!g) groups.set(k, g = [0, 0]);
        g[0]++; if (holdsOnComplete(ds, theta, i)) g[1]++;
      }
      const dist = chainDist(ds, n, plan.chain, X);
      let w = 0; p = 0;
      groups.forEach((g, k) => { const q = dist.probs.get(k) || 0; w += q; p += q * g[1] / g[0]; });
      p = w ? p / w : 0;
      out.plan = plan;
    }
    out.p = p;
    if (fn === 'sum') {
      out.avg = cadeAvg(ds, n, theta, 0.05);
      if (!out.avg.ok) return Object.assign(out, { ok: false });
    }
    out.est = n * p * (fn === 'sum' ? (out.avg.empty ? 0 : out.avg.est) : 1);
    return out;
  }

  const notNull = a => a + ' IS NOT NULL';
  const andLines = (parts, pad) => parts.join('\n' + pad + 'AND ');
  // factor queries of a chain as common table expressions; tag keeps names apart
  function chainCtes(chain, table, tag) {
    return chain.map(f => {
      const cols = f.X.concat([f.A]).join(', ');
      const what = f.X.length ? 'P(' + f.A + ' | ' + f.X.join(', ') + ')' : 'P(' + f.A + ')';
      return 'F' + tag + '_' + f.A + ' AS (\n  -- factor query for ' + what + '\n  SELECT ' + cols +
        ', COUNT(*) * 1.0 / SUM(COUNT(*)) OVER (' + (f.X.length ? 'PARTITION BY ' + f.X.join(', ') : '') + ') AS pr_' + f.A +
        '\n  FROM ' + table + '\n  WHERE ' + andLines([f.A].concat(f.X).map(notNull), '    ') + '\n  GROUP BY ' + cols + '\n)';
    });
  }
  function chainJoin(chain, X, tag, where) {
    return 'P' + tag + ' AS (\n  -- join the factor queries, multiply their probabilities,\n  -- and sum over the attributes that are not in the separating set\n' +
      '  SELECT ' + X.join(', ') + ', SUM(' + chain.map(f => 'pr_' + f.A).join(' * ') + ') AS pr\n  FROM ' +
      chain.map(f => 'F' + tag + '_' + f.A).join(' NATURAL JOIN ') +
      (where.length ? '\n  WHERE ' + andLines(where, '    ') : '') + '\n  GROUP BY ' + X.join(', ') + '\n)';
  }

  // the SQL text with the attribute names of the current dataset instead of the keys of the engine
  const rename = sql => (sql === null ? null : sql.replace(/(^|[^A-Za-z'])(education|job|skills)(?![A-Za-z'])/g, (m, c, a) => c + NAMES[a]));
  // the rewritten query that a database system runs for cadeAvg
  const sqlForAvg = (plan, theta, names) => rename(avgText(plan, theta, names));
  const sqlForJoinAvg = (a, b, T, S, J, thT, thS) => rename(joinAvgText(a, b, T, S, J, thT, thS));
  function avgText(plan, theta, names) {
    const table = names ? names.table : 'Jobs', Y = names ? names.value : 'income';
    const X = plan.X, th = theta.map(p => predText(p, Y));
    const thAttrs = uniq(theta.map(p => p.attr));
    const outside = thAttrs.filter(a => !X.includes(a));
    const nameOf = a => (a === 'income' ? Y : a);
    if (!X.length) {
      return '-- X is empty: the observed values of ' + Y + ' are a random sample\n' +
        'SELECT AVG(' + Y + ') AS answer\nFROM ' + table + '\nWHERE ' + andLines([notNull(Y)].concat(th), '  ') + ';';
    }
    const xs = X.join(', ');
    const ctes = [];
    ctes.push('C1 AS (\n  -- modified factor query: sample mean of ' + Y + ' in each group of (' + xs + ')\n' +
      '  SELECT ' + xs + ', AVG(' + Y + ') AS mu\n  FROM ' + table + '\n  WHERE ' +
      andLines([notNull(Y)].concat(X.map(notNull), th), '    ') + '\n  GROUP BY ' + xs + '\n)');
    if (outside.length) {
      ctes.push('TH AS (\n  -- probability that a tuple of the group satisfies the selection condition\n' +
        '  SELECT ' + xs + ', AVG(CASE WHEN ' + th.join(' AND ') + ' THEN 1.0 ELSE 0.0 END) AS p_theta\n  FROM ' + table + '\n  WHERE ' +
        andLines(X.concat(outside.map(nameOf)).map(notNull), '    ') + '\n  GROUP BY ' + xs + '\n)');
    }
    chainCtes(plan.chain, table, 'X').forEach(c => ctes.push(c));
    const inX = outside.length ? [] : theta.filter(p => X.includes(p.attr)).map(p => predText(p, Y));
    ctes.push(chainJoin(plan.chain, X, 'X', inX));
    const wgt = outside.length ? 'p_theta * pr' : 'pr';
    return 'WITH ' + ctes.join(',\n') + '\n-- law of total expectation over (' + xs + ')\n' +
      'SELECT SUM(mu * ' + wgt + ') / SUM(' + wgt + ') AS answer\nFROM C1' +
      (outside.length ? ' NATURAL JOIN TH' : '') + ' NATURAL JOIN PX;';
  }

  // ------------------------------------------ CADE for non-aggregation queries
  function existsOn(ds, n, psi, complete) {
    for (let i = 0; i < n; i++) if (complete ? holdsOnComplete(ds, psi, i) : holdsOnObserved(ds, psi, i)) return true;
    return false;
  }
  // factor query of an attribute outside X: for each value of its separating
  // set, how many observed values there are and how many satisfy the conditions
  function leafTable(ds, n, f, on) {
    const tab = new Map();
    for (let i = 0; i < n; i++) {
      if (ds.miss[f.A][i] || f.X.some(x => ds.miss[x][i])) continue;
      const k = f.X.map(x => ds.code[x][i]).join('|');
      let c = tab.get(k); if (!c) tab.set(k, c = [0, 0]);
      c[0]++; if (holdsOnComplete(ds, on, i)) c[1]++;
    }
    return tab;
  }
  /* Boolean query: does some tuple satisfy psi?
     P(false) is the product over the tuples of 1 - P(t satisfies psi).
     L(t) = log(1 - P(t satisfies psi)); the average of L is estimated as an
     aggregation query, group by group of the separating set X. */
  function cadeExists(ds, n, psi, alpha, stats) {
    const mg = ds.mg;
    const W = uniq(psi.map(p => p.attr));
    const truth = existsOn(ds, n, psi, true), sql = existsOn(ds, n, psi, false);
    stats = stats || nullStats(ds, n);
    const beta = 1 / (4 * n) + stats.sumTk2 / (4 * n * n);
    const finish = (est, extra) => {
      const u = Math.min(est, 1 - est) + Math.sqrt(beta);
      return Object.assign({ ok: true, est, u, lo: Math.max(0, est - u), hi: Math.min(1, est + u), truth, sql, W }, extra);
    };
    if (!W.some(a => mg.incomplete[a])) return { ok: true, est: sql ? 1 : 0, u: 0, lo: sql ? 1 : 0, hi: sql ? 1 : 0, truth, sql, W, exact: true };
    const plan = boolPlan(mg, W);
    if (!plan) return { ok: false, truth, sql, W };
    if (sql) return finish(1, { plan, certain: true });
    const X = plan.X;
    const tables = {};
    plan.leaves.forEach(f => { tables[f.A] = leafTable(ds, n, f, psi.filter(p => p.attr === f.A)); });
    const groups = new Map();
    let uncertain = 0;
    for (let i = 0; i < n; i++) {
      if (X.some(a => ds.miss[a][i])) continue;
      // observed attributes are tested on their values
      let p = holdsOnComplete(ds, psi.filter(q => !ds.miss[q.attr][i]), i) ? 1 : 0;
      let known = true;
      for (const f of plan.leaves) {
        if (p === 0 || !ds.miss[f.A][i]) continue;
        const c = tables[f.A].get(f.X.map(x => ds.code[x][i]).join('|'));
        if (!c) { known = false; break; }
        p *= c[1] / c[0];
      }
      if (!known) continue;
      if (p >= 1) return finish(1, { plan, certain: true });
      if (p > 0) uncertain++;
      const key = X.map(a => ds.code[a][i]).join('|');
      let g = groups.get(key); if (!g) groups.set(key, g = { sum: 0, cnt: 0 });
      g.sum += Math.log(1 - p); g.cnt++;
    }
    const dist = chainDist(ds, n, plan.inner, X);
    let muL = 0, wsum = 0;
    groups.forEach((g, key) => { const w = dist.probs.get(key) || 0; muL += w * g.sum / g.cnt; wsum += w; });
    muL = wsum ? muL / wsum : 0;
    return finish(1 - Math.exp(n * muL), { plan, uncertain });
  }

  // all combinations of values of the output attributes
  function eachOutput(outAttrs, fn) {
    (function walk(d, y) {
      if (d === outAttrs.length) { fn(y.slice()); return; }
      for (let v = 0; v < DOMAIN[outAttrs[d]].length; v++) { y[d] = v; walk(d + 1, y); }
    })(0, []);
  }
  const outputPreds = (outAttrs, y) => outAttrs.map((a, k) => ({ attr: a, op: '=', value: y[k] }));

  // q = SELECT DISTINCT outAttrs FROM T WHERE theta: probability of every output tuple.
  // With no output attribute it is the Boolean query: is the result non-empty?
  function cadeProject(ds, n, theta, outAttrs, alpha) {
    const stats = nullStats(ds, n);
    const rows = [];
    eachOutput(outAttrs, y => rows.push(Object.assign({ y }, cadeExists(ds, n, theta.concat(outputPreds(outAttrs, y)), alpha, stats))));
    const W = uniq(theta.map(p => p.attr).concat(outAttrs));
    return { ok: rows.every(r => r.ok), rows, W, plan: boolPlan(ds.mg, W), assumption2: !sharedNulls(ds, n, W.filter(a => ds.mg.incomplete[a])) };
  }

  /* For every observed value y of the numeric attribute: the estimated
     probability that some tuple satisfies theta and has a value equal to y
     (mode 'eq'), greater than y ('gt') or less than y ('lt'). It is the
     estimator of cadeExists, evaluated for all values in one pass.
     pAny is the probability that some tuple satisfies theta. */
  function existsByValue(ds, n, theta, mode) {
    const W = inOrder(uniq(theta.map(p => p.attr).concat(['income'])));
    const plan = boolPlan(ds.mg, W);
    if (!plan) return { ok: false };
    const stats = nullStats(ds, n), root = Math.sqrt(1 / (4 * n) + stats.sumTk2 / (4 * n * n));
    const seen = new Set();
    for (let i = 0; i < n; i++) if (!ds.miss.income[i]) seen.add(ds.income[i]);
    const values = Array.from(seen).sort((a, b) => a - b), m = values.length;
    const at = new Map(values.map((v, k) => [v, k]));
    // position m holds "any value"
    const spread = (c, total) => {
      const out = new Float64Array(m + 1);
      let all = 0; for (let k = 0; k < m; k++) all += c[k];
      out[m] = all / total;
      if (mode === 'eq') for (let k = 0; k < m; k++) out[k] = c[k] / total;
      else if (mode === 'gt') { let run = 0; for (let k = m - 1; k >= 0; k--) { out[k] = run / total; run += c[k]; } }
      else { let run = 0; for (let k = 0; k < m; k++) { out[k] = run / total; run += c[k]; } }
      return out;
    };
    const X = plan.X, onValue = theta.filter(p => p.attr === 'income');
    const others = plan.leaves.filter(f => f.A !== 'income'), leaf = plan.leaves.find(f => f.A === 'income');
    const tables = {};
    others.forEach(f => { tables[f.A] = leafTable(ds, n, f, theta.filter(p => p.attr === f.A)); });
    // factor query of the numeric attribute: for each value of its separating set,
    // the fraction of its observed values that are equal to, above or below y
    const frac = new Map();
    if (leaf) {
      const cnt = new Map(), tot = new Map();
      for (let i = 0; i < n; i++) {
        if (ds.miss.income[i] || leaf.X.some(x => ds.miss[x][i])) continue;
        const g = leaf.X.map(x => ds.code[x][i]).join('|');
        tot.set(g, (tot.get(g) || 0) + 1);
        if (!holdsOnComplete(ds, onValue, i)) continue;
        let c = cnt.get(g); if (!c) cnt.set(g, c = new Float64Array(m));
        c[at.get(ds.income[i])]++;
      }
      tot.forEach((t, g) => frac.set(g, spread(cnt.get(g) || new Float64Array(m), t)));
    }
    const groups = new Map(), settled = new Float64Array(m);
    for (let i = 0; i < n; i++) if (!ds.miss.income[i] && holdsOnObserved(ds, theta, i)) settled[at.get(ds.income[i])] = 1;
    for (let i = 0; i < n; i++) {
      if (X.some(a => ds.miss[a][i])) continue;
      // probability that the tuple satisfies the conditions on the other attributes
      let c = holdsOnComplete(ds, theta.filter(q => q.attr !== 'income' && !ds.miss[q.attr][i]), i) ? 1 : 0;
      let known = true;
      for (const f of others) {
        if (c === 0 || !ds.miss[f.A][i]) continue;
        const t = tables[f.A].get(f.X.map(x => ds.code[x][i]).join('|'));
        if (!t) { known = false; break; }
        c *= t[1] / t[0];
      }
      if (!known) continue;
      const gk = ds.miss.income[i] ? leaf.X.map(x => ds.code[x][i]).join('|') : null;
      if (gk !== null && !frac.has(gk)) continue;
      const xk = X.map(a => ds.code[a][i]).join('|');
      let g = groups.get(xk);
      if (!g) groups.set(xk, g = { N: 0, logs: new Float64Array(m), sure: new Float64Array(m), prof: new Map() });
      g.N++;
      if (c === 0) continue;
      if (gk === null) {
        if (!holdsOnComplete(ds, onValue, i)) continue;
        const k = at.get(ds.income[i]);
        if (c >= 1) g.sure[k] = 1; else g.logs[k] += Math.log(1 - c);
      } else {
        const pk = gk + '#' + c;
        let p = g.prof.get(pk); if (!p) g.prof.set(pk, p = { g: gk, c, cnt: 0 });
        p.cnt++;
      }
    }
    groups.forEach(g => { g.L = spread(g.logs, 1); g.S = spread(g.sure, 1); });
    const dist = chainDist(ds, n, plan.inner, X), sure = spread(settled, 1);
    const p = new Float64Array(m + 1);
    for (let k = 0; k <= m; k++) {
      let mu = 0, wsum = 0, certain = sure[k] > 0;
      groups.forEach((g, xk) => {
        if (g.S[k] > 0) certain = true;
        let s = g.L[k];
        g.prof.forEach(pr => {
          const q = pr.c * frac.get(pr.g)[k];
          if (q >= 1) certain = true; else if (q > 0) s += pr.cnt * Math.log(1 - q);
        });
        const w = dist.probs.get(xk) || 0;
        mu += w * s / g.N; wsum += w;
      });
      p[k] = certain ? 1 : (wsum ? 1 - Math.exp(n * mu / wsum) : 0);
    }
    return { ok: true, values, p: p.subarray(0, m), pAny: p[m], root, plan };
  }

  /* q = max(Y) or min(Y) over the tuples that satisfy theta.
     The answer is at most y exactly when no tuple satisfies theta with Y > y.
     The answer is NULL when no tuple satisfies theta. */
  function cadeMinMax(ds, n, theta, fn) {
    const isMax = fn === 'max', better = (a, b) => (isNaN(a) ? b : (isMax ? Math.max(a, b) : Math.min(a, b)));
    let truth = NaN, sql = NaN;
    for (let i = 0; i < n; i++) {
      if (holdsOnComplete(ds, theta, i)) truth = better(truth, ds.income[i]);
      if (!ds.miss.income[i] && holdsOnObserved(ds, theta, i)) sql = better(sql, ds.income[i]);
    }
    const r = existsByValue(ds, n, theta, isMax ? 'gt' : 'lt');
    if (!r.ok) return { ok: false, truth, sql };
    const m = r.values.length, pNull = 1 - r.pAny, rows = [];
    // side[k]: probability that no tuple lies beyond the k-th value
    const side = k => 1 - r.p[k];
    for (let k = 0; k < m; k++) {
      const prev = isMax ? (k ? side(k - 1) : pNull) : (k < m - 1 ? side(k + 1) : pNull);
      const u = Math.min(side(k), 1 - side(k)) + r.root;
      rows.push({ y: r.values[k], pmf: Math.max(0, side(k) - prev), cum: side(k), lo: Math.max(0, side(k) - u), hi: Math.min(1, side(k) + u) });
    }
    let mode = null;
    rows.forEach(x => { if (!mode || x.pmf > mode.pmf) mode = x; });
    const atSql = rows.find(x => x.y === sql);
    return { ok: true, truth, sql, pNull, rows, mode, pSql: atSql ? atSql.pmf : 0, plan: r.plan };
  }

  // --------------------------------------- union and set difference (5.2, 6.2)
  // interval of T union S or T minus S from the intervals of the two sides
  function combine(op, a, ua, b, ub) {
    const al = Math.max(0, a - ua), ah = Math.min(1, a + ua), bl = Math.max(0, b - ub), bh = Math.min(1, b + ub);
    const est = op === 'union' ? 1 - (1 - a) * (1 - b) : a * (1 - b);
    const l = op === 'union' ? 1 - (1 - al) * (1 - bl) : al * (1 - bh);
    const h = op === 'union' ? 1 - (1 - ah) * (1 - bh) : ah * (1 - bl);
    const u = Math.max(est - l, h - est);
    return { est, l, h, lo: Math.max(0, est - u), hi: Math.min(1, est + u) };
  }
  // SELECT DISTINCT out FROM T WHERE thT  UNION | EXCEPT  SELECT DISTINCT out FROM S WHERE thS
  function setOpProject(T, S, n, thT, thS, outAttrs, op, alpha) {
    const sT = nullStats(T, n), sS = nullStats(S, n), rows = [];
    eachOutput(outAttrs, y => {
      const a = cadeExists(T, n, thT.concat(outputPreds(outAttrs, y)), alpha, sT);
      const b = cadeExists(S, n, thS.concat(outputPreds(outAttrs, y)), alpha, sS);
      if (!a.ok || !b.ok) { rows.push({ y, ok: false, side: a.ok ? S.table : T.table }); return; }
      const c = combine(op, a.est, a.u, b.est, b.u);
      rows.push({ y, ok: true, est: c.est, lo: c.lo, hi: c.hi, pT: a.est, pS: b.est,
        truth: op === 'union' ? a.truth || b.truth : a.truth && !b.truth,
        sql: op === 'union' ? a.sql || b.sql : a.sql && !b.sql });
    });
    const WT = uniq(thT.map(p => p.attr).concat(outAttrs)), WS = uniq(thS.map(p => p.attr).concat(outAttrs));
    return { ok: rows.every(r => r.ok), rows, failed: (rows.find(r => !r.ok) || {}).side,
      planT: boolPlan(T.mg, WT), planS: boolPlan(S.mg, WS),
      assumption2: !sharedNulls(T, n, WT.filter(a => T.mg.incomplete[a])) && !sharedNulls(S, n, WS.filter(a => S.mg.incomplete[a])) };
  }
  // ----------------------------------------------------------- joins (5.2)
  /* Statistics of one side of a join on the attributes J. X is the separating
     set of the side. For each value x of X and each value j of J: the estimated
     probability that a tuple has X = x, J = j and satisfies theta and, when Y
     is given, the sample mean of Y over these tuples. */
  function sideCells(ds, n, J, theta, Y) {
    const mg = ds.mg, thAttrs = uniq(theta.map(p => p.attr));
    const W = inOrder(uniq((Y ? [Y] : []).concat(J, thAttrs)));
    const plan = planQuery(mg, W, Y || null);
    if (!plan) return null;
    const X = plan.X;
    const need = uniq(J.concat(thAttrs)).filter(a => !X.includes(a)); // observed besides X
    const nObs = new Map(), cells = new Map();
    let used = 0;
    for (let i = 0; i < n; i++) {
      if (X.some(a => ds.miss[a][i]) || need.some(a => ds.miss[a][i])) continue;
      const xk = X.map(a => ds.code[a][i]).join('|');
      nObs.set(xk, (nObs.get(xk) || 0) + 1); used++;
      if (!holdsOnComplete(ds, theta, i)) continue;
      const jk = J.map(a => ds.code[a][i]).join('|'), key = xk + '#' + jk;
      let c = cells.get(key); if (!c) cells.set(key, c = { xk, jk, k: 0, cnt: 0, sum: 0, sq: 0 });
      c.k++;
      if (Y && !ds.miss[Y][i]) { const y = ds.income[i]; c.cnt++; c.sum += y; c.sq += y * y; }
    }
    const dist = chainDist(ds, n, plan.chain, X), out = [];
    cells.forEach(c => {
      const w = (dist.probs.get(c.xk) || 0) * c.k / nObs.get(c.xk);
      if (!(w > 0)) return;
      out.push({ xk: c.xk, jk: c.jk, w, n: c.cnt, mu: c.cnt ? c.sum / c.cnt : NaN,
        s2: c.cnt > 1 ? Math.max(0, (c.sq - c.sum * c.sum / c.cnt) / (c.cnt - 1)) : 0 });
    });
    return { plan, need, cells: out, used, exact: X.concat(need).every(a => !mg.incomplete[a]) };
  }
  // the query on the complete relations (ground truth) or under SQL semantics
  function joinAvgOn(T, S, n, J, thT, thS, complete) {
    const cS = new Map();
    for (let i = 0; i < n; i++) {
      if (complete ? !holdsOnComplete(S, thS, i) : (!holdsOnObserved(S, thS, i) || J.some(a => S.miss[a][i]))) continue;
      const jk = J.map(a => S.code[a][i]).join('|');
      cS.set(jk, (cS.get(jk) || 0) + 1);
    }
    let num = 0, den = 0;
    const pairs = new Map();
    for (let i = 0; i < n; i++) {
      if (complete ? !holdsOnComplete(T, thT, i) : (T.miss.income[i] || !holdsOnObserved(T, thT, i) || J.some(a => T.miss[a][i]))) continue;
      const jk = J.map(a => T.code[a][i]).join('|'), m = cS.get(jk) || 0;
      if (!m) continue;
      num += T.income[i] * m; den += m; pairs.set(jk, (pairs.get(jk) || 0) + m);
    }
    return { value: den ? num / den : NaN, pairs, total: den };
  }
  /* q = avg(T.Y) over the pairs of T and S that agree on J and satisfy thT
     and thS. The estimator weighs the mean of Y in each group of T by the
     probability of the group and by the probability that a tuple of S joins
     with it; it does not enumerate the pairs. */
  function cadeJoinAvg(T, S, n, J, thT, thS, alpha) {
    const tr = joinAvgOn(T, S, n, J, thT, thS, true), sq = joinAvgOn(T, S, n, J, thT, thS, false);
    const a = sideCells(T, n, J, thT, 'income'), b = sideCells(S, n, J, thS, null);
    if (!a || !b) return { ok: false, truth: tr.value, sql: sq.value, side: a ? S.table : T.table };
    const pS = new Map();
    b.cells.forEach(c => pS.set(c.jk, (pS.get(c.jk) || 0) + c.w));
    const rows = a.cells.filter(c => c.n > 0 && pS.get(c.jk) > 0);
    let N = 0, D = 0;
    rows.forEach(c => { c.p = pS.get(c.jk); N += c.w * c.mu * c.p; D += c.w * c.p; });
    if (!(D > 0)) return { ok: true, empty: true, truth: tr.value, sql: sq.value, a, b };
    const est = N / D;
    // first-order variance of N / D: the group means, the group
    // probabilities of T and the group probabilities of S vary independently
    let within = 0, tPart = 0, sPart = 0;
    const g = new Map();
    rows.forEach(c => {
      const d = c.mu - est;
      within += Math.pow(c.w * c.p, 2) * c.s2 / c.n;
      tPart += c.w * Math.pow(d * c.p, 2);
      g.set(c.jk, (g.get(c.jk) || 0) + c.w * d);
    });
    b.cells.forEach(c => { const v = g.get(c.jk) || 0; sPart += c.w * v * v; });
    const variance = (within + (a.exact ? 0 : tPart / Math.max(1, a.used)) + (b.exact ? 0 : sPart / Math.max(1, b.used))) / (D * D);
    const half = zq(1 - alpha / 2) * Math.sqrt(variance);
    // per value of the join attributes, for display
    const by = new Map();
    rows.forEach(c => {
      let r = by.get(c.jk); if (!r) by.set(c.jk, r = { jk: c.jk, vals: c.jk.split('|').map(Number), wT: 0, sum: 0, pS: c.p });
      r.wT += c.w; r.sum += c.w * c.mu;
    });
    const byJoin = Array.from(by.values()).sort((p, q) => (p.jk < q.jk ? -1 : 1));
    byJoin.forEach(r => { r.mu = r.sum / r.wT; r.share = r.wT * r.pS / D; r.sqlShare = sq.total ? (sq.pairs.get(r.jk) || 0) / sq.total : 0; });
    return { ok: true, est, lo: est - half, hi: est + half, truth: tr.value, sql: sq.value, a, b, byJoin };
  }
  function joinConvergence(T, S, J, thT, thS, sizes, alpha) {
    return sizes.filter(s => s <= T.N).map(s => {
      const r = cadeJoinAvg(T, S, s, J, thT, thS, alpha);
      return { n: s, truth: r.truth, sql: r.sql, est: r.ok && !r.empty ? r.est : NaN, lo: r.lo, hi: r.hi };
    });
  }
  // the rewritten query for cadeJoinAvg; null when a separating set uses the numeric attribute
  function joinAvgText(a, b, T, S, J, thT, thS) {
    const usesValue = pl => pl.X.includes('income') || pl.chain.some(f => f.A === 'income' || f.X.includes('income'));
    if (usesValue(a.plan) || usesValue(b.plan)) return null;
    const ctes = [];
    const side = (ds, st, theta, tag, withMean) => {
      const X = st.plan.X, keys = inOrder(uniq(X.concat(J))).join(', ');
      const nameOf = x => (x === 'income' ? ds.value : x);
      const cond = theta.map(p => predText(p, ds.value)).join(' AND ');
      const mean = withMean ? ',\n         AVG(' + (cond ? 'CASE WHEN ' + cond + ' THEN ' + ds.value + ' END' : ds.value) + ') AS mu' : '';
      ctes.push('C' + tag + ' AS (\n  -- ' + ds.table + ': each group of (' + keys + ')' + (withMean ? ' with the sample mean of ' + ds.value : '') +
        '\n  -- and its estimated probability within its separating-set group\n  SELECT ' + keys + mean +
        ',\n         SUM(' + (cond ? 'CASE WHEN ' + cond + ' THEN 1.0 ELSE 0.0 END' : '1.0') + ') / SUM(COUNT(*)) OVER (' +
        (X.length ? 'PARTITION BY ' + X.join(', ') : '') + ') AS pr_v\n  FROM ' + ds.table + '\n  WHERE ' +
        andLines(X.concat(st.need).map(nameOf).map(notNull), '    ') + '\n  GROUP BY ' + keys + '\n)');
      if (X.length) { chainCtes(st.plan.chain, ds.table, tag).forEach(c => ctes.push(c)); ctes.push(chainJoin(st.plan.chain, X, tag, [])); }
      ctes.push('W' + tag + ' AS (\n  SELECT ' + keys + (withMean ? ', mu' : '') + ', pr_v' + (X.length ? ' * pr' : '') + ' AS w\n  FROM C' + tag +
        (X.length ? ' NATURAL JOIN P' + tag : '') + '\n)');
    };
    side(T, a, thT, 'T', true);
    side(S, b, thS, 'S', false);
    ctes.push('PJ AS (\n  -- probability that a tuple of ' + S.table + ' has these join values\n  SELECT ' + J.join(', ') +
      ', SUM(w) AS pr_s\n  FROM WS\n  GROUP BY ' + J.join(', ') + '\n)');
    return 'WITH ' + ctes.join(',\n') + '\n-- no pair of tuples is enumerated\nSELECT SUM(t.mu * t.w * s.pr_s) / SUM(t.w * s.pr_s) AS answer\nFROM WT t JOIN PJ s ON ' +
      J.map(x => 't.' + x + ' = s.' + x).join(' AND ') + '\nWHERE t.mu IS NOT NULL;';
  }

  // ------------------------------------------------------ joins
  /* For every tuple with observed X: the probability, for each value j of the
     join attributes J, that the tuple has J = j and satisfies psi. Tuples with
     the same observed values share one profile. */
  function joinProfiles(ds, n, J, psi) {
    const W = inOrder(uniq(J.concat(psi.map(p => p.attr))));
    const plan = boolPlan(ds.mg, W);
    if (!plan) return null;
    const X = plan.X, leafOf = {};
    plan.leaves.forEach(f => {
      const tab = new Map(), d = DOMAIN[f.A].length;
      for (let i = 0; i < n; i++) {
        if (ds.miss[f.A][i] || f.X.some(x => ds.miss[x][i])) continue;
        const k = f.X.map(x => ds.code[x][i]).join('|');
        let c = tab.get(k); if (!c) tab.set(k, c = { tot: 0, counts: new Float64Array(d) });
        c.tot++; c.counts[ds.code[f.A][i]]++;
      }
      leafOf[f.A] = { f, tab };
    });
    const dims = J.map(a => DOMAIN[a].length);
    let size = 1; dims.forEach(d => { size *= d; });
    const okCode = (a, v) => psi.every(p => p.attr !== a || predHolds(p, v));
    const profiles = new Map(), nX = new Map();
    for (let i = 0; i < n; i++) {
      if (X.some(a => ds.miss[a][i])) continue;
      const xk = X.map(a => ds.code[a][i]).join('|');
      const key = xk + '#' + W.map(a => (ds.miss[a][i] ? 'M' : ds.code[a][i])).join('|');
      let pr = profiles.get(key);
      if (pr === undefined) {
        let scalar = 1, known = true;
        const vecs = {};
        for (const a of W) {
          const d = DOMAIN[a].length, vec = new Float64Array(d);
          if (!ds.miss[a][i]) { const v = ds.code[a][i]; vec[v] = okCode(a, v) ? 1 : 0; }
          else {
            const lf = leafOf[a], c = lf && lf.tab.get(lf.f.X.map(x => ds.code[x][i]).join('|'));
            if (!c) { known = false; break; }
            for (let v = 0; v < d; v++) vec[v] = okCode(a, v) ? c.counts[v] / c.tot : 0;
          }
          if (J.includes(a)) vecs[a] = vec; else { let s = 0; for (let v = 0; v < d; v++) s += vec[v]; scalar *= s; }
        }
        if (!known) pr = null;
        else {
          const pi = new Float64Array(size);
          for (let j = 0; j < size; j++) {
            let p = scalar, rem = j;
            for (let k = J.length - 1; k >= 0; k--) { p *= vecs[J[k]][rem % dims[k]]; rem = Math.floor(rem / dims[k]); }
            pi[j] = p;
          }
          pr = { xk, pi, cnt: 0 };
        }
        profiles.set(key, pr);
      }
      if (!pr) continue;
      pr.cnt++; nX.set(xk, (nX.get(xk) || 0) + 1);
    }
    return { plan, profiles: Array.from(profiles.values()).filter(Boolean), nX };
  }
  function joinKeys(ds, n, J, psi, complete) {
    const set = new Set();
    for (let i = 0; i < n; i++) {
      if (complete ? !holdsOnComplete(ds, psi, i) : (!holdsOnObserved(ds, psi, i) || J.some(a => ds.miss[a][i]))) continue;
      set.add(J.map(a => ds.code[a][i]).join('|'));
    }
    return set;
  }
  const meet = (a, b) => { let hit = false; a.forEach(k => { if (b.has(k)) hit = true; }); return hit; };
  /* Boolean join query: does some pair of T and S agree on J and satisfy psiT
     and psiS? L(t, s) = log(1 - P(t joins s)); its average over the pairs is
     estimated group by group of the two separating sets. `right` carries what
     depends only on S, so that it is computed once for all output tuples. */
  function cadeJoinExists(T, S, n, J, psiT, psiS, right) {
    const truth = meet(joinKeys(T, n, J, psiT, true), right.truthKeys), sql = meet(joinKeys(T, n, J, psiT, false), right.sqlKeys);
    const a = joinProfiles(T, n, J, psiT), b = right.profiles;
    if (!a || !b) return { ok: false, truth, sql, side: a ? S.table : T.table };
    const finish = (est, extra) => {
      const u = Math.min(est, 1 - est) + right.root;
      return Object.assign({ ok: true, est, lo: Math.max(0, est - u), hi: Math.min(1, est + u), truth, sql }, extra);
    };
    if (sql) return finish(1, { certain: true });
    const sums = new Map(), size = a.profiles.length ? a.profiles[0].pi.length : 0;
    for (const p of a.profiles) {
      for (const q of b.profiles) {
        let pr = 0;
        for (let j = 0; j < size; j++) pr += p.pi[j] * q.pi[j];
        if (pr >= 1 - 1e-12) return finish(1, { certain: true });
        if (pr > 0) { const key = p.xk + '&' + q.xk; sums.set(key, (sums.get(key) || 0) + p.cnt * q.cnt * Math.log(1 - pr)); }
      }
    }
    const dT = chainDist(T, n, a.plan.inner, a.plan.X), dS = right.dist;
    let wT = 0, wS = 0, mu = 0;
    a.nX.forEach((c, xk) => { wT += dT.probs.get(xk) || 0; });
    b.nX.forEach((c, xk) => { wS += dS.probs.get(xk) || 0; });
    sums.forEach((s, key) => {
      const xs = key.split('&');
      mu += (dT.probs.get(xs[0]) || 0) * (dS.probs.get(xs[1]) || 0) * s / (a.nX.get(xs[0]) * b.nX.get(xs[1]));
    });
    mu = wT && wS ? mu / (wT * wS) : 0;
    return finish(1 - Math.exp(n * n * mu), {});
  }
  // SELECT DISTINCT out (attributes of T) FROM T JOIN S ON J WHERE thT AND thS
  function cadeJoinProject(T, S, n, J, thT, thS, outAttrs) {
    const sT = nullStats(T, n), sS = nullStats(S, n);
    const profiles = joinProfiles(S, n, J, thS);
    const right = {
      profiles, dist: profiles ? chainDist(S, n, profiles.plan.inner, profiles.plan.X) : null,
      truthKeys: joinKeys(S, n, J, thS, true), sqlKeys: joinKeys(S, n, J, thS, false),
      root: Math.sqrt(0.25 * (2 / n + 1 / (n * n)) + sT.sumTk2 / (2 * n * n) + sS.sumTk2 / (2 * n * n)),
    };
    const rows = [];
    eachOutput(outAttrs, y => rows.push(Object.assign({ y }, cadeJoinExists(T, S, n, J, thT.concat(outputPreds(outAttrs, y)), thS, right))));
    const WT = uniq(J.concat(thT.map(p => p.attr), outAttrs)), WS = uniq(J.concat(thS.map(p => p.attr)));
    return { ok: rows.every(r => r.ok), rows, failed: (rows.find(r => !r.ok) || {}).side,
      planT: boolPlan(T.mg, WT), planS: boolPlan(S.mg, WS),
      assumption2: !sharedNulls(T, n, WT.filter(a => T.mg.incomplete[a])) && !sharedNulls(S, n, WS.filter(a => S.mg.incomplete[a])) };
  }

  // ------------------------------------------------------- CAMC
  /* Samples H repairs. For each null symbol, FactorSampler takes
     one tuple that holds the symbol, goes through the factors in reverse order
     and copies the missing value from a tuple drawn uniformly among the tuples
     with the same separating-set values. All occurrences of a symbol take the
     same sampled value. query = {kind: 'avg' | 'sum' | 'count' | 'min' | 'max', theta}. */
  function camc(ds, n, query, H, seed) {
    const mg = ds.mg, kind = query.kind, isAvg = kind !== 'count', theta = query.theta; // isAvg: the query aggregates the numeric attribute
    const answerOf = (sum, cnt, lo, hi) => (kind === 'count' ? cnt : kind === 'sum' ? sum : !cnt ? NaN : kind === 'avg' ? sum / cnt : kind === 'min' ? lo : hi);
    const W = uniq((isAvg ? ['income'] : []).concat(theta.map(p => p.attr)));
    const Wm = W.filter(a => mg.incomplete[a]);
    const chains = {};
    for (const y of Wm) {
      const c = chainFor(mg, [y], []);
      if (!c) return { ok: false, attr: y, W };
      chains[y] = c.slice(c.findIndex(f => f.A === y));
    }
    const raw = (a, i) => (a === 'income' ? ds.income[i] : ds.code[a][i]);
    const codeOf = (a, v) => (a === 'income' ? incomeBin(v) : v);
    const index = new Map();
    const factorIndex = f => {
      const id = f.A + '<' + f.X.join(',');
      let ix = index.get(id);
      if (!ix) {
        ix = { lists: new Map(), all: [] };
        for (let i = 0; i < n; i++) {
          if (ds.miss[f.A][i] || f.X.some(x => ds.miss[x][i])) continue;
          let k = 0; for (const x of f.X) k = k * 8 + ds.code[x][i];
          let l = ix.lists.get(k); if (!l) ix.lists.set(k, l = []);
          l.push(i); ix.all.push(i);
        }
        index.set(id, ix);
      }
      return ix;
    };
    const occ = {};
    Wm.forEach(y => {
      const m = new Map();
      for (let i = 0; i < n; i++) if (ds.miss[y][i]) { const k = ds.sym[y][i]; let l = m.get(k); if (!l) m.set(k, l = []); l.push(i); }
      occ[y] = m;
    });
    const r = rng(seed), vals = {}, cur = {};
    ATTRS.forEach(a => { vals[a] = new Map(); cur[a] = new Map(); });
    for (let s = 0; s < H; s++) {
      ATTRS.forEach(a => cur[a].clear());
      for (const y of Wm) {
        const chain = chains[y];
        occ[y].forEach((tuples, k) => {
          if (cur[y].has(k)) return;
          const t = tuples[(r() * tuples.length) | 0];
          const tv = {};
          for (let fi = chain.length - 1; fi >= 0; fi--) {
            const f = chain[fi], A = f.A;
            if (!ds.miss[A][t]) { tv[A] = raw(A, t); continue; }
            const symA = ds.sym[A][t];
            if (cur[A].has(symA)) { tv[A] = cur[A].get(symA); continue; }
            const ix = factorIndex(f);
            let key = 0; for (const x of f.X) key = key * 8 + codeOf(x, tv[x]);
            let list = ix.lists.get(key);
            if (!list || !list.length) list = ix.all;
            tv[A] = raw(A, list[(r() * list.length) | 0]);
            cur[A].set(symA, tv[A]);
          }
        });
      }
      Wm.forEach(a => cur[a].forEach((v, k) => {
        let arr = vals[a].get(k);
        if (!arr) vals[a].set(k, arr = new Float64Array(H));
        arr[s] = v;
      }));
    }
    // evaluate the query on every sampled repair
    const cell = {};
    W.forEach(a => {
      const col = new Array(n);
      for (let i = 0; i < n; i++) col[i] = ds.miss[a][i] ? vals[a].get(ds.sym[a][i]) : null;
      cell[a] = col;
    });
    const answers = new Float64Array(H);
    for (let s = 0; s < H; s++) {
      let sum = 0, cnt = 0, lo = Infinity, hi = -Infinity;
      for (let i = 0; i < n; i++) {
        let ok = true;
        for (const p of theta) {
          const c = cell[p.attr][i];
          if (!predHolds(p, c ? codeOf(p.attr, c[s]) : ds.code[p.attr][i])) { ok = false; break; }
        }
        if (!ok) continue;
        cnt++;
        if (isAvg) { const c = cell.income[i], v = c ? c[s] : ds.income[i]; sum += v; if (v < lo) lo = v; if (v > hi) hi = v; }
      }
      answers[s] = answerOf(sum, cnt, lo, hi);
    }
    let ts = 0, tc = 0, tl = Infinity, th = -Infinity;
    for (let i = 0; i < n; i++) if (holdsOnComplete(ds, theta, i)) { const v = ds.income[i]; tc++; ts += v; if (v < tl) tl = v; if (v > th) th = v; }
    const truth = answerOf(ts, tc, tl, th);
    // a few tuple bundles for display: one row per input tuple, sampled values side by side
    const bundles = [];
    for (let i = 0; i < n && bundles.length < 6; i++) {
      const a = Wm.find(x => ds.miss[x][i]);
      if (a) bundles.push({ i, attr: a, sym: ds.sym[a][i], values: Array.from(vals[a].get(ds.sym[a][i]).slice(0, 6)) });
    }
    let symbols = 0; Wm.forEach(a => { symbols += occ[a].size; });
    return { ok: true, answers, truth, bundles, chains, W, Wm, H, symbols };
  }
  function eventProbability(answers, op, c, alpha) {
    let k = 0, H = 0;
    for (const a of answers) { if (isNaN(a)) continue; H++; if (op === '>=' ? a >= c : a < c) k++; }
    const p = H ? k / H : NaN, half = zq(1 - alpha / 2) * Math.sqrt(p * (1 - p) / H);
    return { p, lo: Math.max(0, p - half), hi: Math.min(1, p + half), H };
  }

  // ----------------------------------------------------- repair
  // MNAR edges A -> R_B: A and B are incomplete
  function mnarEdges(mg) {
    const out = [];
    ATTRS.forEach(b => { if (mg.incomplete[b]) (mg.causes[b] || []).forEach(a => { if (mg.incomplete[a]) out.push([a, b]); }); });
    return out;
  }
  const isFactorizable = (mg, a) => { const f = factorizationOf(mg, a); return !f || f.factorizable; };
  /* The MNAR edges A -> R_B that a repair must remove: A is non-factorizable.
     An MNAR edge whose source is factorizable needs no repair. */
  function repairEdges(mg) { return mnarEdges(mg).filter(e => !isFactorizable(mg, e[0])); }
  const touches = (e, a) => e[0] === a || e[1] === a;
  const covers = (C, edges) => edges.every(e => C.includes(e[0]) || C.includes(e[1]));
  /* MNAR-Repair with the 2-approximation algorithm of Clarkson (1983) for weighted
     vertex cover. The remaining cost of an attribute starts as its repair cost.
     At each step, the attribute with the largest number of remaining edges per
     remaining cost is chosen (ties: lower missingness rate, then name). For each
     remaining edge between the chosen attribute and another attribute, the
     remaining cost of the other attribute is lowered by the remaining cost of the
     chosen attribute divided by its number of remaining edges. At the end, an
     attribute is left out if the other chosen attributes already remove all edges,
     highest repair cost first. rates: missingness rate of each attribute. */
  function mnarRepair(mg, cost, rates) {
    const edges = repairEdges(mg), left = {}, steps = [];
    ATTRS.forEach(a => { left[a] = cost[a]; });
    let U = edges.slice(), chosen = [];
    while (U.length) {
      const table = ATTRS.filter(a => U.some(e => touches(e, a))).map(a => ({ y: a, edges: U.filter(e => touches(e, a)).length, left: left[a] }));
      let best = null;
      const before = (p, q) => {
        const d = p.left / p.edges - q.left / q.edges;
        if (Math.abs(d) > 1e-12) return d < 0;
        const r = (rates ? rates[p.y] : 1) - (rates ? rates[q.y] : 1);
        return r !== 0 ? r < 0 : p.y < q.y;
      };
      table.forEach(row => { if (!best || before(row, best)) best = row; });
      const part = best.left / best.edges, removed = U.filter(e => touches(e, best.y));
      removed.forEach(e => { const o = e[0] === best.y ? e[1] : e[0]; if (o !== best.y) left[o] = Math.max(0, left[o] - part); });
      left[best.y] = 0;
      chosen.push(best.y);
      U = U.filter(e => !touches(e, best.y));
      steps.push({ table, chosen: best.y, removed });
    }
    const dropped = [];
    chosen.slice().sort((x, y) => cost[y] - cost[x] || (x < y ? -1 : 1)).forEach(a => {
      const rest = chosen.filter(x => x !== a);
      if (covers(rest, edges)) { chosen = rest; dropped.push(a); }
    });
    return { C: chosen, edges, steps, dropped, total: chosen.reduce((t, a) => t + cost[a], 0) };
  }
  // repair set of minimum total cost, by trying every subset (the demo has four attributes)
  function minimumRepair(mg, cost) {
    const edges = repairEdges(mg);
    let best = null;
    for (const C of subsets(ATTRS.filter(a => mg.incomplete[a]))) {
      if (!covers(C, edges)) continue;
      const total = C.reduce((t, a) => t + cost[a], 0);
      if (!best || total < best.total) best = { C, total };
    }
    return best;
  }
  // the m-graph after the attributes of C are repaired: they become complete
  function repairGraph(mg, C) {
    const out = cloneMg(mg);
    C.forEach(a => { out.incomplete[a] = false; delete out.causes[a]; });
    return out;
  }

  /* MAR-Repair for an MAR attribute Y with complete separating set X.
     Every tuple with a missing value of Y keeps it missing with probability
     omega_min / omega_x, so Y is missing with the same probability in every group. */
  function marRepair(ds, n, Y, seed) {
    const X = ds.mg.causes[Y] || [];
    const groups = new Map();
    for (let i = 0; i < n; i++) {
      const key = X.map(x => ds.code[x][i]).join('|');
      let g = groups.get(key);
      if (!g) groups.set(key, g = { key, vals: key.split('|').map(Number), n: 0, m: 0, imputed: 0 });
      g.n++; if (ds.miss[Y][i]) g.m++;
    }
    let omegaMin = 1;
    groups.forEach(g => { g.omega = g.m / g.n; omegaMin = Math.min(omegaMin, g.omega); });
    // null symbols are sampled, and all occurrences of a sampled symbol are imputed
    const r = rng(seed), decided = new Map(), missAfter = new Uint8Array(n);
    let imputed = 0, missing = 0;
    for (let i = 0; i < n; i++) {
      if (!ds.miss[Y][i]) continue;
      missing++;
      const g = groups.get(X.map(x => ds.code[x][i]).join('|'));
      const k = ds.sym[Y][i];
      if (!decided.has(k)) decided.set(k, r() < 1 - omegaMin / g.omega);
      if (decided.get(k)) { g.imputed++; imputed++; } else missAfter[i] = 1;
    }
    const value = i => (Y === 'income' ? ds.income[i] : (ds.code[Y][i] === DOMAIN[Y].length - 1 ? 1 : 0));
    let sb = 0, cb = 0, sa = 0, ca = 0, st = 0;
    for (let i = 0; i < n; i++) {
      st += value(i);
      if (!ds.miss[Y][i]) { sb += value(i); cb++; }
      if (!missAfter[i]) { sa += value(i); ca++; }
    }
    const rows = Array.from(groups.values()).sort((p, q) => (p.key < q.key ? -1 : 1));
    rows.forEach(g => { g.omegaAfter = (g.m - g.imputed) / g.n; });
    return { X, rows, omegaMin, imputed, missing, before: sb / cb, after: sa / ca, truth: st / n };
  }

  return {
    ATTRS, DOMAIN, INCOME_EDGES, DATA_EDGES, DEP_OPTIONS, PRESETS, RELATIONS,
    cloneMg, mgKey, randomMg, attrType, factorizationOf, planQuery, chainFor, boolPlan, dsep, parentsOf,
    generate, inject, nullStats, sharedNulls, predText,
    cadeAvg, convergence, sqlForAvg, cadeExists, cadeProject, existsByValue, cadeMinMax,
    setOpProject, cadeJoinAvg, joinConvergence, sqlForJoinAvg, cadeJoinProject,
    camc, eventProbability, zq,
    mnarEdges, repairEdges, isFactorizable, mnarRepair, minimumRepair, repairGraph, marRepair,
    DATASETS, NAMES, UNIT, useDataset, parseCsv, fileColumns, fileDataset,
    independence, learnMg, compareMg, cadeSumCount, rename,
  };
});
