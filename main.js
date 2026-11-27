import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

AFRAME.registerComponent('room-interior-hdri', {
  init: function () {
    const scene = this.el;

    new HDRLoader().load(
      'assets/hotel_room_1k.hdr',
      (texture) => {
        texture.colorSpace = AFRAME.THREE.LinearSRGBColorSpace;
        texture.mapping = AFRAME.THREE.EquirectangularReflectionMapping;
        scene.object3D.background = null;
        scene.object3D.environment = texture;
        scene.object3D.environmentIntensity = 0.3;
      },
      undefined,
      (error) => console.error('No se pudo cargar el HDRI de la habitación:', error)
    );
  }
});

AFRAME.registerComponent('rotation-controller', {
  schema: {
    active: { default: false },
    speed: { default: 60 }
  },

  tick: function (_time, delta) {
    if (!this.data.active || !delta) return;

    const elapsed = Math.min(delta, 100) / 1000;
    this.el.object3D.rotateY((this.data.speed * elapsed * Math.PI) / 180);
  }
});

AFRAME.registerComponent('walk-to-target', {
  schema: {
    speed: { default: 0.65 },
    turnSpeed: { default: 7 },
    stopDistance: { default: 0.05 }
  },

  init: function () {
    this.target = null;
    this.direction = new AFRAME.THREE.Vector3();
    this.targetQuaternion = new AFRAME.THREE.Quaternion();
    this.upAxis = new AFRAME.THREE.Vector3(0, 1, 0);
  },

  walkTo: function (position) {
    if (!position) return;

    const currentPos = this.el.object3D.position;
    const dx = position.x - currentPos.x;
    const dz = position.z - currentPos.z;
    if (Math.hypot(dx, dz) <= this.data.stopDistance) {
      this.stop(true);
      return;
    }

    this.target = new AFRAME.THREE.Vector3(position.x, position.y, position.z);
    this.el.emit('walk-start', { target: this.target.clone() });
  },

  stop: function (arrived = false) {
    if (!this.target) return;

    this.target = null;
    this.el.emit(arrived ? 'walk-arrived' : 'walk-cancelled');
  },

  isWalking: function () {
    return this.target !== null;
  },

  tick: function (_time, delta) {
    if (!this.target || !delta) return;

    const dt = Math.min(delta, 100) / 1000;
    const pos = this.el.object3D.position;

    this.direction.set(this.target.x - pos.x, 0, this.target.z - pos.z);
    const horizontalDistance = this.direction.length();

    if (horizontalDistance <= this.data.stopDistance) {
      pos.set(this.target.x, this.target.y, this.target.z);
      this.el.emit('walk-step', { position: pos });
      this.stop(true);
      return;
    }

    const angle = Math.atan2(this.direction.x, this.direction.z);
    this.targetQuaternion.setFromAxisAngle(this.upAxis, angle);
    this.el.object3D.quaternion.rotateTowards(this.targetQuaternion, this.data.turnSpeed * dt);

    const step = Math.min(this.data.speed * dt, horizontalDistance);
    const ratio = step / horizontalDistance;
    pos.x += this.direction.x * ratio;
    pos.z += this.direction.z * ratio;
    pos.y += (this.target.y - pos.y) * ratio;

    this.el.emit('walk-step', { position: pos });
  }
});

