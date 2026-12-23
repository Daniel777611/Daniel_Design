import * as THREE from 'three';

const steeringMeshes = new Set([
  9077, 9101, 9112, 9119, 9126, 9133, 9150, 9167, 9180,
  9193, 9228, 9263, 9361, 9396, 9431,
]);
const steeringPivot = new THREE.Vector3(-.00536605, .82551635, .317325145);
const steeringAxis = new THREE.Vector3(0, .99093067, -.13437414).normalize();
const maxSteering = THREE.MathUtils.degToRad(13);
const seatHips = new THREE.Vector3(.0047, .777, -.349);
const pitchAxis = new THREE.Vector3(1, 0, 0);
const rollAxis = new THREE.Vector3(0, 0, 1);
const gripRadius = .02778;
const fingers = ['index', 'middle', 'ring', 'pinky', 'thumb'];

// The source mast assembly is bow +Z and up +Y. The side names are the
// seated operator's anatomical sides, with left on +X.
const sides = [
  {
    side: 'l', sign: 1,
    grip: new THREE.Vector3(.28615, .86162, .29270),
    shoulder: new THREE.Vector3(.16396, 1.20828, -.26161),
    elbow: new THREE.Vector3(.29541, 1.08162, -.08430),
    wrist: new THREE.Vector3(.29936, .97670, .19158),
    knee: new THREE.Vector3(.28545, .71713, -.00738),
    ankle: new THREE.Vector3(.306, .3536, .193),
    rigidMeshes: [12895, 13175, 13118],
  },
  {
    side: 'r', sign: -1,
    grip: new THREE.Vector3(-.29689, .86162, .29270),
    shoulder: new THREE.Vector3(-.15324, 1.21330, -.26464),
    elbow: new THREE.Vector3(-.22044, 1.04973, -.07669),
    wrist: new THREE.Vector3(-.25989, .97271, .19678),
    knee: new THREE.Vector3(-.28483, .68200, -.01755),
    ankle: new THREE.Vector3(-.312, .3536, .200),
    rigidMeshes: [12972, 13253, 13196],
  },
];

function rotatePoint(output, point, rotation, pivot) {
  return output.copy(point).sub(pivot).applyQuaternion(rotation).add(pivot);
}

function steeringAngle(angle = 0) {
  return Number.isFinite(angle) ? THREE.MathUtils.clamp(angle, -maxSteering, maxSteering) : 0;
}

export function createWaydooSteering(model) {
  const parts = [];
  model.traverse(node => {
    if (node.isMesh && steeringMeshes.has(node.userData.sourceGeometryId)) parts.push(node);
  });
  if (parts.length !== steeringMeshes.size) throw new Error('Waydoo original steering parts are incomplete.');

  const pivot = new THREE.Group();
  pivot.name = 'Waydoo steering shaft';
  pivot.position.copy(steeringPivot);
  model.add(pivot);
  for (const part of parts) pivot.attach(part);

  const gripTargets = sides.map(({grip}) => grip.clone());
  return {
    gripTargets,
    setAngle(angle) {
      const clampedAngle = steeringAngle(angle);
      pivot.quaternion.setFromAxisAngle(steeringAxis, clampedAngle);
      for (const [index, {grip}] of sides.entries()) {
        rotatePoint(gripTargets[index], grip, pivot.quaternion, steeringPivot);
      }
      return clampedAngle;
    },
  };
}

function twoBoneJoint(joint, tip, start, hintedJoint, target, lengths, direction, pole) {
  direction.subVectors(target, start);
  const distance = direction.length();
  if (distance < 1e-6) direction.set(0, 0, 1);
  else direction.multiplyScalar(1 / distance);

  const [upper, lower] = lengths;
  const reach = THREE.MathUtils.clamp(distance, Math.abs(upper - lower) + 1e-6, upper + lower - 1e-6);
  pole.subVectors(hintedJoint, start).addScaledVector(direction, -pole.dot(direction));
  if (pole.lengthSq() < 1e-12) {
    pole.set(0, Math.abs(direction.y) < .9 ? 1 : 0, Math.abs(direction.y) < .9 ? 0 : 1);
    pole.addScaledVector(direction, -pole.dot(direction));
  }
  pole.normalize();

  const along = (upper * upper - lower * lower + reach * reach) / (2 * reach);
  joint.copy(start).addScaledVector(direction, along)
    .addScaledVector(pole, Math.sqrt(Math.max(0, upper * upper - along * along)));
  tip.copy(start).addScaledVector(direction, reach);
}

