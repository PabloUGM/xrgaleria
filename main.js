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
    anchorOffset: [-0.01, 0.02, 0.01],
    pinOffset: [-0.07, 0.14, 0.02],
    localAnchor: [0, 0.54, 0.02],
    localPin: [-0.06, 0.67, 0.03],
    badge: 'Diseño de personaje',
    title: 'Cresta de llama',
    subtitle: 'Identidad visual y silueta',
    description:
      'La cresta superior en forma de llama corona la cabeza de Blinky y aporta dinamismo a su silueta, haciendo que destaque desde cualquier ángulo en la experiencia.',
    specs: [
      { label: 'Rigging', value: '3 huesos (Hair_01–03)' },
      { label: 'Estilo', value: 'Personaje 3D estilizado' }
    ]
  },
  {
    id: 'cursor',
    shortLabel: 'Cursor',
    bone: 'Eyebrow_Cursor',
    anchorOffset: [0.02, 0.02, 0.02],
    pinOffset: [0.22, 0.11, 0.04],
    localAnchor: [0.11, 0.42, 0.14],
    localPin: [0.31, 0.51, 0.16],
    badge: 'Animación especial',
    title: 'Cursor Boomerang',
    subtitle: 'Rasgo interactivo principal',
    description:
      'El triángulo azul sobre el ojo representa un cursor digital. Al activar la animación de acción, Blinky lo lanza como boomerang antes de regresar a su postura de espera.',
    specs: [
      { label: 'Clip 3D', value: 'Cursor_Boomerang' },
      { label: 'Elemento', value: 'Eyebrow_Cursor' }
    ],
    action: {
      type: 'play-action',
      label: 'Probar animación'
    }
  },
  {
    id: 'ojos',
    shortLabel: 'Ojos',
    bone: 'Eye_R',
    anchorOffset: [-0.04, 0.02, 0.03],
    pinOffset: [-0.27, 0.14, 0.04],
    localAnchor: [-0.09, 0.34, 0.14],
    localPin: [-0.32, 0.46, 0.14],
    badge: 'Expresión facial',
    title: 'Ojos expresivos',
    subtitle: 'Mirada curiosa y articulada',
    description:
      'Sus ojos asimétricos con pupilas geométricas refuerzan el carácter curioso y cercano del personaje, manteniendo expresividad constante durante el ciclo Idle.',
    specs: [
      { label: 'Rig facial', value: 'Eye_L / Eye_R + Pupilas' },
      { label: 'Ciclo base', value: 'Idle continuo' }
    ]
  },
  {
    id: 'cuerpo',
    shortLabel: 'Cuerpo',
    bone: 'UpperArm_L',
    anchorOffset: [0.04, 0.02, 0.02],
    pinOffset: [0.23, 0.08, 0.04],
    localAnchor: [0.16, 0.27, 0.04],
    localPin: [0.35, 0.33, 0.06],
    badge: 'Producción WebAR',
    title: 'Cuerpo y desplazamiento',
    subtitle: 'Optimizado para Galería Aumentada',
    description:
      'Modelado, texturizado y riggeado para la exposición Galería Aumentada. En modo AR puede ubicarse sobre superficies reales y desplazarse con un salto giratorio.',
    specs: [
      { label: 'Formato', value: 'GLB / glTF + HDRI' },
      { label: 'Movimiento', value: 'BallSpin_Jump' }
    ],
    action: {
      type: 'toggle-rotation',
      label: 'Iniciar rotación'
    }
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
      const connector = hotspotManager.getConnectorElements(hotspot.id);
      if (!pin) return;

      const bone = this.bones.get(hotspot.id);
      this.computeWorldPoint(
        bone,
        hotspot.pinOffset,
        hotspot.localPin,
        modelObj,
        this.pinWorldPos
      );
      this.computeWorldPoint(
        bone,
        hotspot.anchorOffset,
        hotspot.localAnchor,
        modelObj,
        this.anchorWorldPos
      );

      hotspotManager.setPinWorldPosition(hotspot.id, this.pinWorldPos);

      const pointDist = this.cameraPos.distanceTo(this.pinWorldPos);
      this.projectedPin.copy(this.pinWorldPos).project(activeCamera);
      this.projectedAnchor.copy(this.anchorWorldPos).project(activeCamera);

      const inFront = this.projectedPin.z >= -1 && this.projectedPin.z <= 1;
      const inView =
        inFront &&
        this.projectedPin.x >= -1.12 &&
        this.projectedPin.x <= 1.12 &&
        this.projectedPin.y >= -1.12 &&
        this.projectedPin.y <= 1.12;

      if (!inView) {
        pin.hidden = true;
        if (connector) {
          connector.line.style.display = 'none';
          connector.dot.style.display = 'none';
        }
        return;
      }

      const pinX = (this.projectedPin.x * 0.5 + 0.5) * width;
      const pinY = (-this.projectedPin.y * 0.5 + 0.5) * height;
      const isBack = pointDist > centerDist + 0.18;

      pin.hidden = false;
      pin.classList.toggle('is-back', isBack);
      pin.style.transform = `translate3d(${pinX.toFixed(1)}px, ${pinY.toFixed(1)}px, 0)`;

      if (connector) {
        const anchorInFront = this.projectedAnchor.z >= -1 && this.projectedAnchor.z <= 1;
        const anchorX = (this.projectedAnchor.x * 0.5 + 0.5) * width;
        const anchorY = (-this.projectedAnchor.y * 0.5 + 0.5) * height;
        const dx = pinX - anchorX;
        const dy = pinY - anchorY;
        const dist = Math.hypot(dx, dy);

        if (anchorInFront && dist > 20) {
          const trim = 18;
          const endX = pinX - (dx / dist) * trim;
          const endY = pinY - (dy / dist) * trim;

          connector.line.style.display = '';
          connector.line.setAttribute('x1', anchorX.toFixed(1));
          connector.line.setAttribute('y1', anchorY.toFixed(1));
          connector.line.setAttribute('x2', endX.toFixed(1));
          connector.line.setAttribute('y2', endY.toFixed(1));
          connector.line.classList.toggle('is-back', isBack);

          connector.dot.style.display = '';
          connector.dot.setAttribute('cx', anchorX.toFixed(1));
          connector.dot.setAttribute('cy', anchorY.toFixed(1));
          connector.dot.classList.toggle('is-back', isBack);
        } else {
          connector.line.style.display = 'none';
          connector.dot.style.display = 'none';
        }
      }
    });
  }
});

