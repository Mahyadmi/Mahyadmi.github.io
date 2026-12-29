// ===== Mahyad Mirzabagheri — Portfolio v2 interactions =====
{
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover:hover) and (pointer:fine)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

$('#year').textContent = new Date().getFullYear();

/* ---------- hero name: letter-by-letter rise ---------- */
const name = $('.name');
name.setAttribute('aria-label', name.textContent.trim());
let li = 0;
$$('.w', name).forEach(w => {
  const t = w.textContent;
  w.setAttribute('aria-hidden', 'true');
  w.innerHTML = '<span class="clip">' + [...t].map(c => `<span class="ch" style="--i:${li++}">${c}</span>`).join('') + '</span>';
});

/* ---------- split headings into words ---------- */
$$('.split').forEach(h => {
  const words = h.textContent.trim().split(/\s+/);
  h.setAttribute('aria-label', h.textContent.trim());
  h.innerHTML = words.map((w, i) => `<span class="wd" aria-hidden="true"><span style="--i:${i}">${w}</span></span>`).join(' ');
});

/* ---------- reveal on scroll ---------- */
$$('.stats, .bento, .skills-grid, .cases, .sites, .minis, .edu, .hero-copy, .c-links').forEach(g => {
  $$('.rv', g).forEach((el, i) => el.style.setProperty('--d', `${Math.min(i, 8) * 0.08}s`));
});
$$('.bars li').forEach((li, i) => li.querySelector('i').style.setProperty('--bd', `${0.2 + i * 0.08}s`));
const io = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  e.target.classList.add('in');
  if (e.target.matches('.stat')) countUp(e.target);
  io.unobserve(e.target);
}), { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
$$('.rv').forEach(el => io.observe(el));

/* ---------- count-up ---------- */
function countUp(el) {
  const b = el.querySelector('[data-count]');
  if (!b || reduce) return;
  const end = +b.dataset.count, suf = b.dataset.suffix || '', t0 = performance.now(), dur = 1600;
  (function tick(t) {
    const p = clamp((t - t0) / dur, 0, 1), e = 1 - Math.pow(1 - p, 4);
    b.textContent = Math.round(end * e) + suf;
    if (p < 1) requestAnimationFrame(tick);
  })(t0);
}

/* ---------- rotating role ---------- */
const roles = ['IT Support', 'Networking', 'Microsoft 365', 'Python & C#', 'Cloud & DevOps (AWS)', 'Web Development'];
const typed = $('#typed');
if (!reduce) {
  let r = 0;
  setInterval(() => {
    typed.classList.add('out');
    setTimeout(() => {
      r = (r + 1) % roles.length;
      typed.textContent = roles[r];
      typed.classList.remove('out'); typed.classList.add('pre');
      requestAnimationFrame(() => requestAnimationFrame(() => typed.classList.remove('pre')));
    }, 380);
  }, 2400);
}

/* ---------- nav: progress, hide on scroll, active pill ---------- */
const nav = $('#nav'), progress = $('.progress'), pill = $('.pill');
const sections = $$('main section[id]');
const links = $$('.links a');
let lastY = scrollY, current = '';
function movePill(a) {
  if (!a) { pill.style.opacity = 0; return; }
  const r = a.getBoundingClientRect(), p = a.closest('nav').getBoundingClientRect();
  pill.style.width = r.width + 'px';
  pill.style.transform = `translateX(${r.left - p.left}px)`;
  pill.style.opacity = 1;
}
links.forEach(a => {
  a.addEventListener('mouseenter', () => movePill(a));
  a.addEventListener('mouseleave', () => movePill(links.find(l => l.classList.contains('active'))));
});

/* ---------- timeline + stacking cards ---------- */
const tl = $('.timeline'), tlFill = $('.t-line i');
const cards = $$('.feature');
const stackOn = () => innerWidth > 900 && innerHeight > 760 && !reduce;

function onScroll() {
  const y = scrollY, h = document.documentElement.scrollHeight - innerHeight;
  progress.style.transform = `scaleX(${h > 0 ? y / h : 0})`;
  nav.classList.toggle('scrolled', y > 20);
  if (!$('.drawer').classList.contains('open')) nav.classList.toggle('hide', y > lastY && y > 500);
  lastY = y;

  let cur = '';
  sections.forEach(s => { if (y >= s.offsetTop - 200) cur = s.id; });
  if (cur !== current) {
    current = cur;
    links.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + cur));
    movePill(links.find(l => l.classList.contains('active')));
  }

  const r = tl.getBoundingClientRect();
  tlFill.style.setProperty('--p', clamp((innerHeight * 0.6 - r.top) / r.height, 0, 1));

  if (stackOn()) {
    cards.forEach((c, i) => {
      const next = cards[i + 1];
      if (!next) { c.style.transform = ''; c.style.filter = ''; return; }
      const d = next.getBoundingClientRect().top - c.getBoundingClientRect().top;
      const p = clamp(1 - d / c.offsetHeight, 0, 1);
      c.style.transform = `scale(${1 - p * 0.06})`;
      c.style.filter = `brightness(${1 - p * 0.18})`;
    });
  }
}
addEventListener('scroll', () => requestAnimationFrame(onScroll), { passive: true });
addEventListener('resize', onScroll);
onScroll();

/* ---------- mobile drawer ---------- */
const menuBtn = $('.menu-btn'), drawer = $('.drawer');
function setDrawer(open) {
  menuBtn.setAttribute('aria-expanded', open);
  menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  if (open) { drawer.hidden = false; requestAnimationFrame(() => drawer.classList.add('open')); }
  else { drawer.classList.remove('open'); setTimeout(() => { if (!drawer.classList.contains('open')) drawer.hidden = true; }, 700); }
  document.body.style.overflow = open ? 'hidden' : '';
}
menuBtn.addEventListener('click', () => setDrawer(menuBtn.getAttribute('aria-expanded') !== 'true'));
$$('a', drawer).forEach((a, i) => { a.style.transitionDelay = `${0.15 + i * 0.05}s`; a.addEventListener('click', () => setDrawer(false)); });
addEventListener('keydown', e => { if (e.key === 'Escape') { setDrawer(false); dd.classList.remove('open'); } });

/* ---------- CV dropdown ---------- */
const dd = $('.dropdown'), ddBtn = $('button', dd);
ddBtn.addEventListener('click', e => {
  e.stopPropagation();
  ddBtn.setAttribute('aria-expanded', dd.classList.toggle('open'));
});
document.addEventListener('click', () => { dd.classList.remove('open'); ddBtn.setAttribute('aria-expanded', false); });

/* ---------- skill tabs with sliding indicator ---------- */
const tabs = $$('.tab'), ind = $('.tab-ind');
function moveInd(t) {
  ind.style.width = t.offsetWidth + 'px';
  ind.style.height = t.offsetHeight + 'px';
  ind.style.transform = `translate(${t.offsetLeft}px,${t.offsetTop}px)`;
}
tabs.forEach(t => t.addEventListener('click', () => {
  tabs.forEach(x => { x.classList.toggle('active', x === t); x.setAttribute('aria-selected', x === t); });
  moveInd(t);
  const cat = t.dataset.tab;
  $$('.skill').forEach((c, i) => {
    const show = cat === 'all' || c.dataset.cat === cat;
    c.classList.toggle('hide', !show);
    c.classList.add('in');
    if (show && !reduce) { c.classList.remove('pop'); void c.offsetWidth; c.style.animationDelay = `${i * 0.03}s`; c.classList.add('pop'); }
  });
}));
const placeInd = () => moveInd($('.tab.active'));
addEventListener('resize', placeInd);
document.fonts && document.fonts.ready.then(placeInd);
placeInd();

