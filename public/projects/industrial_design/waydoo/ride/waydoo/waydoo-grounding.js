// Lowest actual vertices on the source hull, fixed bow foil, and moving
// stern assembly. Waydoo glTF coordinates are metres, +Y up, +Z bow.
export const hullContactPoints = [
  [.11473, .057882, -.934647], [-.11473, .057882, -.934647],
  [-.026438, .023641, -.401639], [-.036872, -.000831, .090460],
  [0, -.044790, .562639], [0, -.054441, .853512], [0, -.053069, .982758],
];
const frontFoil = [
  [0, -.613466, 1.147733], [-.373748, -.607078, 1.085352], [.373752, -.607078, 1.085352],
];
const rearFoil = [
  [-.040508, -.698147, -.870960],
  [-.466252, -.673481, -1.081075], [.466970, -.673332, -1.081434],
];
const rearFoilTravel = .6436087413363987;
const capsizeSpeed = 5.6;
const capsizeSeconds = 2.13;
const contactTolerance = .016;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const damp = (current, target, rate, dt) => target + (current - target) * Math.exp(-rate * dt);
const smoothstep = value => value * value * (3 - 2 * value);

export function createShoreRecovery(board) {
  const state = {phase: 'water', speed: 0, yOffset: 0, pitch: 0, roll: 0, resetRequested: false};
  let samples;
  let impact;

  function reset() {
    Object.assign(state, {phase: 'water', speed: 0, yOffset: 0, pitch: 0, roll: 0, resetRequested: false});
    samples = undefined;
    impact = undefined;
  }

  function contact({position, baseY = position.y, heading, speed, foil = 0, pitch = 0, roll = 0, shoreHeight}) {
    if (impact) return state;
    state.speed = Number.isFinite(speed) ? speed : 0;
    samples = undefined;
    if (typeof shoreHeight !== 'function') return state;

    const cx = Math.cos(heading);
    const sx = Math.sin(heading);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);
    let depth = contactTolerance;
    let hitX = 0;
    let hitZ = 0;
    let hitElevation = 0;

    function sampleProbes(probes, offset = 0) {
      for (const [x, unshiftedY, z] of probes) {
        const y = unshiftedY + offset;
        const lateral = x * cr - y * sr;
        const crossedY = x * sr + y * cr;
        const ahead = crossedY * sp + z * cp;
        const height = baseY + crossedY * cp - z * sp;
        const elevation = shoreHeight(position.x + lateral * cx + ahead * sx, position.z - lateral * sx + ahead * cx);
        if (!Number.isFinite(elevation) || elevation - height <= depth) continue;
        depth = elevation - height;
        hitX = lateral;
        hitZ = ahead;
        hitElevation = elevation;
      }
    }

    sampleProbes(board?.hull ?? hullContactPoints);
    sampleProbes(board?.struts ?? frontFoil);
    if(!board) sampleProbes(rearFoil, clamp(foil, 0, 1) * rearFoilTravel);
    if (depth === contactTolerance) return state;

    function groundAt(x, z) {
      const elevation = shoreHeight(position.x + x * cx + z * sx, position.z - x * sx + z * cx);
      return Number.isFinite(elevation) ? elevation : hitElevation;
    }

    const rise = groundAt(hitX, hitZ + .55) - groundAt(hitX, hitZ - .55);
    const crossfall = groundAt(hitX + .36, hitZ) - groundAt(hitX - .36, hitZ);
    const compression = Math.min(depth, .33);
    samples = {
      height: depth + .007,
      pitch: clamp(-Math.atan2(rise, 1.10) - hitZ * compression * .37, -.30, .24),
      roll: clamp(Math.atan2(crossfall, .72) + hitX * compression * .48, -.25, .25),
    };

    if (state.phase === 'water' && Math.abs(state.speed) >= capsizeSpeed) {
      const side = Math.abs(hitX) > .08 ? -Math.sign(hitX) : Math.sign(crossfall) || 1;
      impact = {
        time: 0, startSpeed: state.speed, support: samples.height, side,
        pitch: state.pitch, roll: state.roll, y: state.yOffset,
      };
      state.phase = 'capsizing';
    } else {
      state.phase = 'grounded';
    }
    return state;
  }

  function update(dt) {
    if (!Number.isFinite(dt) || dt <= 0 || state.resetRequested) return state;
    if (impact) {
      impact.time = Math.min(capsizeSeconds, impact.time + dt);
      const t = impact.time / capsizeSeconds;
      const arc = Math.sin(Math.PI * t);
      const power = clamp(Math.abs(impact.startSpeed) / 16.5, .33, 1);
      state.speed = impact.startSpeed * (1 - smoothstep(clamp(impact.time / .62, 0, 1)));
      state.yOffset = damp(impact.y, impact.support, 9, impact.time) + (.47 + .44 * power) * arc;
      state.pitch = impact.pitch * (1 - t) - .63 * arc + .17 * Math.sin(2 * Math.PI * t);
      state.roll = impact.roll * (1 - t) + impact.side * 2 * Math.PI * smoothstep(t);
      if (t === 1) {
        state.phase = 'recover';
        state.resetRequested = true;
      }
      return state;
    }

    state.phase = samples ? 'grounded' : 'water';
    state.yOffset = damp(state.yOffset, samples?.height ?? 0, 11, dt);
    state.pitch = damp(state.pitch, samples?.pitch ?? 0, 8, dt);
    state.roll = damp(state.roll, samples?.roll ?? 0, 8, dt);
    if (samples) {
      state.speed = Math.sign(state.speed) * Math.max(0, Math.abs(state.speed) - (5.5 + 7 * samples.height) * dt);
    }
    return state;
  }

  return {contact, update, reset, get state() { return state; }};
}
