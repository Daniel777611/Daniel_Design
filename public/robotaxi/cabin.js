import {createRide, LUMA_GREETING, respond, setClimate, setLighting} from './dialogue.js';

const $ = id => document.getElementById(id);
const cabin = document.querySelector('.cabin');
const city = $('city');
const microphone = $('microphone');
const voiceStatus = $('voice-status');
const voiceTab = $('voice-tab');
const spoken = $('spoken-replies');
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const synthesis = window.speechSynthesis;
const speedOutput = $('speed');
const temperatureOutput = $('cabin-temperature');
const localVoice = () => synthesis?.getVoices().find(voice => voice.localService && voice.lang === 'en-US');
const seatRows = [...document.querySelectorAll('[data-seat]')];
const panelButtons = [...document.querySelectorAll('[data-panel]')];
const panels = [...document.querySelectorAll('.popover')];
const tripNames = {ready: 'Ready to depart', driving: 'En route', stopped: 'Stopped'};
const airDirection = {left: {x: 90, y: 90}, right: {x: 90, y: 90}};

let ride = createRide();
let currentPanel = 'voice';
let airflowSide = 'left';
let activeRecognition;
let heardLocally = false;
let currentReply = LUMA_GREETING;
let narration;
let speed = 0;
let distance = 0;
let cabinTemperature = 103;
let previousTime = performance.now();
let audioContext;
let musicGain;
let musicTrack;
let musicDucked = false;

const note = $('mic-note');
if (!Recognition) {
  microphone.disabled = true;
  note.textContent = 'Microphone input is unavailable in this browser. Type a command or choose a phrase.';
} else if (typeof Recognition.available === 'function') {
  Recognition.available({langs: ['en-US'], processLocally: true}).then(result => {
    heardLocally = result === 'available';
    if (heardLocally) note.textContent = 'Speech is recognized on this device.';
  }).catch(() => {});
}

function openPanel(name, side = airflowSide) {
  currentPanel = name;
  airflowSide = side;
  for (const panel of panels) panel.hidden = panel.id !== `panel-${name}`;
  for (const button of panelButtons) button.setAttribute('aria-expanded', String(button.dataset.panel === name));
  for (const row of seatRows) {
    row.querySelector('[data-seat-action="fan"]').setAttribute('aria-expanded', String(name === 'seat' && row.dataset.seat === side));
  }
  if (name === 'seat') {
    $('panel-seat').dataset.side = side;
    $('seat-title').textContent = side === 'left' ? 'Left airflow' : 'Right airflow';
    $('fan-speed').value = ride.climate[side].fan;
    $('fan-x').value = airDirection[side].x;
    $('fan-y').value = airDirection[side].y;
    updateVent();
  }
}

function updateVent() {
  const {x, y} = airDirection[airflowSide];
  const target = $('vent-target').style;
  target.setProperty('--air-x', `${x / 1.8}%`);
  target.setProperty('--air-y', `${100 - y / 1.8}%`);
}

function updateControls() {
  cabin.dataset.trip = ride.status;
  $('trip-state').textContent = tripNames[ride.status];
  $('map-status').textContent = ride.status === 'ready' ? 'At pickup' : tripNames[ride.status];
  $('trip-button').textContent = ride.status === 'driving' ? 'Stop' : 'Start';
  $('music').textContent = ride.musicPlaying ? 'Pause music' : 'Play music';
  $('music').setAttribute('aria-pressed', String(ride.musicPlaying));
  for (const row of seatRows) {
    const seat = ride.climate[row.dataset.seat];
    row.querySelector('.temperature').value = seat.temperature;
    row.querySelector('[data-seat-action="cooling"]').setAttribute('aria-pressed', String(seat.cooling));
    const fan = row.querySelector('[data-seat-action="fan"]');
    fan.classList.toggle('running', seat.fan > 0);
    fan.setAttribute('aria-label', `${row.dataset.seat} fan at ${seat.fan} percent`);
    const table = row.querySelector('[data-seat-action="table"]');
    table.setAttribute('aria-pressed', String(seat.table));
    table.querySelector('.icon + span').textContent = seat.table ? 'Table up' : 'Table';
    table.setAttribute('aria-label', `${seat.table ? 'Stow' : 'Raise'} ${row.dataset.seat} table`);
  }
  const {enabled, hue, saturation, brightness} = ride.lighting;
  const style = cabin.style;
  style.setProperty('--hue', hue);
  style.setProperty('--saturation', `${saturation}%`);
  style.setProperty('--light-alpha', enabled ? .0045 * brightness : 0);
  $('light-power').textContent = enabled ? 'On' : 'Off';
  $('light-power').setAttribute('aria-pressed', String(enabled));
}

