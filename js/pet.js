(() => {
  const pet = document.querySelector('#blog-pet');
  if (!pet) return;
  const workstation = pet.closest('.pet-workstation');
  const avatar = pet.querySelector('.pet-avatar');
  const header = document.querySelector('.site-header');
  const avatarLabel = avatar.getAttribute('aria-label');
  const stage = pet.querySelector('.pet-stage');
  const bubble = pet.querySelector('.pet-bubble');
  const restore = pet.querySelector('.pet-restore');
  const menu = pet.querySelector('.pet-menu');
  const menuToggle = pet.querySelector('.pet-menu-toggle');
  const quietButton = pet.querySelector('[data-pet-action="quiet"]');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const storageKey = 'jiangnan-blog-pet-v1';
  // Keep v2 manual positions, quiet and hidden preferences unchanged.
  // Automatic docking no longer chooses an overlapping corner as a fallback.
  const STORAGE_VERSION = 2;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(storageKey)) || {}; } catch { /* Storage may be disabled. */ }
  let hidden = saved.hidden === true;
  let quiet = saved.quiet === true;
  let drag = null;
  let lastDrag = -Infinity;
  let messageIndex = 0;
  let bubbleTimer, idleTimer, idlePoseTimer;
  let lastTap = -Infinity;
  // Small encouragements, shown by the "夸我一句" menu item.
  const praise = [
    '你已经做得很好了，别老觉得自己不够。',
    '这段代码今天比昨天顺眼多了。',
    '能坐下来解决问题的人，本来就不多。',
    '卡住不代表退步，你只是还没找到那个点。',
    '写得慢没关系，能跑通才算数。',
    '你今天至少推进了一点点，这就够了。'
  ];
  const messages = {
    首页: [
      '你好呀，我是小江。点我打招呼，拖我换位置。',
      '今天也一起把想法写进笔记吧。',
      '先看看项目，再读一篇复盘吧。',
      '右上角的「项目」里，有几个我自己也调了很久的东西。',
      '这里的文章都留着失败的部分，不只写结论。',
      '拖着我到处走也行，我会记住你放的位置。'
    ],
    项目: [
      '好方案得跑起来，还得能回退。',
      '每个项目，都藏着一些现场才会遇到的问题。',
      '奖项是结果，真正花时间的是调不通的那几周。',
      '看项目时值得多问一句：这段代码谁写的、证据在哪。',
      '硬编码能跑通，但换台车就得重来，这不算通用方案。'
    ],
    文章: [
      '慢慢读，遇到喜欢的段落可以停一会儿。',
      '失败的过程，往往比结论更有用。',
      '我陪着的时候不出声，除非你想聊两句。',
      '长文可以直接看目录跳章节，不用从头读。',
      '读到代码块，可以点右上角复制。',
      '看完有想法的话，页尾可以留言。'
    ],
    关于: [
      '很高兴认识你。江南的联系方式就在这页。',
      '欢迎来聊机器人、视觉，或者一个新想法。',
      '他现在的方向是机器人系统与 AI 应用。',
      '想合作或者只是交流，邮箱都在这一页。',
      '这页写的是他在项目里具体做了什么。'
    ]
  };
  // Time-aware first greeting, then the page-specific pool takes over.
  const timeGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 5) return '这么晚还没睡？我陪你一会儿。';
    if (hour < 9) return '早上好，今天想先从哪篇看起？';
    if (hour < 12) return '上午好，慢慢看，不着急。';
    if (hour < 14) return '中午了，记得先吃点东西。';
    if (hour < 18) return '下午好，接着看吧。';
    if (hour < 23) return '晚上好，今天也辛苦啦。';
    return '夜深了，别熬太晚。';
  };
  let firstLine = true;
  const placeBubble = () => {
    const box = pet.getBoundingClientRect();
    for (const [overlay, className] of [[bubble, 'bubble-below'], [menu, 'menu-below']]) {
      if (overlay.hidden) continue;
      const width = overlay.offsetWidth;
      const viewportWidth = document.documentElement.clientWidth;
      const x = Math.max(12, Math.min(box.left + (box.width - width) / 2, viewportWidth - width - 12));
      overlay.style.left = `${x - box.left}px`;
      if (pet.classList.contains('is-flow')) {
        pet.classList.remove(className);
        overlay.style.top = 'auto';
        overlay.style.bottom = 'calc(100% + 8px)';
        continue;
      }
      const below = box.top < overlay.offsetHeight + 16;
      pet.classList.toggle(className, below);
      const y = below ? box.bottom + 8 : box.top - overlay.offsetHeight - 8;
      overlay.style.bottom = 'auto';
      overlay.style.top = `${Math.max(12, Math.min(y, innerHeight - overlay.offsetHeight - 12)) - box.top}px`;
    }
  };
  const topLimit = () => {
    const bar = header ? header.getBoundingClientRect() : null;
    // Keep her out from under the sticky nav so she can never sit on top of it.
    return Math.max(10, (bar && bar.bottom > 0 ? bar.bottom : 0) + 8);
  };
  const position = (x, y) => {
    const box = pet.getBoundingClientRect();
    pet.style.left = `${Math.max(10, Math.min(x, innerWidth - box.width - 10))}px`;
    pet.style.top = `${Math.max(topLimit(), Math.min(y, innerHeight - box.height - 10))}px`;
    pet.style.right = 'auto';
    pet.style.bottom = 'auto';
    placeBubble();
  };
  // ---- Docking -----------------------------------------------------------
  // A fixed bottom-right corner parked her on top of the home sidebar and on
  // article tables of contents. Docking measures the page instead: it prefers
  // the empty margin outside the text column, then whichever corner she covers
  // least, and shrinks her rather than sit on something a reader needs.
  const PROTECTED = 'h1,h2,h3,h4,h5,h6,p,li,dt,dd,time,img,table,pre,blockquote,figcaption,footer,input,textarea,select,button,summary,a,.toc,.lab-repro,.mini-project,.home-aside,.profile-grid';
  // Two tiers, because not all pixels cost the same. Losing a link or a whole
  // sidebar card is a real defect; grazing a paragraph's last character is not.
  const CRITICAL = 'a,button,input,textarea,select,label,summary,.toc,.home-aside,.profile-grid,.mini-project,.lab-repro';
  let userMoved = false;   // once you drag her somewhere, docking stops arguing
  let dockBand = null;     // the range she may stroll in without leaving her spot
  const protectedRects = () => {
    const rects = [];
    const scrolled = scrollY;
    for (const el of document.querySelectorAll(PROTECTED)) {
      if (pet.contains(el) || workstation?.contains(el)) continue;
      // A sidebar card already contains the links inside it, so counting both
      // would multiply the same pixels and skew the choice.
      if (el.querySelector('a,button')) continue;
      const box = el.getBoundingClientRect();
      if (box.width < 3 || box.height < 3) continue;
      rects.push({
        l: box.left, r: box.right,
        t: box.top + scrolled, b: box.bottom + scrolled,
        w: el.matches(CRITICAL) || el.closest(CRITICAL) ? 1000 : 1
      });
    }
    return rects;
  };
  const textColumn = () => {
    const box = document.querySelector('.reading-layout') || document.querySelector('main');
    if (!box) return {left: 0, right: 0};
    const r = box.getBoundingClientRect();
    return {left: Math.max(0, r.left), right: Math.max(0, innerWidth - r.right)};
  };
  const scrollSamples = maxScroll => {
    const out = [0];
    for (let s = 600; s < maxScroll; s += 600) out.push(s);
    if (maxScroll > 0) out.push(maxScroll);
    return out;
  };
  const coverScore = (x, y, w, h, rects, samples) => {
    // Score the silhouette rather than the square: the artwork's corners are empty.
    const left = x + w * .12, right = x + w * .9;
    const top = y + w * .03, bottom = y + w * .97;
    let critical = 0, cosmetic = 0;
    for (const s of samples) {
      const t = top + s, b = bottom + s;
      for (const q of rects) {
        const oy = Math.min(b, q.b) - Math.max(t, q.t);
        if (oy <= 0) continue;
        const ox = Math.min(right, q.r) - Math.max(left, q.l);
        if (ox <= 0) continue;
        const area = ox * oy;
        if (q.w > 1) critical += area; else cosmetic += area;
      }
      const tt = y + h - 34 + s, tb = y + h + s;   // her buttons are real targets too
      for (const q of rects) {
        const oy = Math.min(tb, q.b) - Math.max(tt, q.t);
        if (oy <= 0) continue;
        const ox = Math.min(x + w, q.r) - Math.max(x, q.l);
        if (ox > 0) (q.w > 1 ? critical += ox * oy : cosmetic += ox * oy * .5);
      }
    }
    return {critical, cosmetic, total: critical * 1000 + cosmetic};
  };
  const leaveFlow = () => {
    if (!pet.classList.contains('is-flow')) return;
    const box = pet.getBoundingClientRect();
    pet.classList.remove('is-flow');
    workstation?.classList.add('is-vacant');
    pet.style.width = `${box.width}px`;
    position(box.x, box.y);
  };
  const dockInFlow = () => {
    pet.classList.add('is-flow');
    workstation?.classList.remove('is-vacant');
    for (const name of ['left', 'top', 'right', 'bottom', 'width']) pet.style.removeProperty(name);
    dockBand = null;
    placeBubble();
  };
  const dock = () => {
    if (hidden) return;
    // The reading map already has a seated guide. Don't float a second one over it.
    if (innerWidth <= 760 || document.getElementById('reading-map')) { dockInFlow(); return; }
    const column = textColumn();
    const maxW = Math.min(170, Math.floor((innerHeight - 80) * 2 / 3));
    const rects = protectedRects();
    const samples = scrollSamples(Math.max(0, document.documentElement.scrollHeight - innerHeight));
    const widths = [maxW, Math.round(maxW * .87), Math.round(maxW * .74), Math.round(maxW * .62)]
      .filter((w, i, all) => w >= 88 && all.indexOf(w) === i);
    // A real clear side margin is required. The old least-bad overlapping corner
    // is no longer an automatic fallback; the page has a dedicated paper edge.
    for (const w of widths) {
      for (const side of ['right', 'left']) {
        const space = column[side];
        if (space < w + 12) continue;
        pet.style.width = `${w}px`;
        const h = pet.offsetHeight || Math.round(w * 1.21);
        const x = side === 'right' ? innerWidth - w - 10 : 10;
        const y = Math.max(topLimit(), innerHeight - h - 18);
        const score = coverScore(x, y, w, h, rects, samples);
        if (score.total !== 0) continue;
        leaveFlow();
        pet.style.width = `${w}px`;
        dockBand = side === 'right'
          ? {min: innerWidth - space + 2, max: innerWidth - w - 10}
          : {min: 10, max: Math.max(10, space - w - 2)};
        position(x, y);
        return;
      }
    }
    dockInFlow();
  };
  const save = () => {
    const box = pet.getBoundingClientRect();
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        v: STORAGE_VERSION, auto: !userMoved,
        hidden, quiet,
        x: Math.round(box.x), y: Math.round(box.y),
        w: hidden ? undefined : Math.round(box.width)
      }));
    } catch { /* The pet still works without persistence. */ }
  };
  const closeMenu = () => {
    menu.hidden = true;
    menuToggle.setAttribute('aria-expanded', 'false');
  };
  // One pose lane owns every gesture, sleep transition and locomotion. Cancelling
  // it invalidates its timer before another action can change the visible pose.
  const visual = pet.querySelector('.pet-visual');
  const sprite = pet.querySelector('.pet-sprite');
  const REST_POSE = 20;
  let motion = 'idle', pose = REST_POSE, motionToken = 0, motionTimer, motionRaf, bodyAnimation;
  let pendingAction = null;
  const animated = () => !quiet && !reducedMotion.matches;
  const gestureAtlases = [
    {name: 'look', ready: false},
    {name: 'yawn', ready: false},
    {name: 'cheer', ready: false}
  ];
  const FRAME_MS = 1000 / 48;
  const SMOOTH_COLUMNS = 8;
  // [start pose, end pose, number of distinct inbetweens]. The atlas builder
  // reads this table too. Both directions use the same drawings, in reverse.
  const SMOOTH_EDGES = {
    "read": [[20,23,7], [23,4,10], [4,24,9], [24,5,10], [5,6,10], [5,7,11]],
    "stretch": [[20,25,7], [25,8,8], [8,9,14], [9,47,14], [47,27,4], [9,27,14], [27,26,11], [26,10,11], [27,21,12], [21,20,8], [47,25,5], [9,25,5], [25,21,5]],
    "nap": [[20,25,3], [25,8,3], [8,16,9], [16,42,9], [16,23,9], [42,28,6], [23,28,6], [28,29,6], [29,43,6], [43,30,5], [29,30,6], [30,17,6], [17,18,7], [23,20,6], [25,21,5], [21,20,6]]
  };
  const smoothAtlases = {};
  let inbetween;
  for (const [name, pairs] of Object.entries(SMOOTH_EDGES)) {
    const edges = new Map();
    let offset = 0;
    for (const [a, b, count] of pairs) {
      const edge = {a, b, count, offset};
      edges.set(`${a}:${b}`, edge);
      edges.set(`${b}:${a}`, edge);
      offset += count;
    }
    smoothAtlases[name] = {name, edges, rows: Math.ceil(offset / SMOOTH_COLUMNS), ready: false};
  }
  const smoothUrl = name => `/img/pet/field-notes/${name}-48.webp`;
  const smoothAtlas = name => smoothAtlases[name === 'napping' || name === 'waking' ? 'nap' : name];
  const loadSmooth = atlas => {
    if (!atlas || atlas.requested) return;
    atlas.requested = true;
    const image = new Image();
    image.src = smoothUrl(atlas.name);
    image.decode().then(() => { atlas.ready = true; }, () => {});
  };
  const paintInbetween = (atlas, edge, cell) => {
    if (inbetween?.edge === edge && inbetween.cell === cell) return;
    inbetween = {atlas, edge, cell};
    const index = edge.offset + cell - 1;
    sprite.style.backgroundImage = `url('${smoothUrl(atlas.name)}')`;
    sprite.style.backgroundSize = `${SMOOTH_COLUMNS * 100}% ${atlas.rows * 100}%`;
    sprite.style.backgroundPosition = `${index % SMOOTH_COLUMNS * 100 / (SMOOTH_COLUMNS - 1)}% ${Math.floor(index / SMOOTH_COLUMNS) * 100 / (atlas.rows - 1)}%`;
    // The atlas already has the shoe correction baked into the pixel data.
    sprite.style.translate = 'none';
    sprite.dataset.inbetween = `${atlas.name}:${edge.a}:${edge.b}:${cell}`;
  };
  const paintPose = (layer, frame) => {
    if (frame >= 44) {
      const index = frame - 44;
      layer.style.backgroundImage = `url('/img/pet/field-notes/${gestureAtlases[Math.floor(index / 2)].name}.webp')`;
      layer.style.backgroundSize = '200% 100%';
      layer.style.backgroundPosition = `${index % 2 * 100}% 0`;
      return;
    }
    if (frame >= 42) {
      layer.style.backgroundImage = "url('/img/pet/field-notes/nap.webp')";
      layer.style.backgroundSize = '200% 100%';
      layer.style.backgroundPosition = `${(frame - 42) * 100}% 0`;
      return;
    }
    if (frame >= 36) {
      layer.style.backgroundImage = "url('/img/pet/field-notes/jump-contacts.webp')";
      const index = frame - 36;
      layer.style.backgroundSize = '300% 200%';
      layer.style.backgroundPosition = `${index % 3 * 50}% ${Math.floor(index / 3) * 100}%`;
      return;
    }
    const bridge = frame >= 20, index = bridge ? frame - 20 : frame;
    layer.style.backgroundImage = `url('/img/pet/field-notes/${bridge ? 'transitions' : 'actions'}.webp')`;
    layer.style.backgroundSize = bridge ? '400% 400%' : '400% 500%';
    layer.style.backgroundPosition = `${index % 4 * 100 / 3}% ${Math.floor(index / 4) * (bridge ? 100 / 3 : 25)}%`;
  };
  // One opaque pose only: even a 32ms old/new overlap produced double outlines.
  // Continuity comes from the authored inbetweens and their hold time, not fades.
  const setPose = frame => {
    if (frame === pose && !inbetween) return;
    if (inbetween) {
      inbetween = null;
      sprite.style.removeProperty('translate');
      delete sprite.dataset.inbetween;
    }
    pose = frame;
    paintPose(sprite, frame);
    if (pet.dataset.pose !== String(frame)) pet.dataset.pose = String(frame);
  };
  const setMotion = name => {
    motion = name;
    pet.dataset.motion = name;
    for (const state of ['sleeping', 'napping', 'waking', 'dragging', 'flying']) {
      pet.classList.toggle(`is-${state}`, name === state);
    }
    pet.classList.toggle('is-walking', ['walk-start', 'walking', 'walk-stop'].includes(name));
  };
  const cancelMotion = () => {
    const transform = getComputedStyle(visual).transform;
    ++motionToken;
    clearTimeout(motionTimer);
    cancelAnimationFrame(motionRaf);
    bodyAnimation?.cancel();
    bodyAnimation = null;
    visual.style.removeProperty('transform');
    return transform;
  };
  const rest = () => {
    cancelMotion();
    pendingAction = null;
    setMotion('idle');
    pet.dataset.phase = 'rest';
    setPose(REST_POSE);
  };
  // Each step is [pose, milliseconds, phase, optional transform, easing].
  const run = (name, steps, {end = 'idle', done, smooth = smoothAtlas(name)} = {}) => {
    const interrupted = inbetween;
    loadSmooth(smooth);
    let from = cancelMotion();
    const token = motionToken;
    setMotion(name);
    const finish = () => {
      bodyAnimation?.cancel();
      bodyAnimation = null;
      setMotion(end);
      pet.dataset.phase = 'rest';
      if (end === 'sleeping') setPose(18);
      else if (end === 'idle') setPose(REST_POSE);
      done?.();
    };
    const show = ([frame, , phase = 'perform']) => {
      pet.dataset.phase = phase;
      setPose(frame);
    };
    if (name === 'jump') {
      // Jump poses and body movement share one clock and one animation. Using
      // absolute phase boundaries avoids adding a display frame at every seam.
      const duration = steps.reduce((sum, step) => sum + step[1], 0);
      const keyframes = [{transform: from, offset: 0}];
      let endTime = 0;
      const cuts = steps.map(([, ms, , transform = 'none', easing = 'linear']) => {
        keyframes.at(-1).easing = easing;
        endTime += ms;
        keyframes.push({transform, offset: endTime / duration});
        return endTime;
      });
      bodyAnimation = visual.animate(keyframes, {duration, fill: 'both'});
      bodyAnimation.pause();
      bodyAnimation.currentTime = 0;
      const began = performance.now();
      let index = 0;
      show(steps[0]);
      const tick = now => {
        if (token !== motionToken) return;
        const elapsed = Math.max(0, now - began);
        if (elapsed >= duration) { finish(); return; }
        bodyAnimation.currentTime = elapsed;
        const next = cuts.findIndex(endTime => elapsed < endTime);
        if (next !== index) { index = next; show(steps[index]); }
        motionRaf = requestAnimationFrame(tick);
      };
      motionRaf = requestAnimationFrame(tick);
      return;
    }
    const edgeBetween = (a, b) => decodedAtlases === 2 && smooth?.ready && smooth.edges.get(`${a}:${b}`);
    const advance = (atlas, edge, duration, began, nextCell, next) => {
      const endsAt = began + duration;
      const tick = now => {
        if (token !== motionToken || now >= endsAt) return;
        if (now >= began) {
          const drawing = nextCell(Math.floor((now - began) / FRAME_MS));
          if (drawing > 0 && drawing <= edge.count) paintInbetween(atlas, edge, drawing);
        }
        motionRaf = requestAnimationFrame(tick);
      };
      motionRaf = requestAnimationFrame(tick);
      motionTimer = setTimeout(() => { if (token === motionToken) next(); }, Math.max(0, endsAt - performance.now()));
    };
    // During a reading or breathing hold there are no sprite writes. Follow a
    // real-time clock only for the moving part, then land on the anchor drawing.
    let index = 0;
    const step = () => {
      if (token !== motionToken) return;
      cancelAnimationFrame(motionRaf);
      if (index === steps.length) { finish(); return; }
      const current = steps[index++];
      const [frame, ms, , target = 'none', easing = 'ease-out'] = current;
      show(current);
      if (from !== target) {
        bodyAnimation?.cancel();
        bodyAnimation = visual.animate([{transform: from}, {transform: target}], {duration: ms, easing, fill: 'both'});
        from = target;
      }
      const edge = edgeBetween(frame, steps[index]?.[0]);
      if (!edge) { motionTimer = setTimeout(step, ms); return; }
      const slots = Math.min(edge.count, Math.max(1, Math.floor(ms / FRAME_MS) - 1));
      const duration = slots * FRAME_MS;
      const beginsAt = performance.now() + ms - duration;
      motionTimer = setTimeout(() => {
        if (token !== motionToken) return;
        advance(smooth, edge, duration, beginsAt, i => {
          const cell = Math.min(edge.count, Math.round((i + 1) * (edge.count + 1) / (slots + 1)));
          return frame === edge.a ? cell : edge.count + 1 - cell;
        }, step);
      }, Math.max(0, ms - duration - FRAME_MS));
    };
    const start = () => {
      cancelAnimationFrame(motionRaf);
      const [first, ms, phase] = steps[0];
      const edge = edgeBetween(pose, first);
      if (!edge) { step(); return; }
      // When putting the book/arm away from a held pose, spend part of the
      // first hold getting there instead of cutting directly to that pose.
      const slots = Math.min(edge.count, 3);
      const elapsed = slots * FRAME_MS;
      const direction = pose === edge.a ? 1 : -1;
      pet.dataset.phase = phase || 'recover';
      steps = [[first, ms - elapsed / 2, phase, ...steps[0].slice(3)], ...steps.slice(1)];
      advance(smooth, edge, elapsed, performance.now(), i => {
        const cell = Math.round((i + 1) * (edge.count + 1) / (slots + 1));
        return direction === 1 ? cell : edge.count + 1 - cell;
      }, step);
    };
    if (!interrupted || !smooth?.ready) { start(); return; }
    // A click in the middle of a drawing sequence continues to the requested
    // anchor if it is on this edge; otherwise rewind to the last anchor first.
    const {atlas, edge, cell} = interrupted;
    const first = steps[0][0];
    const anchor = first === edge.a || first === edge.b ? first : pose;
    const endCell = anchor === edge.a ? 0 : edge.count + 1;
    const direction = Math.sign(endCell - cell);
    if (from !== 'none') visual.style.transform = from;
    advance(atlas, edge, Math.abs(endCell - cell) * FRAME_MS, performance.now(), i => cell + direction * i, () => {
      visual.style.removeProperty('transform');
      setPose(anchor);
      start();
    });
  };
  // Both atlases must decode before replacing the neutral fallback. The rest
  // image is exactly the first cell of the transition sheet.
  let decodedAtlases = 0;
  for (const name of ['actions', 'transitions']) {
    const atlas = new Image();
    atlas.fetchPriority = 'low';
    atlas.decoding = 'async';
    atlas.onload = async () => {
      try { await atlas.decode(); } catch { return; }
      if (++decodedAtlases !== 2) return;
      paintPose(sprite, pose);
      sprite.hidden = false;
      pet.classList.add('has-motions');
    };
    atlas.src = `/img/pet/field-notes/${name}.webp`;
  }

  // Missing or still loading jump art must not hide the other actions.
  const jumpAtlas = new Image();
  let jumpAtlasReady = false;
  jumpAtlas.fetchPriority = 'low';
  jumpAtlas.src = '/img/pet/field-notes/jump-contacts.webp';
  jumpAtlas.decode().then(() => { jumpAtlasReady = true; }, () => {});

  const napAtlas = new Image();
  let napAtlasReady = false;
  napAtlas.fetchPriority = 'low';
  napAtlas.src = '/img/pet/field-notes/nap.webp';
  napAtlas.decode().then(() => { napAtlasReady = true; }, () => {});

  for (const gesture of gestureAtlases) {
    const atlas = new Image();
    atlas.fetchPriority = 'low';
    atlas.src = `/img/pet/field-notes/${gesture.name}.webp`;
    atlas.decode().then(() => { gesture.ready = true; }, () => {});
  }

  const ACTIONS = {
    wave: {steps: [[21, 110, 'prepare'], [22, 120, 'prepare'], [0, 125], [1, 145], [2, 145], [1, 160], [2, 150], [1, 175], [0, 115, 'recover'], [22, 110, 'recover'], [21, 105, 'recover'], [20, 120, 'recover']]},
    read: {steps: [[20, 160, 'prepare'], [23, 220], [4, 180], [24, 210], [5, 720], [6, 220], [5, 650], [7, 360], [5, 220, 'recover'], [24, 225, 'recover'], [4, 195, 'recover'], [23, 190, 'recover'], [20, 300, 'recover']]},
    stretch: {steps: [[20, 160, 'prepare'], [25, 180], [8, 330], [9, 320], [27, 230], [26, 225, 'perform', 'scale(.997, 1.01)'],
      [10, 720, 'perform', 'scale(.987, 1.025)'], [26, 240, 'recover', 'scale(.995, 1.01)'], [27, 270, 'recover'], [21, 180, 'recover'], [20, 250, 'recover']]},
    yawn: {steps: [[20, 90, 'prepare'], [25, 150], [8, 200], [9, 130], [46, 480], [47, 230, 'recover'], [25, 105, 'recover'], [21, 120, 'recover'], [20, 190, 'recover']]},
    nod: {steps: [[20, 100, 'prepare', 'scale(1, 1.004)'], [31, 115, 'perform', 'rotate(1deg) scale(1, .987)'], [20, 200, 'recover']]},
    'look-around': {steps: [[20, 80, 'prepare'], [44, 415], [31, 90], [45, 395], [20, 160, 'recover']]},
    shrug: {steps: [[21, 130, 'prepare'], [22, 285, 'perform', 'scale(1.016, .991)'], [21, 150, 'recover'], [20, 135, 'recover']]},
    perk: {steps: [[31, 95, 'prepare', 'scale(1.008, .989)'], [20, 135, 'perform', 'scale(.993, 1.024)'], [20, 210, 'recover']]},
    cheer: {steps: [[21, 105, 'prepare'], [48, 145, 'prepare', 'scale(1.006, .994)'], [49, 470, 'perform', 'scale(.996, 1.01)'], [48, 140, 'recover'], [21, 115, 'recover'], [20, 175, 'recover']]},
    jump: {steps: [[20, 45, 'prepare', 'scale(1.008, .986)', 'ease-out'],
      [28, 87, 'prepare', 'scale(1.024, .965)', 'ease-out'], [39, 48, 'push', 'none', 'ease-in'],
      [36, 78, 'airborne', 'translateY(-10.8%)', 'cubic-bezier(.33,.44,.67,.77)'],
      [37, 87, 'airborne', 'translateY(-15%)', 'cubic-bezier(.33,.67,.67,1)'],
      [37, 70, 'airborne', 'translateY(-12.3%)', 'cubic-bezier(.33,0,.67,.33)'],
      [38, 95, 'airborne', 'none', 'cubic-bezier(.33,.20,.67,.53)'],
      [40, 50, 'land', 'scale(1.023, .97)', 'ease-out'], [28, 60, 'land', 'scale(1.012, .983)', 'ease-in-out'],
      [41, 105, 'recover', 'none', 'ease-out'], [20, 85, 'recover']]}
  };
  // Mid-action replies first put the book/hand away instead of teleporting from
  // an open-book or raised-arm pose. A second request replaces, not extends, it.
  const walkPlant = () => jumpAtlasReady ? 41 : 28; // Both feet align with the neutral pose.
  const settleSteps = () => [[jumpAtlasReady ? 40 : 28, 80, 'land', 'scale(1.023, .968)'],
    [28, 75, 'land', 'scale(1.012, .984)'], [walkPlant(), 115, 'recover'], [20, 150, 'recover']];
  const walkRecovery = () => [[walkPlant(), 115, 'plant', 'scale(1.008, .99)'], [20, 120, 'recover']];
  const recoverySteps = () => {
    if (['walk-start', 'walking', 'walk-stop'].includes(motion)) {
      return pose === REST_POSE ? [] : walkRecovery();
    }
    if (inbetween && pose === REST_POSE && ['read', 'stretch'].includes(motion)) {
      return [[REST_POSE, 40, 'recover']];
    }
    if (motion === 'read' && pose !== REST_POSE) {
      const closing = [[24, 125, 'recover'], [4, 100, 'recover'], [23, 100, 'recover'], [20, 95, 'recover']];
      if (smoothAtlases.read.ready && [6, 7].includes(pose)) return [[5, 95, 'recover'], ...closing];
      return pose === 23 ? closing.slice(2) : pose === 4 ? closing.slice(1) : closing;
    }
    if ((motion === 'yawn' && [25, 8, 9, 46, 47].includes(pose))
      || (motion === 'stretch' && [25, 8, 9, 47].includes(pose))) {
      return [...(pose !== 25 && gestureAtlases[1].ready ? [[47, 125, 'recover']] : []), [25, 100, 'recover'], [21, 100, 'recover'], [20, 85, 'recover']];
    }
    if (motion === 'stretch' && [10, 26, 27].includes(pose)) {
      return [...(pose !== 27 ? [[26, 125, 'recover', 'scale(.997, 1.01)']] : []), [27, 115, 'recover'], [21, 105, 'recover'], [20, 85, 'recover']];
    }
    if (pose === 44 || pose === 45) return [[31, 85, 'recover'], [20, 85, 'recover']];
    if (motion === 'cheer' && pose !== REST_POSE) {
      return [...(pose === 49 ? [[48, 125, 'recover']] : pose === 10 ? [[22, 125, 'recover']] : []), [21, 110, 'recover'], [20, 85, 'recover']];
    }
    if ([0, 1, 2, 3, 22].includes(pose)) return [[22, 100, 'recover'], [21, 95, 'recover'], [20, 85, 'recover']];
    if (pose === 21) return [[21, 75, 'recover'], [20, 75, 'recover']];
    return [];
  };
  const finishPending = () => {
    const next = pendingAction;
    pendingAction = null;
    if (next) play(next);
  };
  let flight = null, wanderTimer, walkRaf, walkPosition;
  const stopWalk = (reset = true) => {
    cancelAnimationFrame(walkRaf);
    walkRaf = null;
    if (walkPosition) {
      pet.style.removeProperty('translate');
      position(walkPosition.x, walkPosition.y);
      walkPosition = null;
    }
    if (reset && ['walk-start', 'walking', 'walk-stop'].includes(motion)) rest();
  };
  const stopWalkForMenu = () => {
    if (!['walk-start', 'walking', 'walk-stop'].includes(motion)) return;
    stopWalk(false);
    const recovery = recoverySteps();
    if (recovery.length) run('recovering', recovery, {done: finishPending});
    else rest();
  };
  const stopFlight = () => {
    if (flight) cancelAnimationFrame(flight.raf);
    flight = null;
    if (motion === 'flying') {
      pet.style.removeProperty('--pet-lift-angle');
      rest();
    }
  };
  const play = name => {
    if (hidden || drag || document.hidden) return;
    if (['sleeping', 'napping', 'waking'].includes(motion)) {
      pendingAction = name; // Latest intent wins; never replay a backlog of clicks.
      wake();
      return;
    }
    if (['recovering', 'jump', 'flying', 'settle'].includes(motion)) { pendingAction = name; return; }
    const recovery = animated() && name !== 'settle' ? recoverySteps() : [];
    stopWalk(false); // Preserve the visible gait pose for its planted recovery.
    stopFlight();
    if (name === 'nap' && !recovery.length) { nap(); return; }
    if (!animated()) { rest(); return; }
    if (recovery.length) {
      pendingAction = name;
      run('recovering', recovery, {done: finishPending, smooth: smoothAtlas(motion)});
      return;
    }
    if (name === 'stroll') { rest(); wander(); return; }
    const action = name === 'settle' ? settleSteps() : ACTIONS[name].steps;
    let steps = name === 'jump' && !jumpAtlasReady
      ? action.map(([frame, ...step]) => [frame === 41 ? 20 : frame >= 36 ? 28 : frame, ...step])
      : name === 'look-around' && !gestureAtlases[0].ready ? [[20, 100], [31, 95], [20, 160, 'recover']] : action;
    if (name === 'yawn' && !gestureAtlases[1].ready) {
      steps = [[20, 90, 'prepare'], [25, 150], [8, 200], [9, 540], [25, 190, 'recover'], [21, 120, 'recover'], [20, 190, 'recover']];
    }
    if (name === 'stretch' && gestureAtlases[1].ready) {
      steps = [...steps.slice(0, 4), [47, 95, 'prepare'], ...steps.slice(4)];
    }
    if (name === 'cheer' && !gestureAtlases[2].ready) {
      steps = [[21, 105, 'prepare'], [22, 145, 'prepare'], [10, 470, 'perform', 'scale(.996, 1.01)'], [22, 140, 'recover'], [21, 115, 'recover'], [20, 175, 'recover']];
    }
    run(name, steps, {done: ['jump', 'settle'].includes(name) ? finishPending : undefined});
  };
  const canIdle = () => !hidden && animated() && !document.hidden && !drag && !flight && menu.hidden && motion === 'idle';
  const wander = () => {
    clearTimeout(wanderTimer);
    wanderTimer = setTimeout(wander, 25000 + Math.random() * 20000);
    if (!canIdle() || pet.classList.contains('is-flow')) return;
    const box = pet.getBoundingClientRect();
    const lane = dockBand || {min: 10, max: Math.max(10, innerWidth - box.width - 10)};
    const distance = 60 + Math.random() * 140;
    const direction = Math.random() < .5 ? -1 : 1;
    let targetX = box.x + direction * distance;
    if (targetX < lane.min || targetX > lane.max) targetX = box.x - direction * distance;
    targetX = Math.max(lane.min, Math.min(targetX, lane.max));
    if (Math.abs(targetX - box.x) < 12) { play('look-around'); return; }
    pet.classList.toggle('face-right', targetX > box.x);
    run('walk-start', [[walkPlant(), 60, 'prepare', 'scale(1.008, .991)'], [walkPlant(), 50, 'prepare']], {end: 'walking', done: () => {
      const began = performance.now();
      const dx = targetX - box.x;
      // Use one set of drawings. The planted leg passes under the body as the
      // other leg swings forward; end on the next contact, not a random phase.
      const gait = [14, 15, 12, 13];
      const count = gait.length * Math.max(1, Math.round(Math.abs(dx) / (box.width * .19))) + 1;
      const beat = 120;
      const token = motionToken;
      setPose(gait[0]);
      pet.dataset.phase = 'perform';
      const step = now => {
        if (token !== motionToken) return;
        const progress = Math.min(count, (now - began) / beat);
        const remaining = count - progress;
        const travelled = progress < 1 ? progress ** 2 / 2
          : remaining < 1 ? count - 1 - remaining ** 2 / 2 : progress - .5;
        const offset = dx * travelled / (count - 1);
        walkPosition = {x: box.x + offset, y: box.y};
        if (progress < count) {
          pet.style.translate = `${offset}px`;
          // A small weight transfer peaks between drawing swaps, not on them.
          visual.style.transform = `scale(1, ${1 + Math.sin(Math.PI * (progress % 1)) * .008})`;
          if (!bubble.hidden) placeBubble();
          setPose(gait[Math.floor(progress) % gait.length]);
          walkRaf = requestAnimationFrame(step);
          return;
        }
        stopWalk(false);
        run('walk-stop', walkRecovery(), {done: save});
      };
      walkRaf = requestAnimationFrame(step);
    }});
  };

  const nap = () => {
    clearTimeout(idleTimer);
    clearTimeout(bubbleTimer);
    pendingAction = null;
    stopWalk();
    stopFlight();
    bubble.hidden = true;
    avatar.setAttribute('aria-label', '小江正在打盹；点击唤醒，也可拎起拖动或用方向键移动');
    if (!animated()) {
      cancelMotion();
      setMotion('sleeping');
      setPose(18);
      return;
    }
    const intro = smoothAtlases.nap.ready ? [[20, 80, 'drowsy'], [25, 80, 'drowsy']] : [[25, 160, 'drowsy']];
    run('napping', [...intro, [8, 285, 'drowsy'], [16, 405, 'drowsy'],
      [napAtlasReady ? 42 : 23, 145, 'crouch'], [28, 150, 'crouch'], [29, 135, 'crouch'],
      ...(napAtlasReady ? [[43, 115, 'crouch']] : []), [30, 145, 'sit', 'scale(1.01, .982)'],
      [17, 320, 'sit'], [18, 420, 'doze']], {end: 'sleeping'});
  };
  const wake = () => {
    clearTimeout(idleTimer);
    if (!hidden && !quiet && !document.hidden) idleTimer = setTimeout(() => {
      if (canIdle()) play('nap');
      else if (!['sleeping', 'napping'].includes(motion)) wake();
    }, 45000);
    avatar.setAttribute('aria-label', avatarLabel);
    if (!['sleeping', 'napping', 'waking'].includes(motion)) return;
    if (hidden || !animated() || document.hidden) { rest(); return; }
    if (motion === 'waking') return; // Repeated pointer/keyboard activity must not restart waking.
    const settle = [[23, 125, 'stand'], [20, 120, 'recover']];
    const shallow = [[28, 145, 'stand'], ...settle];
    const mid = [[29, 130, 'stand'], ...shallow];
    const deep = napAtlasReady ? [[43, 90, 'stand'], ...mid] : mid;
    const rise = [[30, 125, 'stand', 'scale(1.008, .99)'], ...deep];
    const steps = pose === REST_POSE ? [[REST_POSE, 40, 'recover']]
      : pose === 18 && smoothAtlases.nap.ready ? [[18, 125, 'sit'], [17, 135, 'sit'], ...rise]
      : [17, 18].includes(pose) ? [[17, 135, 'sit'], ...rise]
      : pose === 30 ? rise
      : pose === 43 ? deep
      : pose === 29 ? mid
      : pose === 28 ? shallow
      : pose === 42 || pose === 23 ? settle
      : [[pose, 90, 'stand'], [25, 125], [21, 140], [20, 150, 'recover']];
    run('waking', steps, {done: finishPending});
  };

  const fling = (velocityX, velocityY) => {
    stopFlight();
    stopWalk();
    cancelMotion();
    clearTimeout(idleTimer);
    pendingAction = null;
    setMotion('flying');
    setPose(19);
    const box = pet.getBoundingClientRect();
    flight = {x: box.left, y: box.top,
      vx: Math.max(-1.4, Math.min(1.4, velocityX * 2.2)),
      vy: Math.max(-1.6, Math.min(.6, velocityY * 2.2)),
      raf: 0, last: performance.now(), began: performance.now()};
    const step = now => {
      if (!flight) return;
      const dt = Math.min(32, now - flight.last);
      flight.last = now;
      flight.vy += .0032 * dt;
      flight.x += flight.vx * dt;
      flight.y += flight.vy * dt;
      const size = pet.getBoundingClientRect();
      const maxX = Math.max(10, innerWidth - size.width - 10);
      const floor = topLimit(), maxY = Math.max(floor, innerHeight - size.height - 10);
      if (flight.x < 10) { flight.x = 10; flight.vx = Math.abs(flight.vx) * .62; }
      if (flight.x > maxX) { flight.x = maxX; flight.vx = -Math.abs(flight.vx) * .62; }
      if (flight.y < floor) { flight.y = floor; flight.vy = Math.abs(flight.vy) * .62; }
      if (flight.y >= maxY) {
        flight.y = maxY;
        const bounce = Math.abs(flight.vy) * .55;
        flight.vx *= .82;
        position(flight.x, flight.y); // Commit the contact point before saving/ending flight.
        if ((bounce < .35 && Math.abs(flight.vx) < .12) || now - flight.began > 4000) {
          flight = null;
          settleContact();
          save();
          wake();
          return;
        }
        flight.vy = -bounce;
      }
      // Straighten the hanging drawing before the first contact pose replaces it.
      const angle = Math.max(-7, Math.min(7, -flight.vx * 5)) * Math.min(1, (maxY - flight.y) / 45);
      pet.style.setProperty('--pet-lift-angle', `${angle}deg`);
      if (jumpAtlasReady && flight.vy > 0 && flight.vy < .45 && Math.abs(flight.vx) < .14 && maxY - flight.y < 16) setPose(38);
      position(flight.x, flight.y);
      flight.raf = requestAnimationFrame(step);
    };
    flight.raf = requestAnimationFrame(step);
  };
  const settleContact = () => {
    // Keep the live lift/flight transform as the starting point; never render
    // an upright standing pose between the hanging drawing and planted feet.
    run('settle', settleSteps(), {done: finishPending});
    pet.style.removeProperty('--pet-lift-angle');
  };
  const updateQuiet = () => {
    pet.classList.toggle('is-quiet', quiet);
    quietButton.setAttribute('aria-pressed', String(quiet));
    quietButton.textContent = quiet ? '恢复活泼' : '安静陪伴';
  };
  const cancelDrag = () => {
    if (!drag) return;
    const previous = drag;
    drag = null;
    if (previous.moved) {
      userMoved = true;
      dockBand = null;
      lastDrag = performance.now();
    }
    if (avatar.hasPointerCapture(previous.id)) avatar.releasePointerCapture(previous.id);
    pet.style.removeProperty('--pet-lift-angle');
    rest();
    save();
  };
  const collapse = value => {
    hidden = value;
    cancelDrag();
    closeMenu();
    stopWalk();
    stopFlight();
    rest();
    wake();
    stage.hidden = value;
    restore.hidden = !value;
    pet.classList.toggle('is-collapsed', value);
    bubble.hidden = true;
    clearTimeout(bubbleTimer);
    if (value) { pet.style.removeProperty('width'); return; }
    if (userMoved) {
      const box = pet.getBoundingClientRect();
      position(box.x, box.y);
    } else dock();
  };
  updateQuiet();
  wake();
  const savedOwnSpot = saved.v === STORAGE_VERSION && saved.auto === false
    && Number.isFinite(saved.x) && Number.isFinite(saved.y);
  if (savedOwnSpot) {
    leaveFlow();
    userMoved = true;
    if (Number.isFinite(saved.w)) pet.style.width = `${saved.w}px`;
    position(saved.x, saved.y);
  } else dock();
  if (hidden) collapse(true);
  let lastIdleAction = '';
  const idlePose = () => {
    clearTimeout(idlePoseTimer);
    idlePoseTimer = setTimeout(idlePose, 16000 + Math.random() * 14000);
    if (!canIdle()) return;
    const pool = ['read', 'stretch', 'yawn', 'look-around'].filter(name => name !== lastIdleAction);
    lastIdleAction = pool[Math.floor(Math.random() * pool.length)];
    play(lastIdleAction);
  };
  idlePoseTimer = setTimeout(idlePose, 18000);
  wanderTimer = setTimeout(wander, 27000);
  const speak = (text, action = 'wave') => {
    wake();
    closeMenu();
    const lines = messages[document.querySelector('main').dataset.page] || messages.首页;
    let line = text;
    if (!line) {
      if (firstLine) { firstLine = false; line = timeGreeting(); }
      else line = lines[messageIndex++ % lines.length];
    }
    bubble.textContent = line;
    bubble.hidden = false;
    placeBubble();
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => { bubble.hidden = true; }, 6000);
    play(action);
  };
  const jump = () => speak('接住今天的一点小开心！', 'jump');
  // Rapid clicking builds a streak: she gets more excited the more you poke her.
  let streak = 0, streakTimer;
  const combos = [
    '哎，怎么啦？',
    '别戳啦，我在呢。',
    '再戳我就要生气了哦……开玩笑的。',
    '好啦好啦，我投降！你是不是闲下来了？'
  ];
  avatar.addEventListener('click', event => {
    // She only reacts to clicks she really is under; otherwise hand the click
    // to whatever the reader could see through her—the link still works.
    const below = event.detail !== 0 ? yieldTarget(event.clientX, event.clientY) : null;
    if (below) { below.click(); return; }
    if (event.detail !== 0 && performance.now() - lastDrag <= 250) return;
    const now = performance.now();
    streak += 1;
    clearTimeout(streakTimer);
    streakTimer = setTimeout(() => { streak = 0; }, 3000);
    if (event.detail !== 0 && now - lastTap < 320) {
      jump();
      lastTap = -Infinity;
    } else if (streak >= 3) {
      speak(combos[Math.min(streak - 3, combos.length - 1)], 'shrug');
      lastTap = event.detail === 0 ? -Infinity : now;
    } else {
      speak();
      lastTap = event.detail === 0 ? -Infinity : now;
    }
  });
  // Right-click opens the menu too, the way desktop pets usually behave.
  avatar.addEventListener('contextmenu', event => {
    event.preventDefault();
    stopWalkForMenu();
    stopFlight();
    wake();
    const opening = menu.hidden;
    closeMenu();
    bubble.hidden = true;
    if (opening) {
      menu.hidden = false;
      menuToggle.setAttribute('aria-expanded', 'true');
      placeBubble();
    }
  });
  menuToggle.addEventListener('click', () => {
    stopWalkForMenu();
    stopFlight();
    wake();
    const opening = menu.hidden;
    closeMenu();
    bubble.hidden = true;
    if (opening) {
      menu.hidden = false;
      menuToggle.setAttribute('aria-expanded', 'true');
      placeBubble();
    }
  });
  const prepareMenuMotion = event => {
    if (animated()) loadSmooth(smoothAtlas(event.target.closest('[data-pet-action]')?.dataset.petAction));
  };
  menu.addEventListener('pointerover', prepareMenuMotion);
  menu.addEventListener('focusin', prepareMenuMotion);
  menu.addEventListener('click', event => {
    const action = event.target.closest('[data-pet-action]')?.dataset.petAction;
    if (!action) return;
    closeMenu();
    menuToggle.focus({preventScroll: true});
    if (action === 'jump') jump();
    if (action === 'read') speak('这页我也想再看一遍。', 'read');
    if (action === 'stretch') speak('伸个懒腰，继续慢慢来。', 'stretch');
    if (action === 'nap' && !['sleeping', 'napping'].includes(motion)) play('nap');
    if (action === 'stroll') {
      leaveFlow();
      userMoved = true;
      dockBand = null;
      save();
      wake();
      play('stroll');
    }
    if (action === 'cheer') speak(praise[Math.floor(Math.random() * praise.length)], 'cheer');
    if (action === 'reset') {
      stopWalk();
      stopFlight();
      rest();
      userMoved = false;
      dock();
      save();
      speak('回到不挡字的位置啦，继续陪你读。', 'settle');
    }
    if (action === 'top') {
      scrollTo({top: 0, behavior: reducedMotion.matches ? 'instant' : 'smooth'});
      speak('到啦，从这里重新出发。', 'look-around');
    }
    if (action === 'quiet') {
      quiet = !quiet;
      stopWalk();
      stopFlight();
      rest();
      updateQuiet();
      save();
      speak(quiet ? '好，我安静陪着你。' : '小江又精神起来啦。', quiet ? 'settle' : 'perk');
    }
  });
  document.addEventListener('pointerdown', event => {
    wake();
    if (!pet.contains(event.target)) closeMenu();
  });
  document.addEventListener('keydown', wake);
  let lastVisible = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !quiet && !hidden) {
      const away = Date.now() - lastVisible;
      lastVisible = Date.now();
      // Only comment if you were actually away for a while.
      if (away > 90000 && !drag) {
        setTimeout(() => {
          if (!hidden && !quiet && !document.hidden) speak('回来啦，我一直在。', 'perk');
        }, 800);
      }
    } else if (document.hidden) {
      lastVisible = Date.now();
      cancelDrag();
      stopWalk();
      stopFlight();
      rest();
      save();
    }
    wake();
  });
  reducedMotion.addEventListener('change', () => {
    cancelDrag();
    stopWalk();
    stopFlight();
    rest();
    wake();
    save();
  });
  // Reading means scrolling. Without this she fell asleep 45s into every article.
  let lastAwake = 0;
  let reachedEnd = false;
  document.addEventListener('scroll', () => {
    const now = performance.now();
    // She notices when you reach the bottom of an article, once per page.
    if (!reachedEnd && !quiet && !hidden) {
      const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 120;
      if (atEnd && scrollY > 400) {
        reachedEnd = true;
        setTimeout(() => {
          if (!hidden && !quiet && !document.hidden && menu.hidden && !drag && motion === 'idle') speak('读完了？要不要去项目页看看这些是怎么做出来的。', 'nod');
        }, 600);
      }
    }
    if (now - lastAwake < 2000) return;
    lastAwake = now;
    wake();
  }, {passive: true});
  const hitLayer = pet.querySelector('.pet-hit');
  // What the reader would hit if she were not in the way. Her own layer is on
  // top, so it has to be switched off for the question to have an answer.
  const underPointer = (x, y) => {
    if (!hitLayer) return null;
    const previous = hitLayer.style.pointerEvents;
    hitLayer.style.pointerEvents = 'none';
    const element = document.elementFromPoint(x, y);
    hitLayer.style.pointerEvents = previous;
    return element;
  };
  // On a narrow window there may be nowhere to stand that is fully clear, so
  // the pixel decides: where a link or button is what the reader sees under the
  // pointer, the click belongs to the page. Returns that element, or null.
  const yieldTarget = (x, y) => {
    const below = underPointer(x, y);
    return below && below.closest('a,button,input,textarea,select,label,summary') ? below : null;
  };
  avatar.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    if (yieldTarget(event.clientX, event.clientY)) return;
    wake();
    closeMenu();
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY, previousX: event.clientX, previousY: event.clientY, previousT: event.timeStamp, velocityX: 0, velocityY: 0, moved: false};
    avatar.setPointerCapture(event.pointerId);
  });
  avatar.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    // On touch the browser owns vertical panning (touch-action: pan-y), so a mostly
    // vertical swipe is someone reading the page, not picking her up.
    if (!drag.moved && event.pointerType === 'touch' && Math.abs(dy) > Math.abs(dx)) return;
    if (!drag.moved) {
      stopWalk(false);
      stopFlight();
      leaveFlow();
      const box = pet.getBoundingClientRect();
      drag.gripX = drag.x - box.left;
      drag.gripY = drag.y - box.top;
      drag.gripProgress = 0;
      cancelMotion();
      pendingAction = null;
      setMotion('dragging');
      setPose(19);
      bubble.hidden = true;
      drag.moved = true;
    }
    const angle = quiet || reducedMotion.matches ? 0 : Math.max(-8, Math.min(8, (event.clientX - drag.previousX) * -.35));
    pet.style.setProperty('--pet-lift-angle', `${angle}deg`);
    const elapsed = Math.max(1, event.timeStamp - drag.previousT);
    // px per ms, smoothed so one jittery sample cannot fake a throw.
    drag.velocityX = .7 * drag.velocityX + .3 * ((event.clientX - drag.previousX) / elapsed);
    drag.velocityY = .7 * drag.velocityY + .3 * ((event.clientY - drag.previousY) / elapsed);
    drag.previousX = event.clientX;
    drag.previousY = event.clientY;
    drag.previousT = event.timeStamp;
    const width = avatar.offsetWidth;
    // Slide from the actual grab point toward the collar as the pointer moves.
    // Starting directly at the collar would jump by the original grab offset.
    drag.gripProgress = Math.max(drag.gripProgress, Math.min(1, (Math.hypot(dx, dy) - 6) / 52));
    const collarX = width * (pet.classList.contains('face-right') ? .52 : .48);
    position(event.clientX - (drag.gripX + (collarX - drag.gripX) * drag.gripProgress),
      event.clientY - (drag.gripY + (width * .46 - drag.gripY) * drag.gripProgress));
  });
  const endDrag = (event, cancelled = false) => {
    if (!drag || drag.id !== event.pointerId) return;
    const moved = drag.moved;
    // A fast move followed by a pause is a placement, not a delayed throw.
    const fresh = event.timeStamp - drag.previousT < 100;
    const velocity = {x: fresh ? drag.velocityX : 0, y: fresh ? drag.velocityY : 0};
    drag = null;
    if (!moved) return;
    lastDrag = performance.now();
    lastTap = -Infinity;
    userMoved = true;
    dockBand = null;
    if (!cancelled && animated() && Math.hypot(velocity.x, velocity.y) > .35) fling(velocity.x, velocity.y);
    else {
      if (!cancelled && animated()) settleContact();
      else { pet.style.removeProperty('--pet-lift-angle'); rest(); }
      wake();
      save();
    }
  };
  avatar.addEventListener('pointerup', endDrag);
  avatar.addEventListener('pointercancel', event => endDrag(event, true));
  avatar.addEventListener('lostpointercapture', event => endDrag(event, true));
  pet.querySelector('.pet-hide').addEventListener('click', () => { collapse(true); save(); restore.focus(); });
  restore.addEventListener('click', () => { collapse(false); save(); avatar.focus(); });
  avatar.addEventListener('keydown', event => {
    const directions = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
    if (directions[event.key]) {
      event.preventDefault();
      stopWalk();
      stopFlight();
      rest();
      wake();
      leaveFlow();
      const box = pet.getBoundingClientRect();
      const [x, y] = directions[event.key];
      const step = event.shiftKey ? 24 : 10;
      // Nudging her with the keyboard is a placement decision too, otherwise
      // the next reload would drop her back on the dock.
      userMoved = true;
      dockBand = null;
      position(box.x + x * step, box.y + y * step);
      save();
    }
  });
  pet.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    bubble.hidden = true;
    if (!menu.hidden) { closeMenu(); menuToggle.focus({preventScroll: true}); }
  });
  addEventListener('resize', () => {
    cancelDrag();
    stopWalk();
    stopFlight();
    // Only automatic placement follows the available page margins.
    if (!userMoved) { dock(); return; }
    const box = pet.getBoundingClientRect();
    position(box.x, box.y);
  });
})();
