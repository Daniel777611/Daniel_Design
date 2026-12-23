import * as THREE from 'three';

const width = 1024;
const height = 600;
const chart = {x: 482, y: 154, w: 490, h: 383, metres: 186};
const foil = {x: 53, y: 434, w: 371, h: 109};
const sea = '#eeeeee';
const dark = '#161616';
const muted = '#626262';
const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function text(ctx, value, x, y, size, color, weight = 500) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Segoe UI", sans-serif`;
  ctx.fillText(value, x, y);
}

function roundRect(ctx, x, y, w, h, r, fill) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function contains(rect, x, y) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

function degrees(radians) {
  return Math.round(THREE.MathUtils.euclideanModulo(THREE.MathUtils.radToDeg(radians), 360)) % 360;
}

export function createWaydooDisplay({host, onFoil, shoreHeight}) {
  const screen = document.createElement('canvas');
  screen.width = width;
  screen.height = height;
  screen.setAttribute('role', 'img');
  const ctx = screen.getContext('2d');
  const land = document.createElement('canvas');
  land.width = 196;
  land.height = 153;
  const chartContext = land.getContext('2d');
  const texture = new THREE.CanvasTexture(screen);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  // The panel is aligned to the original Rhino display across its glass layer.
  const material = new THREE.MeshBasicMaterial({map: texture, transparent: true, toneMapped: false});
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(.2076, .1216), material);
  mesh.position.set(-.00536605, .902458, .289139);
  mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, .09596477, .99538469),
    new THREE.Vector3(0, .99538469, -.09596477),
  ));
  mesh.visible = false;
  host.append(screen);
  const foilControl = document.createElement('button');
  foilControl.type = 'button';
  foilControl.className = 'display-foil-hit';
  foilControl.addEventListener('click', onFoil);
  host.append(foilControl);

  let state;
  let nextFrame = 0;
  let target;
  let chartCenter = {x: Infinity, z: Infinity};

  function project(x, z) {
    const scale = chart.w / chart.metres;
    // The boat faces +Z at zero bearing, with -X on its starboard side.
    return [chart.x + chart.w * .5 - (x - chartCenter.x) * scale,
      chart.y + chart.h * .5 - (z - chartCenter.z) * scale];
  }

  function drawCoast(x, z) {
    const spanZ = chart.metres * chart.h / chart.w;
    chartCenter = {x, z};
    const pixels = chartContext.createImageData(land.width, land.height);
    let i = 0;
    for (let row = 0; row < land.height; row++) {
      for (let col = 0; col < land.width; col++) {
        const h = shoreHeight(x + (.5 - col / land.width) * chart.metres, z + (.5 - row / land.height) * spanZ);
        const gray = h === null || h < -4 ? 239 : h < -.65 ? 226 : h < 0 ? 210 : h < 2 ? 193 : 157;
        pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = gray;
        pixels.data[i + 3] = 255;
        i += 4;
      }
    }
    chartContext.putImageData(pixels, 0, 0);
  }

  function paint() {
    if (!state) return;
    const {speed, heading, battery, position, rideHeight, foilProgress, foilRaised} = state;
    const course = degrees(-heading);
    const cardinal = directions[Math.round(course / 45) % 8];
    const percent = Math.round(battery);
    const kph = Math.round(speed * 3.6);
    const heightMetres = rideHeight.toFixed(2);
    ctx.clearRect(0, 0, width, height);
    roundRect(ctx, 0, 0, width, height, 20, '#ffffff');
    text(ctx, 'Navigation', 53, 83, 43, dark, 650);
    text(ctx, `${percent}%`, 814, 78, 32, dark, 650);
    roundRect(ctx, 897, 51, 72, 28, 7, '#dedede');
    roundRect(ctx, 902, 56, Math.max(0, 62 * battery * .01), 18, 4, dark);
    roundRect(ctx, 972, 58, 5, 14, 2, '#9f9f9f');
    ctx.fillStyle = '#e7e7e7';
    ctx.fillRect(53, 112, 919, 2);

    text(ctx, 'SPEED', 53, 181, 26, muted, 650);
    text(ctx, String(kph), 49, 303, 134, dark, 650);
    text(ctx, 'km/h', kph >= 10 ? 222 : 133, 298, 34, muted);
    text(ctx, 'HEADING', 53, 349, 25, muted, 650);
    text(ctx, `${cardinal}  ${String(course).padStart(3, '0')}°`, 53, 398, 39, dark, 650);
    text(ctx, 'RIDE HEIGHT', 251, 349, 25, muted, 650);
    text(ctx, `${heightMetres} m`, 251, 398, 39, dark, 650);
    roundRect(ctx, foil.x, foil.y, foil.w, foil.h, 14, '#f2f2f2');
    text(ctx, 'Rear foil', 76, 477, 32, dark, 650);
    text(ctx, `${Math.round(foilProgress * 100)}%`, 76, 518, 26, muted);
    roundRect(ctx, 260, 455, 140, 67, 10, dark);
    ctx.textAlign = 'center';
    text(ctx, foilRaised ? 'Lower' : 'Raise', 330, 499, 33, '#ffffff', 650);
    ctx.textAlign = 'left';

    roundRect(ctx, chart.x, chart.y, chart.w, chart.h, 15, sea);
    ctx.save();
    ctx.clip();
    ctx.drawImage(land, chart.x, chart.y, chart.w, chart.h);
    const [boatX, boatY] = project(position.x, position.z);
    ctx.strokeStyle = '#bdbdbd55';
    ctx.lineWidth = 2;
    for (let offset = 98; offset < chart.w; offset += 98) {
      ctx.beginPath();
      ctx.moveTo(chart.x + offset, chart.y);
      ctx.lineTo(chart.x + offset, chart.y + chart.h);
      ctx.stroke();
    }
    for (let offset = 96; offset < chart.h; offset += 96) {
      ctx.beginPath();
      ctx.moveTo(chart.x, chart.y + offset);
      ctx.lineTo(chart.x + chart.w, chart.y + offset);
      ctx.stroke();
    }
    if (target) {
      const [targetX, targetY] = project(target.x, target.z);
      ctx.strokeStyle = '#303030';
      ctx.lineWidth = 4;
      ctx.setLineDash([11, 10]);
      ctx.beginPath();
      ctx.moveTo(boatX, boatY);
      ctx.lineTo(targetX, targetY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(targetX, targetY, 10, 0, 2 * Math.PI);
      ctx.stroke();
    }
    ctx.translate(boatX, boatY);
    ctx.rotate(-heading);
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(0, -23);
    ctx.lineTo(14, 15);
    ctx.lineTo(0, 8);
    ctx.lineTo(-14, 15);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    roundRect(ctx, chart.x + 13, chart.y + 13, 43, 41, 7, '#ffffff');
    text(ctx, 'N', chart.x + 25, chart.y + 42, 26, dark, 650);
    const distance = target && Math.round(Math.hypot(target.x - position.x, target.z - position.z));
    text(ctx, target ? `WAYPOINT  ${distance} m` : 'CHART  ·  SET WAYPOINT', chart.x, 575, 25, muted, 650);
    const foilLabel = foilRaised ? 'Lower rear foil' : 'Raise rear foil';
    if (foilControl.textContent !== foilLabel) {
      foilControl.textContent = foilLabel;
      foilControl.setAttribute('aria-pressed', String(foilRaised));
    }
    screen.setAttribute('aria-label', `Speed ${kph} km/h, heading ${cardinal} ${course} degrees, ride height ${heightMetres} meters, battery ${percent}%, rear foil ${Math.round(foilProgress * 100)}%`);
    texture.needsUpdate = true;
  }

  function tap(x, y) {
    if (contains(foil, x, y)) {
      onFoil();
      return true;
    }
    if (!state || !contains(chart, x, y)) return false;
    const scale = chart.metres / chart.w;
    const worldX = chartCenter.x - (x - chart.x - chart.w * .5) * scale;
    const worldZ = chartCenter.z - (y - chart.y - chart.h * .5) * scale;
    if ((shoreHeight(worldX, worldZ) ?? -10) >= -.4) return false;
    target = {x: worldX, z: worldZ};
    paint();
    return true;
  }

  screen.addEventListener('click', event => {
    const rect = screen.getBoundingClientRect();
    tap((event.clientX - rect.left) * width / rect.width, (event.clientY - rect.top) * height / rect.height);
  });

  return {
    mesh,
    update(seconds, telemetry) {
      state = telemetry;
      if (seconds < nextFrame) return;
      nextFrame = seconds + .08;
      const {x, z} = telemetry.position;
      if (Math.hypot(x - chartCenter.x, z - chartCenter.z) > 12) drawCoast(x, z);
      paint();
    },
    terrainChanged() { chartCenter = {x: Infinity, z: Infinity}; },
    tapUV(uv) { return tap(uv.x * width, (1 - uv.y) * height); },
  };
}
