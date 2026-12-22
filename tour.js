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

  const READING = 1.08; // multiplies the time a text box stays on screen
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
  const title = (heading, text, ms, table) => S.push({ kind: 'card', heading, text, ms: ms || 3200, table });
  const part = text => S.push({ kind: 'chapter', text });
  /* say(selector, text, options): move to the element, show the text, then act.
     options: click, value (for a select), nth, fx and fy (where to point in the
     element, from 0 to 1), above (text box above the cursor), hold and after (milliseconds). */
  const say = (sel, text, o) => S.push(Object.assign({ kind: 'say', sel, text }, o || {}));
  const ex = k => '[data-act=example][data-arg=' + k + ']';

  title('MissQL', 'Answering Queries on Incomplete Data Using the Causes of Missingness\nLubna Alzamil and Arash Termehchy\nOregon State University', 5200);

  part('The problem');
  // the example of the paper (Table 1): the incomplete relation Jobs
  const EXAMPLE = [['ID', 'job', 'skills', 'income'], ['1', 'Assistant', 'Basic', '110K'], ['2', 'Consultant', 'Expert', '⊥'], ['3', 'Consultant', '⊥', '70K'],
    ['4', 'Executive', 'Expert', '500K'], ['5', 'Executive', '⊥', '⊥'], ['6', 'Executive', '⊥', '⊥']];
  title('Missing values depend on other values', 'In some cases, people with high-paying jobs report their income less often than others.\nSQL averages only the observed incomes and returns $226.7K.\nThe average on the complete relation is $413.3K.', 8600, EXAMPLE);

  part('1. Dataset');
  say('#dataset', 'Attendees first choose a dataset: employees, hospital, school, or their own CSV file.', { fx: 0.4, fy: 0.9 });
  say('#dataset-hospital', '', { click: true, hold: 200, after: 1500 });
  say('#dataset-school', '', { click: true, hold: 200, after: 1500 });
  say('#dataset-jobs', 'We continue with the employees. The steps are the same for every dataset.', { click: true, hold: 3600, after: 500 });
  say('table.rel .null', 'Jobs has one tuple per employee. The null symbols are missing values.', { fx: 0.5, fy: 0.9 });
  say('.panel > .card:last-child path.cade-fill', 'Income is missing for 49% of the executives and 7% of the assistants.', { nth: 2, fx: 0.6 });

  part('2. Causes of missingness');
  say('.rail .mgraph', 'The m-graph gives the causes of missingness. A blue edge into a mechanism R is a cause.', { fx: 0.62, fy: 0.5 });
  say('.attrs', 'The system derives the type of each incomplete attribute: MCAR, MAR or MNAR.', { fx: 0.75, fy: 0.5 });
  say('#learn-btn', 'If the m-graph is not known, the system learns it from the incomplete relation.', { click: true, hold: 3800, after: 900 });
  say('#learn .cols .mgraph', 'The learned m-graph has 5 of the 6 causes and all 4 dependencies.', { nth: 1, fx: 0.62, fy: 0.5 });

  say('#use-learned', 'The attendee can answer the queries with either m-graph.', { fy: 0.8 });

  part('3. Query answering');
  say('#tab-query', 'The attendee asks for the average income.', { click: true, hold: 2400 });
  say('.panel .stats .stat', 'SQL semantics returns $120.9K.', { nth: 1, fy: 0.75 });
  say('.panel .stats .stat', 'The answer on the complete relation is $160.4K. The demo keeps it only for comparison.', { nth: 0, fy: 0.75 });
  say('.panel .stats .stat', 'CADE returns $159.2K, with a 95% confidence interval.', { nth: 2, fy: 0.75 });
  say('dl.facts', 'CADE finds a separating set in the m-graph and a factorization of the incomplete attributes.', { fx: 0.3, fy: 0.75 });
  say('dl.facts + .scroll', 'It weighs the mean of each group by the estimated probability of the group.', { fx: 0.62, fy: 0.97 });
  say('details.sql summary', 'One rewritten SQL query computes the estimate. It runs on PostgreSQL without changes to the system.', { click: true, fx: 0.1, above: true, hold: 3000, after: 3600 });
  say('details.sql summary', '', { click: true, fx: 0.1, hold: 100, after: 300 });
  say('.panel > .card:last-child .chart', 'As the relation grows, CADE converges to the true answer. SQL semantics stays biased.', { fx: 0.72, fy: 0.45 });
  say(ex('join'), 'A join: the average salary of the offers that match an employee on job and skills.', { click: true, hold: 3600 });
  say('.panel .stats .stat', 'CADE returns $158.8K, SQL semantics $105.8K. The answer on the complete relations is $159.0K.', { nth: 2, fy: 0.75 });
  say(ex('who'), 'A non-aggregation query on 200 tuples: who earns $800K or more?', { click: true, hold: 2900 });
  say('.panel .card table tbody tr:nth-child(2) .pbar', 'SQL semantics misses this tuple. CADE returns it with probability 0.88.', { fy: 0.9 });
  say(ex('except'), 'CADE also supports SUM, COUNT, MIN, MAX, union and set difference.', { click: true, hold: 2600, after: 2000 });

  part('4. Sampled repairs');
  say('#nulls-marked', 'With marked nulls, several tuples can share one null symbol.', { click: true, hold: 2600 });
  say(ex('who'), '', { click: true, hold: 300, after: 500 });
  say('.panel .callout', 'Shared nulls prevent direct estimation by CADE. The system samples repairs instead.', { fx: 0.3, fy: 0.8 });
  say('.panel .callout .btn', '', { click: true, hold: 500, after: 500 });
  say('#size', '', { value: '2000', hold: 300, after: 600 });
  say('.panel .chart', 'CAMC samples 133 repairs from the factorizations and evaluates the query on each of them.', { fx: 0.45, fy: 0.55 });
  say('.panel .stats .stat', 'It returns the probability of an event chosen by the attendee, with a confidence interval.', { nth: 0, fy: 0.75 });
  say('#nulls-nonrep', '', { click: true, hold: 300, after: 500 });

  part('5. Repair');
  say('#preset-mnarnf', 'Now the missingness of income depends on job, and the missingness of job depends on income.', { click: true, hold: 3800 });
  say('#tab-query', '', { click: true, hold: 300, after: 400 });
  say(ex('avg'), '', { click: true, hold: 300, after: 500 });
  say('.panel .callout', 'Job and income are non-factorizable, so their missing values cannot be estimated from the observed data.', { fx: 0.3, fy: 0.8 });
  say('.panel .callout .btn', '', { click: true, hold: 500, after: 500 });
  say('#mnar-repair table.repair', 'MNAR-Repair looks for the attributes of minimum total cost that cover these MNAR edges.', { fx: 0.52, fy: 0.36 });
  say('#mnar-repair .stats .stat', 'Repairing job alone is enough. It costs 1, which is the minimum.', { nth: 0, fy: 0.75 });
  say('#cost-job', 'The attendee sets the repair costs. If job costs 3, the repair set changes to income.', { value: '3', fy: 0.9, after: 3000 });
  say('#cost-job', '', { value: '1', hold: 200, after: 600 });
  say('#repair-graphs .card', 'After the repair, all remaining incomplete attributes are factorizable.', { nth: 1, fx: 0.3, fy: 0.9 });
  say('[data-act=applyRepair]', '', { click: true, hold: 700 });
  say('.callout [data-act=tab][data-arg=query]', '', { click: true, hold: 500, after: 500 });
  say('.panel .stats .stat', 'Now CADE returns $154.1K. SQL semantics returns $107.1K, and the true answer is $161K.', { nth: 2, fy: 0.75 });

  part('6. Another dataset');
  say('#dataset-hospital', 'The same query on the hospital dataset.', { click: true, hold: 2200, after: 1000 });
  say('.panel .stats .stat', 'Here the average charges of the patients are $16.5K. CADE returns $16.8K and SQL semantics $12.3K.', { nth: 2, fy: 0.75 });
  say('#resample', 'Every draw gives new tuples and new random m-graphs.', { click: true, hold: 2600, after: 2200 });
  say('#dataset-file', '', { click: true, hold: 300, after: 500 });
  say('#csv', 'Attendees can open their own CSV file. The file stays in the browser.', { fx: 0.3, fy: 0.8 });

  title('Key takeaways', 'Ignoring the causes of missingness can bias the answers.\nCADE rewrites the query and returns an estimate with a confidence interval.\nCAMC samples repairs, and MNAR-Repair repairs only what is needed.\nEverything in this video is implemented.\nlalzamil.github.io/missql', 9000);

  // ------------------------------------------------------------- playback
  function exampleTable(rows) {
    const t = document.createElement('table');
    rows.forEach((r, i) => { const tr = t.insertRow(); r.forEach(v => { const cell = document.createElement(i ? 'td' : 'th'); cell.textContent = v; if (v === '⊥') cell.className = 'null'; tr.appendChild(cell); }); });
    return t;
  }
  function phases(st) {
    if (st.kind === 'chapter') return [{ dur: 1, end() { chapter.textContent = st.text; chapter.hidden = false; } }];
    if (st.kind === 'card') {
      // the first card is there from the first frame, and the last card stays until the end
      const first = st === S[0], last = st === S[S.length - 1];
      const list = [{ dur: 1, end() {
        caption.hidden = true; card.innerHTML = '<h2></h2>'; card.firstChild.textContent = st.heading;
        st.text.split('\n').forEach(line => { const p = document.createElement('p'); p.textContent = line; card.appendChild(p); });
        if (st.table) card.firstChild.after(exampleTable(st.table));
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
