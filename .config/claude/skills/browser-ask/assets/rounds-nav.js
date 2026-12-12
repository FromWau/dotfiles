// The rounds of one talk, as a dropdown at the top of every round's page.
// Each page loads ../../rounds.js (window.ROUNDS) and then this file, and holds <div id="rounds-nav"></div>;
// kit.js moves it into the page's top bar.
// Works served and opened as a file alike, since it is loaded with <script src>, never fetched.
// window.askRoundsNav() draws it again after kit.js reloads rounds.js, and returns { current, newest, root }.
window.askRoundsNav = function () {
  const rounds = window.ROUNDS || [];
  const host = document.getElementById('rounds-nav');
  if (!host || rounds.length === 0) return null;

  const here = location.pathname.replace(/index\.html$/, '');
  const current = rounds.find(r => here.endsWith('/' + r.path.replace(/^\/|\/$/g, '') + '/')) || rounds[rounds.length - 1];
  const root = here.slice(0, here.length - (current.path.replace(/^\/|\/$/g, '').length + 1));

  const style = document.getElementById('rounds-nav-style') || document.createElement('style');
  style.id = 'rounds-nav-style';
  style.textContent = `
    #rounds-nav { display: flex; justify-content: flex-end; margin-left: auto; }
    #rounds-nav details { position: relative; font: 13px/1.4 var(--font, system-ui, sans-serif); color: var(--text, var(--on-surface, #e6e4ec)); }
    #rounds-nav summary { list-style: none; cursor: pointer; padding: 6px 12px; border-radius: 9px; border: 1px solid #34353f;
      background: #1b1c22; display: flex; gap: 8px; align-items: center; }
    #rounds-nav summary::-webkit-details-marker { display: none; }
    #rounds-nav summary::after { content: ""; width: 7px; height: 7px; border-right: 2px solid currentColor; border-bottom: 2px solid currentColor;
      transform: rotate(45deg) translateY(-2px); opacity: .7; }
    #rounds-nav .list { position: absolute; right: 0; top: calc(100% + 6px); width: 460px; max-height: 70vh; overflow: auto;
      background: #1b1c22; border: 1px solid #34353f; border-radius: 12px; padding: 6px; box-shadow: 0 12px 40px rgba(0,0,0,.4); }
    #rounds-nav a { display: block; padding: 9px 11px; border-radius: 9px; color: inherit; text-decoration: none; }
    #rounds-nav a:hover { background: #25262e; }
    #rounds-nav a.here { background: #2b2f55; }
    #rounds-nav .n { font-weight: 700; margin-right: 6px; }
    #rounds-nav .date { color: #77768a; font-size: 12px; float: right; }
    #rounds-nav .answer { display: block; margin-top: 3px; color: #a9a7b4; font-size: 12px; white-space: pre-wrap; }
    #rounds-nav .answer.open { color: #77768a; font-style: italic; }
  `;
  document.head.appendChild(style);

  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const items = rounds.map(r => {
    const href = root + r.path.replace(/^\/|\/$/g, '') + '/index.html';
    const answer = r.answer ? `<span class="answer">${esc(r.answer)}</span>` : '<span class="answer open">waiting for your answer</span>';
    return `<a href="${esc(href)}" class="${r === current ? 'here' : ''}"><span class="n">${esc(r.n)}</span>${esc(r.title)}` +
      `<span class="date">${esc(r.date)}</span>${answer}</a>`;
  }).join('');
  const wasOpen = host.querySelector('details')?.open;
  host.innerHTML = `<details${wasOpen ? ' open' : ''}><summary>Round ${esc(current.n)} of ${rounds.length}</summary><div class="list">${items}</div></details>`;
  return { current, newest: rounds[rounds.length - 1], root };
};
window.askRoundsNav();
