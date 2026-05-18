import * as THREE from "three";
import { getBuildItem, getShelfDefinition } from "./BuildCatalog.js";
import { drawProductIcon, getIconTexture } from "./IconSystem.js";
import { getProduct } from "./ProductCatalog.js";

const CASHIER_INTERACTION_RANGE = 2.0;
const BASE_ICON_SIZE = 0.25;
const ICON_POP_SCALE = BASE_ICON_SIZE * 1.18;

export class RenderSystem {
  constructor(canvas, gameState) {
    this.canvas = canvas;
    this.gameState = gameState;
    this.scene = new THREE.Scene();
    this.clockTime = 0;

    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 120);
    this.camera.position.set(0, 7.8, 9.7);
    this.gameplayCamera = {
      yaw: 0,
      pitch: -0.28,
      targetYaw: 0,
      targetPitch: -0.28,
      distance: 6.8,
      height: 1.25,
      rotating: false,
    };
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.shelfMeshes = new Map();
    this.boxMeshes = new Map();
    this.boxTooltips = new Map();
    this.customerMeshes = new Map();
    this.intentSprites = new Map();
    this.narrativeSprites = new Map();
    this.staffMeshes = new Map();
    this.decorationMeshes = new Map();
    this.placementPops = new Map();
    this.deleteFades = new Map();
    this.deleteGhosts = [];
    this.selectedBuildObjectId = null;
    this.selectionHelper = null;
    this.playerGroup = null;
    this.cashierRadiusMesh = null;
    this.floorMesh = null;
    this.wallMeshes = new Map();
    this.buildMode = false;
    this.buildPreview = null;
    this.buildGrid = null;

    this.maxProductInstances = 180;
    this.productInstancedById = new Map();

    this.createScene();
    this.createStaticObjects();
    this.createShelves();
    this.createProductInstances();
    this.setWallColor(this.gameState.storeStyle?.wallColor ?? "#f3efe3");
    this.setFloorTint(this.gameState.storeStyle?.floorTint ?? "#ffffff");
    this.setFloorStyle(this.gameState.storeStyle?.floorStyle ?? "tiles");
    this.resize();

