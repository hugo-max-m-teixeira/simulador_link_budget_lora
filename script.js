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
const summaryLinkStatus = getElement('summaryLinkStatus');
const summaryLinkMargin = getElement('summaryLinkMargin');
const summaryEirp = getElement('summaryEirp');
const summarySnr = getElement('summarySnr');
const canvas = getElement('simCanvas');
const context = canvas.getContext('2d');
const sfSelect = getElement('sfSelect');
const symbolsInput = getElement('symbolsInput');
const randomSymbolsButton = getElement('randomSymbolsBtn');
const randomCountInput = getElement('randomCountInput');
const loopToggle = getElement('loopToggle');
const speedRange = getElement('speedRange');
const speedValue = getElement('speedValue');
const playPauseButton = getElement('playPauseBtn');
const resetSpectrogramButton = getElement('resetSpecBtn');
const symbolRangeOutput = getElement('symbolRangeOutput');
const symbolDurationOutput = getElement('symbolDurationOutput');
const currentSymbolOutput = getElement('currentSymbolOutput');
const spectrogramCanvas = getElement('spectrogramCanvas');
const spectrogramContext = spectrogramCanvas.getContext('2d');
const sdrCanvas = getElement('sdrCanvas');
const sdrContext = sdrCanvas.getContext('2d');
const sdrRssiOutput = getElement('sdrRssiVal');
const sdrSnrOutput = getElement('sdrSnrVal');
const sdrTriggerMode = getElement('sdrTriggerMode');
const sdrTriggerLevel = getElement('sdrTriggerLevel');
const sdrTriggerLevelValue = getElement('sdrTriggerLevelVal');
const sdrRearmButton = getElement('sdrRearmBtn');
const waterfallSpeedRange = getElement('waterfallSpeedRange');
const waterfallSpeedValue = getElement('waterfallSpeedVal');
const sdrLineColor = getElement('sdrLineColor');
const sdrLineBrightness = getElement('sdrLineBrightness');
const sdrLineBrightnessValue = getElement('sdrLineBrightnessVal');
const appearanceDrawer = getElement('appearanceDrawer');
const openAppearanceButton = getElement('openAppearanceBtn');
const closeAppearanceButton = getElement('closeAppearanceBtn');
const linkSignalColor = getElement('linkSignalColor');
const linkSignalBrightness = getElement('linkSignalBrightness');
const linkSignalBrightnessValue = getElement('linkSignalBrightnessVal');
const specChirpColor = getElement('specChirpColor');
const specCursorColor = getElement('specCursorColor');
const projectorColorsButton = getElement('presetProjectorColorsBtn');
const resetColorsButton = getElement('resetColorsBtn');
const sdrPauseButton = getElement('sdrPauseBtn');
const sdrTriggerStatus = getElement('sdrTriggerStatus');
const toggleSideBySideButton = getElement('toggleSideBySideBtn');
const rfChartsContainer = getElement('rfChartsContainer');
const sbsResizeHandle = getElement('sbsResizeHandle');
const sbsHeightValue = getElement('sbsHeightValue');
const resetSbsHeightButton = getElement('resetSbsHeightBtn');
const fontDecreaseButton = getElement('fontDecreaseBtn');
const fontScaleValue = getElement('fontScaleVal');
const fontIncreaseButton = getElement('fontIncreaseBtn');
const fontResetButton = getElement('fontResetBtn');

if (!context) {
  throw new Error('Não foi possível inicializar o contexto 2D do canvas.');
}
if (!spectrogramContext) {
  throw new Error('Não foi possível inicializar o contexto 2D do espectrograma.');
}
if (!sdrContext) {
  throw new Error('Não foi possível inicializar o contexto 2D do SDR.');
}

const statusClasses = ['status-good', 'status-weak', 'status-lost'];
const DEFAULT_APPEARANCE = {
  linkSignalColor: '#fb923c',
  linkSignalBrightness: '1.0',
  specChirpColor: '#4ade80',
  specCursorColor: '#f8fafc',
  sdrLineColor: '#facc15',
  sdrLineBrightness: '1.0'
};
const PROJECTOR_APPEARANCE = {
  linkSignalColor: '#facc15',
  linkSignalBrightness: '1.6',
  specChirpColor: '#fde047',
  specCursorColor: '#ffffff',
  sdrLineColor: '#ffffff',
  sdrLineBrightness: '1.8'
};
const state = {
  linkMargin: 0,
  status: 'lost',
  eirp: 0,
  gTx: 0,
  gRx: 0,
  lPath: 0,
  thRx: -120,
  animationStart: performance.now()
};
let fontScale = 1.0;
const spectrogramState = {
  spreadingFactor: Number(sfSelect.value),
  symbolCount: Math.pow(2, Number(sfSelect.value)),
  symbolDurationMs: Math.pow(2, Number(sfSelect.value)) / 125,
  symbols: [],
  speed: Number(speedRange.value),
  progress: 0,
  playing: false,
  lastFrameTimestamp: null
};
// Desacelera o tempo visual para manter cada chirp perceptível na animação.
const SPECTROGRAM_SYMBOL_PLAYBACK_MS = 850;
const SDR_NOISE_FLOOR_DBM = -117;
const SDR_BIN_COUNT = 256;
const SDR_WATERFALL_PALETTE = [
  { level: -130, color: [5, 13, 31] },
  { level: -117, color: [17, 55, 104] },
  { level: -105, color: [18, 180, 203] },
  { level: -90, color: [52, 211, 153] },
  { level: -72, color: [250, 204, 21] },
  { level: -50, color: [248, 75, 58] }
];
const sdrState = {
  buffers: [document.createElement('canvas'), document.createElement('canvas')],
  currentBufferIndex: 0,
  canvasSize: null,
  lastBins: null
};
let sdrPaused = false;
let singleArmed = false;
let singleCaptureFrames = 0;
let waterfallScrollAcc = 0;
let chartsResizeAnimationFrame = null;
let chartResizeDrag = null;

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

  state.eirp = eirp;
  state.linkMargin = linkMargin;
  state.gTx = values.gTx;
  state.gRx = values.gRx;
  state.lPath = values.lPath;
  state.thRx = values.thRx;
  updateSdrMetadata();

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

  summaryLinkStatus.textContent = linkStatus.textContent;
  summaryLinkStatus.className = `summary-status status-${state.status}`;
  summaryLinkMargin.textContent = linkMargin.toFixed(1);
  summaryEirp.textContent = eirp.toFixed(1);
  summarySnr.textContent = getSdrMetrics().snr.toFixed(1);
}

let canvasSize = null;
let spectrogramCanvasSize = null;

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

// Aplica a escala tipográfica global e reflete o percentual no cabeçalho.
function applyFontScale(scale) {
  fontScale = Math.round(clamp(scale, 0.8, 1.6) * 10) / 10;
  document.documentElement.style.setProperty('--ui-font-scale', fontScale.toFixed(2));
  fontScaleValue.textContent = `${Math.round(fontScale * 100)}%`;
}

// Limita o crescimento dos textos nos canvas para preservar o espaço dos gráficos.
function getCanvasFontSize(basePx) {
  return Math.round(basePx * Math.min(fontScale, 1.35));
}

