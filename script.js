'use strict';

const getElement = (id) => {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Elemento obrigatório não encontrado: #${id}`);
  }
  return element;
};

const controls = [
  { key: 'pTx', number: getElement('pTxNum'), range: getElement('pTxRange') },
  { key: 'gTx', number: getElement('gTxNum'), range: getElement('gTxRange') },
  { key: 'lPath', number: getElement('lPathNum'), range: getElement('lPathRange') },
  { key: 'gRx', number: getElement('gRxNum'), range: getElement('gRxRange') },
  { key: 'thRx', number: getElement('thRxNum'), range: getElement('thRxRange') }
];

const eirpOutput = getElement('eirpOutput');
const linkBudgetOutput = getElement('linkBudgetOutput');
const linkMarginOutput = getElement('linkMarginOutput');
const linkStatus = getElement('linkStatus');
const canvas = getElement('simCanvas');
const context = canvas.getContext('2d');

if (!context) {
  throw new Error('Não foi possível inicializar o contexto 2D do canvas.');
}

const statusClasses = ['status-good', 'status-weak', 'status-lost'];
const state = {
  linkMargin: 0,
  status: 'lost',
  gTx: 0,
  gRx: 0,
  lPath: 0,
  animationStart: performance.now()
};

const presets = {
  urban: { pTx: 14, gTx: 2, lPath: 105, gRx: 2, thRx: -123 },
  suburban: { pTx: 17, gTx: 5, lPath: 125, gRx: 3, thRx: -129 },
  'long-range': { pTx: 20, gTx: 8, lPath: 148, gRx: 6, thRx: -137 }
};
const presetButtons = Array.from(document.querySelectorAll('.preset-button'));

function normalizeValue(control, value) {
  const min = Number(control.range.min);
  const max = Number(control.range.max);
  const boundedValue = Math.min(max, Math.max(min, value));

  control.range.value = String(boundedValue);
  return Number(control.range.value);
}

function updateFromControl(control, source) {
  const rawValue = source.value.trim();
  const parsedValue = Number(rawValue);

  if (rawValue === '' || !Number.isFinite(parsedValue)) {
    return false;
  }

  const value = normalizeValue(control, parsedValue);
  control.number.value = String(value);
  control.range.value = String(value);
  control.lastValidValue = value;
  presetButtons.forEach((button) => button.setAttribute('aria-pressed', 'false'));
  updateResults();
  return true;
}

function restoreControl(control) {
  control.number.value = String(control.lastValidValue);
  control.range.value = String(control.lastValidValue);
  updateResults();
}

controls.forEach((control) => {
  const initialValue = Number(control.number.value);
  control.lastValidValue = normalizeValue(control, initialValue);
  control.number.value = String(control.lastValidValue);

  control.range.addEventListener('input', () => {
    updateFromControl(control, control.range);
  });

  control.number.addEventListener('input', () => {
    updateFromControl(control, control.number);
  });

  control.number.addEventListener('change', () => {
    if (!updateFromControl(control, control.number)) {
      restoreControl(control);
    }
  });
});

presetButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const preset = presets[button.dataset.preset];
    if (!preset) {
      throw new Error(`Preset não encontrado: ${button.dataset.preset}`);
    }

    controls.forEach((control) => {
      const value = normalizeValue(control, preset[control.key]);
      control.number.value = String(value);
      control.range.value = String(value);
      control.lastValidValue = value;
    });

    presetButtons.forEach((presetButton) => {
      presetButton.setAttribute('aria-pressed', String(presetButton === button));
    });
    updateResults();
  });
});

