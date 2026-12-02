// Renders the site from the JSON files in /content (edited through /admin).
(function () {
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
  const BLOBSETS = [
    [['lilac', 'b1', 'width:720px;height:720px;left:58%;top:-280px'], ['peach', 'b3', 'width:520px;height:520px;left:-8%;bottom:-300px']],
    [['rose', 'b1', 'width:720px;height:720px;left:-10%;top:-280px'], ['butter', 'b3', 'width:520px;height:520px;left:62%;bottom:-300px']],
    [['butter', 'b1', 'width:720px;height:720px;left:55%;top:-280px'], ['lilac', 'b3', 'width:520px;height:520px;left:5%;bottom:-300px']],
  ];

  // ---------- Video helpers ----------
  function parseVideo(url) {
    const u = String(url || '');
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
      if (time && !time.textContent) time.remove();
    });
  }

  // ---------- Lightbox ----------
  const lb = document.createElement('div');
  lb.className = 'lightbox';
  lb.setAttribute('role', 'dialog');
  lb.setAttribute('aria-modal', 'true');
  lb.innerHTML = '<button type="button" aria-label="Fermer">×</button><div class="frame"></div>';
  document.body.appendChild(lb);
  const closeLb = () => { lb.classList.remove('open'); lb.querySelector('.frame').innerHTML = ''; };
  lb.addEventListener('click', (e) => { if (e.target === lb || e.target.tagName === 'BUTTON') closeLb(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLb(); });
  function openVideo(url) {
    const v = parseVideo(url);
    if (!v) return false;
    lb.querySelector('.frame').innerHTML = `<iframe src="${esc(v.embed)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="Vidéo"></iframe>`;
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
    if (g) openImage(g.src, g.alt);
  });

  // ---------- Shared bits ----------
  function header(site, home) {
    const nav = home
      ? '<a href="#product">Product</a><a href="#habillage">Habillage vidéo</a><a href="#story">Storytelling</a><a href="#galerie">Galerie</a><a href="#contact">Contact</a>'
      : '<a href="/">Retour au book</a>';
    return `<header class="site-header wrap"><a class="logo" href="/">${esc(site.name)}</a><nav class="nav" aria-label="Navigation">${nav}</nav>${
      home && site.availability ? `<span class="badge"><i></i>${esc(site.availability)}</span>` : ''}</header>`;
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
    document.title = site.meta_title || site.name;
    const d = document.querySelector('meta[name="description"]');
    if (d && site.meta_description) d.setAttribute('content', site.meta_description);
  }

  // ---------- Home ----------
  async function home() {
    const [site, videos, gallery] = await Promise.all([load('site'), load('videos'), load('gallery')]);
    setMeta(site);
    const h = site.hero;
    $('#top').innerHTML =
      fx([['peach', 'b1', 'width:60vw;height:60vw;max-width:880px;max-height:880px;right:-10%;top:-20%'], ['lilac', 'b2', 'width:50vw;height:50vw;max-width:720px;max-height:720px;right:20%;top:28%'], ['butter', 'b3', 'width:42vw;height:42vw;max-width:600px;max-height:600px;left:-12%;bottom:-25%']]) +
      header(site, true) +
      `<div class="wrap hero"><p class="kicker">${amp(h.kicker)}</p><h1 class="h1">${amp(h.title)}<br>${accent(h.title_accent)}</h1><p class="lede">${amp(h.text)}</p>
       <div class="ctas"><a class="btn solid" href="#contact">${esc(h.cta_mission)}</a><a class="btn ghost" href="/lead.html">${esc(h.cta_lead)}</a></div></div>`;

    const sr = site.showreel || {};
    const vr = parseVideo(sr.vimeo_url);
    const reelMedia = vr && vr.type === 'vimeo'
      ? `<iframe src="https://player.vimeo.com/video/${vr.id}?autoplay=1&muted=1&loop=1&title=0&byline=0&portrait=0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="Showreel"></iframe>`
      : sr.file
        ? `<video src="${esc(sr.file)}" poster="${esc(sr.poster)}" autoplay muted loop playsinline controls preload="metadata" aria-label="Showreel"></video>`
        : sr.poster ? `<img src="${esc(sr.poster)}" alt="Showreel" style="width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:20px">` : '';
    if (!reelMedia) { $('#reel').style.display = 'none'; }
    $('#reel').innerHTML = `<div class="wrap">${reelMedia}<p>${amp(site.audiences)}</p></div>`;

    $('#sections').innerHTML = (videos.sections || []).map((s, i) => `
      <section id="${esc(s.anchor)}" class="light sec-title">${fx(BLOBSETS[i % BLOBSETS.length])}
        <div class="wrap"><div><p class="sec-kicker">${amp(s.kicker)}</p><h2 class="h2">${amp(s.title)}<br>${accent(s.title_accent)}</h2></div><p class="sec-pitch">${amp(s.pitch)}</p></div>
      </section>
      <section class="dark videos" aria-label="${esc(s.title)} ${esc(s.title_accent)}"><div class="wrap vgrid">${(s.videos || []).map((v) => `
        <a class="vcard" href="${esc(v.url)}" target="_blank" rel="noopener" data-video="${esc(v.url)}">
          <div class="vthumb"><img alt="" loading="lazy"${v.thumbnail ? ` src="${esc(v.thumbnail)}"` : ''}><span class="vplay">${PLAY}</span><span class="vtime">${esc(v.duration || '')}</span></div>
          <div><h3>${amp(v.title)}</h3><p>${amp(v.role)}</p></div>
        </a>`).join('')}</div></section>`).join('');

    const g = gallery;
    $('#galerie').innerHTML = fx([['rose', 'b2', 'width:760px;height:760px;right:-200px;top:-320px'], ['lilac', 'b3', 'width:560px;height:560px;left:-160px;bottom:-320px']]) +
      `<div class="wrap"><div><p class="sec-kicker">${amp(g.kicker)}</p><h2 class="h2">${amp(g.title)}<br>${accent(g.title_accent)}</h2></div><p class="sec-pitch">${amp(g.intro)}</p></div>`;
    $('#galerie-items').innerHTML = `<div class="wrap">${(g.projects || []).map((p) => `
      <article class="project${p.featured ? ' featured' : ''}">
        <div class="project-head"><div><h3>${amp(p.name)}</h3><p class="project-desc">${amp(p.description)}</p></div><p class="project-tags">${amp(p.tags)}</p></div>
        <div class="ggrid">${(p.items || []).map((it) => `
          <figure class="gitem${it.wide ? ' wide' : ''}"><div class="gimg">${it.image ? `<img src="${esc(it.image)}" alt="${esc(it.title)}" loading="lazy">` : ''}</div>
          <figcaption><span>${amp(it.title)}</span><span>${amp(it.category)}</span></figcaption></figure>`).join('')}</div>
      </article>`).join('')}</div>`;

    const c = site.contact;
    $('#contact').innerHTML = fx([['peach', 'b1', 'width:900px;height:900px;right:-260px;top:-260px'], ['butter', 'b2', 'width:640px;height:640px;left:10%;bottom:-320px']], false) +
      `<div class="wrap"><h2 class="h-contact">${amp(c.title)}<br>${accent(c.title_accent)}</h2>${contactLinks(site)}${footer(site)}</div>`;
    hydrateThumbs(document);
  }

  // ---------- Lead page ----------
  async function lead() {
    const [site, l] = await Promise.all([load('site'), load('lead')]);
    setMeta(site);
    document.title = `${site.name} · ${l.kicker}`;
    $('#lead-top').innerHTML =
      fx([['lilac', 'b2', 'width:820px;height:820px;right:-220px;top:-260px'], ['peach', 'b1', 'width:640px;height:640px;left:-220px;bottom:-280px']]) +
      header(site, false) +
      `<div class="wrap" style="padding-top:72px;padding-bottom:120px"><p class="sec-kicker">${amp(l.kicker)}</p><h1 class="h1" style="font-size:clamp(48px,7vw,108px)">${amp(l.title)}<br>${accent(l.title_accent)}</h1>
       <div class="stats">${(l.stats || []).map((s) => `<div class="stat"><b>${esc(s.value)}</b><span>${amp(s.label)}</span></div>`).join('')}</div></div>`;
    $('#lead-method').innerHTML = `<div class="wrap"><h2 class="h2" style="font-size:clamp(40px,5vw,64px)">${amp(l.method_title)}</h2>
      <ul class="steps">${(l.steps || []).map((s) => `<li><b>${amp(s.name)}</b><span>${amp(s.text)}</span></li>`).join('')}</ul></div>`;
    const li = site.contact.linkedin ? `<a href="${esc(site.contact.linkedin)}" target="_blank" rel="noopener">LinkedIn</a>` : '';
    $('#lead-contact').innerHTML = fx([['peach', 'b1', 'width:860px;height:860px;right:-260px;top:-260px']], false) +
      `<div class="wrap"><h2 class="h-contact" style="font-size:clamp(56px,9vw,136px)">${amp(l.contact_title)}<br>${accent(l.contact_accent)}</h2>${contactLinks(site, li)}${footer(site)}</div>`;
  }

  (document.body.dataset.page === 'lead' ? lead : home)().catch((e) => console.error(e));
})();
