'use strict';
/* OCS exam simulator. Flow: launch > welcome > structure > task (question, answer) x n > end > results. */

const $ = (s, el = document) => el.querySelector(s);
const app = $('#app'), windows = $('#windows'), modal = $('#modal');

/** el('button.btn', {onclick}, 'text', child) */
function el(spec, props, ...kids) {
  const [tag, ...cls] = spec.split('.');
  const n = document.createElement(tag || 'div');
  if (cls.length) n.className = cls.join(' ');
  Object.entries(props || {}).forEach(([k, v]) => {
    if (k in n && k !== 'autocorrect') n[k] = v; else n.setAttribute(k, v);
  });
  n.append(...kids.flat(Infinity).filter(k => k != null && k !== false));
  return n;
}
const ICON = {
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 3"/>',
  pages: '<rect x="3" y="6" width="18" height="4" rx="2"/><rect x="3" y="14" width="18" height="4" rx="2"/>',
  pad: '<path d="M4 3h11v18H4zM7 8h5M7 12h4M13 13l7 7"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M5 9h14"/>',
  book: '<path d="M7 4h11l3 12H10zM7 4 3 19M10 16l-1 4M18 16l2 4"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.8.4-1 .9-1 1.7M12 17v.1"/>',
  next: '<path d="M3 12h17M13 5l7 7-7 7" stroke-width="3"/>',
  prev: '<path d="M21 12H4M11 5l-7 7 7 7" stroke-width="3"/>',
  close: '<rect x="3" y="3" width="18" height="18"/><path d="M8 8l8 8M16 8l-8 8"/>',
  exit: '<path d="M10 4h9v16h-9M3 12h11M10 8l4 4-4 4"/>',
  blank: '<path d="M6 3h8l5 5v13H6zM14 3v5h5"/>',
  cut: '<path d="M7 3l10 13M17 3L7 16"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="18" r="2.5"/>',
  copy: '<path d="M4 3h9v12H4zM13 8h7v13h-9v-6"/>',
  paste: '<path d="M8 4H5v16h5M8 2h6v4H8zM14 4h3v4M12 10h8v11h-8z"/>',
  undo: '<path d="M8 4L3 9l5 5M3 9h10c5 0 7 3 7 9"/>',
  redo: '<path d="M16 4l5 5-5 5M21 9H11c-5 0-7 3-7 9"/>',
  find: '<path d="M5 6h4v4l2 2v8H3v-7zM19 6h-4v4l-2 2v8h8v-7z" fill="currentColor"/>',
  table: '<path d="M3 4h18v16H3zM3 9h18M3 14.500h18M9 4v16M15 4v16"/>',
  left: '<path d="M3 5h18M3 10h11M3 15h18M3 20h11"/>',
  centre: '<path d="M3 5h18M7 10h10M3 15h18M7 20h10"/>',
  right: '<path d="M3 5h18M10 10h11M3 15h18M10 20h11"/>',
  justify: '<path d="M3 5h18M3 10h18M3 15h18M3 20h18"/>',
  bullets: '<path d="M9 5h12M9 12h12M9 19h12M4 5v.1M4 12v.1M4 19v.1" stroke-width="3"/>',
  numbers: '<path d="M10 5h11M10 12h11M10 19h11" stroke-width="3"/><path d="M3 4h1v4M3 14h3l-3 4h3" stroke-width="1.500"/>',
  outdent: '<path d="M3 4h18M11 9h10M11 15h10M3 20h18M7 9l-4 3 4 3"/>',
  indent: '<path d="M3 4h18M11 9h10M11 15h10M3 20h18M3 9l4 3-4 3"/>',
};
function icon(name) {
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[name]}</svg>`;
  return t.content.firstChild;
}
/** Label with one underlined shortcut letter: key('Next', 'N') */
function key(text, letter) {
  const i = text.indexOf(letter);
  return [text.slice(0, i), el('u', {}, letter), text.slice(i + 1)];
}
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const countWords = t => (t.match(/[\p{L}\p{N}][^\s]*/gu) || []).length;

let papers = [], paper = null, run = null; // run = the attempt in progress
let deadline = 0, ticker = 0, editors = {};
const KEY = 'ocs-attempt';

/* ---------- saving ---------- */

let sentAt = 0, dirty = false, saveFailed = false;
function save(now) {
  if (!run) return;
  if (!run.finished) localStorage.setItem(KEY, JSON.stringify(run)); else localStorage.removeItem(KEY);
  if (!now && (!dirty || Date.now() - sentAt < 15000)) return;
  dirty = false; sentAt = Date.now();
  return fetch('api/attempts', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ attempt: run, text: asMarkdown(run) }),
  }).then(r => { if (!r.ok) throw r; saveFailed = false; }).catch(() => { saveFailed = dirty = true; });
}
function plainText(html) {
  const doc = new DOMParser().parseFromString(html || '', 'text/html');
  const walk = n => {
    if (n.nodeType === 3) return n.data;
    const inner = [...n.childNodes].map(walk).join('');
    switch (n.nodeName) {
      case 'BR': return '\n';
      case 'LI': return (n.parentNode.nodeName === 'OL' ? [...n.parentNode.children].indexOf(n) + 1 + '. ' : '- ') + inner.trim() + '\n';
      case 'TD': case 'TH': return inner.trim() + ' | ';
      case 'TR': return '| ' + inner.trim() + '\n';
      case 'H1': case 'H2': case 'H3': return '### ' + inner.trim() + '\n\n';
      case 'P': case 'DIV': case 'UL': case 'OL': case 'TABLE': return inner.trimEnd() + '\n\n';
      default: return inner;
    }
  };
  return walk(doc.body).replace(/ /g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}
function asMarkdown(a) {
  return `# ${a.title}\n\nCandidate: ${a.candidate}\nStarted: ${a.started}\nFinished: ${a.finished || 'not finished'}\n` +
    `Interruptions: ${a.interruptions}\n\n` + a.order.map(i => {
      const t = a.tasks[i];
      return `## Task ${i + 1}\n\nTime used: ${mmss(t.used)} of ${mmss(t.minutes * 60)}${t.timedOut ? ' (time ran out)' : ''}. ` +
        `Words: ${t.words}. Sub-task weights: ${t.weights.join('/')}%\n\n${plainText(t.html) || '(no answer)'}\n`;
    }).join('\n') + (a.scratch ? `\n## Scratch pad (not marked)\n\n${a.scratch}\n` : '');
}