/* ---------- spotlight on skill cards ---------- */
$$('.skill').forEach(c => c.addEventListener('pointermove', e => {
  const r = c.getBoundingClientRect();
  c.style.setProperty('--mx', `${e.clientX - r.left}px`);
  c.style.setProperty('--my', `${e.clientY - r.top}px`);
}));

/* ---------- magnetic buttons ---------- */
if (fine && !reduce) $$('.mag').forEach(b => {
  b.addEventListener('pointermove', e => {
    const r = b.getBoundingClientRect();
    const x = (e.clientX - r.left - r.width / 2) * 0.22, y = (e.clientY - r.top - r.height / 2) * 0.3;
    b.style.transform = `translate(${x}px,${y}px)`;
  });
  b.addEventListener('pointerleave', () => {
    b.style.transition = 'transform .6s cubic-bezier(.2,.75,.15,1)';
    b.style.transform = '';
    setTimeout(() => b.style.transition = '', 600);
  });
});

/* ---------- currently learning (live from the study sites) ---------- */
(() => {
  const cards = $$('.learn-card');
  if (!cards.length) return;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const fillRing = (ring, p) => new IntersectionObserver(([e], o) => { if (e.isIntersecting) { ring.style.setProperty('--p', p.toFixed(3)); o.disconnect(); } }).observe(ring);
  cards.forEach(async card => {
    try {
      const r = await fetch(`/${card.dataset.repo}/curriculum.json`, { cache: 'no-cache' });
      if (!r.ok) throw 0;
      const cur = await r.json();
      const weeks = cur.weeks.length;
      const bars = $('.lc-weeks', card);
      if (bars.children.length !== weeks) { bars.style.gridTemplateColumns = `repeat(${weeks},1fr)`; bars.innerHTML = '<i></i>'.repeat(weeks); }
      const ring = $('.lc-ring', card);
      if (cur.start && Array.isArray(cur.lessons)) {
        // dated plan: show where I am today
        const start = new Date(cur.start + 'T00:00:00');
        const total = cur.lessons.length;
        const byDate = clamp(Math.floor((today - start) / 864e5) + 1, 1, total);
        const pub = cur.lessons.filter(l => l.published && l.day <= byDate);
        const latest = pub[pub.length - 1] || cur.lessons.find(l => l.published);
        if (!latest) return;
        const wk = latest.week, theme = (cur.weeks.find(w => w.week === wk) || {}).theme;
        $('.lc-wk', card).innerHTML = `Wk <b>${wk}</b>/${weeks}`;
        $('.lc-wk', card).setAttribute('aria-label', `Week ${wk} of ${weeks}`);
        if (theme) $('.lc-theme', card).textContent = theme;
        $('.lc-lesson', card).textContent = `Day ${latest.day}: ${latest.title}`;
        $$('.lc-weeks i', card).forEach((b, i) => { b.classList.toggle('on', i + 1 < wk); b.classList.toggle('cur', i + 1 === wk); });
        fillRing(ring, latest.day / total);
      } else {
        // course plan with no progress recorded: show its length and where it goes
        const name = w => w.title || w.theme || '';
        const lessons = Array.isArray(cur.lessons) ? cur.lessons.length : 0;
        $('.lc-wk', card).innerHTML = `<b>${weeks}</b> wks`;
        $('.lc-wk', card).setAttribute('aria-label', `${weeks}-week course`);
        $('.lc-now small', card).textContent = lessons ? `${weeks} weeks · ${lessons} lessons` : `${weeks}-week course`;
        $('.lc-lesson', card).textContent = `From ${name(cur.weeks[0])} to ${name(cur.weeks[weeks - 1])}`;
        // no start date yet, so the ring and week bars stay empty
      }
    } catch { /* keep the static text */ }
  });
})();

/* ---------- learning slider ---------- */
(() => {
  const track = $('#learnTrack');
  if (!track) return;
  const every = $$('.learn-card', track), core = every.filter(c => !c.classList.contains('more'));
  const slider = track.closest('.learn-slider'), allBtn = $('.learn-all');
  let cards = core; // the IT support courses first; "See all" switches to every course
  const prev = $('.ls-prev'), next = $('.ls-next'), count = $('.learn-count'), thumb = $('.learn-bar i');
  const gap = () => parseFloat(getComputedStyle(track).columnGap) || 18;
  const step = () => cards[0].getBoundingClientRect().width + gap();
  const perView = () => Math.max(1, Math.floor((track.clientWidth + gap()) / step() + 0.05));
  let raf = 0;
  const update = () => {
    raf = 0;
    const max = track.scrollWidth - track.clientWidth;
    const first = Math.min(cards.length - 1, Math.round(track.scrollLeft / step()));
    const pv = perView();
    const last = Math.min(first + pv, cards.length);
    const label = cards === core && track.scrollWidth <= track.clientWidth + 2
      ? `<b>${core.length}</b> core courses for IT support`
      : `<b>${pv > 1 ? `${first + 1}–${last}` : first + 1}</b> of ${cards.length} ${cards === core ? 'core courses' : 'courses'}`;
    if (count.innerHTML !== label) count.innerHTML = label;
    prev.disabled = track.scrollLeft <= 2;
    next.disabled = track.scrollLeft >= max - 2;
    const frac = Math.min(1, track.clientWidth / track.scrollWidth);
    thumb.style.width = `${frac * 100}%`;
    thumb.style.transform = `translateX(${max > 0 ? (track.scrollLeft / max) * (1 / frac - 1) * 100 : 0}%)`;
  };
  allBtn.addEventListener('click', () => {
    const all = slider.classList.toggle('all');
    cards = all ? every : core;
    allBtn.setAttribute('aria-expanded', all);
    allBtn.textContent = all ? 'Show core courses only' : `See all ${every.length} courses`;
    track.scrollTo({ left: 0, behavior: 'instant' });
    update();
  });
  const queue = () => { if (!raf) raf = requestAnimationFrame(update); };
  const go = dir => track.scrollBy({ left: dir * step() * perView(), behavior: reduce ? 'auto' : 'smooth' });
  prev.addEventListener('click', () => go(-1));
  next.addEventListener('click', () => go(1));
  track.addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  track.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
  });
  // drag to scroll with a mouse (touch already swipes natively)
  let down = false, moved = false, sx = 0, sl = 0;
  track.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    down = true; moved = false; sx = e.clientX; sl = track.scrollLeft;
  });
  addEventListener('pointermove', e => {
    if (!down) return;
    const dx = e.clientX - sx;
    if (!moved && Math.abs(dx) > 6) { moved = true; track.classList.add('drag'); }
    if (moved) track.scrollLeft = sl - dx;
  });
  addEventListener('pointerup', () => {
    if (!down) return;
    down = false;
    if (moved) {
      track.classList.remove('drag');
      // settle on the nearest card
      const s = step();
      track.scrollTo({ left: Math.round(track.scrollLeft / s) * s, behavior: reduce ? 'auto' : 'smooth' });
    }
  });
  track.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  track.addEventListener('dragstart', e => e.preventDefault());
  // reveal every card together once the slider is on screen, so the next card peeks in
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { every.forEach(c => c.classList.add('in')); o.disconnect(); } }, { threshold: 0.15 }).observe(track);
  update();
})();

