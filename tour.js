/* Guided tour of the demo, used to record the video.
   Open index.html#tour to play it. A cursor moves over the page, clicks the
   controls, and a text box under the cursor explains each step.
   With #tour-capture the tour does not run by itself: the recorder calls
   window.__tour.advance(milliseconds) before every frame. */
(function () {
  'use strict';
  const mode = location.hash.slice(1);
  if (mode !== 'tour' && mode !== 'tour-capture') {
    // the tour starts when the page opens; adding #tour to the address of an open page opens the page again
    window.addEventListener('hashchange', () => { if (location.hash === '#tour') location.reload(); });
    return;
  }
  document.documentElement.classList.add('touring');

  const READING = 0.95; // multiplies the time a text box stays on screen
  const make = cls => { const e = document.createElement('div'); e.className = cls; document.body.appendChild(e); return e; };
  const cursor = make('tour-cursor');
  cursor.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28"><path d="M4 2 L4 19 L8.5 15 L11.5 22 L14.5 20.7 L11.6 14 L18 14 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  const ring = make('tour-ring'), caption = make('tour-caption'), card = make('tour-card'), chapter = make('tour-chapter');
  caption.hidden = true; chapter.hidden = true;
  let x = window.innerWidth / 2, y = window.innerHeight / 2, above = false;

  function place() {
    cursor.style.transform = 'translate(' + (x - 4) + 'px,' + (y - 2) + 'px)';
    ring.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + (ring.dataset.scale || 0) + ')';
    if (caption.hidden) return;
    const w = caption.offsetWidth, h = caption.offsetHeight;
    const left = Math.max(12, Math.min(window.innerWidth - w - 12, x + 14));
    const top = above || y + 34 + h > window.innerHeight - 12 ? Math.max(12, y - h - 16) : y + 34;
    caption.style.left = left + 'px'; caption.style.top = top + 'px';
  }
  const ease = p => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // --------------------------------------------------------------- script
  const S = [];
  const title = (heading, text, ms) => S.push({ kind: 'card', heading, text, ms: ms || 3200 });
  const part = text => S.push({ kind: 'chapter', text });
  /* say(selector, text, options): move to the element, show the text, then act.
     options: click, value (for a select), nth, fx and fy (where to point in the
     element, from 0 to 1), above (text box above the cursor), hold and after (milliseconds). */
  const say = (sel, text, o) => S.push(Object.assign({ kind: 'say', sel, text }, o || {}));
  const ex = k => '[data-act=example][data-arg=' + k + ']';

  title('MissQL', 'Causality-aware query answering on incomplete data', 4200);

  part('1. Causes of missingness');
  title('1. Causes of missingness', 'Missing values depend on other values. Ignoring this biases the answers.');
  say('#active-Jobs', 'The database has two relations. Jobs has one tuple per employee.');
  say('table.rel .null', 'Missing values are null symbols. About 20% of the values are missing.', { fx: 0.5, fy: 0.9 });
  say('#showComplete', 'The demo keeps the complete relation, only to report the ground truth.', { click: true, hold: 2600, after: 2600 });
  say('#showComplete', '', { click: true, hold: 100, after: 300 });
  say('.rail .mgraph', 'The m-graph declares the causes of missingness. A blue edge into a mechanism R is a cause.', { fx: 0.62, fy: 0.5 });
  say('.attrs', 'The system derives the type of each incomplete attribute: MCAR, MAR or MNAR.', { fx: 0.75, fy: 0.5 });
  say('.panel > .card:last-child path.cade-fill', 'Here income is missing for 49% of the executives and 7% of the assistants.', { nth: 2, fx: 0.6 });
  say('#tab-query', 'The attendee poses a query: the average income.', { click: true, hold: 2400 });
  say('.panel .stats .stat', 'SQL semantics ignores the missing values and returns $120.9K.', { nth: 1, fy: 0.75 });
  say('.panel .stats .stat', 'The answer on the complete relation is $160.4K.', { nth: 0, fy: 0.75 });
  say('.panel .stats .stat', 'CADE returns $159.2K, with a 95% confidence interval.', { nth: 2, fy: 0.75 });
  say('dl.facts', 'CADE finds a separating set in the m-graph and a factorization of the incomplete attributes.', { fx: 0.3, fy: 0.75 });
  say('dl.facts + .scroll', 'It weighs the mean of each group by the estimated probability of the group.', { fx: 0.62, fy: 0.97 });
  say('details.sql summary', 'One rewritten SQL query computes the estimate. It runs on a database system as it is.', { click: true, fx: 0.1, above: true, hold: 2400, after: 3800 });
  say('details.sql summary', '', { click: true, fx: 0.1, hold: 100, after: 300 });
  say('.panel > .card:last-child .chart', 'As the relation grows, CADE converges to the true answer. SQL semantics stays biased.', { fx: 0.72, fy: 0.45 });

  part('2. Several relations');
  title('2. Several relations and non-aggregation queries', 'Each relation has its own m-graph.');
  say('#active-Offers', 'Offers has its own m-graph. The missingness of salary depends on job.', { click: true, hold: 1200, after: 3600 });
  say('#active-Jobs', '', { click: true, hold: 100, after: 400 });
  say(ex('join'), 'A join query: the average salary of the offers that match an employee on job and skills.', { click: true, hold: 3600 });
  say('.panel .stats .stat', 'SQL semantics joins the observed tuples and returns $105.8K.', { nth: 1, fy: 0.75 });
  say('.panel .stats .stat', 'CADE returns $158.8K. The answer on the complete relations is $159.0K.', { nth: 2, fy: 0.75 });
  say('dl.facts + .scroll', 'CADE combines the factor queries of the two relations. It does not enumerate the tuple pairs.', { fx: 0.55, fy: 0.97 });
  say(ex('who'), 'A non-aggregation query on 200 tuples: who earns $800K or more?', { click: true, hold: 3000 });
  say('.panel .card table tbody tr:nth-child(2) .pbar', 'SQL semantics misses this tuple. CADE-Bool returns it with probability 0.88.', { fy: 0.9 });
  say(ex('max'), 'For MAX and MIN, the system returns the probability of each possible answer.', { click: true, hold: 1500, after: 3600 });
  say(ex('except'), 'Union and set difference over the two relations work in the same way.', { click: true, hold: 1500, after: 3200 });

  part('3. Marked nulls');
  title('3. Marked nulls and sampled repairs', 'Tuples that share a null symbol are not independent.');
  say('#nulls-marked', 'With marked nulls, several tuples can share one null symbol.', { click: true, hold: 2600 });
  say(ex('who'), '', { click: true, hold: 300, after: 500 });
  say('.panel .callout', 'CADE-Bool does not apply to this query any more. The system proposes to sample repairs.', { fx: 0.3, fy: 0.8 });
  say('.panel .callout .btn', '', { click: true, hold: 500, after: 500 });
  say('#size', '', { value: '2000', hold: 300, after: 600 });
  say('.panel .query', 'CAMC samples 133 repairs from the factorizations and evaluates the query on each of them.', { fx: 0.3, fy: 0.9 });
  say('.panel .chart', 'The answers of the query over the sampled repairs.', { fx: 0.45, fy: 0.55 });
  say('.panel .stats .stat', 'For an event chosen by the attendee, CAMC returns its probability with a confidence interval.', { nth: 0, fy: 0.75 });
  say('.panel table.rel', 'The sampled repairs are stored as tuple bundles: one row per tuple, one value per repair.', { fx: 0.6, fy: 0.5 });
  say('#nulls-nonrep', '', { click: true, hold: 300, after: 500 });

  part('4. Repair');
  title('4. Repair', 'Some causes of missingness do not allow the queries to be answered.');
  say('#preset-mnarnf', 'Now the missingness of income depends on job, and the missingness of job depends on income.', { click: true, hold: 3800 });
  say('.attrs', 'Job and income are not factorizable.', { fx: 0.75, fy: 0.6 });
  say('#tab-query', '', { click: true, hold: 300, after: 400 });
  say(ex('avg'), '', { click: true, hold: 300, after: 500 });
  say('.panel .callout', 'Their missing values cannot be estimated from the observed data, so the query is not answered.', { fx: 0.3, fy: 0.8 });
  say('.panel .callout .btn', '', { click: true, hold: 500, after: 500 });
  say('.panel .card .row .type', 'MNAR-Repair lists the MNAR edges. Repairing an attribute removes the edges that touch it.', { nth: 1, fy: 0.9 });
  say('#cost-job', 'The attendee sets a repair cost for each attribute.', { fy: 0.9 });
  // the text box stands above the table, so the whole table stays visible
  say('.panel .card .scroll table', 'At each iteration, it repairs the attribute with the largest ratio of removed MNAR edges to cost.', { fx: 0.56, fy: 0.03, above: true });
  say('.panel .card .stats .stat', 'The repair set has cost 2, which is the minimum cost here.', { nth: 0, fy: 0.75 });
  say('.panel > .cols .card', 'After the repair, the remaining incomplete attributes are MAR.', { nth: 1, fx: 0.3, fy: 0.94 });
  say('[data-act=applyRepair]', 'The attendee applies the repair.', { click: true, hold: 1800 });
  say('.callout [data-act=tab][data-arg=query]', '', { click: true, hold: 500, after: 500 });
  say('.panel .stats .stat', 'The query is answered again.', { nth: 2, fy: 0.75, hold: 3000 });
  say('#tab-repair', '', { click: true, hold: 300, after: 400 });
  say('.panel > .card:last-child .chart', 'MAR-Repair imputes some values so that an MAR attribute becomes MCAR.', { fx: 0.5, fy: 0.5 });

  part('New draws');
  say('#tab-query', '', { click: true, hold: 300, after: 400 });
  say('#preset-random', 'Every draw gives new tuples and a new random m-graph with factorizable attributes.', { click: true, hold: 2600, after: 1500 });
  say('#resample', '', { click: true, hold: 300, after: 2400 });
  say('#resample', '', { click: true, hold: 200, after: 2400 });
  say('#resample', '', { click: true, hold: 200, after: 2800 });
  title('MissQL', 'Causality-aware query answering on incomplete data', 3600);

  // ------------------------------------------------------------- playback
  function phases(st) {
    if (st.kind === 'chapter') return [{ dur: 1, end() { chapter.textContent = st.text; chapter.hidden = false; } }];
    if (st.kind === 'card') {
      // the first card is there from the first frame, and the last card stays until the end
      const first = st === S[0], last = st === S[S.length - 1];
      const list = [{ dur: 1, end() {
        caption.hidden = true; card.innerHTML = '<h2></h2><p></p>'; card.firstChild.textContent = st.heading; card.lastChild.textContent = st.text;
        if (first) card.style.opacity = 1;
      } }];
      if (!first) list.push({ dur: 380, run(p) { card.style.opacity = p; } });
      list.push({ dur: st.ms * READING });
      if (!last) list.push({ dur: 380, run(p) { card.style.opacity = 1 - p; } });
      return list;
    }
    const find = () => document.querySelectorAll(st.sel)[st.nth || 0];
    if (!find()) { console.warn('tour: no element for ' + st.sel); return []; }
    let from, to, y0, dy;
    const list = [];
    // bring the element into view; the page stays at its top whenever the element is visible from there
    list.push({
      start() {
        const el = find(), r = el.getBoundingClientRect();
        caption.hidden = true;
        y0 = window.scrollY; dy = 0;
        if (el.closest('.tabs')) dy = -y0;
        else if (el.closest('.rail')) { if (r.top < 8 || r.bottom > window.innerHeight - 8) dy = -y0; }
        else {
          const h = Math.min(r.height, 420), mid = r.top + h / 2;
          if (r.top + y0 + h < window.innerHeight - 40) dy = -y0;
          else if (mid < 150 || mid > window.innerHeight - 260) dy = mid - window.innerHeight * 0.4;
          dy = clamp(dy, -y0, document.documentElement.scrollHeight - window.innerHeight - y0);
        }
        return Math.abs(dy) < 6 ? 1 : clamp(Math.abs(dy) * 0.7, 350, 900);
      },
      run(p) { if (dy) window.scrollTo(0, y0 + dy * ease(p)); },
    });
    list.push({
      start() {
        const r = find().getBoundingClientRect();
        from = [x, y];
        to = [clamp(r.left + r.width * (st.fx === undefined ? 0.5 : st.fx), 10, window.innerWidth - 10),
          clamp(r.top + r.height * (st.fy === undefined ? 0.5 : st.fy), 10, window.innerHeight - 10)];
        return clamp(Math.hypot(to[0] - from[0], to[1] - from[1]) / 1.15, 260, 900);
      },
      run(p) { const e = ease(p); x = from[0] + (to[0] - from[0]) * e; y = from[1] + (to[1] - from[1]) * e; },
    });
    list.push({
      start() {
        above = !!st.above;
        if (st.text) { caption.textContent = st.text; caption.hidden = false; } else caption.hidden = true;
        return st.hold !== undefined ? st.hold : (1500 + 56 * st.text.length) * READING;
      },
    });
    if (st.click || st.value !== undefined) {
      list.push({
        start() {
          const el = find();
          if (st.value !== undefined) { el.value = st.value; el.dispatchEvent(new Event('change', { bubbles: true })); }
          else el.click();
          return 420;
        },
        run(p) { ring.dataset.scale = 0.4 + 0.9 * p; ring.style.opacity = 1 - p; },
        end() { ring.style.opacity = 0; },
      });
      list.push({ dur: st.after !== undefined ? st.after : 1000 });
    }
    return list;
  }

  let index = -1, queue = [], cur = null, done = false, changed = false;
  function next() {
    while (!queue.length) {
      index++;
      if (index >= S.length) { done = true; return false; }
      queue = phases(S[index]);
    }
    cur = queue.shift();
    cur.dur = Math.max(1, cur.start ? cur.start() : cur.dur);
    cur.t = 0;
    changed = true;
    return true;
  }
  window.__tour = {
    still: false, // true when the last call of advance changed nothing on the page
    advance(ms) {
      let left = ms;
      changed = false;
      while (left > 0 && !done) {
        if (!cur && !next()) break;
        const use = Math.min(left, cur.dur - cur.t);
        cur.t += use; left -= use;
        if (cur.run) { cur.run(cur.t / cur.dur); changed = true; }
        if (cur.t >= cur.dur - 1e-6) { if (cur.end) { cur.end(); changed = true; } cur = null; }
      }
      place();
      window.__tour.still = !changed;
      return done;
    },
  };
  place();
  if (mode === 'tour') {
    let last = performance.now();
    // when the tour ends, the page opens again without #tour, so the visitor can use the demo
    const leave = () => { history.replaceState(null, '', location.pathname); location.reload(); };
    const tick = now => { if (!window.__tour.advance(Math.min(100, now - last))) { last = now; requestAnimationFrame(tick); } else setTimeout(leave, 1500); };
    requestAnimationFrame(tick);
  }
})();