/* ---------- windows and dialogs ---------- */

let front = 10;
function openWindow(id, title, body, { w = 760, h = 560, bare = false, tabs = null } = {}) {
  const old = document.getElementById('win-' + id);
  if (old) { old.style.zIndex = ++front; return old; }
  w = Math.min(w, innerWidth - 16); h = Math.min(h, innerHeight - 90);
  const content = el('div.wbody');
  const close = () => win.remove();
  const head = el('div.whead', {}, el('span', {}, icon({ scratch: 'pad', calculator: 'calc', tables: 'help', find: 'find' }[id] || 'book'), ' ', title),
    el('button', { title: 'Close', 'aria-label': 'Close', onclick: close }, icon('close')));
  const win = el('div.win' + (bare ? '.bare' : ''), { id: 'win-' + id, role: 'dialog', ariaLabel: title }, head);
  if (tabs) {
    const strip = el('div.tabs');
    const show = n => {
      [...strip.children].forEach((b, i) => b.classList.toggle('on', i === n));
      content.replaceChildren(tabs[n].node); content.scrollTop = 0;
    };
    strip.append(...tabs.map((t, i) => el('button', { onclick: () => show(i) }, t.name)));
    win.append(strip); show(0);
  } else content.append(body);
  win.append(content);
  if (!bare) win.append(el('div.wfoot', {}, el('button', { onclick: close }, icon('close'), ' ', key('Close', 'C'))));
  const step = windows.children.length * 24;
  Object.assign(win.style, {
    width: w + 'px', height: h + 'px', zIndex: ++front,
    left: Math.max(0, Math.min((innerWidth - w) / 2 + step, innerWidth - w)) + 'px',
    top: Math.max(0, Math.min(50 + step, innerHeight - h)) + 'px',
  });
  win.addEventListener('pointerdown', () => { win.style.zIndex = ++front; });
  head.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    const dx = e.clientX - win.offsetLeft, dy = e.clientY - win.offsetTop;
    head.setPointerCapture(e.pointerId);
    head.onpointermove = m => {
      win.style.left = Math.max(80 - win.offsetWidth, Math.min(m.clientX - dx, innerWidth - 80)) + 'px';
      win.style.top = Math.max(0, Math.min(m.clientY - dy, innerHeight - 40)) + 'px';
    };
    head.onpointerup = head.onpointercancel = () => { head.onpointermove = null; };
  });
  windows.append(win);
  return win;
}
function ask(title, text, yes, no = 'Cancel') {
  return new Promise(done => {
    const end = v => { modal.replaceChildren(); done(v); };
    const ok = el('button.btn', { onclick: () => end(true) }, yes);
    modal.replaceChildren(el('div.dialog', { role: 'alertdialog', ariaLabel: title },
      el('h2', {}, title), el('p', {}, text),
      el('div', {}, no && el('button.btn.alt', { onclick: () => end(false) }, no), ok)));
    modal.onkeydown = e => { if (e.key === 'Escape') end(false); };
    ok.focus();
  });
}

/* ---------- paper content ---------- */

const zoom = () => Math.max(1, Math.min(innerWidth / 1100, 1.25));
const setZoom = () => document.documentElement.style.setProperty('--z', zoom());
addEventListener('resize', setZoom); setZoom();