// Converte uma cor hexadecimal em RGBA para o preenchimento do espectro.
function hexToRgba(hex, alpha) {
  const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!match) {
    throw new Error(`Cor hexadecimal inválida: ${hex}`);
  }

  const [red, green, blue] = match.slice(1).map((channel) => parseInt(channel, 16));
  return `rgba(${red}, ${green}, ${blue}, ${clamp(alpha, 0, 1)})`;
}

// Converte a lista digitada em símbolos inteiros válidos para o SF atual.
function parseSymbols(text, maxSymbol) {
  const parsedSymbols = String(text)
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part !== '')
    .map(Number)
    .filter(Number.isFinite)
    .map((value) => clamp(Math.trunc(value), 0, maxSymbol));

  return parsedSymbols.length > 0 ? parsedSymbols : [0];
}

// Calcula a posição atual da sequência e a fração do símbolo em andamento.
function getSpectrogramPosition() {
  const symbolCount = spectrogramState.symbols.length;
  const index = Math.min(Math.floor(spectrogramState.progress), symbolCount - 1);
  const progress = spectrogramState.progress >= symbolCount
    ? 1
    : clamp(spectrogramState.progress - index, 0, 1);

  return { index, progress, symbol: spectrogramState.symbols[index] };
}

// Formata a frequência inicial do símbolo em kHz no padrão pt-BR.
function formatSymbolFrequency(symbol) {
  const normalizedFrequency = ((symbol / spectrogramState.symbolCount) % 1) - 0.5;
  const frequencyKHz = normalizedFrequency * 125;
  return `${frequencyKHz.toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  })} kHz`;
}

// Atualiza a faixa, a duração do símbolo e os dados do símbolo atual.
function updateSpectrogramMetadata() {
  const { symbol } = getSpectrogramPosition();
  const duration = spectrogramState.symbolDurationMs.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const rangeText = `0 a ${spectrogramState.symbolCount - 1} (M = ${spectrogramState.symbolCount})`;
  const durationText = `${duration} ms`;
  const currentSymbolText = `Símbolo: ${symbol} | f0: ${formatSymbolFrequency(symbol)}`;

  if (symbolRangeOutput.textContent !== rangeText) {
    symbolRangeOutput.textContent = rangeText;
  }
  if (symbolDurationOutput.textContent !== durationText) {
    symbolDurationOutput.textContent = durationText;
  }
  if (currentSymbolOutput.textContent !== currentSymbolText) {
    currentSymbolOutput.textContent = currentSymbolText;
  }
}

// Reinicia a reprodução ao trocar a sequência de símbolos.
function setSpectrogramSymbols(text, normalizeInput) {
  spectrogramState.symbols = parseSymbols(text, spectrogramState.symbolCount - 1);
  if (normalizeInput) {
    symbolsInput.value = spectrogramState.symbols.join(', ');
  }

  spectrogramState.progress = 0;
  setSpectrogramPlaying(false);
  spectrogramState.lastFrameTimestamp = null;
  playPauseButton.textContent = 'Transmitir';
  updateSpectrogramMetadata();
}

function setSpectrogramPlaying(isPlaying) {
  spectrogramState.playing = isPlaying;
  playPauseButton.setAttribute('aria-pressed', String(isPlaying));
}

// Atualiza M, Tsym e normaliza os símbolos quando o SF muda.
function updateSpectrogramParameters() {
  spectrogramState.spreadingFactor = Number(sfSelect.value);
  spectrogramState.symbolCount = Math.pow(2, spectrogramState.spreadingFactor);
  spectrogramState.symbolDurationMs = spectrogramState.symbolCount / 125;
  setSpectrogramSymbols(symbolsInput.value, true);
}

// Gera a quantidade solicitada de símbolos válidos distribuídos pelo alfabeto.
function generateRandomSymbols() {
  const parsedCount = Number(randomCountInput.value);
  const count = clamp(
    Number.isFinite(parsedCount) ? Math.trunc(parsedCount) : 1,
    1,
    32
  );
  randomCountInput.value = String(count);
  const symbols = Array.from({ length: count }, (_, index) => {
    const min = Math.floor(index * spectrogramState.symbolCount / count);
    const max = Math.floor((index + 1) * spectrogramState.symbolCount / count) - 1;
    return min + Math.floor(Math.random() * (max - min + 1));
  });

  setSpectrogramSymbols(symbols.join(', '), true);
}

// Ajusta a resolução interna do canvas à dimensão CSS e ao pixel ratio.
function resizeSpectrogramCanvas() {
  const width = spectrogramCanvas.clientWidth;
  const height = spectrogramCanvas.clientHeight;
  if (width === 0 || height === 0) {
    spectrogramCanvasSize = null;
    return;
  }

  const pixelRatio = window.devicePixelRatio || 1;
  const pixelWidth = Math.round(width * pixelRatio);
  const pixelHeight = Math.round(height * pixelRatio);
  if (spectrogramCanvas.width !== pixelWidth || spectrogramCanvas.height !== pixelHeight) {
    spectrogramCanvas.width = pixelWidth;
    spectrogramCanvas.height = pixelHeight;
  }

  spectrogramCanvasSize = {
    width,
    height,
    scaleX: pixelWidth / width,
    scaleY: pixelHeight / height
  };
}

// Ajusta a resolução do SDR e reinicia a cascata quando o canvas muda de tamanho.
function resizeSdrCanvas() {
  const width = sdrCanvas.clientWidth;
  const height = sdrCanvas.clientHeight;
  if (width === 0 || height === 0) {
    sdrState.canvasSize = null;
    return;
  }

  const pixelRatio = window.devicePixelRatio || 1;
  const pixelWidth = Math.round(width * pixelRatio);
  const pixelHeight = Math.round(height * pixelRatio);
  const buffersChanged = sdrState.buffers.some(
    (buffer) => buffer.width !== pixelWidth || buffer.height !== pixelHeight
  );

  if (sdrCanvas.width !== pixelWidth || sdrCanvas.height !== pixelHeight) {
    sdrCanvas.width = pixelWidth;
    sdrCanvas.height = pixelHeight;
  }
  if (buffersChanged) {
    sdrState.buffers.forEach((buffer) => {
      buffer.width = pixelWidth;
      buffer.height = pixelHeight;
    });
    sdrState.currentBufferIndex = 0;
    sdrState.lastBins = null;
    waterfallScrollAcc = 0;
  }

  sdrState.canvasSize = {
    width,
    height,
    pixelWidth,
    pixelHeight,
    scaleX: pixelWidth / width,
    scaleY: pixelHeight / height
  };
}

// Sincroniza as resoluções internas e redesenha os gráficos sem avançar as animações.
function resizeAndRedrawCharts() {
  const previousSdrBins = sdrState.lastBins;
  resizeSpectrogramCanvas();
  resizeSdrCanvas();
  renderSpectrogramCanvas();

  if (!sdrState.canvasSize) {
    return;
  }

  const bins = previousSdrBins || sdrState.lastBins || computeSdrBins(SDR_BIN_COUNT);
  sdrState.lastBins = bins;
  renderSdrCanvas(
    bins,
    getSdrLayout(sdrState.canvasSize.width, sdrState.canvasSize.height),
    0
  );
  updateSbsHeightValue();
}

function updateSbsHeightValue() {
  const height = Math.round(
    spectrogramCanvas.getBoundingClientRect().height
    || sdrCanvas.getBoundingClientRect().height
  );
  sbsHeightValue.textContent = `${height} px`;
}

