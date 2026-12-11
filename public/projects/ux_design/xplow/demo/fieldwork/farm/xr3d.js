import * as THREE from 'three';

/**
 * WebXR adapter for the locally vendored Three r180 renderer.
 *
 * Call update(dt) from renderer.setAnimationLoop, before renderer.render. Suspend
 * desktop camera movement while isPresenting. The rig origin is at the user's
 * feet, with its -Z axis pointing forward. onEnter receives {rig, session}.
 * onExit receives the final world {position, quaternion} after restoring the
 * camera's original parent and projection. Keep the rig at unit scale.
 *
 * getTargets returns [{mesh, hit(uv)}]. UVs pass through unchanged because the
 * device hit functions already convert their Y coordinate. onAction receives
 * (action, value), including the optional face-button actions below.
 *
 * If supplied, onMove({forward, strafe, dt, delta, rig}) owns all translation.
 * delta is a world-space Vector3 in metres. This callback runs every XR frame,
 * including at rest, so it can also follow the tractor. Otherwise the adapter
 * walks, checking canMove(x,z) and floorHeight(x,z). Right stick snap-turns 30°
 * around the tracked head. Both stick inputs use the xr-standard mapping.
 *
 * ready resolves to a support boolean. enter/exit/dispose return promises.
 * onStatus(text, {state}) is optional. No headset session starts automatically.
 */