function setWorldRotation(bone, orientation, parentRotation) {
  bone.parent.getWorldQuaternion(parentRotation).invert();
  bone.quaternion.copy(parentRotation.multiply(orientation)).normalize();
}

function skeletalChain(upper, lower, end, worldScale) {
  const upperRest = upper.quaternion.clone();
  const lowerRest = lower.quaternion.clone();
  const upperDirection = lower.position.clone().normalize();
  const lowerDirection = end.position.clone().normalize();
  const lengths = [lower.position.length() * worldScale, end.position.length() * worldScale];
  const start = new THREE.Vector3();
  const joint = new THREE.Vector3();
  const tip = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const pole = new THREE.Vector3();
  const restDirection = new THREE.Vector3();
  const worldRotation = new THREE.Quaternion();
  const adjustment = new THREE.Quaternion();
  const parentRotation = new THREE.Quaternion();

  function aim(bone, rest, boneDirection, from, to) {
    bone.quaternion.copy(rest);
    bone.getWorldQuaternion(worldRotation);
    restDirection.copy(boneDirection).applyQuaternion(worldRotation);
    direction.subVectors(to, from).normalize();
    adjustment.setFromUnitVectors(restDirection, direction).multiply(worldRotation);
    setWorldRotation(bone, adjustment, parentRotation);
  }

  return function solve(target, hint) {
    upper.getWorldPosition(start);
    twoBoneJoint(joint, tip, start, hint, target, lengths, direction, pole);
    aim(upper, upperRest, upperDirection, start, joint);
    aim(lower, lowerRest, lowerDirection, joint, tip);
  };
}

function wristFrame(bones, side) {
  const hand = bones.get(`hand_${side.side}`);
  // Manny's finger joints are under metacarpals. Measure the actual hand
  // coordinate frame through the hierarchy so the palm faces the grip.
  const knuckles = fingers.slice(0, 4).map(finger => {
    const bone = bones.get(`${finger}_01_${side.side}`);
    return hand.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
  });
  const knuckleCenter = knuckles.reduce((center, point) => center.add(point), new THREE.Vector3())
    .multiplyScalar(1 / knuckles.length);
  const across = knuckles[0].clone().sub(knuckles[3]);
  const forward = knuckleCenter.clone().normalize();
  across.addScaledVector(forward, -across.dot(forward)).normalize();
  const basis = new THREE.Matrix4().makeBasis(across, forward, across.clone().cross(forward));
  const localBasis = new THREE.Quaternion().setFromRotationMatrix(basis);
  const gripAcross = new THREE.Vector3(-side.sign, 0, 0);
  const gripForward = new THREE.Vector3(0, -.18, 1).normalize();
  basis.makeBasis(gripAcross, gripForward, gripAcross.clone().cross(gripForward));
  const rotation = new THREE.Quaternion().setFromRotationMatrix(basis).multiply(localBasis.invert());
  const contact = side.grip.clone().add(new THREE.Vector3(0, .042, .013));
  const wrist = contact.sub(knuckleCenter.applyQuaternion(rotation));
  return {hand, wrist, rotation};
}

