window.addEventListener("error", (e) => {
  console.error("Study Buddy error:", e.message, e.filename, e.lineno);
});

// --- DOM Hooks ---
const introScreen = document.querySelector("#musa-intro");
const pomodoroApp = document.querySelector("#pomodoro-app");
const chatForm = document.querySelector("#musa-chat-form");
const chatInput = document.querySelector("#musa-chat-input");
const userReplyBubble = document.querySelector("#user-reply-bubble");
const musaFollowupBubble = document.querySelector("#musa-followup-bubble");
const introStartBtn = document.querySelector("#intro-start-btn");
const meetMusaBtn = document.querySelector("#meet-musa-btn");

const buddyCard = document.querySelector(".app-main .card");
const buddyStage = document.querySelector(".buddy-stage");
const buddyBanner = document.querySelector(".buddy-banner");
const buddyStatus = document.querySelector(".buddy-status");
const timerReadout = document.querySelector(".timer-readout");
const phaseLabel = document.querySelector(".phase-label");
const blockReadout = document.querySelector(".block-readout");
const hydrationCard = document.querySelector("#hydration-reminder");

const startBtn = document.querySelector(".start-btn");
const resetBtn = document.querySelector(".reset-btn");
const sessionBtn = document.querySelector(".session-btn");
const soundToggle = document.querySelector(".sound-toggle");
const fullscreenBtn = document.querySelector(".fullscreen-btn");
const volumeSlider = document.querySelector("#sound-volume");

const blockInput = document.querySelector("#block-minutes");
const sessionInput = document.querySelector("#session-minutes");
const breakInput = document.querySelector("#break-minutes");
const presetBtns = document.querySelectorAll(".preset-btn");

const taskInput = document.querySelector("#task-input");
const addTaskBtn = document.querySelector(".add-task-btn");
const taskList = document.querySelector(".task-list");

// --- Audio & Cadence Config ---
const TYPING_BURST_MIN_MS = 190;
const TYPING_BURST_MAX_MS = 320;
const TYPING_PAUSE_MIN_MS = 900;
const TYPING_PAUSE_MAX_MS = 2200;

let audioCtx = null;
let typingSoundTimer = null;
let typingBurstLeft = 0;
let bellStopTimer = null;
let bellNodes = [];
let countdownTimer = null;

// --- Timer State ---
let phase = "focus"; // "focus" | "break"
let isRunning = false;
let soundEnabled = true;

let sessionSecondsLeft = (Number(sessionInput?.value) || 25) * 60;
let blockSecondsLeft = (Number(blockInput?.value) || 180) * 60;

// --- Helpers ---
function formatTime(totalSec) {
  const safe = Math.max(0, Math.floor(totalSec));
  const mins = String(Math.floor(safe / 60)).padStart(2, "0");
  const secs = String(safe % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function setBuddyStatus(message) {
  if (!buddyStatus) return;
  if (!message || message.toLowerCase().includes("typing along with you")) {
    buddyStatus.textContent = "";
    buddyStatus.hidden = true;
    return;
  }
  buddyStatus.textContent = message;
  buddyStatus.hidden = false;
}

async function ensureAudioReady() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioCtx) audioCtx = new AudioContextClass();
  if (audioCtx.state === "suspended") {
    try {
      await audioCtx.resume();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

function getVolumeGain() {
  if (!soundEnabled) return 0;
  return Math.max(0, Math.min(1, (Number(volumeSlider?.value) || 0) / 100));
}

function clearPendingTypingTimer() {
  clearTimeout(typingSoundTimer);
  typingSoundTimer = null;
}

function stopTypingSound() {
  clearPendingTypingTimer();
  typingBurstLeft = 0;
}

async function playKeystrokeSound() {
  if (!soundEnabled || !isRunning || phase !== "focus") return;
  const vol = getVolumeGain();
  if (vol <= 0) return;

  const ctx = await ensureAudioReady();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = "triangle";
  osc.frequency.setValueAtTime(540 + Math.random() * 220, now);

  gain.gain.setValueAtTime(0.08 * vol, now);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.032);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + 0.035);
}

function scheduleTypingSound() {
  clearPendingTypingTimer();
  if (!soundEnabled || !isRunning || phase !== "focus") return;

  if (typingBurstLeft <= 0) {
    typingBurstLeft = 2 + Math.floor(Math.random() * 5);
    const pause =
      TYPING_PAUSE_MIN_MS +
      Math.random() * (TYPING_PAUSE_MAX_MS - TYPING_PAUSE_MIN_MS);
    typingSoundTimer = setTimeout(scheduleTypingSound, pause);
    return;
  }

  const delay =
    TYPING_BURST_MIN_MS +
    Math.random() * (TYPING_BURST_MAX_MS - TYPING_BURST_MIN_MS);

  typingSoundTimer = setTimeout(() => {
    typingBurstLeft -= 1;
    playKeystrokeSound();
    scheduleTypingSound();
  }, delay);
}

async function playPopSound() {
  const vol = getVolumeGain();
  if (vol <= 0) return;

  const ctx = await ensureAudioReady();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(280, now);
  osc.frequency.exponentialRampToValueAtTime(620, now + 0.065);

  gain.gain.setValueAtTime(0.2 * vol, now);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.08);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + 0.085);
}

