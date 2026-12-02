/*! Adapted from Bencho Tilt Card by Lorenzo Cabra (MIT).
 * Source: https://github.com/cabralorenzo/bencho/blob/2702ce8f983519794a9268bb61abd8c282b66fa7/blocks/tilt/Tilt.tsx
 * Notice: /licenses/bencho-card-swap.txt */
(() => {
  const frame = document.querySelector('.testground-scene');
  const surface = frame.querySelector('.testground-art');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const axes = Array.from({length: 3}, () => ({value: 0, speed: 0, target: 0}));
  let raf = 0;
  let previous = 0;

  // The stable frame supplies -1..1 pointer coordinates; the image tilts away and sinks first.
  const tick = now => {
    const dt = previous ? Math.min((now - previous) / 16.67, 2.5) : 1;
    previous = now;
    let moving = false;
    for (const axis of axes) {
      // Bencho springOf(50): k = 0.16, d = 0.72.
      axis.speed = (axis.speed + (axis.target - axis.value) * .16 * dt) * Math.pow(.72, dt);
      axis.value += axis.speed * dt;
      if (Math.abs(axis.target - axis.value) < .005 && Math.abs(axis.speed) < .005) {
        axis.value = axis.target;
        axis.speed = 0;
      } else moving = true;
    }
    const [x, y, lit] = axes.map(axis => axis.value);
    surface.style.transform = x || y || lit ? `translateZ(${-14 * lit}px) rotateX(${-7 * y}deg) rotateY(${7 * x}deg)` : '';
    raf = moving ? requestAnimationFrame(tick) : 0;
  };
  const aim = (x, y, lit) => {
    [x, y, lit].forEach((value, i) => { axes[i].target = value; });
    if (!raf) {
      previous = 0;
      raf = requestAnimationFrame(tick);
    }
  };
  const track = event => {
    if (reduced.matches || (event.pointerType !== 'mouse' && !event.buttons)) return;
    const box = frame.getBoundingClientRect();
    const unit = v => Math.max(-1, Math.min(1, v * 2 - 1));
    aim(unit((event.clientX - box.left) / box.width), unit((event.clientY - box.top) / box.height), 1);
  };
  frame.addEventListener('pointermove', track, {passive: true});
  frame.addEventListener('pointerdown', track, {passive: true});
  const reset = () => { if (!reduced.matches) aim(0, 0, 0); };
  frame.addEventListener('pointerleave', reset);
  frame.addEventListener('pointercancel', reset);
  frame.addEventListener('pointerup', event => { if (event.pointerType !== 'mouse') reset(); });
  document.querySelector('[data-tuning-player]').addEventListener('toggle', reset);
  reduced.addEventListener('change', () => {
    if (!reduced.matches) return;
    cancelAnimationFrame(raf);
    raf = 0;
    axes.forEach(axis => { axis.value = axis.speed = axis.target = 0; });
    surface.style.transform = '';
  });
})();