/** Content is {image,width} (cropped from a pack) or {html} (hand-made papers). */
function content(c, alt) {
  if (c.html) { const d = el('div.paperhtml'); d.innerHTML = c.html; return d; }
  const img = el('img', { src: `papers/${paper.id}/${c.image}`, alt, draggable: false });
  if (c.width) img.style.width = `calc(${c.width}px * var(--z))`;
  return img;
}
function openReference(task) {
  openWindow('reference', 'Reference Material', null, {
    w: 921 * zoom() + 30, h: 690,
    tabs: task.exhibits.map(e => ({ name: e.tab, node: content(e, `${e.tab} (image)`) })),
  });
}
function openPreseen() {
  openWindow('preseen', 'Pre-seen', el('div', {}, paper.preseen.map((p, i) => {
    const n = content(typeof p === 'string' ? { image: p } : p, `Pre-seen page ${i + 1}`);
    if (n.tagName === 'IMG') n.className = 'page';
    return n;
  })), { w: 921, h: 720 });
}

/* ---------- scratch pad, calculator, tables ---------- */

function openScratch() {
  const t = el('textarea.scratch', { value: run.scratch, spellcheck: false, ariaLabel: 'Scratch pad' });
  t.oninput = () => { run.scratch = t.value; dirty = true; };
  openWindow('scratch', 'Scratch Pad', t, { w: 480, h: 380, bare: true });
  t.focus();
}

function openCalculator() {
  const out = el('output'), box = el('div.calc', { tabIndex: 0 });
  let shown = '0', fresh = true, acc = null, op = null, last = null, mem = 0;
  const val = () => parseFloat(shown);
  const fmt = n => Number.isFinite(n) ? String(parseFloat(n.toPrecision(13))) : 'Error';
  const calc = (a, o, b) => o === '+' ? a + b : o === '-' ? a - b : o === '*' ? a * b : a / b;
  const put = n => { shown = fmt(n); fresh = true; };
  const press = k => {
    if (shown === 'Error' && k !== 'C') return;
    if (/^\d$/.test(k)) {
      if (fresh) shown = k; else if (shown.replace(/\D/g, '').length < 15) shown = shown === '0' ? k : shown + k;
      fresh = false;
    } else if (k === '.') {
      if (fresh) { shown = '0.'; fresh = false; } else if (!shown.includes('.')) shown += '.';
    } else if ('+-*/'.includes(k)) {
      if (op && !fresh) put(calc(acc, op, val()));
      acc = val(); op = k; last = null; fresh = true;
    } else if (k === '=') {
      if (op) { last = [op, val()]; put(calc(acc, op, val())); op = null; }
      else if (last) put(calc(val(), ...last));
    } else if (k === '%') { put(op ? acc * val() / 100 : val() / 100); fresh = false; }
    else if (k === '√') put(Math.sqrt(val()));
    else if (k === '1/x') put(1 / val());
    else if (k === '±') { if (val()) shown = shown[0] === '-' ? shown.slice(1) : '-' + shown; }
    else if (k === '←') { if (!fresh) shown = /^-?\d$/.test(shown) ? '0' : shown.slice(0, -1); }
    else if (k === 'CE') { shown = '0'; fresh = true; }
    else if (k === 'C') { shown = '0'; fresh = true; acc = op = last = null; }
    else if (k === 'MC') mem = 0;
    else if (k === 'MR') put(mem);
    else if (k === 'MS') { mem = val(); fresh = true; }
    else if (k === 'M+') { mem += val(); fresh = true; }
    out.replaceChildren(mem ? el('i', {}, 'M') : '', shown);
  };
  const names = 'MC MR MS M+ ← CE C ± √ % 7 8 9 / 1/x 4 5 6 * = 1 2 3 - 0 . +'.split(' ');
  const word = { '*': '×', '/': '÷', '-': '−' };
  const keys = el('div.keys', {}, names.map(k => el('button', { onclick: () => { press(k); box.focus(); }, title: k }, word[k] || k)));
  box.append(out, keys);
  box.onkeydown = e => {
    const k = e.key === 'Enter' ? '=' : e.key === 'Backspace' ? '←' : e.key === 'Delete' ? 'CE' : e.key;
    if (!e.ctrlKey && !e.metaKey && !e.altKey && names.includes(k)) { e.preventDefault(); press(k); }
  };
  press('C');
  openWindow('calculator', 'Calculator', box, { w: 300, h: 330, bare: true });
  box.focus();
}