/* ---------- visitor stats (GoatCounter) ---------- */
const GC_CODE = 'mahyad'; // e.g. 'mahyad' for mahyad.goatcounter.com
const track = (name, title) => { try { window.goatcounter && goatcounter.count && goatcounter.count({ path: name, title: title || name, event: true }); } catch {} };
if (GC_CODE && location.hostname === 'mahyad.uk') {
  const g = document.createElement('script');
  g.async = true; g.src = 'https://gc.zgo.at/count.js'; g.dataset.goatcounter = `https://${GC_CODE}.goatcounter.com/count`;
  document.head.append(g);
}
document.addEventListener('click', e => {
  const a = e.target.closest('a[href]'); if (!a) return;
  const h = a.href;
  if (/CV_IT_Specialist\.pdf/.test(h)) track('cv-download-it', 'Downloaded IT Specialist CV');
  else if (/CV_Software_Web_Developer\.pdf/.test(h)) track('cv-download-software', 'Downloaded Software / Web CV');
  else if (/CV_WordPress_Developer\.pdf/.test(h)) track('cv-download-wordpress', 'Downloaded WordPress Developer CV');
  else if (/CV_DotNet_Developer\.pdf/.test(h)) track('cv-download-dotnet', 'Downloaded .NET Developer CV');
  else if (/linkedin\.com/.test(h)) track('click-linkedin', 'Clicked LinkedIn');
  else if (/github\.com/.test(h)) track('click-github', 'Clicked GitHub');
  else if (/^mailto:/.test(h)) track('click-email', 'Clicked email');
  else if (/-learning\//.test(h)) track('click-learning', 'Opened a study site');
});

/* ---------- quick search / command palette (Ctrl+K) ---------- */
(() => {
  const dlg = $('#cmdk'), inp = $('#cmdkInput'), list = $('#cmdkList'), openBtn = $('#cmdkBtn');
  if (!dlg) return;
  if (/Mac|iPhone|iPad/.test(navigator.platform)) $$('.kmod').forEach(k => k.textContent = '⌘');
  const go = id => () => { const el = document.getElementById(id); el && el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); };
  const open = url => () => window.open(url, '_blank', 'noopener');
  const items = [
    { g: 'Go to', t: 'About', i: '👋', k: 'who bio', run: go('about') },
    { g: 'Go to', t: 'Skills', i: '🧰', k: 'tools stack tech', run: go('skills') },
    { g: 'Go to', t: 'Experience', i: '💼', k: 'jobs work history career', run: go('experience') },
    { g: 'Go to', t: 'Projects', i: '🚀', k: 'portfolio code apps websites', run: go('projects') },
    { g: 'Go to', t: 'Education', i: '🎓', k: 'msc degree university papers certificates', run: go('education') },
    { g: 'Go to', t: 'Currently learning', i: '📚', k: 'study lessons courses', run: go('learning') },
    { g: 'Go to', t: 'Terminal', i: '⌨️', k: 'command line shell', run: () => { go('terminal')(); setTimeout(() => $('#termInput') && $('#termInput').focus({ preventScroll: true }), 600); } },
    { g: 'Go to', t: 'Contact form', i: '✉️', k: 'message hire', run: () => { go('contact')(); setTimeout(() => $('#cf-name') && $('#cf-name').focus({ preventScroll: true }), 700); } },
    { g: 'Go to', t: 'IT support page', i: '🛠️', k: 'helpdesk 1st 2nd line recruiter hire', run: () => { location.href = '/it-support/'; } },
    { g: 'Actions', t: 'Download IT Specialist CV', i: '📄', s: 'PDF', k: 'resume support', run: () => { track('cv-download-it', 'Downloaded IT Specialist CV'); open('assets/Mahyad_Mirzabagheri_CV_IT_Specialist.pdf')(); } },
    { g: 'Actions', t: 'Download Software / Web CV', i: '📄', s: 'PDF', k: 'resume developer engineer', run: () => { track('cv-download-software', 'Downloaded Software / Web CV'); open('assets/Mahyad_Mirzabagheri_CV_Software_Web_Developer.pdf')(); } },
    { g: 'Actions', t: 'Download WordPress Developer CV', i: '📄', s: 'PDF', k: 'resume woocommerce php', run: () => { track('cv-download-wordpress', 'Downloaded WordPress Developer CV'); open('assets/Mahyad_Mirzabagheri_CV_WordPress_Developer.pdf')(); } },
    { g: 'Actions', t: 'Download .NET Developer CV', i: '📄', s: 'PDF', k: 'resume dotnet c# csharp', run: () => { track('cv-download-dotnet', 'Downloaded .NET Developer CV'); open('assets/Mahyad_Mirzabagheri_CV_DotNet_Developer.pdf')(); } },
    { g: 'Actions', t: 'Copy email address', i: '📋', s: 'me@mahyad.uk', k: 'mail contact', run: async () => { try { await navigator.clipboard.writeText('me@mahyad.uk'); showToast('Email copied to clipboard'); } catch { showToast('me@mahyad.uk'); } } },
    { g: 'Actions', t: 'Send an email', i: '📨', s: 'me@mahyad.uk', k: 'mail contact', run: () => { track('click-email', 'Clicked email'); location.href = 'mailto:me@mahyad.uk'; } },
    { g: 'Actions', t: 'Switch light / dark mode', i: '🌓', k: 'theme dark light colour', run: () => $('#themeBtn') && $('#themeBtn').click() },
    { g: 'Links', t: 'LinkedIn profile', i: 'in', s: 'linkedin.com', k: 'social', run: () => { track('click-linkedin', 'Clicked LinkedIn'); open('https://www.linkedin.com/in/mahyad-mirzabagheri')(); } },
    { g: 'Links', t: 'GitHub profile', i: '⌥', s: 'github.com/Mahyadmi', k: 'code repos', run: () => { track('click-github', 'Clicked GitHub'); open('https://github.com/Mahyadmi')(); } },
    { g: 'Links', t: 'IT Support study site', i: '🖥️', k: 'learning lessons', run: open('https://mahyad.uk/it-support-learning/') },
    { g: 'Links', t: 'Software Engineering study site', i: '🧩', k: 'learning lessons', run: open('https://mahyad.uk/software-engineering-learning/') },
    { g: 'Links', t: 'Web Design study site', i: '🎨', k: 'learning lessons wordpress', run: open('https://mahyad.uk/web-design-learning/') },
    { g: 'Links', t: 'Cloud Computing course', i: '☁️', k: 'learning lessons study aws azure google cloud', run: open('https://mahyad.uk/cloud-learning/') },
    { g: 'Links', t: 'DevOps & Platform Engineering course', i: '⚙️', k: 'learning lessons study docker kubernetes ci cd terraform', run: open('https://mahyad.uk/devops-learning/') },
    { g: 'Links', t: 'Windows Server 2025 course', i: '🗃️', k: 'learning lessons study active directory dns dhcp group policy hyper-v', run: open('https://mahyad.uk/windows-server-learning/') },
    { g: 'Links', t: 'Linux & System Administration course', i: '🐧', k: 'learning lessons study bash shell sysadmin', run: open('https://mahyad.uk/linux-learning/') },
    { g: 'Links', t: 'Cyber Security course', i: '🛡️', k: 'learning lessons study security soc incident', run: open('https://mahyad.uk/cyber-security-learning/') },
    { g: 'Links', t: 'Networking course', i: '🌐', k: 'learning lessons study subnet routing dns vlan', run: open('https://mahyad.uk/networking-learning/') },
    { g: 'Links', t: 'AI & Machine Learning course', i: '🤖', k: 'learning lessons study ai ml rag models', run: open('https://mahyad.uk/ai-ml-learning/') },
    { g: 'Links', t: 'Data Engineering course', i: '🏗️', k: 'learning lessons study spark databricks pipelines', run: open('https://mahyad.uk/data-engineering-learning/') },
    { g: 'Links', t: 'Microsoft 365 Administration course', i: '📧', k: 'learning lessons study m365 entra exchange intune teams', run: open('https://mahyad.uk/microsoft-365-learning/') },
    { g: 'Links', t: 'Software Testing & QA course', i: '🧪', k: 'learning lessons study testing playwright selenium qa', run: open('https://mahyad.uk/software-testing-learning/') },
    { g: 'Links', t: 'System Design course', i: '🏛️', k: 'learning lessons study architecture scalability', run: open('https://mahyad.uk/system-design-learning/') },
    { g: 'Links', t: 'Database Engineering course', i: '🗄️', k: 'learning lessons study sql postgresql mongodb redis', run: open('https://mahyad.uk/database-engineering-learning/') },
    { g: 'Links', t: 'Business Analysis course', i: '📋', k: 'learning lessons study ba requirements bpmn jira', run: open('https://mahyad.uk/system-design-learning/collection/business-analysis-learning/') },
    { g: 'Links', t: 'IT Project Management course', i: '📅', k: 'learning lessons study prince2 scrum itil', run: open('https://mahyad.uk/system-design-learning/collection/it-project-management-learning/') },
    { g: 'Links', t: 'Data Analysis course', i: '📊', k: 'learning lessons study excel power bi tableau pandas', run: open('https://mahyad.uk/system-design-learning/collection/data-analysis-learning/') },
    { g: 'Links', t: 'Technical English course', i: '💬', k: 'learning lessons study english communication writing', run: open('https://mahyad.uk/system-design-learning/collection/technical-english-learning/') },
  ];
  let shown = [], sel = 0, lastFocus = null;
  const esc = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hi = (t, q) => { if (!q) return esc(t); const i = t.toLowerCase().indexOf(q); return i < 0 ? esc(t) : esc(t.slice(0, i)) + '<mark>' + esc(t.slice(i, i + q.length)) + '</mark>' + esc(t.slice(i + q.length)); };
  const score = (it, q) => { if (!q) return 1; const t = it.t.toLowerCase(), k = (it.k || '') + ' ' + it.g.toLowerCase(); if (t.startsWith(q)) return 4; if (t.includes(q)) return 3; if (k.includes(q)) return 2; let j = 0; for (const c of t) if (c === q[j]) j++; return j === q.length ? 1 : 0; };
  function render() {
    const q = inp.value.trim().toLowerCase();
    shown = items.map(it => [it, score(it, q)]).filter(x => x[1] > 0).sort((a, b) => q ? b[1] - a[1] : 0).map(x => x[0]);
    if (!shown.length) { list.innerHTML = `<li class="cmdk-empty">No results for “${esc(inp.value)}”</li>`; return; }
    sel = Math.min(sel, shown.length - 1);
    let html = '', g = '';
    shown.forEach((it, n) => {
      if (!q && it.g !== g) { g = it.g; html += `<li class="cmdk-group" role="presentation">${g}</li>`; }
      html += `<li class="cmdk-item" role="option" id="ck${n}" data-n="${n}" aria-selected="${n === sel}"><span class="ci" aria-hidden="true">${it.i}</span><span class="ct">${hi(it.t, q)}</span>${it.s ? `<small>${esc(it.s)}</small>` : ''}</li>`;
    });
    list.innerHTML = html;
    inp.setAttribute('aria-activedescendant', 'ck' + sel);
  }
  function move(d) { if (!shown.length) return; sel = (sel + d + shown.length) % shown.length; $$('.cmdk-item', list).forEach(el => el.setAttribute('aria-selected', +el.dataset.n === sel)); const cur = $(`#ck${sel}`); cur && cur.scrollIntoView({ block: 'nearest' }); inp.setAttribute('aria-activedescendant', 'ck' + sel); }
  function show() { if (dlg.open) return; lastFocus = document.activeElement; inp.value = ''; sel = 0; render(); dlg.showModal(); inp.focus(); track('open-quick-search', 'Opened quick search'); }
  function hide() { if (dlg.open) dlg.close(); }
  function choose(n) { const it = shown[n]; if (!it) return; hide(); setTimeout(it.run, 60); }
  dlg.addEventListener('close', () => { lastFocus && lastFocus.focus && lastFocus.focus({ preventScroll: true }); });
  openBtn.addEventListener('click', show);
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); dlg.open ? hide() : show(); }
    else if (e.key === '/' && !dlg.open && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); show(); }
  });
  inp.addEventListener('input', () => { sel = 0; render(); });
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(sel); }
  });
  list.addEventListener('click', e => { const li = e.target.closest('.cmdk-item'); if (li) choose(+li.dataset.n); });
  list.addEventListener('mousemove', e => { const li = e.target.closest('.cmdk-item'); if (li && +li.dataset.n !== sel) { sel = +li.dataset.n; move(0); } });
  dlg.addEventListener('click', e => { if (e.target === dlg) hide(); });
})();

