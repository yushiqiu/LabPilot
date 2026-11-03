(() => {
  const story = document.getElementById('landingStory');
  const canvas = document.getElementById('storyParticles');
  const context = canvas?.getContext('2d');
  if (!story || !context) return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const count = 420;
  const width = 600;
  const height = 500;
  const centers = [[125, 168], [200, 340], [300, 245], [475, 155], [462, 355]];
  const edges = [[0, 2], [1, 2], [2, 3], [2, 4], [3, 4]];
  const random = (index, seed) => {
    const value = Math.sin(index * 127.1 + seed * 311.7) * 43758.5453123;
    return value - Math.floor(value);
  };
  const points = Array.from({ length: count }, (_, index) => {
    const angle = index * 2.399963;
    const cloudRadius = Math.sqrt(random(index, 1)) * 220;
    const cloud = [
      300 + Math.cos(angle) * cloudRadius * 1.14,
      250 + Math.sin(angle) * cloudRadius * .94,
    ];

    let network;
    if (index < 290) {
      const center = centers[index % centers.length];
      const radius = Math.sqrt(random(index, 2)) * 33;
      network = [center[0] + Math.cos(angle) * radius, center[1] + Math.sin(angle) * radius];
    } else {
      const edge = edges[index % edges.length];
      const from = centers[edge[0]];
      const to = centers[edge[1]];
      const t = random(index, 3);
      network = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
    }

    const row = index % 3;
    const barWidth = [255, 350, 305][row];
    const chart = [120 + random(index, 4) * barWidth, 139 + row * 112 + (random(index, 5) - .5) * 43];

    let report;
    if (index < 130) {
      const t = random(index, 6);
      const side = index % 4;
      report = side === 0 ? [180 + t * 240, 80] : side === 1 ? [420, 80 + t * 340] : side === 2 ? [180 + t * 240, 420] : [180, 80 + t * 340];
    } else {
      const rowIndex = Math.floor((index - 130) / 36);
      const lineWidth = [158, 184, 140, 168, 188, 116, 150, 100, 176][rowIndex] || 145;
      report = [210 + random(index, 7) * lineWidth, 134 + rowIndex * 31 + (random(index, 8) - .5) * 4];
    }
    return { shapes: [cloud, network, chart, report], size: 1.3 + random(index, 9) * 2.6, angle: random(index, 10) * Math.PI * 2, hue: index % 6 };
  });

  const segments = [[.12, .30], [.43, .57], [.70, .84]];
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const smooth = (value) => value * value * (3 - 2 * value);
  const stateAt = (progress) => {
    for (let index = 0; index < segments.length; index++) {
      const [start, end] = segments[index];
      if (progress < start) return { from: index, to: index, mix: 0, burst: 0 };
      if (progress <= end) {
        const phase = clamp((progress - start) / (end - start), 0, 1);
        return { from: index, to: index + 1, mix: smooth(phase), burst: Math.sin(Math.PI * phase) ** 2 };
      }
    }
    return { from: 3, to: 3, mix: 0, burst: 0 };
  };

  let target = 0;
  let shown = 0;
  let visible = false;
  let frame = 0;
  let lastTime = 0;
  const updateTarget = () => {
    const travel = Math.max(1, story.offsetHeight - innerHeight);
    target = clamp(-story.getBoundingClientRect().top / travel, 0, 1);
    if (visible && !frame) frame = requestAnimationFrame(draw);
  };
  const resize = () => {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    updateTarget();
  };
  const palette = {
    light: ['#9f794a', '#bb9665', '#70949a', '#718f7e', '#8697ae', '#b19bac'],
    dark: ['#e9c68f', '#c9a36c', '#a9d2da', '#91bda4', '#afbee7', '#cbb2d8'],
  };
  const drawGuides = (state, dark) => {
    if (state.from <= 1 && state.to >= 1) {
      const opacity = state.from === 0 ? state.mix : state.from === 1 ? 1 - state.mix : 0;
      context.strokeStyle = dark ? `rgba(160,198,217,${opacity * .22})` : `rgba(150,119,76,${opacity * .22})`;
      context.lineWidth = 1;
      edges.forEach(([from, to]) => {
        context.beginPath();
        context.moveTo(...centers[from]);
        context.lineTo(...centers[to]);
        context.stroke();
      });
    }
  };
  function draw(time) {
    frame = 0;
    if (!visible || innerWidth <= 760 || reduced.matches) return;
    const elapsed = Math.min(48, Math.max(0, time - lastTime));
    lastTime = time;
    shown += (target - shown) * (1 - Math.exp(-elapsed / 105));
    if (Math.abs(target - shown) < .0003) shown = target;
    const state = stateAt(shown);
    story.classList.toggle('chart-settled', shown >= .57 && shown < .70);
    const dark = shown >= .49;
    context.clearRect(0, 0, width, height);
    drawGuides(state, dark);
    const colors = dark ? palette.dark : palette.light;
    points.forEach((point, index) => {
      const a = point.shapes[state.from];
      const b = point.shapes[state.to];
      const burst = state.burst * (65 + random(index, 11) * 85);
      const x = a[0] + (b[0] - a[0]) * state.mix + Math.cos(point.angle) * burst;
      const y = a[1] + (b[1] - a[1]) * state.mix + Math.sin(point.angle) * burst;
      const radius = point.size * (1 + state.burst * .25);
      context.globalAlpha = .48 + random(index, 12) * .48;
      context.fillStyle = colors[point.hue];
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fill();
    });
    context.globalAlpha = 1;
    if (shown !== target) frame = requestAnimationFrame(draw);
  }

  story.classList.add('particle-ready');
  resize();
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) { lastTime = performance.now(); updateTarget(); }
    else if (frame) { cancelAnimationFrame(frame); frame = 0; }
  }, { threshold: .01 });
  observer.observe(story);
  addEventListener('scroll', updateTarget, { passive: true });
  addEventListener('resize', resize);
})();