// This original, synthesized ambient loop keeps the portfolio demo independent of licensed tracks.
function prepareMusic() {
  if (audioContext) return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    audioContext = new Audio();
    const seconds = 12;
    const audio = audioContext.createBuffer(1, seconds * audioContext.sampleRate, audioContext.sampleRate);
    const samples = audio.getChannelData(0);
    const notes = [[130.81, 196, 261.63, 329.63], [110, 164.81, 220, 293.66], [146.83, 220, 261.63, 349.23]];
    for (let i = 0; i < samples.length; i++) {
      const time = i / audioContext.sampleRate;
      const section = Math.floor(time / 4);
      const elapsed = time % 4;
      const envelope = Math.sin(Math.PI * elapsed / 4) ** 2;
      samples[i] = notes[section].reduce((mix, hz, index) => {
        const phase = 2 * Math.PI * hz * time;
        const bell = Math.max(0, elapsed - index * .55);
        return mix + Math.sin(phase) * .07 * envelope +
          Math.sin(phase * 2) * .019 * Math.sin(Math.min(bell * 13, Math.PI / 2)) * Math.exp(-bell * 2.3);
      }, 0) * Math.min(1, 8 * elapsed, (4 - elapsed) * 8);
    }
    musicGain = audioContext.createGain();
    musicGain.gain.value = 0;
    musicGain.connect(audioContext.destination);
    musicTrack = audioContext.createBufferSource();
    musicTrack.buffer = audio;
    musicTrack.loop = true;
    musicTrack.connect(musicGain);
    musicTrack.start();
  } catch {
    $('cabin-status').textContent = 'Cabin audio is unavailable.';
  }
}

function syncMusic() {
  if (!musicGain) return;
  const gain = ride.musicPlaying ? Number($('volume').value) / 100 * (musicDucked ? .14 : .58) : 0;
  musicGain.gain.setTargetAtTime(gain, audioContext.currentTime, .11);
}

function wakeAudio() {
  prepareMusic();
  audioContext?.resume().catch(() => {});
}

function stopSpeaking() {
  narration = undefined;
  synthesis?.cancel();
  musicDucked = false;
  syncMusic();
}

function speak(reply) {
  if (!reply || !spoken.checked || !synthesis || !window.SpeechSynthesisUtterance) return;
  stopSpeaking();
  const utterance = new SpeechSynthesisUtterance(reply);
  utterance.lang = 'en-US';
  const voice = localVoice();
  if (voice) utterance.voice = voice;
  utterance.rate = .94;
  narration = utterance;
  musicDucked = true;
  syncMusic();
  const finish = () => {
    if (narration !== utterance) return;
    narration = undefined;
    musicDucked = false;
    syncMusic();
  };
  utterance.onend = utterance.onerror = finish;
  synthesis.speak(utterance);
}

function stopListening(message = '') {
  if (activeRecognition) {
    activeRecognition.abort();
    activeRecognition = undefined;
  }
  microphone.setAttribute('aria-pressed', 'false');
  microphone.lastElementChild.textContent = 'Use microphone';
  voiceTab.textContent = 'Voice';
  voiceStatus.textContent = message;
}

function command(input, {showVoice = true} = {}) {
  const text = String(input ?? '').trim();
  if (!text) return;
  stopListening();
  const wasDriving = ride.status === 'driving';
  const reaction = respond(ride, text);
  ride = reaction.ride;
  currentReply = reaction.reply;
  $('reply').textContent = currentReply;
  $('transcript').textContent = `You: ${text}`;
  $('transcript').hidden = false;
  if (showVoice) openPanel('voice');
  if (!wasDriving && ride.status === 'driving') {
    city.playbackRate = .3;
    city.play().catch(() => {});
  }
  if (ride.musicPlaying && !musicGain) wakeAudio();
  syncMusic();
  updateControls();
  speak(currentReply);
}

function beginVoice() {
  if (activeRecognition) {
    stopListening('Microphone off.');
    return;
  }
  if (!Recognition) return;
  wakeAudio();
  stopSpeaking();
  const recognizer = new Recognition();
  recognizer.lang = 'en-US';
  recognizer.continuous = false;
  recognizer.interimResults = true;
  if (heardLocally) recognizer.processLocally = true;
  activeRecognition = recognizer;
  microphone.setAttribute('aria-pressed', 'true');
  microphone.lastElementChild.textContent = 'Cancel listening';
  voiceStatus.textContent = 'Waiting for microphone…';
  $('transcript').hidden = true;
  recognizer.onstart = () => {
    if (activeRecognition !== recognizer) return;
    voiceTab.textContent = 'Listening';
    voiceStatus.textContent = 'Listening…';
  };
  recognizer.onresult = event => {
    if (activeRecognition !== recognizer) return;
    const result = event.results[event.resultIndex];
    const transcript = result[0].transcript;
    if (result.isFinal) {
      command(transcript);
    } else {
      $('transcript').textContent = `You: ${transcript}`;
      $('transcript').hidden = false;
    }
  };
  recognizer.onerror = event => {
    if (activeRecognition !== recognizer) return;
    const messages = {
      'not-allowed': 'Microphone access was declined. You can still type a command.',
      'service-not-allowed': 'Speech recognition is unavailable here. Try typing a command.',
      'audio-capture': 'No microphone was found. Try typing a command.',
      'no-speech': 'No speech was heard. Try again or type a command.',
      network: 'The speech service could not connect. Try typing a command.',
    };
    stopListening(messages[event.error] || 'Could not hear that. Try again or type a command.');
  };
  recognizer.onend = () => {
    if (activeRecognition === recognizer) stopListening('No command was heard. Try again.');
  };
  try { recognizer.start(); }
  catch { stopListening('Could not start the microphone. Try typing a command.'); }
}

