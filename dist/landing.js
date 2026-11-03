(() => {
  const screen = document.getElementById('loginScreen');
  const entry = document.getElementById('loginEntry');
  const form = document.getElementById('loginForm');
  const portrait = document.getElementById('openAuth');
  const nav = document.getElementById('openAuthNav');
  const close = document.getElementById('closeAuth');
  if (!screen || !entry || !form || !portrait || !nav || !close) return;
  let lastTrigger = portrait;
  const openAuth = (trigger) => {
    lastTrigger = trigger || portrait;
    entry.classList.add('auth-open');
    screen.classList.add('auth-open');
    portrait.setAttribute('aria-expanded', 'true');
    portrait.inert = true;
    form.inert = false;
    form.setAttribute('aria-hidden', 'false');
    if (trigger !== portrait) entry.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' });
    requestAnimationFrame(() => document.getElementById('loginName')?.focus({ preventScroll: true }));
  };
  const closeAuth = () => {
    if (!entry.classList.contains('auth-open')) return;
    entry.classList.remove('auth-open');
    screen.classList.remove('auth-open');
    portrait.setAttribute('aria-expanded', 'false');
    form.inert = true;
    form.setAttribute('aria-hidden', 'true');
    portrait.inert = false;
    (lastTrigger?.isConnected ? lastTrigger : portrait).focus({ preventScroll: true });
  };
  portrait.addEventListener('click', () => openAuth(portrait));
  nav.addEventListener('click', () => openAuth(nav));
  close.addEventListener('click', closeAuth);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !screen.classList.contains('hidden')) closeAuth();
  });
  screen.querySelectorAll('a[href="#loginForm"]').forEach((link) => link.addEventListener('click', (event) => {
    event.preventDefault();
    openAuth(link);
  }));
})();

