import * as THREE from "three";
import { getBuildItem } from "./BuildCatalog.js";

const DELIVERY = { x: -4.8, z: 4.9 };
const CASHIER_ZONE = { position: { x: 4.25, z: 2.65 }, radius: 2.0 };
const STOCK_PLACE_INTERVAL = 0.25;

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export class PlayerController {
  constructor(gameState, customerAI, cashierSystem, camera) {
    this.gameState = gameState;
    this.customerAI = customerAI;
    this.cashierSystem = cashierSystem;
    this.camera = camera;
    this.keys = new Set();
    this.interactPressed = false;
    this.forward = new THREE.Vector3();
    this.right = new THREE.Vector3();
    this.moveDirection = new THREE.Vector3();
    this.raycaster = new THREE.Raycaster();
    this.rayDirection = new THREE.Vector3();
    this.rayHit = new THREE.Vector3();
    this.stockPlaceCooldown = 0;

    window.addEventListener("keydown", (event) => this.handleKey(event, true));
    window.addEventListener("keyup", (event) => this.handleKey(event, false));
  }

  handleKey(event, down) {
    const key = event.key.toLowerCase();
    if (["w", "a", "s", "d", "e", "escape"].includes(key)) {
      event.preventDefault();
    }

    if (down) {
      if (key === "escape" && this.gameState.stockingMode.active) {
        this.finishStocking("Stocking cancelled.");
        return;
      }
      this.keys.add(key);
      if (key === "e") {
        this.interactPressed = true;
      }
      return;
    }

    this.keys.delete(key);
  }

  update(deltaTime) {
    if (this.gameState.cashierMode.active) {
      this.gameState.player.isMoving = false;
      return;
    }
    this.stockPlaceCooldown = Math.max(0, this.stockPlaceCooldown - deltaTime);
    if (
      this.gameState.tutorial.active &&
      this.gameState.tutorial.activeStepId === "open_ui" &&
      !this.gameState.uiState.managementVisible
    ) {
      this.gameState.player.isMoving = false;
      this.updateCarriedBox();
      this.updateShelfHighlight();
      this.interactPressed = false;
      return;
    }
    if (this.gameState.stockingMode.active) {
      this.gameState.player.isMoving = false;
      this.updateCarriedBox();
      this.updateShelfHighlight();
      if (this.interactPressed) {
        this.placeOneStockItem();
        this.interactPressed = false;
      }
      return;
    }
    if (this.gameState.uiOpen) {
      this.gameState.player.isMoving = false;
      this.updateCarriedBox();
      this.updateShelfHighlight();
      this.interactPressed = false;
      return;
    }
    this.updateMovement(deltaTime);
    this.updateCarriedBox();
    this.gameState.player.atCashier = this.canInteractWithCashier();
    this.updateShelfHighlight();
    this.updateContextPrompt();

    if (this.interactPressed) {
      this.interact();
      this.interactPressed = false;
    }
  }

  updateMovement(deltaTime) {
    this.camera.getWorldDirection(this.forward);
    this.forward.y = 0;
    if (this.forward.lengthSq() === 0) {
      this.gameState.player.isMoving = false;
      return;
    }
    this.forward.normalize();
    this.right.crossVectors(this.forward, new THREE.Vector3(0, 1, 0)).normalize();

    this.moveDirection.set(0, 0, 0);
    if (this.keys.has("w")) this.moveDirection.add(this.forward);
    if (this.keys.has("s")) this.moveDirection.sub(this.forward);
    if (this.keys.has("a")) this.moveDirection.sub(this.right);
    if (this.keys.has("d")) this.moveDirection.add(this.right);

    if (this.moveDirection.lengthSq() === 0) {
      this.gameState.player.isMoving = false;
      return;
    }
    this.moveDirection.normalize();

    const player = this.gameState.player;
    const speed = player.carryingBoxId ? player.speed * 0.78 : player.speed;
    const previousPosition = { ...player.position };
    player.position.x += this.moveDirection.x * speed * deltaTime;
    player.position.z += this.moveDirection.z * speed * deltaTime;
    player.position.x = Math.max(-5.5, Math.min(5.5, player.position.x));
    player.position.z = Math.max(-3.4, Math.min(5.8, player.position.z));
    if (this.collidesWithBlockingObject(player.position)) {
      player.position = previousPosition;
    }
    player.isMoving = distance(player.position, previousPosition) > 0.001;
    const targetAngle = Math.atan2(this.moveDirection.x, this.moveDirection.z);
    player.rotation += this.getAngleDelta(player.rotation, targetAngle) * Math.min(1, deltaTime * 12);
  }

  collidesWithBlockingObject(position) {
    const playerRadius = 0.28;
    return this.gameState.placedObjects.some((object) => {
      const item = getBuildItem(object.itemId);
      if (!item.blocksMovement || !item.size || !object.position) return false;
      const yaw = typeof object.rotation === "number" ? object.rotation : object.rotation?.y ?? 0;
      const normalized = Math.abs(Math.round(yaw / (Math.PI / 2))) % 2;
      const width = normalized === 0 ? item.size[0] : item.size[2];
      const depth = normalized === 0 ? item.size[2] : item.size[0];
      return Math.abs(position.x - object.position.x) < width / 2 + playerRadius
        && Math.abs(position.z - object.position.z) < depth / 2 + playerRadius;
    });
  }

  getAngleDelta(current, target) {
    return Math.atan2(Math.sin(target - current), Math.cos(target - current));
  }

  updateCarriedBox() {
    const box = this.gameState.boxes.find((candidate) => candidate.id === this.gameState.player.carryingBoxId);
    if (!box) {
      this.gameState.player.carryingBoxId = null;
      return;
    }

    box.position.x = this.gameState.player.position.x;
    box.position.z = this.gameState.player.position.z;
    box.bob = (box.bob ?? 0) + 0.12;
  }

  interact() {
    const player = this.gameState.player;
    const carriedBox = this.gameState.boxes.find((box) => box.id === player.carryingBoxId);

    if (carriedBox) {
      const shelf = this.getTargetedShelf(3.25);
      if (shelf) {
        this.startStocking(carriedBox, shelf);
        return;
      }

      if (this.nearestShelf(1.65)) {
        this.gameState.message = "Aim at one shelf to stock it.";
        return;
      }

      carriedBox.carriedBy = null;
      player.carryingBoxId = null;
      this.gameState.message = "Box dropped.";
      return;
    }

    const box = this.nearestBox(1.25);
    if (box) {
      box.carriedBy = "player";
      player.carryingBoxId = box.id;
      const product = this.gameState.products.find((candidate) => candidate.id === box.productId);
      this.gameState.message = `Carrying ${product.name} box. Move to a shelf and press E.`;
      return;
    }

    if (player.atCashier) {
      if (this.cashierSystem?.start()) {
        this.gameState.message = "Cashier mode started.";
        return;
      }
      this.gameState.message = this.cashierSystem?.feedback || "No customer is ready to pay.";
      return;
    }

    if (this.isNearCashierZone()) {
      this.gameState.message = "Press E to use cashier.";
      return;
    }

    if (distance(player.position, DELIVERY) < 1.3) {
      this.gameState.message = "Buy boxes from the HUD, then pick them up here.";
      return;
    }

    this.gameState.message = "Nothing in range.";
  }

  nearestShelf(range) {
    return this.gameState.shelves
      .filter((shelf) => shelf.unlocked && distance(this.gameState.player.position, shelf.position) <= range)
      .sort((a, b) => distance(this.gameState.player.position, a.position) - distance(this.gameState.player.position, b.position))[0];
  }

  updateShelfHighlight() {
    const activeShelf = this.gameState.stockingMode.active
      ? this.gameState.shelves.find((shelf) => shelf.id === this.gameState.stockingMode.shelfId)
      : null;
    const nearest = activeShelf ?? this.getTargetedShelf(3.25) ?? this.nearestShelf(1.35);
    this.gameState.shelves.forEach((shelf) => {
      shelf.hovered = shelf === nearest;
    });
    const nearestBox = this.nearestBox(1.45);
    this.gameState.boxes.forEach((box) => {
      box.hovered = box === nearestBox;
    });
  }

  updateContextPrompt() {
    const player = this.gameState.player;
    const carriedBox = this.gameState.boxes.find((box) => box.id === player.carryingBoxId);
    if (carriedBox && this.getTargetedShelf(3.25)) {
      this.gameState.contextPrompt = { key: "E", icon: "📦→🧺", label: "Stock" };
      return;
    }
    if (carriedBox) {
      this.gameState.contextPrompt = { key: "E", icon: "📦", label: "Drop" };
      return;
    }
    if (this.nearestBox(1.25)) {
      this.gameState.contextPrompt = { key: "E", icon: "📦", label: "Pick" };
      return;
    }
    if (player.atCashier) {
      this.gameState.contextPrompt = { key: "E", icon: "🧾", label: "Checkout" };
      return;
    }
    this.gameState.contextPrompt = null;
  }

  getTargetedShelf(maxPlayerDistance = 3.25) {
    this.camera.getWorldDirection(this.rayDirection);
    this.raycaster.set(this.camera.position, this.rayDirection.normalize());
    const playerPosition = this.gameState.player.position;

    const hits = this.gameState.shelves
      .filter((shelf) => shelf.unlocked && distance(playerPosition, shelf.position) <= maxPlayerDistance)
      .map((shelf) => {
        const box = new THREE.Box3().setFromCenterAndSize(
          new THREE.Vector3(shelf.position.x, 0.7, shelf.position.z),
          new THREE.Vector3(2.15, 1.55, 1.25),
        );
        const hit = this.raycaster.ray.intersectBox(box, this.rayHit);
        return hit ? { shelf, distance: hit.distanceTo(this.camera.position) } : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.distance - b.distance);

    return hits[0]?.shelf ?? null;
  }

  nearestBox(range) {
    return this.gameState.boxes
      .filter((box) => !box.carriedBy && distance(this.gameState.player.position, box.position) <= range)
      .sort((a, b) => distance(this.gameState.player.position, a.position) - distance(this.gameState.player.position, b.position))[0];
  }

  isNearCashierZone() {
    return distance(this.gameState.player.position, CASHIER_ZONE.position) <= CASHIER_ZONE.radius;
  }

  canInteractWithCashier() {
    return this.isNearCashierZone();
  }

  startStocking(box, shelf) {
    const product = this.gameState.products.find((candidate) => candidate.id === box.productId);
    if (shelf.currentStock >= shelf.capacity) {
      this.gameState.message = "Shelf is full.";
      return false;
    }
    if (box.units <= 0) {
      this.destroyBox(box);
      this.gameState.message = `${product.name} box is empty.`;
      return false;
    }

    this.gameState.stockingMode = {
      active: true,
      boxId: box.id,
      shelfId: shelf.id,
      placed: 0,
      feedback: "Press E to place one item.",
    };
    this.stockPlaceCooldown = 0;
    this.gameState.message = `Stocking ${product.name}. Shelf locked.`;
    return true;
  }

  placeOneStockItem() {
    if (this.stockPlaceCooldown > 0) return;

    const stocking = this.gameState.stockingMode;
    const box = this.gameState.boxes.find((candidate) => candidate.id === stocking.boxId);
    const shelf = this.gameState.shelves.find((candidate) => candidate.id === stocking.shelfId);
    if (!box || !shelf) {
      this.finishStocking("Stocking cancelled.");
      return;
    }

    const product = this.gameState.products.find((candidate) => candidate.id === box.productId);
    if (shelf.currentStock >= shelf.capacity) {
      this.finishStocking("Shelf is full.");
      return;
    }
    if (box.units <= 0) {
      this.finishStocking(`${product.name} box is empty.`);
      return;
    }

    const added = shelf.addStock(box.productId, 1);
    if (added <= 0) {
      this.finishStocking("Shelf cannot take that product.");
      return;
    }

    box.units -= 1;
    stocking.placed += 1;
    stocking.lastPlacedIndex = shelf.currentStock - 1;
    stocking.feedback = `Placed ${stocking.placed}. Shelf ${shelf.currentStock}/${shelf.capacity}.`;
    shelf.restockProgress = 1;
    this.stockPlaceCooldown = STOCK_PLACE_INTERVAL;

    if (box.units <= 0) {
      this.finishStocking(`${product.name} box emptied.`);
    } else if (shelf.currentStock >= shelf.capacity) {
      this.finishStocking("Shelf is full. Leftover box dropped nearby.");
    } else {
      this.gameState.message = `${product.name} stocked one item. ${box.units} left in box.`;
    }
  }

  finishStocking(message) {
    const stocking = this.gameState.stockingMode;
    const box = this.gameState.boxes.find((candidate) => candidate.id === stocking.boxId);
    const shelf = this.gameState.shelves.find((candidate) => candidate.id === stocking.shelfId);

    if (box && box.units > 0) {
      box.carriedBy = null;
      box.position = shelf
        ? { x: shelf.position.x + 0.95, z: shelf.position.z + 0.35 }
        : { ...this.gameState.player.position };
    } else if (box) {
      this.destroyBox(box);
    }

    this.gameState.player.carryingBoxId = null;
    this.gameState.stockingMode = { active: false, boxId: null, shelfId: null, placed: 0, feedback: "" };
    this.gameState.message = message;
  }

  destroyBox(box) {
    this.gameState.boxes = this.gameState.boxes.filter((candidate) => candidate.id !== box.id);
    if (this.gameState.player.carryingBoxId === box.id) {
      this.gameState.player.carryingBoxId = null;
    }
  }
}