function updateResults() {
  const values = Object.fromEntries(
    controls.map(({ key, number }) => [key, Number(number.value)])
  );
  const eirp = values.pTx + values.gTx;
  const linkBudget = eirp + values.gRx - values.thRx;
  const linkMargin = eirp - values.lPath + values.gRx - values.thRx;

  eirpOutput.textContent = eirp.toFixed(1);
  linkBudgetOutput.textContent = linkBudget.toFixed(1);
  linkMarginOutput.textContent = linkMargin.toFixed(1);

  state.linkMargin = linkMargin;
  state.gTx = values.gTx;
  state.gRx = values.gRx;
  state.lPath = values.lPath;

  if (linkMargin >= 10) {
    state.status = 'good';
    linkStatus.textContent = 'Sinal Forte';
    linkStatus.classList.remove(...statusClasses);
    linkStatus.classList.add('status-good');
  } else if (linkMargin >= 0) {
    state.status = 'weak';
    linkStatus.textContent = 'Sinal Fraco / Limiar';
    linkStatus.classList.remove(...statusClasses);
    linkStatus.classList.add('status-weak');
  } else {
    state.status = 'lost';
    linkStatus.textContent = 'Enlace Perdido';
    linkStatus.classList.remove(...statusClasses);
    linkStatus.classList.add('status-lost');
  }
}

let canvasSize = null;

function resizeCanvas() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width === 0 || height === 0) {
    canvasSize = null;
    return;
  }

  const pixelRatio = window.devicePixelRatio || 1;
  const pixelWidth = Math.round(width * pixelRatio);
  const pixelHeight = Math.round(height * pixelRatio);

  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }

  canvasSize = {
    width,
    height,
    scaleX: pixelWidth / width,
    scaleY: pixelHeight / height
  };
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function roundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawBackground(width, height, groundY, scale) {
  const sky = context.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, '#101e34');
  sky.addColorStop(1, '#14243a');
  context.fillStyle = sky;
  context.fillRect(0, 0, width, groundY);

  context.save();
  context.strokeStyle = 'rgba(125, 211, 252, 0.055)';
  context.lineWidth = Math.max(0.5, scale);
  for (let x = 0; x <= width; x += 40 * scale) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, groundY);
    context.stroke();
  }
  for (let y = 0; y <= groundY; y += 40 * scale) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }
  context.restore();

  const soil = context.createLinearGradient(0, groundY, 0, height);
  soil.addColorStop(0, '#263c3a');
  soil.addColorStop(1, '#172d30');
  context.fillStyle = soil;
  context.fillRect(0, groundY, width, height - groundY);

  context.strokeStyle = '#52736b';
  context.lineWidth = 2 * scale;
  context.beginPath();
  context.moveTo(0, groundY);
  context.lineTo(width, groundY);
  context.stroke();

  context.strokeStyle = 'rgba(134, 239, 172, 0.28)';
  context.lineWidth = scale;
  for (let x = 12 * scale; x < width; x += 27 * scale) {
    context.beginPath();
    context.moveTo(x, groundY);
    context.lineTo(x - 3 * scale, groundY - 4 * scale);
    context.moveTo(x + 2 * scale, groundY);
    context.lineTo(x + 5 * scale, groundY - 3 * scale);
    context.stroke();
  }
}

function drawTower(x, top, groundY, scale) {
  const halfWidth = 17 * scale;
  const leftBase = x - halfWidth;
  const rightBase = x + halfWidth;
  const towerTop = top + 13 * scale;

  context.save();
  context.strokeStyle = '#94a3b8';
  context.lineWidth = 2.2 * scale;
  context.beginPath();
  context.moveTo(leftBase, groundY);
  context.lineTo(x - 5 * scale, towerTop);
  context.moveTo(rightBase, groundY);
  context.lineTo(x + 5 * scale, towerTop);
  context.moveTo(x - 5 * scale, towerTop);
  context.lineTo(x + 5 * scale, towerTop);
  context.stroke();

  context.strokeStyle = '#647b94';
  context.lineWidth = 1.2 * scale;
  const sections = 6;
  for (let index = 0; index < sections; index += 1) {
    const progressA = index / sections;
    const progressB = (index + 1) / sections;
    const yA = towerTop + (groundY - towerTop) * progressA;
    const yB = towerTop + (groundY - towerTop) * progressB;
    const halfA = 5 * scale + (halfWidth - 5 * scale) * progressA;
    const halfB = 5 * scale + (halfWidth - 5 * scale) * progressB;

    context.beginPath();
    context.moveTo(x - halfA, yA);
    context.lineTo(x + halfB, yB);
    context.moveTo(x + halfA, yA);
    context.lineTo(x - halfB, yB);
    context.moveTo(x - halfB, yB);
    context.lineTo(x + halfB, yB);
    context.stroke();
  }

  context.strokeStyle = '#cbd5e1';
  context.lineWidth = 2 * scale;
  context.beginPath();
  context.moveTo(x, towerTop);
  context.lineTo(x, top - 4 * scale);
  context.stroke();

  context.fillStyle = '#22d3ee';
  context.shadowColor = '#22d3ee';
  context.shadowBlur = 10 * scale;
  context.beginPath();
  context.arc(x, top - 5 * scale, 3.5 * scale, 0, Math.PI * 2);
  context.fill();
  context.shadowBlur = 0;

  context.fillStyle = '#dbeafe';
  context.font = `600 ${11 * scale}px "Segoe UI", sans-serif`;
  context.textAlign = 'center';
  context.fillText('TORRE TX', x, groundY + 19 * scale);
  context.restore();
}

