import { CashierSystem } from "./CashierSystem.js";
import { CustomerAI } from "./CustomerAI.js";
import { PlayerController } from "./PlayerController.js";
import { StaffSystem } from "./StaffSystem.js";
import { TutorialSystem } from "./TutorialSystem.js";

const DELIVERY_SPAWNS = [
  { x: -5.15, z: 4.65 },
  { x: -4.35, z: 4.65 },
  { x: -5.15, z: 5.35 },
  { x: -4.35, z: 5.35 },
  { x: -4.75, z: 4.98 },
];

export class GameManager {
  constructor({ gameState, renderSystem, economySystem, ui, storageSystem, buildManager }) {
    this.gameState = gameState;
    this.renderSystem = renderSystem;
    this.economySystem = economySystem;
    this.ui = ui;
    this.storageSystem = storageSystem;
    this.customerAI = new CustomerAI(gameState, economySystem);
    this.cashierSystem = new CashierSystem(gameState, economySystem, this.customerAI);
    this.playerController = new PlayerController(gameState, this.customerAI, this.cashierSystem, renderSystem.camera);
    this.staffSystem = new StaffSystem(gameState, this.customerAI);
    this.buildManager = buildManager;
    this.tutorialSystem = new TutorialSystem(gameState);
    this.lastTime = 0;
    this.uiAccumulator = 0;
    this.nextBoxId = 1;
    this.running = false;
    this.listeners = new Map();
    this.snapshot = this.createSnapshot();
  }

  setUI(ui) {
    this.ui = ui;
  }

  on(eventName, callback) {
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }
    this.listeners.get(eventName).add(callback);
  }

  emit(eventName, payload) {
    this.listeners.get(eventName)?.forEach((callback) => callback(payload));
  }

  start() {
    this.ensureStartupBox();
    this.running = true;
    requestAnimationFrame((time) => this.loop(time));
  }

  loop(time) {
    if (!this.running) {
      return;
    }

    const deltaTime = this.lastTime === 0 ? 0 : Math.min((time - this.lastTime) / 1000, 0.1);
    this.lastTime = time;

    this.spawnOrderedBoxes();
    if (this.gameState.menu.active) {
      this.gameState.player.isMoving = false;
      this.renderSystem.update(deltaTime, this.staffSystem);
      requestAnimationFrame((nextTime) => this.loop(nextTime));
      return;
    }

    if (this.buildManager?.active) {
      this.gameState.player.isMoving = false;
      this.buildManager.update(deltaTime);
    } else {
      this.updateClock(deltaTime);
      this.playerController.update(deltaTime);
      if (this.cashierSystem.active) {
        this.cashierSystem.update(deltaTime);
      } else {
        this.customerAI.update(deltaTime);
        this.staffSystem.update(deltaTime);
      }
      this.tutorialSystem.update(deltaTime);
      this.updateDerivedStats(deltaTime);
    }
    this.renderSystem.update(deltaTime, this.staffSystem);

    this.uiAccumulator += deltaTime;
    if (this.uiAccumulator >= 0.1) {
      this.emitChanges();
      this.ui?.render();
      this.storageSystem.saveSoon();
      this.uiAccumulator = 0;
    }

    requestAnimationFrame((nextTime) => this.loop(nextTime));
  }

  ensureStartupBox() {
    if (this.gameState.boxes.length === 0) {
      this.addBox();
    }
  }

  spawnOrderedBoxes() {
    while ((this.gameState.pendingBoxOrder?.length ?? 0) > 0) {
      this.addBox(this.gameState.pendingBoxOrder.shift());
    }
  }

  addBox(productId = this.gameState.selectedProductId) {
    const spawn = DELIVERY_SPAWNS[this.gameState.boxes.length % DELIVERY_SPAWNS.length];
    this.gameState.boxes.push({
      id: `box-${this.nextBoxId++}`,
      productId,
      position: { ...spawn },
      units: this.economySystem.getBoxQuantity(),
      carriedBy: null,
    });
  }

  updateDerivedStats(_deltaTime) {
    this.gameState.stats.idleIncomePerSecond = 0;
  }

  updateClock(deltaTime) {
    this.gameState.timeOfDay += deltaTime * 8;
    if (this.gameState.timeOfDay >= 24 * 60) {
      this.gameState.timeOfDay -= 24 * 60;
      this.gameState.day += 1;
    }
  }

  createSnapshot() {
    return {
      money: Math.floor(this.gameState.money),
      shelves: this.gameState.shelves.map((shelf) => `${shelf.id}:${shelf.shelfTypeId}:${shelf.capacity}:${JSON.stringify(shelf.stockByProduct)}:${shelf.unlocked}`).join("|"),
      products: this.gameState.products.map((product) => `${product.id}:${product.currentPrice}`).join("|"),
      inventory: JSON.stringify(this.gameState.inventory),
      buildInventory: JSON.stringify(this.gameState.buildInventory),
      placedObjects: JSON.stringify(this.gameState.placedObjects),
      buildMode: this.gameState.buildMode.active,
      cashierMode: `${this.gameState.cashierMode.active}:${this.gameState.cashierMode.combo}:${this.gameState.cashierMode.lastTip}`,
      stockingMode: `${this.gameState.stockingMode.active}:${this.gameState.stockingMode.boxId}:${this.gameState.stockingMode.shelfId}:${this.gameState.stockingMode.placed}`,
      tutorial: `${this.gameState.tutorial.active}:${this.gameState.tutorial.completed}:${this.gameState.tutorial.stepIndex}:${this.gameState.tutorial.feedback}:${this.gameState.tutorial.activeStepId}`,
      menu: this.gameState.menu.active,
      staff: `${this.gameState.staff.cashier.hired}:${this.gameState.staff.restocker.hired}`,
      storeOpen: this.gameState.storeOpen,
      storeXP: `${this.gameState.storeLevel}:${this.gameState.storeXP}:${this.gameState.customerRating}`,
    };
  }

  emitChanges() {
    const next = this.createSnapshot();
    if (next.money !== this.snapshot.money) this.emit("moneyChanged", this.gameState.money);
    if (next.shelves !== this.snapshot.shelves) this.emit("shelfChanged", this.gameState.shelves);
    if (next.products !== this.snapshot.products || next.inventory !== this.snapshot.inventory) this.emit("inventoryChanged", this.gameState.inventory);
    if (next.staff !== this.snapshot.staff) this.emit("staffChanged", this.gameState.staff);
    if (next.storeOpen !== this.snapshot.storeOpen) this.emit("storeOpenChanged", this.gameState.storeOpen);
    if (next.storeXP !== this.snapshot.storeXP) this.emit("buildChanged", this.gameState.buildMode);
    if (next.placedObjects !== this.snapshot.placedObjects || next.buildInventory !== this.snapshot.buildInventory || next.buildMode !== this.snapshot.buildMode) this.emit("buildChanged", this.gameState.buildMode);
    if (next.cashierMode !== this.snapshot.cashierMode) this.emit("cashierChanged", this.gameState.cashierMode);
    if (next.stockingMode !== this.snapshot.stockingMode) this.emit("stockingChanged", this.gameState.stockingMode);
    if (next.tutorial !== this.snapshot.tutorial) this.emit("tutorialChanged", this.gameState.tutorial);
    if (next.menu !== this.snapshot.menu) this.emit("menuChanged", this.gameState.menu);
    this.snapshot = next;
  }
}
