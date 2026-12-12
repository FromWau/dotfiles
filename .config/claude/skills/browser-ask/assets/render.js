// browser-ask's data-driven pages: write window.ASK (in data.js next to index.html), and this renders it into
// markup kit.js already understands (radios, data-note boxes, stages, tweaks). Three kinds:
//
//   window.ASK = { kind: 'decisions' | 'findings' | 'mockups', title, intro, ... }
//
// decisions: questions: [{ id, title, context?, before?, options: [{ key, title, why?, example?, recommended? }] }]
//            `before` and `example` are text shown as code; `exampleHtml` instead for markup.
// findings:  findings: [{ id, title, severity: 'must'|'should'|'note', group?,
//              problem: one line, rule: one line, ruleRef?: 'SKILL.md, Theming',
//              snippets: [{ file, line, code, note? }] (cut with scripts/snippets.py), fix: code,
//              details?: the long reasoning, shown collapsed, lang?: 'kotlin' | 'text',
//            options?: [{ key, title, recommended? }] }]  (default options: fix as proposed / fix differently / leave)
//            filters by severity and group; a button picks the recommended option for every 'must'.
// mockups:   stage: { w, h }, tweaks?: [{ id, label, min, max, step?, value, unit?, var }],
//            variants: [{ key, title, tag?, idea?, html, pros?: [..], costs?: [..] }]  (one radio group: questionId)
//
// Any kind: replies: { '<question id>': [{ to: '<at of the answer it answers>', text, at? }] }, Claude's answers to
// the user's notes, shown by kit.js in the question's thread.
//
// Every page gets an "Anything else" box. Text fields are escaped; `html`/`exampleHtml` are trusted markup the
// agent wrote. window.askRender() builds the page again after kit.js reloads data.js.
window.askRender = function () {
  const ask = window.ASK;
  const main = document.querySelector('main');
  if (!ask || !main) return;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  // A small offline highlighter for Kotlin (and close relatives): comments, strings, annotations, keywords,
  // numbers, Capitalised names. Good enough to read by; no library, nothing fetched.
  const KW = new Set(('package import class interface object fun val var if else when for while do return break continue ' +
    'in is as by get set this super null true false private public internal protected override open abstract sealed data ' +
    'enum inline value const lateinit suspend operator infix companion typealias try catch finally throw where out vararg ' +
    'reified crossinline noinline tailrec external annotation init constructor expect actual').split(' '));
  const highlight = code => {
    const out = [];
    const re = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])')|(@[A-Za-z_][\w.]*)|(\b0x[\da-fA-F_]+\b|\b\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?[fFLuU]?\b)|([A-Za-z_]\w*)/g;
    let last = 0, m;
    while ((m = re.exec(code))) {
      out.push(esc(code.slice(last, m.index)));
      const [t, com, str, ann, num, word] = m;
      if (com) out.push(`<span class="hl-c">${esc(t)}</span>`);
      else if (str) out.push(`<span class="hl-s">${esc(t)}</span>`);
      else if (ann) out.push(`<span class="hl-a">${esc(t)}</span>`);
      else if (num) out.push(`<span class="hl-n">${esc(t)}</span>`);
      else if (KW.has(word)) out.push(`<span class="hl-k">${esc(t)}</span>`);
      else if (/^[A-Z]/.test(word)) out.push(`<span class="hl-t">${esc(t)}</span>`);
      else out.push(esc(t));
      last = m.index + t.length;
    }
    out.push(esc(code.slice(last)));
    return out.join('');
  };
  const codeBlock = (code, lang) => `<pre class="code"><code>${lang === 'text' ? esc(code) : highlight(code)}</code></pre>`;
  // A snippet: { file, line, code, note? }: the lines from `line` on, numbered from it.
  const snippet = sn => {
    const lines = String(sn.code ?? '').replace(/\n$/, '').split('\n');
    const nums = lines.map((_, i) => sn.line ? sn.line + i : '').join('\n');
    return `<figure class="snippet"><figcaption><code>${esc(sn.file)}${sn.line ? ':' + sn.line : ''}</code>${sn.note ? ` <span>${esc(sn.note)}</span>` : ''}</figcaption>
      <div class="snippet-body"><pre class="nums">${nums}</pre>${codeBlock(lines.join('\n'), sn.lang)}</div></figure>`;
  };
  const h = [];
  document.title = ask.title || document.title;
  h.push(`<h1>${esc(ask.title)}</h1>`);
  if (ask.intro) h.push(`<p class="intro">${esc(ask.intro)}</p>`);

  const optionCard = (name, o, extra = '') => `
    <label class="opt"><input type="radio" name="${esc(name)}" value="${esc(o.key)}">
      <div class="head"><span class="letter">${esc(o.key)}</span><span class="title">${esc(o.title)}</span>
        ${o.recommended ? '<span class="rec">Recommended</span>' : ''}</div>
      ${o.why ? `<p class="why">${esc(o.why)}</p>` : ''}${extra}
    </label>`;
  const note = (id, text) => `<div class="note"><textarea data-note="${esc(id)}" placeholder="${esc(text)}"></textarea></div>`;

  if (ask.kind === 'decisions') {
    for (const q of ask.questions || []) {
      const example = o => o.exampleHtml ? `<div class="example">${o.exampleHtml}</div>`
        : o.example ? `<div class="example">${codeBlock(o.example, q.lang)}</div>` : '';
      h.push(`<section class="q" data-id="${esc(q.id)}">
        <h2><span class="id">${esc(q.id)}</span><span>${esc(q.title)}</span></h2>
        ${q.context ? `<p class="context">${esc(q.context)}</p>` : ''}
        ${q.before ? `<div class="before"><div class="label">Before</div>${codeBlock(q.before, q.lang)}</div>` : ''}
        <div class="options ${q.options.length > 2 ? 'cols-3' : 'cols-2'}">${q.options.map(o => optionCard(q.id, o, example(o))).join('')}</div>
        ${note(q.id, 'Something else, or a note on your pick (optional)')}
      </section>`);
    }
  }

  if (ask.kind === 'findings') {
    const items = ask.findings || [];
    const groups = [...new Set(items.map(f => f.group).filter(Boolean))];
    const counts = s => items.filter(f => f.severity === s).length;
    h.push(`<div class="filters">
      <span class="lbl">Show</span>
      ${['must', 'should', 'note'].map(s => `<label class="chipbox"><input type="checkbox" data-sev="${s}" checked> <span class="sev ${s}">${s}</span> ${counts(s)}</label>`).join('')}
      ${groups.length ? `<select id="group"><option value="">every module</option>${groups.map(g => `<option>${esc(g)}</option>`).join('')}</select>` : ''}
      <button type="button" id="must-all">Recommended for every must</button>
    </div>`);
    const defaults = [
      { key: 'A', title: 'Fix as proposed', recommended: true },
      { key: 'B', title: 'Fix differently (say how)' },
      { key: 'C', title: 'Leave it (say why)' },
    ];
    for (const f of items) {
      const options = f.options || defaults;
      h.push(`<section class="q finding" data-id="${esc(f.id)}" data-sev="${esc(f.severity)}" data-group="${esc(f.group || '')}">
        <h2><span class="id">${esc(f.id)}</span><span>${esc(f.title)}</span><span class="sev ${esc(f.severity)}">${esc(f.severity)}</span>
          ${f.group ? `<span class="grp">${esc(f.group)}</span>` : ''}</h2>
        <div class="options cols-3 small">${options.map(o => optionCard(f.id, o)).join('')}</div>
        ${note(f.id, 'How to fix it instead, or why to leave it (optional)')}
        <div class="body">
        ${f.problem ? `<p class="problem">${esc(f.problem)}</p>` : ''}
        ${f.rule ? `<p class="rule"><span class="lbl">Rule</span> ${esc(f.rule)}${f.ruleRef ? ` <span class="ref">${esc(f.ruleRef)}</span>` : ''}</p>` : ''}
        ${(f.snippets && f.snippets.length) ? `<div class="snippets">${f.snippets.slice(0, 2).map(snippet).join('')}</div>
          ${f.snippets.length > 2 ? `<details class="more"><summary>${f.snippets.length - 2} more place${f.snippets.length === 3 ? '' : 's'}</summary>
            <div class="snippets">${f.snippets.slice(2).map(snippet).join('')}</div></details>` : ''}`
          : f.code ? `<div class="before"><div class="label">Code</div>${codeBlock(f.code, f.lang)}</div>` : ''}
        ${f.fix ? `<div class="before fixbox"><div class="label">Fix</div>${codeBlock(f.fix, f.lang)}</div>` : ''}
        ${f.details ? `<details class="more"><summary>Details</summary><p class="detail">${esc(f.details)}</p></details>` : ''}
        </div>
      </section>`);
    }
  }

  if (ask.kind === 'mockups') {
    const qid = ask.questionId || 'PICK';
    if (ask.tweaks && ask.tweaks.length) {
      h.push(`<div class="tweakpanel" data-for="${esc(qid)}"><div class="tweaks">${ask.tweaks.map(t =>
        `<label>${esc(t.label)} <input type="range" id="t-${esc(t.id)}" min="${t.min}" max="${t.max}" step="${t.step ?? 1}" value="${t.value}"
          data-tweak="${esc(t.id)}" data-var="${esc(t.var)}" data-unit="${esc(t.unit || '')}" data-scope="page"><output for="t-${esc(t.id)}"></output></label>`).join('')}
        <button type="button" class="reset" id="reset-tweaks">Reset</button></div></div>`);
    }
    for (const v of ask.variants || []) {
      h.push(`<section class="q variant" data-variant="${esc(v.key)}" data-for="${esc(qid)}">
        <h2><span class="id">${esc(v.key)}</span><span>${esc(v.title)}</span>${v.tag ? `<span class="rec">${esc(v.tag)}</span>` : ''}</h2>
        ${v.idea ? `<p class="context">${esc(v.idea)}</p>` : ''}
        <div class="stage" data-w="${ask.stage.w}" data-h="${ask.stage.h}" data-name="${esc(v.key)}">${v.html}</div>
        ${(v.pros || v.costs) ? `<div class="pros"><div><h3>Good for</h3><ul>${(v.pros || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
          <div><h3>Costs</h3><ul>${(v.costs || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></div>` : ''}
        <div class="pick"><label class="choose"><input type="radio" name="${esc(qid)}" value="${esc(v.key)}"><span class="dot"></span><span>Pick ${esc(v.key)}</span></label>
          <textarea data-note="${esc(v.key)}" placeholder="What you like or dislike here (optional; a note means another round)"></textarea></div>
      </section>`);
    }
    h.push(`<section class="q" data-id="${esc(qid)}"><h2><span class="id">${esc(qid)}</span><span>Your pick</span></h2>
      ${note(qid, 'A note on your pick, the tweaks or the pins (optional)')}</section>`);
  }

  h.push(`<section class="q" data-id="page"><h2><span>Anything else</span></h2>${note('page', 'A comment on the whole page (optional)')}</section>`);
  main.innerHTML = h.join('');

  // findings: filters and the bulk pick
  const filter = () => {
    const on = new Set([...document.querySelectorAll('[data-sev]:checked')].map(c => c.dataset.sev));
    const group = document.getElementById('group')?.value || '';
    document.querySelectorAll('section.finding').forEach(s => {
      s.hidden = !on.has(s.dataset.sev) || (group && s.dataset.group !== group);
    });
  };
  document.querySelectorAll('[data-sev]').forEach(c => { if (c.tagName === 'INPUT') c.addEventListener('change', filter); });
  document.getElementById('group')?.addEventListener('change', filter);
  document.getElementById('must-all')?.addEventListener('click', () => {
    document.querySelectorAll('section.finding[data-sev="must"]').forEach(s => {
      const rec = [...s.querySelectorAll('label.opt')].find(l => l.querySelector('.rec'))?.querySelector('input');
      if (rec && !s.querySelector('input:checked')) { rec.checked = true; rec.dispatchEvent(new Event('change', { bubbles: true })); }
    });
  });
  document.getElementById('reset-tweaks')?.addEventListener('click', () => {
    document.querySelectorAll('[data-tweak]').forEach(t => { t.value = t.defaultValue; t.dispatchEvent(new Event('input', { bubbles: true })); });
  });
};
window.askRender();
