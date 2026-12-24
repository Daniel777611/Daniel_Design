import * as T from 'three';

// The immersive renderer uses the headset's projection matrices, not the
// single-eye 50 mm camera or the desktop screen-space reflection buffers.
export function immersiveKitchen({
  renderer,
  scene,
  kitchen,
  button,
  say,
  stations,
  go,
  getDescription,
  toggleDescription,
  rackVisible,
  changeLoad,
  activate,
  getAction,
  restore,
  inside,
  hitFeature,
  interact,
  clearRoute,
}) {
  const xr = renderer.xr;
  const rig = new T.Group(),
    eyes = new T.PerspectiveCamera(60, 1, 0.035, 36);
  rig.add(eyes);
  const panels = new T.Group();
  rig.add(panels);
  const ray = new T.Raycaster(),
    forward = new T.Vector3(),
    head = new T.Vector3();
  const controllers = [],
    buttons = [];
  const desktopFinish = kitchen.floor.material;
  const vrFinish = desktopFinish.clone();
  let active = false,
    targetPose = null,
    lastLabel = '',
    session;
  // WebXR has no CSS backdrop. Sample the view behind the controls into
  // one tiny, shared texture when they move. No per-eye blur or readback.
  const frost = new T.WebGLRenderTarget(64, 20, { depthBuffer: true });
  const lens = new T.PerspectiveCamera(18, 64 / 20, 0.03, 36);
  let refresh = false;
  function captureBackdrop() {
    eyes.getWorldPosition(lens.position);
    panels.getWorldQuaternion(lens.quaternion);
    const old = renderer.getRenderTarget();
    const wasEnabled = xr.enabled;
    try {
      rig.visible = false;
      xr.enabled = false;
      renderer.setRenderTarget(frost);
      renderer.render(scene, lens);
    } finally {
      renderer.setRenderTarget(old);
      xr.enabled = wasEnabled;
      rig.visible = true;
    }
    refresh = false;
  }
  function glassButton(x, y, width, label, select) {
    const c = document.createElement('canvas');
    c.width = Math.round(width * 1200);
    c.height = 130;
    const ctx = c.getContext('2d'),
      tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    const face = new T.Mesh(
      new T.PlaneGeometry(width, 0.108),
      new T.ShaderMaterial({
        uniforms: {
          ink: { value: tex },
          backdrop: { value: frost.texture },
          bounds: { value: new T.Vector3(x, y, width) },
        },
        vertexShader: `
          varying vec2 surface;
          void main(){
            surface=uv;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          }
        `,
        fragmentShader: `
          uniform sampler2D ink;
          uniform sampler2D backdrop;
          uniform vec3 bounds;
          varying vec2 surface;
          void main(){
            vec4 label=texture2D(ink,surface);
            if(label.a<.01) discard;
            vec2 at=.5+(bounds.xy+(surface-.5)*vec2(bounds.z,.108))/vec2(1.47,.458);
            vec2 dx=vec2(.032,0.), dy=vec2(0.,.096);
            vec3 light=(4.*texture2D(backdrop,at).rgb+texture2D(backdrop,at+dx).rgb+
              texture2D(backdrop,at-dx).rgb+texture2D(backdrop,at+dy).rgb+texture2D(backdrop,at-dy).rgb)*.125;
            float value=dot(light,vec3(.21,.72,.07));
            vec3 color=vec3(.135+.75*value/(.54+value));
            gl_FragColor=vec4(mix(color,label.rgb,label.a),smoothstep(.01,.074,label.a));
            #include <colorspace_fragment>
          }
        `,
        transparent: true,
        toneMapped: false,
        depthWrite: false,
        depthTest: false,
      }),
    );
    face.renderOrder = 100;
    face.position.set(x, y, 0);
    panels.add(face);
    face.userData.draw = (text, lit = false) => {
      const W = c.width,
        H = c.height;
      ctx.clearRect(0, 0, W, H);
      ctx.beginPath();
      ctx.roundRect(4, 4, W - 8, H - 8, H / 2);
      const tint = ctx.createLinearGradient(0, 0, 0, H);
      tint.addColorStop(0, lit ? '#ffffff9a' : '#ffffff52');
      tint.addColorStop(0.38, lit ? '#ffffff66' : '#ffffff17');
      tint.addColorStop(1, lit ? '#ffffff60' : '#ffffff1e');
      ctx.fillStyle = tint;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ffffffbb';
      ctx.stroke();
      ctx.fillStyle = '#131313';
      ctx.font = '600 41px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (text.length > 42) {
        const split = text.lastIndexOf(' ', Math.ceil(text.length / 2));
        ctx.font = '500 35px Arial';
        ctx.fillText(text.slice(0, split), W / 2, H / 2 - 22, W - 145);
        ctx.fillText(text.slice(split + 1), W / 2, H / 2 + 22, W - 145);
        ctx.fillText('×', W - 56, H / 2);
      } else ctx.fillText(text, W / 2, H / 2, W - 25);
      tex.needsUpdate = true;
    };
    face.userData.draw(label);
    face.userData.select = select;
    buttons.push(face);
    return face;
  }
  const primary = glassButton(0, 0.135, 0.54, 'Go to stock', activate);
  // Share the island destinations with the flat screen and center the row including Exit.
  const destinations = Array.from(document.querySelectorAll('nav [data-station]'));
  const offset = (i) => (i - destinations.length / 2) * 0.201;
  const shortcuts = destinations.map((button, i) => {
    const key = button.dataset.station;
    const label = button.textContent.trim();
    return { key, label, face: glassButton(offset(i), 0, 0.191, label, () => go(key)) };
  });
  glassButton(offset(destinations.length), 0, 0.191, 'Exit VR', () => session?.end());
  const note = glassButton(0, 0.27, 1.05, '', toggleDescription);
  const reveal = glassButton(0, 0.27, 0.43, 'Show description', toggleDescription);
  note.visible = reveal.visible = false;
  const removeBowl = glassButton(-0.45, 0.135, 0.32, 'Remove bowl', () => changeLoad(-1));
  const addBowl = glassButton(0.45, 0.135, 0.32, 'Add bowl', () => changeLoad(1));
  removeBowl.visible = addBowl.visible = false;
  let lastDescription;
  const endPoint = new T.Mesh(
    new T.RingGeometry(0.055, 0.068, 36),
    new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide }),
  );
  endPoint.rotation.x = -Math.PI / 2;
  endPoint.visible = false;
  rig.add(endPoint);
  function aim(controller) {
    ray.setFromXRController(controller);
    ray.far = 12;
    const control = ray.intersectObjects(buttons, false).find((h) => h.object.visible);
    if (control) return { distance: control.distance, select: control.object.userData.select };
    const feature = hitFeature(ray, ray.ray.origin.z);
    if (feature)
      return {
        select: () => {
          clearRoute();
          interact(feature);
        },
        distance: ray.intersectObjects(kitchen.pickables, true)[0]?.distance,
      };
    const hit = ray.intersectObject(kitchen.floor)[0];
    if (!hit || inside(hit.point.x, hit.point.z)) return;
    if (ray.intersectObject(kitchen.island, true).some((h) => h.distance < hit.distance - 0.04)) return;
    return {
      point: hit.point,
      distance: hit.distance,
      select: () => {
        clearRoute();
        eyes.getWorldPosition(head);
        rig.position.x += hit.point.x - head.x;
        rig.position.z += hit.point.z - head.z;
        placeControls();
      },
    };
  }
  function placeControls() {
    eyes.getWorldPosition(head);
    eyes.getWorldDirection(forward);
    const yaw = Math.atan2(-forward.x, -forward.z);
    const center = head
      .clone()
      .add(new T.Vector3(0, -0.675, -1.28).applyAxisAngle(new T.Vector3(0, 1, 0), yaw));
    panels.position.copy(rig.worldToLocal(center));
    refresh = true;
    panels.rotation.set(-0.44, yaw - rig.rotation.y, 0, 'YXZ');
    rig.updateMatrixWorld(true);
  }
  function connect() {
    for (let i = 0; i < 2; i++) {
      const controller = xr.getController(i);
      const laser = new T.Line(
        new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(0, 0, -1)]),
        new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.78, depthTest: false }),
      );
      laser.renderOrder = 101;
      controller.add(laser);
      rig.add(controller);
      controller.addEventListener('select', () => {
        if (active) aim(controller)?.select();
      });
      controller.addEventListener('squeeze', () => {
        if (active) placeControls();
      });
      controllers.push({ controller, laser });
    }
  }
  function visit(key) {
    const station = stations[key];
    targetPose = station
      ? { x: station.position.x, z: station.position.z, look: station.look }
      : { x: -2.46, z: -3.25, look: new T.Vector3(0, 1, 0) };
    for (const shortcut of shortcuts) shortcut.face.userData.draw(shortcut.label, shortcut.key === key);
  }
  function draw(frame) {
    if (targetPose) {
      const pose = frame.getViewerPose(xr.getReferenceSpace());
      if (pose) {
        const { position: p, orientation: q } = pose.transform;
        forward.set(0, 0, -1).applyQuaternion(q);
        const { x, z, look } = targetPose;
        rig.rotation.y = Math.atan2(x - look.x, z - look.z) - Math.atan2(-forward.x, -forward.z);
        const offset = new T.Vector3(p.x, 0, p.z).applyQuaternion(rig.quaternion);
        rig.position.set(x - offset.x, 0, z - offset.z);
        eyes.position.copy(p);
        eyes.quaternion.copy(q);
        rig.updateMatrixWorld(true);
        placeControls();
        targetPose = null;
      }
    }
    const label = getAction();
    const canLoad = rackVisible() && kitchen.rackReady;
    removeBowl.visible = canLoad && kitchen.rack.count > 0;
    addBowl.visible = canLoad && kitchen.rack.count < 2;
    const description = getDescription();
    if (description !== lastDescription) {
      note.visible = !!description;
      reveal.visible = description === '';
      if (description) note.userData.draw(description);
      lastDescription = description;
    }
    if (label !== lastLabel) {
      primary.visible = !!label;
      primary.userData.draw(label, true);
      lastLabel = label;
    }
    endPoint.visible = false;
    for (const { controller, laser } of controllers) {
      if (!controller.visible) continue;
      const hit = aim(controller);
      laser.scale.z = hit?.distance || 0.87;
      if (hit?.point) {
        endPoint.visible = true;
        endPoint.position.copy(rig.worldToLocal(hit.point.clone()));
        endPoint.position.y = 0.008;
      }
    }
    if (refresh) captureBackdrop();
    renderer.render(scene, eyes);
  }
  function leave() {
    active = false;
    session = null;
    scene.remove(rig);
    kitchen.floor.material = desktopFinish;
    xr.enabled = false;
    button.disabled = false;
    restore();
  }
  async function check() {
    if (!navigator.xr || !window.isSecureContext) return;
    try {
      button.hidden = !(await navigator.xr.isSessionSupported('immersive-vr'));
    } catch {
      button.hidden = true;
    }
    document.getElementById('vr-help').hidden = button.hidden;
  }
  check();
  navigator.xr?.addEventListener('devicechange', check);
  xr.addEventListener('sessionend', leave);
  button.onclick = async () => {
    if (active || button.disabled) return;
    button.disabled = true;
    try {
      session = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'] });
      if (!controllers.length) connect();
      xr.enabled = true;
      xr.setReferenceSpaceType('local-floor');
      xr.setFramebufferScaleFactor(0.9);
      await xr.setSession(session);
      scene.add(rig);
      kitchen.floor.material = vrFinish;
      clearRoute();
      active = true;
      visit();
    } catch (error) {
      if (session) await session.end().catch(() => {});
      if (!xr.isPresenting) leave();
      say('VR did not start. Check headset permissions or continue here.');
    }
  };
  return {
    draw,
    visit,
    get active() {
      return active;
    },
    get z() {
      return rig.position.z;
    },
  };
}