// Atualiza os valores exibidos e habilita controles conforme o modo de trigger.
function updateSdrControlValues() {
  sdrTriggerLevelValue.textContent = `${Number(sdrTriggerLevel.value).toFixed(0)} dBm`;
  waterfallSpeedValue.textContent = `${Number(waterfallSpeedRange.value).toFixed(2)}x`;
  sdrLineBrightnessValue.textContent = `${Math.round(Number(sdrLineBrightness.value) * 100)}%`;
  sdrTriggerLevel.disabled = sdrTriggerMode.value === 'off';
  sdrRearmButton.disabled = sdrTriggerMode.value !== 'single';
}

// Mantém o percentual de brilho do enlace sincronizado com o controle.
function updateLinkSignalBrightnessValue() {
  linkSignalBrightnessValue.textContent = `${Math.round(Number(linkSignalBrightness.value) * 100)}%`;
}

// Atualiza o texto e a classe visual do indicador de trigger.
function setSdrTriggerStatus(label, className) {
  sdrTriggerStatus.textContent = label;
  sdrTriggerStatus.className = `trigger-badge ${className}`;
}

// Arma uma captura Single e garante que o SDR esteja retomado.
function armSingleCapture() {
  singleArmed = true;
  singleCaptureFrames = 0;
  setSdrPaused(false);
  setSdrTriggerStatus('AGUARDANDO', 'trigger-wait');
}

function setSdrPaused(isPaused) {
  sdrPaused = isPaused;
  sdrPauseButton.textContent = isPaused ? 'Retomar SDR' : 'Pausar SDR';
  sdrPauseButton.setAttribute('aria-pressed', String(isPaused));
}

// Registra os eventos dos controles de trigger, velocidade e pausa do SDR.
function initializeSdrControls() {
  sdrTriggerMode.addEventListener('change', () => {
    if (sdrTriggerMode.value === 'single') {
      armSingleCapture();
    } else {
      singleArmed = false;
      singleCaptureFrames = 0;
    }

    updateSdrControlValues();
    if (sdrPaused) {
      setSdrTriggerStatus('PAUSADO', 'trigger-paused');
    } else if (sdrTriggerMode.value === 'off') {
      setSdrTriggerStatus('SEM TRIGGER', 'trigger-off');
    } else if (sdrTriggerMode.value === 'auto') {
      setSdrTriggerStatus('AUTO', 'trigger-auto');
    } else if (sdrTriggerMode.value === 'normal') {
      setSdrTriggerStatus('AGUARDANDO', 'trigger-wait');
    }
  });

  sdrTriggerLevel.addEventListener('input', updateSdrControlValues);
  waterfallSpeedRange.addEventListener('input', updateSdrControlValues);
  sdrLineColor.addEventListener('input', redrawLastSdrFrame);
  sdrLineBrightness.addEventListener('input', () => {
    updateSdrControlValues();
    redrawLastSdrFrame();
  });
  sdrRearmButton.addEventListener('click', () => {
    if (sdrTriggerMode.value === 'single') {
      armSingleCapture();
    }
  });
  sdrPauseButton.addEventListener('click', () => {
    setSdrPaused(!sdrPaused);
    if (sdrPaused) {
      setSdrTriggerStatus('PAUSADO', 'trigger-paused');
    }
  });

  updateSdrControlValues();
  setSdrTriggerStatus('SEM TRIGGER', 'trigger-off');
}

// Conecta os botões de escala e inicializa a tipografia no tamanho padrão.
function initializeFontControls() {
  fontDecreaseButton.addEventListener('click', () => applyFontScale(fontScale - 0.1));
  fontIncreaseButton.addEventListener('click', () => applyFontScale(fontScale + 0.1));
  fontResetButton.addEventListener('click', () => applyFontScale(1.0));
  applyFontScale(fontScale);
}

// Alterna o layout dos gráficos e atualiza os canvases após o reflow.
function setSideBySideMode(enabled) {
  document.body.classList.toggle('side-by-side-mode', enabled);
  toggleSideBySideButton.setAttribute('aria-pressed', String(enabled));
  toggleSideBySideButton.textContent = enabled ? '▤ Empilhado' : '◫ Lado a Lado';

  if (!enabled) {
    document.body.style.removeProperty('--sbs-canvas-height');
  }

  resizeCanvas();
  drawFrame(performance.now(), false);
  resizeAndRedrawCharts();

  if (enabled) {
    rfChartsContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function scheduleChartsResize() {
  if (chartsResizeAnimationFrame !== null) {
    return;
  }

  chartsResizeAnimationFrame = window.requestAnimationFrame(() => {
    chartsResizeAnimationFrame = null;
    resizeAndRedrawCharts();
  });
}

function finishChartsResize(event) {
  if (!chartResizeDrag || event.pointerId !== chartResizeDrag.pointerId) {
    return;
  }

  chartResizeDrag = null;
  document.body.classList.remove('is-resizing-charts');
  if (chartsResizeAnimationFrame !== null) {
    window.cancelAnimationFrame(chartsResizeAnimationFrame);
    chartsResizeAnimationFrame = null;
  }
  resizeAndRedrawCharts();
}

function initializeSideBySideControls() {
  toggleSideBySideButton.addEventListener('click', () => {
    setSideBySideMode(!document.body.classList.contains('side-by-side-mode'));
  });

  sbsResizeHandle.addEventListener('pointerdown', (event) => {
    if (
      !document.body.classList.contains('side-by-side-mode')
      || !event.isPrimary
      || event.button !== 0
    ) {
      return;
    }

    const height = spectrogramCanvas.clientHeight || sdrCanvas.clientHeight;
    if (height === 0) {
      return;
    }

    chartResizeDrag = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startHeight: height
    };
    document.body.classList.add('is-resizing-charts');
    sbsResizeHandle.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  sbsResizeHandle.addEventListener('pointermove', (event) => {
    if (!chartResizeDrag || event.pointerId !== chartResizeDrag.pointerId) {
      return;
    }

    const maxHeight = Math.max(240, Math.round(window.innerHeight * 0.82));
    const height = clamp(
      chartResizeDrag.startHeight + event.clientY - chartResizeDrag.startY,
      240,
      maxHeight
    );
    document.body.style.setProperty('--sbs-canvas-height', `${height}px`);
    scheduleChartsResize();
  });

  sbsResizeHandle.addEventListener('pointerup', finishChartsResize);
  sbsResizeHandle.addEventListener('pointercancel', finishChartsResize);
  sbsResizeHandle.addEventListener('dblclick', () => {
    if (!document.body.classList.contains('side-by-side-mode')) {
      return;
    }

    const topOfCanvas = Math.max(
      spectrogramCanvas.getBoundingClientRect().top,
      sdrCanvas.getBoundingClientRect().top
    );
    const maxHeight = Math.max(240, Math.round(window.innerHeight * 0.82));
    const availableHeight = window.innerHeight - topOfCanvas - 36;
    const height = clamp(Math.round(availableHeight), 240, maxHeight);
    document.body.style.setProperty('--sbs-canvas-height', `${height}px`);
    resizeAndRedrawCharts();
  });

  resetSbsHeightButton.addEventListener('click', () => {
    if (!document.body.classList.contains('side-by-side-mode')) {
      return;
    }

    document.body.style.removeProperty('--sbs-canvas-height');
    resizeAndRedrawCharts();
  });
  updateSbsHeightValue();
}

// Abre/fecha a gaveta e atualiza seu estado acessível.
function setAppearanceDrawerOpen(isOpen) {
  appearanceDrawer.classList.toggle('open', isOpen);
  appearanceDrawer.setAttribute('aria-hidden', String(!isOpen));
  (isOpen ? closeAppearanceButton : openAppearanceButton).focus();
}

// Atualiza os controles e redesenha os três gráficos com uma paleta.
function applyAppearanceColors(config) {
  linkSignalColor.value = config.linkSignalColor;
  linkSignalBrightness.value = config.linkSignalBrightness;
  specChirpColor.value = config.specChirpColor;
  specCursorColor.value = config.specCursorColor;
  sdrLineColor.value = config.sdrLineColor;
  sdrLineBrightness.value = config.sdrLineBrightness;

  updateLinkSignalBrightnessValue();
  updateSdrControlValues();
  redrawLinkCanvas();
  redrawSpectrogram();
  redrawLastSdrFrame();
}

// Registra os controles da gaveta e seus atalhos de aparência.
function initializeAppearanceControls() {
  openAppearanceButton.addEventListener('click', () => {
    setAppearanceDrawerOpen(!appearanceDrawer.classList.contains('open'));
  });
  closeAppearanceButton.addEventListener('click', () => setAppearanceDrawerOpen(false));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && appearanceDrawer.classList.contains('open')) {
      setAppearanceDrawerOpen(false);
    }
  });

  linkSignalColor.addEventListener('input', redrawLinkCanvas);
  linkSignalBrightness.addEventListener('input', () => {
    updateLinkSignalBrightnessValue();
    redrawLinkCanvas();
  });
  specChirpColor.addEventListener('input', redrawSpectrogram);
  specCursorColor.addEventListener('input', redrawSpectrogram);

  projectorColorsButton.addEventListener('click', () => applyAppearanceColors(PROJECTOR_APPEARANCE));
  resetColorsButton.addEventListener('click', () => applyAppearanceColors(DEFAULT_APPEARANCE));
  updateLinkSignalBrightnessValue();
}

