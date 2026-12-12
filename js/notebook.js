// Mode switch: cream is the default, dark is opt-in and remembered.
// The inline script in <head> already applied a stored choice before first paint.
const themeToggle = document.querySelector('[data-theme-toggle]');
if (themeToggle) {
  const root = document.documentElement;
  const label = () => {
    const dark = root.dataset.theme === 'dark';
    themeToggle.setAttribute('aria-pressed', String(dark));
    const text = dark ? '切换到浅色模式' : '切换到深色模式';
    themeToggle.setAttribute('aria-label', text);
    themeToggle.title = text;
    // Read the token rather than duplicating the hex, so the phone chrome can
    // never drift away from the palette.
    const paper = getComputedStyle(root).getPropertyValue('--lab-paper').trim();
    if (paper) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', paper);
  };
  themeToggle.addEventListener('click', () => {
    const dark = root.dataset.theme === 'dark';
    if (dark) delete root.dataset.theme;
    else root.dataset.theme = 'dark';
    try { localStorage.setItem('lab-theme', dark ? 'light' : 'dark'); } catch {}
    label();
    document.querySelector('iframe.giscus-frame')?.contentWindow?.postMessage(
      { giscus: { setConfig: { theme: dark ? 'light' : 'dark' } } }, 'https://giscus.app'
    );
  });
  label();
}

const search = document.querySelector('#search');
if (search) {
  let category = '全部';
  const rows = [...document.querySelectorAll('[data-note]')];
  const filters = [...document.querySelectorAll('[data-filter]')];
  // Both views use the same nodes: search, selection and reading order survive the switch.
  const views = document.querySelector('.archive-views');
  if (views) {
    const list = document.querySelector('.archive-list');
    const buttons = views.querySelectorAll('button');
    const display = view => {
      list.dataset.view = view;
      buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === view)));
    };
    try { if (sessionStorage.getItem('archive-view') === 'list') display('list'); } catch {}
    buttons.forEach(button => button.addEventListener('click', () => {
      display(button.dataset.view);
      try { sessionStorage.setItem('archive-view', button.dataset.view); } catch {}
    }));
    views.hidden = false;
  }
  let textIndex = new Map();
  let indexRequest;
  const loadTextIndex = () => {
    if (indexRequest) return indexRequest;
    indexRequest = fetch('/search.xml').then(response => {
      if (!response.ok) throw new Error('Search index unavailable');
      return response.text();
    }).then(xml => {
      const documentIndex = new DOMParser().parseFromString(xml, 'application/xml');
      if (documentIndex.querySelector('parsererror')) throw new Error('Invalid search index');
      for (const entry of documentIndex.querySelectorAll('entry')) {
        const path = decodeURI(new URL(entry.querySelector('url').textContent, location.origin).pathname).replace(/index\.html$/, '');
        const content = entry.querySelector('content')?.textContent || '';
        const text = new DOMParser().parseFromString(content, 'text/html').body.textContent;
        textIndex.set(path, text.toLocaleLowerCase());
      }
      apply();
    }).catch(() => {
      const note = document.createElement('p');
      note.className = 'search-note';
      note.textContent = '正文搜索暂时不可用，仍可搜索标题、分类和技术关键词。';
      document.querySelector('.archive-controls').append(note);
    });
    return indexRequest;
  };
  const apply = () => {
    const query = search.value.trim().toLocaleLowerCase();
    let count = 0;
    for (const row of rows) {
      const path = decodeURI(new URL(row.querySelector('a').href).pathname).replace(/index\.html$/, '');
      const text = row.dataset.search.toLocaleLowerCase() + ' ' + (textIndex.get(path) || '');
      row.hidden = !(category === '全部' || row.dataset.category === category) || !text.includes(query);
      if (!row.hidden) count++;
    }
    document.querySelector('#result-count').textContent = `${count} 篇记录`;
    document.querySelector('#empty-state').hidden = count !== 0;
    if (query && !indexRequest) loadTextIndex();
  };
  filters.forEach(button => button.addEventListener('click', () => {
    category = button.dataset.filter;
    filters.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    apply();
  }));
  search.addEventListener('input', apply);
  document.querySelector('[data-reset-search]')?.addEventListener('click', () => {
    search.value = '';
    category = '全部';
    filters.forEach(item => item.setAttribute('aria-pressed', String(item.dataset.filter === category)));
    const url = new URL(location.href);
    url.searchParams.delete('q');
    history.replaceState(null, '', url);
    apply();
    search.focus();
  });
  search.value = new URLSearchParams(location.search).get('q') || '';
  apply();
  document.addEventListener('keydown', event => {
    if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName) && !document.activeElement.isContentEditable) {
      event.preventDefault();
      search.focus();
    }
  });
}
// One shared breakpoint for article, project and about-page disclosure navigation.
const compactNavigation = matchMedia('(max-width: 760px)');
const disclosures = [...document.querySelectorAll('[data-responsive-details]')];
const updateDisclosures = () => disclosures.forEach(details => { details.open = !compactNavigation.matches; });
updateDisclosures();
compactNavigation.addEventListener('change', updateDisclosures);
for (const details of disclosures) {
  details.querySelectorAll('a').forEach(link => link.addEventListener('click', () => {
    if (compactNavigation.matches) details.open = false;
  }));
}
const toc = document.querySelector('.toc details');
const tocNav = document.querySelector('.toc nav');
const links = [...document.querySelectorAll('.toc nav a')];
const tocLinks = new Map(links.map(link => [decodeURIComponent(link.hash.slice(1)), link]));
const sections = [...document.querySelectorAll('.prose h2, .prose h3')].filter(section => tocLinks.has(section.id));
if (sections.length) {
  /*! Chapter strip adapted from Bencho Step Player by Lorenzo Cabra (MIT).
   * Source: https://github.com/cabralorenzo/bencho/blob/2702ce8f983519794a9268bb61abd8c282b66fa7/blocks/step-player/StepPlayer.tsx
   * Notice: /licenses/bencho-card-swap.txt */
  const meter = document.querySelector('.toc-meter');
  const chapters = meter ? sections.filter(section => section.tagName === 'H2') : [];
  const steps = meter ? [...meter.children] : [];
  const end = meter && document.querySelector('.article-end');
  const summary = meter && meter.parentElement;
  const updateToc = () => {
    const headerBottom = document.querySelector('.site-header').getBoundingClientRect().bottom;
    const readingLine = Math.max(headerBottom + 24, innerHeight * .35);
    const chapterTops = [];
    let current;
    for (const section of sections) {
      const top = section.getBoundingClientRect().top;
      if (top <= readingLine) current = tocLinks.get(section.id);
      if (section === chapters[chapterTops.length]) chapterTops.push(top);
    }
    // Bencho's visited/full, current/filling, future/empty ink; scroll determines the fill, not a timer.
    if (meter) {
      const active = chapterTops.findLastIndex(top => top <= readingLine);
      const endTop = end.getBoundingClientRect().top;
      const docked = compactNavigation.matches && active >= 0 && endTop > headerBottom &&
        summary.getBoundingClientRect().bottom <= headerBottom;
      meter.toggleAttribute('data-docked', docked);
      if (docked) meter.style.setProperty('--chapter-dock', `${headerBottom}px`);
      if (meter.dataset.chapter !== String(active)) {
        meter.dataset.chapter = active;
        steps.forEach((step, i) => {
          step.dataset.state = i < active ? 'past' : i === active ? 'current' : 'ahead';
        });
      }
      if (active >= 0) {
        const start = chapterTops[active];
        const stop = chapterTops[active + 1] ?? endTop;
        const progress = Math.min(1, (readingLine - start) / Math.max(1, stop - start));
        steps[active].style.setProperty('--chapter-fill', progress);
      }
      meter.hidden = false;
    }
    links.forEach(link => {
      if (link === current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
    if (current && toc.open && matchMedia('(min-width: 761px)').matches) {
      const linkBox = current.getBoundingClientRect();
      const navBox = tocNav.getBoundingClientRect();
      if (linkBox.top < navBox.top) tocNav.scrollTop += linkBox.top - navBox.top;
      else if (linkBox.bottom > navBox.bottom) tocNav.scrollTop += linkBox.bottom - navBox.bottom;
    }
  };
  let pending = false;
  const scheduleToc = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; updateToc(); });
  };
  addEventListener('scroll', scheduleToc, {passive: true});
  addEventListener('resize', scheduleToc);
  addEventListener('load', scheduleToc);
  updateToc();
}

