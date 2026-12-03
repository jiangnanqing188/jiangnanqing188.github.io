/*! Adapted from Bencho Image Accordion by Lorenzo Cabra (MIT).
 * Source: https://github.com/cabralorenzo/bencho/blob/2702ce8f983519794a9268bb61abd8c282b66fa7/blocks/image-accordion/Accordion.tsx
 * Notice: /licenses/bencho-card-swap.txt */
(() => {
  const picker = document.querySelector('.project-picker');
  if (!picker) return;
  const strip = picker.querySelector('.project-picker-strip');
  const frames = [...strip.querySelectorAll('.project-picker-frame')];
  const choices = [...picker.querySelectorAll('.project-picker-choice')];
  if (!choices.length) return;
  const title = picker.querySelector('[data-picker-title]');
  const role = picker.querySelector('[data-picker-role]');
  const link = picker.querySelector('[data-picker-link]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const bounce = 18;
  const stiffness = 0.08 + (bounce / 100) * 0.16;
  const decay = 0.62 + (bounce / 100) * 0.2;
  const lift = 0.4 + (86 / 100) * 2.8;
  const spread = 0.35 + (35 / 100) * 0.9;
  const springs = frames.map(() => ({ position: 0, velocity: 0, target: 0 }));
  let selected = 0;
  let preview;
  let raf = 0;
  let previous = 0;

  const paint = () => frames.forEach((frame, i) => {
    frame.style.flexGrow = Math.max(1, 1 + lift * springs[i].position / 100);
  });
  const settle = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    springs.forEach(spring => { spring.position = spring.target; spring.velocity = 0; });
    paint();
  };
  // Reuse Bencho's damped spring and Gaussian falloff; one shared frame drives the strip.
  const tick = now => {
    const dt = previous ? Math.min((now - previous) / 16.67, 2.5) : 1;
    previous = now;
    let moving = false;
    springs.forEach(spring => {
      spring.velocity += (spring.target - spring.position) * stiffness * dt;
      spring.velocity *= Math.pow(decay, dt);
      spring.position += spring.velocity * dt;
      if (Math.abs(spring.target - spring.position) < 0.02 && Math.abs(spring.velocity) < 0.02) {
        spring.position = spring.target;
        spring.velocity = 0;
      } else moving = true;
    });
    paint();
    raf = moving ? requestAnimationFrame(tick) : 0;
  };
  const show = (index, instant = false) => {
    if (preview === index) return;
    preview = index;
    const data = choices[index].dataset;
    title.textContent = data.projectTitle;
    role.textContent = data.projectRole;
    link.href = data.projectHref;
    link.setAttribute('aria-label', `查看档案：${data.projectTitle}`);
    // The visible highlight follows the preview; aria-pressed still records the deliberate choice.
    frames.forEach((frame, i) => {
      const active = i === preview;
      frame.toggleAttribute('data-preview', active);
      choices[i].toggleAttribute('data-preview', active);
      springs[i].target = Math.exp(-((Math.abs(i - index) / spread) ** 2)) * 100;
    });
    if (instant || reduced.matches) settle();
    else if (!raf) {
      previous = 0;
      raf = requestAnimationFrame(tick);
    }
  };
  const select = index => {
    selected = index;
    choices.forEach((button, i) => button.setAttribute('aria-pressed', String(i === selected)));
    show(selected);
  };
  frames.forEach((frame, i) => {
    frame.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') show(i); });
    frame.addEventListener('click', () => select(i));
  });
  // The photos are a pointer shortcut; the named controls own keyboard focus and selection.
  choices.forEach((button, i) => button.addEventListener('click', () => select(i)));
  // Keep the preview available while moving from the picture to its link.
  picker.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse' && !picker.querySelector(':focus-visible')) show(selected);
  });
  picker.addEventListener('focusout', event => { if (!picker.contains(event.relatedTarget)) show(selected); });
  link.addEventListener('focus', () => { if (link.matches(':focus-visible')) show(selected); });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.defaultPrevented && preview !== selected) show(selected);
  });
  reduced.addEventListener('change', () => { if (reduced.matches) settle(); });
  show(selected, true);
  // The accordion is now the leading illustration; leave a compact, complete list below.
  picker.nextElementSibling.firstElementChild.classList.add('project-list-item--compact');
  picker.hidden = false;
})();
