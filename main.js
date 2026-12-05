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
        scene.object3D.environmentIntensity = 0.12;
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
    speed: { default: 1.4 },
    turnSpeed: { default: 10 },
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
const loadingIndicator = document.querySelector('#loading-indicator');
const loadingText = document.querySelector('#loading-text');
const arStatus = document.querySelector('#ar-status');
const arButton = document.querySelector('#ar-button');
const rotationButton = document.querySelector('#rotation-button');
const photoModeButton = document.querySelector('#photo-mode-button');
const exitPhotoModeButton = document.querySelector('#exit-photo-mode');
const marcador = document.querySelector('#marcador');
const destinoMarcador = document.querySelector('#destino-marcador');
const modelo = document.querySelector('#modelo');
const animationButton = document.querySelector('#anima');
const plataforma = document.querySelector('#plataforma');
const shadowCatcher = document.querySelector('#ar-shadow-catcher');
const cameraWorldPos = new AFRAME.THREE.Vector3();
let arSupported = false;
let arCheckDone = false;
let modelLoaded = Boolean(modelo.getObject3D('mesh'));
let modelError = false;
const IDLE_ANIMATION = 'Idle';
const MOVE_ANIMATION = 'BallSpin_Jump';
const ACTION_ANIMATION = 'Cursor_Boomerang';

let availableClips = [];
let completedAction = null;
let photoModeActive = false;
let arToastTimer = null;
let modeloColocado = false;
let rotationStarted = false;
let rotationRunning = false;
let currentAnimation = IDLE_ANIMATION;

function setPhotoMode(active) {
  photoModeActive = active;
  uiPanel.hidden = active;
  exitPhotoModeButton.hidden = !active;
}

function clearARToastOffset() {
  if (arToastTimer !== null) {
    clearTimeout(arToastTimer);
    arToastTimer = null;
  }
  uiPanel.classList.remove('is-ar-toast-offset');
}

function scheduleARToastOffsetReset() {
  clearARToastOffset();
  uiPanel.classList.add('is-ar-toast-offset');
  arToastTimer = window.setTimeout(() => {
    uiPanel.classList.remove('is-ar-toast-offset');
    arToastTimer = null;
  }, 5000);
}

function updateControlsVisibility() {
  if (scene.is('ar-mode')) {
    rotationButton.hidden = true;
    photoModeButton.hidden = false;
    animationButton.hidden = false;
    uiPanel.classList.remove('is-ar-ready');
    return;
  }

  if (arCheckDone && !arSupported) {
    rotationButton.hidden = false;
    photoModeButton.hidden = true;
    animationButton.hidden = false;
    uiPanel.classList.remove('is-ar-ready');
    return;
  }

  rotationButton.hidden = true;
  photoModeButton.hidden = true;
  animationButton.hidden = false;
  uiPanel.classList.add('is-ar-ready');
}

function updateLoadingAndARButton() {
  if (modelLoaded) {
    loadingIndicator.hidden = true;
    loadingIndicator.classList.remove('is-error');
  } else if (modelError) {
    loadingText.textContent = 'No se pudo cargar el personaje 3D. Recarga la página.';
    loadingIndicator.classList.add('is-error');
    loadingIndicator.hidden = false;
  } else {
    loadingText.textContent = 'Cargando personaje 3D…';
    loadingIndicator.classList.remove('is-error');
    loadingIndicator.hidden = false;
  }

  updateControlsVisibility();

  if (scene.is('ar-mode')) return;

  if (!arCheckDone) {
    arButton.disabled = true;
    arButton.textContent = 'Comprobando AR…';
    return;
  }

  if (!arSupported) {
    arButton.disabled = true;
    arButton.textContent = 'AR no disponible';
    return;
  }

  if (modelError) {
    arButton.disabled = true;
    arButton.textContent = 'Error al cargar modelo';
    return;
  }

  if (!modelLoaded) {
    arButton.disabled = true;
    arButton.textContent = 'Cargando modelo…';
    return;
  }

  arButton.disabled = false;
  arButton.textContent = 'Iniciar AR';
}

function resolveClipName(preferredName, fallbackIndex = 0) {
  if (!availableClips.length) return preferredName;
  if (availableClips.includes(preferredName)) return preferredName;
  const caseInsensitive = availableClips.find(
    (name) => name.toLowerCase() === preferredName.toLowerCase()
  );
  return caseInsensitive || availableClips[fallbackIndex] || availableClips[0];
}

function syncAvailableClips() {
  const mesh = modelo.getObject3D('mesh');
  const clips = mesh?.animations || [];
  availableClips = clips.map((clip) => clip.name).filter(Boolean);
}

function reduceModelReflections() {
  const mesh = modelo.getObject3D('mesh');
  if (!mesh) return;

  mesh.traverse((node) => {
    if (!node.isMesh || !node.material) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];

    materials.forEach((mat) => {
      if ('roughnessMap' in mat) {
        mat.roughnessMap = null;
      }
      if ('metalnessMap' in mat) {
        mat.metalnessMap = null;
      }
      if ('envMapIntensity' in mat) {
        mat.envMapIntensity = 0.15;
      }
      if (typeof mat.roughness === 'number') {
        mat.roughness = 0.05;
      }
      if (typeof mat.metalness === 'number') {
        mat.metalness = 0.02;
      }
      mat.needsUpdate = true;
    });
  });
}

