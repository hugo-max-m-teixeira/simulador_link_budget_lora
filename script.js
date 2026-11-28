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

// Classifica o ganho para selecionar a representação visual da antena.
function getAntennaType(gain) {
  if (gain <= 1) {
    return { type: 'isotropic', label: 'Isotrópica' };
  }
  if (gain <= 6) {
    return { type: 'omni', label: 'Omnidirecional' };
  }
  return { type: 'directional', label: 'Direcional' };
}

// Converte o ganho em abertura total do feixe transmissor, em graus.
function getBeamWidth(gain) {
  const { type } = getAntennaType(gain);
  if (type === 'isotropic') {
    return 160;
  }
  if (type === 'omni') {
    const omniRatio = clamp((gain - 1.5) / (6 - 1.5), 0, 1);
    return 110 - 20 * omniRatio;
  }
  const directionalRatio = clamp((gain - 6.5) / (15 - 6.5), 0, 1);
  return 35 - 10 * directionalRatio;
}

// Preenche um lóbulo elíptico com bordas suavizadas por gradiente radial.
function drawGradientLobe(ctx, x, y, radiusX, radiusY, color, opacity) {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
  ctx.clip();

  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radiusX);
  gradient.addColorStop(0, color);
  gradient.addColorStop(0.55, color);
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.globalAlpha = opacity;
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radiusX, y - radiusY, radiusX * 2, radiusY * 2);
  ctx.restore();
}

// Desenha um setor radial difuso usado no feixe principal e nos lóbulos laterais.
function drawGradientSector(ctx, x, y, radius, angle, halfAngle, color, opacity) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, radius, angle - halfAngle, angle + halfAngle);
  ctx.closePath();
  ctx.clip();

  const centerX = x + Math.cos(angle) * radius * 0.45;
  const centerY = y + Math.sin(angle) * radius * 0.45;
  const gradient = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, radius * 0.7);
  gradient.addColorStop(0, color);
  gradient.addColorStop(0.58, color);
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.globalAlpha = opacity;
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}

// Desenha a área de cobertura conforme o tipo e a orientação da antena.
function drawRadiationPattern(ctx, x, y, gain, direction, color) {
  const { type } = getAntennaType(gain);

  if (type === 'isotropic') {
    drawGradientLobe(ctx, x, y, 54, 54, color, 0.2);
    return;
  }

  if (type === 'omni') {
    const omniRatio = clamp((gain - 1.5) / (6 - 1.5), 0, 1);
    const length = 72 + 38 * omniRatio;
    const height = 18 - 8 * omniRatio;
    drawGradientLobe(ctx, x - length * 0.47, y, length * 0.55, height, color, 0.28);
    drawGradientLobe(ctx, x + length * 0.47, y, length * 0.55, height, color, 0.28);
    return;
  }

  const directionalRatio = clamp((gain - 6.5) / (15 - 6.5), 0, 1);
  const length = 105 + 80 * directionalRatio;
  const halfAngle = (30 - 18 * directionalRatio) * Math.PI / 180;
  const mainAngle = direction === 1 ? 0 : Math.PI;
  drawGradientSector(ctx, x, y, length, mainAngle, halfAngle, color, 0.2);
  drawGradientSector(ctx, x, y, length * 0.32, mainAngle - Math.PI / 3, Math.PI / 12, color, 0.06);
  drawGradientSector(ctx, x, y, length * 0.32, mainAngle + Math.PI / 3, Math.PI / 12, color, 0.06);
}