function curlFingers(bones, side, craft, frame) {
  const local = new THREE.Vector3();
  const targetDirection = new THREE.Vector3();
  const restDirection = new THREE.Vector3();
  const worldRotation = new THREE.Quaternion();
  const adjustment = new THREE.Quaternion();
  const parentRotation = new THREE.Quaternion();

  for (const finger of fingers) {
    const bonesOfFinger = [1, 2, 3].map(joint => bones.get(`${finger}_0${joint}_${side.side}`));
    const thumb = finger === 'thumb';
    for (const [index, bone] of bonesOfFinger.entries()) {
      const child = bonesOfFinger[index + 1];
      craft.worldToLocal(bone.getWorldPosition(local)).sub(side.grip);
      const distance = Math.hypot(local.y, local.z);
      if (distance < 1e-6) continue;
      const y = local.y / distance;
      const z = local.z / distance;
      const clearance = gripRadius + (thumb ? .0132 : .0095 - index * .001);
      const tangent = distance >= clearance ? clearance / distance : 1;
      const radial = -Math.sqrt(Math.max(0, 1 - tangent * tangent));
      const around = (thumb ? -1 : 1) * tangent;

      // Aim the phalanx along a tangent to the rubber cylinder enlarged
      // by the finger thickness. Its next joint follows its stock length,
      // and the next phalanx bends independently around the same grip.
      targetDirection.set(thumb ? -.09 * side.sign : 0, y * radial - z * around, z * radial + y * around)
        .normalize().applyQuaternion(frame);
      bone.getWorldQuaternion(worldRotation);
      if (child) restDirection.copy(child.position).normalize();
      else restDirection.set(Math.sign(bone.position.x), 0, 0);
      restDirection.applyQuaternion(worldRotation);
      adjustment.setFromUnitVectors(restDirection, targetDirection).multiply(worldRotation);
      setWorldRotation(bone, adjustment, parentRotation);
    }
  }
}

function skeletalRider(rider, craft, bones) {
  const pelvis = bones.get('pelvis');
  const head = bones.get('head');
  const rootScale = new THREE.Vector3();
  rider.position.set(0, 0, 0);
  rider.quaternion.identity();
  rider.updateWorldMatrix(true, true);
  rider.getWorldScale(rootScale);
  const inverseFrame = craft.getWorldQuaternion(new THREE.Quaternion()).invert();
  const hipsRest = craft.worldToLocal(pelvis.getWorldPosition(new THREE.Vector3()));
  const hipsRestRotation = inverseFrame.clone().multiply(pelvis.getWorldQuaternion(new THREE.Quaternion()));
  const headRest = inverseFrame.clone().multiply(head.getWorldQuaternion(new THREE.Quaternion()));
  const legs = sides.map(side => {
    const foot = bones.get(`foot_${side.side}`);
    const restRotation = inverseFrame.clone().multiply(foot.getWorldQuaternion(new THREE.Quaternion()));
    return {
      foot, restRotation, side,
      solve: skeletalChain(bones.get(`thigh_${side.side}`), bones.get(`calf_${side.side}`), foot, rootScale.x),
    };
  });
  const arms = sides.map(side => {
    const wrist = wristFrame(bones, side);
    const clavicle = bones.get(`clavicle_${side.side}`);
    return {
      ...wrist, side,
      clavicle,
      clavicleRest: clavicle.quaternion.clone(),
      solve: skeletalChain(
        bones.get(`upperarm_${side.side}`), bones.get(`lowerarm_${side.side}`), wrist.hand, rootScale.x,
      ),
    };
  });
  const frame = new THREE.Quaternion();
  const steering = new THREE.Quaternion();
  const torso = new THREE.Quaternion();
  const pitch = new THREE.Quaternion();
  const rotation = new THREE.Quaternion();
  const parentRotation = new THREE.Quaternion();
  const shoulderRest = new THREE.Quaternion();
  const shoulderRotation = new THREE.Quaternion();
  const worldUp = new THREE.Vector3();
  const target = new THREE.Vector3();
  const hint = new THREE.Vector3();

  function update(angle, lean, speed = 0) {
    const lift = THREE.MathUtils.smoothstep(Math.max(0, speed), 1.0, 10.7);
    rider.position.copy(seatHips).sub(hipsRest);
    rider.position.y += .165 * lift;
    rider.position.z += .105 * lift;
    craft.getWorldQuaternion(frame);
    steering.setFromAxisAngle(steeringAxis, angle);
    torso.setFromAxisAngle(rollAxis, lean).multiply(pitch.setFromAxisAngle(pitchAxis, .48 + .14 * lift));
    rotation.copy(frame).multiply(torso).multiply(hipsRestRotation);
    setWorldRotation(pelvis, rotation, parentRotation);
    setWorldRotation(head, rotation.copy(frame).multiply(headRest), parentRotation);
    for (const {foot, restRotation, side, solve} of legs) {
      craft.localToWorld(target.copy(side.ankle));
      craft.localToWorld(hint.copy(side.knee));
      solve(target, hint);
      setWorldRotation(foot, rotation.copy(frame).multiply(restRotation), parentRotation);
    }
    worldUp.set(0, 1, 0).applyQuaternion(frame);
    for (const arm of arms) {
      // Move the shoulder girdle forward so the far grip stays in reach
      // through the full shaft turn without extending the stock arm bones.
      arm.clavicle.quaternion.copy(arm.clavicleRest);
      arm.clavicle.getWorldQuaternion(shoulderRest);
      shoulderRotation.setFromAxisAngle(worldUp, -.38 * arm.side.sign).multiply(shoulderRest);
      setWorldRotation(arm.clavicle, shoulderRotation, parentRotation);
      craft.localToWorld(rotatePoint(target, arm.wrist, steering, steeringPivot));
      craft.localToWorld(hint.copy(arm.side.elbow));
      arm.solve(target, hint);
      rotation.copy(frame).multiply(steering).multiply(arm.rotation);
      setWorldRotation(arm.hand, rotation, parentRotation);
    }
  }

  update(0, 0);
  for (const {side} of arms) curlFingers(bones, side, craft, frame);
  return update;
}