/* ---------- toast ---------- */
const toast = $('.toast');
const showToast = msg => { toast.textContent = msg; toast.classList.add('show'); setTimeout(() => toast.classList.remove('show'), 2600); };

/* ---------- contact form (Web3Forms + hCaptcha) ---------- */
const cform = $('#contactForm');
let hcId = null;
window.hcLoaded = () => {
  const box = $('.h-captcha', cform);
  hcId = hcaptcha.render(box, { sitekey: box.dataset.sitekey, theme: 'dark', callback: () => cform.classList.remove('need-captcha') });
};
// load hCaptcha only when the contact form is near the screen (keeps it off the initial load)
let hcAdded = false;
const loadHc = () => {
  if (hcAdded) return; hcAdded = true;
  const sc = document.createElement('script');
  sc.src = 'https://js.hcaptcha.com/1/api.js?onload=hcLoaded&render=explicit&recaptchacompat=off';
  sc.async = true; document.head.appendChild(sc);
};
if (cform) {
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { loadHc(); o.disconnect(); } }, { rootMargin: '600px 0px' }).observe(cform);
  cform.addEventListener('focusin', loadHc, { once: true });
  cform.addEventListener('pointermove', e => { const r = cform.getBoundingClientRect(); cform.style.setProperty('--mx', `${e.clientX - r.left}px`); cform.style.setProperty('--my', `${e.clientY - r.top}px`); });
  const status = $('.cform-status', cform), msg = $('#cf-msg'), count = $('.count b', cform);
  const setStatus = (t, bad) => { status.textContent = t; status.classList.toggle('bad', !!bad); };
  msg.addEventListener('input', () => { count.textContent = msg.value.length; });
  $$('input,textarea', cform).forEach(f => f.addEventListener('blur', () => { if (f.value) f.parentElement.classList.toggle('invalid', !f.checkValidity()); }));
  cform.addEventListener('submit', async e => {
    e.preventDefault();
    setStatus('');
    let ok = true;
    $$('[required]', cform).forEach(f => { const v = f.checkValidity() && f.value.trim() !== ''; f.parentElement.classList.toggle('invalid', !v); if (!v && ok) { f.focus(); ok = false; } });
    if (!ok) return setStatus('Please fill in your name, a valid email and a message.', true);
    const fd = new FormData(cform);
    if (!fd.get('h-captcha-response')) { cform.classList.add('need-captcha'); return setStatus('Please tick the captcha to show you\'re human.', true); }
    fd.delete('g-recaptcha-response');
    fd.set('subject', `New message from ${fd.get('name')} via mahyad.uk`);
    cform.classList.add('sending');
    try {
      const r = await fetch(cform.action, { method: 'POST', body: fd, headers: { Accept: 'application/json' } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.success) throw new Error(j.message || 'Something went wrong.');
      cform.reset(); count.textContent = 0;
      cform.classList.add('done');
      $('.cform-done', cform).setAttribute('aria-hidden', 'false');
      showToast('Message sent. Thank you!');
      track('contact-form-sent', 'Contact form sent');
    } catch (err) {
      setStatus(`Sorry, it didn't send (${err.message}). You can email me at me@mahyad.uk.`, true);
    } finally {
      cform.classList.remove('sending');
      if (window.hcaptcha && hcId !== null) hcaptcha.reset(hcId);
    }
  });
  $('.cform-again', cform).addEventListener('click', () => { cform.classList.remove('done'); $('.cform-done', cform).setAttribute('aria-hidden', 'true'); $('#cf-name').focus(); });
}