AFRAME.registerComponent('spatial-info-panel', {
  init: function () {
    const THREE = AFRAME.THREE;

    this.canvasWidth = 1024;
    this.canvasHeight = 620;
    this.panelWidth = 1.92;
    this.panelHeight = 1.16;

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
    this.backplateCanvas.width = 512;
    this.backplateCanvas.height = 310;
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

    this.nodeMaterial = new THREE.MeshBasicMaterial({
      color: 0xf472b6,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide
    });
    this.bottomNode = new THREE.Mesh(new THREE.CircleGeometry(0.032, 24), this.nodeMaterial);
    this.bottomNode.position.set(0, -this.panelHeight / 2 - 0.035, 0.004);
    this.panelGroup.add(this.bottomNode);

    const tetherPositions = new Float32Array(6);
    this.tetherGeometry = new THREE.BufferGeometry();
    this.tetherGeometry.setAttribute('position', new THREE.BufferAttribute(tetherPositions, 3));
    this.tetherMaterial = new THREE.LineBasicMaterial({
      color: 0xf472b6,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    this.tetherLine = new THREE.Line(this.tetherGeometry, this.tetherMaterial);
    this.tetherLine.frustumCulled = false;
    this.tetherLine.visible = false;

    const attachTether = () => {
      this.el.sceneEl?.object3D.add(this.tetherLine);
      const maxAniso = this.el.sceneEl?.renderer?.capabilities?.getMaxAnisotropy?.();
      if (maxAniso) {
        this.texture.anisotropy = Math.min(8, maxAniso);
      }
    };
    if (this.el.sceneEl?.hasLoaded) {
      attachTether();
    } else {
      this.el.sceneEl?.addEventListener('loaded', attachTether, { once: true });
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
    this.tetherLine.parent?.remove(this.tetherLine);
    this.panelMesh.geometry.dispose();
    this.panelMaterial.dispose();
    this.backplateMesh.geometry.dispose();
    this.backplateMaterial.dispose();
    this.bottomNode.geometry.dispose();
    this.nodeMaterial.dispose();
    this.tetherGeometry.dispose();
    this.tetherMaterial.dispose();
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

  renderCanvas: function () {
    const data = this.currentData;
    if (!data) return;

    const ctx = this.ctx;
    const W = this.canvasWidth;
    const H = this.canvasHeight;
    const padX = 48;
    const fontFamily =
      'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

    this.hitZones = [];
    ctx.clearRect(0, 0, W, H);

    // Main spatial frosted-glass card
    drawRoundedRectPath(ctx, 14, 14, W - 28, H - 28, 44);
    const bgGrad = ctx.createLinearGradient(0, 14, 0, H - 14);
    bgGrad.addColorStop(0, 'rgba(18, 28, 52, 0.94)');
    bgGrad.addColorStop(1, 'rgba(10, 17, 34, 0.95)');
    ctx.fillStyle = bgGrad;
    ctx.fill();

    // Subtle top specular highlight
    ctx.save();
    drawRoundedRectPath(ctx, 14, 14, W - 28, H - 28, 44);
    ctx.clip();
    const sheen = ctx.createLinearGradient(0, 14, 0, 210);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.09)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(14, 14, W - 28, 200);

    // Luminous top accent bar
    const accentGrad = ctx.createLinearGradient(padX, 0, W - padX, 0);
    accentGrad.addColorStop(0, '#ec4899');
    accentGrad.addColorStop(0.55, '#f472b6');
    accentGrad.addColorStop(1, '#38bdf8');
    ctx.fillStyle = accentGrad;
    ctx.fillRect(padX, 14, W - padX * 2, 5);
    ctx.restore();

    // Crisp outer glass rim
    drawRoundedRectPath(ctx, 14, 14, W - 28, H - 28, 44);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.stroke();

    // Header: category pill
    const badgeText = data.badge.toUpperCase();
    ctx.font = `700 20px ${fontFamily}`;
    const badgeWidth = Math.ceil(ctx.measureText(badgeText).width) + 38;
    const badgeY = 48;
    const badgeH = 42;

    drawRoundedRectPath(ctx, padX, badgeY, badgeWidth, badgeH, 21);
    ctx.fillStyle = 'rgba(244, 114, 182, 0.17)';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = 'rgba(244, 114, 182, 0.48)';
    ctx.stroke();

    ctx.fillStyle = '#fbcfe8';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(badgeText, padX + 19, badgeY + badgeH / 2 + 1);

    // Header: step indicator
    ctx.font = `600 22px ${fontFamily}`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(data.stepText, padX + badgeWidth + 18, badgeY + badgeH / 2 + 1);

    // Header: close button
    const closeSize = 54;
    const closeX = W - padX - closeSize;
    const closeY = 42;
    const closeHovered = this.hoveredZone === 'close';
    drawRoundedRectPath(ctx, closeX, closeY, closeSize, closeSize, closeSize / 2);
    ctx.fillStyle = closeHovered ? 'rgba(244, 114, 182, 0.28)' : 'rgba(255, 255, 255, 0.09)';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = closeHovered ? 'rgba(249, 168, 212, 0.7)' : 'rgba(255, 255, 255, 0.18)';
    ctx.stroke();

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    const cx = closeX + closeSize / 2;
    const cy = closeY + closeSize / 2;
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy - 10);
    ctx.lineTo(cx + 10, cy + 10);
    ctx.moveTo(cx + 10, cy - 10);
    ctx.lineTo(cx - 10, cy + 10);
    ctx.stroke();
    this.registerHitZone('close', closeX - 8, closeY - 8, closeSize + 16, closeSize + 16);

    // Title & subtitle
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.font = `800 44px ${fontFamily}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(data.title, padX, 152);

    ctx.font = `600 25px ${fontFamily}`;
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(data.subtitle, padX, 190);

    // Description (wrapped cleanly)
    ctx.font = `400 25px ${fontFamily}`;
    ctx.fillStyle = '#cbd5e1';
    const descLines = wrapCanvasText(ctx, data.description, W - padX * 2);
    let textY = 240;
    descLines.slice(0, 3).forEach((line) => {
      ctx.fillText(line, padX, textY);
      textY += 36;
    });

    // Spec cards (2 columns)
    const specTop = 368;
    const specGap = 18;
    const specWidth = (W - padX * 2 - specGap) / 2;
    const specHeight = 96;

    data.specs.slice(0, 2).forEach((spec, idx) => {
      const sx = padX + idx * (specWidth + specGap);
      drawRoundedRectPath(ctx, sx, specTop, specWidth, specHeight, 22);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.065)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.stroke();

      ctx.font = `700 18px ${fontFamily}`;
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(spec.label.toUpperCase(), sx + 22, specTop + 34);

      ctx.font = `650 24px ${fontFamily}`;
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(spec.value, sx + 22, specTop + 70);
    });

    // Subtle divider before footer
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX, 490);
    ctx.lineTo(W - padX, 490);
    ctx.stroke();

    // Footer buttons (single balanced horizontal row)
    const btnY = 510;
    const btnH = 66;
    const btnGap = 16;
    const totalW = W - padX * 2;

    const drawButton = ({ id, x, w, label, primary = false, disabled = false }) => {
      const hovered = !disabled && this.hoveredZone === id;
      drawRoundedRectPath(ctx, x, btnY, w, btnH, 20);

      if (primary) {
        const pGrad = ctx.createLinearGradient(x, btnY, x + w, btnY + btnH);
        if (hovered) {
          pGrad.addColorStop(0, '#ec4899');
          pGrad.addColorStop(1, '#db2777');
        } else {
          pGrad.addColorStop(0, '#db2777');
          pGrad.addColorStop(1, '#be185d');
        }
        ctx.fillStyle = disabled ? 'rgba(219, 39, 119, 0.45)' : pGrad;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = hovered ? 'rgba(255, 255, 255, 0.42)' : 'rgba(255, 255, 255, 0.12)';
        ctx.stroke();
      } else {
        ctx.fillStyle = hovered ? 'rgba(255, 255, 255, 0.17)' : 'rgba(255, 255, 255, 0.08)';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = hovered ? 'rgba(255, 255, 255, 0.34)' : 'rgba(255, 255, 255, 0.16)';
        ctx.stroke();
      }

      ctx.font = `700 23px ${fontFamily}`;
      ctx.fillStyle = disabled ? 'rgba(248, 250, 252, 0.7)' : '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + w / 2, btnY + btnH / 2 + 1);

      if (!disabled) {
        this.registerHitZone(id, x, btnY, w, btnH);
      }
    };

    if (data.actionLabel) {
      const navW = Math.floor(totalW * 0.255);
      const actW = totalW - navW * 2 - btnGap * 2;
      drawButton({ id: 'prev', x: padX, w: navW, label: '← Anterior' });
      drawButton({
        id: 'action',
        x: padX + navW + btnGap,
        w: actW,
        label: data.actionLabel,
        primary: true,
        disabled: data.actionDisabled
      });
      drawButton({
        id: 'next',
        x: padX + navW + actW + btnGap * 2,
        w: navW,
        label: 'Siguiente →'
      });
    } else {
      const navW = (totalW - btnGap) / 2;
      drawButton({ id: 'prev', x: padX, w: navW, label: '← Anterior' });
      drawButton({ id: 'next', x: padX + navW + btnGap, w: navW, label: 'Siguiente →' });
    }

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
      this.tetherLine.visible = false;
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

    const scaleRatio = Math.max(0.5, this.modelScale.y / 1.7);
    const bob = reducedMotion ? 0 : Math.sin(this.elapsedTime * 1.9) * 0.022 * scaleRatio;
    const rise = (1 - this.animProgress) * -0.14 * scaleRatio;

    // Position the 3D window floating directly above Blinky's head
    this.targetPos.set(
      this.modelWorldPos.x,
      this.modelWorldPos.y + 1.98 * scaleRatio + bob + rise,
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
    this.nodeMaterial.opacity = this.animProgress * 0.95;

    // Update 3D tether line from bottom of floating window to active hotspot pin
    const activePinWorld = hotspotManager?.getActivePinWorldPosition?.();
    if (activePinWorld) {
      this.el.object3D.updateMatrixWorld(true);
      this.bottomNode.getWorldPosition(this.bottomWorldPos);
      this.anchorTargetPos.copy(activePinWorld);

      const posAttr = this.tetherGeometry.attributes.position;
      posAttr.setXYZ(0, this.bottomWorldPos.x, this.bottomWorldPos.y, this.bottomWorldPos.z);
      posAttr.setXYZ(1, this.anchorTargetPos.x, this.anchorTargetPos.y, this.anchorTargetPos.z);
      posAttr.needsUpdate = true;
      this.tetherMaterial.opacity = this.animProgress * 0.65;
      this.tetherLine.visible = true;
    } else {
      this.tetherLine.visible = false;
    }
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
const infoPanel3D = document.querySelector('#info-panel-3d');
const hotspotLayer = document.querySelector('#hotspot-layer');
const hotspotConnectors = document.querySelector('#hotspot-connectors');
const hotspotPinsContainer = document.querySelector('#hotspot-pins');
const hotspotAnnouncer = document.querySelector('#hotspot-announcer');
const hotspotsToggleButton = document.querySelector('#hotspots-toggle');
const hotspotsToggleLabel = document.querySelector('#hotspots-toggle-label');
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
let hotspotsEnabled = true;
let activeHotspotId = null;
let lastSpatialPanelTapTime = 0;
const hotspotPins = new Map();
const hotspotConnectorMap = new Map();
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
  const index = CHARACTER_HOTSPOTS.findIndex((item) => item.id === hotspotId);
  if (index === -1) return null;

  const hotspot = CHARACTER_HOTSPOTS[index];
  let actionLabel = null;
  let actionDisabled = false;

  if (hotspot.action?.type === 'toggle-rotation' && !scene.is('ar-mode')) {
    actionLabel = rotationRunning
      ? 'Detener rotación'
      : rotationStarted
        ? 'Reanudar rotación'
        : 'Iniciar rotación';
  } else if (hotspot.action?.type === 'play-action') {
    actionDisabled = animationButton.disabled;
    actionLabel = actionDisabled ? 'Reproduciendo…' : hotspot.action.label;
  }

  return {
    id: hotspot.id,
    badge: hotspot.badge,
    stepText: `${String(index + 1).padStart(2, '0')} / ${String(CHARACTER_HOTSPOTS.length).padStart(
      2,
      '0'
    )}`,
    title: hotspot.title,
    subtitle: hotspot.subtitle,
    description: hotspot.description,
    specs: hotspot.specs,
    actionLabel,
    actionDisabled
  };
}

function syncHotspotActionButton() {
  if (!activeHotspotId) return;
  const panel = getSpatialPanelComponent();
  if (!panel) return;
  panel.setContent(buildSpatialPanelData(activeHotspotId));
}

function updateHotspotsControlsUI() {
  const available = canShowHotspotsUI();
  hotspotsToggleButton.hidden = !available;
  hotspotsToggleButton.setAttribute('aria-pressed', String(hotspotsEnabled));
  hotspotsToggleLabel.textContent = hotspotsEnabled ? 'Ocultar puntos' : 'Mostrar puntos';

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

    const connector = hotspotConnectorMap.get(id);
    if (connector) {
      connector.line.classList.toggle('is-active', isActive);
      connector.dot.classList.toggle('is-active', isActive);
    }
  });

  const panel = getSpatialPanelComponent();
  panel?.setContent(data);

  if (hotspotAnnouncer) {
    hotspotAnnouncer.textContent = `${data.title}. ${data.subtitle}. ${data.description}`;
  }
}

function closeHotspotCard({ restoreFocus = false } = {}) {
  const previousId = activeHotspotId;
  activeHotspotId = null;

  hotspotPins.forEach((pin, id) => {
    pin.classList.remove('is-active');
    pin.setAttribute('aria-expanded', 'false');
    const connector = hotspotConnectorMap.get(id);
    if (connector) {
      connector.line.classList.remove('is-active');
      connector.dot.classList.remove('is-active');
    }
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
  const SVG_NS = 'http://www.w3.org/2000/svg';
  hotspotPinsContainer.replaceChildren();
  hotspotConnectors.replaceChildren();
  hotspotPins.clear();
  hotspotConnectorMap.clear();
  hotspotWorldPositions.clear();

  CHARACTER_HOTSPOTS.forEach((hotspot, index) => {
    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('class', 'hotspot-line');
    line.style.display = 'none';

    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('class', 'hotspot-anchor-dot');
    dot.setAttribute('r', '3.5');
    dot.style.display = 'none';

    hotspotConnectors.append(line, dot);
    hotspotConnectorMap.set(hotspot.id, { line, dot });
    hotspotWorldPositions.set(hotspot.id, new AFRAME.THREE.Vector3());

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'hotspot-pin';
    button.dataset.hotspotId = hotspot.id;
    button.hidden = true;
    button.setAttribute('aria-label', `Ver información 3D: ${hotspot.title}`);
    button.setAttribute('aria-expanded', 'false');

    const numberSpan = document.createElement('span');
    numberSpan.className = 'hotspot-pin-index';
    numberSpan.textContent = String(index + 1);

    const labelSpan = document.createElement('span');
    labelSpan.className = 'hotspot-pin-label';
    labelSpan.textContent = hotspot.shortLabel;

    button.append(numberSpan, labelSpan);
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
  getConnectorElements: (id) => hotspotConnectorMap.get(id),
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
  return target instanceof Element && Boolean(target.closest('button, .ui-panel'));
}

let canvasPointerDown = null;
window.addEventListener('pointermove', (event) => {
  const panel = getSpatialPanelComponent();
  if (!panel || !activeHotspotId) return;
  if (isInteractiveUIElement(event.target)) {
    panel.setHoveredZone(null);
    return;
  }
  const hit = panel.raycastClientPoint(event.clientX, event.clientY);
  panel.setHoveredZone(hit?.zoneId || null);
});

window.addEventListener('pointerdown', (event) => {
  if (isInteractiveUIElement(event.target)) {
    canvasPointerDown = null;
    return;
  }
  canvasPointerDown = { x: event.clientX, y: event.clientY };
});

window.addEventListener('pointerup', (event) => {
  if (!canvasPointerDown || !activeHotspotId) return;
  const dist = Math.hypot(
    event.clientX - canvasPointerDown.x,
    event.clientY - canvasPointerDown.y
  );
  canvasPointerDown = null;
  if (dist >= 8) return;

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
});

function setPhotoMode(active) {
  photoModeActive = active;
  uiPanel.hidden = active;
  exitPhotoModeButton.hidden = !active;
  updateHotspotsControlsUI();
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
  updateHotspotsControlsUI();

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

function triggerActionAnimation() {
  const actionClip = resolveClipName(ACTION_ANIMATION, availableClips.length > 1 ? 1 : 0);
  if (currentAnimation === actionClip) return;

  modelo.components['walk-to-target']?.stop(false);
  completedAction?.stop();
  completedAction = null;
  animationButton.disabled = true;
  syncHotspotActionButton();
  setModelAnimation(actionClip, { loop: 'once', clampWhenFinished: true });
}

animationButton.addEventListener('click', triggerActionAnimation);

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
  syncHotspotActionButton();
});
