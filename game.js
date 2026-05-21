const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");

const menu = document.querySelector("#menu");
const pauseOverlay = document.querySelector("#pauseOverlay");
const startButton = document.querySelector("#startButton");
const resumeButton = document.querySelector("#resumeButton");
const modeButtons = [...document.querySelectorAll(".choice")];
const difficultyButtons = [...document.querySelectorAll(".difficulty")];
const ruleButtons = [...document.querySelectorAll(".rule")];
const difficultyGroup = document.querySelector("#difficultyGroup");
const leftScoreEl = document.querySelector("#leftScore");
const rightScoreEl = document.querySelector("#rightScore");
const leftLabelEl = document.querySelector("#leftLabel");
const rightLabelEl = document.querySelector("#rightLabel");
const timerEl = document.querySelector("#timer");
const rightHelpEl = document.querySelector("#rightHelp");
const resultTextEl = document.querySelector("#resultText");

const STAGE_SECONDS = 10;
const TARGET_SCORE = 5;

const backgrounds = [
  { name: "STAGE 1", src: "assets/bg-stage-1.svg" },
  { name: "STAGE 2", src: "assets/bg-stage-2.jpg" },
  { name: "STAGE 3", src: "assets/bg-stage-3.jpg" },
  { name: "STAGE 4", src: "assets/bg-stage-4.jpg" },
];

const difficultySettings = {
  easy: {
    ballSpeed: 330,
    speedGain: 42,
    cpuSkill: 0.055,
    cpuMaxSpeed: 390,
    playerHeight: 116,
  },
  normal: {
    ballSpeed: 390,
    speedGain: 54,
    cpuSkill: 0.078,
    cpuMaxSpeed: 475,
    playerHeight: 96,
  },
  hard: {
    ballSpeed: 450,
    speedGain: 68,
    cpuSkill: 0.105,
    cpuMaxSpeed: 580,
    playerHeight: 78,
  },
};

const keys = new Set();
const loadedBackgrounds = backgrounds.map((item) => {
  const image = new Image();
  image.src = item.src;
  return image;
});

let selectedMode = "one";
let selectedDifficulty = "easy";
let selectedRule = "time";
let lastTime = 0;
let running = false;
let paused = false;
let waitingForServe = false;
let serveDirection = 1;
let message = "くりっくでスタート";
let subMessage = "";
let pointFlash = null;

const game = {
  width: canvas.width,
  height: canvas.height,
  mode: selectedMode,
  rule: selectedRule,
  difficulty: difficultySettings[selectedDifficulty],
  stage: 0,
  stageElapsed: 0,
  leftScore: 0,
  rightScore: 0,
  paddleWidth: 14,
  ballRadius: 11,
  left: { x: 34, y: 0, h: 96 },
  right: { x: canvas.width - 48, y: 0, h: 96 },
  ball: { x: canvas.width / 2, y: canvas.height / 2, vx: 0, vy: 0, speed: 360 },
};

function setActive(buttons, activeButton) {
  buttons.forEach((button) => button.classList.toggle("active", button === activeButton));
}

modeButtons.forEach((button) => {
  button.addEventListener("click", () => {
    selectedMode = button.dataset.mode;
    setActive(modeButtons, button);
    difficultyGroup.hidden = selectedMode === "two";
    rightHelpEl.textContent = selectedMode === "one" ? "みぎ: あいて" : "みぎ: ↑ / ↓";
    updateLabels();
  });
});

difficultyButtons.forEach((button) => {
  button.addEventListener("click", () => {
    selectedDifficulty = button.dataset.difficulty;
    setActive(difficultyButtons, button);
  });
});

ruleButtons.forEach((button) => {
  button.addEventListener("click", () => {
    selectedRule = button.dataset.rule;
    setActive(ruleButtons, button);
    game.rule = selectedRule;
    updateLabels();
  });
});

startButton.addEventListener("click", startGame);
resumeButton.addEventListener("click", togglePause);

window.addEventListener("keydown", (event) => {
  if (["ArrowUp", "ArrowDown", " ", "Spacebar"].includes(event.key)) {
    event.preventDefault();
  }

  if (event.code === "Space" && running) {
    togglePause();
    return;
  }

  keys.add(event.key.toLowerCase());
});

window.addEventListener("keyup", (event) => {
  keys.delete(event.key.toLowerCase());
});

canvas.addEventListener("pointermove", (event) => {
  if (!running || paused) return;
  const rect = canvas.getBoundingClientRect();
  const y = ((event.clientY - rect.top) / rect.height) * game.height;
  game.left.y = clamp(y - game.left.h / 2, 14, game.height - game.left.h - 14);
});

canvas.addEventListener("pointerdown", () => {
  if (!running || paused || !waitingForServe) return;
  launchBall();
});