function normalArea(z) { // area under the standard normal curve from 0 to z, Simpson's rule
  const n = 200, h = z / n, f = x => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
  let s = f(0) + f(z);
  for (let i = 1; i < n; i++) s += f(i * h) * (i % 2 ? 4 : 2);
  return s * h / 3;
}
function openTables() {
  const grid = (corner, cols, rows, cell) => el('table.maths', {},
    el('tr', {}, el('th', {}, corner), cols.map(c => el('th', {}, c.label))),
    rows.map(r => el('tr', {}, el('th', {}, r.label), cols.map(c => el('td', {}, cell(r.v, c.v))))));
  const years = Array.from({ length: 20 }, (_, i) => ({ v: i + 1, label: String(i + 1) }));
  const rates = from => Array.from({ length: 10 }, (_, i) => ({ v: (from + i) / 100, label: from + i + '%' }));
  const pair = (intro, f) => el('div', {}, el('p', {}, intro), grid('Periods (n)', rates(1), years, f), grid('Periods (n)', rates(11), years, f));
  const z = Array.from({ length: 36 }, (_, i) => ({ v: i / 10, label: (i / 10).toFixed(1) }));
  const cent = Array.from({ length: 10 }, (_, i) => ({ v: i / 100, label: (i / 100).toFixed(2) }));
  openWindow('tables', 'Tables and Formulae', null, {
    w: 860, h: 640, tabs: [
      { name: 'Present value', node: pair('Present value of 1 unit of currency, (1 + r)⁻ⁿ, where r = discount rate and n = number of periods.', (n, r) => ((1 + r) ** -n).toFixed(3)) },
      { name: 'Cumulative present value', node: pair('Present value of 1 unit received or paid at the end of each period for n periods, (1 − (1 + r)⁻ⁿ) ÷ r.', (n, r) => ((1 - (1 + r) ** -n) / r).toFixed(3)) },
      { name: 'Normal distribution', node: el('div', {}, el('p', {}, 'Area under the standard normal curve between the mean and z, where z = (x − μ) ÷ σ.'), grid('z', cent, z, (a, b) => a + b ? normalArea(a + b).toFixed(4) : '0.0000')) },
    ],
  });
}

/* ---------- answer editor ---------- */