// Conecta os controles da seção ao estado de transmissão.
function initializeSpectrogram() {
  sfSelect.addEventListener('change', updateSpectrogramParameters);
  symbolsInput.addEventListener('input', () => {
    setSpectrogramSymbols(symbolsInput.value, false);
  });
  symbolsInput.addEventListener('change', () => {
    setSpectrogramSymbols(symbolsInput.value, true);
  });
  randomSymbolsButton.addEventListener('click', generateRandomSymbols);
  speedRange.addEventListener('input', () => {
    spectrogramState.speed = Number(speedRange.value);
    speedValue.textContent = `${spectrogramState.speed.toFixed(2)}x`;
  });
  playPauseButton.addEventListener('click', () => {
    if (spectrogramState.playing) {
      setSpectrogramPlaying(false);
      spectrogramState.lastFrameTimestamp = null;
      playPauseButton.textContent = 'Continuar';
      return;
    }

    if (spectrogramState.progress >= spectrogramState.symbols.length) {
      spectrogramState.progress = 0;
    }
    setSpectrogramPlaying(true);
    spectrogramState.lastFrameTimestamp = null;
    playPauseButton.textContent = 'Pausar';
  });
  resetSpectrogramButton.addEventListener('click', () => {
    spectrogramState.progress = 0;
    setSpectrogramPlaying(false);
    spectrogramState.lastFrameTimestamp = null;
    playPauseButton.textContent = 'Transmitir';
    updateSpectrogramMetadata();
  });

  spectrogramState.speed = Number(speedRange.value);
  speedValue.textContent = `${spectrogramState.speed.toFixed(2)}x`;
  updateSpectrogramParameters();
  resizeSpectrogramCanvas();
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
function drawGradientLobe(ctx, x, y, radiusX, radiusY, color, opacity, brightness) {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
  ctx.clip();

  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radiusX);
  const fillColor = hexToRgba(color, clamp(opacity * brightness, 0, 1));
  gradient.addColorStop(0, fillColor);
  gradient.addColorStop(0.55, fillColor);
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.shadowColor = color;
  ctx.shadowBlur = 1.5 * brightness;
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radiusX, y - radiusY, radiusX * 2, radiusY * 2);
  ctx.restore();
}

// Desenha um setor radial difuso usado no feixe principal e nos lóbulos laterais.
function drawGradientSector(ctx, x, y, radius, angle, halfAngle, color, opacity, brightness) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, radius, angle - halfAngle, angle + halfAngle);
  ctx.closePath();
  ctx.clip();

  const centerX = x + Math.cos(angle) * radius * 0.45;
  const centerY = y + Math.sin(angle) * radius * 0.45;
  const gradient = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, radius * 0.7);
  const fillColor = hexToRgba(color, clamp(opacity * brightness, 0, 1));
  gradient.addColorStop(0, fillColor);
  gradient.addColorStop(0.58, fillColor);
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.shadowColor = color;
  ctx.shadowBlur = 1.5 * brightness;
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}