export function setupFarmXR({
  renderer,
  scene,
  camera,
  button = document.getElementById('enter-vr'),
  statusElement = null,
  getTargets = () => [],
  onAction = () => {},
  onMove = null,
  onEnter = () => {},
  onExit = () => {},
  onStatus = () => {},
  floorHeight = () => 0,
  canMove = () => true,
  allowSnapTurn = () => true,
  eyeHeight = 1.65,
  moveSpeed = 1.6,
  snapAngle = Math.PI / 6,
  maxDistance = 6,
  buttonActions = {
    right: {4: 'mount', 5: 'close-device'},
    left: {4: 'tablet', 5: 'focus'}
  }
}) {
  const xr = renderer.xr;
  const previousEnabled = xr.enabled;
  const rig = new THREE.Group();
  rig.name = 'Farm XR stage';
  scene.add(rig);
  xr.enabled = true;

  const raycaster = new THREE.Raycaster();
  raycaster.far = maxDistance;
  const rotation = new THREE.Matrix4();
  const headPosition = new THREE.Vector3();
  const headBeforeTurn = new THREE.Vector3();
  const forwardDirection = new THREE.Vector3();
  const rightDirection = new THREE.Vector3();
  const delta = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const yawEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const rayGeometry = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(), new THREE.Vector3(0, 0, -1)
  ]);
  const dotGeometry = new THREE.SphereGeometry(.006, 8, 6);
  const handleGeometry = new THREE.CylinderGeometry(.018, .022, .11, 8);
  const handleMaterial = new THREE.MeshBasicMaterial({color: 0x626a65});
  let ownsStatus = false;
  if (!statusElement && button) {
    statusElement = document.createElement('small');
    statusElement.id = 'vr-support-help';
    statusElement.className = 'vr-support-note';
    statusElement.setAttribute('role', 'status');
    button.insertAdjacentElement('afterend', statusElement);
    button.setAttribute('aria-describedby', statusElement.id);
    ownsStatus = true;
  }

  let supported = false;
  let presenting = false;
  let pending = false;
  let disposed = false;
  let disposing = false;
  let startup = null;
  let disposal = null;
  let session = null;
  let desktop = null;
  let snapHeld = false;
  let supportCheck = 0;
  const controllers = [];

  function status(state, text) {
    if (disposed) return;
    if (button) {
      button.disabled = pending || (!supported && !presenting);
      button.textContent = presenting ? '退出 VR' : '进入 VR';
      button.title = text;
      button.dataset.xrState = state;
    }
    if (statusElement) {
      statusElement.textContent = text;
      statusElement.hidden = state === 'ready' || state === 'presenting';
    }
    onStatus(text, {state});
  }

  async function checkSupport() {
    const check = ++supportCheck;
    supported = false;
    if (!globalThis.isSecureContext) {
      status('unsupported', 'VR 需要 HTTPS 或本机 localhost 访问。');
      return false;
    }
    if (!navigator.xr) {
      status('unsupported', '此浏览器没有 WebXR。请用 Quest 浏览器打开 HTTPS 地址。');
      return false;
    }
    status('checking', '正在检测沉浸式 VR 支持…');
    try {
      const result = await navigator.xr.isSessionSupported('immersive-vr');
      if (disposed || check !== supportCheck) return false;
      supported = result;
      status(result ? 'ready' : 'unsupported', result
        ? '左摇杆移动，右摇杆转向。扳机点屏幕；A 上下车，X 平板，B 返回，Y 车载屏。'
        : '未检测到可用的 VR 头显。请在 Quest 浏览器中打开，或连接 PC VR。');
      return result;
    } catch {
      if (disposed || check !== supportCheck) return false;
      status('unsupported', '无法检测 VR。请检查浏览器权限和头显连接。');
      return false;
    }
  }

  function visible(mesh) {
    for (let object = mesh; object; object = object.parent) {
      if (!object.visible) return false;
    }
    return true;
  }

  function intersect(control) {
    if (!control.source || !control.pointer.visible) return null;
    control.pointer.updateWorldMatrix(true, false);
    rotation.extractRotation(control.pointer.matrixWorld);
    raycaster.ray.origin.setFromMatrixPosition(control.pointer.matrixWorld);
    raycaster.ray.direction.set(0, 0, -1).applyMatrix4(rotation).normalize();
    let nearest = null;
    for (const target of getTargets() ?? []) {
      if (!target.mesh || !visible(target.mesh)) continue;
      target.mesh.updateWorldMatrix(true, false);
      const collision = raycaster.intersectObject(target.mesh, false)[0];
      if (collision?.uv && (!nearest || collision.distance < nearest.distance)) {
        nearest = {...collision, target};
      }
    }
    if (!nearest) return null;
    return {...nearest, action: nearest.target.hit(nearest.uv)};
  }

  function activate(control) {
    if (!presenting || (session?.visibilityState && session.visibilityState !== 'visible')) return;
    const hit = intersect(control);
    if (!hit?.action?.action) return;
    onAction(hit.action.action, hit.action.value);
    control.drag = hit.action.continuous ? {
      mesh: hit.target.mesh,
      action: hit.action.action,
      field: hit.action.value?.field,
      amount: hit.action.value?.amount
    } : null;
  }

  for (let index = 0; index < 2; index++) {
    const pointer = xr.getController(index);
    const material = new THREE.LineBasicMaterial({color: 0xa9beb1});
    const line = new THREE.Line(rayGeometry, material);
    line.scale.z = maxDistance;
    const dot = new THREE.Mesh(dotGeometry, new THREE.MeshBasicMaterial({color: 0x7be4a3}));
    dot.visible = false;
    const handle = new THREE.Mesh(handleGeometry, handleMaterial);
    handle.rotation.x = Math.PI / 2;
    handle.position.z = .04;
    pointer.add(line, handle);
    pointer.visible = false;
    rig.add(pointer);
    scene.add(dot);
    const control = {pointer, line, dot, handle, material, source: null, drag: null, pressed: []};
    control.connected = event => {
      control.source = event.data;
      control.pressed = event.data.gamepad?.buttons.map(item => item.pressed) ?? [];
    };
    control.disconnected = () => {
      control.source = null;
      control.drag = null;
      pointer.visible = false;
      dot.visible = false;
    };
    control.selectstart = () => activate(control);
    control.selectend = () => { control.drag = null; };
    pointer.addEventListener('connected', control.connected);
    pointer.addEventListener('disconnected', control.disconnected);
    pointer.addEventListener('selectstart', control.selectstart);
    pointer.addEventListener('selectend', control.selectend);
    controllers.push(control);
  }

  function sessionStarted() {
    session = xr.getSession();
    desktop = {
      parent: camera.parent,
      position: camera.getWorldPosition(new THREE.Vector3()),
      quaternion: camera.getWorldQuaternion(new THREE.Quaternion()),
      scale: camera.scale.clone(),
      fov: camera.fov,
      zoom: camera.zoom,
      aspect: camera.aspect,
      near: camera.near,
      far: camera.far
    };
    yawEuler.setFromQuaternion(desktop.quaternion, 'YXZ');
    rig.position.copy(desktop.position);
    rig.position.y -= eyeHeight;
    rig.rotation.set(0, yawEuler.y, 0);
    rig.add(camera);
    camera.position.set(0, 0, 0);
    camera.quaternion.identity();
    camera.scale.set(1, 1, 1);
    presenting = true;
    snapHeld = false;
    pending = false;
    status('presenting', 'VR 已启动。左摇杆移动，右摇杆分段转向，扳机操作屏幕。');
    if (!disposing) onEnter({rig, session});
  }

  function sessionEnded() {
    if (!presenting) return;
    presenting = false;
    session = null;
    pending = false;
    const position = camera.getWorldPosition(new THREE.Vector3());
    const quaternion = camera.getWorldQuaternion(new THREE.Quaternion());
    const originalParent = desktop.parent ?? scene;
    originalParent.attach(camera);
    camera.scale.copy(desktop.scale);
    for (const key of ['fov', 'zoom', 'aspect', 'near', 'far']) camera[key] = desktop[key];
    camera.updateProjectionMatrix();
    for (const control of controllers) {
      control.source = null;
      control.drag = null;
      control.pointer.visible = false;
      control.dot.visible = false;
    }
    desktop = null;
    status('ready', 'VR 已退出。可以再次进入。');
    onExit({position, quaternion, rig});
  }

  function enter() {
    if (disposed || disposing || pending || presenting || !supported) return Promise.resolve(false);
    pending = true;
    status('starting', '请在头显中允许进入沉浸式 VR。');
    startup = startSession();
    return startup;
  }

  async function startSession() {
    let requested = null;
    try {
      requested = await navigator.xr.requestSession('immersive-vr', {requiredFeatures: ['local-floor']});
      if (disposed || disposing) {
        await requested.end();
        return false;
      }
      xr.setReferenceSpaceType('local-floor');
      await xr.setSession(requested);
      if (disposing) {
        await requested.end();
        return false;
      }
      return true;
    } catch (error) {
      if (requested) await requested.end().catch(() => {});
      pending = false;
      const text = error.name === 'NotAllowedError' || error.name === 'SecurityError'
        ? 'VR 权限未获允许。请在头显中确认后重试。'
        : error.name === 'NotSupportedError'
          ? '此设备无法启动带地面定位的 VR 会话。'
          : 'VR 启动失败。请检查头显连接并重试。';
      status('error', text);
      console.warn('Farm WebXR session could not start.', error);
      return false;
    }
  }

  async function exit() {
    const current = xr.getSession();
    if (!current) return true;
    try {
      await current.end();
      return true;
    } catch (error) {
      status('error', '无法退出 VR，请使用头显系统菜单。');
      console.warn('Farm WebXR session could not end.', error);
      return false;
    }
  }

  function sticks(control) {
    const axes = control?.source?.gamepad?.axes ?? [];
    const offset = axes.length >= 4 ? 2 : 0;
    return {x: axes[offset] ?? 0, y: axes[offset + 1] ?? 0};
  }

  function pollButtons(control) {
    const source = control.source;
    const buttons = source.gamepad?.buttons ?? [];
    const actions = buttonActions[source.handedness] ?? {};
    for (const [index, action] of Object.entries(actions)) {
      const pressed = buttons[index]?.pressed ?? false;
      if (pressed && !control.pressed[index]) onAction(action);
      control.pressed[index] = pressed;
    }
  }

  function move(dt) {
    const left = controllers.find(control => control.source?.handedness === 'left');
    const right = controllers.find(control => control.source?.handedness === 'right');
    const leftStick = sticks(left);
    const rightStick = sticks(right);
    if (Math.abs(rightStick.x) < .25) snapHeld = false;
    if (allowSnapTurn() && !snapHeld && Math.abs(rightStick.x) > .65) {
      camera.getWorldPosition(headBeforeTurn);
      rig.rotation.y -= Math.sign(rightStick.x) * snapAngle;
      rig.updateWorldMatrix(true, true);
      camera.getWorldPosition(headPosition);
      rig.position.x += headBeforeTurn.x - headPosition.x;
      rig.position.z += headBeforeTurn.z - headPosition.z;
      snapHeld = true;
    }
    const forward = Math.abs(leftStick.y) > .18 ? -leftStick.y : 0;
    const strafe = Math.abs(leftStick.x) > .18 ? leftStick.x : 0;
    camera.getWorldDirection(forwardDirection);
    forwardDirection.y = 0;
    if (forwardDirection.lengthSq() < .001) forwardDirection.set(0, 0, -1).applyQuaternion(rig.quaternion);
    forwardDirection.normalize();
    rightDirection.crossVectors(forwardDirection, up);
    delta.copy(forwardDirection).multiplyScalar(forward).addScaledVector(rightDirection, strafe);
    if (delta.lengthSq() > 1) delta.normalize();
    delta.multiplyScalar(moveSpeed * dt);
    if (onMove) {
      onMove({forward, strafe, dt, delta, rig});
    } else if (forward || strafe) {
      const x = rig.position.x + delta.x;
      const z = rig.position.z + delta.z;
      if (canMove(x, z)) {
        rig.position.set(x, floorHeight(x, z), z);
      }
    }
  }

  function update(dt) {
    if (!presenting || disposed) return;
    if (session.visibilityState && session.visibilityState !== 'visible') {
      for (const control of controllers) {
        control.drag = null;
        control.dot.visible = false;
        control.pointer.visible = false;
        control.pressed = control.source?.gamepad?.buttons.map(item => item.pressed) ?? [];
      }
      return;
    }
    rig.updateWorldMatrix(true, true);
    xr.updateCamera(camera);
    move(Math.min(Math.max(Number(dt) || 0, 0), .05));
    rig.updateWorldMatrix(true, true);
    xr.updateCamera(camera);
    for (const control of controllers) {
      control.pointer.visible = control.source?.targetRayMode === 'tracked-pointer';
      control.dot.visible = false;
      if (!control.pointer.visible) continue;
      pollButtons(control);
      const hit = intersect(control);
      control.line.scale.z = hit?.distance ?? maxDistance;
      control.material.color.setHex(hit?.action ? 0x7be4a3 : 0xa9beb1);
      if (!hit) continue;
      control.dot.position.copy(hit.point);
      control.dot.visible = true;
      if (control.drag && hit.action?.continuous && hit.target.mesh === control.drag.mesh &&
          hit.action.action === control.drag.action && hit.action.value?.field === control.drag.field &&
          hit.action.value?.amount !== control.drag.amount) {
        control.drag.amount = hit.action.value?.amount;
        onAction(hit.action.action, hit.action.value);
      }
    }
  }

  const click = () => { void (presenting ? exit() : enter()); };
  button?.addEventListener('click', click);
  xr.addEventListener('sessionstart', sessionStarted);
  xr.addEventListener('sessionend', sessionEnded);
  const deviceChanged = () => { if (!presenting && !pending) void checkSupport(); };
  navigator.xr?.addEventListener('devicechange', deviceChanged);
  const ready = checkSupport();

  function dispose() {
    if (disposal) return disposal;
    disposing = true;
    disposal = release();
    return disposal;
  }

  async function release() {
    if (startup) await startup;
    if (!await exit()) {
      disposing = false;
      disposal = null;
      return false;
    }
    disposed = true;
    button?.removeEventListener('click', click);
    xr.removeEventListener('sessionstart', sessionStarted);
    xr.removeEventListener('sessionend', sessionEnded);
    navigator.xr?.removeEventListener('devicechange', deviceChanged);
    for (const control of controllers) {
      control.pointer.removeEventListener('connected', control.connected);
      control.pointer.removeEventListener('disconnected', control.disconnected);
      control.pointer.removeEventListener('selectstart', control.selectstart);
      control.pointer.removeEventListener('selectend', control.selectend);
      control.pointer.remove(control.line, control.handle);
      control.pointer.removeFromParent();
      control.dot.removeFromParent();
      control.material.dispose();
      control.dot.material.dispose();
    }
    rayGeometry.dispose();
    dotGeometry.dispose();
    handleGeometry.dispose();
    handleMaterial.dispose();
    rig.removeFromParent();
    xr.enabled = previousEnabled;
    if (ownsStatus) {
      statusElement.remove();
      button?.removeAttribute('aria-describedby');
    }
    if (button) {
      button.disabled = true;
      button.textContent = '进入 VR';
    }
    return true;
  }

  return {rig, ready, update, enter, exit, dispose, get isPresenting() { return presenting; }};
}