function setLight(changes) {
  ride = setLighting(ride, changes);
  updateControls();
}

function animate(now) {
  const elapsed = Math.min((now - previousTime) / 1000, .1);
  previousTime = now;
  const moving = ride.status === 'driving';
  speed = Math.max(0, Math.min(45, speed + (moving ? 13 : -25) * elapsed));
  if (speed > 0 && !city.paused) city.playbackRate = Math.max(.25, speed / 45);
  if (!moving && speed === 0 && !city.paused) city.pause();
  distance += speed * elapsed / 3600;
  const speedText = String(Math.round(speed));
  if (speedOutput.value !== speedText) speedOutput.value = speedText;
  if (currentPanel === 'map') {
    $('trip-distance').value = `${distance.toFixed(2)} mi`;
    $('map-vehicle').style.setProperty('--route-progress', `${Math.min(100, distance * 200)}%`);
  }
  const cooling = Object.values(ride.climate).filter(seat => seat.cooling);
  const target = cooling.length ? cooling.reduce((total, seat) => total + seat.temperature, 0) / cooling.length : 103;
  const ventilation = .026 * (1 + (ride.climate.left.fan + ride.climate.right.fan) / 125);
  cabinTemperature += (target - cabinTemperature) * Math.min(1, elapsed * ventilation);
  const temperatureText = String(Math.round(cabinTemperature));
  if (temperatureOutput.value !== temperatureText) temperatureOutput.value = temperatureText;
  requestAnimationFrame(animate);
}

for (const button of panelButtons) {
  button.addEventListener('click', () => {
    const next = button.dataset.panel;
    if (next !== 'voice') stopListening();
    openPanel(currentPanel === next ? null : next);
    if (currentPanel !== 'voice') stopListening();
  });
}

for (const row of seatRows) {
  const side = row.dataset.seat;
  row.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const seat = ride.climate[side];
    const action = button.dataset.seatAction;
    if (action === 'fan') {
      stopListening();
      openPanel(currentPanel === 'seat' && airflowSide === side ? null : 'seat', side);
      return;
    }
    const changes = action ? {[action]: !seat[action]} : {temperature: seat.temperature + Number(button.dataset.temp)};
    ride = setClimate(ride, side, changes);
    updateControls();
    if (action === 'table') $('cabin-status').textContent = `${side} table ${ride.climate[side].table ? 'raised' : 'stowed'}.`;
  });
}

$('fan-speed').addEventListener('input', event => {
  ride = setClimate(ride, airflowSide, {fan: Number(event.target.value)});
  updateControls();
});
for (const component of ['x', 'y']) {
  $(`fan-${component}`).addEventListener('input', event => {
    airDirection[airflowSide][component] = Number(event.target.value);
    updateVent();
  });
}
$('light-power').addEventListener('click', () => setLight({enabled: !ride.lighting.enabled}));
for (const key of ['hue', 'saturation', 'brightness']) {
  $(`light-${key}`).addEventListener('input', event => {
    const changes = {[key]: Number(event.target.value)};
    if (key === 'hue' && ride.lighting.saturation === 0) {
      changes.saturation = 70;
      $('light-saturation').value = 70;
    }
    setLight(changes);
  });
}

microphone.addEventListener('click', beginVoice);
$('replay-reply').addEventListener('click', () => {
  stopListening();
  spoken.checked = true;
  speak(currentReply);
});
spoken.addEventListener('change', () => { if (!spoken.checked) stopSpeaking(); });
$('command-form').addEventListener('submit', event => {
  event.preventDefault();
  wakeAudio();
  command($('command').value);
  $('command').value = '';
});
for (const button of document.querySelectorAll('[data-say]')) {
  button.addEventListener('click', () => { wakeAudio(); command(button.dataset.say); });
}
$('music').addEventListener('click', () => {
  wakeAudio();
  command(ride.musicPlaying ? 'Stop music' : 'Play music', {showVoice: false});
});
$('volume').addEventListener('input', syncMusic);
$('trip-button').addEventListener('click', () => {
  wakeAudio();
  command(ride.status === 'driving' ? 'Stop' : "Let's go", {showVoice: false});
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  stopListening();
  openPanel(null);
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  stopListening();
  stopSpeaking();
});

$('reply').textContent = currentReply;
updateControls();
requestAnimationFrame(animate);