function segmentedRider(rider) {
  const meshes = new Map();
  rider.traverse(node => {
    if (node.isMesh) meshes.set(node.userData.sourceGeometryId, node);
  });
  const torsoParts = [12938, 13015].map(id => meshes.get(id));
  for (const id of [12880, 13028, 13062, 13105]) {
    const duplicate = meshes.get(id);
    if (duplicate) duplicate.visible = false;
  }
  const arms = sides.map(side => ({
    side,
    parts: side.rigidMeshes.map(id => meshes.get(id)),
    upper: new THREE.Vector3().subVectors(side.elbow, side.shoulder),
    lower: new THREE.Vector3().subVectors(side.wrist, side.elbow),
  }));
  const steering = new THREE.Quaternion();
  const torso = new THREE.Quaternion();
  const upperRotation = new THREE.Quaternion();
  const lowerRotation = new THREE.Quaternion();
  const shoulder = new THREE.Vector3();
  const elbowHint = new THREE.Vector3();
  const wrist = new THREE.Vector3();
  const elbow = new THREE.Vector3();
  const tip = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const pole = new THREE.Vector3();
  const before = new THREE.Vector3();
  const after = new THREE.Vector3();

  function move(part, rotation, restPivot, target) {
    if (!part) return;
    part.quaternion.copy(rotation);
    part.position.copy(restPivot).applyQuaternion(rotation).negate().add(target);
  }

  return function update(angle, lean) {
    steering.setFromAxisAngle(steeringAxis, angle);
    torso.setFromAxisAngle(rollAxis, lean);
    for (const part of torsoParts) move(part, torso, seatHips, seatHips);

    for (const {side, parts, upper, lower} of arms) {
      rotatePoint(shoulder, side.shoulder, torso, seatHips);
      rotatePoint(elbowHint, side.elbow, torso, seatHips);
      rotatePoint(wrist, side.wrist, steering, steeringPivot);
      twoBoneJoint(elbow, tip, shoulder, elbowHint, wrist, [upper.length(), lower.length()], direction, pole);

      before.copy(upper).applyQuaternion(torso).normalize();
      after.subVectors(elbow, shoulder).normalize();
      upperRotation.setFromUnitVectors(before, after).multiply(torso);
      before.copy(lower).applyQuaternion(upperRotation).normalize();
      after.subVectors(tip, elbow).normalize();
      lowerRotation.setFromUnitVectors(before, after).multiply(upperRotation);
      move(parts[0], upperRotation, side.shoulder, shoulder);
      move(parts[1], lowerRotation, side.elbow, elbow);
      move(parts[2], steering, side.wrist, wrist);
    }
  };
}

export function createWaydooRiderMotion(rider, craft = rider.parent) {
  const bones = new Map();
  rider.traverse(node => {
    if (node.isBone) bones.set(node.name, node);
  });
  const updateRider = bones.has('pelvis') ? skeletalRider(rider, craft, bones) : segmentedRider(rider);
  return {
    update({steeringAngle: angle = 0, lean = 0, speed = 0} = {}) {
      updateRider(steeringAngle(angle), THREE.MathUtils.clamp(lean, -.10, .10),
        Number.isFinite(speed) ? speed : 0);
    },
  };
}