AFRAME.registerComponent('look-at-camera', {
  schema: {
    enabled: { default: true },
    maxYaw: { default: 50 },
    maxPitch: { default: 22 },
    bodyTurnStart: { default: 55 },
    bodyTurnStop: { default: 15 },
    headSpeed: { default: 6.5 },
    bodyTurnSpeed: { default: 2.8 }
  },

  init: function () {
    this.headBone = null;
    this.neckBone = null;
    this.currentYaw = 0;
    this.currentPitch = 0;
    this.turningBody = false;

    this.camPos = new AFRAME.THREE.Vector3();
    this.modelPos = new AFRAME.THREE.Vector3();
    this.headPos = new AFRAME.THREE.Vector3();
    this.toCamWorld = new AFRAME.THREE.Vector3();
    this.toCamLocal = new AFRAME.THREE.Vector3();
    this.rootWorldQuat = new AFRAME.THREE.Quaternion();
    this.rootWorldQuatInv = new AFRAME.THREE.Quaternion();
    this.parentWorldQuat = new AFRAME.THREE.Quaternion();
    this.parentWorldQuatInv = new AFRAME.THREE.Quaternion();
    this.targetBodyQuat = new AFRAME.THREE.Quaternion();
    this.yawQuat = new AFRAME.THREE.Quaternion();
    this.pitchQuat = new AFRAME.THREE.Quaternion();
    this.deltaWorldQuat = new AFRAME.THREE.Quaternion();
    this.localDeltaQuat = new AFRAME.THREE.Quaternion();
    this.rightAxis = new AFRAME.THREE.Vector3();
    this.upAxis = new AFRAME.THREE.Vector3(0, 1, 0);

    this.onModelLoaded = this.findBones.bind(this);
    this.el.addEventListener('model-loaded', this.onModelLoaded);
    this.findBones();
  },

  remove: function () {
    this.el.removeEventListener('model-loaded', this.onModelLoaded);
  },

  findBones: function () {
    const mesh = this.el.getObject3D('mesh');
    if (!mesh) return;

    this.headBone = null;
    this.neckBone = null;

    mesh.traverse((node) => {
      if (!node.isBone || !node.name) return;
      const cleanName = node.name.toLowerCase();
      if (!this.headBone && /(^|:|_|mixamorig)head$/.test(cleanName)) {
        this.headBone = node;
      } else if (!this.neckBone && /(^|:|_|mixamorig)neck$/.test(cleanName)) {
        this.neckBone = node;
      }
    });
  },

  applyWorldRotationToBone: function (bone, yaw, pitch) {
    if (!bone || !bone.parent) return;
    if (Math.abs(yaw) < 0.0005 && Math.abs(pitch) < 0.0005) return;

    bone.parent.updateWorldMatrix(true, false);
    bone.parent.getWorldQuaternion(this.parentWorldQuat);
    this.parentWorldQuatInv.copy(this.parentWorldQuat).invert();

    this.rightAxis.set(1, 0, 0).applyQuaternion(this.rootWorldQuat).normalize();
    this.yawQuat.setFromAxisAngle(this.upAxis, yaw);
    this.pitchQuat.setFromAxisAngle(this.rightAxis, pitch);
    this.deltaWorldQuat.copy(this.yawQuat).multiply(this.pitchQuat);

    this.localDeltaQuat
      .copy(this.parentWorldQuatInv)
      .multiply(this.deltaWorldQuat)
      .multiply(this.parentWorldQuat);

    bone.quaternion.premultiply(this.localDeltaQuat);
    bone.updateMatrixWorld(true);
  },

  tock: function (_time, delta) {
    if (!this.data.enabled || !delta) return;

    const camera = this.el.sceneEl?.camera;
    if (!camera || !this.el.object3D.visible) return;

    const dt = Math.min(delta, 100) / 1000;
    const isWalking = this.el.components['walk-to-target']?.isWalking();
    const isRotating = this.el.components['rotation-controller']?.data.active;

    let targetYaw = 0;
    let targetPitch = 0;

    if (!isWalking && !isRotating) {
      this.el.object3D.updateWorldMatrix(true, false);
      camera.getWorldPosition(this.camPos);
      this.el.object3D.getWorldPosition(this.modelPos);
      this.el.object3D.getWorldQuaternion(this.rootWorldQuat);

      if (this.headBone) {
        this.headBone.getWorldPosition(this.headPos);
      } else {
        this.headPos.copy(this.modelPos);
      }

      this.toCamWorld.subVectors(this.camPos, this.headPos);
      if (this.toCamWorld.lengthSq() > 0.0025) {
        this.rootWorldQuatInv.copy(this.rootWorldQuat).invert();
        this.toCamLocal.copy(this.toCamWorld).applyQuaternion(this.rootWorldQuatInv);

        const rawYaw = Math.atan2(this.toCamLocal.x, this.toCamLocal.z);
        const horizDist = Math.hypot(this.toCamLocal.x, this.toCamLocal.z);
        const rawPitch = -Math.atan2(this.toCamLocal.y, Math.max(horizDist, 0.001));

        const turnStartRad = AFRAME.THREE.MathUtils.degToRad(this.data.bodyTurnStart);
        const turnStopRad = AFRAME.THREE.MathUtils.degToRad(this.data.bodyTurnStop);

        if (Math.abs(rawYaw) > turnStartRad) {
          this.turningBody = true;
        } else if (Math.abs(rawYaw) < turnStopRad) {
          this.turningBody = false;
        }

        if (this.turningBody) {
          const dx = this.camPos.x - this.modelPos.x;
          const dz = this.camPos.z - this.modelPos.z;
          if (Math.hypot(dx, dz) > 0.05) {
            const worldYaw = Math.atan2(dx, dz);
            this.targetBodyQuat.setFromAxisAngle(this.upAxis, worldYaw);
            this.el.object3D.quaternion.rotateTowards(
              this.targetBodyQuat,
              this.data.bodyTurnSpeed * dt
            );
            this.el.object3D.updateWorldMatrix(true, false);
            this.el.object3D.getWorldQuaternion(this.rootWorldQuat);
            this.rootWorldQuatInv.copy(this.rootWorldQuat).invert();
            this.toCamLocal.copy(this.toCamWorld).applyQuaternion(this.rootWorldQuatInv);
          }
        }

        const updatedYaw = Math.atan2(this.toCamLocal.x, this.toCamLocal.z);
        const maxYawRad = AFRAME.THREE.MathUtils.degToRad(this.data.maxYaw);
        const maxPitchRad = AFRAME.THREE.MathUtils.degToRad(this.data.maxPitch);

        targetYaw = AFRAME.THREE.MathUtils.clamp(updatedYaw, -maxYawRad, maxYawRad);
        targetPitch = AFRAME.THREE.MathUtils.clamp(rawPitch, -maxPitchRad, maxPitchRad);
      }
    } else {
      this.turningBody = false;
      this.el.object3D.getWorldQuaternion(this.rootWorldQuat);
    }

    const blend = 1 - Math.exp(-this.data.headSpeed * dt);
    this.currentYaw += (targetYaw - this.currentYaw) * blend;
    this.currentPitch += (targetPitch - this.currentPitch) * blend;

    if (this.neckBone && this.headBone) {
      this.applyWorldRotationToBone(this.neckBone, this.currentYaw * 0.35, this.currentPitch * 0.35);
      this.applyWorldRotationToBone(this.headBone, this.currentYaw * 0.65, this.currentPitch * 0.65);
    } else if (this.headBone) {
      this.applyWorldRotationToBone(this.headBone, this.currentYaw, this.currentPitch);
    }
  }
});

