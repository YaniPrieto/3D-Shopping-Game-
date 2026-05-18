import * as THREE from "three";
import { BUILD_CATEGORIES, getBuildItem } from "./BuildCatalog.js";
import { Shelf } from "./Shelf.js";

const STORE_BOUNDS = { minX: -5.8, maxX: 5.8, minZ: -4.6, maxZ: 5.7 };
const WALL_CLEARANCE = 0.45;
const CASHIER_NO_BUILD_ZONE = { x: 4.35, z: 2.65, halfX: 2, halfZ: 2 };
export const BUILD_STATE = {
  IDLE: "idle",
  SELECT_ITEM: "select_item",
  PLACING: "placing",
  EDITING: "editing",
};

export class BuildManager {
  constructor(gameState, renderSystem) {
    this.gameState = gameState;
    this.renderSystem = renderSystem;
    this.categories = BUILD_CATEGORIES;
    this.active = false;
    this.snapToGrid = true;
    this.gridVisible = true;
    this.selectedItemId = "basic_shelf";
    this.selectedObjectId = null;
    this.focusSelectedObject = false;
    this.buildState = BUILD_STATE.IDLE;
    this.currentBuildItem = null;
    this.editMode = "idle";
    this.movingObject = null;
    this.rotationTarget = 0;
    this.rotationCurrent = 0;
    this.pointer = new THREE.Vector2();
    this.raycaster = new THREE.Raycaster();
    this.floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.previewPosition = new THREE.Vector3(0, 0, 0);
    this.validPlacement = false;
    this.invalidPlacementReason = "";
    this.orbit = {
      pivot: new THREE.Vector3(0, 0, 0.4),
      targetPivot: new THREE.Vector3(0, 0, 0.4),
      yaw: 0,
      pitch: 0.92,
      distance: 10,
      targetYaw: 0,
      targetPitch: 0.92,
      targetDistance: 10,
      rotating: false,
      panning: false,
      rightMoved: false,
      lastX: 0,
      lastY: 0,
    };

    this.bindEvents();
  }

  bindEvents() {
    window.addEventListener("keydown", (event) => this.handleKey(event));
    this.renderSystem.canvas.addEventListener("pointermove", (event) => this.handlePointerMove(event));
    this.renderSystem.canvas.addEventListener("pointerdown", (event) => this.handlePointerDown(event));
    this.renderSystem.canvas.addEventListener("pointerup", (event) => this.handlePointerUp(event));
    this.renderSystem.canvas.addEventListener("contextmenu", (event) => {
      if (this.active) event.preventDefault();
    });
    this.renderSystem.canvas.addEventListener("wheel", (event) => this.handleWheel(event), { passive: false });
  }

  handleKey(event) {
    const key = event.key.toLowerCase();
    if (event.repeat || this.isTypingInField()) return;

    if (key === "b") {
      event.preventDefault();
      if (!this.active && !this.canEnterBuildMode()) return;
      this.setActive(!this.active);
      return;
    }

    if (!this.active) return;

    if (["q", "e", "g", "escape", "delete", "w", "a", "s", "d"].includes(key)) {
      event.preventDefault();
    }

    const panStep = 0.35;
    const handlers = {
      q: () => { this.rotationTarget -= Math.PI / 2; },
      e: () => { this.rotationTarget += Math.PI / 2; },
      g: () => this.toggleGridSnap(),
      escape: () => this.setActive(false),
      delete: () => this.deleteSelected(),
      w: () => { this.orbit.targetPivot.z -= panStep; },
      s: () => { this.orbit.targetPivot.z += panStep; },
      a: () => { this.orbit.targetPivot.x -= panStep; },
      d: () => { this.orbit.targetPivot.x += panStep; },
    };

    handlers[key]?.();
  }