// Desenha o radiador escolhido pelo ganho, orientando antenas direcionais.
function drawAntenna(ctx, x, y, gain, direction) {
  const { type } = getAntennaType(gain);
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#cbd5e1';
  ctx.fillStyle = '#22d3ee';

  if (type === 'isotropic') {
    const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 8);
    glow.addColorStop(0, '#ecfeff');
    glow.addColorStop(0.35, '#67e8f9');
    glow.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'omni') {
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(0, 11);
    ctx.stroke();
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(-12 * direction, 0);
    ctx.lineTo(24 * direction, 0);
    ctx.moveTo(-9 * direction, -10);
    ctx.lineTo(-9 * direction, 10);
    ctx.moveTo(0, -7);
    ctx.lineTo(0, 7);
    ctx.moveTo(9 * direction, -6);
    ctx.lineTo(9 * direction, 6);
    ctx.moveTo(18 * direction, -5);
    ctx.lineTo(18 * direction, 5);
    ctx.stroke();
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// Desenha o transceptor no solo e pisca o LED somente no receptor ativo.
function drawTransceiver(ctx, x, y, label, isReceiving, linkActive) {
  const bodyWidth = 38;
  const bodyHeight = 43;
  const bodyX = x - bodyWidth / 2;
  const bodyY = y - bodyHeight;

  ctx.save();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, bodyY);
  ctx.lineTo(x, y - 74);
  ctx.stroke();

  roundedRect(ctx, bodyX, bodyY, bodyWidth, bodyHeight, 5);
  ctx.fillStyle = '#26374d';
  ctx.fill();
  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(bodyX + 6, bodyY + 9, 17, 2);
  ctx.fillRect(bodyX + 6, bodyY + 15, 12, 2);

  if (isReceiving) {
    const pulse = linkActive
      ? 0.55 + 0.45 * (Math.sin(performance.now() / 1000 * 3.2) + 1) / 2
      : 0.25;
    const ledColor = state.status === 'good'
      ? '#4ade80'
      : state.status === 'weak'
        ? '#fbbf24'
        : '#f87171';

    ctx.globalAlpha = linkActive ? pulse : 0.55;
    ctx.fillStyle = ledColor;
    if (linkActive) {
      ctx.shadowColor = ledColor;
      ctx.shadowBlur = 8 + 5 * pulse;
    }
    ctx.beginPath();
    ctx.arc(bodyX + 29, bodyY + 12, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }

  ctx.fillStyle = '#dbeafe';
  ctx.font = '600 11px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + 19);
  ctx.restore();
}

// Exibe o nome da categoria de antena junto ao respectivo transceptor.
function drawAntennaTypeLabel(ctx, x, y, gain) {
  const { label } = getAntennaType(gain);
  ctx.save();
  ctx.fillStyle = '#a5b4c8';
  ctx.font = '500 9px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y);
  ctx.restore();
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
  const halfAngle = getBeamWidth(gTx) * Math.PI / 360;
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
  const txType = getAntennaType(state.gTx).label;
  const rxType = getAntennaType(state.gRx).label;
  const beamAngle = Math.round(getBeamWidth(state.gTx));
  const fontSize = Math.max(8, 10 * scale);
  const lineHeight = fontSize * 1.35;
  const legendText = `TX: ${txType} (~${beamAngle}°) | RX: ${rxType}`;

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
    const receiverX = width * 0.83;
    const antennaY = groundY - 74 * scale;
    const elapsed = (timestamp - state.animationStart) / 1000;

    context.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    context.clearRect(0, 0, width, height);
    drawBackground(width, height, groundY, scale);
    drawSignalWaves(tx, antennaY, receiverX, antennaY, scale, elapsed, state.gTx);

    const patternColor = state.linkMargin < 0
      ? '#f87171'
      : state.linkMargin < 10
        ? '#fbbf24'
        : '#34d399';

    context.save();
    context.translate(tx, antennaY);
    context.scale(scale, scale);
    drawRadiationPattern(context, 0, 0, state.gTx, 1, patternColor);
    context.restore();

    context.save();
    context.translate(receiverX, antennaY);
    context.scale(scale, scale);
    drawRadiationPattern(context, 0, 0, state.gRx, -1, patternColor);
    context.restore();

    context.save();
    context.translate(tx, groundY);
    context.scale(scale, scale);
    drawTransceiver(context, 0, 0, 'Transceptor A (TX)', false, state.linkMargin >= 0);
    drawAntenna(context, 0, -74, state.gTx, 1);
    drawAntennaTypeLabel(context, 0, 33, state.gTx);
    context.restore();

    context.save();
    context.translate(receiverX, groundY);
    context.scale(scale, scale);
    drawTransceiver(context, 0, 0, 'Transceptor B (RX)', true, state.linkMargin >= 0);
    drawAntenna(context, 0, -74, state.gRx, -1);
    drawAntennaTypeLabel(context, 0, 33, state.gRx);
    context.restore();
    drawCanvasLegend(width, scale);
  }

  window.requestAnimationFrame(drawFrame);
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();
updateResults();
window.requestAnimationFrame(drawFrame);