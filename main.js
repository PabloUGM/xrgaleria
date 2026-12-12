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

const CHARACTER_HOTSPOTS = [
  {
    id: 'cabeza',
    shortLabel: 'Cabeza',
    bone: 'Hair_03',
    pinOffset: [-0.03, 0.075, 0.02],
    localPin: [-0.03, 0.6, 0.03],
    image: 'assets/hotspots/cabeza.svg',
    title: 'Cabeza',
    description: 'Cabeza con forma de gota de pintura algo estilizada.'
  },
  {
    id: 'cursor',
    shortLabel: 'Cursor',
    bone: 'Eyebrow_Cursor',
    pinOffset: [0.11, 0.06, 0.03],
    localPin: [0.21, 0.47, 0.15],
    image: 'assets/hotspots/cursor.svg',
    title: 'Cursor',
    description: 'Pequeño polígono como cursor.'
  },
  {
    id: 'pupilas',
    shortLabel: 'Pupilas',
    bone: 'Eye_R',
    pinOffset: [-0.14, 0.06, 0.03],
    localPin: [-0.2, 0.39, 0.14],
    image: 'assets/hotspots/ojos.svg',
    title: 'Pupilas',
    description: 'Pupilas basadas en Keyframes.'
  },
  {
    id: 'guantes',
    shortLabel: 'Guantes',
    bone: 'Hand_L',
    pinOffset: [0.09, 0.02, 0.03],
    localPin: [0.23, 0.24, 0.06],
    image: 'assets/hotspots/guantes.svg',
    title: 'Guantes',
    description:
      'Guantes con una ruleta de color que indican el color principal y secundario del personaje.'
  },
  {
    id: 'zapatos',
    shortLabel: 'Zapatos',
    bone: 'Toe_R',
    pinOffset: [-0.08, 0.0, 0.04],
    localPin: [-0.18, 0.04, 0.1],
    image: 'assets/hotspots/zapatos.svg',
    title: 'Zapatos',
    description:
      'Zapatos con un pequeño frame de animación. La punta refleja la punta de un lápiz gráfico.'
  }
];

let hotspotManager = null;