async function playStartSound() {
  const vol = getVolumeGain();
  if (vol <= 0) return;

  const ctx = await ensureAudioReady();
  if (!ctx) return;

  const now = ctx.currentTime;
  [523.25, 659.25].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = now + i * 0.08;

    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, t);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.24 * vol, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.19);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.21);
  });
}

async function playFinishSound() {
  const vol = getVolumeGain();
  if (vol <= 0) return;

  const ctx = await ensureAudioReady();
  if (!ctx) return;

  const now = ctx.currentTime;
  [659.25, 783.99, 1046.5].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = now + i * 0.12;

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.26 * vol, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.65);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.7);
  });
}

function stopBellSound() {
  clearTimeout(bellStopTimer);
  bellStopTimer = null;

  const ctx = audioCtx;
  bellNodes.forEach(({ osc, gain }) => {
    try {
      if (ctx) {
        gain.gain.cancelScheduledValues(ctx.currentTime);
        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      }
      osc.stop();
    } catch {
      // Already stopped
    }
  });
  bellNodes = [];
}

async function playBellSound() {
  const vol = getVolumeGain();
  if (vol <= 0) return;

  const ctx = await ensureAudioReady();
  if (!ctx) return;

  stopBellSound();

  const now = ctx.currentTime;
  const duration = 3.2;
  const partials = [
    { freq: 880, peak: 0.26, decay: 3.1 },
    { freq: 1760, peak: 0.09, decay: 1.9 },
    { freq: 2637, peak: 0.04, decay: 1.1 },
  ];

  bellNodes = partials.map(({ freq, peak, decay }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.992, now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak * vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + decay);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.05);

    return { osc, gain };
  });

  bellStopTimer = setTimeout(stopBellSound, duration * 1000 + 120);
}

function applyVisualState() {
  if (!buddyStage) return;

  const visualState = phase === "break" ? "break" : isRunning ? "focus" : "idle";
  buddyStage.dataset.state = visualState;
  buddyStage.dataset.roam = "false";

  if (hydrationCard) hydrationCard.hidden = phase !== "break";

  if (buddyBanner) {
    buddyBanner.textContent =
      phase === "break" ? "Tea & crochet break!" : "You've got this!";
  }

  if (phaseLabel) {
    phaseLabel.textContent =
      phase === "break" ? "Break session" : "Focus session";
  }

  if (sessionBtn) {
    sessionBtn.textContent = phase === "break" ? "Break" : "Session";
  }

  if (phase === "break") setBuddyStatus("Hydration & crochet break.");
  else if (!isRunning) setBuddyStatus("Ready to study with you.");
  else setBuddyStatus("");
}

function renderTimer() {
  if (timerReadout) timerReadout.textContent = formatTime(sessionSecondsLeft);
  if (blockReadout) {
    blockReadout.textContent = `Block left: ${formatTime(blockSecondsLeft)}`;
  }
  if (startBtn) startBtn.textContent = isRunning ? "Pause" : "Start";
  if (soundToggle) {
    soundToggle.textContent = soundEnabled ? "Sound: On" : "Sound: Off";
    soundToggle.setAttribute("aria-pressed", String(soundEnabled));
  }
  applyVisualState();
}

function setPhase(nextPhase, { ringBell = false } = {}) {
  phase = nextPhase;
  const mins =
    phase === "focus"
      ? Math.max(1, Number(sessionInput?.value) || 25)
      : Math.max(1, Number(breakInput?.value) || 5);
  sessionSecondsLeft = mins * 60;

  if (ringBell) {
    playFinishSound();
    playBellSound();
  }

  if (phase === "focus" && isRunning) scheduleTypingSound();
  else stopTypingSound();
  renderTimer();
}

function tick() {
  if (!isRunning) return;

  if (sessionSecondsLeft > 0) sessionSecondsLeft -= 1;
  if (blockSecondsLeft > 0) blockSecondsLeft -= 1;

  if (sessionSecondsLeft <= 0) {
    setPhase(phase === "focus" ? "break" : "focus", { ringBell: true });
  }

  if (blockSecondsLeft <= 0) {
    pauseTimer();
    playFinishSound();
    playBellSound();
    setBuddyStatus("Block finished.");
  }

  renderTimer();
}

function startTimer() {
  ensureAudioReady();
  if (isRunning) return;
  isRunning = true;
  playStartSound();
  countdownTimer = setInterval(tick, 1000);
  if (phase === "focus") scheduleTypingSound();
  renderTimer();
}

function pauseTimer() {
  isRunning = false;
  clearInterval(countdownTimer);
  countdownTimer = null;
  stopTypingSound();
  renderTimer();
}

function resetTimer() {
  pauseTimer();
  stopBellSound();
  phase = "focus";
  sessionSecondsLeft = Math.max(1, Number(sessionInput?.value) || 25) * 60;
  blockSecondsLeft = Math.max(1, Number(blockInput?.value) || 180) * 60;
  renderTimer();
}

