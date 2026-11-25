export const LUMA_GREETING =
  "Hello, I'm Luma. Welcome aboard. When you're ready, just say 'Let's go' and I will drive.";

const repeatGreeting = "Hello again, I'm listening.";
const farewell = 'Okay, exiting conversation mode.';

const exit = /^(?:exit|quit|stop talking|end (?:the )?conversation|good ?bye|bye)(?: luma)?$/;
const go = /^(?:lets go|let us go|lets get going|im ready(?: to go)?|ready to go|start(?: driving| (?:the |my )?(?:car|ride|trip))?|go|drive)$/;
const stop = /^(?:stop(?: driving| (?:the |this )?(?:car|ride|vehicle|trip))?|pull over|please pull over|pause (?:the )?(?:ride|trip))$/;
const music = /^(?:music|(?:play|start|turn on|put on)(?: some| the| any)? music|play (?:a |some )?(?:song|songs))$/;
const musicOff = /^(?:(?:stop|pause|turn off)(?: the| some)? music|music off)$/;

const climateDefaults = {temperature: 75, fan: 0, cooling: false, table: false};

export function createRide() {
  return {
    status: 'ready',
    musicPlaying: false,
    voiceActive: false,
    welcomed: false,
    climate: {left: {...climateDefaults}, right: {...climateDefaults}},
    lighting: {enabled: true, hue: 0, saturation: 0, brightness: 100},
  };
}

function normalize(input) {
  return String(input ?? '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function respond(ride, input) {
  const text = normalize(input);
  const hasWake = /^(?:(?:hey|hi|hello|ok|okay) )?luma(?: |$)/.test(text);
  const command = text
    .replace(/^(?:(?:hey|hi|hello|ok|okay) )?luma(?: |$)/, '')
    .replace(/^(?:(?:can|could|would|will) you )?(?:please )?/, '')
    .replace(/ (?:please|thanks)$/, '');
  const heard = {...ride, voiceActive: true, welcomed: true};

  if (hasWake && !command) {
    return {ride: heard, reply: ride.welcomed ? repeatGreeting : LUMA_GREETING, intent: 'wake'};
  }
  if (exit.test(command)) {
    return {ride: {...heard, voiceActive: false}, reply: farewell, intent: 'exit'};
  }
  if (go.test(command)) {
    const reply = ride.status === 'driving' ? "We're already on our way." : "All set. We're on our way.";
    return {ride: {...heard, status: 'driving'}, reply, intent: 'go'};
  }
  if (stop.test(command)) {
    const reply = ride.status === 'driving' ? 'Stopping the ride now.' : "We're already stopped.";
    return {ride: {...heard, status: 'stopped'}, reply, intent: 'stop'};
  }
  if (musicOff.test(command)) {
    return {ride: {...heard, musicPlaying: false}, reply: 'Music paused.', intent: 'music-off'};
  }
  if (music.test(command)) {
    return {ride: {...heard, musicPlaying: true}, reply: "Sure, I'll put on some music.", intent: 'music'};
  }
  return {ride, reply: "You can say 'Let's go', 'Stop', or 'Play music'.", intent: 'unknown'};
}

function bounded(value, min, max, fallback) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;
}

export function setClimate(ride, side, changes) {
  if (side !== 'left' && side !== 'right') return ride;
  const current = ride.climate[side];
  return {...ride, climate: {...ride.climate, [side]: {
    temperature: bounded(changes.temperature, 60, 90, current.temperature),
    fan: bounded(changes.fan, 0, 100, current.fan),
    cooling: changes.cooling ?? current.cooling,
    table: changes.table ?? current.table,
  }}};
}

export function setLighting(ride, changes) {
  const current = ride.lighting;
  return {...ride, lighting: {
    enabled: changes.enabled ?? current.enabled,
    hue: bounded(changes.hue, 0, 360, current.hue),
    saturation: bounded(changes.saturation, 0, 100, current.saturation),
    brightness: bounded(changes.brightness, 0, 100, current.brightness),
  }};
}