AFRAME.registerComponent('ar-pulse-marker', {
  init: function () {
    this.surfaceNormal = new AFRAME.THREE.Vector3();
  },

  tick: function () {
    const hitTest = this.el.sceneEl.components['ar-hit-test'];
    const reticle = hitTest?.bboxMesh;

    if (!reticle) return;

    reticle.material.visible = false;

    if (!this.el.sceneEl.is('ar-mode') || !reticle.visible) {
      this.el.object3D.visible = false;
      return;
    }

    this.surfaceNormal.set(0, 1, 0).applyQuaternion(reticle.quaternion);
    this.el.object3D.position.copy(reticle.position).addScaledVector(this.surfaceNormal, 0.01);
    this.el.object3D.quaternion.copy(reticle.quaternion);
    this.el.object3D.visible = true;
  }
});

AFRAME.registerComponent('ar-shadow-catcher', {
  init: function () {
    const shadowMaterial = new AFRAME.THREE.ShadowMaterial({
      color: 0x000000,
      opacity: 0.38,
      depthWrite: false
    });
    this.shadowMesh = new AFRAME.THREE.Mesh(
      new AFRAME.THREE.PlaneGeometry(3, 3),
      shadowMaterial
    );
    this.shadowMesh.rotation.x = -Math.PI / 2;
    this.shadowMesh.receiveShadow = true;
    this.el.object3D.add(this.shadowMesh);
  },

  remove: function () {
    this.shadowMesh.geometry.dispose();
    this.shadowMesh.material.dispose();
  }
});

const scene = document.querySelector('a-scene');
const ui = document.querySelector('#ui');
const uiPanel = document.querySelector('.ui-panel');
const arStatus = document.querySelector('#ar-status');
const arButton = document.querySelector('#ar-button');
const rotationButton = document.querySelector('#rotation-button');
const marcador = document.querySelector('#marcador');
const destinoMarcador = document.querySelector('#destino-marcador');
const modelo = document.querySelector('#modelo');
const animationButton = document.querySelector('#anima');
const plataforma = document.querySelector('#plataforma');
const shadowCatcher = document.querySelector('#ar-shadow-catcher');
const cameraWorldPos = new AFRAME.THREE.Vector3();
let arSupported = false;
let modeloColocado = false;
let rotationStarted = false;
let rotationRunning = false;
let currentAnimation = 'look_around';
let secondaryAction;

