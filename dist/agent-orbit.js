"use strict";

(() => {
  const stage = document.getElementById("agentModeGrid");
  const buttons = [...stage.querySelectorAll(".agent-mode")];
  const modeIndex = new Map(buttons.map((button, index) => [button.dataset.agentMode, index]));
  const title = document.getElementById("agentOrbitTitle");
  const description = document.getElementById("agentOrbitDescription");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const step = Math.PI * 2 / buttons.length;
  let angle = Math.PI / 2;
  let lastFrame = 0;
  let pauseUntil = 0;
  let motion = null;
  let drag = null;
  let pinned = false;

  function draw() {
    const width = stage.clientWidth, height = stage.clientHeight;
    if (!width || !height) return;
    const radiusX = width * .355, radiusY = height * .245;
    buttons.forEach((button, index) => {
      const position = angle + index * step;
      const depth = (Math.sin(position) + 1) / 2;
      button.style.left = `${width * .5 + Math.cos(position) * radiusX}px`;
      button.style.top = `${height * .48 + Math.sin(position) * radiusY}px`;
      button.style.setProperty("--orbit-scale", (.66 + depth * .34).toFixed(3));
      button.style.setProperty("--orbit-opacity", (.7 + depth * .3).toFixed(3));
      button.style.zIndex = String(2 + Math.round(depth * 10));
    });
  }

  function rotateTo(index) {
    const target = Math.PI / 2 - index * step;
    const delta = ((target - angle + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    if (reducedMotion.matches) { angle += delta; motion = null; draw(); return; }
    motion = { from: angle, delta, start: performance.now(), duration: 680 };
  }

  function updateSelection(mode) {
    const index = modeIndex.get(mode);
    if (index === undefined) return;
    buttons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.agentMode === mode)));
    title.textContent = buttons[index].querySelector("strong").textContent;
    description.textContent = buttons[index].querySelector(".agent-mode-description").textContent;
  }
  window.updateAgentOrbitSelection = updateSelection;
  window.pinAgentOrbit = () => { pinned = true; };
  window.selectAgentOrbit = mode => {
    const index = modeIndex.get(mode);
    if (index === undefined) return;
    pinned = true;
    updateSelection(mode);
    pauseUntil = performance.now() + 8500;
    rotateTo(index);
  };

  function advance(direction) {
    const index = modeIndex.get(activeAgentMode) || 0;
    setAgentMode(buttons[(index + direction + buttons.length) % buttons.length].dataset.agentMode);
  }
  document.getElementById("agentOrbitPrevious").addEventListener("click", () => advance(-1));
  document.getElementById("agentOrbitNext").addEventListener("click", () => advance(1));
  stage.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      advance(event.key === "ArrowRight" ? 1 : -1);
      buttons[modeIndex.get(activeAgentMode)].focus();
    }
  });
  stage.addEventListener("pointerdown", event => {
    if (event.target.closest("button")) return;
    drag = { pointerId: event.pointerId, x: event.clientX, angle };
    stage.setPointerCapture(event.pointerId);
    motion = null;
  });
  stage.addEventListener("pointermove", event => {
    if (!drag || drag.pointerId !== event.pointerId) return;
    angle = drag.angle + (event.clientX - drag.x) / Math.max(stage.clientWidth, 1) * Math.PI * 2;
    draw();
  });
  function finishDrag(event) {
    if (!drag || drag.pointerId !== event.pointerId) return;
    drag = null;
    pauseUntil = performance.now() + 8500;
    const front = buttons.map((_, index) => ({ index, depth: Math.sin(angle + index * step) })).sort((a, b) => b.depth - a.depth)[0];
    setAgentMode(buttons[front.index].dataset.agentMode);
  }
  stage.addEventListener("pointerup", finishDrag);
  stage.addEventListener("pointercancel", finishDrag);

  function tick(now) {
    const elapsed = Math.min(50, now - (lastFrame || now));
    lastFrame = now;
    if (motion) {
      const progress = Math.min(1, (now - motion.start) / motion.duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      angle = motion.from + motion.delta * eased;
      if (progress === 1) motion = null;
    } else if (!pinned && !reducedMotion.matches && !drag && !document.hidden && document.getElementById("insight").classList.contains("active") && !stage.matches(":hover") && !document.getElementById("insight").contains(document.activeElement) && now > pauseUntil) {
      angle += elapsed * .000075;
      const front = buttons.map((_, index) => ({ index, depth: Math.sin(angle + index * step) })).sort((a, b) => b.depth - a.depth)[0];
      const frontMode = buttons[front.index].dataset.agentMode;
      if (frontMode !== activeAgentMode) setAgentMode(frontMode, { fromOrbit: true });
    }
    if (document.getElementById("insight").classList.contains("active")) draw();
    requestAnimationFrame(tick);
  }
  new ResizeObserver(draw).observe(stage);
  draw();
  requestAnimationFrame(tick);
})();