/* ---------- network map canvas ---------- */
const cv = $('#net'), ctx = cv.getContext('2d'), wrap = cv.parentElement, pingEl = $('#ping');
const labels = ['Windows', 'Microsoft 365', 'TCP/IP', 'DNS', 'Python', 'C# / .NET', 'FastAPI', 'Docker', 'AWS', 'SQL', 'WordPress', 'GitHub Actions'];
let W = 0, H = 0, dpr = 1, nodes = [], edges = [], packets = [], mouse = { x: -999, y: -999 }, col = {};
function readColours() {
  const cs = getComputedStyle(document.body);
  col = { em: cs.getPropertyValue('--em').trim() || '#00a86b', ink: getComputedStyle(document.body).color, line: cs.getPropertyValue('--line').trim(), card: cs.getPropertyValue('--card').trim(), pink: '#ffd6e0' };
  // light-dark() values resolve through a probe element
  const p = document.createElement('i'); p.style.display = 'none'; document.body.appendChild(p);
  ['em', 'line', 'card', 'mute'].forEach(k => { p.style.color = `var(--${k})`; col[k] = getComputedStyle(p).color; });
  p.remove();
}
function build() {
  const r = wrap.getBoundingClientRect();
  dpr = Math.min(devicePixelRatio || 1, 2);
  W = r.width; H = r.height;
  cv.width = W * dpr; cv.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cx = W * 0.5, cy = H * 0.46, small = W < 520;
  nodes = [{ x: cx, y: cy, ox: cx, oy: cy, r: small ? 36 : 44, label: 'Mahyad', hub: true }];
  const n = small ? 8 : labels.length, R1 = Math.min(W, H) * (small ? 0.36 : 0.37);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2 + (i % 2 ? 0.12 : -0.08);
    const rr = R1 * (i % 2 ? 0.78 : 1.02);
    const x = cx + Math.cos(a) * rr * (W > H ? 1.15 : 1), y = cy + Math.sin(a) * rr;
    nodes.push({ x, y, ox: x, oy: y, r: 6, label: labels[i], ph: Math.random() * 6.28 });
  }
  for (let i = 0; i < (small ? 14 : 26); i++) {
    const x = Math.random() * W, y = Math.random() * H;
    nodes.push({ x, y, ox: x, oy: y, r: 2.2, ph: Math.random() * 6.28, dot: true });
  }
  edges = [];
  const lab = nodes.filter(n => n.label && !n.hub);
  lab.forEach((a, i) => { edges.push([nodes[0], a]); edges.push([a, lab[(i + 1) % lab.length]]); });
  nodes.filter(n => n.dot).forEach(d => {
    let best = null, bd = 1e9;
    lab.forEach(l => { const dd = Math.hypot(l.ox - d.ox, l.oy - d.oy); if (dd < bd) { bd = dd; best = l; } });
    if (bd < 170) edges.push([d, best]);
  });
  packets = [];
  for (let i = 0; i < (small ? 7 : 12); i++) spawn(true);
}
function spawn(rand) {
  const e = edges[(Math.random() * edges.length) | 0];
  packets.push({ e, t: rand ? Math.random() : 0, v: 0.004 + Math.random() * 0.006, rev: Math.random() < 0.5, pink: Math.random() < 0.3 });
}
function tagPill(x, y, text, hub) {
  ctx.font = `${hub ? 800 : 600} ${hub ? 14 : 13}px "Schibsted Grotesk", system-ui, sans-serif`;
  const w = ctx.measureText(text).width + (hub ? 0 : 20), h = 28;
  if (hub) { ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + 1); return; }
  let tx = x - w / 2, ty = y + 12;
  tx = clamp(tx, 6, W - w - 6); ty = clamp(ty, 6, H - h - 6);
  ctx.fillStyle = col.card; ctx.strokeStyle = col.line; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(tx, ty, w, h, 14); ctx.fill(); ctx.stroke();
  ctx.fillStyle = col.ink || '#000'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(text, tx + 10, ty + h / 2 + 1);
}
let t = 0, lastPing = 0, pingIdx = 0;
function frame() {
  t += 1;
  ctx.clearRect(0, 0, W, H);
  nodes.forEach(n => {
    if (n.hub) return;
    const wob = reduce ? 0 : 1;
    let tx = n.ox + Math.sin(t * 0.012 + n.ph) * 6 * wob, ty = n.oy + Math.cos(t * 0.01 + n.ph) * 6 * wob;
    const dx = n.x - mouse.x, dy = n.y - mouse.y, d = Math.hypot(dx, dy);
    if (d < 120 && !reduce) { tx += dx / d * (120 - d) * 0.5; ty += dy / d * (120 - d) * 0.5; }
    n.x += (tx - n.x) * 0.08; n.y += (ty - n.y) * 0.08;
  });
  ctx.lineWidth = 1.2;
  edges.forEach(([a, b]) => {
    ctx.strokeStyle = col.line; ctx.globalAlpha = a.hub || b.hub ? 1 : 0.8;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  });
  ctx.globalAlpha = 1;
  if (!reduce) packets.forEach((p, i) => {
    p.t += p.v;
    if (p.t >= 1) { packets.splice(i, 1); spawn(false); return; }
    const [a, b] = p.rev ? [p.e[1], p.e[0]] : p.e;
    const x = a.x + (b.x - a.x) * p.t, y = a.y + (b.y - a.y) * p.t;
    ctx.fillStyle = p.pink ? '#ff8fab' : col.em;
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(x, y, 3.2, 0, 6.28); ctx.fill();
    ctx.shadowBlur = 0;
  });
  nodes.forEach(n => {
    if (n.dot) { ctx.fillStyle = col.mute; ctx.globalAlpha = .5; ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, 6.28); ctx.fill(); ctx.globalAlpha = 1; return; }
    if (n.hub) {
      const pulse = reduce ? 0 : (t % 140) / 140;
      ctx.strokeStyle = col.em; ctx.globalAlpha = 1 - pulse; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r + pulse * 46, 0, 6.28); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = col.em; ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, 6.28); ctx.fill();
      tagPill(n.x, n.y, n.label, true); return;
    }
    const active = n === nodes[pingIdx];
    ctx.fillStyle = active ? '#ff8fab' : col.em;
    ctx.beginPath(); ctx.arc(n.x, n.y, active ? n.r + 2 : n.r, 0, 6.28); ctx.fill();
    ctx.strokeStyle = col.card; ctx.lineWidth = 3; ctx.stroke();
    tagPill(n.x, n.y, n.label);
  });
  if (!reduce && t - lastPing > 110) {
    lastPing = t;
    const lab = nodes.filter(n => n.label && !n.hub);
    const n = lab[(Math.random() * lab.length) | 0];
    pingIdx = nodes.indexOf(n);
    pingEl.textContent = `ping ${n.label.toLowerCase()} — ${(Math.random() * 14 + 4).toFixed(1)} ms`;
  }
  if (!reduce && visible) requestAnimationFrame(frame);
}
let visible = true;
new IntersectionObserver(([e]) => { const was = visible; visible = e.isIntersecting; if (visible && !was) requestAnimationFrame(frame); }).observe(cv);
wrap.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); mouse = { x: e.clientX - r.left, y: e.clientY - r.top }; });
wrap.addEventListener('pointerleave', () => mouse = { x: -999, y: -999 });
const ro = new ResizeObserver(() => { readColours(); build(); if (reduce) frame(); });
ro.observe(wrap);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readColours);
new MutationObserver(readColours).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
readColours(); build();
(document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { requestAnimationFrame(frame); });
}