    window.addEventListener("resize", () => this.resize());
    window.addEventListener("mousedown", (event) => this.handleCameraMouseDown(event));
    window.addEventListener("mouseup", (event) => this.handleCameraMouseUp(event));
    window.addEventListener("mousemove", (event) => this.handleCameraMouseMove(event));
    window.addEventListener("contextmenu", (event) => event.preventDefault());
  }

  getProduct(productId) {
    return getProduct(this.gameState.products, productId);
  }

  handleCameraMouseDown(event) {
    if (event.button !== 2 || this.buildMode) return;
    this.gameplayCamera.rotating = true;
  }

  handleCameraMouseUp(event) {
    if (event.button !== 2) return;
    this.gameplayCamera.rotating = false;
  }

  handleCameraMouseMove(event) {
    const sensitivity = 0.002;
    if (!this.gameplayCamera.rotating || this.buildMode) return;
    if (Math.abs(event.movementX) + Math.abs(event.movementY) > 2) {
      this.gameState.uiState.cameraRotated = true;
    }
    this.gameplayCamera.targetYaw -= event.movementX * sensitivity;
    this.gameplayCamera.targetPitch = THREE.MathUtils.clamp(
      this.gameplayCamera.targetPitch - event.movementY * sensitivity,
      -0.62,
      -0.08,
    );
  }

  createScene() {
    this.scene.background = new THREE.Color(0x1c211c);

    const ambient = new THREE.AmbientLight(0xfff4df, 1.35);
    this.scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(7, 13, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -12;
    sun.shadow.camera.right = 12;
    sun.shadow.camera.top = 12;
    sun.shadow.camera.bottom = -12;
    this.scene.add(sun);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 11),
      new THREE.MeshStandardMaterial({ color: 0x596153, roughness: 0.85 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.floorMesh = floor;
    this.scene.add(floor);
    this.syncStoreWalls();

    const grid = new THREE.GridHelper(13, 13, 0xd8d2bd, 0x747b6d);
    grid.position.y = 0.015;
    this.scene.add(grid);
  }

  syncStoreWalls() {
    const seen = new Set();
    this.gameState.placedObjects
      .filter((object) => object.itemId === "store_wall")
      .forEach((object) => {
        seen.add(object.id);
        let wall = this.wallMeshes.get(object.id);
        const size = object.size ?? [2, 2.5, 0.18];
        const signature = size.join(":");
        if (!wall || wall.userData.sizeSignature !== signature) {
          if (wall) this.scene.remove(wall);
          wall = new THREE.Mesh(
            new THREE.BoxGeometry(...size),
            new THREE.MeshStandardMaterial({ color: this.gameState.storeStyle?.wallColor ?? 0xf3efe3, roughness: 0.82 }),
          );
          wall.receiveShadow = true;
          wall.castShadow = true;
          wall.userData.sizeSignature = signature;
          this.scene.add(wall);
          this.wallMeshes.set(object.id, wall);
        }
        wall.position.set(object.position.x, object.position.y ?? size[1] / 2, object.position.z);
        wall.rotation.y = this.getObjectYaw(object);
        this.markBuildPickable(wall, object.id);
      });

    this.wallMeshes.forEach((wall, id) => {
      if (seen.has(id)) return;
      this.scene.remove(wall);
      this.wallMeshes.delete(id);
    });
  }

  createStaticObjects() {
    this.addZone("Delivery", -4.75, 5, 1.8, 1.4, 0x6e754e);
    this.addZone("Entrance", 0, 5.1, 2.1, 0.7, 0x526f8a);
    this.addCashier();
    this.playerGroup = this.createPerson(0x2f7de1, 0xffd8a8, 0.42);
    this.scene.add(this.playerGroup);
  }

  addZone(_label, x, z, width, depth, color) {
    const zone = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.035, depth),
      new THREE.MeshStandardMaterial({ color, roughness: 0.8 }),
    );
    zone.position.set(x, 0.035, z);
    zone.receiveShadow = true;
    this.scene.add(zone);
  }

  addCashier() {
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, 0.92, 0.78),
      new THREE.MeshStandardMaterial({ color: 0x3d4b40, roughness: 0.68 }),
    );
    counter.position.set(4.45, 0.46, 2.45);
    counter.castShadow = true;
    counter.receiveShadow = true;

    const register = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.2, 0.34),
      new THREE.MeshStandardMaterial({ color: 0x202520, roughness: 0.4 }),
    );
    register.position.set(4.15, 1.03, 2.4);
    register.castShadow = true;
    this.cashierRadiusMesh = new THREE.Mesh(
      new THREE.RingGeometry(CASHIER_INTERACTION_RANGE * 0.86, CASHIER_INTERACTION_RANGE, 64),
      new THREE.MeshBasicMaterial({
        color: 0xff5f5f,
        transparent: true,
        opacity: 0.15,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.cashierRadiusMesh.rotation.x = -Math.PI / 2;
    this.cashierRadiusMesh.position.set(4.25, 0.055, 2.65);
    this.cashierRadiusMesh.renderOrder = 4;
    this.scene.add(counter, register, this.cashierRadiusMesh);
  }

  createShelves() {
    this.gameState.shelves.forEach((shelf) => this.ensureShelfMesh(shelf));
  }

  ensureShelfMesh(shelf) {
    if (this.shelfMeshes.has(shelf.id)) return;
      const group = new THREE.Group();
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(1.52, 1.24, 0.44),
        new THREE.MeshStandardMaterial({ color: 0x7b5236, roughness: 0.7 }),
      );
      frame.position.y = 0.64;
      frame.castShadow = true;
      frame.receiveShadow = true;

      const rowsGroup = new THREE.Group();
      const slotsGroup = new THREE.Group();

      group.add(frame, rowsGroup, slotsGroup);
      group.position.set(shelf.position.x, 0, shelf.position.z);
      this.scene.add(group);
      this.shelfMeshes.set(shelf.id, { group, frame, rowsGroup, slotsGroup, layoutKey: "" });
  }

  createShelfMeshOnly(item = getShelfDefinition("basic_shelf")) {
    const group = new THREE.Group();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(1.52, 1.24, 0.44),
      new THREE.MeshStandardMaterial({ color: 0x7b5236, roughness: 0.7 }),
    );
    frame.position.y = 0.64;
    frame.castShadow = true;
    frame.receiveShadow = true;
    const rowsGroup = new THREE.Group();
    const slotsGroup = new THREE.Group();
    group.add(frame, rowsGroup, slotsGroup);
    this.syncShelfLayout({ frame, rowsGroup, slotsGroup, layoutKey: "" }, getShelfDefinition(item.id));
    return group;
  }

  createProductInstances() {
    this.gameState.products.forEach((product) => {
      const mesh = new THREE.InstancedMesh(
        this.createProductGeometry(product.id),
        this.createProductMaterials(product),
        this.maxProductInstances,
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.productInstancedById.set(product.id, mesh);
      this.scene.add(mesh);
    });
  }

  createProductGeometry(productId) {
    if (productId === "bread") {
      const shape = new THREE.Shape();
      shape.moveTo(-0.5, -0.36);
      shape.lineTo(0.5, -0.36);
      shape.lineTo(0.5, 0.08);
      shape.quadraticCurveTo(0.26, 0.5, 0, 0.5);
      shape.quadraticCurveTo(-0.26, 0.5, -0.5, 0.08);
      shape.lineTo(-0.5, -0.36);
      return new THREE.ExtrudeGeometry(shape, {
        depth: 1,
        bevelEnabled: true,
        bevelThickness: 0.035,
        bevelSize: 0.035,
        bevelSegments: 3,
      }).center();
    }

    const geometry = new THREE.BoxGeometry(1, 1, 1);
    geometry.groups.forEach((group) => {
      group.materialIndex = group.materialIndex >= 4 ? 1 : 0;
    });
    return geometry;
  }

  createProductMaterials(product) {
    const colors = {
      milk: { side: 0xf4fbff, front: 0x4c9fe8 },
      bread: { side: 0xd9a35f, front: 0xf2c37b },
      cereal: { side: 0xf0a13f, front: 0xef5137 },
    }[product.id] ?? { side: 0xe5e7eb, front: 0x8fb5d8 };

    const sideMaterial = new THREE.MeshStandardMaterial({
      color: colors.side,
      roughness: product.id === "bread" ? 0.86 : 0.48,
      metalness: 0,
    });
    const labelMaterial = new THREE.MeshStandardMaterial({
      color: colors.front,
      map: this.createProductLabelTexture(product, colors.front),
      roughness: 0.42,
      metalness: 0,
    });

    if (product.id === "bread") return sideMaterial;
    return [sideMaterial, labelMaterial];
  }

  createProductLabelTexture(product, accentColor) {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 192;
    const ctx = canvas.getContext("2d");
    const accent = `#${accentColor.toString(16).padStart(6, "0")}`;
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, canvas.width, 52);
    ctx.fillRect(0, 148, canvas.width, 44);

    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(10, 10, 108, 10);
    ctx.fillStyle = "#17211f";
    ctx.font = "900 24px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(product.iconGlyph ?? product.name[0], 64, 96);

    ctx.fillStyle = "#ffffff";
    ctx.font = "900 18px system-ui, sans-serif";
    ctx.fillText(product.name.toUpperCase(), 64, 26, 116);
    ctx.font = "800 13px system-ui, sans-serif";
    ctx.fillText(product.id === "milk" ? "FRESH" : "STORE", 64, 170);

    ctx.strokeStyle = "rgba(0,0,0,0.16)";
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 122, 186);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  }

  createPerson(bodyColor, headColor, scale = 0.38) {
    const group = new THREE.Group();
    const fur = new THREE.MeshStandardMaterial({ color: headColor, roughness: 0.62 });
    const muzzleMaterial = new THREE.MeshStandardMaterial({ color: 0xffead0, roughness: 0.58 });
    const noseMaterial = new THREE.MeshStandardMaterial({ color: 0x171312, roughness: 0.38 });
    const innerEarMaterial = new THREE.MeshStandardMaterial({ color: 0xf2a9a1, roughness: 0.66 });
    const shirt = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.58 });
    const pants = new THREE.MeshStandardMaterial({ color: 0x263446, roughness: 0.64 });
    const shoeMaterial = new THREE.MeshStandardMaterial({ color: 0x171a1d, roughness: 0.74 });
    const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0x121416, roughness: 0.35 });
    const whiskerMaterial = new THREE.MeshStandardMaterial({ color: 0xf9fafb, roughness: 0.4 });
    const trackPart = (mesh) => ({
      mesh,
      position: mesh.position.clone(),
      rotation: mesh.rotation.clone(),
      scale: mesh.scale.clone(),
    });
    const arms = [];
    const legs = [];

    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(scale * 0.34, scale * 0.62, 8, 18),
      shirt,
    );
    torso.position.y = scale * 1.18;
    torso.scale.set(0.9, 1, 0.72);
    torso.castShadow = true;
    torso.receiveShadow = true;

    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(scale * 0.19, scale * 0.018, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0xf6f1df, roughness: 0.55 }),
    );
    collar.position.y = scale * 1.58;
    collar.rotation.x = Math.PI / 2;
    collar.scale.z = 0.72;

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(scale * 0.34, 28, 18),
      fur,
    );
    head.position.y = scale * 2.03;
    head.scale.set(0.96, 1.02, 0.9);
    head.castShadow = true;

    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(
        new THREE.ConeGeometry(scale * 0.12, scale * 0.28, 3),
        fur,
      );
      ear.position.set(side * scale * 0.2, scale * 2.35, scale * 0.02);
      ear.rotation.z = side * -0.28;
      ear.rotation.y = side * 0.16;
      ear.castShadow = true;

      const innerEar = new THREE.Mesh(
        new THREE.ConeGeometry(scale * 0.065, scale * 0.19, 3),
        innerEarMaterial,
      );
      innerEar.position.set(side * scale * 0.2, scale * 2.34, scale * 0.035);
      innerEar.rotation.z = ear.rotation.z;
      innerEar.rotation.y = ear.rotation.y;
      group.add(ear, innerEar);
    });

    const faceGroup = new THREE.Group();
    [-0.085, 0.085].forEach((x) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(scale * 0.028, 10, 8), eyeMaterial);
      eye.position.set(scale * x, scale * 2.05, scale * 0.295);
      faceGroup.add(eye);
    });

    const muzzle = new THREE.Mesh(
      new THREE.SphereGeometry(scale * 0.14, 18, 12),
      muzzleMaterial,
    );
    muzzle.position.set(0, scale * 1.94, scale * 0.31);
    muzzle.scale.set(1.15, 0.72, 0.6);
    muzzle.castShadow = true;
    faceGroup.add(muzzle);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(scale * 0.038, 12, 8), noseMaterial);
    nose.position.set(0, scale * 1.99, scale * 0.39);
    nose.scale.set(1.25, 0.8, 0.9);
    faceGroup.add(nose);

    const mouth = new THREE.Mesh(
      new THREE.BoxGeometry(scale * 0.09, scale * 0.012, scale * 0.01),
      new THREE.MeshStandardMaterial({ color: 0x8f4a45, roughness: 0.6 }),
    );
    mouth.position.set(0, scale * 1.88, scale * 0.395);
    faceGroup.add(mouth);

    [-1, 1].forEach((side) => {
      [-0.035, 0, 0.035].forEach((offsetY, index) => {
        const whisker = new THREE.Mesh(
          new THREE.CylinderGeometry(scale * 0.006, scale * 0.006, scale * 0.24, 6),
          whiskerMaterial,
        );
        whisker.position.set(side * scale * 0.14, scale * (1.94 + offsetY), scale * 0.4);
        whisker.rotation.z = Math.PI / 2 + side * (0.08 * (index - 1));
        whisker.rotation.y = side * 0.18;
        faceGroup.add(whisker);
      });
    });

    const tail = new THREE.Mesh(
      new THREE.CapsuleGeometry(scale * 0.055, scale * 0.46, 8, 14),
      fur,
    );
    tail.position.set(0, scale * 0.85, scale * -0.34);
    tail.rotation.x = -0.9;
    tail.castShadow = true;
    group.add(tail);

    [-1, 1].forEach((side) => {
      const upperArm = new THREE.Mesh(
        new THREE.CapsuleGeometry(scale * 0.065, scale * 0.44, 8, 14),
        shirt,
      );
      upperArm.position.set(side * scale * 0.38, scale * 1.2, 0);
      upperArm.rotation.z = side * 0.22;
      upperArm.castShadow = true;

      const hand = new THREE.Mesh(new THREE.SphereGeometry(scale * 0.07, 14, 10), fur);
      hand.position.set(side * scale * 0.45, scale * 0.78, scale * 0.02);
      hand.scale.set(1, 0.9, 1.1);
      hand.castShadow = true;
      group.add(upperArm, hand);
      arms.push({ side, upperArm: trackPart(upperArm), hand: trackPart(hand) });
    });

    [-1, 1].forEach((side) => {
      const leg = new THREE.Mesh(
        new THREE.CapsuleGeometry(scale * 0.075, scale * 0.52, 8, 14),
        pants,
      );
      leg.position.set(side * scale * 0.13, scale * 0.45, 0);
      leg.castShadow = true;

      const shoe = new THREE.Mesh(
        new THREE.BoxGeometry(scale * 0.17, scale * 0.08, scale * 0.28),
        shoeMaterial,
      );
      shoe.position.set(side * scale * 0.13, scale * 0.08, scale * 0.045);
      shoe.castShadow = true;
      group.add(leg, shoe);
      legs.push({ side, leg: trackPart(leg), shoe: trackPart(shoe) });
    });

    group.add(torso, collar, head, faceGroup);
    group.userData.personParts = {
      scale,
      torso: trackPart(torso),
      collar: trackPart(collar),
      head: trackPart(head),
      face: trackPart(faceGroup),
      tail: trackPart(tail),
      arms,
      legs,
    };
    group.userData.animationOffset = Math.random() * Math.PI * 2;
    return group;
  }

  animatePerson(group, state = "idle", options = {}) {
    const parts = group.userData.personParts;
    if (!parts) return;

    const resetPart = (part) => {
      part.mesh.position.copy(part.position);
      part.mesh.rotation.copy(part.rotation);
      part.mesh.scale.copy(part.scale);
    };
    resetPart(parts.torso);
    resetPart(parts.collar);
    resetPart(parts.head);
    resetPart(parts.face);
    resetPart(parts.tail);
    parts.arms.forEach((arm) => {
      resetPart(arm.upperArm);
      resetPart(arm.hand);
    });
    parts.legs.forEach((leg) => {
      resetPart(leg.leg);
      resetPart(leg.shoe);
    });

    const scale = parts.scale;
    const time = this.clockTime + (group.userData.animationOffset ?? 0);
    const breathing = Math.sin(time * 3.2) * scale * 0.015;
    parts.torso.mesh.position.y += breathing;
    parts.head.mesh.position.y += breathing * 0.45;
    parts.tail.mesh.rotation.y += Math.sin(time * 2.5) * 0.08;

    const applyCarryPose = () => {
      parts.arms.forEach((arm) => {
        arm.upperArm.mesh.rotation.x = -0.85;
        arm.upperArm.mesh.rotation.z = arm.side * 0.38;
        arm.hand.mesh.position.set(arm.side * scale * 0.22, scale * 0.98, scale * 0.31);
      });
    };

    if (state === "walk") {
      const stride = Math.sin(time * 10.5);
      const lift = Math.abs(Math.cos(time * 10.5));
      parts.torso.mesh.position.y += lift * scale * 0.045;
      parts.head.mesh.position.y += lift * scale * 0.025;
      parts.legs.forEach((leg) => {
        const phase = stride * leg.side;
        const swing = -phase * 0.58;
        leg.leg.mesh.rotation.x += swing;

        const legDrop = scale * 0.33;
        const shoeDrop = scale * 0.04;
        leg.shoe.mesh.position.y = leg.leg.mesh.position.y - Math.cos(swing) * legDrop - shoeDrop;
        leg.shoe.mesh.position.z = leg.leg.mesh.position.z - Math.sin(swing) * legDrop + scale * 0.045;
        leg.shoe.mesh.rotation.x += swing * 0.28;
      });
      parts.arms.forEach((arm) => {
        const phase = stride * arm.side;
        arm.upperArm.mesh.rotation.x += phase * 0.62;
        arm.hand.mesh.position.z += phase * scale * 0.08;
        arm.hand.mesh.position.y += Math.abs(phase) * scale * 0.025;
      });
      parts.tail.mesh.rotation.y += stride * 0.14;
    } else if (state === "think") {
      const ponder = Math.sin(time * 2.4);
      parts.head.mesh.rotation.y += ponder * 0.18;
      parts.head.mesh.rotation.x -= 0.07 + Math.abs(ponder) * 0.025;
      parts.torso.mesh.rotation.y += ponder * 0.035;
      const thinkingArm = parts.arms.find((arm) => arm.side === 1) ?? parts.arms[0];
      const restingArm = parts.arms.find((arm) => arm !== thinkingArm);
      if (thinkingArm) {
        thinkingArm.upperArm.mesh.rotation.x = -0.72;
        thinkingArm.upperArm.mesh.rotation.z = thinkingArm.side * 0.68;
        thinkingArm.hand.mesh.position.set(thinkingArm.side * scale * 0.15, scale * 1.58, scale * 0.28);
      }
      if (restingArm) {
        restingArm.upperArm.mesh.rotation.z = restingArm.side * 0.48;
        restingArm.hand.mesh.position.y += scale * 0.1;
      }
    } else if (state === "shop") {
      const reach = Math.sin(time * 6.8);
      parts.torso.mesh.rotation.x -= 0.1;
      parts.head.mesh.rotation.x -= 0.16;
      parts.arms.forEach((arm) => {
        arm.upperArm.mesh.rotation.x = -1.08 + reach * 0.12;
        arm.upperArm.mesh.rotation.z = arm.side * 0.2;
        arm.hand.mesh.position.set(
          arm.side * scale * (0.24 + Math.abs(reach) * 0.03),
          scale * (1.05 + Math.max(0, reach) * 0.08),
          scale * (0.34 + Math.abs(reach) * 0.08),
        );
      });
      parts.tail.mesh.rotation.y += reach * 0.1;
    } else if (state === "happy") {
      const bounce = Math.abs(Math.sin(time * 8));
      parts.torso.mesh.position.y += bounce * scale * 0.05;
      parts.head.mesh.position.y += bounce * scale * 0.05;
      parts.arms.forEach((arm) => {
        arm.upperArm.mesh.rotation.z = -arm.side * 1.1;
        arm.upperArm.mesh.rotation.x = -0.25;
        arm.hand.mesh.position.y += scale * 0.46;
        arm.hand.mesh.position.x += -arm.side * scale * 0.1;
      });
    } else if (state === "angry") {
      const shake = Math.sin(time * 9);
      parts.head.mesh.rotation.y += shake * 0.16;
      parts.torso.mesh.rotation.y += shake * 0.05;
      parts.arms.forEach((arm) => {
        arm.upperArm.mesh.rotation.z = arm.side * 0.85;
        arm.upperArm.mesh.rotation.x = -0.25;
        arm.hand.mesh.position.x += arm.side * scale * 0.14;
        arm.hand.mesh.position.y += scale * 0.12;
      });
    } else if (state === "pay") {
      const tap = Math.sin(time * 7.5);
      const payArm = parts.arms.find((arm) => arm.side === -1) ?? parts.arms[0];
      if (payArm) {
        payArm.upperArm.mesh.rotation.x = -0.95 + tap * 0.08;
        payArm.upperArm.mesh.rotation.z = payArm.side * 0.26;
        payArm.hand.mesh.position.set(payArm.side * scale * 0.18, scale * 1.08, scale * 0.36);
      }
      parts.head.mesh.rotation.x -= 0.08;
    } else if (state === "observe") {
      const look = Math.sin(time * 2.1);
      parts.head.mesh.rotation.y += look * 0.22;
      parts.head.mesh.rotation.x -= 0.04;
      parts.torso.mesh.rotation.y += look * 0.04;
    } else if (state === "carry") {
      applyCarryPose();
    }

    if (options.carrying && state !== "shop") {
      applyCarryPose();
    }
  }

  getCustomerAnimationState(customer) {
    if (customer.isMoving) return "walk";
    if (customer.state === "THINK") return "think";
    if (customer.state === "SHOP") return "shop";
    if (customer.state === "SATISFIED") return "happy";
    if (customer.state === "OUT_OF_STOCK" || customer.mood === "angry") return "angry";
    if (customer.state === "PAY" || customer.state === "CHECKOUT") return "pay";
    if (customer.state === "OBSERVE") return "observe";
    return "idle";
  }

  getStaffAnimationState(id, data) {
    if (data.isMoving) return "walk";
    if (id === "cashier" && data.processTimer > 0) return "pay";
    if (data.placeTimer > 0) return "shop";
    if (data.carryingBoxId) return "carry";
    return "idle";
  }

  syncHeldProduct(group, productId, visible) {
    if (!visible || !productId) {
      if (group.userData.heldProduct?.group) {
        group.userData.heldProduct.group.visible = false;
      }
      return;
    }

    if (group.userData.heldProduct?.productId !== productId) {
      if (group.userData.heldProduct?.group) {
        group.remove(group.userData.heldProduct.group);
      }
      const product = this.getProduct(productId);
      const heldGroup = new THREE.Group();
      const mesh = new THREE.Mesh(
        this.createProductGeometry(product.id),
        this.createProductMaterials(product),
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      heldGroup.add(mesh);
      group.add(heldGroup);
      group.userData.heldProduct = { group: heldGroup, productId };
    }

    const heldGroup = group.userData.heldProduct.group;
    const scale = group.userData.personParts?.scale ?? 0.36;
    heldGroup.visible = true;
    heldGroup.position.set(0, scale * 0.98, scale * 0.52);
    heldGroup.rotation.set(
      Math.sin(this.clockTime * 4.2 + (group.userData.animationOffset ?? 0)) * 0.08,
      0.15,
      Math.sin(this.clockTime * 3.1 + productId.length) * 0.05,
    );
    heldGroup.scale.copy(this.getHeldProductScale(productId, scale));
  }

  syncShoppingBag(group, bagType, visible) {
    if (!visible) {
      if (group.userData.shoppingBag?.group) {
        group.userData.shoppingBag.group.visible = false;
      }
      return;
    }

    const type = bagType ?? "paper";
    if (group.userData.shoppingBag?.type !== type) {
      if (group.userData.shoppingBag?.group) {
        group.remove(group.userData.shoppingBag.group);
      }
      const bagGroup = this.createShoppingBagMesh(type);
      group.add(bagGroup);
      group.userData.shoppingBag = { group: bagGroup, type };
    }

    const bagGroup = group.userData.shoppingBag.group;
    const scale = group.userData.personParts?.scale ?? 0.36;
    bagGroup.visible = true;
    bagGroup.position.set(0, scale * 0.84, scale * 0.48);
    bagGroup.rotation.set(
      Math.sin(this.clockTime * 4 + (group.userData.animationOffset ?? 0)) * 0.06,
      0.08,
      Math.sin(this.clockTime * 3.2) * 0.04,
    );
    bagGroup.scale.setScalar(scale * 0.72);
  }

  createShoppingBagMesh(type = "paper") {
    const group = new THREE.Group();
    const isPlastic = type === "plastic";
    const bagMaterial = isPlastic
      ? new THREE.MeshPhysicalMaterial({
        color: 0xf4f7ff,
        roughness: 0.22,
        transparent: true,
        opacity: 0.78,
        transmission: 0.08,
      })
      : new THREE.MeshStandardMaterial({ color: 0xc99658, roughness: 0.86 });
    const sideMaterial = new THREE.MeshStandardMaterial({
      color: isPlastic ? 0xdfe9ff : 0xa86f36,
      roughness: isPlastic ? 0.34 : 0.78,
      transparent: isPlastic,
      opacity: isPlastic ? 0.68 : 1,
    });
    const handleMaterial = new THREE.MeshStandardMaterial({
      color: isPlastic ? 0xf8fbff : 0x8b5a2b,
      roughness: isPlastic ? 0.3 : 0.72,
      transparent: isPlastic,
      opacity: isPlastic ? 0.85 : 1,
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.28), bagMaterial);
    body.position.y = 0.28;
    body.castShadow = true;
    body.receiveShadow = true;

    const bottom = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.055, 0.3), sideMaterial);
    bottom.position.y = 0.02;
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 0.2),
      new THREE.MeshBasicMaterial({
        color: isPlastic ? 0x5da7d8 : 0xf2d39b,
        transparent: true,
        opacity: isPlastic ? 0.62 : 1,
        side: THREE.DoubleSide,
      }),
    );
    label.position.set(0, 0.3, 0.145);

    [-0.08, 0.08].forEach((x) => {
      const handle = new THREE.Mesh(
        new THREE.TorusGeometry(0.105, 0.012, 8, 18),
        handleMaterial,
      );
      handle.position.set(x, 0.6, 0.02);
      handle.scale.set(0.72, 1.1, 0.18);
      handle.rotation.x = Math.PI / 2;
      handle.castShadow = true;
      group.add(handle);
    });

    if (isPlastic) {
      const twist = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 0.18, 8), handleMaterial);
      twist.position.y = 0.62;
      twist.scale.z = 0.45;
      group.add(twist);
    }

    group.add(body, bottom, label);
    return group;
  }

  getHeldProductScale(productId, personScale) {
    const size = personScale * 0.42;
    const dimensions = {
      milk: [0.72, 1.2, 0.52],
      bread: [1.0, 0.72, 0.62],
      cereal: [0.82, 1.35, 0.44],
    }[productId] ?? [0.78, 1, 0.5];
    return new THREE.Vector3(size * dimensions[0], size * dimensions[1], size * dimensions[2]);
  }

  update(deltaTime, staffSystem) {
    this.clockTime += deltaTime;
    this.syncShelves();
    this.syncStoreWalls();
    this.syncProducts();
    this.syncBoxes();
    this.syncCustomers();
    this.syncStaff(staffSystem);
    this.syncDecorations();
    this.syncPlayer();
    this.updateCashierRadiusIndicator();
    this.updateDeleteGhosts(deltaTime);
    if (this.gameState.stockingMode.active) this.updateStockingCamera(deltaTime);
    else if (!this.buildMode) this.updateCamera(deltaTime);
    this.renderer.render(this.scene, this.camera);
  }

  syncShelves() {
    const seen = new Set();
    this.gameState.shelves.forEach((shelf) => {
      seen.add(shelf.id);
      this.ensureShelfMesh(shelf);
      const meshSet = this.shelfMeshes.get(shelf.id);
      if (!meshSet) return;

      const item = getShelfDefinition(shelf.shelfTypeId ?? "basic_shelf");
      this.syncShelfLayout(meshSet, item);
      const scaleX = shelf.unlocked ? item.width / 1.52 : 0.62;
      const scaleY = shelf.unlocked ? item.height / 1.24 : 0.62;
      const scaleZ = shelf.unlocked ? item.depth / 0.44 : 0.62;
      meshSet.group.visible = shelf.unlocked;
      meshSet.group.position.set(shelf.position.x, 0, shelf.position.z);
      meshSet.group.rotation.y = shelf.rotation ?? 0;
      meshSet.group.scale.set(scaleX, scaleY, scaleZ);
      if (shelf.buildObjectId) this.markBuildPickable(meshSet.group, shelf.buildObjectId);
      if (shelf.buildObjectId && shelf.buildObjectId === this.selectedBuildObjectId) {
        meshSet.group.scale.multiplyScalar(1.015);
      }
      if (shelf.restockProgress > 0) {
        shelf.restockProgress = Math.max(0, shelf.restockProgress - 0.1);
      }
      const activeStockingShelfId = this.gameState.stockingMode.active ? this.gameState.stockingMode.shelfId : null;
      const isActiveStockingShelf = shelf.id === activeStockingShelfId;
      const shelfColor = activeStockingShelfId && !isActiveStockingShelf
        ? 0x4b3427
        : shelf.hovered || isActiveStockingShelf
          ? 0x8c6141
          : 0x7b5236;
      meshSet.frame.material.color.setHex(shelfColor);
      this.applyPlacementPop(shelf.buildObjectId, meshSet.group);
    });
    this.removeMissing(this.shelfMeshes, seen);
    this.updateSelectionHelper();
  }

  syncShelfLayout(meshSet, def) {
    const layoutKey = `${def.id}:${def.rows}:${def.cols}:${def.capacity}`;
    if (meshSet.layoutKey === layoutKey) return;
    meshSet.layoutKey = layoutKey;
    meshSet.rowsGroup.clear();
    meshSet.slotsGroup.clear();

    const shelfMaterial = new THREE.MeshStandardMaterial({ color: 0x5a3825, roughness: 0.75 });
    for (let row = 0; row < def.rows; row += 1) {
      const y = this.getShelfRowY(def, row);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(1.65, 0.055, 0.58),
        shelfMaterial.clone(),
      );
      board.position.y = y - 0.11;
      board.castShadow = true;
      meshSet.rowsGroup.add(board);
    }

    const slotMaterial = new THREE.MeshBasicMaterial({
      color: 0xf8faf5,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (let index = 0; index < def.capacity; index += 1) {
      const slot = this.getShelfLocalSlot(index, def);
      const marker = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.12), slotMaterial.clone());
      marker.position.copy(slot);
      marker.position.z -= 0.012;
      marker.rotation.y = 0;
      marker.renderOrder = 2;
      meshSet.slotsGroup.add(marker);
    }
  }

  syncProducts() {
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const indices = new Map(this.gameState.products.map((product) => [product.id, 0]));

    this.gameState.shelves.forEach((shelf) => {
      if (!shelf.unlocked) return;
      const def = getShelfDefinition(shelf.shelfTypeId ?? "basic_shelf");
      quaternion.setFromEuler(new THREE.Euler(0, shelf.rotation ?? 0, 0));
      let shelfSlotIndex = 0;

      Object.entries(shelf.stockByProduct).forEach(([productId, stock]) => {
        const mesh = this.productInstancedById.get(productId);
        if (!mesh) return;
        const scale = this.getShelfItemScale(def, 1, productId);
        const popScale = this.getShelfItemScale(def, ICON_POP_SCALE / BASE_ICON_SIZE, productId);

        const remainingSlots = def.capacity - shelfSlotIndex;
        const visibleItems = Math.min(stock, remainingSlots);
        for (let i = 0; i < visibleItems && indices.get(productId) < this.maxProductInstances; i += 1) {
          const productIndex = indices.get(productId);
          const slot = this.getShelfSlotPosition(shelf, shelfSlotIndex, def);
          const isLatestPlacement = shelf.restockProgress > 0 && productId === shelf.lastPlacedProductId && shelfSlotIndex === shelf.currentStock - 1;
          matrix.compose(
            slot,
            quaternion,
            isLatestPlacement ? popScale : scale,
          );
          mesh.setMatrixAt(productIndex, matrix);
          indices.set(productId, productIndex + 1);
          shelfSlotIndex += 1;
        }
      });
    });

    this.productInstancedById.forEach((mesh, productId) => {
      mesh.count = indices.get(productId) ?? 0;
      mesh.instanceMatrix.needsUpdate = true;
    });
  }

  getShelfSlotPosition(shelf, slotIndex, def = getShelfDefinition(shelf.shelfTypeId ?? "basic_shelf")) {
    const local = this.getShelfLocalSlot(slotIndex, def);
    local.multiply(new THREE.Vector3(def.width / 1.52, def.height / 1.24, def.depth / 0.44));
    local.applyAxisAngle(new THREE.Vector3(0, 1, 0), shelf.rotation ?? 0);
    return local.add(new THREE.Vector3(shelf.position.x, 0.05, shelf.position.z));
  }

  getShelfLocalSlot(slotIndex, def) {
    const col = slotIndex % def.cols;
    const row = Math.floor(slotIndex / def.cols);
    const cellW = 1.52 / def.cols;
    const rowY = this.getShelfRowY(def, row);
    return new THREE.Vector3(
      -0.76 + cellW / 2 + col * cellW,
      rowY + 0.02,
      0.245,
    );
  }

  getShelfRowY(def, row) {
    if (def.rows <= 1) return 0.64;
    const minY = 0.35;
    const maxY = 1.02;
    return minY + (row / (def.rows - 1)) * (maxY - minY);
  }

  getShelfItemScale(def, multiplier = 1, productId = "milk") {
    const cellW = def.width / def.cols;
    const cellH = def.height / def.rows;
    const size = Math.min(BASE_ICON_SIZE, cellW * 0.68, cellH * 0.42) * multiplier;
    const dimensions = {
      milk: [0.72, 1.2, 0.52],
      bread: [1.0, 0.72, 0.62],
      cereal: [0.82, 1.35, 0.44],
    }[productId] ?? [0.78, 1.0, 0.5];
    return new THREE.Vector3(size * dimensions[0], size * dimensions[1], size * dimensions[2]);
  }

  syncBoxes() {
    const seen = new Set();
    this.gameState.boxes.forEach((box) => {
      seen.add(box.id);
      let group = this.boxMeshes.get(box.id);
      if (!group) {
        group = this.createBoxGroup(box);
        this.scene.add(group);
        this.boxMeshes.set(box.id, group);
      }

      const y = box.carriedBy ? 0.95 + Math.sin(this.clockTime * 9) * 0.035 : 0.23;
      const targetScale = (box.hovered || box.carriedBy) ? 1.12 : 1;
      group.position.set(box.position.x, y, box.position.z);
      group.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.18);
      group.children[0].material.emissive.setHex(box.hovered ? 0x3b2a12 : 0x000000);
      this.syncBoxTooltip(box, group);
    });

    this.removeMissing(this.boxMeshes, seen);
    this.removeMissing(this.boxTooltips, seen, true);
  }

  createBoxGroup(box) {
    const product = this.getProduct(box.productId);
    const group = new THREE.Group();
    const cardboard = new THREE.MeshStandardMaterial({
      color: 0xb78755,
      roughness: 0.82,
      emissive: 0x000000,
      emissiveIntensity: 0.18,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.46, 0.66), cardboard);
    body.castShadow = true;
    body.receiveShadow = true;

    const tape = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.012, 0.69),
      new THREE.MeshStandardMaterial({ color: 0xd8b57d, roughness: 0.7 }),
    );
    tape.position.y = 0.238;

    const iconTexture = getIconTexture(product);
    const labelMaterial = new THREE.MeshBasicMaterial({ map: iconTexture, transparent: true, side: THREE.DoubleSide });
    const front = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), labelMaterial);
    front.position.set(0, 0.03, 0.337);
    const back = front.clone();
    back.position.z = -0.337;
    back.rotation.y = Math.PI;
    const side = front.clone();
    side.position.set(0.337, 0.03, 0);
    side.rotation.y = Math.PI / 2;

    group.add(body, tape, front, back, side);
    return group;
  }

  syncBoxTooltip(box, group) {
    let tooltip = this.boxTooltips.get(box.id);
    if (!box.hovered && !box.carriedBy) {
      if (tooltip) tooltip.material.opacity += (0 - tooltip.material.opacity) * 0.25;
      return;
    }

    const product = this.getProduct(box.productId);
    const signature = `${product.icon}:${product.name}:${box.units}`;
    if (!tooltip) {
      tooltip = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.createLabelTexture(product, `${product.name} Box (${box.units} items)`),
        transparent: true,
        opacity: 0,
        depthTest: false,
        depthWrite: false,
      }));
      tooltip.renderOrder = 21;
      tooltip.scale.set(1.8, 0.38, 1);
      tooltip.userData.signature = signature;
      this.scene.add(tooltip);
      this.boxTooltips.set(box.id, tooltip);
    }

    if (tooltip.userData.signature !== signature) {
      tooltip.material.map?.dispose();
      tooltip.material.map = this.createLabelTexture(product, `${product.name} Box (${box.units} items)`);
      tooltip.userData.signature = signature;
    }
    tooltip.position.lerp(group.position.clone().add(new THREE.Vector3(0, 0.8, 0)), 0.22);
    tooltip.quaternion.copy(this.camera.quaternion);
    tooltip.material.opacity += (1 - tooltip.material.opacity) * 0.22;
  }

  createLabelTexture(product, text) {
    const canvas = document.createElement("canvas");
    canvas.width = 420;
    canvas.height = 96;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "rgba(16, 20, 18, 0.92)";
    this.roundRect(ctx, 8, 10, 404, 72, 18);
    ctx.fill();
    drawProductIcon(ctx, product, 24, 22, 48);
    ctx.fillStyle = "#f8faf5";
    ctx.font = "800 30px system-ui, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 86, 48);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  syncCustomers() {
    const seen = new Set();
    this.gameState.customers.forEach((customer) => {
      seen.add(customer.id);
      let group = this.customerMeshes.get(customer.id);
      if (!group) {
        group = this.createPerson(customer.color, 0xffc99d, 0.34);
        this.scene.add(group);
        this.customerMeshes.set(customer.id, group);
      }

      const animationState = this.getCustomerAnimationState(customer);
      const walkBob = customer.isMoving
        ? Math.abs(Math.sin(this.clockTime * 10.5 + (group.userData.animationOffset ?? 0))) * 0.035
        : Math.sin(this.clockTime * 3 + customer.id.length) * 0.01;
      const carryingItem = customer.items > 0 && ["SATISFIED", "QUEUE", "PAY", "CHECKOUT", "EXIT"].includes(customer.state);
      const carryingBag = carryingItem && customer.hasShoppingBag;
      group.position.set(customer.position.x, walkBob, customer.position.z);
      group.rotation.y = customer.rotation;
      this.animatePerson(group, animationState, { carrying: carryingItem });
      this.syncHeldProduct(group, customer.productId, carryingItem && !carryingBag);
      this.syncShoppingBag(group, customer.shoppingBagType, carryingBag);
      this.syncIntentBubble(customer, group);
      this.syncNarrativeText(customer, group);
    });

    this.removeMissing(this.customerMeshes, seen);
    this.removeMissing(this.intentSprites, seen, true);
    this.removeMissing(this.narrativeSprites, seen, true);
  }

  syncIntentBubble(customer, customerGroup) {
    let bubble = this.intentSprites.get(customer.id);
    const requestedProductId = customer.requestedProductId ?? customer.productId;
    if (!requestedProductId) {
      if (bubble) {
        bubble.material.opacity += (0 - bubble.material.opacity) * 0.18;
        bubble.position.lerp(customerGroup.position.clone().add(new THREE.Vector3(0, 1.92, 0)), 0.18);
        bubble.quaternion.copy(this.camera.quaternion);
      }
      return;
    }
    const fallbackKey = customer.fallbackNoticeTimer > 0
      ? `${customer.fallbackFromProductId}->${customer.fallbackToProductId}:${customer.fallbackNoticeTimer > 0}`
      : "";
    const signature = `${requestedProductId}:${customer.desiredQuantity}:${customer.intentStatus}:${customer.mood}:${customer.thoughtText ?? ""}:${fallbackKey}`;
    if (!bubble) {
      bubble = this.createIntentSprite(signature);
      bubble.position.copy(customerGroup.position).add(new THREE.Vector3(0, 1.9, 0));
      this.scene.add(bubble);
      this.intentSprites.set(customer.id, bubble);
    }

    if (bubble.userData.signature !== signature) {
      bubble.material.map?.dispose();
      bubble.material.map = this.createBubbleTexture(customer);
      bubble.material.needsUpdate = true;
      bubble.userData.signature = signature;
      bubble.userData.bounce = 1;
    }

    const target = new THREE.Vector3(
      customer.position.x,
      1.92 + Math.sin(this.clockTime * 3 + customer.id.length) * 0.08,
      customer.position.z,
    );
    bubble.position.lerp(target, 0.18);
    bubble.quaternion.copy(this.camera.quaternion);

    const desiredOpacity = customer.state === "EXIT" ? 0 : 1;
    bubble.material.opacity += (desiredOpacity - bubble.material.opacity) * 0.16;
    bubble.userData.bounce = Math.max(0, bubble.userData.bounce - 0.08);
    const bounceScale = 1 + Math.sin(bubble.userData.bounce * Math.PI) * 0.16;
    bubble.scale.set(1.32 * bounceScale, 0.9 * bounceScale, 1);
  }

  createIntentSprite(signature) {
    const placeholderCustomer = { productId: this.gameState.products[0].id, desiredQuantity: 1, intentStatus: "waiting", mood: "waiting" };
    const material = new THREE.SpriteMaterial({
      map: this.createBubbleTexture(placeholderCustomer),
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(material);
    sprite.renderOrder = 20;
    sprite.userData.signature = signature;
    sprite.userData.bounce = 1;
    return sprite;
  }

  createBubbleTexture(customer) {
    const product = this.getProduct(customer.requestedProductId ?? customer.productId);
    const fallbackFrom = customer.fallbackNoticeTimer > 0 && customer.fallbackFromProductId
      ? this.getProduct(customer.fallbackFromProductId)
      : null;
    const fallbackTo = customer.fallbackNoticeTimer > 0 && customer.fallbackToProductId
      ? this.getProduct(customer.fallbackToProductId)
      : null;
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 176;
    const ctx = canvas.getContext("2d");
    const statusColor = customer.intentStatus === "unavailable"
      ? "#ef4444"
      : customer.intentStatus === "satisfied"
        ? "#22c55e"
        : customer.mood === "angry"
          ? "#ef4444"
          : "#facc15";

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.shadowColor = "rgba(0, 0, 0, 0.28)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;
    this.roundRect(ctx, 24, 14, 208, 116, 28);
    ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
    ctx.fill();
    ctx.shadowColor = "transparent";

    ctx.beginPath();
    ctx.moveTo(105, 127);
    ctx.lineTo(128, 158);
    ctx.lineTo(151, 127);
    ctx.closePath();
    ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(52, 42, 10, 0, Math.PI * 2);
    ctx.fillStyle = statusColor;
    ctx.fill();

    if (fallbackFrom && fallbackTo) {
      drawProductIcon(ctx, fallbackFrom, 55, 34, 44);
      ctx.font = "900 28px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#111827";
      ctx.fillText(">", 128, 58);
      drawProductIcon(ctx, fallbackTo, 154, 34, 44);
      this.drawBubbleText(ctx, customer.thoughtText, 128, 109, 166);
    } else if (customer.intentStatus === "satisfied") {
      ctx.strokeStyle = "#22c55e";
      ctx.lineWidth = 10;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(76, 66);
      ctx.lineTo(91, 80);
      ctx.lineTo(122, 49);
      ctx.stroke();
    } else if (customer.intentStatus === "unavailable") {
      ctx.font = "900 50px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#ef4444";
      ctx.fillText("!", 98, 66);
    } else {
      drawProductIcon(ctx, product, 52, 35, 54);
    }

    if (!fallbackFrom || !fallbackTo) {
      ctx.font = "900 20px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillStyle = "#111827";
      ctx.fillText(product.name, 120, 50, 78);
      ctx.font = "900 22px system-ui, sans-serif";
      ctx.fillText(`x${customer.desiredQuantity}`, 120, 76);
      this.drawBubbleText(ctx, customer.thoughtText, 128, 109, 166);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  }

  drawBubbleText(ctx, text, x, y, maxWidth) {
    if (!text) return;
    ctx.font = "800 14px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#374151";
    const words = String(text).split(" ");
    const lines = [];
    let line = "";
    words.forEach((word) => {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    });
    if (line) lines.push(line);
    lines.slice(0, 2).forEach((entry, index) => {
      ctx.fillText(entry, x, y + index * 16, maxWidth);
    });
  }

  syncNarrativeText(customer, customerGroup) {
    let sprite = this.narrativeSprites.get(customer.id);
    const visible = customer.narrativeTimer > 0 && customer.narrativeText;
    const signature = `${customer.narrativeText}:${visible}`;
    if (!sprite) {
      sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.createNarrativeTexture(customer.narrativeText || ""),
        transparent: true,
        opacity: 0,
        depthTest: false,
        depthWrite: false,
      }));
      sprite.renderOrder = 22;
      sprite.userData.signature = signature;
      this.scene.add(sprite);
      this.narrativeSprites.set(customer.id, sprite);
    }

    if (sprite.userData.signature !== signature) {
      sprite.material.map?.dispose();
      sprite.material.map = this.createNarrativeTexture(customer.narrativeText || "");
      sprite.material.needsUpdate = true;
      sprite.userData.signature = signature;
    }

    const target = customerGroup.position.clone().add(new THREE.Vector3(0, 2.55, 0));
    sprite.position.lerp(target, 0.18);
    sprite.quaternion.copy(this.camera.quaternion);
    sprite.scale.set(2.25, 0.42, 1);
    const targetOpacity = visible ? Math.min(1, customer.narrativeTimer / 0.35) : 0;
    sprite.material.opacity += (targetOpacity - sprite.material.opacity) * 0.2;
  }

  createNarrativeTexture(text) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 96;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.shadowColor = "rgba(0, 0, 0, 0.32)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 6;
    this.roundRect(ctx, 16, 16, 480, 58, 18);
    ctx.fillStyle = "rgba(17, 24, 20, 0.9)";
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.fillStyle = "#f8faf5";
    ctx.font = "800 25px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 256, 45, 440);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  }

  roundRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
    ctx.closePath();
  }

  syncStaff(staffSystem) {
    if (this.gameState.staff.cashier.hired) {
      this.syncStaffMember("cashier", staffSystem.cashier, 0xebe1c2);
    } else {
      this.removeStaff("cashier");
    }

    if (this.gameState.staff.restocker.hired) {
      this.syncStaffMember("restocker", staffSystem.restocker, 0x7cc68b);
    } else {
      this.removeStaff("restocker");
    }
  }

  syncStaffMember(id, data, color) {
    let group = this.staffMeshes.get(id);
    if (!group) {
      group = this.createPerson(color, 0xffd8a8, 0.36);
      this.scene.add(group);
      this.staffMeshes.set(id, group);
    }
    const animationState = this.getStaffAnimationState(id, data);
    const walkBob = data.isMoving
      ? Math.abs(Math.sin(this.clockTime * 10.5 + (group.userData.animationOffset ?? 0))) * 0.032
      : 0;
    group.position.set(data.position.x, walkBob, data.position.z);
    group.rotation.y = data.rotation;
    this.animatePerson(group, animationState, { carrying: Boolean(data.carryingBoxId) });
  }

  syncDecorations() {
    const seen = new Set();
    this.gameState.placedObjects
      .filter((object) => object.type !== "shelf")
      .forEach((object) => {
        seen.add(object.id);
        let group = this.decorationMeshes.get(object.id);
        if (!group) {
          group = this.createBuildObjectMesh(getBuildItem(object.itemId), false);
          this.scene.add(group);
          this.decorationMeshes.set(object.id, group);
        }
        group.position.set(object.position.x, object.position.y ?? 0, object.position.z);
        group.rotation.y = this.getObjectYaw(object);
        group.scale.setScalar(1);
        this.markBuildPickable(group, object.id);
        if (object.id === this.selectedBuildObjectId) {
          group.scale.multiplyScalar(1.07);
        }
        this.applyDeleteFade(object.id, group);
        this.applyPlacementPop(object.id, group);
      });

    this.removeMissing(this.decorationMeshes, seen);
    this.updateSelectionHelper();
  }

  createBuildObjectMesh(item, ghost) {
    if (item.type === "shelf") {
      const def = getShelfDefinition(item.id);
      const group = this.createShelfMeshOnly(def);
      group.scale.set(def.width / 1.52, def.height / 1.24, def.depth / 0.44);
      if (ghost) this.applyGhostMaterial(group, true);
      return group;
    }

    const group = new THREE.Group();
    if (item.id === "plant") {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.28, 0.34, 16),
        new THREE.MeshStandardMaterial({ color: 0x8b5a38, roughness: 0.75 }),
      );
      pot.position.y = 0.17;
      const leaves = new THREE.Mesh(
        new THREE.SphereGeometry(0.36, 18, 12),
        new THREE.MeshStandardMaterial({ color: 0x3f8f56, roughness: 0.62 }),
      );
      leaves.position.y = 0.64;
      group.add(pot, leaves);
    } else if (item.id === "poster") {
      const stand = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 1.05, 0.08),
        new THREE.MeshStandardMaterial({ color: 0xded8c8, roughness: 0.58 }),
      );
      stand.position.y = 0.65;
      const legs = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.38, 0.18),
        new THREE.MeshStandardMaterial({ color: 0x2d332d, roughness: 0.7 }),
      );
      legs.position.y = 0.19;
      group.add(stand, legs);
    } else if (item.id === "display_fridge") {
      group.add(this.createDisplayFridgeMesh());
    } else if (item.id === "ceiling_light") {
      const glow = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.38, 0.08, 24),
        new THREE.MeshStandardMaterial({
          color: 0xfff1b8,
          emissive: 0xffd36b,
          emissiveIntensity: 1.2,
          roughness: 0.35,
        }),
      );
      glow.position.y = 2.65;
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.75, 1.25, 24, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xfff0bd, transparent: true, opacity: 0.16, depthWrite: false }),
      );
      cone.position.y = 1.9;
      cone.rotation.x = Math.PI;
      group.add(glow, cone);
    } else if (item.id === "queue_marker") {
      const marker = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.045, 32),
        new THREE.MeshStandardMaterial({ color: 0x3d9cff, roughness: 0.48, emissive: 0x0c2b46, emissiveIntensity: 0.28 }),
      );
      marker.position.y = 0.025;
      const arrow = new THREE.Mesh(
        new THREE.ConeGeometry(0.16, 0.3, 3),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }),
      );
      arrow.position.y = 0.085;
      arrow.rotation.x = Math.PI / 2;
      group.add(marker, arrow);
    } else if (item.id === "window") {
      const pane = new THREE.Mesh(
        new THREE.PlaneGeometry(1.4, 1.0),
        new THREE.MeshBasicMaterial({ color: 0x99ccff, transparent: true, opacity: 0.5, side: THREE.DoubleSide }),
      );
      pane.position.y = 1.2;
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(1.52, 1.12, 0.06),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 }),
      );
      frame.position.y = 1.2;
      group.add(frame, pane);
    } else if (item.visual) {
      group.add(this.createVisualDecorationMesh(item));
    } else {
      const marker = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.3, 0.08, 24),
        new THREE.MeshStandardMaterial({ color: 0xf2c94c, roughness: 0.7 }),
      );
      marker.position.y = 0.04;
      group.add(marker);
    }

    group.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    if (ghost) this.applyGhostMaterial(group, true);
    return group;
  }

  createVisualDecorationMesh(item) {
    const group = new THREE.Group();
    const color = item.color ?? 0xd8d2bd;
    const material = (hex = color, options = {}) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.62, ...options });
    const dark = material(0x1f2726, { roughness: 0.72 });
    const metal = material(0xbfc8c9, { metalness: 0.35, roughness: 0.38 });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0xaedfff, roughness: 0.08, transparent: true, opacity: 0.42, transmission: 0.12 });
    const addBox = (size, position, mat = material()) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
      mesh.position.set(...position);
      group.add(mesh);
      return mesh;
    };
    const addCylinder = (radiusTop, radiusBottom, height, position, mat = material(), segments = 18) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), mat);
      mesh.position.set(...position);
      group.add(mesh);
      return mesh;
    };
    const addSphere = (radius, position, mat = material(), width = 18, height = 12) => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, width, height), mat);
      mesh.position.set(...position);
      group.add(mesh);
      return mesh;
    };
    const addPanel = (w, h, y, mat = material()) => addBox([w, h, 0.06], [0, y, 0], mat);

    switch (item.visual) {
      case "wall_art": {
        addPanel(0.88, 0.92, 0.82, material(0xf6f1df));
        addBox([0.76, 0.62, 0.07], [0, 0.83, 0.04], material(color));
        addBox([0.26, 0.2, 0.075], [-0.18, 0.87, 0.08], material(0xf2c94c));
        addBox([0.3, 0.16, 0.075], [0.22, 0.7, 0.08], material(0x4aa36f));
        break;
      }
      case "neon_sign": {
        addPanel(1.02, 0.36, 1.08, dark);
        addBox([0.78, 0.055, 0.08], [0, 1.12, 0.06], material(color, { emissive: color, emissiveIntensity: 1.1 }));
        addBox([0.055, 0.24, 0.08], [-0.34, 1.08, 0.06], material(color, { emissive: color, emissiveIntensity: 0.9 }));
        addBox([0.055, 0.24, 0.08], [0.34, 1.08, 0.06], material(color, { emissive: color, emissiveIntensity: 0.9 }));
        group.add(new THREE.PointLight(color, 0.7, 1.4));
        break;
      }
      case "sculpture": {
        addCylinder(0.24, 0.3, 0.22, [0, 0.11, 0], material(0x303638));
        const torso = addCylinder(0.12, 0.18, 0.62, [0, 0.56, 0], material(color, { metalness: 0.22, roughness: 0.34 }), 8);
        torso.rotation.z = 0.45;
        addSphere(0.16, [0.14, 0.98, 0], material(0xffffff, { metalness: 0.2, roughness: 0.3 }));
        break;
      }
      case "gallery_stand": {
        addCylinder(0.28, 0.34, 0.18, [0, 0.09, 0], material(0x2d332d));
        addBox([0.52, 0.56, 0.42], [0, 0.44, 0], material(color));
        addBox([0.42, 0.08, 0.34], [0, 0.78, 0], material(0xffffff));
        break;
      }
      case "camera": {
        addBox([0.22, 0.14, 0.16], [0, 1.42, 0], material(0xe5ebee));
        addCylinder(0.07, 0.07, 0.12, [0, 1.42, 0.12], dark, 16).rotation.x = Math.PI / 2;
        addBox([0.08, 0.32, 0.08], [0, 1.24, -0.04], metal);
        break;
      }
      case "speakers": {
        [-0.2, 0.2].forEach((x) => {
          addBox([0.24, 0.74, 0.26], [x, 0.42, 0], dark);
          addCylinder(0.07, 0.07, 0.018, [x, 0.55, 0.14], material(0x545f61), 18).rotation.x = Math.PI / 2;
          addCylinder(0.045, 0.045, 0.018, [x, 0.3, 0.14], material(0x8c9698), 18).rotation.x = Math.PI / 2;
        });
        break;
      }
      case "kiosk": {
        addCylinder(0.24, 0.3, 0.08, [0, 0.04, 0], dark);
        addBox([0.18, 0.75, 0.14], [0, 0.43, 0], metal);
        addBox([0.52, 0.68, 0.1], [0, 1.03, 0.04], dark);
        addBox([0.42, 0.5, 0.03], [0, 1.03, 0.105], material(color, { emissive: color, emissiveIntensity: 0.22 }));
        break;
      }
      case "monitor": {
        addBox([0.98, 0.56, 0.08], [0, 1.05, 0], dark);
        addBox([0.84, 0.42, 0.025], [0, 1.05, 0.055], material(color, { emissive: color, emissiveIntensity: 0.28 }));
        break;
      }
      case "scanner": {
        addBox([0.38, 0.18, 0.32], [0, 0.12, 0], dark);
        addBox([0.28, 0.025, 0.18], [0, 0.23, 0.02], material(color, { emissive: color, emissiveIntensity: 0.45 }));
        break;
      }
      case "gumball": {
        addCylinder(0.18, 0.22, 0.55, [0, 0.33, 0], material(color));
        addSphere(0.28, [0, 0.82, 0], glass);
        [0xff5f5f, 0xf2c94c, 0x56ccf2, 0x6fcf97].forEach((hex, i) => addSphere(0.04, [-0.11 + i * 0.07, 0.8 + (i % 2) * 0.08, 0.1], material(hex)));
        addCylinder(0.22, 0.22, 0.06, [0, 1.1, 0], material(color));
        break;
      }
      case "arcade": {
        addBox([0.62, 1.25, 0.48], [0, 0.68, 0], material(color));
        addBox([0.48, 0.34, 0.035], [0, 0.98, 0.255], material(0x55c2ff, { emissive: 0x225577, emissiveIntensity: 0.5 }));
        addBox([0.5, 0.16, 0.18], [0, 0.55, 0.29], dark);
        addSphere(0.035, [-0.12, 0.63, 0.39], material(0xeb5757));
        addSphere(0.035, [0.02, 0.63, 0.39], material(0xf2c94c));
        break;
      }
      case "toy_display": {
        addBox([0.82, 0.72, 0.38], [0, 0.45, 0], material(0xe8d7bd));
        [0.27, 0.48, 0.69].forEach((y) => addBox([0.76, 0.035, 0.42], [0, y, 0], material(0x9b6842)));
        [0xe95f5f, 0x56ccf2, 0xf2c94c].forEach((hex, i) => addSphere(0.085, [-0.24 + i * 0.24, 0.62, 0.16], material(hex)));
        break;
      }
      case "prize_wheel": {
        addBox([0.08, 0.85, 0.08], [0, 0.45, -0.02], metal);
        const wheel = addCylinder(0.34, 0.34, 0.05, [0, 0.95, 0.05], material(color), 32);
        wheel.rotation.x = Math.PI / 2;
        [0, Math.PI / 2, Math.PI, Math.PI * 1.5].forEach((angle, i) => {
          const spoke = addBox([0.32, 0.035, 0.055], [Math.cos(angle) * 0.08, 0.95 + Math.sin(angle) * 0.08, 0.09], material(i % 2 ? 0xeb5757 : 0xf2c94c));
          spoke.rotation.z = angle;
        });
        break;
      }
      case "booth": {
        addBox([0.78, 1.42, 0.58], [0, 0.76, 0], material(color));
        addBox([0.52, 0.36, 0.035], [0, 1.08, 0.31], dark);
        addBox([0.4, 0.24, 0.04], [0, 0.52, 0.31], material(0xf8f4e8));
        break;
      }
      case "floor_lamp": {
        addCylinder(0.18, 0.22, 0.05, [0, 0.025, 0], dark);
        addCylinder(0.025, 0.025, 1.05, [0, 0.55, 0], metal, 12);
        addCylinder(0.2, 0.28, 0.32, [0, 1.2, 0], material(color, { emissive: color, emissiveIntensity: 0.35 }), 18);
        group.add(new THREE.PointLight(color, 0.45, 1.25));
        break;
      }
      case "track_lights": {
        addBox([1.08, 0.06, 0.08], [0, 1.85, 0], dark);
        [-0.36, 0, 0.36].forEach((x) => {
          const lamp = addCylinder(0.09, 0.12, 0.14, [x, 1.74, 0.04], material(color, { emissive: color, emissiveIntensity: 0.28 }), 16);
          lamp.rotation.x = Math.PI / 2;
        });
        break;
      }
      case "sconce": {
        addBox([0.24, 0.42, 0.06], [0, 1.05, -0.04], dark);
        addSphere(0.16, [0, 1.06, 0.08], material(color, { emissive: color, emissiveIntensity: 0.35 }));
        break;
      }
      case "led_strip": {
        addBox([1.08, 0.045, 0.055], [0, 1.2, 0], material(color, { emissive: color, emissiveIntensity: 0.8 }));
        break;
      }
      case "glow_column": {
        addCylinder(0.18, 0.18, 1.15, [0, 0.64, 0], material(color, { transparent: true, opacity: 0.65, emissive: color, emissiveIntensity: 0.55 }), 20);
        addCylinder(0.2, 0.22, 0.08, [0, 0.06, 0], dark);
        addCylinder(0.22, 0.2, 0.08, [0, 1.24, 0], dark);
        break;
      }
      case "bench": {
        addBox([1.12, 0.12, 0.32], [0, 0.43, 0], material(color));
        addBox([1.12, 0.12, 0.12], [0, 0.68, -0.18], material(color));
        [-0.42, 0.42].forEach((x) => addBox([0.08, 0.38, 0.08], [x, 0.2, 0], dark));
        break;
      }
      case "bin": {
        addCylinder(0.22, 0.18, 0.62, [0, 0.33, 0], material(color), 16);
        addCylinder(0.24, 0.24, 0.06, [0, 0.68, 0], dark, 16);
        break;
      }
      case "bike_rack": {
        [-0.28, 0, 0.28].forEach((x) => {
          const hoop = addCylinder(0.035, 0.035, 0.54, [x, 0.34, 0], metal, 12);
          hoop.rotation.z = Math.PI / 2;
          addBox([0.06, 0.34, 0.06], [x - 0.18, 0.18, 0], metal);
          addBox([0.06, 0.34, 0.06], [x + 0.18, 0.18, 0], metal);
        });
        break;
      }
      case "sandwich_board": {
        const left = addBox([0.42, 0.72, 0.055], [-0.12, 0.46, 0], material(color));
        const right = addBox([0.42, 0.72, 0.055], [0.12, 0.46, 0], material(color));
        left.rotation.z = 0.16;
        right.rotation.z = -0.16;
        addBox([0.32, 0.1, 0.065], [0, 0.56, 0.04], material(0x27322f));
        break;
      }
      case "patio_table": {
        addCylinder(0.4, 0.4, 0.06, [0, 0.62, 0], material(color), 24);
        addCylinder(0.05, 0.07, 0.58, [0, 0.32, 0], metal, 12);
        addCylinder(0.25, 0.32, 0.045, [0, 0.04, 0], dark, 20);
        break;
      }
      case "tall_plant": {
        addCylinder(0.18, 0.24, 0.34, [0, 0.17, 0], material(0x8b5a38));
        addCylinder(0.035, 0.045, 0.82, [0, 0.63, 0], material(0x4f6f3c), 8);
        [[0, 1.08, 0], [0.18, 0.9, 0], [-0.16, 0.84, 0.08], [0.06, 0.72, -0.12]].forEach((pos) => addSphere(0.19, pos, material(color)));
        break;
      }
      case "flower_barrel": {
        addCylinder(0.28, 0.24, 0.36, [0, 0.18, 0], material(0x8b5a38), 18);
        [0xeb6fa7, 0xf2c94c, 0x9bdb71, 0xffffff].forEach((hex, i) => addSphere(0.09, [-0.16 + i * 0.1, 0.42 + (i % 2) * 0.05, 0.08], material(hex)));
        break;
      }
      case "small_tree": {
        addCylinder(0.07, 0.1, 0.75, [0, 0.38, 0], material(0x7b5236), 10);
        addSphere(0.34, [0, 0.95, 0], material(color));
        addSphere(0.24, [0.18, 1.12, 0.03], material(0x3fa45b));
        break;
      }
      case "rock_garden": {
        addBox([0.82, 0.06, 0.58], [0, 0.03, 0], material(0x6e754e));
        [[-0.22, 0.13, 0.08], [0.08, 0.12, -0.08], [0.26, 0.1, 0.12]].forEach((pos, i) => addSphere(0.12 - i * 0.015, pos, material(i === 1 ? 0xb7bbb6 : color), 12, 8));
        break;
      }
      case "water_feature": {
        addCylinder(0.36, 0.42, 0.18, [0, 0.09, 0], material(0x596153), 24);
        addCylinder(0.28, 0.28, 0.05, [0, 0.21, 0], material(color, { transparent: true, opacity: 0.72, emissive: 0x174a66, emissiveIntensity: 0.2 }), 24);
        addCylinder(0.06, 0.08, 0.42, [0, 0.42, 0], material(0xaab2ad), 14);
        addSphere(0.09, [0, 0.68, 0], material(color, { transparent: true, opacity: 0.78 }));
        break;
      }
      case "divider_wall": {
        addBox([1.52, 1.45, 0.14], [0, 0.78, 0], material(color));
        addBox([1.58, 0.1, 0.18], [0, 1.52, 0], material(0xb7a88e));
        addBox([1.58, 0.08, 0.2], [0, 0.08, 0], material(0x6f5c47));
        addBox([0.05, 1.38, 0.19], [-0.52, 0.8, 0.01], material(0xd3c8b8));
        addBox([0.05, 1.38, 0.19], [0.52, 0.8, 0.01], material(0xd3c8b8));
        break;
      }
      case "half_wall": {
        addBox([1.42, 0.64, 0.18], [0, 0.38, 0], material(color));
        addBox([1.5, 0.1, 0.24], [0, 0.74, 0], material(0x8b5a38));
        addBox([1.5, 0.06, 0.22], [0, 0.06, 0], material(0x6f5c47));
        break;
      }
      case "glass_partition": {
        addBox([1.48, 0.08, 0.14], [0, 0.08, 0], metal);
        addBox([1.48, 0.08, 0.14], [0, 1.42, 0], metal);
        addBox([0.06, 1.34, 0.14], [-0.72, 0.75, 0], metal);
        addBox([0.06, 1.34, 0.14], [0.72, 0.75, 0], metal);
        addBox([1.34, 1.18, 0.045], [0, 0.76, 0.02], glass);
        break;
      }
      case "queue_railing": {
        addCylinder(0.045, 0.045, 0.72, [-0.58, 0.36, 0], metal, 12);
        addCylinder(0.045, 0.045, 0.72, [0.58, 0.36, 0], metal, 12);
        addBox([1.18, 0.06, 0.08], [0, 0.66, 0], metal);
        addBox([1.18, 0.05, 0.06], [0, 0.38, 0], metal);
        addCylinder(0.08, 0.11, 0.04, [-0.58, 0.02, 0], dark, 12);
        addCylinder(0.08, 0.11, 0.04, [0.58, 0.02, 0], dark, 12);
        break;
      }
      case "doorway_frame": {
        addBox([0.18, 1.68, 0.18], [-0.52, 0.86, 0], material(color));
        addBox([0.18, 1.68, 0.18], [0.52, 0.86, 0], material(color));
        addBox([1.22, 0.18, 0.2], [0, 1.62, 0], material(color));
        addBox([0.9, 0.08, 0.16], [0, 1.42, 0.03], material(0xf2d6a2));
        break;
      }
      case "corner_divider": {
        addBox([1.12, 1.28, 0.16], [0, 0.7, -0.48], material(color));
        addBox([0.16, 1.28, 1.12], [-0.48, 0.7, 0], material(color));
        addBox([1.16, 0.09, 0.19], [0, 1.38, -0.48], material(0xb7a88e));
        addBox([0.19, 0.09, 1.16], [-0.48, 1.38, 0], material(0xb7a88e));
        addBox([0.22, 1.38, 0.22], [-0.48, 0.74, -0.48], material(0x8b5a38));
        break;
      }
      default:
        addCylinder(0.24, 0.28, 0.2, [0, 0.1, 0], material(color));
    }

    return group;
  }

  createDisplayFridgeMesh() {
    const group = new THREE.Group();
    const cabinetMaterial = new THREE.MeshStandardMaterial({ color: 0xd9e0df, roughness: 0.42, metalness: 0.18 });
    const sideMaterial = new THREE.MeshStandardMaterial({ color: 0xb8c3c0, roughness: 0.52, metalness: 0.12 });
    const darkMaterial = new THREE.MeshStandardMaterial({ color: 0x1f2726, roughness: 0.5 });
    const rubberMaterial = new THREE.MeshStandardMaterial({ color: 0x111716, roughness: 0.76 });
    const glassMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xbfe9ff,
      roughness: 0.08,
      metalness: 0,
      transparent: true,
      opacity: 0.34,
      transmission: 0.18,
      thickness: 0.04,
      clearcoat: 0.9,
      clearcoatRoughness: 0.06,
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.64, 0.58), cabinetMaterial);
    body.position.y = 0.86;
    group.add(body);

    const innerShadow = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 1.18, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x26302f, roughness: 0.68 }),
    );
    innerShadow.position.set(0, 0.89, 0.311);
    group.add(innerShadow);

    const topSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.24, 0.035),
      new THREE.MeshBasicMaterial({ map: this.createDisplayFridgeSignTexture() }),
    );
    topSign.position.set(0, 1.58, 0.322);
    group.add(topSign);

    const topCap = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 0.64), sideMaterial);
    topCap.position.y = 1.72;
    const bottomKick = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.16, 0.62), darkMaterial);
    bottomKick.position.y = 0.12;
    group.add(topCap, bottomKick);

    const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(0.41, 1.08, 0.025), glassMaterial);
    leftDoor.position.set(-0.22, 0.88, 0.34);
    const rightDoor = leftDoor.clone();
    rightDoor.position.x = 0.22;
    group.add(leftDoor, rightDoor);

    const frameData = [
      [-0.46, 0.88, 0.355, 0.035, 1.18, 0.045],
      [0.46, 0.88, 0.355, 0.035, 1.18, 0.045],
      [0, 1.47, 0.355, 0.92, 0.035, 0.045],
      [0, 0.29, 0.355, 0.92, 0.035, 0.045],
      [0, 0.88, 0.362, 0.035, 1.14, 0.045],
    ];
    frameData.forEach(([x, y, z, width, height, depth]) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), darkMaterial);
      frame.position.set(x, y, z);
      group.add(frame);
    });

    [-0.045, 0.045].forEach((x) => {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.58, 0.035), rubberMaterial);
      handle.position.set(x, 0.86, 0.405);
      group.add(handle);
    });

    const shelfMaterial = new THREE.MeshStandardMaterial({ color: 0xe8eeee, roughness: 0.36, metalness: 0.14 });
    [0.54, 0.82, 1.1].forEach((y) => {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.025, 0.36), shelfMaterial);
      shelf.position.set(0, y, 0.22);
      group.add(shelf);
    });

    const productColors = [0xdf4c3f, 0x49a56d, 0x3a78d8, 0xf0c24b, 0xffffff, 0x8a56d6];
    [0.42, 0.7, 0.98, 1.26].forEach((y, row) => {
      for (let col = 0; col < 6; col += 1) {
        const item = new THREE.Mesh(
          new THREE.BoxGeometry(0.085, 0.16, 0.07),
          new THREE.MeshStandardMaterial({
            color: productColors[(row + col) % productColors.length],
            roughness: 0.44,
          }),
        );
        item.position.set(-0.32 + col * 0.128, y, 0.35 - (col % 2) * 0.055);
        group.add(item);
      }
    });

    for (let i = 0; i < 5; i += 1) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.012, 0.018), rubberMaterial);
      vent.position.set(-0.32 + i * 0.16, 1.735, 0.336);
      group.add(vent);
    }

    [
      [-0.38, 0.02, -0.22],
      [0.38, 0.02, -0.22],
      [-0.38, 0.02, 0.22],
      [0.38, 0.02, 0.22],
    ].forEach(([x, y, z]) => {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.04, 12), rubberMaterial);
      foot.position.set(x, y, z);
      group.add(foot);
    });

    const glow = new THREE.PointLight(0xcff6ff, 0.45, 1.25);
    glow.position.set(0, 1.05, 0.22);
    group.add(glow);

    return group;
  }

  createDisplayFridgeSignTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 80;
    const ctx = canvas.getContext("2d");
    const gradient = ctx.createLinearGradient(0, 0, 256, 0);
    gradient.addColorStop(0, "#0f5a85");
    gradient.addColorStop(1, "#2bb3d6");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 80);
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.fillRect(0, 0, 256, 14);
    ctx.fillStyle = "#f8fbff";
    ctx.font = "900 28px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("COLD DRINKS", 128, 40);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  }

  setWallColor(color) {
    this.gameState.storeStyle = this.gameState.storeStyle ?? {};
    this.gameState.storeStyle.wallColor = color;
    this.gameState.storeStyle.ownedStyles = this.gameState.storeStyle.ownedStyles ?? ["wall_f3efe3", "floor_tiles", "floor_tint_ffffff"];
    this.wallMeshes.forEach((wall) => wall.material.color.set(color));
  }

  setFloorStyle(style) {
    this.gameState.storeStyle = this.gameState.storeStyle ?? {};
    this.gameState.storeStyle.floorStyle = style;
    this.gameState.storeStyle.ownedStyles = this.gameState.storeStyle.ownedStyles ?? ["wall_f3efe3", "floor_tiles", "floor_tint_ffffff"];
    if (!this.floorMesh) return;
    this.floorMesh.material.map = this.createFloorTexture(style, this.gameState.storeStyle.floorTint ?? "#ffffff");
    this.floorMesh.material.color.set(0xffffff);
    this.floorMesh.material.needsUpdate = true;
  }

  setFloorTint(tint) {
    this.gameState.storeStyle = this.gameState.storeStyle ?? {};
    this.gameState.storeStyle.floorTint = tint;
    this.gameState.storeStyle.ownedStyles = this.gameState.storeStyle.ownedStyles ?? ["wall_f3efe3", "floor_tiles", "floor_tint_ffffff"];
    if (!this.floorMesh) return;
    this.floorMesh.material.map = this.createFloorTexture(this.gameState.storeStyle.floorStyle ?? "tiles", tint);
    this.floorMesh.material.color.set(0xffffff);
    this.floorMesh.material.needsUpdate = true;
  }

  createFloorTexture(style, tint = "#ffffff") {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (style === "checker") {
      for (let y = 0; y < 256; y += 64) {
        for (let x = 0; x < 256; x += 64) {
          ctx.fillStyle = ((x + y) / 64) % 2 === 0 ? "#f3f4ee" : "#4c5550";
          ctx.fillRect(x, y, 64, 64);
        }
      }
      ctx.strokeStyle = "rgba(18, 22, 20, 0.28)";
      ctx.lineWidth = 3;
      for (let i = 0; i <= 256; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 256);
        ctx.moveTo(0, i);
        ctx.lineTo(256, i);
        ctx.stroke();
      }
    } else if (style === "marble") {
      ctx.fillStyle = "#eef0eb";
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = "rgba(145, 154, 151, 0.42)";
      ctx.lineWidth = 5;
      for (let i = -60; i < 330; i += 34) {
        ctx.beginPath();
        ctx.moveTo(i, 256);
        ctx.bezierCurveTo(i + 26, 180, i + 90, 110, i + 44, 0);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(255,255,255,0.68)";
      ctx.lineWidth = 2;
      for (let i = -30; i < 290; i += 56) {
        ctx.beginPath();
        ctx.moveTo(i, 256);
        ctx.bezierCurveTo(i + 42, 170, i + 80, 90, i + 58, 0);
        ctx.stroke();
      }
    } else if (style === "dark_tile") {
      ctx.fillStyle = "#343b38";
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = "#202622";
      ctx.lineWidth = 4;
      for (let i = 0; i <= 256; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 256);
        ctx.moveTo(0, i);
        ctx.lineTo(256, i);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(255,255,255,0.035)";
      ctx.fillRect(8, 8, 46, 46);
      ctx.fillRect(136, 72, 46, 46);
    } else if (style === "carpet") {
      ctx.fillStyle = "#627567";
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 256; i += 8) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 46, 256);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(0,0,0,0.08)";
      for (let i = 0; i < 256; i += 11) {
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(256, i + 22);
        ctx.stroke();
      }
    } else if (style === "herringbone") {
      ctx.fillStyle = "#9b6a3d";
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = "#6f4628";
      ctx.lineWidth = 5;
      for (let y = -32; y < 288; y += 32) {
        for (let x = -32; x < 288; x += 64) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + 32, y + 32);
          ctx.lineTo(x + 64, y);
          ctx.stroke();
        }
      }
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.lineWidth = 2;
      for (let y = 0; y < 256; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(256, y);
        ctx.stroke();
      }
    } else {
      const colors = {
        tiles: ["#d8ded0", "#bfc8ba"],
        wood: ["#9b6a3d", "#7d4f2d"],
        concrete: ["#8b9088", "#747a73"],
      }[style] ?? ["#d8ded0", "#bfc8ba"];
      ctx.fillStyle = colors[0];
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = colors[1];
      ctx.lineWidth = style === "wood" ? 10 : 3;
      for (let i = 0; i <= 256; i += style === "wood" ? 32 : 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 256);
        ctx.stroke();
        if (style !== "wood") {
          ctx.beginPath();
          ctx.moveTo(0, i);
          ctx.lineTo(256, i);
          ctx.stroke();
        }
      }
    }
    this.applyFloorTint(ctx, tint);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(style === "herringbone" ? 8 : 6, style === "herringbone" ? 7 : 5);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  applyFloorTint(ctx, tint) {
    if (!tint || tint.toLowerCase() === "#ffffff") return;
    ctx.save();
    ctx.globalAlpha = 0.46;
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, 256, 256);
    ctx.globalAlpha = 0.16;
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 256, 256);
    ctx.restore();
  }

  applyGhostMaterial(group, valid) {
    const color = valid ? 0xb7d8bc : 0xd8a6a6;
    group.traverse((child) => {
      if (!child.isMesh) return;
      if (!child.userData.buildGhostMaterial) {
        child.material = new THREE.MeshStandardMaterial({
          color,
          transparent: true,
          opacity: 0.34,
          roughness: 0.72,
          emissive: color,
          emissiveIntensity: 0.05,
        });
        child.userData.buildGhostMaterial = true;
      } else {
        child.material.color.setHex(color);
        child.material.emissive.setHex(color);
      }
      child.castShadow = false;
      child.receiveShadow = false;
    });
  }

  setBuildMode(active) {
    this.buildMode = active;
  }

  showBuildGrid(show) {
    if (show && !this.buildGrid) {
      this.buildGrid = new THREE.GridHelper(13, 26, 0x6f8a72, 0x687467);
      this.buildGrid.material.transparent = true;
      this.buildGrid.material.opacity = 0.28;
      this.buildGrid.position.y = 0.04;
      this.scene.add(this.buildGrid);
    }
    if (this.buildGrid) this.buildGrid.visible = show;
  }

  createBuildPreview(item) {
    this.hideBuildPreview();
    this.buildPreview = this.createBuildObjectMesh(item, true);
    this.scene.add(this.buildPreview);
  }

  updateBuildPreview(position, rotation, valid) {
    if (!this.buildPreview) return;
    this.buildPreview.visible = true;
    this.buildPreview.position.lerp(position, 0.35);
    this.buildPreview.rotation.y = rotation;
    this.applyGhostMaterial(this.buildPreview, valid);
  }

  hideBuildPreview() {
    if (!this.buildPreview) return;
    this.scene.remove(this.buildPreview);
    this.buildPreview = null;
  }

  playPlacementPop(id) {
    this.placementPops.delete(id);
  }

  playDeleteFade(id) {
    const source = this.getBuildObjectGroup(id);
    if (!source) return;
    const ghost = source.clone(true);
    ghost.traverse((child) => {
      if (!child.isMesh || !child.material) return;
      child.material = child.material.clone();
      child.material.transparent = true;
      child.material.opacity = 1;
      child.castShadow = false;
    });
    this.scene.add(ghost);
    this.deleteGhosts.push({ group: ghost, life: 1 });
  }

  applyPlacementPop(id, group) {
    if (!id || !this.placementPops.has(id)) return;
    this.placementPops.delete(id);
  }

  applyDeleteFade(id, group) {
    if (!id || !this.deleteFades.has(id)) return;
    const value = this.deleteFades.get(id);
    group.traverse((child) => {
      if (child.isMesh && child.material) {
        child.material.transparent = true;
        child.material.opacity = value;
      }
    });
    const next = value - 0.12;
    if (next <= 0) this.deleteFades.delete(id);
    else this.deleteFades.set(id, next);
  }

  updateDeleteGhosts(deltaTime) {
    this.deleteGhosts = this.deleteGhosts.filter((ghost) => {
      ghost.life -= deltaTime * 3.8;
      ghost.group.scale.multiplyScalar(0.985);
      ghost.group.traverse((child) => {
        if (child.isMesh && child.material) child.material.opacity = Math.max(0, ghost.life);
      });
      if (ghost.life > 0) return true;
      this.scene.remove(ghost.group);
      return false;
    });
  }

  setSelectedBuildObject(objectId) {
    this.selectedBuildObjectId = objectId;
    if (!objectId && this.selectionHelper) {
      this.scene.remove(this.selectionHelper);
      this.selectionHelper = null;
    }
  }

  updateSelectionHelper() {
    if (!this.selectedBuildObjectId) return;
    const group = this.getBuildObjectGroup(this.selectedBuildObjectId);
    if (!group) return;
    if (!this.selectionHelper) {
      this.selectionHelper = new THREE.BoxHelper(group, 0x9fb8a3);
      this.selectionHelper.material.depthTest = false;
      this.selectionHelper.material.transparent = true;
      this.selectionHelper.material.opacity = 0.55;
      this.selectionHelper.renderOrder = 30;
      this.scene.add(this.selectionHelper);
    }
    this.selectionHelper.setFromObject(group);
  }

  getBuildObjectGroup(objectId) {
    const shelf = this.gameState.shelves.find((candidate) => candidate.buildObjectId === objectId);
    if (shelf) return this.shelfMeshes.get(shelf.id)?.group ?? null;
    return this.decorationMeshes.get(objectId) ?? null;
  }

  getBuildPickMeshes() {
    const meshes = [];
    this.gameState.shelves.forEach((shelf) => {
      if (!shelf.buildObjectId) return;
      const group = this.shelfMeshes.get(shelf.id)?.group;
      if (group) group.traverse((child) => {
        if (child.isMesh) meshes.push(child);
      });
    });
    this.wallMeshes.forEach((wall) => {
      if (wall.userData.buildObjectId) meshes.push(wall);
    });
    this.decorationMeshes.forEach((group) => {
      group.traverse((child) => {
        if (child.isMesh) meshes.push(child);
      });
    });
    return meshes;
  }

  markBuildPickable(group, objectId) {
    const object = this.gameState.placedObjects.find((candidate) => candidate.id === objectId);
    group.traverse((child) => {
      if (!child.isMesh) return;
      child.userData.buildObjectId = objectId;
      child.userData.id = objectId;
      child.userData.type = object?.type ?? "build";
      child.userData.editable = object?.editable ?? true;
    });
  }

  getObjectYaw(object) {
    return typeof object.rotation === "number" ? object.rotation : object.rotation?.y ?? 0;
  }

  syncPlayer() {
    const player = this.gameState.player;
    const animationState = player.isMoving ? "walk" : player.carryingBoxId ? "carry" : "idle";
    const walkBob = player.isMoving
      ? Math.abs(Math.sin(this.clockTime * 10.5 + (this.playerGroup.userData.animationOffset ?? 0))) * 0.04
      : 0;
    this.playerGroup.position.set(player.position.x, walkBob, player.position.z);
    this.playerGroup.rotation.y = player.rotation;
    this.animatePerson(this.playerGroup, animationState, { carrying: Boolean(player.carryingBoxId) });
  }

  updateCashierRadiusIndicator() {
    if (!this.cashierRadiusMesh) return;
    const player = this.gameState.player.position;
    const center = this.cashierRadiusMesh.position;
    const distanceToCashier = Math.hypot(player.x - center.x, player.z - center.z);
    const inRange = this.gameState.player.atCashier || distanceToCashier < CASHIER_INTERACTION_RANGE;
    this.cashierRadiusMesh.material.color.setHex(inRange ? 0x34d97b : 0xff5f5f);
    const baseOpacity = distanceToCashier < 2.5 ? 0.4 : 0.15;
    const pulse = 0.04 + Math.sin(this.clockTime * 3.2) * 0.025;
    this.cashierRadiusMesh.material.opacity = Math.max(0.08, baseOpacity + pulse);
  }

  updateCamera(deltaTime) {
    const t = Math.min(1, deltaTime * 10);
    const player = this.gameState.player.position;
    this.gameplayCamera.yaw += (this.gameplayCamera.targetYaw - this.gameplayCamera.yaw) * t;
    this.gameplayCamera.pitch += (this.gameplayCamera.targetPitch - this.gameplayCamera.pitch) * t;

    const pivot = new THREE.Vector3(player.x, this.gameplayCamera.height, player.z);
    const distance = this.gameplayCamera.distance;
    const offset = new THREE.Vector3(
      Math.sin(this.gameplayCamera.yaw) * Math.cos(this.gameplayCamera.pitch) * distance,
      -Math.sin(this.gameplayCamera.pitch) * distance,
      Math.cos(this.gameplayCamera.yaw) * Math.cos(this.gameplayCamera.pitch) * distance,
    );
    const targetPosition = pivot.clone().add(offset);
    this.camera.position.lerp(targetPosition, t);
    this.lookAtSmooth(pivot, t);
  }

  updateStockingCamera(deltaTime) {
    const shelf = this.gameState.shelves.find((candidate) => candidate.id === this.gameState.stockingMode.shelfId);
    if (!shelf) {
      this.updateCamera(deltaTime);
      return;
    }

    const t = Math.min(1, deltaTime * 9);
    const yaw = shelf.rotation ?? 0;
    const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const side = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const target = new THREE.Vector3(shelf.position.x, 0.72, shelf.position.z);
    const cameraTarget = target
      .clone()
      .addScaledVector(forward, 2.05)
      .addScaledVector(side, 0.18)
      .add(new THREE.Vector3(0, 0.62, 0));
    this.camera.position.lerp(cameraTarget, t);
    this.lookAtSmooth(target.clone().add(new THREE.Vector3(0, 0.58, 0)), t);
  }

  lookAtSmooth(target, t) {
    const lookMatrix = new THREE.Matrix4().lookAt(this.camera.position, target, this.camera.up);
    const targetQuaternion = new THREE.Quaternion().setFromRotationMatrix(lookMatrix);
    this.camera.quaternion.slerp(targetQuaternion, t);
  }

  removeStaff(id) {
    const group = this.staffMeshes.get(id);
    if (group) {
      this.scene.remove(group);
      this.staffMeshes.delete(id);
    }
  }

  removeMissing(map, seen, disposeMaterial = false) {
    map.forEach((entry, id) => {
      if (!seen.has(id)) {
        const mesh = entry.group ?? entry;
        this.scene.remove(mesh);
        if (disposeMaterial) {
          mesh.material.map?.dispose();
          mesh.material.dispose();
        }
        map.delete(id);
      }
    });
  }

  resize() {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }
}
