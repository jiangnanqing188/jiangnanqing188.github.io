(() => {
  'use strict';
  const root = document.getElementById('reading-map');
  if (!root) return;
  const $ = selector => root.querySelector(selector);
  const all = selector => [...root.querySelectorAll(selector)];
  const stations = JSON.parse($('#map-data').textContent);
  const stories = stations.flatMap(station => station.notes);
  const bookmarks = stations.map(station => station.notes[0]);
  const visited = new Set(); // Arrival order, not the order of clicks, determines the ticket number.
  const answers = new Map();
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const atlas = $('#atlas');
  const route = $('#scenery');
  const car = $('.car');
  const stops = all('.stop');
  const stamps = all('.stamps i');
  const dots = all('.dot');
  const links = all('.list a');
  const letter = $('#letter');
  const ticket = $('#ticket');
  const nativeTicket = 'popover' in HTMLElement.prototype;
  let current = stories[0];
  let drawPile = [];
  let tour = null;
  let drive = null;
  let carX = stations[0].x;

  function animate(el, frames, duration) {
    if (motion.matches) el.animate(frames, {duration, easing: 'ease-out'});
  }

  // The SVG and car share 0..1 coordinates in the same 3:1 panorama.
  const lineY = x => .812 + .021 * Math.sin((x - .13) * Math.PI * 7) + .008 * Math.cos(x * 28);
  const position = x => `translate(${x * 100}%, ${lineY(x) * 100}%)`;
  const trail = Array.from({length: 241}, (_, n) => `${n ? 'L' : 'M'}${5 * n} ${400 * lineY(n / 240)}`);
  $('#trail').setAttribute('d', trail.join(' '));
  stations.forEach(({x}, i) => {
    dots[i].setAttribute('cx', 1200 * x);
    dots[i].setAttribute('cy', 400 * lineY(x));
    stops[i].onclick = () => pick(bookmarks[i]);
  });

  function mark(i) {
    if (visited.has(i)) return;
    visited.add(i);
    stamps[i].classList.add('earned');
    dots[i].classList.add('visited');
    animate(stamps[i], [{scale: 1.6, opacity: 0}, {scale: .85, opacity: 1, offset: .7}, {scale: 1}], 370);
    const complete = visited.size === stations.length;
    $('#counter').textContent = complete ? '已集齐' : `${visited.size} / ${stations.length}`;
    if (!complete) return;
    $('#reward').hidden = true;
    $('#claim').hidden = false;
    for (const index of visited) {
      const item = document.createElement('li');
      item.append(stamps[index].firstElementChild.cloneNode(true), stations[index].name);
      $('#itinerary').append(item);
    }
    $('#serial').textContent = 'No. JN-' + [...visited].map(index => index + 1).join('');
    animate($('#claim'), [{opacity: 0, transform: 'translateY(5px)'}, {opacity: 1, transform: 'none'}], 350);
  }

  function offset(x) {
    const centered = x * route.clientWidth - atlas.clientWidth / 2;
    return Math.max(0, Math.min(atlas.scrollWidth - atlas.clientWidth, centered));
  }

  function arrive() {
    drive = null;
    atlas.scrollLeft = offset(carX);
    mark(current.stop);
    for (const lid of all('.lid')) {
      animate(lid, [{opacity: 0}, {opacity: 1, offset: .24}, {opacity: 1, offset: .65}, {opacity: 0}], 220);
    }
    animate($('.post-body'), [{translate: '0 0'}, {translate: '0 -3%', offset: .3}, {translate: '0 0'}], 290);
  }

  function finishDrive() {
    if (!drive) return;
    // Cancelling reveals the inline destination. Pan to it in the same frame.
    drive.cancel();
    arrive();
  }

  function move(dest, initial) {
    // A mid-trip reversal starts at the painted position, not the cancelled destination.
    if (drive) {
      carX = new DOMMatrixReadOnly(getComputedStyle(car).transform).m41 / route.clientWidth;
      drive.cancel();
    }
    const start = carX;
    const delta = dest - start;
    carX = dest;
    car.style.transform = position(dest);
    if (Math.abs(delta) > .001) $('.vehicle').classList.toggle('reverse', delta < 0);
    if (initial) {
      atlas.scrollLeft = offset(dest);
      mark(current.stop);
      return;
    }
    if (!motion.matches || Math.abs(delta) <= .001) return arrive();
    const frames = Array.from({length: 61}, (_, j) => ({transform: position(start + delta * j / 60)}));
    const active = car.animate(frames, {
      duration: Math.round(420 + Math.abs(delta) * 1300), easing: 'cubic-bezier(.42,.03,.21,1)'
    });
    drive = active;
    active.onfinish = () => { if (drive === active) arrive(); };
    if (atlas.scrollWidth <= atlas.clientWidth) return;
    const from = atlas.scrollLeft;
    const to = offset(dest);
    function follow() {
      if (drive !== active) return;
      const progress = active.effect.getComputedTiming().progress;
      if (progress !== null) atlas.scrollLeft = from + (to - from) * progress;
      requestAnimationFrame(follow);
    }
    requestAnimationFrame(follow);
  }

  function show(post, initial = false) {
    foldLetter();
    current = post;
    const station = stations[post.stop];
    bookmarks[post.stop] = post;
    move(station.x, initial);
    stops.forEach((el, i) => el.setAttribute('aria-pressed', i === post.stop));
    links.forEach((el, i) => el.setAttribute('aria-current', stories[i] === post));
    $('#where').textContent = `${station.number}　${station.name} / ${post.category}`;
    $('#date').textContent = post.date.replaceAll('-', '.');
    $('#date').dateTime = post.date;
    $('#story-title').textContent = post.title;
    $('#excerpt').textContent = post.teaser;
    $('#ask').setAttribute('aria-label', '猜一猜：' + post.title);
    $('#cover').src = post.cover;
    $('.read').href = $('.photo').href = post.url;
    $('#other span').textContent = station.notes.length > 1 ? '同站换一篇' : '下一站';
    if (!initial) animate($('.entry'), [{opacity: .35, transform: 'translateY(5px)'}, {opacity: 1, transform: 'none'}], 300);
  }

  function stopTour() {
    if (tour === null) return;
    clearTimeout(tour);
    tour = null;
    $('#tour').classList.remove('on');
    $('#tour span').textContent = '跑一圈';
    $('#tour use').setAttribute('href', '#play');
    $('#speech').textContent = '点我，抽一篇！';
  }

  function pick(post) {
    stopTour();
    show(post);
    $('#speech').textContent = '点我，抽一篇！';
  }

  const neighbor = by => bookmarks[(current.stop + by + stations.length) % stations.length];
  $('.vehicle').onclick = $('#next').onclick = () => pick(neighbor(1));
  $('#prev').onclick = () => pick(neighbor(-1));
  $('#other').onclick = () => {
    const pool = stations[current.stop].notes;
    pick(pool.length === 1 ? neighbor(1) : pool[(pool.indexOf(current) + 1) % pool.length]);
  };
  $('#tour').onclick = () => {
    if (tour !== null) {
      stopTour();
      finishDrive();
      return;
    }
    foldLetter();
    $('#tour').classList.add('on');
    $('#tour span').textContent = '停一下';
    $('#tour use').setAttribute('href', '#pause');
    $('#speech').textContent = '出发，兜一圈！';
    let remaining = stations.length;
    function hop() {
      if (!remaining) {
        stopTour();
        $('#speech').textContent = '再抽一篇？';
        return;
      }
      show(neighbor(1));
      remaining--;
      tour = setTimeout(hop, 2800);
    }
    hop();
  };

  // Directory links still open their real permalinks without JS or with a modifier key.
  links.forEach((link, i) => {
    link.onclick = event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      pick(stories[i]);
      $('#pass').open = false;
      $('.read').focus({preventScroll: true});
      $('.dispatch').scrollIntoView({block: 'nearest'});
    };
  });
  $('#pass').ontoggle = () => {
    $('#open-text').textContent = $('#pass').open ? '收起目录' : `展开 ${stories.length} 篇手记`;
  };

  function foldLetter() {
    if (letter.hidden) return;
    letter.hidden = true;
    $('.entry').hidden = false;
    $('.lucky').title = '小江帮你选一篇';
    $('#speech').textContent = '点我，抽一篇！';
  }

  function revealLetter(target) {
    const section = $('.dispatch');
    (section.offsetHeight <= innerHeight ? section : target).scrollIntoView({block: 'nearest'});
  }

  function readLetter() {
    stopTour();
    const {question, choices, anchor} = current.letter;
    $('.entry').hidden = true;
    letter.hidden = false;
    $('.lucky').title = '小江帮你再抽一道题';
    $('#speech').textContent = '换一道题！';
    const {name} = stations[current.stop];
    $('#sender').textContent = name + '站';
    $('.letter-stop').textContent = '· ' + name + '站';
    $('#seal').replaceChildren(stamps[current.stop].firstElementChild.cloneNode(true));
    $('#issue').textContent = current.date.replaceAll('-', '.');
    $('#question').textContent = question;
    $('#why').replaceChildren();
    $('#source').hidden = true;
    $('#source').href = current.url + (anchor ? '#' + encodeURIComponent(anchor) : '');
    $('#answers').replaceChildren();
    choices.forEach((choice, i) => {
      const button = document.createElement('button');
      const code = document.createElement('b');
      code.textContent = i ? 'B' : 'A';
      button.append(code, choice);
      button.onclick = () => { if (!answers.has(current)) reply(i); };
      $('#answers').append(button);
    });
    if (answers.has(current)) reply(answers.get(current));
    $('#question').focus({preventScroll: true});
    revealLetter(letter);
    animate(letter, [{opacity: .45, transform: 'translateY(6px) rotate(-.25deg)'}, {opacity: 1, transform: 'none'}], 250);
  }

  function reply(index) {
    const {correct, explanation} = current.letter;
    answers.set(current, index);
    all('#answers button').forEach((button, i) => {
      button.setAttribute('aria-disabled', 'true');
      if (i !== correct && i !== index) return;
      button.dataset.mark = i === correct ? 'correct' : 'wrong';
      button.setAttribute('aria-label', button.textContent + (i === index ? '，你的选择' : '') + (i === correct ? '，正确' : '，不对'));
    });
    const result = document.createElement('strong');
    result.textContent = index === correct ? '猜对了！ ' : `答案是 ${correct ? 'B' : 'A'}。 `;
    $('#why').replaceChildren(result, explanation);
    $('#source').hidden = false;
    revealLetter($('#reply'));
  }

  $('#ask').onclick = readLetter;
  $('#fold').onclick = () => {
    foldLetter();
    $('#ask').focus({preventScroll: true});
    $('.entry').scrollIntoView({block: 'nearest'});
  };
  $('.lucky').onclick = () => {
    const anotherQuestion = !letter.hidden;
    if (drawPile.every(p => p === current)) drawPile = [...stories];
    let pool = drawPile.filter(p => p !== current);
    if (anotherQuestion) {
      const unanswered = stories.filter(p => p !== current && !answers.has(p));
      if (unanswered.length) pool = unanswered;
    }
    const away = pool.filter(p => p.stop !== current.stop);
    if (away.length) pool = away;
    const post = pool[Math.floor(Math.random() * pool.length)];
    drawPile = drawPile.filter(p => p !== post);
    pick(post);
    $('#speech').textContent = stations[post.stop].greeting;
    if (anotherQuestion) readLetter();
    animate($('.lucky img'), [{transform: 'rotate(0)'}, {transform: 'translateY(-8px) rotate(-4deg)'}, {transform: 'rotate(3deg)'}, {transform: 'none'}], 480);
  };

  function turnTicket(back) {
    $('#ticket-face').hidden = back;
    $('#ticket-back').hidden = !back;
    $('#flip').firstChild.nodeValue = back ? '翻回正面 ' : '翻到背面 ';
    ticket.scrollTop = 0;
  }

  function closeTicket() {
    if (!nativeTicket) ticket.hidden = true;
    else if (ticket.matches(':popover-open')) ticket.hidePopover();
  }

  $('#claim').onclick = () => {
    stopTour();
    turnTicket(false);
    $('#kept').replaceChildren();
    for (const i of visited) {
      const post = bookmarks[i];
      const button = document.createElement('button');
      const label = document.createElement('strong');
      label.textContent = stations[i].name;
      button.append(label, post.title);
      button.onclick = () => { closeTicket(); pick(post); $('.read').focus(); };
      // Printed PDFs must link to the blog, even when the page is previewed locally.
      const link = document.createElement('a');
      link.href = new URL(post.url, document.querySelector('link[rel="canonical"]').href).href;
      link.append(label.cloneNode(true), post.title);
      $('#kept').append(button, link);
    }
    ticket.hidden = false;
    if (!nativeTicket) $('#close-ticket').focus();
  };
  if (!nativeTicket) {
    $('#close-ticket').onclick = () => { closeTicket(); $('#claim').focus(); };
    document.addEventListener('click', event => {
      if (!ticket.hidden && !ticket.contains(event.target) && !$('#claim').contains(event.target)) closeTicket();
    });
  }
  $('#print-ticket').onclick = () => {
    document.body.classList.add('ticket-print');
    window.print();
  };
  window.addEventListener('afterprint', () => document.body.classList.remove('ticket-print'));
  $('#flip').onclick = () => {
    turnTicket($('#ticket-back').hidden);
    animate($('.ticket-copy'), [{opacity: .25, transform: 'perspective(500px) rotateY(7deg)'}, {opacity: 1, transform: 'none'}], 220);
  };

  motion.addEventListener('change', () => { if (!motion.matches) finishDrive(); });
  window.addEventListener('resize', () => { atlas.scrollLeft = offset(carX); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopTour(); });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (nativeTicket && ticket.matches(':popover-open')) return; // Native light dismiss.
    if (!nativeTicket && !ticket.hidden) return $('#close-ticket').click();
    if (!letter.hidden && root.contains(event.target)) return $('#fold').click();
    if (tour !== null) $('#tour').click();
  });
  root.classList.add('ready');
  show(current, true);
  function openQuiz() { if (location.hash === '#quiz') readLetter(); }
  openQuiz();
  window.addEventListener('hashchange', openQuiz);
})();