// ===== v2.1: troubleshooting flow, live architecture diagrams, terminal =====
{
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- 1. How I fix problems ---------- */
const steps = [
  { t: 'Report', s: 'Listen first', h: 'Listen, then ask the right questions',
    d: 'I let the person explain what happened in their own words, then ask structured questions: what changed, when it started and who else is affected.',
    ex: 'Office and site staff kept reporting the same hardware, software and connectivity faults, and each one was being diagnosed from scratch.', src: 'Support · Arvin Bokhar Heating Industries' },
  { t: 'Diagnose', s: 'Test, don’t guess', h: 'Reproduce it and test it',
    d: 'I reproduce the fault and run checks that separate hardware, software and network causes, instead of guessing.',
    ex: 'I wrote diagnostic test scripts so common faults could be identified quickly rather than worked out from the beginning each time.', src: 'Support · Process' },
  { t: 'Isolate', s: 'Find the cause', h: 'Narrow it to the real cause',
    d: 'I narrow the problem down to one component before changing anything, so the fix targets the cause and not just the symptom.',
    ex: 'The company website was receiving suspicious requests. I reviewed the traffic and traced it to specific malicious IP addresses.', src: 'Security · arvinbokhar.ir' },
  { t: 'Fix', s: 'Resolve or escalate', h: 'Fix it, or escalate it cleanly',
    d: 'Most issues I resolve at first contact. When something needs another team, I escalate with clear notes so nobody has to start again.',
    ex: 'I set up firewall rules to block the offending IP addresses and hardened the WordPress installation.', src: 'Security · arvinbokhar.ir' },
  { t: 'Document', s: 'Write it down', h: 'Record it for next time',
    d: 'I record the fault, its cause and the fix in a shared knowledge base, so the next person can solve it in minutes.',
    ex: 'Each fault and its fix went into a shared support knowledge base, so most repeat issues could be fixed at first contact.', src: 'Support · Process' },
  { t: 'Prevent', s: 'Stop it returning', h: 'Make sure it doesn’t come back',
    d: 'I look for the change that stops the problem returning: a setting, an update, a better process or a clear guide.',
    ex: 'For a slow six-language website, I set up and tuned WP Rocket caching so pages load faster and the server handles more visitors.', src: 'Performance · arvinbokhar.ir' },
];
const flow = $('.flow'), panel = $('#flowPanel'), timer = $('.fp-timer i');
flow.insertAdjacentHTML('beforeend', steps.map((s, i) =>
  `<button type="button" class="fstep" role="tab" id="fs${i}" aria-controls="flowPanel" aria-selected="false"><span class="fnum">${i + 1}</span><b>${s.t}</b><small>${s.s}</small></button>`).join(''));
const fbtns = $$('.fstep', flow);
let fi = -1, auto = !reduce, fTimer = null, fVisible = false;
function showStep(i) {
  fi = i;
  const s = steps[i];
  fbtns.forEach((b, j) => { b.setAttribute('aria-selected', j === i); b.classList.toggle('done', j < i); b.tabIndex = j === i ? 0 : -1; });
  flow.style.setProperty('--fp', i / (steps.length - 1));
  $('.flow-track i').style.setProperty('--fp', i / (steps.length - 1));
  panel.setAttribute('aria-labelledby', 'fs' + i);
  $('.fp-step', panel).textContent = `Step ${i + 1} of ${steps.length}`;
  $('h4', panel).textContent = s.h;
  $('.fp-text', panel).textContent = s.d;
  $('.fp-example', panel).textContent = s.ex;
  $('.fp-src', panel).textContent = s.src;
  panel.classList.remove('swap'); void panel.offsetWidth; panel.classList.add('swap');
  timer.classList.remove('run'); void timer.offsetWidth;
  clearTimeout(fTimer);
  if (auto && fVisible) { timer.classList.add('run'); fTimer = setTimeout(() => showStep((fi + 1) % steps.length), 6000); }
}
fbtns.forEach((b, i) => {
  b.addEventListener('click', () => { auto = false; showStep(i); });
  b.addEventListener('keydown', e => {
    const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!k) return;
    e.preventDefault(); auto = false;
    const n = (i + k + steps.length) % steps.length; showStep(n); fbtns[n].focus();
  });
});
panel.addEventListener('pointerenter', () => { clearTimeout(fTimer); timer.classList.remove('run'); });
panel.addEventListener('pointerleave', () => { if (auto) showStep(fi); });
const flowIO = new IntersectionObserver(([e]) => { fVisible = e.isIntersecting; if (fVisible) showStep(fi < 0 ? 0 : fi); else clearTimeout(fTimer); }, { threshold: 0.35 });
flowIO.observe(panel);
showStep(0);