  handlePointerMove(event) {
    this.setPointer(event);
    if (!this.active) return;

    if (this.orbit.rotating) {
      const dx = event.clientX - this.orbit.lastX;
      const dy = event.clientY - this.orbit.lastY;
      if (Math.abs(dx) + Math.abs(dy) > 2) this.orbit.rightMoved = true;
      this.orbit.targetYaw -= dx * 0.008;
      this.orbit.targetPitch = Math.max(0.45, Math.min(1.35, this.orbit.targetPitch + dy * 0.006));
      this.orbit.lastX = event.clientX;
      this.orbit.lastY = event.clientY;
      return;
    }

    if (this.orbit.panning) {
      const dx = event.clientX - this.orbit.lastX;
      const dy = event.clientY - this.orbit.lastY;
      this.panCamera(dx, dy);
      this.orbit.lastX = event.clientX;
      this.orbit.lastY = event.clientY;
      return;
    }

    this.updatePreviewFromPointer();
  }

  handlePointerDown(event) {
    if (!this.active) return;

    if (event.button === 2) {
      this.startOrbit(event);
      event.preventDefault();
      return;
    }

    if (event.button === 1) {
      this.startPan(event);
      event.preventDefault();
      return;
    }

    if (event.button === 0) this.handlePrimaryClick();
  }

  handlePointerUp(event) {
    if (event.button === 2) {
      if (this.active && !this.orbit.rightMoved) this.cancelPlacement();
      this.orbit.rotating = false;
    }
    if (event.button === 1) this.orbit.panning = false;
  }

  handleWheel(event) {
    if (!this.active) return;
    event.preventDefault();
    this.orbit.targetDistance = Math.max(5, Math.min(18, this.orbit.targetDistance + event.deltaY * 0.01));
  }

  setPointer(event) {
    const rect = this.renderSystem.canvas.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
  }

  setActive(active) {
    this.active = active;
    this.gameState.buildMode.active = active;
    document.body.classList.toggle("build-mode", active);
    this.renderSystem.setBuildMode(active);
    if (active) this.enterBuildMode();
    else this.exitBuildMode();
  }

  selectItem(itemId) {
    const item = getBuildItem(itemId);
    if (!this.isUnlocked(item)) {
      this.gameState.message = `${item.name} requires store level ${item.unlockLevel ?? 1}.`;
      return false;
    }
    if (this.getOwnedCount(item.id) <= 0) {
      this.gameState.message = `Buy ${item.name} stock before placing.`;
      return false;
    }
    this.selectedItemId = itemId;
    this.startPlacing(item);
    this.renderSystem.createBuildPreview(item);
    this.updatePreviewFromPointer();
    return true;
  }

  update(deltaTime) {
    if (!this.active) return;
    this.rotationCurrent += (this.rotationTarget - this.rotationCurrent) * Math.min(1, deltaTime * 12);
    if (this.buildState === BUILD_STATE.PLACING || this.editMode === "move") {
      this.updatePreviewFromPointer();
      this.renderSystem.updateBuildPreview(this.previewPosition, this.rotationCurrent, this.validPlacement);
    }
    if (this.selectedObjectId && this.focusSelectedObject) {
      this.focusSelected(deltaTime);
    }
    this.updateBuildCamera(deltaTime);
  }