// --- Fullscreen Mode ---
function isFullscreenActive() {
  return Boolean(
    buddyCard &&
      (document.fullscreenElement === buddyCard ||
        buddyCard.classList.contains("is-fullscreen"))
  );
}

function syncFullscreenUi() {
  if (!fullscreenBtn) return;
  const active = isFullscreenActive();
  fullscreenBtn.textContent = active ? "Exit Fullscreen" : "Fullscreen";
  fullscreenBtn.setAttribute("aria-pressed", String(active));
}

async function toggleFullscreen() {
  if (!buddyCard) return;
  try {
    if (document.fullscreenElement === buddyCard) {
      await document.exitFullscreen();
    } else if (buddyCard.classList.contains("is-fullscreen")) {
      buddyCard.classList.remove("is-fullscreen");
    } else if (buddyCard.requestFullscreen) {
      await buddyCard.requestFullscreen();
    } else {
      buddyCard.classList.toggle("is-fullscreen");
    }
  } catch {
    buddyCard.classList.toggle("is-fullscreen");
  }
  syncFullscreenUi();
}

// --- Intro Gate ---
function openApp() {
  if (introScreen) introScreen.hidden = true;
  if (pomodoroApp) pomodoroApp.hidden = false;
  renderTimer();
}

function openIntro() {
  pauseTimer();
  stopBellSound();
  if (document.fullscreenElement && document.exitFullscreen) {
    document.exitFullscreen().catch(() => {});
  }
  buddyCard?.classList.remove("is-fullscreen");
  syncFullscreenUi();
  if (pomodoroApp) pomodoroApp.hidden = true;
  if (introScreen) introScreen.hidden = false;
}

chatForm?.addEventListener("submit", (e) => {
  e.preventDefault();
  playPopSound();
  const text = (chatInput?.value || "").trim() || "Hello Musa";
  if (userReplyBubble) {
    userReplyBubble.textContent = text;
    userReplyBubble.hidden = false;
  }
  if (musaFollowupBubble) musaFollowupBubble.hidden = false;
  if (introStartBtn) introStartBtn.hidden = false;
  if (chatInput) chatInput.value = "";
});

introStartBtn?.addEventListener("click", () => {
  playPopSound();
  openApp();
  startTimer();
});

meetMusaBtn?.addEventListener("click", () => {
  playPopSound();
  openIntro();
});

// --- Controls ---
startBtn?.addEventListener("click", () => {
  if (isRunning) {
    playPopSound();
    pauseTimer();
  } else {
    startTimer();
  }
});

resetBtn?.addEventListener("click", () => {
  playPopSound();
  resetTimer();
});

sessionBtn?.addEventListener("click", () => {
  playPopSound();
  setPhase(phase === "focus" ? "break" : "focus", { ringBell: true });
});

soundToggle?.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  if (soundEnabled) {
    playPopSound();
    if (isRunning && phase === "focus") scheduleTypingSound();
  } else {
    stopTypingSound();
    stopBellSound();
  }
  renderTimer();
});

fullscreenBtn?.addEventListener("click", () => {
  playPopSound();
  toggleFullscreen();
});
document.addEventListener("fullscreenchange", syncFullscreenUi);

volumeSlider?.addEventListener("input", () => {
  if (soundEnabled && isRunning && phase === "focus" && !typingSoundTimer) {
    scheduleTypingSound();
  }
});

blockInput?.addEventListener("change", () => {
  if (!isRunning) {
    blockSecondsLeft = Math.max(1, Number(blockInput.value) || 180) * 60;
    renderTimer();
  }
});

sessionInput?.addEventListener("change", () => {
  if (!isRunning && phase === "focus") {
    sessionSecondsLeft = Math.max(1, Number(sessionInput.value) || 25) * 60;
    renderTimer();
  }
});

breakInput?.addEventListener("change", () => {
  if (!isRunning && phase === "break") {
    sessionSecondsLeft = Math.max(1, Number(breakInput.value) || 5) * 60;
    renderTimer();
  }
});

presetBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    playPopSound();
    const b = Number(btn.dataset.block) || 180;
    const s = Number(btn.dataset.session) || 25;
    const br = Number(btn.dataset.break) || 5;
    if (blockInput) blockInput.value = String(b);
    if (sessionInput) sessionInput.value = String(s);
    if (breakInput) breakInput.value = String(br);
    resetTimer();
  });
});

// --- Tasks ---
function addTask() {
  const text = (taskInput?.value || "").trim();
  if (!text || !taskList) return;

  playPopSound();
  const li = document.createElement("li");
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  const span = document.createElement("span");
  span.textContent = text;

  checkbox.addEventListener("change", () => {
    playPopSound();
    li.classList.toggle("completed", checkbox.checked);
  });

  li.append(checkbox, span);
  taskList.appendChild(li);
  taskInput.value = "";
}

addTaskBtn?.addEventListener("click", addTask);
taskInput?.addEventListener("keydown", (e) => {
  if (e.key === "Enter") addTask();
});

renderTimer();
syncFullscreenUi();
