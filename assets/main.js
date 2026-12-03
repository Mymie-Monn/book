// Renders the site from the JSON files in /content (edited through /admin).
// Bilingual: every text field may have an English twin ending in _en.
(function () {
  const LANG = document.documentElement.lang === 'en' ? 'en' : 'fr';
  const UI = {
    fr: { gallery: 'Galerie', contact: 'Contact', back: 'Retour au book', close: 'Fermer', video: 'Vidéo', prev: 'Vidéos précédentes', next: 'Vidéos suivantes', home: '/', lead: '/lead.html' },
    en: { gallery: 'Gallery', contact: 'Contact', back: 'Back to portfolio', close: 'Close', video: 'Video', prev: 'Previous videos', next: 'Next videos', home: '/en/', lead: '/en/lead.html' },
  }[LANG];
  const tr = (o, k) => (o ? (LANG === 'en' && o[k + '_en'] ? o[k + '_en'] : o[k]) : '');

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Escape, then show "&" upright (the italic ampersand of the title font is hard to read)
  const amp = (s) => esc(s).replace(/&amp;/g, '<span class="amp">&amp;</span>');
  const accent = (s) => (s ? `<em class="accent">${amp(s)}</em>` : '');
  const load = (f) => fetch(`/content/${f}.json`, { cache: 'no-cache' }).then((r) => r.json());
  const $ = (sel) => document.querySelector(sel);

  const GRAIN = '<svg class="grain" aria-hidden="true"><rect width="100%" height="100%" filter="url(#grain)"></rect></svg>';
  const fx = (blobs, dots = true) =>
    `<div class="fx" aria-hidden="true">${blobs
      .map(([cls, anim, style]) => `<div class="blob ${cls} ${anim}" style="${style}"></div>`)
      .join('')}${dots ? '<div class="dots"></div>' : ''}${GRAIN}</div>`;
  const PLAY = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="#1F1E1C"><path d="M8 5v14l11-7z"></path></svg>';
  const ARROW = (d) => `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"></path></svg>`;
  const BLOBSETS = [
    [['lilac', 'b1', 'width:720px;height:720px;left:58%;top:-280px'], ['peach', 'b3', 'width:520px;height:520px;left:-8%;bottom:-300px']],
    [['rose', 'b1', 'width:720px;height:720px;left:-10%;top:-280px'], ['butter', 'b3', 'width:520px;height:520px;left:62%;bottom:-300px']],
    [['butter', 'b1', 'width:720px;height:720px;left:55%;top:-280px'], ['lilac', 'b3', 'width:520px;height:520px;left:5%;bottom:-300px']],
  ];

  // ---------- Video helpers ----------
  function parseVideo(url) {
    const u = String(url || '');
    if (/\.(mp4|webm|mov)(\?|#|$)/i.test(u)) return { type: 'file', src: u };
    let m = u.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (m) return { type: 'vimeo', id: m[1], embed: `https://player.vimeo.com/video/${m[1]}?autoplay=1&title=0&byline=0&portrait=0` };
    m = u.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{6,})/);
    if (m) return { type: 'youtube', id: m[1], embed: `https://www.youtube-nocookie.com/embed/${m[1]}?autoplay=1&rel=0`, thumb: `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg` };
    return null;
  }
  const fmt = (sec) => { sec = Math.round(sec); return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`; };
  function hydrateThumbs(root) {
    root.querySelectorAll('[data-video]').forEach(async (card) => {
      const v = parseVideo(card.dataset.video);
      const img = card.querySelector('img');
      const time = card.querySelector('.vtime');
      if (!v) return;
      if (v.type === 'youtube' && !img.getAttribute('src')) img.src = v.thumb;
      if (v.type === 'vimeo') {
        try {
          const r = await fetch(`https://vimeo.com/api/oembed.json?url=${encodeURIComponent('https://vimeo.com/' + v.id)}&width=1280`);
          const d = await r.json();
          if (!img.getAttribute('src') && d.thumbnail_url) img.src = d.thumbnail_url.replace(/_\d+x\d+/, '_1280x720');
          if (time && !time.textContent && d.duration) time.textContent = fmt(d.duration);
        } catch (e) { /* thumbnail stays empty */ }
      }
      if (v.type === 'file' && time && !time.textContent) {
        const probe = document.createElement('video');
        probe.preload = 'metadata';
        probe.muted = true;
        await new Promise((res) => { probe.onloadedmetadata = res; probe.onerror = res; probe.src = v.src; });
        if (probe.duration && isFinite(probe.duration)) time.textContent = fmt(probe.duration);
      }
      if (time && !time.textContent) time.remove();
    });
  }

  // ---------- Lightbox ----------
  const lb = document.createElement('div');
  lb.className = 'lightbox';
  lb.setAttribute('role', 'dialog');
  lb.setAttribute('aria-modal', 'true');
  lb.innerHTML = `<button type="button" class="lb-close" aria-label="${UI.close}">×</button><div class="frame"></div>`;
  document.body.appendChild(lb);
  const closeLb = () => { lb.classList.remove('open'); lb.querySelector('.frame').innerHTML = ''; };
  lb.addEventListener('click', (e) => { if (e.target === lb || e.target.classList.contains('lb-close')) closeLb(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLb(); });
  function openVideo(url) {
    const v = parseVideo(url);
    if (!v) return false;
    lb.querySelector('.frame').innerHTML = v.type === 'file'
      ? `<video src="${esc(v.src)}" controls autoplay playsinline></video>`
      : `<iframe src="${esc(v.embed)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="${UI.video}"></iframe>`;
    lb.classList.add('open');
    return true;
  }
  function openImage(src, alt) {
    lb.querySelector('.frame').innerHTML = `<img src="${esc(src)}" alt="${esc(alt)}">`;
    lb.classList.add('open');
  }
  document.addEventListener('click', (e) => {
    const card = e.target.closest('[data-video]');
    if (card && openVideo(card.dataset.video)) { e.preventDefault(); return; }
    const g = e.target.closest('.gimg img');
    if (g) { openImage(g.src, g.alt); return; }
    const btn = e.target.closest('.car-btn');
    if (btn) {
      const track = btn.parentElement.querySelector('.vtrack');
      const card1 = track.querySelector('.vcard');
      const step = card1 ? card1.getBoundingClientRect().width + 24 : track.clientWidth;
      track.scrollBy({ left: btn.classList.contains('next') ? step : -step, behavior: 'smooth' });
    }
  });
  function updateArrows(track) {
    const wrap = track.parentElement;
    const max = track.scrollWidth - track.clientWidth - 2;
    wrap.querySelector('.car-btn.prev').disabled = track.scrollLeft <= 2;
    wrap.querySelector('.car-btn.next').disabled = track.scrollLeft >= max;
  }

  // ---------- Shared bits ----------
  function langSwitch() {
    const here = location.pathname;
    const isLead = /lead\.html$/.test(here);
    const fr = isLead ? '/lead.html' : '/';
    const en = isLead ? '/en/lead.html' : '/en/';
    return `<span class="lang">${LANG === 'fr' ? '<b>FR</b>' : `<a href="${fr}" hreflang="fr">FR</a>`} · ${LANG === 'en' ? '<b>EN</b>' : `<a href="${en}" hreflang="en">EN</a>`}</span>`;
  }
  function header(site, home, sections) {
    const nav = home
      ? (sections || []).map((s) => `<a href="#${esc(s.anchor)}">${amp(tr(s, 'nav') || tr(s, 'title'))}</a>`).join('') +
        `<a href="#galerie">${UI.gallery}</a><a href="#contact">${UI.contact}</a>`
      : `<a href="${UI.home}">${UI.back}</a>`;
    return `<header class="site-header wrap"><a class="logo" href="${UI.home}">${esc(site.name)}</a><nav class="nav" aria-label="Navigation">${nav}${langSwitch()}</nav>${
      home && tr(site, 'availability') ? `<span class="badge"><i></i>${esc(tr(site, 'availability'))}</span>` : ''}</header>`;
  }
  function footer(site) {
    const links = [['Malt', site.contact.malt], ['LinkedIn', site.contact.linkedin], ['Vimeo', site.contact.vimeo]]
      .filter(([, u]) => u).map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${n}</a>`).join('');
    return `<div class="foot"><span>© ${new Date().getFullYear()} ${esc(site.name)}</span><span>${links}</span></div>`;
  }
  function contactLinks(site, extra) {
    const c = site.contact;
    return `<div class="contact-links"><a href="mailto:${esc(c.email)}">${esc(c.email)}</a>${
      c.phone ? `<a href="tel:${esc(c.phone.replace(/\s/g, ''))}">${esc(c.phone)}</a>` : ''}${extra || ''}</div>`;
  }
  function setMeta(site) {
    document.title = tr(site, 'meta_title') || site.name;
    const d = document.querySelector('meta[name="description"]');
    if (d && tr(site, 'meta_description')) d.setAttribute('content', tr(site, 'meta_description'));
  }
  function videoCard(v) {
    const src = v.file || v.url;
    return `
        <a class="vcard" href="${esc(src)}" target="_blank" rel="noopener" data-video="${esc(src)}">
          <div class="vthumb"><img alt="" loading="lazy"${v.thumbnail ? ` src="${esc(v.thumbnail)}"` : ''}><span class="vplay">${PLAY}</span><span class="vtime">${esc(v.duration || '')}</span></div>
          <div><h3>${amp(tr(v, 'title'))}</h3><p>${amp(tr(v, 'role'))}</p></div>
        </a>`;
  }
  function videoBlock(videos) {
    const list = videos || [];
    const cards = list.map(videoCard).join('');
    if (list.length > 4) {
      return `<div class="carousel"><button type="button" class="car-btn prev" aria-label="${UI.prev}">${ARROW('M15 18l-6-6 6-6')}</button>
        <div class="vtrack">${cards}</div>
        <button type="button" class="car-btn next" aria-label="${UI.next}">${ARROW('M9 18l6-6-6-6')}</button></div>`;
    }
    return `<div class="vgrid" style="--n:${Math.max(list.length, 1)}">${cards}</div>`;
  }

  // ---------- Home ----------
  async function home() {
    const [site, videos, gallery] = await Promise.all([load('site'), load('videos'), load('gallery')]);
    setMeta(site);
    const h = site.hero;
    const sections = videos.sections || [];
    $('#top').innerHTML =
      fx([['peach', 'b1', 'width:60vw;height:60vw;max-width:880px;max-height:880px;right:-10%;top:-20%'], ['lilac', 'b2', 'width:50vw;height:50vw;max-width:720px;max-height:720px;right:20%;top:28%'], ['butter', 'b3', 'width:42vw;height:42vw;max-width:600px;max-height:600px;left:-12%;bottom:-25%']]) +
      header(site, true, sections) +
      `<div class="wrap hero"><p class="kicker">${amp(tr(h, 'kicker'))}</p><h1 class="h1">${amp(tr(h, 'title'))}<br>${accent(tr(h, 'title_accent'))}</h1><p class="lede">${amp(tr(h, 'text'))}</p>
       <div class="ctas"><a class="btn solid" href="#contact">${esc(tr(h, 'cta_mission'))}</a><a class="btn ghost" href="${UI.lead}">${esc(tr(h, 'cta_lead'))}</a></div></div>`;

    const sr = site.showreel || {};
    const vr = parseVideo(sr.vimeo_url);
    const reelMedia = vr && vr.type === 'vimeo'
      ? `<iframe src="https://player.vimeo.com/video/${vr.id}?autoplay=1&muted=1&loop=1&title=0&byline=0&portrait=0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="Showreel"></iframe>`
      : sr.file
        ? `<video src="${esc(sr.file)}" poster="${esc(sr.poster)}" autoplay muted loop playsinline controls preload="metadata" aria-label="Showreel"></video>`
        : sr.poster ? `<img src="${esc(sr.poster)}" alt="Showreel" style="width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:20px">` : '';
    if (!reelMedia) { $('#reel').style.display = 'none'; }
    $('#reel').innerHTML = `<div class="wrap">${reelMedia}<p>${amp(tr(site, 'audiences'))}</p></div>`;

    $('#sections').innerHTML = sections.map((s, i) => `
      <section id="${esc(s.anchor)}" class="light sec-title">${fx(BLOBSETS[i % BLOBSETS.length])}
        <div class="wrap"><div><p class="sec-kicker">${amp(tr(s, 'kicker'))}</p><h2 class="h2">${amp(tr(s, 'title'))}<br>${accent(tr(s, 'title_accent'))}</h2></div><p class="sec-pitch">${amp(tr(s, 'pitch'))}</p></div>
      </section>
      <section class="dark videos" aria-label="${esc(tr(s, 'title'))} ${esc(tr(s, 'title_accent'))}"><div class="wrap">${videoBlock(s.videos)}</div></section>`).join('');
    document.querySelectorAll('.vtrack').forEach((t) => {
      updateArrows(t);
      t.addEventListener('scroll', () => updateArrows(t), { passive: true });
      window.addEventListener('resize', () => updateArrows(t));
    });

    const g = gallery;
    $('#galerie').innerHTML = fx([['rose', 'b2', 'width:760px;height:760px;right:-200px;top:-320px'], ['lilac', 'b3', 'width:560px;height:560px;left:-160px;bottom:-320px']]) +
      `<div class="wrap"><div><p class="sec-kicker">${amp(tr(g, 'kicker'))}</p><h2 class="h2">${amp(tr(g, 'title'))}<br>${accent(tr(g, 'title_accent'))}</h2></div><p class="sec-pitch">${amp(tr(g, 'intro'))}</p></div>`;
    $('#galerie-items').innerHTML = `<div class="wrap">${(g.projects || []).map((p) => ({ ...p, items: (p.items || []).filter((it) => it.image) })).filter((p) => p.items.length).map((p) => `
      <article class="project${p.featured ? ' featured' : ''}">
        <div class="project-head"><div><h3>${amp(tr(p, 'name'))}</h3><p class="project-desc">${amp(tr(p, 'description'))}</p></div><p class="project-tags">${amp(tr(p, 'tags'))}</p></div>
        <div class="ggrid">${p.items.map((it) => `
          <figure class="gitem${it.wide ? ' wide' : ''}"><div class="gimg">${it.image ? `<img src="${esc(it.image)}" alt="${esc(tr(it, 'title'))}" loading="lazy">` : ''}</div>
          <figcaption><span>${amp(tr(it, 'title'))}</span><span>${amp(tr(it, 'category'))}</span></figcaption></figure>`).join('')}</div>
      </article>`).join('')}</div>`;

    const c = site.contact;
    $('#contact').innerHTML = fx([['peach', 'b1', 'width:900px;height:900px;right:-260px;top:-260px'], ['butter', 'b2', 'width:640px;height:640px;left:10%;bottom:-320px']], false) +
      `<div class="wrap"><h2 class="h-contact">${amp(tr(c, 'title'))}<br>${accent(tr(c, 'title_accent'))}</h2>${contactLinks(site)}${footer(site)}</div>`;
    hydrateThumbs(document);
  }

  // ---------- Lead page ----------
  async function lead() {
    const [site, l] = await Promise.all([load('site'), load('lead')]);
    setMeta(site);
    document.title = `${site.name} · ${tr(l, 'kicker')}`;
    $('#lead-top').innerHTML =
      fx([['lilac', 'b2', 'width:820px;height:820px;right:-220px;top:-260px'], ['peach', 'b1', 'width:640px;height:640px;left:-220px;bottom:-280px']]) +
      header(site, false) +
      `<div class="wrap" style="padding-top:72px;padding-bottom:120px"><p class="sec-kicker">${amp(tr(l, 'kicker'))}</p><h1 class="h1" style="font-size:clamp(48px,7vw,108px)">${amp(tr(l, 'title'))}<br>${accent(tr(l, 'title_accent'))}</h1>
       <div class="stats">${(l.stats || []).map((s) => `<div class="stat"><b>${esc(s.value)}</b><span>${amp(tr(s, 'label'))}</span></div>`).join('')}</div></div>`;
    $('#lead-method').innerHTML = `<div class="wrap"><h2 class="h2" style="font-size:clamp(40px,5vw,64px)">${amp(tr(l, 'method_title'))}</h2>
      <ul class="steps">${(l.steps || []).map((s) => `<li><b>${amp(tr(s, 'name'))}</b><span>${amp(tr(s, 'text'))}</span></li>`).join('')}</ul></div>`;
    const li = site.contact.linkedin ? `<a href="${esc(site.contact.linkedin)}" target="_blank" rel="noopener">LinkedIn</a>` : '';
    $('#lead-contact').innerHTML = fx([['peach', 'b1', 'width:860px;height:860px;right:-260px;top:-260px']], false) +
      `<div class="wrap"><h2 class="h-contact" style="font-size:clamp(56px,9vw,136px)">${amp(tr(l, 'contact_title'))}<br>${accent(tr(l, 'contact_accent'))}</h2>${contactLinks(site, li)}${footer(site)}</div>`;
  }

  (document.body.dataset.page === 'lead' ? lead : home)().catch((e) => console.error(e));
})();