function drawReceiver(x, groundY, scale, time) {
  const bodyWidth = 38 * scale;
  const bodyHeight = 43 * scale;
  const bodyX = x - bodyWidth / 2;
  const bodyY = groundY - bodyHeight;
  const antennaY = bodyY - 26 * scale;
  const isActive = state.linkMargin >= 0;
  const pulse = isActive ? 0.55 + 0.45 * (Math.sin(time * 3.2) + 1) / 2 : 0.25;
  const ledColor = state.status === 'good'
    ? '#4ade80'
    : state.status === 'weak'
      ? '#fbbf24'
      : '#f87171';

  context.save();
  context.strokeStyle = '#cbd5e1';
  context.lineWidth = 2 * scale;
  context.beginPath();
  context.moveTo(x, bodyY);
  context.lineTo(x, antennaY);
  context.moveTo(x - 5 * scale, antennaY + 5 * scale);
  context.lineTo(x + 5 * scale, antennaY + 5 * scale);
  context.stroke();

  roundedRect(context, bodyX, bodyY, bodyWidth, bodyHeight, 5 * scale);
  context.fillStyle = '#26374d';
  context.fill();
  context.strokeStyle = '#7dd3fc';
  context.lineWidth = 1.5 * scale;
  context.stroke();

  context.fillStyle = '#94a3b8';
  context.fillRect(bodyX + 6 * scale, bodyY + 9 * scale, 17 * scale, 2 * scale);
  context.fillRect(bodyX + 6 * scale, bodyY + 15 * scale, 12 * scale, 2 * scale);

  context.globalAlpha = isActive ? pulse : 0.55;
  context.fillStyle = ledColor;
  if (isActive) {
    context.shadowColor = ledColor;
    context.shadowBlur = (8 + 5 * pulse) * scale;
  }
  context.beginPath();
  context.arc(bodyX + 29 * scale, bodyY + 12 * scale, 3 * scale, 0, Math.PI * 2);
  context.fill();
  context.shadowBlur = 0;
  context.globalAlpha = 1;

  context.fillStyle = '#dbeafe';
  context.font = `600 ${11 * scale}px "Segoe UI", sans-serif`;
  context.textAlign = 'center';
  context.fillText('SENSOR RX', x, groundY + 19 * scale);
  context.restore();
}