modelo.addEventListener('model-loaded', () => {
  modelLoaded = true;
  modelError = false;
  syncAvailableClips();
  reduceModelReflections();
  setModelAnimation(resolveClipName(IDLE_ANIMATION, 0), { loop: 'repeat' });
  updateLoadingAndARButton();
});

modelo.addEventListener('model-error', (event) => {
  console.error('Error al cargar el modelo 3D:', event);
  modelError = true;
  updateLoadingAndARButton();
});

photoModeButton.addEventListener('click', () => {
  setPhotoMode(true);
});

exitPhotoModeButton.addEventListener('click', () => {
  setPhotoMode(false);
});

updateLoadingAndARButton();

function setModelAnimation(clip, { loop = 'repeat', clampWhenFinished = true } = {}) {
  const resolvedClip = resolveClipName(clip, 0);
  currentAnimation = resolvedClip;
  modelo.setAttribute('animation-mixer', {
    clip: resolvedClip,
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
  updateControlsVisibility();
  uiPanel.classList.remove('is-start-screen');
}

async function checkARSupport() {
  if (!navigator.xr) {
    arSupported = false;
    arCheckDone = true;
    updateLoadingAndARButton();
    showARStatus('AR no está disponible. Abre esta experiencia en un navegador compatible y mediante HTTPS.');
    showFallbackControls();
    return;
  }

  try {
    arSupported = await navigator.xr.isSessionSupported('immersive-ar');
  } catch (error) {
    console.error('No se pudo comprobar la compatibilidad con AR:', error);
    arSupported = false;
    arCheckDone = true;
    updateLoadingAndARButton();
    showARStatus('No se pudo comprobar si este dispositivo admite AR. Recarga la página e inténtalo nuevamente.');
    showFallbackControls();
    return;
  }

  arCheckDone = true;

  if (!arSupported) {
    updateLoadingAndARButton();
    showARStatus('Este dispositivo o navegador no admite experiencias AR.');
    showFallbackControls();
    return;
  }

  updateLoadingAndARButton();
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
  setModelAnimation(IDLE_ANIMATION);
  animationButton.disabled = false;

  arButton.textContent = 'Salir de AR';
  arButton.disabled = false;
  updateControlsVisibility();
  scheduleARToastOffsetReset();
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
    updateControlsVisibility();
    uiPanel.classList.remove('is-start-screen');
    return;
  }

  stopRotation();
  animationButton.disabled = false;
  modelo.components['walk-to-target']?.walkTo(targetPos);
});

scene.addEventListener('exit-vr', () => {
  modeloColocado = false;
  clearARToastOffset();
  setPhotoMode(false);
  stopRotation();
  modelo.components['walk-to-target']?.stop(false);
  setModelAnimation(IDLE_ANIMATION);
  animationButton.disabled = false;

  updateLoadingAndARButton();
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
  setModelAnimation(MOVE_ANIMATION, { loop: 'repeat' });
  showARStatus('Caminando hacia el punto seleccionado…');
});

modelo.addEventListener('walk-step', (event) => {
  if (event.detail?.position) {
    updateShadowCatcherPosition(event.detail.position);
  }
});

modelo.addEventListener('walk-arrived', () => {
  destinoMarcador.setAttribute('visible', false);
  setModelAnimation(IDLE_ANIMATION, { loop: 'repeat' });
  if (scene.is('ar-mode')) {
    showARStatus('Personaje en posición. Toca otro lugar de la superficie para moverlo.');
  }
});

modelo.addEventListener('walk-cancelled', () => {
  destinoMarcador.setAttribute('visible', false);
  if (currentAnimation === MOVE_ANIMATION) {
    setModelAnimation(IDLE_ANIMATION, { loop: 'repeat' });
  }
});

animationButton.addEventListener('click', () => {
  const actionClip = resolveClipName(ACTION_ANIMATION, availableClips.length > 1 ? 1 : 0);
  if (currentAnimation === actionClip) return;

  modelo.components['walk-to-target']?.stop(false);
  completedAction?.stop();
  completedAction = null;
  animationButton.disabled = true;
  setModelAnimation(actionClip, { loop: 'once', clampWhenFinished: true });
});

modelo.addEventListener('animation-finished', (event) => {
  const actionClip = resolveClipName(ACTION_ANIMATION, availableClips.length > 1 ? 1 : 0);
  if (currentAnimation !== actionClip) return;

  completedAction = event.detail?.action || null;
  setModelAnimation(resolveClipName(IDLE_ANIMATION, 0), {
    loop: 'repeat',
    clampWhenFinished: true
  });
  animationButton.disabled = false;
  animationButton.textContent = 'Cambiar animación';
});