// Desenha a área de cobertura conforme o tipo e a orientação da antena.
function drawRadiationPattern(ctx, x, y, gain, direction, color, brightness) {
  const { type } = getAntennaType(gain);

  if (type === 'isotropic') {
    drawGradientLobe(ctx, x, y, 54, 54, color, 0.2, brightness);
    return;
  }

  if (type === 'omni') {
    const omniRatio = clamp((gain - 1.5) / (6 - 1.5), 0, 1);
    const length = 72 + 38 * omniRatio;
    const height = 18 - 8 * omniRatio;
    drawGradientLobe(ctx, x - length * 0.47, y, length * 0.55, height, color, 0.28, brightness);
    drawGradientLobe(ctx, x + length * 0.47, y, length * 0.55, height, color, 0.28, brightness);
    return;
  }

  const directionalRatio = clamp((gain - 6.5) / (15 - 6.5), 0, 1);
  const length = 105 + 80 * directionalRatio;
  const halfAngle = (30 - 18 * directionalRatio) * Math.PI / 180;
  const mainAngle = direction === 1 ? 0 : Math.PI;
  drawGradientSector(ctx, x, y, length, mainAngle, halfAngle, color, 0.2, brightness);
  drawGradientSector(ctx, x, y, length * 0.32, mainAngle - Math.PI / 3, Math.PI / 12, color, 0.06, brightness);
  drawGradientSector(ctx, x, y, length * 0.32, mainAngle + Math.PI / 3, Math.PI / 12, color, 0.06, brightness);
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
  ctx.font = `600 ${getCanvasFontSize(11)}px "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + 19);
  ctx.restore();
}

// Exibe o nome da categoria de antena junto ao respectivo transceptor.
function drawAntennaTypeLabel(ctx, x, y, gain) {
  const { label } = getAntennaType(gain);
  ctx.save();
  ctx.fillStyle = '#a5b4c8';
  ctx.font = `500 ${getCanvasFontSize(9)}px "Segoe UI", sans-serif`;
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
  const brightness = clamp(Number(linkSignalBrightness.value), 0.5, 2.0);
  const color = isLost ? '#f87171' : linkSignalColor.value;
  const waveCount = isLost ? 4 : isWeak ? 5 : 5 + Math.round(strength * 3);
  const waveSpacing = (isLost ? 64 : 64 - 14 * strength) * scale;
  const beamGradient = context.createLinearGradient(tx, ty, tx + dx * reachRatio, ty + dy * reachRatio);
  beamGradient.addColorStop(0, hexToRgba(color, (isLost ? 0.16 : 0.2) * brightness));
  beamGradient.addColorStop(1, hexToRgba(color, (isLost ? 0.01 : 0.02) * brightness));

  context.save();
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

  context.globalAlpha = clamp(
    (isLost ? 0.25 : 0.12 + gainRatio * 0.2) * brightness,
    0,
    1
  );
  context.strokeStyle = color;
  context.lineWidth = (1 + gainRatio * 1.8) * brightness * scale;
  context.shadowColor = color;
  context.shadowBlur = 1.5 * brightness;
  context.setLineDash(isLost ? [7 * scale, 4 * scale] : []);
  context.beginPath();
  context.moveTo(tx, ty);
  context.lineTo(tx + dx * reachRatio, ty + dy * reachRatio);
  context.stroke();
  context.setLineDash([]);

  context.globalAlpha = 1;
  context.setLineDash([4 * scale, 7 * scale]);
  context.strokeStyle = hexToRgba(color, (isWeak ? 0.23 : 0.2) * brightness);
  context.lineWidth = brightness * scale;
  context.shadowBlur = 0;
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

    context.globalAlpha = clamp(opacity * brightness, 0, 1);
    context.strokeStyle = color;
    const lineWidth = isWeak
      ? 1.5 + 0.5 * clamp(state.linkMargin / 10, 0, 1)
      : isLost
        ? 1.5
        : 2 + 1.8 * strength;
    context.lineWidth = lineWidth * brightness * scale;
    context.shadowColor = color;
    context.shadowBlur = 1.5 * brightness;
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
  context.shadowBlur = 0;
  context.restore();
}

function drawCanvasLegend(width, scale) {
  const txType = getAntennaType(state.gTx).label;
  const rxType = getAntennaType(state.gRx).label;
  const beamAngle = Math.round(getBeamWidth(state.gTx));
  const fontSize = getCanvasFontSize(Math.max(8, 10 * scale));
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

// Desenha pontos de ruído cuja intensidade acompanha a margem do enlace.
function drawSpectrogramNoise(ctx, plot) {
  const noiseLevel = clamp((12 - state.linkMargin) / 36, 0, 1);
  const pointCount = 16 + Math.round(noiseLevel * 135);

  ctx.save();
  for (let index = 0; index < pointCount; index += 1) {
    ctx.globalAlpha = 0.025 + noiseLevel * 0.17 * (0.6 + Math.random() * 0.4);
    ctx.fillStyle = '#cbd5e1';
    const x = plot.x + Math.random() * plot.width;
    const y = plot.y + Math.random() * plot.height;
    const size = 0.7 + Math.random() * 1.2;
    ctx.fillRect(x, y, size, size);
  }
  ctx.restore();
}

// Desenha os eixos de frequência, a grade e os limites das colunas de símbolos.
function drawSpectrogramAxes(ctx, plot, symbols) {
  const axisFont = getCanvasFontSize(Math.max(8, Math.min(11, plot.width / 80)));
  const frequencyTicks = 4;

  ctx.save();
  ctx.font = `500 ${axisFont}px "Segoe UI", sans-serif`;
  ctx.textBaseline = 'middle';

  for (let index = 0; index <= frequencyTicks; index += 1) {
    const y = plot.y + (plot.height * index) / frequencyTicks;
    const frequency = 62.5 - 31.25 * index;
    const frequencyLabel = frequency > 0
      ? `+${frequency.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}`
      : frequency.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

    ctx.beginPath();
    ctx.setLineDash(index === frequencyTicks / 2 ? [] : [3, 5]);
    ctx.strokeStyle = index === frequencyTicks / 2
      ? 'rgba(125, 211, 252, 0.3)'
      : 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1;
    ctx.moveTo(plot.x, y);
    ctx.lineTo(plot.x + plot.width, y);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'right';
    ctx.fillText(frequencyLabel, plot.x - 7, y);
  }

  const columnWidth = plot.width / symbols.length;
  for (let index = 0; index <= symbols.length; index += 1) {
    const x = plot.x + columnWidth * index;
    ctx.beginPath();
    ctx.setLineDash([3, 5]);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.moveTo(x, plot.y);
    ctx.lineTo(x, plot.y + plot.height);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = '#cbd5e1';
  symbols.forEach((symbol, index) => {
    const centerX = plot.x + columnWidth * (index + 0.5);
    ctx.fillText(String(symbol), centerX, plot.y - 6);
  });

  ctx.strokeStyle = 'rgba(203, 213, 225, 0.48)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(plot.x, plot.y);
  ctx.lineTo(plot.x, plot.y + plot.height);
  ctx.lineTo(plot.x + plot.width, plot.y + plot.height);
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.save();
  ctx.translate(12, plot.y + plot.height / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('Frequência (kHz)', 0, 0);
  ctx.restore();
  ctx.fillText('Tempo →', plot.x + plot.width / 2, plot.y + plot.height + 18);
  ctx.restore();
}

// Desenha o chirp amostrado e inicia um novo traço quando ocorre o wrap-around.
function drawChirpTrace(ctx, symbol, columnX, plot, columnWidth, progress, color, opacity, glow) {
  const sampleCount = Math.max(12, Math.min(256, Math.ceil(columnWidth * 1.5)));
  const lastStep = Math.floor(clamp(progress, 0, 1) * sampleCount);
  let previousFrequency = null;
  let penDown = false;

  ctx.save();
  ctx.beginPath();
  for (let step = 0; step <= lastStep; step += 1) {
    let normalizedTime = Math.min(step / sampleCount, 1 - 1 / sampleCount);
    if (step === lastStep && progress < 1) {
      normalizedTime = progress;
    }

    const frequencyNorm = ((symbol / spectrogramState.symbolCount + normalizedTime) % 1) - 0.5;
    const x = columnX + normalizedTime * columnWidth;
    const y = plot.y + (0.5 - frequencyNorm) * plot.height;
    if (previousFrequency !== null && Math.abs(frequencyNorm - previousFrequency) > 0.5) {
      penDown = false;
    }

    if (penDown) {
      ctx.lineTo(x, y);
    } else {
      ctx.moveTo(x, y);
      penDown = true;
    }
    previousFrequency = frequencyNorm;
  }

  ctx.globalAlpha = opacity;
  ctx.strokeStyle = color;
  ctx.lineWidth = glow ? 2 : 1.25;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = color;
  ctx.shadowBlur = glow ? 7 : 0;
  ctx.stroke();
  ctx.restore();
}

// Desenha os chirps de todas as colunas e destaca o trecho já transmitido.
function drawSpectrogramSymbols(ctx, plot) {
  const symbols = spectrogramState.symbols;
  const columnWidth = plot.width / symbols.length;
  const position = getSpectrogramPosition();
  const chirpColor = specChirpColor.value;
  const cursorColor = specCursorColor.value;

  symbols.forEach((symbol, index) => {
    const columnX = plot.x + index * columnWidth;
    if (index === position.index) {
      ctx.fillStyle = hexToRgba(cursorColor, 0.07);
      ctx.fillRect(columnX, plot.y, columnWidth, plot.height);
    }

    drawChirpTrace(ctx, symbol, columnX, plot, columnWidth, 1, chirpColor, 0.17, false);

    const visibleProgress = index < position.index
      ? 1
      : index === position.index
        ? position.progress
        : 0;
    if (visibleProgress > 0) {
      const traceOpacity = index === position.index ? 0.98 : 0.72;
      drawChirpTrace(
        ctx,
        symbol,
        columnX,
        plot,
        columnWidth,
        visibleProgress,
        chirpColor,
        traceOpacity,
        true
      );
    }

    const initialFrequency = ((symbol / spectrogramState.symbolCount) % 1) - 0.5;
    const initialY = plot.y + (0.5 - initialFrequency) * plot.height;
    ctx.save();
    ctx.fillStyle = '#e0f2fe';
    ctx.shadowColor = chirpColor;
    ctx.shadowBlur = 4;
    ctx.beginPath();
    ctx.arc(columnX + 2.5, initialY, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  const cursorX = plot.x + (position.index + position.progress) * columnWidth;
  ctx.save();
  ctx.globalAlpha = 0.8;
  ctx.strokeStyle = cursorColor;
  ctx.lineWidth = 1;
  ctx.shadowColor = cursorColor;
  ctx.shadowBlur = 5;
  ctx.beginPath();
  ctx.moveTo(cursorX, plot.y);
  ctx.lineTo(cursorX, plot.y + plot.height);
  ctx.stroke();
  ctx.restore();
}

// Desenha o estado atual do espectrograma sem avançar a animação.
function renderSpectrogramCanvas() {
  if (!spectrogramCanvasSize) {
    return;
  }

  const { width, height, scaleX, scaleY } = spectrogramCanvasSize;
  spectrogramContext.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  spectrogramContext.clearRect(0, 0, width, height);
  spectrogramContext.fillStyle = '#090d16';
  spectrogramContext.fillRect(0, 0, width, height);

  const plot = {
    x: 54,
    y: 38,
    width: Math.max(1, width - 70),
    height: Math.max(1, height - 72)
  };
  drawSpectrogramNoise(spectrogramContext, plot);
  drawSpectrogramAxes(spectrogramContext, plot, spectrogramState.symbols);
  drawSpectrogramSymbols(spectrogramContext, plot);
  updateSpectrogramMetadata();
}

// Renderiza o espectrograma continuamente e avança a transmissão quando ativa.
function drawSpectrogramFrame(timestamp) {
  if (spectrogramCanvasSize && spectrogramState.playing) {
    if (spectrogramState.lastFrameTimestamp !== null) {
      const elapsed = Math.min(100, Math.max(0, timestamp - spectrogramState.lastFrameTimestamp));
      spectrogramState.progress += elapsed * spectrogramState.speed / SPECTROGRAM_SYMBOL_PLAYBACK_MS;
    }
    spectrogramState.lastFrameTimestamp = timestamp;

    if (spectrogramState.progress >= spectrogramState.symbols.length) {
      if (loopToggle.checked) {
        spectrogramState.progress %= spectrogramState.symbols.length;
      } else {
        spectrogramState.progress = spectrogramState.symbols.length;
        setSpectrogramPlaying(false);
        spectrogramState.lastFrameTimestamp = null;
        playPauseButton.textContent = 'Transmitir';
      }
    }
  }

  renderSpectrogramCanvas();
  drawSdrFrame();
  window.requestAnimationFrame(drawSpectrogramFrame);
}

// Repinta imediatamente com as cores escolhidas, inclusive durante a pausa.
function redrawSpectrogram() {
  renderSpectrogramCanvas();
}

// Calcula o RSSI recebido e a SNR estimada usando o piso de ruído fixo.
function getSdrMetrics() {
  const rssi = state.eirp - state.lPath + state.gRx;
  return {
    rssi,
    snr: rssi - SDR_NOISE_FLOOR_DBM
  };
}

// Atualiza os valores de recepção mostrados na seção SDR.
function updateSdrMetadata() {
  const { rssi, snr } = getSdrMetrics();
  const rssiText = rssi.toFixed(1);
  const snrText = snr.toFixed(1);
  if (sdrRssiOutput.textContent !== rssiText) {
    sdrRssiOutput.textContent = rssiText;
  }
  if (sdrSnrOutput.textContent !== snrText) {
    sdrSnrOutput.textContent = snrText;
  }
}

// Gera uma amostra gaussiana padrão pelo método Box-Muller.
function randomGaussian() {
  const first = Math.max(Number.EPSILON, Math.random());
  const second = Math.random();
  return Math.sqrt(-2 * Math.log(first)) * Math.cos(2 * Math.PI * second);
}

// Calcula a frequência instantânea do chirp atualmente transmitido.
function getCurrentChirpFrequencyKHz() {
  if (!spectrogramState.playing) {
    return null;
  }

  const { symbol, progress } = getSpectrogramPosition();
  const frequencyNorm = ((symbol / spectrogramState.symbolCount + progress) % 1) - 0.5;
  return frequencyNorm * 125;
}

// Gera bins de potência com ruído AWGN e o pico do chirp ativo, se houver.
function computeSdrBins(numBins) {
  const bins = new Array(numBins);
  const { rssi } = getSdrMetrics();
  const frequencyKHz = getCurrentChirpFrequencyKHz();
  const binWidthKHz = 250 / numBins;
  const peakBin = frequencyKHz === null
    ? null
    : (frequencyKHz + 125) / binWidthKHz - 0.5;
  const peakSigmaBins = 1.1;

  for (let index = 0; index < numBins; index += 1) {
    const noiseDbm = SDR_NOISE_FLOOR_DBM + clamp(randomGaussian() * 2, -5, 5);
    const noiseMilliwatts = Math.pow(10, noiseDbm / 10);
    if (peakBin === null) {
      bins[index] = noiseDbm;
      continue;
    }

    const distanceInBins = index - peakBin;
    const signalDbm = rssi - 2.1715 * Math.pow(distanceInBins / peakSigmaBins, 2);
    const signalMilliwatts = Math.pow(10, signalDbm / 10);
    bins[index] = 10 * Math.log10(noiseMilliwatts + signalMilliwatts);
  }

  return bins;
}

// Define a área da FFT e a região rolante do waterfall no canvas.
function getSdrLayout(width, height) {
  const splitY = Math.round(height * 0.45);
  const plotX = 52;
  const plotY = 18;
  const plotWidth = Math.max(1, width - plotX - 14);
  const plotBottom = Math.max(plotY + 1, splitY - 20);

  return {
    splitY,
    plotX,
    plotY,
    plotWidth,
    plotHeight: plotBottom - plotY,
    waterfallY: splitY,
    waterfallHeight: Math.max(1, height - splitY)
  };
}

// Mapeia a potência recebida para uma paleta de cores do waterfall.
function getWaterfallColor(powerDbm) {
  const boundedPower = clamp(
    powerDbm,
    SDR_WATERFALL_PALETTE[0].level,
    SDR_WATERFALL_PALETTE[SDR_WATERFALL_PALETTE.length - 1].level
  );
  let lower = SDR_WATERFALL_PALETTE[0];
  let upper = SDR_WATERFALL_PALETTE[SDR_WATERFALL_PALETTE.length - 1];

  for (let index = 1; index < SDR_WATERFALL_PALETTE.length; index += 1) {
    if (boundedPower <= SDR_WATERFALL_PALETTE[index].level) {
      lower = SDR_WATERFALL_PALETTE[index - 1];
      upper = SDR_WATERFALL_PALETTE[index];
      break;
    }
  }

  const ratio = (boundedPower - lower.level) / (upper.level - lower.level);
  const color = lower.color.map((channel, index) => (
    Math.round(channel + (upper.color[index] - channel) * ratio)
  ));
  return `rgb(${color.join(', ')})`;
}

// Avalia o pico da banda LoRa e decide se a captura deve avançar.
function evaluateSdrTrigger(bins, triggerMode, triggerLevel) {
  const binWidthKHz = 250 / bins.length;
  let peakDb = -Infinity;
  bins.forEach((power, index) => {
    const frequencyKHz = -125 + (index + 0.5) * binWidthKHz;
    if (frequencyKHz >= -62.5 && frequencyKHz <= 62.5) {
      peakDb = Math.max(peakDb, power);
    }
  });

  if (triggerMode === 'off') {
    setSdrTriggerStatus('SEM TRIGGER', 'trigger-off');
    return true;
  }
  if (triggerMode === 'auto') {
    setSdrTriggerStatus('AUTO', 'trigger-auto');
    return true;
  }
  if (triggerMode === 'normal') {
    const triggered = peakDb >= triggerLevel;
    setSdrTriggerStatus(
      triggered ? 'DISPARADO' : 'AGUARDANDO',
      triggered ? 'trigger-fired' : 'trigger-wait'
    );
    return triggered;
  }
  if (triggerMode === 'single') {
    if (singleCaptureFrames > 0) {
      singleCaptureFrames -= 1;
      setSdrTriggerStatus('DISPARADO', 'trigger-fired');
      return true;
    }
    if (singleArmed && peakDb >= triggerLevel) {
      singleArmed = false;
      singleCaptureFrames = 39;
      setSdrTriggerStatus('DISPARADO', 'trigger-fired');
      return true;
    }
    if (singleArmed) {
      setSdrTriggerStatus('AGUARDANDO', 'trigger-wait');
      return false;
    }

    setSdrTriggerStatus('DISPARADO', 'trigger-fired');
    return false;
  }

  throw new Error(`Modo de Trigger inválido: ${triggerMode}`);
}

// Rola o waterfall pela quantidade solicitada e pinta as novas linhas superiores.
function drawSdrWaterfall(ctx, bins, layout, steps) {
  const { width, height, pixelWidth, pixelHeight, scaleX, scaleY } = sdrState.canvasSize;
  const sourceBuffer = sdrState.buffers[sdrState.currentBufferIndex];
  if (steps > 0) {
    const nextBufferIndex = 1 - sdrState.currentBufferIndex;
    const nextBuffer = sdrState.buffers[nextBufferIndex];
    const nextContext = nextBuffer.getContext('2d');
    const shift = Math.min(steps, layout.waterfallHeight);

    nextContext.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    nextContext.clearRect(0, 0, width, height);
    nextContext.save();
    nextContext.beginPath();
    nextContext.rect(layout.plotX, layout.waterfallY, layout.plotWidth, layout.waterfallHeight);
    nextContext.clip();

    const rowsToCopy = layout.waterfallHeight - shift;
    if (rowsToCopy > 0) {
      nextContext.drawImage(
        sourceBuffer,
        layout.plotX * scaleX,
        layout.waterfallY * scaleY,
        layout.plotWidth * scaleX,
        rowsToCopy * scaleY,
        layout.plotX,
        layout.waterfallY + shift,
        layout.plotWidth,
        rowsToCopy
      );
    }

    const binWidth = layout.plotWidth / bins.length;
    bins.forEach((power, index) => {
      nextContext.fillStyle = getWaterfallColor(power);
      nextContext.fillRect(
        layout.plotX + index * binWidth,
        layout.waterfallY,
        binWidth + 0.5,
        shift
      );
    });
    nextContext.restore();
    sdrState.currentBufferIndex = nextBufferIndex;
  }

  const currentBuffer = sdrState.buffers[sdrState.currentBufferIndex];
  ctx.drawImage(
    currentBuffer,
    layout.plotX * scaleX,
    layout.waterfallY * scaleY,
    layout.plotWidth * scaleX,
    layout.waterfallHeight * scaleY,
    layout.plotX,
    layout.waterfallY,
    layout.plotWidth,
    layout.waterfallHeight
  );
}

// Desenha a grade, os eixos de frequência/potência e o limiar THRx.
function drawSdrAxes(ctx, layout, height) {
  const powerToY = (powerDbm) => (
    layout.plotY + ( -40 - powerDbm) / 100 * layout.plotHeight
  );
  const frequencyToX = (frequencyKHz) => (
    layout.plotX + (frequencyKHz + 125) / 250 * layout.plotWidth
  );
  const powerTickStep = layout.plotHeight < 35
    ? 100
    : layout.plotHeight < 60
      ? 50
      : 20;

  ctx.save();
  const fontSize = getCanvasFontSize(10);
  ctx.font = `${fontSize}px system-ui, sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#94a3b8';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
  ctx.lineWidth = 1;
  for (let power = -140; power <= -40; power += powerTickStep) {
    const y = powerToY(power);
    ctx.beginPath();
    ctx.moveTo(layout.plotX, y);
    ctx.lineTo(layout.plotX + layout.plotWidth, y);
    ctx.stroke();
    ctx.textAlign = 'right';
    ctx.fillText(String(power), layout.plotX - 7, y);
  }

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  for (let index = 1; index < 5; index += 1) {
    const y = layout.waterfallY + layout.waterfallHeight * index / 5;
    ctx.beginPath();
    ctx.moveTo(layout.plotX, y);
    ctx.lineTo(layout.plotX + layout.plotWidth, y);
    ctx.stroke();
  }

  const frequencyTicks = [-125, -62.5, 0, 62.5, 125];
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = '#94a3b8';
  frequencyTicks.forEach((frequency) => {
    const x = frequencyToX(frequency);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.beginPath();
    ctx.moveTo(x, layout.plotY);
    ctx.lineTo(x, layout.splitY);
    ctx.stroke();
    ctx.textAlign = frequency === -125 ? 'left' : frequency === 125 ? 'right' : 'center';
    ctx.fillText(
      frequency.toLocaleString('pt-BR', { maximumFractionDigits: 1 }),
      x,
      layout.splitY - 3
    );
  });

  ctx.save();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = 'rgba(103, 232, 249, 0.46)';
  [-62.5, 62.5].forEach((frequency) => {
    const x = frequencyToX(frequency);
    ctx.beginPath();
    ctx.moveTo(x, layout.plotY);
    ctx.lineTo(x, height);
    ctx.stroke();
  });
  ctx.restore();

  if (state.thRx >= -140 && state.thRx <= -40) {
    const thresholdY = powerToY(state.thRx);
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.beginPath();
    ctx.moveTo(layout.plotX, thresholdY);
    ctx.lineTo(layout.plotX + layout.plotWidth, thresholdY);
    ctx.stroke();
    ctx.restore();
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    const thresholdLabel = `THRx ${state.thRx.toFixed(0)} dBm`;
    const labelX = layout.plotX + layout.plotWidth - 3;
    const labelY = thresholdY - 6;
    const labelPaddingX = 3;
    const labelPaddingY = 2;
    const labelWidth = ctx.measureText(thresholdLabel).width;
    ctx.fillStyle = 'rgba(6, 9, 17, 0.82)';
    ctx.fillRect(
      labelX - labelWidth - labelPaddingX,
      labelY - fontSize - labelPaddingY,
      labelWidth + labelPaddingX * 2,
      fontSize + labelPaddingY * 2
    );
    ctx.fillStyle = '#fde68a';
    ctx.fillText(thresholdLabel, labelX, labelY);
  }

  if (sdrTriggerMode.value !== 'off') {
    const triggerLevel = Number(sdrTriggerLevel.value);
    const triggerY = powerToY(triggerLevel);
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = '#fb7185';
    ctx.beginPath();
    ctx.moveTo(layout.plotX, triggerY);
    ctx.lineTo(layout.plotX + layout.plotWidth, triggerY);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#fb7185';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`Trig: ${triggerLevel.toFixed(0)} dBm`, layout.plotX + 4, triggerY - 4);
  }

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.beginPath();
  ctx.moveTo(layout.plotX, layout.plotY);
  ctx.lineTo(layout.plotX, layout.plotY + layout.plotHeight);
  ctx.lineTo(layout.plotX + layout.plotWidth, layout.plotY + layout.plotHeight);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
  ctx.beginPath();
  ctx.moveTo(layout.plotX, layout.splitY);
  ctx.lineTo(layout.plotX + layout.plotWidth, layout.splitY);
  ctx.stroke();

  ctx.fillStyle = '#cbd5e1';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText('FFT', layout.plotX, 4);
  ctx.textAlign = 'right';
  ctx.fillText('Frequência (kHz)', layout.plotX + layout.plotWidth, 4);

  ctx.save();
  ctx.translate(12, layout.plotY + layout.plotHeight / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('Potência (dBm)', 0, 0);
  ctx.restore();
  ctx.restore();
}

// Plota o traço FFT e preenche suavemente a área sob o espectro.
function drawSdrSpectrum(ctx, bins, layout) {
  const baseline = layout.plotY + layout.plotHeight;
  const lineColor = sdrLineColor.value;
  const brightness = clamp(Number(sdrLineBrightness.value), 0.4, 2.0);
  const brightnessRatio = (brightness - 0.4) / 1.6;
  const fillOpacity = clamp(0.08 + brightnessRatio * 0.32, 0.08, 0.4);
  const powerToY = (powerDbm) => (
    layout.plotY + (-40 - clamp(powerDbm, -140, -40)) / 100 * layout.plotHeight
  );
  const xForBin = (index) => (
    layout.plotX + index / Math.max(1, bins.length - 1) * layout.plotWidth
  );

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(xForBin(0), baseline);
  bins.forEach((power, index) => {
    ctx.lineTo(xForBin(index), powerToY(power));
  });
  ctx.lineTo(xForBin(bins.length - 1), baseline);
  ctx.closePath();

  const fill = ctx.createLinearGradient(0, layout.plotY, 0, baseline);
  fill.addColorStop(0, hexToRgba(lineColor, fillOpacity));
  fill.addColorStop(1, hexToRgba(lineColor, fillOpacity * 0.05));
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.beginPath();
  bins.forEach((power, index) => {
    const x = xForBin(index);
    const y = powerToY(power);
    if (index === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  });
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 1.4 + brightnessRatio * 2;
  ctx.shadowColor = lineColor;
  ctx.shadowBlur = brightnessRatio * 18;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.restore();
}

// Renderiza o último FFT e o waterfall atual sem avançar quando steps é zero.
function renderSdrCanvas(bins, layout, steps) {
  const { width, height, scaleX, scaleY } = sdrState.canvasSize;
  sdrContext.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  sdrContext.clearRect(0, 0, width, height);
  sdrContext.fillStyle = '#060911';
  sdrContext.fillRect(0, 0, width, height);
  drawSdrWaterfall(sdrContext, bins, layout, steps);
  drawSdrAxes(sdrContext, layout, height);
  drawSdrSpectrum(sdrContext, bins, layout);
}

// Redesenha o último frame sem avançar o waterfall quando os controles mudam.
function redrawLastSdrFrame() {
  if (!sdrState.canvasSize || !sdrState.lastBins) {
    return;
  }

  const { width, height } = sdrState.canvasSize;
  renderSdrCanvas(sdrState.lastBins, getSdrLayout(width, height), 0);
}

// Atualiza métricas, FFT e waterfall durante o loop de animação existente.
function drawSdrFrame() {
  updateSdrMetadata();
  if (!sdrState.canvasSize) {
    return;
  }

  const { width, height } = sdrState.canvasSize;
  const layout = getSdrLayout(width, height);
  if (sdrPaused) {
    setSdrTriggerStatus('PAUSADO', 'trigger-paused');
    return;
  }

  const bins = computeSdrBins(SDR_BIN_COUNT);
  const shouldUpdate = evaluateSdrTrigger(
    bins,
    sdrTriggerMode.value,
    Number(sdrTriggerLevel.value)
  );
  let steps = 0;
  if (shouldUpdate) {
    sdrState.lastBins = bins;
    waterfallScrollAcc += 1.5 * Number(waterfallSpeedRange.value);
    steps = Math.floor(waterfallScrollAcc);
    waterfallScrollAcc -= steps;
  } else if (!sdrState.lastBins) {
    sdrState.lastBins = bins;
  }

  renderSdrCanvas(sdrState.lastBins, layout, steps);
}

function drawFrame(timestamp, scheduleNextFrame = true) {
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

    const linkBrightness = clamp(Number(linkSignalBrightness.value), 0.5, 2.0);
    const patternColor = state.linkMargin < 0 ? '#f87171' : linkSignalColor.value;

    context.save();
    context.translate(tx, antennaY);
    context.scale(scale, scale);
    drawRadiationPattern(context, 0, 0, state.gTx, 1, patternColor, linkBrightness);
    context.restore();

    context.save();
    context.translate(receiverX, antennaY);
    context.scale(scale, scale);
    drawRadiationPattern(context, 0, 0, state.gRx, -1, patternColor, linkBrightness);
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

  if (scheduleNextFrame) {
    window.requestAnimationFrame(drawFrame);
  }
}

// Repinta imediatamente o enlace sem criar outro ciclo de animação.
function redrawLinkCanvas() {
  drawFrame(performance.now(), false);
}

window.addEventListener('resize', resizeCanvas);
window.addEventListener('resize', resizeSpectrogramCanvas);
window.addEventListener('resize', resizeSdrCanvas);
resizeCanvas();
resizeSdrCanvas();
updateResults();
initializeFontControls();
initializeSpectrogram();
initializeSdrControls();
initializeAppearanceControls();
initializeSideBySideControls();
window.requestAnimationFrame(drawFrame);
window.requestAnimationFrame(drawSpectrogramFrame);