function setModelAnimation(clip, { loop = 'repeat', clampWhenFinished = false } = {}) {
  secondaryAction?.stop();
  secondaryAction = null;
  currentAnimation = clip;
  modelo.setAttribute('animation-mixer', {
    clip,
    loop,
    clampWhenFinished,
    timeScale: 1,
    crossFadeDuration: 0.25
  });
}

function stopRotation() {
  if (!rotationRunning) return;

  modelo.setAttribute('rotation-controller', 'active', false);
  rotationRunning = false;
  rotationButton.textContent = rotationStarted ? 'Reanudar rotación' : 'Iniciar rotación';
}

function updateShadowCatcherPosition(position) {
  shadowCatcher.object3D.position.set(position.x, position.y + 0.005, position.z);
  shadowCatcher.object3D.rotation.set(0, 0, 0);
}

ui.addEventListener('beforexrselect', (event) => {
  event.preventDefault();
});

function showARStatus(message, isLoading = false) {
  arStatus.textContent = message;
  arStatus.classList.toggle('is-loading', isLoading);
  arStatus.hidden = false;
}

function showFallbackControls() {
  rotationButton.hidden = false;
  animationButton.hidden = false;
  uiPanel.classList.remove('is-start-screen');
}

async function checkARSupport() {
  if (!navigator.xr) {
    arButton.textContent = 'AR no disponible';
    showARStatus('AR no está disponible. Abre esta experiencia en un navegador compatible y mediante HTTPS.');
    showFallbackControls();
    return;
  }

  try {
    arSupported = await navigator.xr.isSessionSupported('immersive-ar');
  } catch (error) {
    console.error('No se pudo comprobar la compatibilidad con AR:', error);
    arButton.textContent = 'AR no disponible';
    showARStatus('No se pudo comprobar si este dispositivo admite AR. Recarga la página e inténtalo nuevamente.');
    showFallbackControls();
    return;
  }

  if (!arSupported) {
    arButton.textContent = 'AR no disponible';
    showARStatus('Este dispositivo o navegador no admite experiencias AR.');
    showFallbackControls();
    return;
  }

  arButton.disabled = false;
  arButton.textContent = 'Iniciar AR';
  rotationButton.hidden = false;
  animationButton.hidden = false;
}

checkARSupport();

arButton.addEventListener('click', async () => {
  if (scene.is('ar-mode')) {
    try {
      await scene.exitVR();
    } catch (error) {
      console.error('No se pudo salir del modo AR:', error);
      showARStatus('No se pudo salir del modo AR.');
    }
    return;
  }

  if (!arSupported) {
    showARStatus('Este dispositivo o navegador no admite experiencias AR.');
    return;
  }

  arButton.disabled = true;
  showARStatus('Iniciando AR…', true);

  try {
    await scene.enterVR(true);
  } catch (error) {
    console.error('No se pudo iniciar el modo AR:', error);
    showARStatus('No se pudo iniciar AR. Comprueba los permisos y que el dispositivo sea compatible.');
    arButton.disabled = false;
  }
});

scene.addEventListener('enter-vr', () => {
  if (!scene.is('ar-mode')) {
    showARStatus('Este dispositivo inició VR, pero no admite el modo AR requerido.');
    arButton.disabled = false;
    return;
  }

  modeloColocado = false;
  stopRotation();
  modelo.components['walk-to-target']?.stop(false);
  setModelAnimation('look_around');
  animationButton.disabled = false;

  arButton.textContent = 'Salir de AR';
  arButton.disabled = false;
  plataforma.setAttribute('visible', false);
  shadowCatcher.setAttribute('visible', false);
  marcador.setAttribute('visible', false);
  destinoMarcador.setAttribute('visible', false);
  showARStatus('Buscando superficies… mueve el teléfono lentamente.', true);
});

scene.addEventListener('ar-hit-test-start', () => {
  showARStatus('Buscando superficies… mueve el teléfono lentamente.', true);
});

scene.addEventListener('ar-hit-test-achieved', () => {
  if (!modeloColocado) {
    showARStatus('Superficie detectada. Toca para colocar el personaje.');
  }
});