const ALLOWED = new Set('P BR B STRONG I EM U S STRIKE SUB SUP UL OL LI TABLE TBODY TR TD TH H1 H2 H3 DIV'.split(' '));
function cleanHtml(html) { // keep structure from pasted text, drop everything else
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,style,title,meta,link').forEach(n => n.remove());
  [...doc.body.querySelectorAll('*')].reverse().forEach(n => {
    if (!ALLOWED.has(n.nodeName)) n.replaceWith(...n.childNodes);
    else [...n.attributes].forEach(a => n.removeAttribute(a.name));
  });
  return doc.body.innerHTML;
}
function makeEditor(i) {
  const state = run.tasks[i];
  const text = el('div.text', { contentEditable: 'true', spellcheck: false, role: 'textbox', ariaLabel: `Answer to task ${i + 1}`, 'aria-multiline': 'true', autocorrect: 'off', autocapitalize: 'off', 'data-gramm': 'false' });
  text.innerHTML = state.html || '<p><br></p>';
  const words = el('div.words');
  const changed = () => {
    if (text.contentEditable !== 'true') return;
    state.html = text.innerHTML; state.words = countWords(plainText(state.html)); dirty = true;
    words.textContent = `Word Count : ${state.words}`;
  };
  words.textContent = `Word Count : ${state.words}`;
  const cmd = (c, v) => { text.focus(); document.execCommand(c, false, v); changed(); marks(); };
  let menu = null;
  const shut = () => { menu?.remove(); menu = null; };
  const toggles = {};
  const b = (name, face, run) => {
    const n = el('button', { type: 'button', title: name, 'aria-label': name, onclick: () => { shut(); run(); } }, face);
    n.onmousedown = e => e.preventDefault();
    return n;
  };
  const mark = (c, name, face) => (toggles[c] = b(name, face, () => cmd(c)));
  const marks = () => Object.entries(toggles).forEach(([c, n]) => n.classList.toggle('on', document.queryCommandState(c)));
  const drop = (btn, build) => { btn.classList.add('drop'); btn.onclick = () => { const open = menu; shut(); if (!open) btn.parentNode.append(menu = build()); }; return btn; };
  const menuOf = (...kids) => { const m = el('div.menu', {}, kids); m.onmousedown = e => e.preventDefault(); return m; };

  // tables
  const cell = () => { const n = getSelection().anchorNode; const c = (n?.nodeType === 1 ? n : n?.parentElement)?.closest('td'); return text.contains(c) ? c : null; };
  const edit = f => () => { shut(); const c = cell(); if (c) { f(c, c.parentNode, c.closest('table')); changed(); } };
  const blank = () => el('td', {}, el('br'));
  const tableMenu = () => {
    const grid = el('div.pick');
    for (let k = 0; k < 64; k++) {
      const r = k >> 3, c = k & 7;
      grid.append(el('button', {
        type: 'button', title: `${c + 1} × ${r + 1}`,
        onmouseenter: () => [...grid.children].forEach((x, j) => x.classList.toggle('on', (j >> 3) <= r && (j & 7) <= c)),
        onclick: () => { shut(); cmd('insertHTML', '<table><tbody>' + ('<tr>' + '<td><br></td>'.repeat(c + 1) + '</tr>').repeat(r + 1) + '</tbody></table><p><br></p>'); },
      }));
    }
    return menuOf(grid,
      el('button', { onclick: edit((c, tr) => tr.after(el('tr', {}, [...tr.children].map(blank)))) }, 'Insert row below'),
      el('button', { onclick: edit((c, tr, t) => { const n = c.cellIndex; [...t.rows].forEach(r => (r.cells[n] || r.lastChild).after(blank())); }) }, 'Insert column right'),
      el('button', { onclick: edit((c, tr, t) => { tr.remove(); if (!t.rows.length) t.remove(); }) }, 'Delete row'),
      el('button', { onclick: edit((c, tr, t) => { const n = c.cellIndex; [...t.rows].forEach(r => r.cells[n]?.remove()); if (!t.rows[0].cells.length) t.remove(); }) }, 'Delete column'),
      el('button', { onclick: edit((c, tr, t) => t.remove()) }, 'Delete table'));
  };
  const para = el('button.para', { type: 'button', title: 'Paragraph style' }, 'Paragraph'); para.onmousedown = e => e.preventDefault();
  const paraMenu = () => menuOf([['Paragraph', 'p'], ['Heading 1', 'h1'], ['Heading 2', 'h2'], ['Heading 3', 'h3']]
    .map(([n, t]) => el('button', { onclick: () => { shut(); cmd('formatBlock', t); } }, n)));

  const pasteButton = async () => {
    try { const t = await navigator.clipboard.readText(); cmd('insertText', t); }
    catch { await ask('Paste', 'The browser blocked the paste button. Use Ctrl+V (Command+V on a Mac).', 'OK', null); text.focus(); }
  };
  const openFind = () => {
    const q = el('input', { type: 'text', ariaLabel: 'Find' });
    let from = 0;
    const next = () => {
      const nodes = [], w = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
      let s = ''; while (w.nextNode()) { nodes.push([s.length, w.currentNode]); s += w.currentNode.data; }
      const want = q.value.toLowerCase(), hay = s.toLowerCase(); if (!want) return;
      let at = hay.indexOf(want, from); if (at < 0) at = hay.indexOf(want);
      if (at < 0) return;
      from = at + 1;
      const spot = p => { const [o, n] = nodes.filter(([o]) => o <= p).pop(); return [n, p - o]; };
      const r = document.createRange(); r.setStart(...spot(at)); const [n, o] = spot(at + want.length - 1); r.setEnd(n, o + 1);
      text.focus(); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
      r.startContainer.parentElement.scrollIntoView({ block: 'nearest' });
    };
    q.onkeydown = e => { if (e.key === 'Enter') next(); };
    q.oninput = () => { from = 0; };
    openWindow('find', 'Find', el('div.find', {}, q, el('button.btn', { onclick: next }, 'Next')), { w: 380, h: 160, bare: true });
    q.focus();
  };
  const g = (...k) => el('div.grp', {}, k), ic = (c, name, i) => mark(c, name, icon(i));
  const bar = el('div.bar', {},
    el('div.row', {},
      g(b('New', icon('blank'), async () => { if (!text.innerText.trim() || await ask('New', 'Clear everything in this answer?', 'Clear')) { text.focus(); document.execCommand('selectAll'); document.execCommand('delete'); changed(); } })),
      g(b('Cut', icon('cut'), () => cmd('cut')), b('Copy', icon('copy'), () => cmd('copy')), b('Paste', icon('paste'), pasteButton)),
      g(b('Undo', icon('undo'), () => cmd('undo')), b('Redo', icon('redo'), () => cmd('redo'))),
      g(b('Find', icon('find'), openFind)),
      g(mark('bold', 'Bold', el('b', {}, 'B')), mark('italic', 'Italic', el('i', {}, 'I')), mark('underline', 'Underline', el('u', {}, 'U')), mark('strikeThrough', 'Strikethrough', el('s', {}, 'S'))),
      g(mark('subscript', 'Subscript', el('span', {}, 'x', el('sub', {}, '2'))), mark('superscript', 'Superscript', el('span', {}, 'x', el('sup', {}, '2')))),
      g(b('Clear formatting', el('i', {}, el('u', {}, 'T'), el('sub', {}, 'x')), () => cmd('removeFormat')))),
    el('div.row', {},
      g(drop(para, paraMenu)),
      g(drop(b('Table', icon('table'), () => {}), tableMenu)),
      g(ic('justifyLeft', 'Align left', 'left'), ic('justifyCenter', 'Align centre', 'centre'), ic('justifyRight', 'Align right', 'right'), ic('justifyFull', 'Justify', 'justify')),
      g(ic('insertUnorderedList', 'Bullet list', 'bullets'), ic('insertOrderedList', 'Numbered list', 'numbers')),
      g(b('Decrease indent', icon('outdent'), () => cmd('outdent')), b('Increase indent', icon('indent'), () => cmd('indent')))));

  text.oninput = changed;
  text.onfocus = () => document.execCommand('defaultParagraphSeparator', false, 'p');
  text.onkeyup = text.onmouseup = marks;
  text.onmousedown = shut;
  text.onpaste = e => {
    e.preventDefault();
    const html = e.clipboardData.getData('text/html');
    if (html) document.execCommand('insertHTML', false, cleanHtml(html));
    else document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
  };
  text.ondrop = e => e.preventDefault();
  text.onkeydown = e => {
    if (e.key !== 'Tab' || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    const c = cell();
    if (c) {
      const all = [...c.closest('table').querySelectorAll('td')], to = all[all.indexOf(c) + (e.shiftKey ? -1 : 1)];
      if (to) getSelection().collapse(to, 0);
    } else if (document.queryCommandState('insertUnorderedList') || document.queryCommandState('insertOrderedList')) cmd(e.shiftKey ? 'outdent' : 'indent');
    else if (!e.shiftKey) cmd('insertText', '    ');
  };
  return { node: el('div.editor', {}, bar, text, words), text, commit: changed, lock: () => { changed(); text.contentEditable = 'false'; } };
}

/* ---------- exam screens ---------- */

function frame({ status, tools, body, footLeft, previous, next }) {
  app.replaceChildren(el('div.exam', {},
    el('div.head', {}, el('div.title', {}, `Operational Case Study Exam - ${run.candidate}`), el('div.status', {}, status || [])),
    el('div.tools', {}, tools || []), el('div.body', {}, body),
    el('div.foot', {}, el('div.left', {}, footLeft || []), el('div.right', {},
      previous && el('button', { id: 'prev', onclick: previous }, icon('prev'), ' ', key('Previous', 'P')),
      next && el('button', { id: 'next', onclick: next }, key('Next', 'N'), ' ', icon('next'))))));
}
function welcome() {
  const total = run.order.reduce((s, i) => s + paper.tasks[i].minutes, 0);
  frame({
    next: structure,
    body: el('div.scroll.centre', {}, el('h1', {}, 'Operational Case Study Exam'),
      el('p', {}, `Maximum Time Allowed: ${total} minutes`),
      el('p', {}, el('b', {}, `Welcome, ${run.candidate}`)),
      el('p', {}, 'If this is not your name, please let your administrator know.'),
      el('p', {}, el('b', {}, 'Click Next to start the test.'))),
  });
}
function structure() {
  const head = ['Task number', 'Time for task (minutes)', 'Number of tasks', 'Number of sub-task/s', '% time to spend on each sub-task'];
  frame({
    previous: welcome, next: () => startTask(0),
    body: el('div.scroll', {}, el('p', { style: 'font-size:16.5px' }, 'This examination is structured as follows:'),
      el('table.structure', {}, el('tr', {}, head.map(h => el('th', {}, h))),
        paper.tasks.map((t, i) => el('tr', {}, [i + 1, t.minutes, 1, t.weights.length].map(x => el('td', {}, String(x))),
          el('td', {}, t.weights.map((w, k) => el('div', {}, `(${'abcdefgh'[k]}) ${w}%`)))))),
      el('div.structuretext', {},
        el('p', {}, 'The percentage beside each sub-task shows how much of the task time to spend planning and writing that part of your answer. The same figures appear in the text of each question.'),
        run.order.length < paper.tasks.length && el('p', {}, el('b', {}, `This sitting covers task ${run.order.map(i => i + 1).join(' and ')} only.`)),
        el('p', {}, 'Each task is timed separately. The clock for the first task starts when you click Next. You cannot return to a task after you leave it.'))),
  });
}
function startTask(pos) {
  const i = run.order[pos];
  Object.assign(run, { phase: 'task', pos, part: 1, left: paper.tasks[i].minutes * 60 });
  windows.replaceChildren(); modal.replaceChildren();
  showTask(); save(true);
}
function showTask() {
  const i = run.order[run.pos], t = paper.tasks[i];
  deadline = Date.now() + run.left * 1000;
  const ed = editors[i] = makeEditor(i);
  const refs = () => el('div.refs', {},
    t.exhibits?.length > 0 && el('button', { onclick: () => openReference(t) }, icon('book'), ' Reference Material'),
    paper.preseen?.length > 0 && el('button', { onclick: openPreseen }, icon('book'), ' Pre-seen'));
  const question = el('div.scroll', {}, content(t.question, `Task ${i + 1} question (image)`));
  const answer = el('div.answer', {}, el('div.prompt', {}, t.prompt ? content(t.prompt, 'Write your answer in the box below.') : 'Write the answer requested in the box below.'), ed.node);
  const time = el('span', { id: 'time' }), pages = el('span', { id: 'pages' });
  frame({
    status: [el('div', {}, icon('clock'), ' Time Remaining ', time), el('div', {}, icon('pages'), ' ', pages)],
    tools: [el('button', { id: 'scratch', onclick: openScratch }, icon('pad'), ' ', key('Scratch Pad', 'd')),
      el('button', { onclick: openCalculator }, icon('calc'), ' Calculator')],
    footLeft: el('button', { onclick: openTables }, icon('help'), ' Tables and Formulae'),
    body: [refs(), question, answer],
    previous: () => part(1),
    next: () => run.part === 1 ? part(2) : leaveTask(),
  });
  const part = n => {
    run.part = n;
    question.hidden = n === 2; answer.hidden = n === 1; $('#prev').hidden = n === 1;
    pages.textContent = `${n} of 2`;
    if (n === 2) { ed.text.focus(); $('.menu')?.remove(); }
  };
  part(run.part);
  clearInterval(ticker); ticker = setInterval(tick, 250); tick();
}
let shownAt = -1;
function tick() {
  if (run?.phase !== 'task') return clearInterval(ticker);
  const i = run.order[run.pos], t = run.tasks[i];
  run.left = Math.max(0, (deadline - Date.now()) / 1000);
  t.used = t.minutes * 60 - run.left;
  const s = Math.ceil(run.left);
  $('#time').textContent = mmss(s);
  if (s !== shownAt) { shownAt = s; save(); }
  if (run.left <= 0) { t.timedOut = true; endTask(); }
}
async function leaveTask() {
  const last = run.pos === run.order.length - 1, pos = run.pos;
  const yes = await ask(last ? 'Finish the exam' : 'Leave this task',
    `You have ${mmss(Math.ceil(run.left))} left on this task. You will not be able to come back to it.`,
    last ? 'Finish' : 'Go to next task', 'Stay on this task');
  if (yes && run.phase === 'task' && run.pos === pos) endTask();
}
function endTask() {
  editors[run.order[run.pos]].lock();
  if (run.pos + 1 < run.order.length) return startTask(run.pos + 1);
  clearInterval(ticker);
  run.phase = 'end'; run.finished = new Date().toISOString();
  windows.replaceChildren(); modal.replaceChildren();
  const saved = save(true);
  frame({
    footLeft: el('button', { id: 'endexam', onclick: async () => { await saved; if (document.fullscreenElement) document.exitFullscreen(); results(run); } }, icon('exit'), ' ', key('End Exam', 'E')),
    body: el('div.scroll.centre', {}, el('h1', {}, 'Thank you for completing the Operational Case Study Exam.'),
      el('p', {}, 'Your answers have been recorded.'),
      el('p', {}, el('b', {}, 'Please click the End Exam (E) button to see your answers and the marking material.'))),
  });
}

/* ---------- outside the exam: launch and results ---------- */

const when = s => new Date(s).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

async function launch() {
  run = null; editors = {}; windows.replaceChildren();
  const get = u => fetch(u).then(r => r.json());
  let attempts;
  try { [papers, attempts] = await Promise.all([get('api/papers'), get('api/attempts')]); }
  catch {
    return app.replaceChildren(el('div.plain', {}, el('div.sheet', {}, el('h1', {}, 'OCS exam simulator'),
      el('p', {}, 'The local server is not running. Start it with: python3 server.py --open'))));
  }
  papers.reverse(); // newest first
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  const canResume = saved && papers.some(p => p.id === saved.paper);
  const wanted = new URLSearchParams(location.search).get('paper');
  const name = el('input', { type: 'text', value: localStorage.getItem('ocs-name') || '', maxLength: 60, required: true, autocomplete: 'off' });
  const pick = el('select', {}, papers.map(p => el('option', { value: p.id, selected: p.id === wanted }, p.title + (p.company ? ` (${p.company})` : ''))));
  const part = el('select');
  const options = () => {
    const n = papers.find(p => p.id === pick.value)?.tasks.length || 0;
    const all = [...Array(n).keys()], sets = [['Full exam', all]];
    if (n === 4) sets.push(['Tasks 1 and 2', [0, 1]], ['Tasks 3 and 4', [2, 3]]);
    if (n > 1) all.forEach(i => sets.push([`Task ${i + 1} only`, [i]]));
    part.replaceChildren(...sets.map(([label, v]) => el('option', { value: v.join() }, label)));
  };
  pick.onchange = options; options();
  const begin = e => {
    e.preventDefault();
    paper = papers.find(p => p.id === pick.value);
    localStorage.setItem('ocs-name', name.value.trim());
    const now = new Date(), order = part.value.split(',').map(Number);
    run = {
      id: `${now.toISOString().slice(0, 19).replace(/[:T]/g, '-')}_${paper.id}`, paper: paper.id, title: paper.title,
      candidate: name.value.trim() || 'Candidate Name', started: now.toISOString(), finished: null, interruptions: 0,
      order, pos: 0, part: 1, left: 0, phase: 'welcome', scratch: '',
      tasks: Object.fromEntries(order.map(i => [i, { html: '', words: 0, used: 0, timedOut: false, minutes: paper.tasks[i].minutes, weights: paper.tasks[i].weights }])),
    };
    document.documentElement.requestFullscreen?.().catch(() => {});
    welcome();
  };
  const resume = () => {
    run = saved; run.interruptions++;
    paper = papers.find(p => p.id === run.paper);
    document.documentElement.requestFullscreen?.().catch(() => {});
    showTask(); save(true);
  };
  app.replaceChildren(el('div.plain', {}, el('div.sheet', {},
    el('h1', {}, 'OCS exam simulator'),
    el('p.muted', {}, 'Unofficial practice tool. Not affiliated with CIMA, AICPA or Pearson VUE.'),
    canResume && el('div.notice', {},
      `You have an unfinished sitting: ${saved.title}, task ${saved.order[saved.pos] + 1}, ${mmss(Math.ceil(saved.left))} left. Beginning a new exam ends it.`,
      el('div', {}, el('button.btn', { id: 'resume', onclick: resume }, 'Resume'))),
    papers.length
      ? el('form.form', { onsubmit: begin }, el('label', {}, 'Candidate name', name), el('label', {}, 'Paper', pick), el('label', {}, 'Sitting', part), el('button.btn', { id: 'begin' }, 'Begin'))
      : el('div.notice', {}, 'No papers are loaded yet. Ask your AI agent, for example: “Read SKILL.md and load the May 2026 variant 3 paper.”'),
    attempts.length > 0 && [el('h2', {}, 'Past sittings'),
      el('table.list', {}, el('tr', {}, ['Started', 'Paper', 'Tasks', 'Words', 'Marked'].map(h => el('th', {}, h))),
        attempts.reverse().map(a => el('tr', {},
          el('td', {}, el('button.linkish', { onclick: () => results(a) }, when(a.started))),
          el('td', {}, a.title + (a.finished ? '' : ' (not finished)')), el('td', {}, a.order.map(i => i + 1).join(', ')),
          el('td', {}, String(a.order.reduce((s, i) => s + a.tasks[i].words, 0))), el('td', {}, a.feedback ? 'Yes' : 'No'))))])));
}

function results(a) {
  const p = papers.find(x => x.id === a.paper), r = p?.review;
  const link = (range, label) => range && el('li', {}, el('a', { href: `papers/${p.id}/${r.pdf}#page=${range[0]}`, target: '_blank', rel: 'noopener' }, label), ` (pages ${range[0]} to ${range[1]})`);
  const doc = html => { const d = el('div.doc'); d.innerHTML = cleanHtml(html) || '<p>(no answer)</p>'; return d; };
  app.replaceChildren(el('div.plain', {}, el('div.sheet', {},
    el('h1', {}, a.title),
    el('p.muted', {}, `${a.candidate}, ${when(a.started)}. ${a.finished ? '' : 'Not finished. '}Interruptions: ${a.interruptions}.`),
    a === run && saveFailed && el('div.notice', {}, 'The answers could not be saved to the attempts folder because the local server did not reply. Keep this page open, restart the server, then click Save.',
      el('div', {}, el('button.btn', { onclick: async () => { await save(true); results(a); } }, 'Save'))),
    el('table.list', {}, el('tr', {}, ['Task', 'Time used', 'Words', 'Suggested minutes per sub-task'].map(h => el('th', {}, h))),
      a.order.map(i => { const t = a.tasks[i]; return el('tr', {}, el('td', {}, String(i + 1)), el('td', {}, `${mmss(t.used)} of ${mmss(t.minutes * 60)}${t.timedOut ? ', time ran out' : ''}`), el('td', {}, String(t.words)), el('td', {}, t.weights.map((w, k) => `(${'abcdefgh'[k]}) ${Math.round(w * t.minutes / 100)}`).join('  '))); })),
    el('p.muted', {}, `Saved in attempts/${a.id}/answers.md. To have it marked, ask your AI agent: “Read SKILL.md and mark my latest attempt.”`),
    a.feedback && [el('h2', {}, 'Feedback'), el('div.doc.feedback', {}, a.feedback)],
    r?.pdf && a.finished && [el('h2', {}, 'Compare with CIMA’s material'), el('ul', {}, link(r.answers, 'Suggested answers'), link(r.marking, 'Marking guidance'), link(r.examiner, 'Examiner’s report'))],
    r?.html && a.finished && [el('h2', {}, 'Suggested answers'), content({ html: r.html })],
    a.order.map(i => [el('h2', {}, `Task ${i + 1}: your answer`), doc(a.tasks[i].html)]),
    a.scratch && [el('h2', {}, 'Scratch pad'), el('div.doc.feedback', {}, a.scratch)],
    el('p', {}, el('button.btn', { id: 'home', onclick: launch }, 'Back to start')))));
  $('.plain').scrollTop = 0;
}

/* ---------- shortcuts and leaving the page ---------- */

addEventListener('keydown', e => {
  if (!e.altKey || e.ctrlKey || e.metaKey) return;
  const hit = { KeyN: '#next', KeyP: '#prev:not([hidden])', KeyD: '#scratch', KeyE: '#endexam', KeyC: '.win:last-child .wfoot button' }[e.code];
  if (!hit || !run) return;
  e.preventDefault();
  if (!modal.children.length) $(hit)?.click();
});
addEventListener('beforeunload', e => { if (run?.phase === 'task') { tick(); e.preventDefault(); } });
addEventListener('pagehide', () => { if (run?.phase === 'task') save(); });

launch();
