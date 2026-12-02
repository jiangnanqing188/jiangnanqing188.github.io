/*! Adapted from Bencho Rolling Counter by Lorenzo Cabra (MIT).
 * Source: https://github.com/cabralorenzo/bencho/blob/2702ce8f983519794a9268bb61abd8c282b66fa7/blocks/rolling-counter/Counter.tsx
 * Notice: /licenses/bencho-card-swap.txt */
(() => {
  const status = document.querySelector('#result-count');
  if (!status) return;
  const visual = status.nextElementSibling;
  const digits = visual.querySelector('.archive-count-digits');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const bounce = 30;
  const k = 0.08 + (bounce / 100) * 0.16;
  const d = 0.62 + (bounce / 100) * 0.2;
  const columns = [];
  let value;
  let raf = 0;
  let previous = 0;

  const makeColumn = position => {
    const window = document.createElement('span');
    window.className = 'archive-digit';
    const strip = document.createElement('span');
    strip.className = 'archive-digit-strip';
    for (const digit of '01234567890') {
      const cell = document.createElement('span');
      cell.textContent = digit;
      strip.append(cell);
    }
    window.append(strip);
    digits.prepend(window);
    return { window, strip, position, target: position, velocity: 0, due: 0, next: position };
  };
  const paint = () => columns.forEach(col => {
    const digit = ((col.position % 10) + 10) % 10;
    col.strip.style.transform = `translateY(${-digit}em)`;
  });
  const settle = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    columns.forEach(col => {
      col.position = col.target = col.next;
      col.velocity = col.due = 0;
    });
    paint();
  };
  const tick = now => {
    const dt = previous ? Math.min((now - previous) / 16.67, 2.5) : 1;
    previous = now;
    let moving = false;
    for (const col of columns) {
      if (col.due && col.due <= now) { col.due = 0; col.target = col.next; }
      const gap = col.target - col.position;
      // Skip whole invisible turns as in the upstream counter.
      if (Math.abs(gap) > 24) col.position += Math.round((gap - Math.sign(gap) * 24) / 10) * 10;
      col.velocity += (col.target - col.position) * k * dt;
      col.velocity *= Math.pow(d, dt);
      col.position += col.velocity * dt;
      if (Math.abs(col.target - col.position) < 0.004 && Math.abs(col.velocity) < 0.004) {
        col.position = col.target;
        col.velocity = 0;
      } else moving = true;
      if (col.due) moving = true;
    }
    paint();
    raf = moving ? requestAnimationFrame(tick) : 0;
  };
  const sync = () => {
    const nextValue = Number.parseInt(status.textContent, 10);
    if (!Number.isFinite(nextValue) || nextValue === value) return;
    const first = value === undefined;
    const places = String(nextValue).length;
    while (columns.length > places) columns.pop().window.remove();
    while (columns.length < places) columns.push(makeColumn(Math.floor(nextValue / 10 ** columns.length)));
    const now = performance.now();
    columns.forEach((col, i) => {
      col.next = Math.floor(nextValue / 10 ** i);
      col.due = now + i * 34;
    });
    value = nextValue;
    if (first || reduced.matches) settle();
    else if (!raf) {
      previous = 0;
      raf = requestAnimationFrame(tick);
    }
  };
  sync();
  visual.hidden = false;
  status.classList.add('archive-count-accessible');
  new MutationObserver(sync).observe(status, { childList: true, characterData: true, subtree: true });
  reduced.addEventListener('change', () => { if (reduced.matches) settle(); });
})();