/* ---------- 2. Live architecture diagrams ---------- */
$$('.arch').forEach(arch => {
  const svg = $('.wires', arch), info = $('.arch-info', arch);
  const nodes = Object.fromEntries($$('.node', arch).map(n => [n.dataset.id, n]));
  const edges = arch.dataset.edges.split(',').map(p => p.split('>'));
  let paths = [], packets = [], running = false, inView = false, locked = null;
  const NS = 'http://www.w3.org/2000/svg';
  function draw() {
    svg.innerHTML = '';
    paths = edges.map(([a, b]) => {
      const A = nodes[a], B = nodes[b];
      const x1 = A.parentElement.offsetLeft + A.offsetLeft + A.offsetWidth / 2, y1 = A.parentElement.offsetTop + A.offsetTop + A.offsetHeight;
      const x2 = B.parentElement.offsetLeft + B.offsetLeft + B.offsetWidth / 2, y2 = B.parentElement.offsetTop + B.offsetTop;
      const my = (y1 + y2) / 2;
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', `M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}`);
      p.dataset.a = a; p.dataset.b = b;
      svg.appendChild(p);
      return p;
    });
    packets = paths.map((p, i) => {
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('r', 3.4);
      svg.appendChild(c);
      return { c, p, len: p.getTotalLength(), t: (i * 0.37) % 1, v: 0.006 + (i % 3) * 0.0015 };
    });
    packets.forEach(pk => { const pt = pk.p.getPointAtLength(pk.t * pk.len); pk.c.setAttribute('cx', pt.x); pk.c.setAttribute('cy', pt.y); });
    if (locked) highlight(locked);
  }
  function tick() {
    if (!inView || reduce) { running = false; return; }
    packets.forEach(pk => {
      pk.t = (pk.t + pk.v) % 1;
      const pt = pk.p.getPointAtLength(pk.t * pk.len);
      pk.c.setAttribute('cx', pt.x); pk.c.setAttribute('cy', pt.y);
    });
    requestAnimationFrame(tick);
  }
  function highlight(id) {
    const n = nodes[id];
    arch.classList.add('focus');
    const linked = new Set([id]);
    paths.forEach((p, i) => {
      const hot = p.dataset.a === id || p.dataset.b === id;
      p.classList.toggle('hot', hot); packets[i].c.classList.toggle('hot', hot);
      if (hot) { linked.add(p.dataset.a); linked.add(p.dataset.b); }
    });
    Object.entries(nodes).forEach(([k, el]) => el.classList.toggle('lit', linked.has(k)));
    info.innerHTML = `<b>${esc(n.firstChild.textContent.trim())}</b>${esc(n.dataset.info)}`;
  }
  function clear() {
    arch.classList.remove('focus');
    paths.forEach((p, i) => { p.classList.remove('hot'); packets[i].c.classList.remove('hot'); });
    Object.values(nodes).forEach(el => el.classList.remove('lit'));
    info.textContent = 'Hover or tap any part to see what it does.';
  }
  Object.entries(nodes).forEach(([id, el]) => {
    el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') highlight(id); });
    el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') locked ? highlight(locked) : clear(); });
    el.addEventListener('focus', () => highlight(id));
    el.addEventListener('blur', () => { if (!locked) clear(); });
    el.addEventListener('click', () => { if (locked === id) { locked = null; clear(); } else { locked = id; highlight(id); } });
  });
  const archRO = new ResizeObserver(draw); archRO.observe(arch);
  const archIO = new IntersectionObserver(([e]) => { inView = e.isIntersecting; if (inView && !running) { running = true; requestAnimationFrame(tick); } });
  archIO.observe(arch);
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(draw);
});