  updatePreviewFromPointer() {
    if (this.buildState !== BUILD_STATE.PLACING && this.editMode !== "move") {
      this.validPlacement = false;
      return;
    }
    this.raycaster.setFromCamera(this.pointer, this.renderSystem.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.floorPlane, hit)) return;
    this.previewPosition.copy(this.snapToGrid ? this.snap(hit) : hit);
    this.previewPosition.y = 0;
    const item = this.editMode === "move" && this.movingObject
      ? getBuildItem(this.movingObject.itemId)
      : this.currentBuildItem ?? getBuildItem(this.selectedItemId);
    this.validPlacement = this.isValidPlacement(this.previewPosition, this.rotationTarget, item, this.movingObject?.id ?? null);
  }

  snap(point) {
    return new THREE.Vector3(Math.round(point.x * 2) / 2, 0, Math.round(point.z * 2) / 2);
  }

  isValidPlacement(position, rotation, item, ignoreObjectId = null) {
    const half = this.getRotatedHalfSize(item, rotation);
    this.invalidPlacementReason = "";
    if (
      position.x - half.x < STORE_BOUNDS.minX ||
      position.x + half.x > STORE_BOUNDS.maxX ||
      position.z - half.z < STORE_BOUNDS.minZ ||
      position.z + half.z > STORE_BOUNDS.maxZ
    ) {
      this.invalidPlacementReason = "Outside store bounds.";
      return false;
    }

    const needsWallClearance = item.type !== "structure";
    if (needsWallClearance && (
      position.x - half.x < STORE_BOUNDS.minX + WALL_CLEARANCE ||
      position.x + half.x > STORE_BOUNDS.maxX - WALL_CLEARANCE ||
      position.z - half.z < STORE_BOUNDS.minZ + WALL_CLEARANCE
    )) {
      this.invalidPlacementReason = "Too close to wall.";
      return false;
    }

    const candidate = { x: position.x, z: position.z, half };
    if (this.overlaps(candidate, { x: CASHIER_NO_BUILD_ZONE.x, z: CASHIER_NO_BUILD_ZONE.z, half: { x: CASHIER_NO_BUILD_ZONE.halfX, z: CASHIER_NO_BUILD_ZONE.halfZ } })) {
      this.invalidPlacementReason = "Too close to cashier.";
      return false;
    }
    if (this.getOccupiedRects(ignoreObjectId).some((rect) => this.overlaps(candidate, rect))) {
      this.invalidPlacementReason = "Overlaps another object.";
      return false;
    }
    return true;
  }

  getRotatedHalfSize(item, rotation) {
    const normalized = Math.abs(Math.round(rotation / (Math.PI / 2))) % 2;
    const width = normalized === 0 ? item.size[0] : item.size[2];
    const depth = normalized === 0 ? item.size[2] : item.size[0];
    return { x: width / 2, z: depth / 2 };
  }

  getObjectHalfSize(object) {
    const item = getBuildItem(object.itemId);
    const size = object.size ?? item.size;
    const normalized = Math.abs(Math.round(this.getObjectYaw(object) / (Math.PI / 2))) % 2;
    const width = normalized === 0 ? size[0] : size[2];
    const depth = normalized === 0 ? size[2] : size[0];
    return { x: width / 2, z: depth / 2 };
  }

  getOccupiedRects(ignoreObjectId = null) {
    const shelfRects = this.gameState.shelves
      .filter((shelf) => shelf.unlocked && shelf.buildObjectId !== ignoreObjectId)
      .map((shelf) => {
        const object = this.getPlacedObject(shelf.buildObjectId);
        return {
          x: shelf.position.x,
          z: shelf.position.z,
          half: object ? this.getObjectHalfSize(object) : this.getRotatedHalfSize(getBuildItem(shelf.shelfTypeId ?? "basic_shelf"), shelf.rotation ?? 0),
        };
      });
    const objectRects = this.gameState.placedObjects
      .filter((object) => object.id !== ignoreObjectId && object.type !== "shelf")
      .map((object) => ({
      x: object.position.x,
      z: object.position.z,
      half: this.getObjectHalfSize(object),
    }));
    return [...shelfRects, ...objectRects];
  }

  overlaps(a, b) {
    const padding = 0.12;
    return Math.abs(a.x - b.x) < a.half.x + b.half.x + padding
      && Math.abs(a.z - b.z) < a.half.z + b.half.z + padding;
  }

  confirmPlacement() {
    if (this.editMode === "move") return this.commitMove();
    if (this.buildState !== BUILD_STATE.PLACING) return false;
    const placedObjectId = this.placeSelected();
    if (!placedObjectId) return false;
    this.selectObject(placedObjectId, { focusCamera: false });
    this.currentBuildItem = null;
    this.renderSystem.hideBuildPreview();
    return true;
  }

  placeSelected() {
    const item = this.currentBuildItem ?? getBuildItem(this.selectedItemId);
    if (!this.isUnlocked(item)) {
      this.gameState.message = `${item.name} requires store level ${item.unlockLevel ?? 1}.`;
      return null;
    }
    if (this.getOwnedCount(item.id) <= 0) {
      this.gameState.message = `No ${item.name} in build storage.`;
      return null;
    }
    if (!this.validPlacement) {
      this.gameState.message = this.invalidPlacementReason || "Invalid placement.";
      return null;
    }

    this.gameState.buildInventory[item.id] -= 1;
    const id = `build-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const object = {
      id,
      itemId: item.id,
      type: item.type,
      attractiveness: item.attractiveness ?? 0,
      editable: true,
      refundable: true,
      cost: item.cost,
      position: { x: this.previewPosition.x, y: 0, z: this.previewPosition.z },
      rotation: { x: 0, y: this.rotationTarget, z: 0 },
    };
    this.gameState.placedObjects.push(object);

    if (item.type === "shelf") {
      this.gameState.shelves.push(new Shelf(
        `shelf-${id}`,
        { x: object.position.x, z: object.position.z },
        {
          unlocked: true,
          buildObjectId: id,
          rotation: object.rotation.y,
          shelfTypeId: item.id,
          capacity: item.capacity,
        },
      ));
    }

    this.gameState.message = `Placed ${item.name}.`;
    this.renderSystem.playPlacementPop(id);
    return id;
  }

  pickPlacedObject() {
    this.raycaster.setFromCamera(this.pointer, this.renderSystem.camera);
    const intersections = this.raycaster.intersectObjects(this.renderSystem.getBuildPickMeshes(), true);
    return intersections[0]?.object.userData.buildObjectId ?? null;
  }

  selectObject(objectId, { focusCamera = true } = {}) {
    if (!objectId) return;
    this.selectedObjectId = objectId;
    this.focusSelectedObject = focusCamera;
    this.gameState.buildMode.selectedObjectId = objectId;
    this.gameState.buildMode.selectedItemId = null;
    this.currentBuildItem = null;
    this.movingObject = null;
    this.buildState = BUILD_STATE.EDITING;
    this.editMode = "selected";
    const object = this.getPlacedObject(objectId);
    if (object) {
      this.rotationTarget = this.getObjectYaw(object);
      this.rotationCurrent = this.rotationTarget;
    }
    this.renderSystem.hideBuildPreview();
    this.renderSystem.setSelectedBuildObject(objectId);
  }

  clearSelection(clearPreview = true) {
    this.selectedObjectId = null;
    this.focusSelectedObject = false;
    this.gameState.buildMode.selectedObjectId = null;
    this.renderSystem.setSelectedBuildObject(null);
    if (clearPreview) this.renderSystem.hideBuildPreview();
  }

  beginMoveSelected() {
    const object = this.getPlacedObject(this.selectedObjectId);
    if (!object) return;
    this.editMode = "move";
    this.buildState = BUILD_STATE.PLACING;
    this.movingObject = object;
    this.selectedItemId = object.itemId;
    this.rotationTarget = this.getObjectYaw(object);
    this.rotationCurrent = this.rotationTarget;
    this.previewPosition.set(object.position.x, 0, object.position.z);
    this.renderSystem.createBuildPreview(getBuildItem(object.itemId));
  }

  rotateSelected() {
    const object = this.getPlacedObject(this.selectedObjectId);
    if (!object) return;
    const nextRotation = this.getObjectYaw(object) + Math.PI / 2;
    if (!this.isValidPlacement(new THREE.Vector3(object.position.x, 0, object.position.z), nextRotation, getBuildItem(object.itemId), object.id)) {
      this.gameState.message = this.invalidPlacementReason || "Rotation blocked by nearby objects.";
      return;
    }
    this.setObjectTransform(object, object.position.x, object.position.z, nextRotation);
    this.renderSystem.playPlacementPop(object.id);
  }

  commitMove() {
    if (!this.movingObject || !this.validPlacement) {
      this.gameState.message = this.invalidPlacementReason || "Invalid move target.";
      return false;
    }
    this.setObjectTransform(this.movingObject, this.previewPosition.x, this.previewPosition.z, this.rotationTarget);
    this.gameState.message = `Moved ${getBuildItem(this.movingObject.itemId).name}.`;
    this.renderSystem.hideBuildPreview();
    this.renderSystem.playPlacementPop(this.movingObject.id);
    this.selectObject(this.movingObject.id);
    this.movingObject = null;
    return true;
  }

  deleteSelected() {
    return this.sellSelected();
  }

  storeSelected() {
    const object = this.getPlacedObject(this.selectedObjectId);
    if (!object) return false;
    const item = getBuildItem(object.itemId);
    const shelf = object.type === "shelf"
      ? this.gameState.shelves.find((candidate) => candidate.buildObjectId === object.id)
      : null;
    if (shelf?.currentStock > 0) {
      this.gameState.message = "Empty the shelf before storing it.";
      return false;
    }
    this.renderSystem.playDeleteFade(object.id);
    this.gameState.placedObjects = this.gameState.placedObjects.filter((candidate) => candidate.id !== object.id);
    if (object.type === "shelf") {
      this.gameState.shelves = this.gameState.shelves.filter((shelf) => shelf.buildObjectId !== object.id);
    }
    if (object.refundable !== false) {
      this.gameState.buildInventory[item.id] = this.getOwnedCount(item.id) + 1;
    }
    this.returnToItemSelection();
    this.gameState.message = object.refundable === false
      ? `Removed ${item.name}.`
      : `Removed ${item.name}. Added back to build storage.`;
    return true;
  }

  sellSelected() {
    const object = this.getPlacedObject(this.selectedObjectId);
    if (!object) return false;
    const item = getBuildItem(object.itemId);
    const shelf = object.type === "shelf"
      ? this.gameState.shelves.find((candidate) => candidate.buildObjectId === object.id)
      : null;
    if (shelf?.currentStock > 0) {
      this.gameState.message = "Empty the shelf before selling it.";
      return false;
    }
    const refund = this.getSellRefund(object);
    if (refund > 0) this.gameState.money += refund;
    this.renderSystem.playDeleteFade(object.id);
    this.gameState.placedObjects = this.gameState.placedObjects.filter((candidate) => candidate.id !== object.id);
    if (object.type === "shelf") {
      this.gameState.shelves = this.gameState.shelves.filter((shelf) => shelf.buildObjectId !== object.id);
    }
    this.returnToItemSelection();
    this.gameState.message = refund > 0 ? `Sold ${item.name} for $${refund}.` : `Removed ${item.name}.`;
    return true;
  }

  getSellRefund(object) {
    if (!object || object.refundable === false) return 0;
    const item = getBuildItem(object.itemId);
    return Math.floor((object.cost ?? item.cost) * 0.5);
  }

  purchaseItem(itemId) {
    const item = getBuildItem(itemId);
    if (!this.isUnlocked(item)) {
      this.gameState.message = `${item.name} requires store level ${item.unlockLevel ?? 1}.`;
      return false;
    }
    if (this.gameState.money < item.cost) {
      this.gameState.message = "Not enough money.";
      return false;
    }
    this.gameState.money -= item.cost;
    this.gameState.buildInventory[item.id] = this.getOwnedCount(item.id) + 1;
    this.gameState.message = `${item.name} added to build storage.`;
    return true;
  }

  getOwnedCount(itemId) {
    return this.gameState.buildInventory?.[itemId] ?? 0;
  }

  isUnlocked(item) {
    return this.gameState.storeLevel >= (item.unlockLevel ?? 1);
  }

  getPlacedObject(objectId) {
    return this.gameState.placedObjects.find((object) => object.id === objectId);
  }

  getObjectYaw(object) {
    return typeof object.rotation === "number" ? object.rotation : object.rotation?.y ?? 0;
  }

  setObjectTransform(object, x, z, yaw) {
    object.position = { x, y: object.position?.y ?? 0, z };
    object.rotation = { x: 0, y: yaw, z: 0 };
    if (object.type === "shelf") {
      const shelf = this.gameState.shelves.find((candidate) => candidate.buildObjectId === object.id);
      if (shelf) {
        shelf.position = { x, z };
        shelf.rotation = yaw;
      }
    }
  }

  focusSelected(deltaTime) {
    const object = this.getPlacedObject(this.selectedObjectId);
    if (!object) return;
    this.orbit.targetPivot.lerp(new THREE.Vector3(object.position.x, 0, object.position.z), Math.min(1, deltaTime * 1.8));
  }

  cancelPlacement() {
    if (this.editMode === "move" && this.movingObject) {
      const objectId = this.movingObject.id;
      this.renderSystem.hideBuildPreview();
      this.movingObject = null;
      this.selectObject(objectId);
      return;
    }
    if (this.buildState === BUILD_STATE.PLACING) {
      this.renderSystem.hideBuildPreview();
      this.returnToItemSelection();
      this.gameState.message = "Placement cancelled.";
      return;
    }
    this.returnToItemSelection();
  }

  isTypingInField() {
    return ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName);
  }

  canEnterBuildMode() {
    return !this.gameState.cashierMode.active
      && !this.gameState.stockingMode.active
      && !this.gameState.menu.active;
  }

  enterBuildMode() {
    this.renderSystem.showBuildGrid(this.gridVisible);
    this.returnToItemSelection();
    this.updatePreviewFromPointer();
  }

  exitBuildMode() {
    this.renderSystem.hideBuildPreview();
    this.renderSystem.showBuildGrid(false);
    this.buildState = BUILD_STATE.IDLE;
    this.currentBuildItem = null;
    this.movingObject = null;
    this.editMode = "idle";
    this.gameState.buildMode.selectedItemId = null;
    this.clearSelection();
  }

  startPlacing(item) {
    this.currentBuildItem = item;
    this.buildState = BUILD_STATE.PLACING;
    this.editMode = "place";
    this.movingObject = null;
    this.gameState.buildMode.selectedItemId = item.id;
    this.clearSelection(false);
  }

  returnToItemSelection() {
    this.clearSelection();
    this.buildState = BUILD_STATE.SELECT_ITEM;
    this.currentBuildItem = null;
    this.movingObject = null;
    this.editMode = "idle";
    this.gameState.buildMode.selectedItemId = null;
  }

  handlePrimaryClick() {
    if (this.editMode === "move") {
      this.commitMove();
      return;
    }

    if (this.buildState === BUILD_STATE.PLACING) {
      this.confirmPlacement();
      return;
    }

    const pickedObjectId = this.pickPlacedObject();
    if (pickedObjectId) this.selectObject(pickedObjectId);
    else this.returnToItemSelection();
  }

  startOrbit(event) {
    this.orbit.rotating = true;
    this.orbit.rightMoved = false;
    this.orbit.lastX = event.clientX;
    this.orbit.lastY = event.clientY;
  }

  startPan(event) {
    this.orbit.panning = true;
    this.orbit.lastX = event.clientX;
    this.orbit.lastY = event.clientY;
  }

  toggleGridSnap() {
    this.snapToGrid = !this.snapToGrid;
    if (this.snapToGrid) this.gridVisible = true;
    this.renderSystem.showBuildGrid(this.gridVisible);
  }

  toggleGridVisible() {
    this.gridVisible = !this.gridVisible;
    this.renderSystem.showBuildGrid(this.gridVisible);
  }

  panCamera(dx, dy) {
    const scale = this.orbit.targetDistance * 0.002;
    const right = new THREE.Vector3(Math.cos(this.orbit.targetYaw), 0, -Math.sin(this.orbit.targetYaw));
    const forward = new THREE.Vector3(Math.sin(this.orbit.targetYaw), 0, Math.cos(this.orbit.targetYaw));
    this.orbit.targetPivot.addScaledVector(right, -dx * scale);
    this.orbit.targetPivot.addScaledVector(forward, dy * scale);
  }

  updateBuildCamera(deltaTime) {
    const t = Math.min(1, deltaTime * 8);
    this.orbit.yaw += (this.orbit.targetYaw - this.orbit.yaw) * t;
    this.orbit.pitch += (this.orbit.targetPitch - this.orbit.pitch) * t;
    this.orbit.distance += (this.orbit.targetDistance - this.orbit.distance) * t;
    this.orbit.pivot.lerp(this.orbit.targetPivot, t);

    const x = Math.sin(this.orbit.yaw) * Math.cos(this.orbit.pitch) * this.orbit.distance;
    const y = Math.sin(this.orbit.pitch) * this.orbit.distance;
    const z = Math.cos(this.orbit.yaw) * Math.cos(this.orbit.pitch) * this.orbit.distance;
    this.renderSystem.camera.position.set(
      this.orbit.pivot.x + x,
      Math.max(4, y),
      this.orbit.pivot.z + z,
    );
    this.renderSystem.camera.lookAt(this.orbit.pivot.x, 0, this.orbit.pivot.z);
  }
}