function drawReceptionLobe(receiverX, receiverY, tx, ty, scale, gRx, isActive) {
  const dx = tx - receiverX;
  const dy = ty - receiverY;
  const distance = Math.hypot(dx, dy);
  const direction = Math.atan2(dy, dx);
  const gainRatio = clamp(gRx / 15, 0, 1);
  const halfAngle = (55 - 44 * gainRatio) * Math.PI / 180;
  const reach = distance * (0.34 + 0.66 * gainRatio);
  const color = isActive ? '34, 211, 238' : '148, 163, 184';
  const gradient = context.createRadialGradient(receiverX, receiverY, 0, receiverX, receiverY, reach);
  gradient.addColorStop(0, `rgba(${color}, ${isActive ? 0.16 : 0.09})`);
  gradient.addColorStop(0.72, `rgba(${color}, ${isActive ? 0.08 : 0.04})`);
  gradient.addColorStop(1, `rgba(${color}, 0)`);

  context.save();
  context.globalAlpha = isActive ? 0.85 : 0.65;
  context.fillStyle = gradient;
  context.beginPath();
  context.moveTo(receiverX, receiverY);
  context.lineTo(
    receiverX + Math.cos(direction - halfAngle) * reach,
    receiverY + Math.sin(direction - halfAngle) * reach
  );
  context.arc(receiverX, receiverY, reach, direction - halfAngle, direction + halfAngle);
  context.closePath();
  context.fill();

  context.globalAlpha = isActive ? 0.28 + gainRatio * 0.2 : 0.12;
  context.strokeStyle = isActive ? '#67e8f9' : '#f87171';
  context.lineWidth = (0.8 + gainRatio * 0.8) * scale;
  context.beginPath();
  context.moveTo(receiverX, receiverY);
  context.lineTo(
    receiverX + Math.cos(direction) * reach,
    receiverY + Math.sin(direction) * reach
  );
  context.stroke();
  context.restore();
}

function drawSignalWaves(tx, ty, receiverX, receiverY, scale, time, gTx) {
  const dx = receiverX - tx;
  const dy = receiverY - ty;
  const distance = Math.hypot(dx, dy);
  const direction = Math.atan2(dy, dx);
  const isLost = state.linkMargin < 0;
  const isWeak = state.linkMargin >= 0 && state.linkMargin < 10;
  const strength = clamp(state.linkMargin / 30, 0, 1);
  const gainRatio = clamp(gTx / 15, 0, 1);
  const halfAngle = (55 - 44 * gainRatio) * Math.PI / 180;
  const reachRatio = isLost
    ? 0.56 + 0.2 * clamp((state.linkMargin + 30) / 30, 0, 1)
    : 1;
  const maxRadius = distance * reachRatio;
  const color = isLost ? '#f87171' : isWeak ? '#fbbf24' : '#34d399';
  const waveCount = isLost ? 4 : isWeak ? 5 : 5 + Math.round(strength * 3);
  const waveSpacing = (isLost ? 64 : 64 - 14 * strength) * scale;
  const beamGradient = context.createLinearGradient(tx, ty, tx + dx * reachRatio, ty + dy * reachRatio);
  beamGradient.addColorStop(0, isLost ? 'rgba(248, 113, 113, 0.16)' : 'rgba(34, 211, 238, 0.2)');
  beamGradient.addColorStop(1, isLost ? 'rgba(248, 113, 113, 0.01)' : 'rgba(52, 211, 153, 0.02)');

  context.save();
  context.globalAlpha = isLost ? 0.45 : 0.5;
  context.fillStyle = beamGradient;
  context.beginPath();
  context.moveTo(tx, ty);
  context.lineTo(
    tx + Math.cos(direction - halfAngle) * maxRadius,
    ty + Math.sin(direction - halfAngle) * maxRadius
  );
  context.arc(tx, ty, maxRadius, direction - halfAngle, direction + halfAngle);
  context.closePath();
  context.fill();

  context.globalAlpha = isLost ? 0.25 : 0.12 + gainRatio * 0.2;
  context.strokeStyle = color;
  context.lineWidth = (1 + gainRatio * 1.8) * scale;
  context.beginPath();
  context.moveTo(tx, ty);
  context.lineTo(tx + dx * reachRatio, ty + dy * reachRatio);
  context.stroke();

  context.globalAlpha = 1;
  context.setLineDash([4 * scale, 7 * scale]);
  context.strokeStyle = isLost
    ? 'rgba(248, 113, 113, 0.2)'
    : isWeak
      ? 'rgba(251, 191, 36, 0.23)'
      : 'rgba(52, 211, 153, 0.2)';
  context.lineWidth = scale;
  context.beginPath();
  context.moveTo(tx, ty);
  context.lineTo(tx + dx * reachRatio, ty + dy * reachRatio);
  context.stroke();
  context.setLineDash([]);

  for (let index = 0; index < waveCount; index += 1) {
    const radius = ((time * 92 + index * waveSpacing) % maxRadius) + 3 * scale;
    const progress = radius / maxRadius;
    let opacity = isWeak
      ? 0.38 + 0.18 * clamp(state.linkMargin / 10, 0, 1)
      : isLost
        ? 0.62
        : 0.62 + 0.32 * strength;

    if (isWeak && progress > 0.58) {
      opacity *= 1 - 0.72 * ((progress - 0.58) / 0.42);
    } else if (isLost && progress > 0.55) {
      opacity *= 1 - (progress - 0.55) / 0.45;
    }

    opacity = clamp(opacity, 0, 1);
    if (opacity === 0) {
      continue;
    }

    context.globalAlpha = opacity;
    context.strokeStyle = color;
    const lineWidth = isWeak
      ? 1.5 + 0.5 * clamp(state.linkMargin / 10, 0, 1)
      : isLost
        ? 1.5
        : 2 + 1.8 * strength;
    context.lineWidth = lineWidth * scale;
    context.beginPath();
    context.arc(
      tx,
      ty,
      radius,
      direction - halfAngle,
      direction + halfAngle
    );
    context.stroke();
  }

  context.globalAlpha = 1;
  context.restore();
}