function startGame() {
  game.mode = selectedMode;
  game.rule = selectedRule;
  game.difficulty = difficultySettings[selectedDifficulty];
  game.leftScore = 0;
  game.rightScore = 0;
  game.stage = 0;
  game.stageElapsed = 0;
  game.left.h = game.mode === "one" ? game.difficulty.playerHeight : 104;
  game.right.h = game.mode === "one" ? 96 : 104;
  game.left.y = game.height / 2 - game.left.h / 2;
  game.right.y = game.height / 2 - game.right.h / 2;
  game.ball.speed = game.mode === "one" ? game.difficulty.ballSpeed : 350;
  startButton.textContent = "もういちど";
  resultTextEl.hidden = true;
  resultTextEl.textContent = "";
  updateLabels();
  prepareServe(Math.random() > 0.5 ? 1 : -1, "くりっくでスタート", "さいしょのボールをうとう");
  running = true;
  paused = false;
  menu.classList.add("hidden");
  pauseOverlay.classList.add("hidden");
  lastTime = performance.now();
  requestAnimationFrame(loop);
}

function togglePause() {
  paused = !paused;
  pauseOverlay.classList.toggle("hidden", !paused);
  if (!paused) {
    lastTime = performance.now();
    requestAnimationFrame(loop);
  }
}

