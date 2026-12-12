// browser-ask's page kit: the top bar (size, comment pins, rounds), mockup stages that fit or show 1:1, comment
// pins on mockups, live tweaks, a draft kept across reloads and pushes, one Send per question, and the live link:
// served, the page polls /version and takes in Claude's pushes and the answers without a reload of the tab.
// Load it at the end of <body>, after rounds.js. A page uses it through markup only:
//   <section class="q" data-id="BAR-1">                 a question; radios named BAR-1 are its options
//   <input type="radio" name="BAR-1" value="A">          an option (inside a label, any look)
//   <textarea data-note="BAR-1">                         a free-text box; data-note="page" for the whole page
//   <div class="stage" data-w="1920" data-h="1080" data-name="A">   a mockup drawn at its real size
//   <input type="range" data-tweak="bar-height" data-var="--bar-h" data-unit="px">   a live tweak, on its section;
//     data-scope="page" sets it on the whole page, for one set of tweaks that every variant follows
//   data-for="BAR-1" on any container outside the question's section makes its inputs part of that question
// Everything inside a question's section (or a data-for container) is sent with that question; the rest belongs
// to the question "page". Under each question runs its thread: every answer the user sent on it, and Claude's
// replies from window.ASK.replies = { '<id>': [{ to: '<the answer's at>', text, at? }] }.
(async function () {
  const live = location.protocol.startsWith('http');
  const here = location.pathname.replace(/index\.html$/, '');
  const round = here.replace(/^\//, '');
  const KEY = 'browser-ask:' + here;
  const draft = live ? JSON.parse(localStorage.getItem(KEY) || '{}') : {};
  const state = { size: draft.size || 'fit', pinning: false, pins: draft.pins || [], dirty: draft.dirty || {} };
  let server = {}, history = {};
  let stages = [];
  let newerRound = null;
  const baseTitle = document.title;
  const roundTitle = () => window.ASK?.title || baseTitle;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  const unitOf = el => el.closest('[data-id]')?.dataset.id ?? el.closest('[data-for]')?.dataset.for ?? 'page';
  const inUnit = (selector, id) => [...document.querySelectorAll(selector)].filter(el => unitOf(el) === id);
  const units = () => [...new Set([...document.querySelectorAll('[data-id],[data-for]')].map(el => el.dataset.id ?? el.dataset.for))];
  const tweakValue = t => t.type === 'checkbox' ? t.checked : (t.type === 'range' || t.type === 'number' ? Number(t.value) : t.value);
  const tweakMoved = t => t.type === 'checkbox' ? t.checked !== t.defaultChecked : t.value !== t.defaultValue;

  const save = () => {
    if (!live) return;
    const values = {};
    document.querySelectorAll('input[type=radio]:checked').forEach(i => { values['radio:' + i.name] = i.value; });
    document.querySelectorAll('textarea[data-note]').forEach(t => { values['note:' + t.dataset.note] = t.value; });
    document.querySelectorAll('[data-tweak]').forEach(t => { values['tweak:' + t.dataset.tweak] = t.type === 'checkbox' ? t.checked : t.value; });
    Object.assign(draft, { size: state.size, pins: state.pins, dirty: state.dirty, values });
    localStorage.setItem(KEY, JSON.stringify(draft));
  };

  // Resolves also when the file is missing: a round without answers has no answers.js yet.
  const loadScript = name => new Promise(resolve => {
    const old = [...document.scripts].find(s => s.getAttribute('src')?.split('?')[0].endsWith(name));
    const script = document.createElement('script');
    script.src = (old?.getAttribute('src').split('?')[0] ?? name) + (live ? '?v=' + Date.now() : '');
    script.onload = script.onerror = () => { old?.remove(); resolve(); };
    document.body.appendChild(script);
  });
  const loadAnswers = async () => {
    await loadScript('answers.js');
    server = window.ASK_ANSWERS?.answers || {};
    history = window.ASK_ANSWERS?.history || {};
  };

  // ---- top bar ----
  const top = document.createElement('div');
  top.id = 'ask-top';
  top.innerHTML = `
    <div class="ask-talk"><strong class="ask-title"></strong><span class="ask-waiting"></span></div>
    <div class="ask-tools">
      <span class="ask-group" role="group" aria-label="Mockup size">
        <button type="button" data-size="fit">Fit</button><button type="button" data-size="1">1:1</button>
      </span>
      <button type="button" class="ask-pin" aria-pressed="false" title="Click on a mockup to leave a note at that spot">
        <svg viewBox="0 0 24 24"><path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>
        Comment on a spot</button>
    </div>
    <a class="ask-newer" hidden></a>`;
  const nav = document.getElementById('rounds-nav');
  if (nav) top.appendChild(nav);
  document.body.prepend(top);
  top.querySelectorAll('[data-size]').forEach(b => b.addEventListener('click', () => { state.size = b.dataset.size; lay(); save(); }));
  addEventListener('resize', () => lay());
  const pinButton = top.querySelector('.ask-pin');
  pinButton.addEventListener('click', () => {
    state.pinning = !state.pinning;
    pinButton.setAttribute('aria-pressed', String(state.pinning));
    document.body.classList.toggle('ask-pinning', state.pinning);
  });

  // ---- stages ----
  function lay() {
    stages.forEach(stage => {
      const screen = stage.parentElement;
      const w = Number(stage.dataset.w), h = Number(stage.dataset.h);
      const z = state.size === 'fit' ? Math.min(1, screen.clientWidth / w) : 1;
      stage.style.transform = `scale(${z})`;
      screen.style.height = `${h * z}px`;
      screen.classList.toggle('scroll', state.size !== 'fit');
      stage.style.setProperty('--pin-scale', String(1 / z));
    });
    top.querySelectorAll('[data-size]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.size === state.size)));
    top.querySelector('.ask-tools').style.visibility = stages.length ? '' : 'hidden';
  }

  // ---- pins ----
  function drawPins() {
    document.querySelectorAll('.ask-pin-dot').forEach(p => p.remove());
    state.pins.forEach((pin, i) => {
      const stage = stages.find(s => s.dataset.name === pin.on);
      if (!stage) return;
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'ask-pin-dot';
      dot.style.left = pin.x + 'px';
      dot.style.top = pin.y + 'px';
      dot.innerHTML = `<span>${i + 1}</span>`;
      dot.title = pin.text;
      dot.addEventListener('click', e => { e.stopPropagation(); editPin(stage, pin); });
      stage.appendChild(dot);
    });
    renderPinList();
  }
  function editPin(stage, pin) {
    document.querySelector('.ask-pop')?.remove();
    const pop = document.createElement('div');
    pop.className = 'ask-pop';
    pop.style.left = pin.x + 'px';
    pop.style.top = pin.y + 'px';
    pop.innerHTML = `<textarea placeholder="What about this spot?"></textarea>
      <div class="row"><button type="button" class="del">Remove</button><span></span><button type="button" class="ok">Keep</button></div>`;
    const area = pop.querySelector('textarea');
    area.value = pin.text || '';
    const close = keep => {
      if (keep && area.value.trim()) pin.text = area.value.trim();
      else if (!keep || !pin.text) state.pins = state.pins.filter(p => p !== pin);
      state.dirty[pin.unit] = true;
      pop.remove(); drawPins(); save(); refresh();
    };
    pop.querySelector('.ok').addEventListener('click', e => { e.stopPropagation(); close(true); });
    pop.querySelector('.del').addEventListener('click', e => { e.stopPropagation(); close(false); });
    area.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) close(true); if (e.key === 'Escape') close(!!pin.text); });
    pop.addEventListener('click', e => e.stopPropagation());
    stage.appendChild(pop);
    area.focus();
  }
  function renderPinList() {
    stages.forEach(stage => {
      const screen = stage.parentElement;
      let list = screen.nextElementSibling?.classList.contains('ask-pins') ? screen.nextElementSibling : null;
      const mine = state.pins.map((p, i) => [p, i]).filter(([p]) => p.on === stage.dataset.name && p.text);
      if (!mine.length) { list?.remove(); return; }
      if (!list) { list = document.createElement('ol'); list.className = 'ask-pins'; screen.after(list); }
      list.innerHTML = mine.map(([p, i]) => `<li value="${i + 1}">${esc(p.text)}</li>`).join('');
    });
  }

  // ---- tweaks ----
  function applyTweak(t) {
    if (!t.dataset.var) return;
    const scope = t.dataset.scope === 'page' ? document.documentElement : (t.closest('[data-id],[data-variant],section') || document.documentElement);
    const value = t.type === 'checkbox' ? (t.checked ? (t.dataset.on ?? '1') : (t.dataset.off ?? '0')) : t.value + (t.dataset.unit || '');
    scope.style.setProperty(t.dataset.var, value);
    const out = document.querySelector(`output[for="${t.id}"]`);
    if (out) out.textContent = t.value + (t.dataset.unit || '');
  }
  const setTweak = (t, v) => { if (t.type === 'checkbox') t.checked = !!v; else t.value = v; };

  // ---- one question's answer ----
  function collect(id) {
    let choice = null, note = null;
    const choices = {}, notes = {}, tweaks = {};
    inUnit('input[type=radio]:checked', id).forEach(r => { if (r.name === id) choice = r.value; else choices[r.name] = r.value; });
    inUnit('textarea[data-note]', id).forEach(t => {
      const v = t.value.trim();
      if (v && t.dataset.note === id) note = v; else if (v) notes[t.dataset.note] = v;
    });
    inUnit('[data-tweak]', id).forEach(t => { tweaks[t.dataset.tweak] = tweakValue(t); });
    const pins = state.pins.filter(p => p.unit === id && p.text).map(({ on, x, y, text }) => ({ on, x, y, text }));
    const answer = { choice, note, notes, choices, pins, tweaks };
    Object.keys(answer).forEach(k => { const v = answer[k]; if (v === null || (typeof v === 'object' && !Object.keys(v).length)) delete answer[k]; });
    return answer;
  }
  const canonical = a => JSON.stringify(Object.keys(a).filter(k => k !== 'at').sort().map(k => [k, a[k]]));
  const blank = id => { const a = collect(id); return !a.choice && !a.note && !a.notes && !a.choices && !a.pins && !inUnit('[data-tweak]', id).some(tweakMoved); };
  function showAnswer(id, a) {
    inUnit('input[type=radio]', id).forEach(r => { r.checked = (r.name === id ? a.choice : a.choices?.[r.name]) === r.value; });
    inUnit('textarea[data-note]', id).forEach(t => { t.value = (t.dataset.note === id ? a.note : a.notes?.[t.dataset.note]) || ''; });
    inUnit('[data-tweak]', id).forEach(t => { if (a.tweaks && t.dataset.tweak in a.tweaks) setTweak(t, a.tweaks[t.dataset.tweak]); });
  }
  function showDraft(id) {
    Object.entries(draft.values || {}).forEach(([k, v]) => {
      const [kind, name] = [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)];
      const el = kind === 'radio' ? document.querySelector(`input[type=radio][name="${CSS.escape(name)}"][value="${CSS.escape(v)}"]`)
        : kind === 'note' ? document.querySelector(`textarea[data-note="${CSS.escape(name)}"]`)
        : document.querySelector(`[data-tweak="${CSS.escape(name)}"]`);
      if (!el || unitOf(el) !== id) return;
      if (kind === 'radio') el.checked = true; else if (kind === 'note') el.value = v; else setTweak(el, v);
    });
  }

  // ---- bind the page's current markup: after the first render and after every re-render of a data page ----
  function bind() {
    stages = [...document.querySelectorAll('.stage')];
    stages.forEach((stage, i) => {
      if (!stage.dataset.name) stage.dataset.name = stage.closest('[data-variant]')?.dataset.variant
        || stage.closest('[data-id]')?.dataset.id || String(i + 1);
      if (!stage.parentElement.classList.contains('screen')) {
        const screen = document.createElement('div');
        screen.className = 'screen';
        stage.replaceWith(screen);
        screen.appendChild(stage);
      }
      stage.style.width = stage.dataset.w + 'px';
      stage.style.height = stage.dataset.h + 'px';
      stage.addEventListener('click', e => {
        if (!state.pinning) return;
        e.preventDefault(); e.stopPropagation();
        const box = stage.getBoundingClientRect();
        const z = box.width / Number(stage.dataset.w);
        const pin = { on: stage.dataset.name, unit: unitOf(stage), x: Math.round((e.clientX - box.left) / z), y: Math.round((e.clientY - box.top) / z), text: '' };
        state.pins.push(pin);
        drawPins();
        editPin(stage, pin);
      }, true);
    });
    document.querySelectorAll('[data-tweak]').forEach(t => t.addEventListener('input', () => applyTweak(t)));
    units().forEach(id => {
      const host = document.querySelector(`[data-id="${CSS.escape(id)}"]`) || inUnit('[data-for]', id).at(-1);
      if (!host || host.querySelector(':scope > .ask-unit')) return;
      const row = document.createElement('div');
      row.className = 'ask-unit';
      row.dataset.unit = id;
      row.innerHTML = `<span class="status"></span><button type="button">Send</button>`;
      row.querySelector('button').addEventListener('click', () => send(id));
      host.appendChild(row);
    });
  }

  // ---- fill the inputs: unsent edits from the draft, every other answered question from the server ----
  function apply() {
    const ids = units();
    ids.forEach(id => { if (state.dirty[id]) showDraft(id); else if (server[id]) showAnswer(id, server[id]); });
    state.pins = state.pins.filter(p => state.dirty[p.unit]).concat(
      ids.filter(id => !state.dirty[id] && server[id]?.pins).flatMap(id => server[id].pins.map(p => ({ ...p, unit: id }))));
    document.querySelectorAll('[data-tweak]').forEach(applyTweak);
    lay(); drawPins(); drawThreads(); refresh();
  }

  // ---- threads: the user's answers on a question and Claude's replies to them, oldest first, mail-style ----
  const repliesTo = id => (window.ASK?.replies?.[id] || []);
  function thread(id) {
    const sent = history[id] || (server[id] ? [server[id]] : []);
    const replies = repliesTo(id);
    const items = [];
    sent.forEach(a => {
      items.push({ from: 'you', a });
      replies.filter(r => r.to === a.at).forEach(r => items.push({ from: 'claude', r, a }));
    });
    replies.filter(r => !sent.some(a => a.at === r.to)).forEach(r => items.push({ from: 'claude', r }));
    return items;
  }
  const lastIsReply = id => thread(id).at(-1)?.from === 'claude';
  const sentText = a => [a.choice && `Picked ${a.choice}`, a.note,
    ...Object.entries(a.notes || {}).map(([k, v]) => `${k}: ${v}`),
    a.pins && `${a.pins.length} pin${a.pins.length > 1 ? 's' : ''}`].filter(Boolean).join('\n');
  function drawThreads() {
    document.querySelectorAll('.ask-thread').forEach(t => t.remove());
    units().forEach(id => {
      const items = thread(id);
      const row = document.querySelector(`.ask-unit[data-unit="${CSS.escape(id)}"]`);
      if (!row || !(items.some(i => i.from === 'claude') || items.filter(i => i.a.note || i.a.notes).length > 1)) return;
      const box = document.createElement('div');
      box.className = 'ask-thread';
      box.innerHTML = items.map((item, i) => {
        const prev = items[i - 1];
        if (item.from === 'you') {
          const quote = prev?.from === 'claude' ? `<blockquote>${esc(prev.r.text)}</blockquote>` : '';
          return `<div class="msg you"><div class="who">You · ${when(item.a.at)}</div>${quote}<p>${esc(sentText(item.a))}</p></div>`;
        }
        const head = item.a ? `Claude, in reply to yours of ${when(item.a.at)}` : 'Claude';
        const quote = item.a && prev?.from !== 'claude' ? `<blockquote>${esc(sentText(item.a))}</blockquote>` : '';
        return `<div class="msg claude"><div class="who">${head}${item.r.at ? ' · ' + when(item.r.at) : ''}</div>${quote}<p>${esc(item.r.text)}</p></div>`;
      }).join('');
      row.before(box);
    });
  }

  // ---- send, per question ----
  const bar = document.createElement('div');
  bar.className = 'ask-send';
  bar.innerHTML = '<div class="inner"><span class="count"></span><button type="button">Send all unsent</button></div>';
  document.body.appendChild(bar);
  const countEl = bar.querySelector('.count');
  const allButton = bar.querySelector('button');
  let linkNote = live ? '' : 'Opened as a file: this is the record of the round. Answering needs the served page.';
  const unsent = id => server[id] ? canonical(collect(id)) !== canonical(server[id]) : !blank(id);
  const summary = a => [a.choice, a.note, a.pins && `${a.pins.length} pin${a.pins.length > 1 ? 's' : ''}`].filter(Boolean).join(' · ');
  const when = at => new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  function refresh() {
    const ids = units();
    ids.forEach(id => {
      const row = document.querySelector(`.ask-unit[data-unit="${CSS.escape(id)}"]`);
      if (!row) return;
      const status = row.querySelector('.status'), button = row.querySelector('button');
      const a = server[id], open = unsent(id);
      row.closest('[data-id]')?.classList.toggle('ask-answered', !!a && !open);
      row.classList.toggle('sent', !!a && !open);
      status.textContent = a && !open && lastIsReply(id) ? 'Claude replied: see the thread above'
        : a && !open ? `Sent ${when(a.at)}${summary(a) ? ': ' + summary(a) : ''}`
        : a ? `Changed since you sent it (${when(a.at)})` : open ? 'Not sent yet' : 'Not answered yet';
      button.textContent = a ? 'Send change' : 'Send';
      button.hidden = !live || !open;
    });
    const questions = ids.filter(id => id !== 'page');
    const answered = questions.filter(id => server[id]).length;
    const waiting = ids.filter(unsent).length;
    countEl.textContent = linkNote || `${answered} of ${questions.length} answered` + (waiting ? ` · ${waiting} not sent` : '');
    allButton.hidden = !live || waiting < 2;
    showWaiting(ids.filter(id => (id !== 'page' && !server[id]) || unsent(id) || lastIsReply(id)).length);
  }

  // ---- the talk's title, and whether anything here still needs the user ----
  function showWaiting(n) {
    const talk = window.ASK_TALK?.title;
    top.querySelector('.ask-title').textContent = talk || roundTitle();
    const waitingEl = top.querySelector('.ask-waiting');
    const text = !live ? 'The record of this round, opened from disk'
      : linkNote ? 'The talk has ended'
      : newerRound ? `Round ${newerRound} is waiting`
      : n ? `${n} question${n > 1 ? 's' : ''} waiting for you`
      : 'Nothing waiting: you can close this tab; it reopens when there is something new';
    waitingEl.textContent = text;
    waitingEl.classList.toggle('busy', live && !linkNote && !!(newerRound || n));
    const count = live && !linkNote && n ? `(${n}) ` : '';
    document.title = count + [talk, roundTitle()].filter(Boolean).join(' · ');
  }

  async function send(id) {
    const row = document.querySelector(`.ask-unit[data-unit="${CSS.escape(id)}"]`);
    const button = row?.querySelector('button');
    if (button) button.disabled = true;
    try {
      const response = await fetch('/answer', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ round, title: roundTitle(), id, ...collect(id) }) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const state = (await response.json()).state;
      server = state.answers;
      history = state.history || {};
      delete state.dirty[id];
      save(); drawThreads(); refresh();
    } catch (error) {
      row.querySelector('.status').textContent = `Not sent (${error.message}). Your input is kept; answer in the chat if the server is gone.`;
    } finally {
      if (button) button.disabled = false;
    }
  }
  allButton.addEventListener('click', async () => { for (const id of units().filter(unsent)) await send(id); });

  const markDirty = e => {
    if (!e.target.closest('main') || !e.target.matches('input, textarea, select')) return;
    state.dirty[unitOf(e.target)] = true;
    save(); refresh();
  };
  document.addEventListener('input', markDirty);
  document.addEventListener('change', markDirty);

  // ---- live: take in pushes and answers without a reload of the tab ----
  const newer = top.querySelector('.ask-newer');
  let following = false;
  function checkRounds(first) {
    const r = window.askRoundsNav?.();
    if (!r) return false;
    if (first) following = r.current === r.newest;
    const isNewest = r.current === r.newest;
    const href = r.root + r.newest.path.replace(/^\/|\/$/g, '') + '/index.html';
    if (!first && following && !isNewest && !units().some(unsent)) { location.href = href; return true; }
    newerRound = isNewest || !live ? null : r.newest.n;
    newer.hidden = !newerRound;
    newer.href = href;
    newer.textContent = `Round ${r.newest.n} is up: open it`;
    return false;
  }

  async function pageChanged() {
    await loadScript('rounds.js');
    if (checkRounds(false)) return;
    if (!(window.ASK && window.askRender)) {
      sessionStorage.setItem(KEY + ':scroll', String(scrollY));
      location.reload();
      return;
    }
    const focused = document.activeElement;
    const focusKey = focused?.dataset?.note ? `textarea[data-note="${CSS.escape(focused.dataset.note)}"]`
      : focused?.dataset?.tweak ? `[data-tweak="${CSS.escape(focused.dataset.tweak)}"]` : null;
    const caret = focused?.selectionStart != null ? [focused.selectionStart, focused.selectionEnd] : null;
    const y = scrollY;
    save();
    await loadScript('data.js');
    await loadAnswers();
    window.askRender();
    bind(); apply();
    scrollTo(0, y);
    const again = focusKey && document.querySelector(focusKey);
    if (again) { again.focus({ preventScroll: true }); if (caret) again.setSelectionRange(...caret); }
  }

  let seen = null, failures = 0, busy = false;
  async function poll() {
    if (busy) return;
    busy = true;
    try {
      const v = await (await fetch('/version', { cache: 'no-store' })).json();
      failures = 0;
      if (linkNote) { linkNote = ''; refresh(); }
      // An open pin note is not in the draft yet; a re-render would drop it, so the push waits for the pin.
      if (seen && v.page !== seen.page && !document.querySelector('.ask-pop')) { seen = v; await pageChanged(); }
      else if (seen && v.answers !== seen.answers) { seen = { ...seen, answers: v.answers }; await loadAnswers(); apply(); }
      else if (!seen) seen = v;
    } catch {
      if (++failures >= 3) { linkNote = 'The server has stopped: your input is kept in this tab; answer in the chat instead.'; refresh(); }
    } finally {
      busy = false;
    }
  }

  await loadAnswers();
  bind(); apply();
  checkRounds(true);
  refresh();
  const y = sessionStorage.getItem(KEY + ':scroll');
  if (y) { sessionStorage.removeItem(KEY + ':scroll'); scrollTo(0, Number(y)); }
  if (live) setInterval(poll, 1500);
})();