(() => {
  const screen = document.getElementById('loginScreen');
  const entry = document.getElementById('loginEntry');
  const story = document.getElementById('landingStory');
  const showcase = document.getElementById('landingShowcase');
  const faq = document.querySelector('.landing-faq');
  if (!screen || !entry || !story || !showcase || !faq) return;

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const active = () => !screen.classList.contains('hidden');
  const topOf = (node) => node.getBoundingClientRect().top + scrollY;
  const scrollableChild = (target, direction) => {
    const form = target instanceof Element ? target.closest('#loginForm') : null;
    return form && form.scrollHeight > form.clientHeight + 2 &&
      (direction > 0 ? form.scrollTop + form.clientHeight < form.scrollHeight - 2 : form.scrollTop > 2);
  };
  const pages = () => {
    const viewport = innerHeight;
    const max = Math.max(0, document.documentElement.scrollHeight - viewport);
    const positions = [0];
    if (innerWidth > 760 && !reducedMotion.matches) {
      const storyTop = topOf(story);
      const travel = Math.max(0, story.offsetHeight - viewport);
      [0.08, 0.35, 0.62, 0.88].forEach((ratio) => positions.push(storyTop + travel * ratio));
    } else {
      positions.push(topOf(entry) - Math.min(72, viewport * .08));
      const storyTop = topOf(story);
      positions.push(storyTop);
      for (let y = storyTop + viewport * .9; y < storyTop + story.offsetHeight - viewport * .2; y += viewport * .9) positions.push(y);
    }
    for (const section of [showcase, faq]) {
      const sectionTop = topOf(section);
      positions.push(sectionTop);
      for (let y = sectionTop + viewport * .9; y < sectionTop + section.offsetHeight - viewport * .2; y += viewport * .9) positions.push(y);
    }
    positions.push(max);
    return positions.map((value) => Math.min(max, Math.max(0, Math.round(value))))
      .sort((a, b) => a - b)
      .reduce((kept, value) => {
        if (!kept.length || value - kept[kept.length - 1] > viewport * .18) kept.push(value);
        return kept;
      }, []);
  };
  const go = (direction) => {
    const stops = pages();
    const at = scrollY;
    const next = direction > 0
      ? stops.find((point) => point > at + 24)
      : [...stops].reverse().find((point) => point < at - 24);
    if (next === undefined) return;
    scrollTo({ top: next, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  };

  let locked = false;
  let lockUntil = 0;
  let releaseTimer = 0;
  let wheelTotal = 0;
  let lastWheel = 0;
  const hold = () => {
    clearTimeout(releaseTimer);
    releaseTimer = setTimeout(() => {
      if (performance.now() < lockUntil) hold();
      else { locked = false; wheelTotal = 0; }
    }, 150);
  };
  const advance = (direction) => {
    if (locked) return;
    locked = true;
    lockUntil = performance.now() + (reducedMotion.matches ? 280 : 700);
    go(direction);
    hold();
  };
  addEventListener('wheel', (event) => {
    if (!active() || event.ctrlKey || scrollableChild(event.target, Math.sign(event.deltaY))) return;
    event.preventDefault();
    if (locked) { hold(); return; }
    if (performance.now() - lastWheel > 200 || Math.sign(wheelTotal) !== Math.sign(event.deltaY)) wheelTotal = 0;
    lastWheel = performance.now();
    wheelTotal += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
    if (Math.abs(wheelTotal) >= 24) advance(Math.sign(wheelTotal));
  }, { passive: false });

  let touchStart = null;
  addEventListener('touchstart', (event) => {
    if (!active() || event.touches.length !== 1) { touchStart = null; return; }
    touchStart = { y: event.touches[0].clientY, target: event.target };
  }, { passive: true });
  addEventListener('touchmove', (event) => {
    if (!touchStart || !active()) return;
    const direction = Math.sign(touchStart.y - event.touches[0].clientY);
    if (Math.abs(touchStart.y - event.touches[0].clientY) > 8 && !scrollableChild(touchStart.target, direction)) event.preventDefault();
  }, { passive: false });
  addEventListener('touchend', (event) => {
    if (!touchStart || !active()) return;
    const distance = touchStart.y - event.changedTouches[0].clientY;
    if (Math.abs(distance) > 45 && !scrollableChild(touchStart.target, Math.sign(distance))) advance(Math.sign(distance));
    touchStart = null;
  }, { passive: true });
  addEventListener('touchcancel', () => { touchStart = null; }, { passive: true });

  addEventListener('keydown', (event) => {
    if (!active() || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest('input, textarea, select, button, summary, [contenteditable]')) return;
    if (event.key === 'PageDown' || event.key === 'PageUp') {
      event.preventDefault();
      advance(event.key === 'PageDown' ? 1 : -1);
    }
  });
})();

(() => {
  const screen = document.getElementById('loginScreen');
  const reveals = [...screen.querySelectorAll('[data-reveal]')];
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    reveals.forEach((item) => item.classList.add('is-visible'));
    return;
  }
  document.documentElement.classList.add('landing-motion-ready');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.12 });
  reveals.forEach((item) => observer.observe(item));
})();

(() => {
  const story = document.getElementById('landingStory');
  const scatter = document.getElementById('storyScatter');
  if (!story || !scatter) return;
  const colors = ['#b9955e', '#8fa3ad', '#6f8d82', '#9e8da2'];
  scatter.innerHTML = Array.from({ length: 84 }, (_, index) => {
    const angle = index * 2.39996;
    const radius = Math.sqrt((index + .5) / 84) * 44;
    const x = 50 + Math.cos(angle) * radius;
    const y = 50 + Math.sin(angle) * radius * 1.05;
    return `<i style="--x:${x.toFixed(2)}%;--y:${y.toFixed(2)}%;--size:${2 + index % 4}px;--dot:${colors[index % colors.length]}"></i>`;
  }).join('');
  const steps = [...story.querySelectorAll('.story-step')];
  const progress = [...story.querySelectorAll('.story-progress i')];
  let currentStage = -1;
  let frame = 0;
  const update = () => {
    frame = 0;
    const compact = innerWidth <= 760 || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const distance = Math.max(1, story.offsetHeight - innerHeight);
    const ratio = Math.min(1, Math.max(0, -story.getBoundingClientRect().top / distance));
    const stage = compact ? 1 : Math.min(3, Math.floor(ratio * 4));
    if (stage === currentStage) return;
    story.classList.remove('stage-0', 'stage-1', 'stage-2', 'stage-3');
    story.classList.add(`stage-${stage}`);
    steps.forEach((item, index) => item.classList.toggle('is-active', index === stage));
    progress.forEach((item, index) => item.classList.toggle('active', index === stage));
    currentStage = stage;
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule);
  update();
})();