/* ---------- 3. Interactive terminal ---------- */
const out = $('#termOut'), form = $('#termForm'), input = $('#termInput');
const L = (html, cls = '') => `<div${cls ? ` class="${cls}"` : ''}>${html}</div>`;
const link = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
const sections = ['about', 'skills', 'experience', 'projects', 'education', 'learning', 'terminal', 'contact'];
const cmds = {
  help: () => [
    L('Available commands:', 'k'),
    L('  <span class="p">whoami</span>       who I am, in one line'),
    L('  <span class="p">skills</span>       what I work with'),
    L('  <span class="p">experience</span>   where I have worked'),
    L('  <span class="p">projects</span>     things I have built, with links'),
    L('  <span class="p">education</span>    degrees, papers and certificates'),
    L('  <span class="p">cv</span>           download my CVs'),
    L('  <span class="p">contact</span>      how to reach me'),
    L('  <span class="p">open</span> &lt;name&gt;  jump to a section, e.g. open projects'),
    L('  <span class="p">ls</span> · <span class="p">ping</span> · <span class="p">date</span> · <span class="p">clear</span>'),
    L('Tip: try <span class="p">sudo hire mahyad</span>', 'm'),
  ],
  whoami: () => [
    L('<span class="k">Mahyad Mirzabagheri</span> — IT Specialist &amp; Software Engineer'),
    L('Stoke-on-Trent, UK · nearly 10 years in IT · MSc Software Engineering (Distinction)', 'm'),
    L('Open to IT Support / IT Specialist and Junior Software Engineer / Web Developer roles.'),
  ],
  skills: () => [
    L('IT &amp; networking', 'k'), L('  1st &amp; 2nd line support · Windows 10/11 · Microsoft 365 · TCP/IP · DNS · DHCP · subnetting · LAN / Wi-Fi'),
    L('Software &amp; web', 'k'), L('  Python · C# / .NET MAUI · JavaScript · SQL · FastAPI · REST APIs · WordPress · WooCommerce · Yoast SEO · Google Search Console'),
    L('Cloud &amp; DevOps', 'k'), L('  AWS Lambda · S3 · DynamoDB · API Gateway · SES · Docker · GitHub Actions · AWS SAM'),
  ],
  experience: () => [
    L('<span class="k">Feb 2026 — now</span>  Sortation Associate · Amazon UK, DST1 Stoke-on-Trent'),
    L('<span class="k">2024 — now</span>      Website Developer (freelance, part-time) · Arvin Bokhar and other clients'),
    L('<span class="k">2017 — 2024</span>     IT Specialist (Support &amp; Web) · Arvin Bokhar Heating Industries'),
    L('<span class="k">2015 — 2016</span>     WordPress Developer (part-time) · Farstech Co.'),
  ],
  projects: () => [
    L('Patchbay  <span class="m">ASP.NET Core helpdesk · 72 tests</span>'), L('  ' + link('https://helpdesk.mahyad.uk', 'demo') + '  ' + link('https://github.com/Mahyadmi/patchbay', 'code')),
    L('Kitroom  <span class="m">IT asset &amp; onboarding portal · 23 tests</span>'), L('  ' + link('https://kitroom-50n3.onrender.com', 'demo') + '  ' + link('https://github.com/Mahyadmi/kitroom', 'code')),
    L('Second Look  <span class="m">email safety checker · 41 tests</span>'), L('  ' + link('https://mahyad.uk/second-look/', 'demo') + '  ' + link('https://github.com/Mahyadmi/second-look', 'code')),
    L('Faultline  <span class="m">IT support practice game · 52 tests</span>'), L('  ' + link('https://mahyad.uk/faultline/', 'play') + '  ' + link('https://github.com/Mahyadmi/faultline', 'code')),
    L('Squeegee  <span class="m">t-shirt designer for WooCommerce · 44 tests</span>'), L('  ' + link('https://mahyad.uk/squeegee/', 'demo') + '  ' + link('https://github.com/Mahyadmi/squeegee', 'code')),
    L('Manan Shahidi App  <span class="m">Android app for a WooCommerce shop · Kotlin</span>'), L('  ' + link('https://mananshahidi.ir/', 'shop')),
    L('Microservice Anti-Pattern Detector  <span class="m">8-service Docker prototype · MSc dissertation</span>'), L('  ' + link('https://mahyad.uk/microservice-antipattern-detector/presentation/', 'demo') + '  ' + link('https://github.com/Mahyadmi/microservice-antipattern-detector', 'code')),
    L('Simple Bank App  <span class="m">.NET MAUI · 57 tests</span>'), L('  ' + link('https://github.com/Mahyadmi/SimpleBankApp', 'code')),
    L('Secure One-Time File Sharing  <span class="m">AWS serverless · 36 tests</span>'), L('  ' + link('https://github.com/Mahyadmi/secure-file-share-aws', 'code')),
    L('DoseRelay  <span class="m">Next.js PWA · 29 tests</span>'), L('  ' + link('https://mahyad.uk/dose-relay/', 'demo') + '  ' + link('https://github.com/Mahyadmi/dose-relay', 'code')),
    L('Live sites: ' + link('https://mananshahidi.ir/', 'mananshahidi.ir') + '  ' + link('https://arvinbokhar.ir/en/', 'arvinbokhar.ir')),
  ],
  education: () => [
    L('<span class="k">MSc Software Engineering</span> — Distinction · University of Staffordshire · 2024–2025'),
    L('<span class="k">BSc Computer Engineering</span> — Islamic Azad University, North Tehran Branch · 2012–2016'),
    L('2 published conference papers (2020) · AWS Educate badge · 5 Coursera certificates (IBM, Figma)', 'm'),
  ],
  cv: () => [
    L(link('assets/Mahyad_Mirzabagheri_CV_IT_Specialist.pdf', 'Mahyad_Mirzabagheri_CV_IT_Specialist.pdf')),
    L(link('assets/Mahyad_Mirzabagheri_CV_Software_Web_Developer.pdf', 'Mahyad_Mirzabagheri_CV_Software_Web_Developer.pdf')),
    L(link('assets/Mahyad_Mirzabagheri_CV_WordPress_Developer.pdf', 'Mahyad_Mirzabagheri_CV_WordPress_Developer.pdf')),
    L(link('assets/Mahyad_Mirzabagheri_CV_DotNet_Developer.pdf', 'Mahyad_Mirzabagheri_CV_DotNet_Developer.pdf')),
  ],
  contact: () => [
    L('email     <a href="mailto:me@mahyad.uk">me@mahyad.uk</a>'),
    L('linkedin  ' + link('https://www.linkedin.com/in/mahyad-mirzabagheri', 'linkedin.com/in/mahyad-mirzabagheri')),
    L('github    ' + link('https://github.com/Mahyadmi', 'github.com/Mahyadmi')),
  ],
  ls: () => [L(sections.map(s => `<span class="k">${s}/</span>`).join('  ') + '  cv.pdf')],
  date: () => [L(new Date().toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short' }))],
  ping: () => {
    const ms = () => (Math.random() * 12 + 4).toFixed(1);
    return [L('PING mahyad.uk: 56 data bytes'), ...[1, 2, 3].map(i => L(`64 bytes: icmp_seq=${i} ttl=64 time=${ms()} ms`, 'm')), L('Status: online and available for work ✔', 'k')];
  },
  sudo: args => /hire/.test(args)
    ? [L('[sudo] password for recruiter: ********', 'm'), L('✔ Access granted. Great choice.', 'k'), L('Next step: email <a href="mailto:me@mahyad.uk">me@mahyad.uk</a>')]
    : [L('Nice try. Only <span class="p">sudo hire mahyad</span> is allowed here.', 'e')],
  open: args => {
    const s = sections.find(x => x.startsWith((args || '').toLowerCase().trim()) && args.trim());
    if (!s) return [L('Usage: open &lt;' + sections.join('|') + '&gt;', 'e')];
    setTimeout(() => document.getElementById(s).scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }), 350);
    return [L(`Opening ${s}…`, 'm')];
  },
  clear: () => { out.innerHTML = ''; return []; },
};
const aliases = { about: 'whoami', hire: 'sudo', email: 'contact', resume: 'cv', exit: 'clear', '?': 'help' };
const hist = []; let hi = 0;
function run(raw) {
  const line = raw.trim();
  if (!line) return;
  hist.push(line); hi = hist.length;
  out.insertAdjacentHTML('beforeend', L(esc(line), 'cmd'));
  const [name, ...rest] = line.split(/\s+/);
  const key = aliases[name.toLowerCase()] || name.toLowerCase();
  const fn = cmds[key];
  const res = fn ? fn(rest.join(' ')) : [L(`command not found: ${esc(name)}. Type <span class="p">help</span> to see what I can do.`, 'e')];
  out.insertAdjacentHTML('beforeend', res.join('') + '<div class="gap"></div>');
  out.scrollTop = out.scrollHeight;
}
form.addEventListener('submit', e => { e.preventDefault(); run(input.value); input.value = ''; });
input.addEventListener('keydown', e => {
  if (e.key === 'ArrowUp' && hist.length) { e.preventDefault(); hi = Math.max(0, hi - 1); input.value = hist[hi]; }
  else if (e.key === 'ArrowDown' && hist.length) { e.preventDefault(); hi = Math.min(hist.length, hi + 1); input.value = hist[hi] || ''; }
  else if (e.key === 'Tab' && input.value.trim()) {
    const m = Object.keys(cmds).filter(c => c.startsWith(input.value.trim().toLowerCase()));
    if (m.length) { e.preventDefault(); if (m.length === 1) input.value = m[0] + ' '; else out.insertAdjacentHTML('beforeend', L(m.join('  '), 'm')); out.scrollTop = out.scrollHeight; }
  } else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); out.innerHTML = ''; }
});
$('.term-out').addEventListener('click', () => { if (!getSelection().toString()) input.focus({ preventScroll: true }); });
let typing = false;
function typeRun(cmd) {
  if (typing) return;
  if (reduce) { run(cmd); return; }
  typing = true; input.value = ''; let i = 0;
  (function step() {
    input.value = cmd.slice(0, ++i);
    if (i < cmd.length) setTimeout(step, 45 + Math.random() * 40);
    else setTimeout(() => { run(cmd); input.value = ''; typing = false; }, 250);
  })();
}
$$('.term-chips button').forEach(b => b.addEventListener('click', () => typeRun(b.dataset.cmd)));
out.insertAdjacentHTML('beforeend', L('Mahyad OS 2.1 — portfolio shell', 'k') + L('Type <span class="p">help</span> to list commands.', 'm') + '<div class="gap"></div>');
const termIO = new IntersectionObserver(([e]) => { if (e.isIntersecting) { termIO.disconnect(); setTimeout(() => typeRun('whoami'), 500); } }, { threshold: 0.5 });
termIO.observe(out);
}

// ===== v2.2: day / night toggle (follows the system until the visitor chooses) =====
{
const root = document.documentElement, btn = document.getElementById('themeBtn');
const sys = matchMedia('(prefers-color-scheme: dark)');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const meta = document.querySelector('meta[name=theme-color]');
const current = () => root.dataset.theme || (sys.matches ? 'dark' : 'light');
function sync() {
  const t = current();
  btn.setAttribute('aria-label', t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  btn.title = t === 'dark' ? 'Light mode' : 'Dark mode';
  if (meta) meta.setAttribute('content', t === 'dark' ? '#04140d' : '#ffffff');
}
function apply(next) {
  // Matching the system again? Forget the override so the site keeps following the device.
  if (next === (sys.matches ? 'dark' : 'light')) { delete root.dataset.theme; try { localStorage.removeItem('theme'); } catch (e) {} }
  else { root.dataset.theme = next; try { localStorage.setItem('theme', next); } catch (e) {} }
  sync();
}
btn.addEventListener('click', e => {
  const next = current() === 'dark' ? 'light' : 'dark';
  if (!document.startViewTransition || reduce) { apply(next); return; }
  const r = btn.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(() => apply(next)).ready.then(() => {
    root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
      { duration: 700, easing: 'cubic-bezier(.2,.75,.15,1)', pseudoElement: '::view-transition-new(root)' });
  });
});
sys.addEventListener('change', sync);
sync();
}