function drawCanvasLegend(width, scale) {
  const beamAngle = Math.round(110 - 88 * clamp(state.gTx / 15, 0, 1));
  const attenuation = state.lPath < 100
    ? 'Baixa'
    : state.lPath < 140
      ? 'Moderada'
      : 'Crítica';
  const fontSize = Math.max(8, 10 * scale);
  const lineHeight = fontSize * 1.35;
  const legendText = `Feixe TX: ~${beamAngle}°  |  Atenuação: ${attenuation}`;

  context.save();
  context.font = `500 ${fontSize}px "Segoe UI", sans-serif`;
  context.textAlign = 'right';
  context.textBaseline = 'top';
  const textWidth = context.measureText(legendText).width;
  const boxWidth = textWidth + 14 * scale;
  const boxHeight = lineHeight + 8 * scale;
  const boxX = Math.max(4 * scale, width - boxWidth - 8 * scale);
  const boxY = 7 * scale;

  roundedRect(context, boxX, boxY, boxWidth, boxHeight, 5 * scale);
  context.fillStyle = 'rgba(7, 16, 29, 0.72)';
  context.fill();
  context.strokeStyle = 'rgba(100, 116, 139, 0.38)';
  context.lineWidth = Math.max(0.6, scale * 0.8);
  context.stroke();

  context.fillStyle = '#cbd5e1';
  context.fillText(legendText, boxX + boxWidth - 7 * scale, boxY + 4 * scale);
  context.restore();
}

function drawFrame(timestamp) {
  if (canvasSize) {
    const { width, height, scaleX, scaleY } = canvasSize;
    const scale = Math.min(width / 600, height / 300);
    const groundY = height * 0.82;
    const tx = width * 0.16;
    const top = height * 0.23;
    const receiverX = width * 0.83;
    const receiverY = groundY - 69 * scale;
    const elapsed = (timestamp - state.animationStart) / 1000;

    context.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    context.clearRect(0, 0, width, height);
    drawBackground(width, height, groundY, scale);
    drawReceptionLobe(receiverX, receiverY, tx, top - 5 * scale, scale, state.gRx, state.linkMargin >= 0);
    drawSignalWaves(tx, top - 5 * scale, receiverX, receiverY, scale, elapsed, state.gTx);
    drawTower(tx, top, groundY, scale);
    drawReceiver(receiverX, groundY, scale, elapsed);
    drawCanvasLegend(width, scale);
  }

  window.requestAnimationFrame(drawFrame);
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();
updateResults();
window.requestAnimationFrame(drawFrame);