// A small checklist-style confirmation; the source code stays selectable.
for (const figure of document.querySelectorAll('.prose figure.highlight')) {
  const code = figure.querySelector('.code pre') || figure.querySelector('pre');
  const button = document.createElement('button');
  button.className = 'code-copy';
  button.type = 'button';
  button.setAttribute('aria-label', '复制这段代码');
  button.innerHTML = `<svg class="copy-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 5V4H4v12h1"/></svg>
    <svg class="copy-tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg><span>复制</span>`;
  const label = button.querySelector('span');
  const status = document.createElement('span');
  status.className = 'copy-status';
  status.setAttribute('role', 'status');
  let resetTimer;
  button.addEventListener('click', async () => {
    clearTimeout(resetTimer);
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.dataset.state = 'copied';
      label.textContent = '已复制';
      status.textContent = '代码已复制';
    } catch {
      delete button.dataset.state;
      label.textContent = '请手动复制';
      status.textContent = '无法访问剪贴板，请选中代码后手动复制';
    }
    resetTimer = setTimeout(() => {
      delete button.dataset.state;
      label.textContent = '复制';
      status.textContent = '';
    }, 2000);
  });
  figure.prepend(button, status);
}
const commentButton = document.querySelector('#load-comments');
if (commentButton) commentButton.addEventListener('click', () => {
  const script = document.createElement('script');
  script.src = 'https://giscus.app/client.js';
  script.async = true;
  script.crossOrigin = 'anonymous';
  for (const key of ['repo','repoId','category','categoryId','mapping','strict','emitMetadata','lang']) {
    const attribute = key.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase());
    script.setAttribute('data-' + attribute, commentButton.dataset[key]);
  }
  script.setAttribute('data-theme', document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  script.setAttribute('data-input-position', 'bottom');
  script.setAttribute('data-loading', 'lazy');
  script.addEventListener('error', () => { commentButton.disabled = false; commentButton.textContent = '重新加载评论'; script.remove(); });
  commentButton.disabled = true;
  commentButton.textContent = '正在加载…';
  script.addEventListener('load', () => commentButton.remove());
  document.querySelector('#giscus-wrap').append(script);
});

// Native details remains useful without JavaScript. Closing always stops sound;
// opening only reveals controls, it never starts a download or autoplay.
for (const player of document.querySelectorAll('[data-tuning-player]')) {
  player.addEventListener('toggle', () => {
    const video = player.querySelector('video');
    if (!player.open) video.pause();
  });
}

// The hint stays available without JS on narrow screens; with layout information
// only genuinely overflowing tables announce horizontal scrolling.
for (const region of document.querySelectorAll('.table-scroll')) {
  const hint = region.querySelector('.table-scroll-hint');
  if (!hint) continue;
  const update = () => { hint.hidden = region.scrollWidth > region.clientWidth ? false : true; };
  new ResizeObserver(update).observe(region);
  update();
}