function loop(now) {
  if (!running || paused) return;
  const dt = Math.min((now - lastTime) / 1000, 0.035);
  lastTime = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

function update(dt) {
  if (!waitingForServe) {
    game.stageElapsed += dt;
    if (game.stageElapsed >= STAGE_SECONDS) {
      game.stageElapsed -= STAGE_SECONDS;
      advanceStage();
      if (!running) return;
    }
  }

  movePaddles(dt);
  if (!waitingForServe) {
    moveBall(dt);
  }
  updateLabels();
}

function advanceStage() {
  if (game.rule === "time" && game.stage === backgrounds.length - 1) {
    finishGame();
    return;
  }

  game.stage = (game.stage + 1) % backgrounds.length;
  const gain = game.mode === "one" ? game.difficulty.speedGain : 48;
  const previousSpeed = Math.hypot(game.ball.vx, game.ball.vy) || game.ball.speed;
  game.ball.speed += gain;

  if (!waitingForServe) {
    game.ball.vx = (game.ball.vx / previousSpeed) * game.ball.speed;
    game.ball.vy = (game.ball.vy / previousSpeed) * game.ball.speed;
  }
}

function movePaddles(dt) {
  const playerSpeed = 560;
  let leftDir = 0;
  if (keys.has("w")) leftDir -= 1;
  if (keys.has("s")) leftDir += 1;
  game.left.y = clamp(game.left.y + leftDir * playerSpeed * dt, 14, game.height - game.left.h - 14);

  if (game.mode === "two") {
    let rightDir = 0;
    if (keys.has("arrowup")) rightDir -= 1;
    if (keys.has("arrowdown")) rightDir += 1;
    game.right.y = clamp(game.right.y + rightDir * playerSpeed * dt, 14, game.height - game.right.h - 14);
    return;
  }

  const target = game.ball.y - game.right.h / 2;
  const prediction = game.ball.vx > 0 ? target + game.ball.vy * 0.1 : game.height / 2 - game.right.h / 2;
  const desired = game.right.y + (prediction - game.right.y) * game.difficulty.cpuSkill;
  const maxMove = game.difficulty.cpuMaxSpeed * dt;
  game.right.y = clamp(
    game.right.y + clamp(desired - game.right.y, -maxMove, maxMove),
    14,
    game.height - game.right.h - 14,
  );
}

function moveBall(dt) {
  const ball = game.ball;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  if (ball.y < game.ballRadius || ball.y > game.height - game.ballRadius) {
    ball.y = clamp(ball.y, game.ballRadius, game.height - game.ballRadius);
    ball.vy *= -1;
  }

  collideWithPaddle(game.left, 1);
  collideWithPaddle(game.right, -1);

  if (ball.x < -40) {
    game.rightScore += 1;
    handlePoint(-1, "みぎに +1");
  }

  if (ball.x > game.width + 40) {
    game.leftScore += 1;
    handlePoint(1, "ひだりに +1");
  }
}

function collideWithPaddle(paddle, direction) {
  const ball = game.ball;
  const withinX =
    direction > 0
      ? ball.x - game.ballRadius < paddle.x + game.paddleWidth && ball.x > paddle.x
      : ball.x + game.ballRadius > paddle.x && ball.x < paddle.x + game.paddleWidth;
  const withinY = ball.y > paddle.y && ball.y < paddle.y + paddle.h;

  if (!withinX || !withinY) return;

  const impact = (ball.y - (paddle.y + paddle.h / 2)) / (paddle.h / 2);
  const angle = impact * 0.84;
  ball.speed = Math.min(ball.speed + 8, 880);
  ball.vx = Math.cos(angle) * ball.speed * direction;
  ball.vy = Math.sin(angle) * ball.speed;
  ball.x = direction > 0 ? paddle.x + game.paddleWidth + game.ballRadius : paddle.x - game.ballRadius;
}

function handlePoint(direction, text) {
  pointFlash = { text, time: 1.1 };

  if (game.rule === "score" && (game.leftScore >= TARGET_SCORE || game.rightScore >= TARGET_SCORE)) {
    finishGame();
    return;
  }

  prepareServe(direction, text, "くりっくでさいかい");
}

function finishGame() {
  if (game.leftScore === game.rightScore) {
    message = "ひきわけ";
  } else {
    message = game.leftScore > game.rightScore ? "ひだりのかち" : "みぎのかち";
  }
  subMessage = "もういちどあそぶ？";
  waitingForServe = false;
  running = false;
  paused = false;
  menu.classList.remove("hidden");
  pauseOverlay.classList.add("hidden");
  startButton.textContent = "もういちど";
  resultTextEl.hidden = false;
  resultTextEl.textContent = message;
  updateLabels();
  draw();
}

function prepareServe(direction, mainText, nextText) {
  serveDirection = direction;
  waitingForServe = true;
  message = mainText;
  subMessage = nextText;
  game.ball.x = game.width / 2;
  game.ball.y = game.height / 2;
  game.ball.vx = 0;
  game.ball.vy = 0;
}

function launchBall() {
  waitingForServe = false;
  message = "";
  subMessage = "";
  const angle = randomBetween(-0.45, 0.45);
  game.ball.vx = Math.cos(angle) * game.ball.speed * serveDirection;
  game.ball.vy = Math.sin(angle) * game.ball.speed;
}

function draw() {
  drawBackground();
  drawField();
  drawPaddle(game.left);
  drawPaddle(game.right);
  drawBall();
  drawPointFlash();

  if (message) {
    ctx.fillStyle = "rgba(255, 244, 252, 0.55)";
    ctx.fillRect(0, 0, game.width, game.height);
    ctx.fillStyle = "#ff6daf";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 12;
    ctx.font = "48px 'Mochiy Pop P One', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    ctx.strokeText(message, game.width / 2, game.height / 2 - 8);
    ctx.fillText(message, game.width / 2, game.height / 2 - 8);

    if (subMessage) {
      ctx.fillStyle = "#6abce9";
      ctx.font = "24px 'Mochiy Pop P One', system-ui, sans-serif";
      ctx.fillText(subMessage, game.width / 2, game.height / 2 + 48);
    }
  }
}

function drawPointFlash() {
  if (!pointFlash || pointFlash.time <= 0) return;
  pointFlash.time -= 1 / 60;
  const alpha = clamp(pointFlash.time, 0, 1);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "#ff82bd";
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 10;
  ctx.font = "44px 'Mochiy Pop P One', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.strokeText(pointFlash.text, game.width / 2, 104);
  ctx.fillText(pointFlash.text, game.width / 2, 104);
  ctx.restore();
}

function drawBackground() {
  const image = loadedBackgrounds[game.stage];
  if (image.complete && image.naturalWidth) {
    ctx.drawImage(image, 0, 0, game.width, game.height);
    return;
  }

  ctx.fillStyle = "#afe8e4";
  ctx.fillRect(0, 0, game.width, game.height);
}

function drawField() {
  ctx.save();
  ctx.globalAlpha = 0.76;
  ctx.strokeStyle = "rgba(255,255,255,0.74)";
  ctx.lineWidth = 4;
  ctx.setLineDash([16, 18]);
  ctx.beginPath();
  ctx.moveTo(game.width / 2, 28);
  ctx.lineTo(game.width / 2, game.height - 28);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(game.width / 2, game.height / 2, 68, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawPaddle(paddle) {
  ctx.fillStyle = "rgba(122, 87, 145, 0.18)";
  roundRect(paddle.x + 5, paddle.y + 6, game.paddleWidth, paddle.h, 8);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  roundRect(paddle.x, paddle.y, game.paddleWidth, paddle.h, 8);
  ctx.fill();
}

function drawBall() {
  ctx.beginPath();
  ctx.arc(game.ball.x + 4, game.ball.y + 5, game.ballRadius, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(122, 87, 145, 0.18)";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(game.ball.x, game.ball.y, game.ballRadius, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#ffc6df";
  ctx.lineWidth = 4;
  ctx.stroke();
}

function updateLabels() {
  leftScoreEl.textContent = game.leftScore;
  rightScoreEl.textContent = game.rightScore;
  leftLabelEl.textContent = "ひだり";
  rightLabelEl.textContent = selectedMode === "one" ? "あいて" : "みぎ";
  timerEl.textContent =
    selectedRule === "score" ? `${TARGET_SCORE}てん` : Math.max(0, STAGE_SECONDS - game.stageElapsed).toFixed(1);
}

function roundRect(x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

updateLabels();
draw();