function drawRoundedRectPath(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function wrapCanvasText(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let current = '';

  words.forEach((word) => {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  });

  if (current) lines.push(current);
  return lines;
}

AFRAME.registerComponent('character-hotspots', {
  init: function () {
    this.bones = new Map();
    this.centerBone = null;
    this.pinWorldPos = new AFRAME.THREE.Vector3();
    this.anchorWorldPos = new AFRAME.THREE.Vector3();
    this.centerWorldPos = new AFRAME.THREE.Vector3();
    this.cameraPos = new AFRAME.THREE.Vector3();
    this.projectedPin = new AFRAME.THREE.Vector3();
    this.projectedAnchor = new AFRAME.THREE.Vector3();
    this.offsetVec = new AFRAME.THREE.Vector3();
    this.modelQuat = new AFRAME.THREE.Quaternion();
    this.modelScale = new AFRAME.THREE.Vector3();

    this.onModelLoaded = () => this.resolveBones();
    this.el.addEventListener('model-loaded', this.onModelLoaded);
    this.resolveBones();
  },

  remove: function () {
    this.el.removeEventListener('model-loaded', this.onModelLoaded);
  },

  resolveBones: function () {
    this.bones.clear();
    this.centerBone = null;

    const mesh = this.el.getObject3D('mesh');
    if (!mesh) return;

    this.centerBone = mesh.getObjectByName('Body') || mesh.getObjectByName('Head') || null;
    CHARACTER_HOTSPOTS.forEach((hotspot) => {
      if (!hotspot.bone) return;
      const bone = mesh.getObjectByName(hotspot.bone);
      if (bone) {
        this.bones.set(hotspot.id, bone);
      }
    });
  },

  computeWorldPoint: function (bone, offset, fallbackLocal, modelObj, targetVec) {
    if (bone) {
      bone.getWorldPosition(targetVec);
      if (offset) {
        this.offsetVec
          .set(offset[0], offset[1], offset[2])
          .multiply(this.modelScale)
          .applyQuaternion(this.modelQuat);
        targetVec.add(this.offsetVec);
      }
    } else {
      targetVec
        .set(fallbackLocal[0], fallbackLocal[1], fallbackLocal[2])
        .applyMatrix4(modelObj.matrixWorld);
    }
  },

  tick: function () {
    if (!hotspotManager) return;

    const shouldShow = hotspotManager.shouldDisplayPins();
    hotspotManager.setLayerVisibility(shouldShow);
    if (!shouldShow) return;

    const sceneEl = this.el.sceneEl;
    if (!sceneEl) return;

    const renderer = sceneEl.renderer;
    const activeCamera = renderer?.xr?.isPresenting
      ? renderer.xr.getCamera()
      : sceneEl.camera;
    if (!activeCamera) return;

    const width = window.innerWidth;
    const height = window.innerHeight;
    if (!width || !height) return;

    const modelObj = this.el.object3D;
    modelObj.updateMatrixWorld(true);
    modelObj.getWorldQuaternion(this.modelQuat);
    modelObj.getWorldScale(this.modelScale);
    activeCamera.getWorldPosition(this.cameraPos);

    if (this.centerBone) {
      this.centerBone.getWorldPosition(this.centerWorldPos);
    } else {
      this.centerWorldPos.set(0, 0.28, 0).applyMatrix4(modelObj.matrixWorld);
    }
    const centerDist = this.cameraPos.distanceTo(this.centerWorldPos);

    CHARACTER_HOTSPOTS.forEach((hotspot) => {
      const pin = hotspotManager.getPinElement(hotspot.id);
      if (!pin) return;

      const bone = this.bones.get(hotspot.id);
      this.computeWorldPoint(
        bone,
        hotspot.pinOffset,
        hotspot.localPin,
        modelObj,
        this.pinWorldPos
      );

      hotspotManager.setPinWorldPosition(hotspot.id, this.pinWorldPos);

      const pointDist = this.cameraPos.distanceTo(this.pinWorldPos);
      this.projectedPin.copy(this.pinWorldPos).project(activeCamera);

      const inFront = this.projectedPin.z >= -1 && this.projectedPin.z <= 1;
      const inView =
        inFront &&
        this.projectedPin.x >= -1.12 &&
        this.projectedPin.x <= 1.12 &&
        this.projectedPin.y >= -1.12 &&
        this.projectedPin.y <= 1.12;

      if (!inView) {
        pin.hidden = true;
        return;
      }

      const pinX = (this.projectedPin.x * 0.5 + 0.5) * width;
      const pinY = (-this.projectedPin.y * 0.5 + 0.5) * height;
      const isBack = pointDist > centerDist + 0.18;

      pin.hidden = false;
      pin.classList.toggle('is-back', isBack);
      pin.style.transform = `translate3d(${pinX.toFixed(1)}px, ${pinY.toFixed(1)}px, 0)`;
    });
  }
});

AFRAME.registerComponent('spatial-info-panel', {
  init: function () {
    const THREE = AFRAME.THREE;

    this.canvasWidth = 960;
    this.canvasHeight = 400;
    this.panelWidth = 1.82;
    this.panelHeight = 0.76;
    this.imageCache = new Map();

    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvasWidth;
    this.canvas.height = this.canvasHeight;
    this.ctx = this.canvas.getContext('2d');

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;

    this.backplateCanvas = document.createElement('canvas');
    this.backplateCanvas.width = 480;
    this.backplateCanvas.height = 200;
    this.renderBackplateTexture();
    this.backplateTexture = new THREE.CanvasTexture(this.backplateCanvas);
    this.backplateTexture.colorSpace = THREE.SRGBColorSpace;

    this.panelGroup = new THREE.Group();
    this.el.object3D.add(this.panelGroup);

    this.backplateMaterial = new THREE.MeshBasicMaterial({
      map: this.backplateTexture,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide
    });
    this.backplateMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(this.panelWidth + 0.08, this.panelHeight + 0.08),
      this.backplateMaterial
    );
    this.backplateMesh.position.z = -0.022;
    this.panelGroup.add(this.backplateMesh);

    this.panelMaterial = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide
    });
    this.panelMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(this.panelWidth, this.panelHeight),
      this.panelMaterial
    );
    this.panelMesh.renderOrder = 10;
    this.panelGroup.add(this.panelMesh);

    const configureAnisotropy = () => {
      const maxAniso = this.el.sceneEl?.renderer?.capabilities?.getMaxAnisotropy?.();
      if (maxAniso) {
        this.texture.anisotropy = Math.min(8, maxAniso);
      }
    };
    if (this.el.sceneEl?.hasLoaded) {
      configureAnisotropy();
    } else {
      this.el.sceneEl?.addEventListener('loaded', configureAnisotropy, { once: true });
    }

    this.hitZones = [];
    this.hoveredZone = null;
    this.currentData = null;
    this.isOpen = false;
    this.animProgress = 0;
    this.elapsedTime = 0;

    this.raycaster = new THREE.Raycaster();
    this.pointerNdc = new THREE.Vector2();
    this.targetPos = new THREE.Vector3();
    this.cameraPos = new THREE.Vector3();
    this.lookTarget = new THREE.Vector3();
    this.targetQuat = new THREE.Quaternion();
    this.lookMatrix = new THREE.Matrix4();
    this.upAxis = new THREE.Vector3(0, 1, 0);
    this.bottomWorldPos = new THREE.Vector3();
    this.anchorTargetPos = new THREE.Vector3();
    this.modelWorldPos = new THREE.Vector3();
    this.modelScale = new THREE.Vector3(1.7, 1.7, 1.7);
    this.reducedMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  },

  remove: function () {
    this.panelMesh.geometry.dispose();
    this.panelMaterial.dispose();
    this.backplateMesh.geometry.dispose();
    this.backplateMaterial.dispose();
    this.texture.dispose();
    this.backplateTexture.dispose();
  },

  renderBackplateTexture: function () {
    const ctx = this.backplateCanvas.getContext('2d');
    const w = this.backplateCanvas.width;
    const h = this.backplateCanvas.height;
    ctx.clearRect(0, 0, w, h);

    drawRoundedRectPath(ctx, 10, 10, w - 20, h - 20, 34);
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, 'rgba(244, 114, 182, 0.34)');
    grad.addColorStop(0.5, 'rgba(15, 23, 42, 0.25)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0.34)');
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.stroke();
  },

  setContent: function (data) {
    this.currentData = data;
    this.isOpen = Boolean(data);

    if (this.isOpen) {
      this.el.setAttribute('visible', true);
      this.el.object3D.visible = true;
      this.renderCanvas();
    } else {
      this.hoveredZone = null;
      document.body.style.cursor = '';
    }
  },

  setHoveredZone: function (zoneId) {
    if (this.hoveredZone === zoneId) return;
    this.hoveredZone = zoneId;
    document.body.style.cursor = zoneId ? 'pointer' : '';
    if (this.isOpen && this.currentData) {
      this.renderCanvas();
    }
  },

  registerHitZone: function (id, x, y, width, height) {
    this.hitZones.push({
      id,
      uMin: x / this.canvasWidth,
      uMax: (x + width) / this.canvasWidth,
      vMin: 1 - (y + height) / this.canvasHeight,
      vMax: 1 - y / this.canvasHeight
    });
  },

  raycastClientPoint: function (clientX, clientY) {
    if (!this.isOpen || this.animProgress < 0.2) return null;

    const sceneEl = this.el.sceneEl;
    const renderer = sceneEl?.renderer;
    const activeCamera = renderer?.xr?.isPresenting
      ? renderer.xr.getCamera()
      : sceneEl?.camera;
    if (!activeCamera) return null;

    const rect = sceneEl?.canvas?.getBoundingClientRect();
    const width = rect?.width || window.innerWidth;
    const height = rect?.height || window.innerHeight;
    if (!width || !height) return null;

    const localX = rect ? clientX - rect.left : clientX;
    const localY = rect ? clientY - rect.top : clientY;

    this.pointerNdc.set((localX / width) * 2 - 1, -(localY / height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointerNdc, activeCamera);

    const hits = this.raycaster.intersectObject(this.panelMesh, false);
    if (!hits.length || !hits[0].uv) return null;

    const { x: u, y: v } = hits[0].uv;
    for (let i = 0; i < this.hitZones.length; i += 1) {
      const zone = this.hitZones[i];
      if (u >= zone.uMin && u <= zone.uMax && v >= zone.vMin && v <= zone.vMax) {
        return { hitPanel: true, zoneId: zone.id };
      }
    }

    return { hitPanel: true, zoneId: null };
  },

  getOrLoadImage: function (src) {
    if (!src) return null;
    let entry = this.imageCache.get(src);
    if (!entry) {
      const img = new Image();
      img.decoding = 'async';
      entry = { img, loaded: false, error: false };
      img.onload = () => {
        entry.loaded = true;
        if (this.isOpen && this.currentData?.image === src) {
          this.renderCanvas();
        }
      };
      img.onerror = () => {
        entry.error = true;
      };
      img.src = src;
      this.imageCache.set(src, entry);
    }
    return entry.loaded ? entry.img : null;
  },

  renderCanvas: function () {
    const data = this.currentData;
    if (!data) return;

    const ctx = this.ctx;
    const W = this.canvasWidth;
    const H = this.canvasHeight;
    const pad = 34;
    const fontFamily =
      'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

    this.hitZones = [];
    ctx.clearRect(0, 0, W, H);

    // Main spatial frosted-glass card
    drawRoundedRectPath(ctx, 12, 12, W - 24, H - 24, 38);
    const bgGrad = ctx.createLinearGradient(0, 12, 0, H - 12);
    bgGrad.addColorStop(0, 'rgba(18, 28, 52, 0.94)');
    bgGrad.addColorStop(1, 'rgba(10, 17, 34, 0.95)');
    ctx.fillStyle = bgGrad;
    ctx.fill();

    // Subtle top highlight & accent bar
    ctx.save();
    drawRoundedRectPath(ctx, 12, 12, W - 24, H - 24, 38);
    ctx.clip();
    const sheen = ctx.createLinearGradient(0, 12, 0, 140);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(12, 12, W - 24, 130);

    const accentGrad = ctx.createLinearGradient(pad, 0, W - pad, 0);
    accentGrad.addColorStop(0, '#ec4899');
    accentGrad.addColorStop(0.55, '#f472b6');
    accentGrad.addColorStop(1, '#38bdf8');
    ctx.fillStyle = accentGrad;
    ctx.fillRect(pad, 12, W - pad * 2, 4);
    ctx.restore();

    // Crisp outer glass rim
    drawRoundedRectPath(ctx, 12, 12, W - 24, H - 24, 38);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.stroke();

    // Left: reference image frame
    const imgSize = Math.min(286, H - pad * 2 - 12);
    const imgX = pad + 6;
    const imgY = (H - imgSize) / 2;

    ctx.save();
    drawRoundedRectPath(ctx, imgX, imgY, imgSize, imgSize, 26);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fill();
    ctx.clip();

    const loadedImg = this.getOrLoadImage(data.image);
    if (loadedImg) {
      const srcW = loadedImg.naturalWidth || loadedImg.width || imgSize;
      const srcH = loadedImg.naturalHeight || loadedImg.height || imgSize;
      const scale = Math.max(imgSize / srcW, imgSize / srcH);
      const drawW = srcW * scale;
      const drawH = srcH * scale;
      const drawX = imgX + (imgSize - drawW) / 2;
      const drawY = imgY + (imgSize - drawH) / 2;
      ctx.drawImage(loadedImg, drawX, drawY, drawW, drawH);
    }
    ctx.restore();

    drawRoundedRectPath(ctx, imgX, imgY, imgSize, imgSize, 26);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.stroke();

    // Top-right close button
    const closeSize = 46;
    const closeX = W - pad - closeSize;
    const closeY = pad;
    const closeHovered = this.hoveredZone === 'close';
    drawRoundedRectPath(ctx, closeX, closeY, closeSize, closeSize, closeSize / 2);
    ctx.fillStyle = closeHovered ? 'rgba(244, 114, 182, 0.28)' : 'rgba(255, 255, 255, 0.09)';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = closeHovered ? 'rgba(249, 168, 212, 0.7)' : 'rgba(255, 255, 255, 0.18)';
    ctx.stroke();

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    const cx = closeX + closeSize / 2;
    const cy = closeY + closeSize / 2;
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 8);
    ctx.lineTo(cx + 8, cy + 8);
    ctx.moveTo(cx + 8, cy - 8);
    ctx.lineTo(cx - 8, cy + 8);
    ctx.stroke();
    this.registerHitZone('close', closeX - 8, closeY - 8, closeSize + 16, closeSize + 16);

    // Right: title + short description
    const textX = imgX + imgSize + 32;
    const textMaxW = W - textX - pad - 8;
    const titleMaxW = closeX - textX - 18;

    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.font = `800 52px ${fontFamily}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(data.title, textX, imgY + 56, titleMaxW);

    ctx.font = `500 34px ${fontFamily}`;
    ctx.fillStyle = '#e2e8f0';
    const descLines = wrapCanvasText(ctx, data.description, textMaxW);
    let textY = imgY + 118;
    descLines.slice(0, 4).forEach((line) => {
      ctx.fillText(line, textX, textY);
      textY += 46;
    });

    this.texture.needsUpdate = true;
  },

  tick: function (_time, delta) {
    const dt = Math.min(delta || 16, 100) / 1000;
    const reducedMotion = Boolean(this.reducedMotionQuery?.matches);

    const targetAnim = this.isOpen ? 1 : 0;
    if (reducedMotion) {
      this.animProgress = targetAnim;
    } else {
      const speed = this.isOpen ? 9 : 11;
      this.animProgress += (targetAnim - this.animProgress) * Math.min(1, dt * speed);
      if (Math.abs(this.animProgress - targetAnim) < 0.005) {
        this.animProgress = targetAnim;
      }
    }

    if (this.animProgress <= 0.005) {
      this.el.object3D.visible = false;
      return;
    }

    this.el.object3D.visible = true;
    this.elapsedTime += dt;

    const modelEl = document.querySelector('#modelo');
    const sceneEl = this.el.sceneEl;
    if (!modelEl || !sceneEl) return;

    const renderer = sceneEl.renderer;
    const activeCamera = renderer?.xr?.isPresenting
      ? renderer.xr.getCamera()
      : sceneEl.camera;
    if (!activeCamera) return;

    modelEl.object3D.updateMatrixWorld(true);
    modelEl.object3D.getWorldPosition(this.modelWorldPos);
    modelEl.object3D.getWorldScale(this.modelScale);

    const scaleRatio = Math.max(0.5, this.modelScale.y / 2.86);
    const bob = reducedMotion ? 0 : Math.sin(this.elapsedTime * 1.9) * 0.022 * scaleRatio;
    const rise = (1 - this.animProgress) * -0.14 * scaleRatio;

    // Position the 3D window floating directly above Blinky's head
    this.targetPos.set(
      this.modelWorldPos.x,
      this.modelWorldPos.y + 2.18 * scaleRatio + bob + rise,
      this.modelWorldPos.z
    );
    this.el.object3D.position.copy(this.targetPos);

    // Smooth billboard orientation toward active camera
    activeCamera.getWorldPosition(this.cameraPos);
    this.lookMatrix.lookAt(this.cameraPos, this.el.object3D.position, this.upAxis);
    this.targetQuat.setFromRotationMatrix(this.lookMatrix);
    if (reducedMotion || this.animProgress < 0.25) {
      this.el.object3D.quaternion.copy(this.targetQuat);
    } else {
      this.el.object3D.quaternion.slerp(this.targetQuat, Math.min(1, dt * 10));
    }

    // Smooth entrance scale and opacity
    const easedScale = (0.86 + 0.14 * this.animProgress) * scaleRatio;
    this.panelGroup.scale.setScalar(easedScale);
    this.panelMaterial.opacity = this.animProgress;
    this.backplateMaterial.opacity = this.animProgress * 0.85;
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

const LINEAR_TO_SRGB_LUT = new Uint8Array(256);
for (let i = 0; i < 256; i += 1) {
  const c = i / 255;
  const s = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  LINEAR_TO_SRGB_LUT[i] = Math.min(255, Math.max(0, Math.round(s * 255)));
}

AFRAME.registerComponent('ar-screenshot-capturer', {
  init: function () {
    this.pendingResolve = null;
    this.xrBinding = null;
    this.xrBindingSession = null;
    this.blitProgram = null;
    this.blitVbo = null;
    this.blitPosLoc = -1;
    this.blitScaleLoc = null;
    this.blitTexLoc = null;
  },

  remove: function () {
    const gl = this.el.renderer?.getContext?.();
    if (gl) {
      if (this.blitProgram) gl.deleteProgram(this.blitProgram);
      if (this.blitVbo) gl.deleteBuffer(this.blitVbo);
    }
    this.blitProgram = null;
    this.blitVbo = null;
    this.xrBinding = null;
    this.xrBindingSession = null;
  },

  ensureBlitProgram: function (gl) {
    if (this.blitProgram) return true;

    const vsSource = `
      attribute vec2 aPos;
      varying vec2 vUv;
      void main() {
        vUv = aPos * 0.5 + 0.5;
        gl_Position = vec4(aPos, 0.0, 1.0);
      }
    `;
    const fsSource = `
      precision mediump float;
      uniform sampler2D uTex;
      uniform vec2 uUvScale;
      varying vec2 vUv;
      void main() {
        vec2 uv = (vUv - 0.5) * uUvScale + 0.5;
        gl_FragColor = texture2D(uTex, clamp(uv, 0.0, 1.0));
      }
    `;

    const compile = (type, src) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error('Error compilando shader de captura AR:', gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vs = compile(gl.VERTEX_SHADER, vsSource);
    const fs = compile(gl.FRAGMENT_SHADER, fsSource);
    if (!vs || !fs) return false;

    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('Error enlazando programa de captura AR:', gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      return false;
    }

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW
    );

    this.blitProgram = program;
    this.blitVbo = vbo;
    this.blitPosLoc = gl.getAttribLocation(program, 'aPos');
    this.blitScaleLoc = gl.getUniformLocation(program, 'uUvScale');
    this.blitTexLoc = gl.getUniformLocation(program, 'uTex');
    return true;
  },

  requestCapture: function () {
    return new Promise((resolve) => {
      const renderer = this.el.renderer;
      if (!renderer) {
        resolve({ ok: false, reason: 'no-renderer' });
        return;
      }

      if (!renderer.xr?.isPresenting) {
        this.captureDesktop().then(resolve);
        return;
      }

      this.pendingResolve = resolve;
    });
  },

  copyPixelsToCanvas: function (pixels, width, height, { linearToSrgb = false, opaque = false } = {}) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const imageData = ctx.createImageData(width, height);
    const dst = imageData.data;
    const rowStride = width * 4;

    for (let y = 0; y < height; y += 1) {
      const srcRow = (height - 1 - y) * rowStride;
      const dstRow = y * rowStride;
      for (let x = 0; x < rowStride; x += 4) {
        if (linearToSrgb) {
          dst[dstRow + x] = LINEAR_TO_SRGB_LUT[pixels[srcRow + x]];
          dst[dstRow + x + 1] = LINEAR_TO_SRGB_LUT[pixels[srcRow + x + 1]];
          dst[dstRow + x + 2] = LINEAR_TO_SRGB_LUT[pixels[srcRow + x + 2]];
        } else {
          dst[dstRow + x] = pixels[srcRow + x];
          dst[dstRow + x + 1] = pixels[srcRow + x + 1];
          dst[dstRow + x + 2] = pixels[srcRow + x + 2];
        }
        dst[dstRow + x + 3] = opaque ? 255 : pixels[srcRow + x + 3];
      }
    }

    ctx.putImageData(imageData, 0, 0);
    return canvas;
  },

  captureDesktop: function () {
    const renderer = this.el.renderer;
    const camera = this.el.camera;
    if (!renderer || !camera) {
      return Promise.resolve({ ok: false, reason: 'no-camera' });
    }

    try {
      const videoEl = document.querySelector('#camera-bg');
      const useVideoBg =
        Boolean(videoEl) &&
        !videoEl.hidden &&
        videoEl.readyState >= 2 &&
        videoEl.videoWidth > 0 &&
        videoEl.videoHeight > 0;

      const prevClearAlpha = renderer.getClearAlpha();
      if (useVideoBg) {
        renderer.setClearColor(0x000000, 0);
      }
      renderer.render(this.el.object3D, camera);
      const srcCanvas = renderer.domElement;
      if (useVideoBg) {
        renderer.setClearAlpha(prevClearAlpha);
      }

      const outCanvas = document.createElement('canvas');
      outCanvas.width = srcCanvas.width;
      outCanvas.height = srcCanvas.height;
      const outCtx = outCanvas.getContext('2d');

      if (useVideoBg) {
        // Draw rear camera feed with exact object-fit: cover crop
        const vidW = videoEl.videoWidth;
        const vidH = videoEl.videoHeight;
        const vidAspect = vidW / vidH;
        const outAspect = outCanvas.width / outCanvas.height;

        let sx = 0;
        let sy = 0;
        let sWidth = vidW;
        let sHeight = vidH;

        if (vidAspect > outAspect) {
          sWidth = vidH * outAspect;
          sx = (vidW - sWidth) / 2;
        } else {
          sHeight = vidW / outAspect;
          sy = (vidH - sHeight) / 2;
        }

        outCtx.drawImage(videoEl, sx, sy, sWidth, sHeight, 0, 0, outCanvas.width, outCanvas.height);
      }

      outCtx.drawImage(srcCanvas, 0, 0, outCanvas.width, outCanvas.height);

      return new Promise((resolve) => {
        outCanvas.toBlob(
          (blob) =>
            resolve(
              blob ? { ok: true, blob, hasCameraFeed: useVideoBg } : { ok: false, reason: 'blob' }
            ),
          'image/png'
        );
      });
    } catch (error) {
      console.error('Error al capturar vista 3D:', error);
      return Promise.resolve({ ok: false, reason: 'render-error' });
    }
  },

  captureXRFrame: function () {
    const THREE = AFRAME.THREE;
    const renderer = this.el.renderer;
    const gl = renderer.getContext();
    const xrFrame = this.el.frame;
    const session = renderer.xr.getSession();
    const refSpace = renderer.xr.getReferenceSpace();

    const rawW = gl.drawingBufferWidth || window.innerWidth;
    const rawH = gl.drawingBufferHeight || window.innerHeight;
    const maxDim = 1440;
    const scale = Math.min(1, maxDim / Math.max(rawW, rawH));
    const captureW = Math.max(2, Math.round(rawW * scale));
    const captureH = Math.max(2, Math.round(rawH * scale));

    const prevRT = renderer.getRenderTarget();
    const prevXR = renderer.xr.enabled;
    const prevAutoClear = renderer.autoClear;
    const prevClearAlpha = renderer.getClearAlpha();

    let camCanvas = null;
    let sceneCanvas = null;
    let hasCameraFeed = false;

    const rtOptions = {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false
    };
    const captureRT = new THREE.WebGLRenderTarget(captureW, captureH, rtOptions);

    try {
      // 1. Capture live real-world camera feed via WebXR Raw Camera Access if available
      if (xrFrame && session && refSpace && typeof window.XRWebGLBinding === 'function') {
        if (!this.xrBinding || this.xrBindingSession !== session) {
          this.xrBinding = new window.XRWebGLBinding(session, gl);
          this.xrBindingSession = session;
        }

        const viewerPose = xrFrame.getViewerPose(refSpace);
        const view = viewerPose?.views?.[0];
        if (view?.camera && typeof this.xrBinding.getCameraImage === 'function') {
          const cameraTexture = this.xrBinding.getCameraImage(view.camera);
          if (cameraTexture && this.ensureBlitProgram(gl)) {
            const camW = view.camera.width || captureW;
            const camH = view.camera.height || captureH;
            const camAspect = camW / camH;
            const vpAspect = captureW / captureH;
            const uvScaleX = camAspect > vpAspect ? vpAspect / camAspect : 1;
            const uvScaleY = camAspect > vpAspect ? 1 : camAspect / vpAspect;

            renderer.xr.enabled = false;
            renderer.setRenderTarget(captureRT);
            renderer.setClearColor(0x000000, 1);
            renderer.clear(true, true, true);

            gl.viewport(0, 0, captureW, captureH);
            gl.disable(gl.DEPTH_TEST);
            gl.disable(gl.BLEND);
            gl.disable(gl.CULL_FACE);
            gl.disable(gl.SCISSOR_TEST);

            gl.useProgram(this.blitProgram);
            gl.bindBuffer(gl.ARRAY_BUFFER, this.blitVbo);
            gl.enableVertexAttribArray(this.blitPosLoc);
            gl.vertexAttribPointer(this.blitPosLoc, 2, gl.FLOAT, false, 0, 0);

            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, cameraTexture);
            gl.uniform1i(this.blitTexLoc, 0);
            gl.uniform2f(this.blitScaleLoc, uvScaleX, uvScaleY);
            gl.drawArrays(gl.TRIANGLES, 0, 3);

            gl.bindTexture(gl.TEXTURE_2D, null);
            renderer.resetState();

            const camPixels = new Uint8Array(captureW * captureH * 4);
            renderer.readRenderTargetPixels(captureRT, 0, 0, captureW, captureH, camPixels);
            camCanvas = this.copyPixelsToCanvas(camPixels, captureW, captureH, {
              linearToSrgb: false,
              opaque: true
            });
            hasCameraFeed = true;
          }
        }
      }

      // 2. Render 3D scene from the exact active XR camera view
      const xrArrayCam = renderer.xr.getCamera();
      const activeViewCam = xrArrayCam?.cameras?.[0] || xrArrayCam || this.el.camera;

      renderer.xr.enabled = false;
      renderer.autoClear = false;
      renderer.setRenderTarget(captureRT);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, true, true);
      renderer.render(this.el.object3D, activeViewCam);

      const scenePixels = new Uint8Array(captureW * captureH * 4);
      renderer.readRenderTargetPixels(captureRT, 0, 0, captureW, captureH, scenePixels);
      sceneCanvas = this.copyPixelsToCanvas(scenePixels, captureW, captureH, {
        linearToSrgb: true,
        opaque: false
      });
    } catch (error) {
      console.error('Error al capturar frame AR:', error);
    } finally {
      renderer.setClearAlpha(prevClearAlpha);
      renderer.autoClear = prevAutoClear;
      renderer.xr.enabled = prevXR;
      renderer.setRenderTarget(prevRT);
      renderer.resetState();
      captureRT.dispose();
    }

    if (!sceneCanvas) {
      return Promise.resolve({ ok: false, reason: 'capture-failed' });
    }

    const outCanvas = document.createElement('canvas');
    outCanvas.width = captureW;
    outCanvas.height = captureH;
    const outCtx = outCanvas.getContext('2d');
    if (camCanvas) {
      outCtx.drawImage(camCanvas, 0, 0);
    }
    outCtx.drawImage(sceneCanvas, 0, 0);

    return new Promise((resolve) => {
      outCanvas.toBlob(
        (blob) =>
          resolve(blob ? { ok: true, blob, hasCameraFeed } : { ok: false, reason: 'blob-error' }),
        'image/png'
      );
    });
  },

  tock: function () {
    if (!this.pendingResolve) return;
    const resolve = this.pendingResolve;
    this.pendingResolve = null;

    if (!this.el.renderer?.xr?.isPresenting) {
      this.captureDesktop().then(resolve);
      return;
    }

    this.captureXRFrame().then(resolve);
  }
});

const scene = document.querySelector('a-scene');
const mainCameraEl = document.querySelector('#main-camera');
const cameraBgVideo = document.querySelector('#camera-bg');
const skyEl = document.querySelector('#escena-cielo');
const ui = document.querySelector('#ui');
const uiPanel = document.querySelector('.ui-panel');
const loadingIndicator = document.querySelector('#loading-indicator');
const loadingText = document.querySelector('#loading-text');
const arStatus = document.querySelector('#ar-status');
const arButton = document.querySelector('#ar-button');
const rotationButton = document.querySelector('#rotation-button');
const photoModeButton = document.querySelector('#photo-mode-button');
const photoControls = document.querySelector('#photo-controls');
const captureButton = document.querySelector('#capture-button');
const exitPhotoModeButton = document.querySelector('#exit-photo-mode');
const cameraFlash = document.querySelector('#camera-flash');
const captureToast = document.querySelector('#capture-toast');
const marcador = document.querySelector('#marcador');
const destinoMarcador = document.querySelector('#destino-marcador');
const modelo = document.querySelector('#modelo');
const animationButton = document.querySelector('#anima');
const plataforma = document.querySelector('#plataforma');
const shadowCatcher = document.querySelector('#ar-shadow-catcher');
const infoPanel3D = document.querySelector('#info-panel-3d');
const hotspotLayer = document.querySelector('#hotspot-layer');
const hotspotPinsContainer = document.querySelector('#hotspot-pins');
const hotspotAnnouncer = document.querySelector('#hotspot-announcer');
const hotspotsToggleButton = document.querySelector('#hotspots-toggle');
const cameraWorldPos = new AFRAME.THREE.Vector3();
let arSupported = false;
let cameraFallbackSupported = Boolean(navigator.mediaDevices?.getUserMedia);
let cameraARActive = false;
let cameraStream = null;
let arCheckDone = false;
const DEFAULT_MODEL_SCALE = 2.86;
const DEFAULT_CAMERA_Z = 3.5;
let currentCameraZ = DEFAULT_CAMERA_Z;
let modelLoaded = Boolean(modelo.getObject3D('mesh'));
let modelError = false;
const IDLE_ANIMATION = 'Idle';
const MOVE_ANIMATION = 'BallSpin_Jump';
const ACTION_ANIMATION = 'Cursor_Boomerang';

let availableClips = [];
let completedAction = null;
let photoModeActive = false;
let arToastTimer = null;
let throwSoundTimer = null;
let captureToastTimer = null;
let isCapturing = false;
let modeloColocado = false;
let rotationStarted = false;
let rotationRunning = false;
let currentAnimation = IDLE_ANIMATION;
let hotspotsEnabled = true;
let soundEnabled = true;
let activeHotspotId = null;

const SPATIAL_SOUND_FILES = {
  brillo: 'assets/brillo.mp3'
};

function createSpatialAudioController() {
  const THREE = AFRAME.THREE;
  const audioLoader = new THREE.AudioLoader();
  const buffers = new Map();
  const loadingPromises = new Map();
  let listener = null;
  let listenerAttached = false;
  let audioUnlocked = false;
  let idleLoopSound = null;
  let idleLoopTarget = null;

  function ensureListener() {
    if (!listener) {
      listener = new THREE.AudioListener();
    }

    if (!listenerAttached && scene.camera) {
      scene.camera.add(listener);
      listenerAttached = true;
    }

    if (listener.context?.state === 'suspended') {
      listener.context.resume().catch(() => {});
    }

    return listener;
  }

  function attachListenerWhenReady() {
    if (scene.camera) {
      if (listener && !listenerAttached) {
        scene.camera.add(listener);
        listenerAttached = true;
      }
      return;
    }
    scene.addEventListener(
      'camera-set-active',
      () => {
        if (listener && !listenerAttached && scene.camera) {
          scene.camera.add(listener);
          listenerAttached = true;
        }
      },
      { once: true }
    );
  }

  function loadBuffer(key) {
    if (buffers.has(key)) return Promise.resolve(buffers.get(key));
    if (loadingPromises.has(key)) return loadingPromises.get(key);

    const url = SPATIAL_SOUND_FILES[key];
    if (!url) return Promise.resolve(null);

    const promise = new Promise((resolve) => {
      audioLoader.load(
        url,
        (buffer) => {
          buffers.set(key, buffer);
          loadingPromises.delete(key);
          resolve(buffer);
        },
        undefined,
        (error) => {
          console.error(`No se pudo cargar el audio espacial ${url}:`, error);
          loadingPromises.delete(key);
          resolve(null);
        }
      );
    });

    loadingPromises.set(key, promise);
    return promise;
  }

  function preloadAll() {
    Object.keys(SPATIAL_SOUND_FILES).forEach((key) => {
      loadBuffer(key);
    });
  }

  function unlock() {
    audioUnlocked = true;
    ensureListener();
    preloadAll();
  }

  function createJugglingIdleBuffer(ctx) {
    const sampleRate = ctx.sampleRate;
    const duration = 2.4;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    // 6 playful toss-and-catch juggling beats across a seamless 2.4s loop
    const beats = [
      { t: 0.08, freq: 523.25, toss: true },
      { t: 0.48, freq: 659.25, toss: false },
      { t: 0.88, freq: 587.33, toss: true },
      { t: 1.28, freq: 783.99, toss: false },
      { t: 1.68, freq: 659.25, toss: true },
      { t: 2.08, freq: 587.33, toss: false }
    ];

    let lp = 0;
    let bp = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / sampleRate;
      const white = Math.random() * 2 - 1;
      let sample = 0;

      for (let b = 0; b < beats.length; b += 1) {
        const beat = beats[b];
        let dt = t - beat.t;
        if (dt < -duration / 2) dt += duration;
        if (dt > duration / 2) dt -= duration;
        if (dt < 0 || dt > 0.24) continue;

        // Bubbly cartoon pop/boing pitch glide
        const pitchGlide = beat.toss ? 1 + 0.38 * (dt / 0.16) : 1.18 - 0.26 * (dt / 0.16);
        const popEnv = Math.sin(Math.min(1, dt / 0.015) * (Math.PI / 2)) * Math.exp(-dt * 24);
        const pop =
          (Math.sin(2 * Math.PI * beat.freq * pitchGlide * dt) * 0.65 +
            Math.sin(2 * Math.PI * beat.freq * 2 * pitchGlide * dt) * 0.2) *
          popEnv *
          0.34;

        // Soft airy flick/whoosh as each ball rises
        const whooshEnv = Math.exp(-Math.pow((dt - 0.055) / 0.038, 2));
        const cutoff = beat.toss ? 1150 : 820;
        const f = Math.min(0.42, (2 * Math.PI * cutoff) / sampleRate);
        lp += f * (white - lp);
        bp += f * (lp - bp);
        const flick = (lp - bp) * whooshEnv * 0.42;

        sample += pop + flick;
      }

      data[i] = Math.max(-0.9, Math.min(0.9, sample));
    }

    return buffer;
  }

  function createBoomerangThrowBuffer(ctx) {
    const sampleRate = ctx.sampleRate;
    const duration = 2.6;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    // Filtered noise + spinning whoosh envelope for boomerang throw & return
    let lp = 0;
    let bp = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / sampleRate;
      const white = Math.random() * 2 - 1;

      // Initial sharp launch whoosh (0.0s - 0.55s)
      const launchEnv = Math.exp(-Math.pow((t - 0.22) / 0.16, 2));
      // Spinning boomerang flight out & back (0.3s - 2.35s)
      const flightBase =
        t > 0.25 && t < 2.45
          ? Math.sin(((t - 0.25) / 2.2) * Math.PI)
          : 0;
      const spinLfo = 0.5 + 0.5 * Math.sin(2 * Math.PI * (7.5 + 2.5 * Math.sin(t * 1.4)) * t);
      const flightEnv = flightBase * (0.35 + 0.65 * spinLfo);

      // Sweeping resonant bandpass for air-cutting whoosh
      const cutoff = 320 + 1350 * launchEnv + 780 * flightEnv;
      const f = Math.min(0.45, (2 * Math.PI * cutoff) / sampleRate);
      lp += f * (white - lp);
      bp += f * (lp - bp);
      const whoosh = (lp - bp) * (1.8 * launchEnv + 1.15 * flightEnv);

      // Subtle tonal whistle of the spinning cursor
      const whistleFreq = 420 + 260 * launchEnv + 140 * Math.sin(2 * Math.PI * 8 * t);
      const whistle = Math.sin(2 * Math.PI * whistleFreq * t) * (0.14 * launchEnv + 0.08 * flightEnv);

      // Soft catch thump at ~2.35s
      const catchEnv = Math.exp(-Math.pow((t - 2.35) / 0.055, 2));
      const catchTone = Math.sin(2 * Math.PI * (240 - 110 * (t - 2.35)) * t) * 0.28 * catchEnv;

      data[i] = Math.max(-0.95, Math.min(0.95, whoosh + whistle + catchTone));
    }

    return buffer;
  }

  function playBufferAt(buffer, targetEl, { volume = 0.75, playbackRate = 1, refDistance = 1.2 } = {}) {
    if (!soundEnabled || !buffer || !targetEl?.object3D) return;

    const activeListener = ensureListener();
    if (!activeListener) return;

    const sound = new THREE.PositionalAudio(activeListener);
    sound.setBuffer(buffer);
    sound.setRefDistance(refDistance);
    sound.setRolloffFactor(1.4);
    sound.setMaxDistance(12);
    sound.setDistanceModel('inverse');
    if (sound.panner) {
      sound.panner.panningModel = 'HRTF';
    }
    sound.setVolume(volume);
    sound.setPlaybackRate(playbackRate);

    targetEl.object3D.add(sound);
    sound.onEnded = () => {
      sound.isPlaying = false;
      targetEl.object3D?.remove(sound);
      sound.disconnect();
    };
    sound.play();
  }

  async function playAt(key, targetEl, options = {}) {
    if (!soundEnabled || !targetEl?.object3D) return;
    ensureListener();
    const buffer = await loadBuffer(key);
    playBufferAt(buffer, targetEl, options);
  }

  function playThrowAt(targetEl, options = {}) {
    if (!soundEnabled || !targetEl?.object3D) return;
    const activeListener = ensureListener();
    if (!activeListener?.context) return;

    if (!buffers.has('__throw')) {
      buffers.set('__throw', createBoomerangThrowBuffer(activeListener.context));
    }
    playBufferAt(buffers.get('__throw'), targetEl, options);
  }

  function startIdleLoopAt(targetEl, { volume = 0.44, refDistance = 1.1 } = {}) {
    if (!soundEnabled || !audioUnlocked || !targetEl?.object3D) return;

    const activeListener = ensureListener();
    if (!activeListener?.context) return;

    if (idleLoopSound && idleLoopSound.isPlaying && idleLoopTarget === targetEl) {
      return;
    }

    stopIdleLoop();

    if (!buffers.has('__juggling_idle')) {
      buffers.set('__juggling_idle', createJugglingIdleBuffer(activeListener.context));
    }

    const sound = new THREE.PositionalAudio(activeListener);
    sound.setBuffer(buffers.get('__juggling_idle'));
    sound.setLoop(true);
    sound.setRefDistance(refDistance);
    sound.setRolloffFactor(1.5);
    sound.setMaxDistance(10);
    sound.setDistanceModel('inverse');
    if (sound.panner) {
      sound.panner.panningModel = 'HRTF';
    }
    sound.setVolume(volume);

    targetEl.object3D.add(sound);
    sound.play();
    idleLoopSound = sound;
    idleLoopTarget = targetEl;
  }

  function stopIdleLoop() {
    if (!idleLoopSound) return;

    try {
      if (idleLoopSound.isPlaying) {
        idleLoopSound.stop();
      }
    } catch {
      // Ignore Web Audio stop errors if context was already closed
    }

    idleLoopTarget?.object3D?.remove(idleLoopSound);
    idleLoopSound.disconnect();
    idleLoopSound = null;
    idleLoopTarget = null;
  }

  function setEnabled(enabled) {
    soundEnabled = enabled;
    if (!enabled) {
      stopIdleLoop();
    }
    if (listener) {
      listener.setMasterVolume(enabled ? 1 : 0);
    }
  }

  attachListenerWhenReady();
  preloadAll();

  return { unlock, playAt, playThrowAt, startIdleLoopAt, stopIdleLoop, setEnabled };
}

const spatialAudio = createSpatialAudioController();

function shouldPlayIdleSpatialSound() {
  if (document.hidden || !modelLoaded || modelError) return false;
  if (scene.is('ar-mode') && !modeloColocado) return false;
  if (!modelo.object3D?.visible) return false;
  return currentAnimation === resolveClipName(IDLE_ANIMATION, 0);
}

function syncIdleSpatialAudio() {
  if (shouldPlayIdleSpatialSound()) {
    spatialAudio.startIdleLoopAt(modelo, { volume: 0.44, refDistance: 1.1 });
  } else {
    spatialAudio.stopIdleLoop();
  }
}

['pointerdown', 'keydown'].forEach((eventName) => {
  window.addEventListener(
    eventName,
    () => {
      spatialAudio.unlock();
      syncIdleSpatialAudio();
    },
    { once: true, passive: true }
  );
});

document.addEventListener('visibilitychange', () => {
  syncIdleSpatialAudio();
});
let lastSpatialPanelTapTime = 0;
const hotspotPins = new Map();
const hotspotWorldPositions = new Map();

function canShowHotspotsUI() {
  if (!modelLoaded || modelError || photoModeActive) return false;
  if (scene.is('ar-mode') && !modeloColocado) return false;
  return true;
}

function getSpatialPanelComponent() {
  return infoPanel3D?.components?.['spatial-info-panel'] || null;
}

function buildSpatialPanelData(hotspotId) {
  const hotspot = CHARACTER_HOTSPOTS.find((item) => item.id === hotspotId);
  if (!hotspot) return null;

  return {
    id: hotspot.id,
    image: hotspot.image,
    title: hotspot.title,
    description: hotspot.description
  };
}

function syncHotspotActionButton() {}

function setIconButtonState(button, state, label) {
  if (state) {
    button.dataset.state = state;
  }
  if (label) {
    button.setAttribute('aria-label', label);
    button.title = label;
  }
}

function updateHotspotsControlsUI() {
  const available = canShowHotspotsUI();
  const label = hotspotsEnabled ? 'Ocultar puntos' : 'Mostrar puntos';
  hotspotsToggleButton.hidden = !available;
  hotspotsToggleButton.setAttribute('aria-pressed', String(hotspotsEnabled));
  setIconButtonState(hotspotsToggleButton, hotspotsEnabled ? 'on' : 'off', label);

  if (!available || !hotspotsEnabled) {
    hotspotLayer.hidden = true;
    closeHotspotCard({ restoreFocus: false });
  }
}

function renderHotspotCard(hotspotId) {
  const data = buildSpatialPanelData(hotspotId);
  if (!data) return;

  activeHotspotId = data.id;

  hotspotPins.forEach((pin, id) => {
    const isActive = id === data.id;
    pin.classList.toggle('is-active', isActive);
    pin.setAttribute('aria-expanded', String(isActive));
  });

  const panel = getSpatialPanelComponent();
  panel?.setContent(data);

  if (hotspotAnnouncer) {
    hotspotAnnouncer.textContent = `${data.title}. ${data.description}`;
  }

  spatialAudio.playAt('brillo', modelo, { volume: 0.5, playbackRate: 1.35 });
}

function closeHotspotCard({ restoreFocus = false } = {}) {
  const previousId = activeHotspotId;
  activeHotspotId = null;

  hotspotPins.forEach((pin) => {
    pin.classList.remove('is-active');
    pin.setAttribute('aria-expanded', 'false');
  });

  getSpatialPanelComponent()?.setContent(null);

  if (restoreFocus && previousId) {
    hotspotPins.get(previousId)?.focus();
  }
}

function stepHotspot(delta) {
  if (!CHARACTER_HOTSPOTS.length) return;
  const currentIndex = CHARACTER_HOTSPOTS.findIndex((item) => item.id === activeHotspotId);
  const nextIndex =
    currentIndex === -1
      ? 0
      : (currentIndex + delta + CHARACTER_HOTSPOTS.length) % CHARACTER_HOTSPOTS.length;
  renderHotspotCard(CHARACTER_HOTSPOTS[nextIndex].id);
}

function executeActiveHotspotAction() {
  const hotspot = CHARACTER_HOTSPOTS.find((item) => item.id === activeHotspotId);
  if (!hotspot?.action) return;

  if (hotspot.action.type === 'play-action') {
    triggerActionAnimation();
  } else if (hotspot.action.type === 'toggle-rotation') {
    toggleRotation();
  }
}

function initHotspotPins() {
  hotspotPinsContainer.replaceChildren();
  hotspotPins.clear();
  hotspotWorldPositions.clear();

  CHARACTER_HOTSPOTS.forEach((hotspot) => {
    hotspotWorldPositions.set(hotspot.id, new AFRAME.THREE.Vector3());

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'hotspot-pin';
    button.dataset.hotspotId = hotspot.id;
    button.hidden = true;
    button.setAttribute('aria-label', `Ver información 3D: ${hotspot.title}`);
    button.setAttribute('aria-expanded', 'false');

    const dotSpan = document.createElement('span');
    dotSpan.className = 'hotspot-pin-dot';
    dotSpan.setAttribute('aria-hidden', 'true');

    const labelSpan = document.createElement('span');
    labelSpan.className = 'hotspot-pin-label';
    labelSpan.textContent = hotspot.shortLabel;

    button.append(dotSpan, labelSpan);
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      if (activeHotspotId === hotspot.id) {
        closeHotspotCard();
      } else {
        renderHotspotCard(hotspot.id);
      }
    });

    hotspotPinsContainer.appendChild(button);
    hotspotPins.set(hotspot.id, button);
  });
}

hotspotManager = {
  shouldDisplayPins: () => canShowHotspotsUI() && hotspotsEnabled,
  setLayerVisibility: (visible) => {
    if (hotspotLayer.hidden === visible) {
      hotspotLayer.hidden = !visible;
    }
  },
  getPinElement: (id) => hotspotPins.get(id),
  setPinWorldPosition: (id, worldVec) => {
    const stored = hotspotWorldPositions.get(id);
    if (stored) stored.copy(worldVec);
  },
  getActivePinWorldPosition: () => {
    if (!activeHotspotId) return null;
    return hotspotWorldPositions.get(activeHotspotId) || null;
  }
};

initHotspotPins();

hotspotsToggleButton.addEventListener('click', () => {
  hotspotsEnabled = !hotspotsEnabled;
  updateHotspotsControlsUI();
});

document.addEventListener('keydown', (event) => {
  if (!activeHotspotId) return;
  if (event.key === 'Escape') {
    closeHotspotCard({ restoreFocus: true });
  } else if (event.key === 'ArrowRight') {
    stepHotspot(1);
  } else if (event.key === 'ArrowLeft') {
    stepHotspot(-1);
  }
});

function isInteractiveUIElement(target) {
  return target instanceof Element && Boolean(target.closest('button, .ui-panel, .photo-controls'));
}

const activePointers = new Map();
const groundRaycaster = new AFRAME.THREE.Raycaster();
const groundPointerNdc = new AFRAME.THREE.Vector2();
const virtualGroundPlane = new AFRAME.THREE.Plane(new AFRAME.THREE.Vector3(0, 1, 0), 0);
const virtualGroundHit = new AFRAME.THREE.Vector3();

let canvasPointerDown = null;
let lastDragX = 0;
let isDraggingModel = false;
let pinchStartDistance = 0;
let pinchStartScale = DEFAULT_MODEL_SCALE;
let pinchStartCameraZ = DEFAULT_CAMERA_Z;

function getPinchDistance() {
  const pts = Array.from(activePointers.values());
  if (pts.length < 2) return 0;
  return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
}

function raycastVirtualGround(clientX, clientY) {
  const camera = scene.camera;
  const rect = scene.canvas?.getBoundingClientRect();
  const width = rect?.width || window.innerWidth;
  const height = rect?.height || window.innerHeight;
  if (!camera || !width || !height) return null;

  const localX = rect ? clientX - rect.left : clientX;
  const localY = rect ? clientY - rect.top : clientY;
  groundPointerNdc.set((localX / width) * 2 - 1, -(localY / height) * 2 + 1);
  groundRaycaster.setFromCamera(groundPointerNdc, camera);

  if (!groundRaycaster.ray.intersectPlane(virtualGroundPlane, virtualGroundHit)) {
    return null;
  }

  // Keep destination comfortably inside visible camera framing
  if (virtualGroundHit.z > -0.8 || virtualGroundHit.z < -7.5) return null;
  virtualGroundHit.x = AFRAME.THREE.MathUtils.clamp(virtualGroundHit.x, -2.6, 2.6);
  virtualGroundHit.z = AFRAME.THREE.MathUtils.clamp(virtualGroundHit.z, -6.5, -0.9);
  virtualGroundHit.y = 0;
  return virtualGroundHit.clone();
}

window.addEventListener('pointermove', (event) => {
  const panel = getSpatialPanelComponent();
  if (panel && activeHotspotId) {
    if (isInteractiveUIElement(event.target)) {
      panel.setHoveredZone(null);
    } else {
      const hit = panel.raycastClientPoint(event.clientX, event.clientY);
      panel.setHoveredZone(hit?.zoneId || null);
    }
  }

  if (scene.is('ar-mode') || !activePointers.has(event.pointerId)) return;

  activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

  if (activePointers.size === 2 && pinchStartDistance > 10) {
    const dist = getPinchDistance();
    const factor = dist / pinchStartDistance;
    isDraggingModel = true;

    if (cameraARActive) {
      const nextScale = AFRAME.THREE.MathUtils.clamp(pinchStartScale * factor, 1.0, 4.2);
      modelo.object3D.scale.setScalar(nextScale);
    } else if (mainCameraEl) {
      currentCameraZ = AFRAME.THREE.MathUtils.clamp(pinchStartCameraZ / factor, 1.8, 6.0);
      mainCameraEl.object3D.position.z = currentCameraZ;
    }
    return;
  }

  if (activePointers.size === 1 && canvasPointerDown) {
    const totalDist = Math.hypot(
      event.clientX - canvasPointerDown.x,
      event.clientY - canvasPointerDown.y
    );
    if (totalDist >= 8) {
      isDraggingModel = true;
      const dx = event.clientX - lastDragX;
      modelo.components['walk-to-target']?.stop(false);
      stopRotation();
      modelo.object3D.rotation.y += dx * 0.011;
    }
    lastDragX = event.clientX;
  }
});

window.addEventListener('pointerdown', (event) => {
  if (isInteractiveUIElement(event.target)) {
    canvasPointerDown = null;
    return;
  }

  activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

  if (activePointers.size === 1) {
    canvasPointerDown = { x: event.clientX, y: event.clientY, time: performance.now() };
    lastDragX = event.clientX;
    isDraggingModel = false;
  } else if (activePointers.size === 2) {
    pinchStartDistance = getPinchDistance();
    pinchStartScale = modelo.object3D.scale.y || DEFAULT_MODEL_SCALE;
    pinchStartCameraZ = currentCameraZ;
    isDraggingModel = true;
  }
});

function clearPointer(pointerId) {
  activePointers.delete(pointerId);
  if (activePointers.size < 2) {
    pinchStartDistance = 0;
  }
  if (activePointers.size === 0) {
    isDraggingModel = false;
  }
}

window.addEventListener('pointercancel', (event) => {
  clearPointer(event.pointerId);
  canvasPointerDown = null;
});

window.addEventListener('pointerup', (event) => {
  const downInfo = canvasPointerDown;
  const wasDragging = isDraggingModel;
  clearPointer(event.pointerId);

  if (!downInfo || activePointers.size > 0) return;
  canvasPointerDown = null;

  const dist = Math.hypot(event.clientX - downInfo.x, event.clientY - downInfo.y);
  if (wasDragging || dist >= 10) return;

  if (activeHotspotId) {
    const panel = getSpatialPanelComponent();
    const hit = panel?.raycastClientPoint(event.clientX, event.clientY);
    if (hit?.hitPanel) {
      lastSpatialPanelTapTime = performance.now();
      if (hit.zoneId === 'close') {
        closeHotspotCard({ restoreFocus: false });
      } else if (hit.zoneId === 'prev') {
        stepHotspot(-1);
      } else if (hit.zoneId === 'next') {
        stepHotspot(1);
      } else if (hit.zoneId === 'action') {
        executeActiveHotspotAction();
      }
      return;
    }

    closeHotspotCard();
    return;
  }

  if (cameraARActive && !photoModeActive) {
    const groundTarget = raycastVirtualGround(event.clientX, event.clientY);
    if (groundTarget) {
      stopRotation();
      animationButton.disabled = false;
      modelo.components['walk-to-target']?.walkTo(groundTarget);
    }
  }
});

window.addEventListener(
  'wheel',
  (event) => {
    if (scene.is('ar-mode') || isInteractiveUIElement(event.target)) return;
    if (cameraARActive) {
      const nextScale = AFRAME.THREE.MathUtils.clamp(
        modelo.object3D.scale.y * (event.deltaY > 0 ? 0.94 : 1.06),
        1.0,
        4.2
      );
      modelo.object3D.scale.setScalar(nextScale);
    } else if (mainCameraEl) {
      currentCameraZ = AFRAME.THREE.MathUtils.clamp(
        currentCameraZ + event.deltaY * 0.0025,
        1.8,
        6.0
      );
      mainCameraEl.object3D.position.z = currentCameraZ;
    }
  },
  { passive: true }
);

function setPhotoMode(active) {
  photoModeActive = active;
  uiPanel.hidden = active;
  photoControls.hidden = !active;
  updateHotspotsControlsUI();
}

function showCaptureToast(message) {
  if (!captureToast) return;
  if (captureToastTimer !== null) {
    clearTimeout(captureToastTimer);
    captureToastTimer = null;
  }
  captureToast.textContent = message;
  captureToast.hidden = false;
  captureToastTimer = window.setTimeout(() => {
    captureToast.hidden = true;
    captureToastTimer = null;
  }, 2800);
}

function triggerCameraFlash() {
  if (!cameraFlash) return;
  cameraFlash.classList.remove('is-flashing');
  void cameraFlash.offsetWidth;
  cameraFlash.classList.add('is-flashing');
  cameraFlash.addEventListener(
    'animationend',
    () => cameraFlash.classList.remove('is-flashing'),
    { once: true }
  );
}

function downloadCapturedBlob(blob) {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(
    now.getHours()
  )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const filename = `xrgaleria-${stamp}.png`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function handleScreenshotCapture() {
  if (isCapturing) return;

  const capturer = scene.components?.['ar-screenshot-capturer'];
  if (!capturer) {
    showCaptureToast('No se pudo iniciar la captura.');
    return;
  }

  isCapturing = true;
  captureButton.disabled = true;
  spatialAudio.unlock();

  try {
    const result = await capturer.requestCapture();
    if (result?.ok && result.blob) {
      triggerCameraFlash();
      spatialAudio.playAt('brillo', modelo, { volume: 0.65, playbackRate: 1.45 });
      downloadCapturedBlob(result.blob);
      if (scene.is('ar-mode') && !result.hasCameraFeed) {
        showCaptureToast('Captura guardada (personaje PNG; este navegador no expone la cámara AR).');
      } else {
        showCaptureToast('Captura de pantalla guardada.');
      }
    } else {
      showCaptureToast('No se pudo guardar la captura. Inténtalo de nuevo.');
    }
  } finally {
    isCapturing = false;
    captureButton.disabled = false;
  }
}

function clearThrowSoundTimer() {
  if (throwSoundTimer !== null) {
    clearTimeout(throwSoundTimer);
    throwSoundTimer = null;
  }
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

function isInAnyARMode() {
  return scene.is('ar-mode') || cameraARActive;
}

function updateControlsVisibility() {
  if (isInAnyARMode()) {
    rotationButton.hidden = true;
    photoModeButton.hidden = false;
    animationButton.hidden = false;
    uiPanel.classList.remove('is-ar-ready');
    return;
  }

  if (arCheckDone && !arSupported && !cameraFallbackSupported) {
    rotationButton.hidden = false;
    photoModeButton.hidden = false;
    animationButton.hidden = false;
    uiPanel.classList.remove('is-ar-ready');
    return;
  }

  if (arCheckDone && !arSupported && cameraFallbackSupported) {
    rotationButton.hidden = false;
    photoModeButton.hidden = false;
    animationButton.hidden = false;
    uiPanel.classList.remove('is-ar-ready');
    return;
  }

  rotationButton.hidden = true;
  photoModeButton.hidden = false;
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
  updateHotspotsControlsUI();

  if (isInAnyARMode()) return;

  if (!arCheckDone) {
    arButton.disabled = true;
    setIconButtonState(arButton, 'loading', 'Comprobando AR…');
    return;
  }

  if (!arSupported && !cameraFallbackSupported) {
    arButton.disabled = true;
    setIconButtonState(arButton, 'unavailable', 'AR no disponible');
    return;
  }

  if (modelError) {
    arButton.disabled = true;
    setIconButtonState(arButton, 'unavailable', 'Error al cargar modelo');
    return;
  }

  if (!modelLoaded) {
    arButton.disabled = true;
    setIconButtonState(arButton, 'loading', 'Cargando modelo…');
    return;
  }

  arButton.disabled = false;
  setIconButtonState(
    arButton,
    'ready',
    arSupported ? 'Iniciar AR' : 'Iniciar Modo Cámara AR'
  );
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
      if ('envMapIntensity' in mat) {
        mat.envMapIntensity = 0.25;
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

captureButton.addEventListener('click', () => {
  handleScreenshotCapture();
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
  syncIdleSpatialAudio();
}

function stopRotation() {
  if (!rotationRunning) return;

  modelo.setAttribute('rotation-controller', 'active', false);
  rotationRunning = false;
  setIconButtonState(
    rotationButton,
    'idle',
    rotationStarted ? 'Reanudar rotación' : 'Iniciar rotación'
  );
  syncHotspotActionButton();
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

async function enterCameraAR() {
  if (cameraARActive) return;

  arButton.disabled = true;
  showARStatus('Activando cámara AR…', true);

  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      },
      audio: false
    });

    cameraBgVideo.srcObject = cameraStream;
    cameraBgVideo.hidden = false;
    await cameraBgVideo.play();

    cameraARActive = true;
    document.body.classList.add('is-camera-ar');

    if (scene.renderer) {
      scene.renderer.setClearColor(0x000000, 0);
    }

    stopRotation();
    clearThrowSoundTimer();
    modelo.components['walk-to-target']?.stop(false);
    setModelAnimation(IDLE_ANIMATION);
    animationButton.disabled = false;

    if (skyEl) skyEl.setAttribute('visible', false);
    plataforma.setAttribute('visible', false);
    marcador.setAttribute('visible', false);
    destinoMarcador.setAttribute('visible', false);

    modelo.object3D.position.set(0, 0, -2.2);
    modelo.object3D.rotation.set(0, 0, 0);
    modelo.object3D.scale.setScalar(2.25);
    modelo.setAttribute('visible', true);
    modelo.object3D.visible = true;

    if (mainCameraEl) {
      currentCameraZ = DEFAULT_CAMERA_Z;
      mainCameraEl.object3D.position.set(0, 1.35, currentCameraZ);
      mainCameraEl.object3D.rotation.set(0, 0, 0);
    }

    updateShadowCatcherPosition(modelo.object3D.position);
    shadowCatcher.setAttribute('visible', true);

    setIconButtonState(arButton, 'exit', 'Salir de Modo Cámara AR');
    arButton.disabled = false;
    updateControlsVisibility();
    updateHotspotsControlsUI();
    uiPanel.classList.remove('is-start-screen');
    showARStatus('Toca para mover a Blinky, arrastra para girar o pellizca para ajustar tamaño.');
    spatialAudio.unlock();
    spatialAudio.playAt('brillo', modelo, { volume: 0.8, playbackRate: 1 });
    syncIdleSpatialAudio();
  } catch (error) {
    console.error('No se pudo activar la cámara AR:', error);
    exitCameraAR({ keepStatus: true });
    showARStatus(
      'No se pudo abrir la cámara. Comprueba los permisos o ábrelo en Chrome (Android) / Safari (iPhone).'
    );
    arButton.disabled = false;
  }
}

function exitCameraAR({ keepStatus = false } = {}) {
  if (cameraStream) {
    cameraStream.getTracks().forEach((track) => track.stop());
    cameraStream = null;
  }

  if (cameraBgVideo) {
    cameraBgVideo.pause();
    cameraBgVideo.srcObject = null;
    cameraBgVideo.hidden = true;
  }

  cameraARActive = false;
  document.body.classList.remove('is-camera-ar');
  setPhotoMode(false);
  clearThrowSoundTimer();
  stopRotation();
  modelo.components['walk-to-target']?.stop(false);
  setModelAnimation(IDLE_ANIMATION);
  animationButton.disabled = false;

  if (skyEl) skyEl.setAttribute('visible', true);
  plataforma.setAttribute('position', '0 -0.06 -2');
  plataforma.setAttribute('visible', true);
  shadowCatcher.setAttribute('visible', false);
  marcador.setAttribute('visible', false);
  destinoMarcador.setAttribute('visible', false);

  modelo.object3D.position.set(0, 0, -2);
  modelo.object3D.rotation.set(0, 0, 0);
  modelo.object3D.scale.setScalar(DEFAULT_MODEL_SCALE);
  modelo.setAttribute('visible', true);
  modelo.object3D.visible = true;

  if (mainCameraEl) {
    currentCameraZ = DEFAULT_CAMERA_Z;
    mainCameraEl.object3D.position.set(0, 1.35, currentCameraZ);
  }

  updateLoadingAndARButton();
  uiPanel.classList.add('is-start-screen');
  if (!keepStatus) {
    arStatus.hidden = true;
  }
  syncIdleSpatialAudio();
}

window.addEventListener('pagehide', () => {
  if (cameraARActive) {
    exitCameraAR({ keepStatus: true });
  }
});

async function checkARSupport() {
  if (!navigator.xr) {
    arSupported = false;
    arCheckDone = true;
    updateLoadingAndARButton();
    if (cameraFallbackSupported) {
      showARStatus('Toca AR para activar el Modo Cámara compatible con este dispositivo.');
    } else {
      showARStatus('AR no está disponible. Puedes explorar al personaje en 3D interactivo.');
    }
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
    if (cameraFallbackSupported) {
      showARStatus('Toca AR para activar el Modo Cámara compatible con este dispositivo.');
    } else {
      showARStatus('No se pudo comprobar AR. Puedes explorar al personaje en 3D interactivo.');
    }
    showFallbackControls();
    return;
  }

  arCheckDone = true;

  if (!arSupported) {
    updateLoadingAndARButton();
    if (cameraFallbackSupported) {
      showARStatus('Toca AR para activar el Modo Cámara compatible con este dispositivo.');
    } else {
      showARStatus('Este dispositivo no admite AR. Explora al personaje girándolo en 3D.');
    }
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

  if (cameraARActive) {
    exitCameraAR();
    return;
  }

  if (!arSupported) {
    if (cameraFallbackSupported) {
      await enterCameraAR();
    } else {
      showARStatus('Este dispositivo o navegador no admite cámara ni AR.');
    }
    return;
  }

  arButton.disabled = true;
  showARStatus('Iniciando AR…', true);

  try {
    await scene.enterVR(true);
  } catch (error) {
    console.error('No se pudo iniciar el modo AR:', error);
    if (cameraFallbackSupported) {
      await enterCameraAR();
      return;
    }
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
  clearThrowSoundTimer();
  stopRotation();
  modelo.components['walk-to-target']?.stop(false);
  setModelAnimation(IDLE_ANIMATION);
  animationButton.disabled = false;

  setIconButtonState(arButton, 'exit', 'Salir de AR');
  arButton.disabled = false;
  updateControlsVisibility();
  updateHotspotsControlsUI();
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
  if (performance.now() - lastSpatialPanelTapTime < 250) return;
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
    spatialAudio.playAt('brillo', modelo, { volume: 0.85, playbackRate: 1 });
    syncIdleSpatialAudio();
    updateControlsVisibility();
    updateHotspotsControlsUI();
    uiPanel.classList.remove('is-start-screen');
    return;
  }

  stopRotation();
  animationButton.disabled = false;
  modelo.components['walk-to-target']?.walkTo(targetPos);
});

scene.addEventListener('exit-vr', () => {
  modeloColocado = false;
  clearThrowSoundTimer();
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
  syncIdleSpatialAudio();
});

function toggleRotation() {
  if (!rotationStarted) {
    modelo.components['walk-to-target']?.stop(false);
    modelo.setAttribute('rotation-controller', 'active', true);
    rotationStarted = true;
    rotationRunning = true;
    setIconButtonState(rotationButton, 'running', 'Detener rotación');
    spatialAudio.playAt('brillo', modelo, { volume: 0.45, playbackRate: 1.08 });
  } else if (rotationRunning) {
    stopRotation();
  } else {
    modelo.components['walk-to-target']?.stop(false);
    modelo.setAttribute('rotation-controller', 'active', true);
    rotationRunning = true;
    setIconButtonState(rotationButton, 'running', 'Detener rotación');
    spatialAudio.playAt('brillo', modelo, { volume: 0.45, playbackRate: 1.08 });
  }
  syncHotspotActionButton();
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
  clearThrowSoundTimer();
  spatialAudio.playAt('brillo', destinoMarcador, { volume: 0.6, playbackRate: 1.3 });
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
  spatialAudio.playAt('brillo', modelo, { volume: 0.55, playbackRate: 1.05 });
  if (scene.is('ar-mode')) {
    showARStatus('Personaje en posición. Toca otro lugar de la superficie para moverlo.');
  } else if (cameraARActive) {
    showARStatus('Toca para mover a Blinky, arrastra para girar o pellizca para ajustar tamaño.');
  }
});

modelo.addEventListener('walk-cancelled', () => {
  destinoMarcador.setAttribute('visible', false);
  if (currentAnimation === MOVE_ANIMATION) {
    setModelAnimation(IDLE_ANIMATION, { loop: 'repeat' });
  }
});

function triggerActionAnimation() {
  const actionClip = resolveClipName(ACTION_ANIMATION, availableClips.length > 1 ? 1 : 0);
  if (currentAnimation === actionClip) return;

  modelo.components['walk-to-target']?.stop(false);
  clearThrowSoundTimer();
  completedAction?.stop();
  completedAction = null;
  animationButton.disabled = true;
  syncHotspotActionButton();
  spatialAudio.unlock();
  setModelAnimation(actionClip, { loop: 'once', clampWhenFinished: true });
  throwSoundTimer = window.setTimeout(() => {
    throwSoundTimer = null;
    if (currentAnimation !== actionClip) return;
    spatialAudio.playThrowAt(modelo, { volume: 0.9, playbackRate: 1 });
  }, 3000);
}

animationButton.addEventListener('click', triggerActionAnimation);

modelo.addEventListener('animation-finished', (event) => {
  const actionClip = resolveClipName(ACTION_ANIMATION, availableClips.length > 1 ? 1 : 0);
  if (currentAnimation !== actionClip) return;

  clearThrowSoundTimer();
  completedAction = event.detail?.action || null;
  setModelAnimation(resolveClipName(IDLE_ANIMATION, 0), {
    loop: 'repeat',
    clampWhenFinished: true
  });
  animationButton.disabled = false;
  setIconButtonState(animationButton, 'idle', 'Cambiar animación');
  syncHotspotActionButton();
});