scene.addEventListener('ar-hit-test-select', (event) => {
  const position = event.detail?.position;
  if (!position) return;

  const targetPos = position.clone();

  if (!modeloColocado) {
    modelo.object3D.position.copy(targetPos);

    if (scene.camera) {
      scene.camera.getWorldPosition(cameraWorldPos);
      const angleToCamera = Math.atan2(
        cameraWorldPos.x - targetPos.x,
        cameraWorldPos.z - targetPos.z
      );
      modelo.object3D.rotation.set(0, angleToCamera, 0);
    }

    modelo.setAttribute('visible', true);
    modelo.object3D.visible = true;
    updateShadowCatcherPosition(targetPos);
    shadowCatcher.setAttribute('visible', true);
    marcador.setAttribute('visible', false);
    destinoMarcador.setAttribute('visible', false);
    modeloColocado = true;

    showARStatus('Personaje colocado. Toca otro punto de la superficie para que camine hasta ahí.');
    rotationButton.hidden = false;
    animationButton.hidden = false;
    uiPanel.classList.remove('is-start-screen');
    return;
  }

  stopRotation();
  animationButton.disabled = false;
  modelo.components['walk-to-target']?.walkTo(targetPos);
});

scene.addEventListener('exit-vr', () => {
  modeloColocado = false;
  stopRotation();
  modelo.components['walk-to-target']?.stop(false);
  setModelAnimation('look_around');
  animationButton.disabled = false;

  arButton.textContent = 'Iniciar AR';
  arButton.disabled = false;
  modelo.object3D.position.set(0, 0, -2);
  modelo.object3D.rotation.set(0, 0, 0);
  modelo.setAttribute('visible', true);
  modelo.object3D.visible = true;
  plataforma.setAttribute('position', '0 -0.06 -2');
  plataforma.setAttribute('visible', true);
  shadowCatcher.setAttribute('visible', false);
  marcador.setAttribute('visible', false);
  destinoMarcador.setAttribute('visible', false);
  showFallbackControls();
  uiPanel.classList.add('is-start-screen');
  arStatus.hidden = arSupported;
});

function toggleRotation() {
  if (!rotationStarted) {
    modelo.components['walk-to-target']?.stop(false);
    modelo.setAttribute('rotation-controller', 'active', true);
    rotationStarted = true;
    rotationRunning = true;
    rotationButton.textContent = 'Detener rotación';
  } else if (rotationRunning) {
    stopRotation();
  } else {
    modelo.components['walk-to-target']?.stop(false);
    modelo.setAttribute('rotation-controller', 'active', true);
    rotationRunning = true;
    rotationButton.textContent = 'Detener rotación';
  }
}

rotationButton.addEventListener('click', toggleRotation);
window.toggleRotation = toggleRotation;

modelo.addEventListener('walk-start', (event) => {
  const target = event.detail?.target;
  if (target) {
    destinoMarcador.object3D.position.set(target.x, target.y + 0.01, target.z);
    destinoMarcador.setAttribute('visible', true);
  }
  setModelAnimation('walk', { loop: 'repeat', clampWhenFinished: false });
  showARStatus('Caminando hacia el punto seleccionado…');
});

modelo.addEventListener('walk-step', (event) => {
  if (event.detail?.position) {
    updateShadowCatcherPosition(event.detail.position);
  }
});

modelo.addEventListener('walk-arrived', () => {
  destinoMarcador.setAttribute('visible', false);
  setModelAnimation('look_around', { loop: 'repeat', clampWhenFinished: false });
  if (scene.is('ar-mode')) {
    showARStatus('Personaje en posición. Toca otro lugar de la superficie para moverlo.');
  }
});

modelo.addEventListener('walk-cancelled', () => {
  destinoMarcador.setAttribute('visible', false);
  if (currentAnimation === 'walk') {
    setModelAnimation('look_around', { loop: 'repeat', clampWhenFinished: false });
  }
});

animationButton.addEventListener('click', () => {
  if (currentAnimation === 'box_02') return;

  modelo.components['walk-to-target']?.stop(false);
  animationButton.disabled = true;
  setModelAnimation('box_02', { loop: 'once', clampWhenFinished: true });
});

modelo.addEventListener('animation-finished', (event) => {
  if (currentAnimation !== 'box_02') return;

  secondaryAction = event.detail.action;
  setModelAnimation('look_around', { loop: 'repeat', clampWhenFinished: false });
  animationButton.disabled = false;
  animationButton.textContent = 'Cambiar animación';
});
