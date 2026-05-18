const CASHIER_STATION = { x: 4.9, z: 2.8 };
const DELIVERY = { x: -4.6, z: 4.7 };
const RESTOCKER_RANGE = 0.5;
const STAFF_BASE = {
  cashier: { processTime: 3.0 },
  restocker: { moveSpeed: 1.2, placeDelay: 0.8 },
};

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function moveToward(entity, target, speed, deltaTime) {
  const dx = target.x - entity.position.x;
  const dz = target.z - entity.position.z;
  const length = Math.hypot(dx, dz);
  if (length < 0.05) {
    entity.isMoving = false;
    return true;
  }

  const step = Math.min(length, speed * deltaTime);
  entity.position.x += (dx / length) * step;
  entity.position.z += (dz / length) * step;
  entity.rotation = Math.atan2(dx, dz);
  entity.isMoving = step > 0.001;
  return length < 0.16;
}

export class StaffSystem {
  constructor(gameState, customerAI) {
    this.gameState = gameState;
    this.customerAI = customerAI;
    this.cashier = { id: "cashier", position: { ...CASHIER_STATION }, rotation: Math.PI, processTimer: 0, isMoving: false };
    this.restocker = {
      id: "restocker",
      position: { x: -4.4, z: 3.7 },
      rotation: 0,
      carryingBoxId: null,
      targetShelfId: null,
      placeTimer: 0,
      isMoving: false,
    };
  }

  update(deltaTime) {
    if (this.gameState.staff.cashier.hired) {
      this.updateCashier(deltaTime);
    }

    if (this.gameState.staff.restocker.hired) {
      this.updateRestocker(deltaTime);
    }
  }

  updateCashier(deltaTime) {
    this.cashier.isMoving = false;
    const firstCustomer = this.gameState.customers.find((customer) => customer.id === this.gameState.cashierQueue[0]);
    if (!firstCustomer) {
      this.cashier.processTimer = 0;
      return;
    }

    if (firstCustomer.state === "QUEUE" && firstCustomer.queueIndex === 0) {
      this.cashier.processTimer += deltaTime;
      if (this.cashier.processTimer >= this.getCashierProcessTime()) {
        this.customerAI.startPayment(firstCustomer);
        this.cashier.processTimer = 0;
      }
      return;
    }

    this.cashier.processTimer = 0;
  }

  updateRestocker(deltaTime) {
    this.restocker.isMoving = false;
    const moveSpeed = this.getRestockerMoveSpeed();
    if (!this.restocker.carryingBoxId) {
      if (!this.findShelfNeedingStock()) {
        moveToward(this.restocker, DELIVERY, moveSpeed, deltaTime);
        return;
      }

      const box = this.gameState.boxes.find((candidate) => !candidate.carriedBy);
      if (!box) {
        moveToward(this.restocker, DELIVERY, moveSpeed, deltaTime);
        return;
      }

      if (moveToward(this.restocker, box.position, moveSpeed, deltaTime) || distance(this.restocker.position, box.position) < RESTOCKER_RANGE) {
        box.carriedBy = "restocker";
        this.restocker.carryingBoxId = box.id;
        this.restocker.placeTimer = 0;
      }
      return;
    }

    const box = this.gameState.boxes.find((candidate) => candidate.id === this.restocker.carryingBoxId);
    const targetShelf = box ? this.findShelfNeedingStock(box.productId) : null;
    if (!targetShelf || !box) {
      this.dropBox();
      return;
    }

    box.position.x = this.restocker.position.x;
    box.position.z = this.restocker.position.z;

    const stockSpot = { x: targetShelf.position.x - 0.7, z: targetShelf.position.z };
    if (!moveToward(this.restocker, stockSpot, moveSpeed, deltaTime) && distance(this.restocker.position, stockSpot) >= RESTOCKER_RANGE) {
      return;
    }

    this.restocker.placeTimer += deltaTime;
    if (this.restocker.placeTimer < this.getRestockerPlaceDelay()) {
      return;
    }

    this.restocker.placeTimer = 0;
    if (targetShelf.currentStock >= targetShelf.capacity) {
      this.dropBoxNear(targetShelf);
      return;
    }

    const added = targetShelf.addStock(box.productId, 1);
    if (added > 0) {
      box.units -= 1;
      targetShelf.restockProgress = 1;
    }

    if (box.units <= 0) {
      this.gameState.boxes = this.gameState.boxes.filter((candidate) => candidate.id !== box.id);
      this.restocker.carryingBoxId = null;
      this.restocker.placeTimer = 0;
    } else if (targetShelf.currentStock >= targetShelf.capacity) {
      this.dropBoxNear(targetShelf);
    }
  }

  findShelfNeedingStock(productId = null) {
    return this.gameState.shelves
      .filter((shelf) => (
        shelf.unlocked
        && shelf.currentStock < shelf.capacity
        && (!productId || shelf.getStock(productId) > 0 || shelf.currentStock < shelf.capacity)
      ))
      .sort((a, b) => (a.currentStock / a.capacity) - (b.currentStock / b.capacity))[0];
  }

  dropBox() {
    const box = this.gameState.boxes.find((candidate) => candidate.id === this.restocker.carryingBoxId);
    if (box) {
      box.carriedBy = null;
    }
    this.restocker.carryingBoxId = null;
    this.restocker.placeTimer = 0;
  }

  dropBoxNear(shelf) {
    const box = this.gameState.boxes.find((candidate) => candidate.id === this.restocker.carryingBoxId);
    if (box) {
      box.carriedBy = null;
      box.position = { x: shelf.position.x + 0.95, z: shelf.position.z - 0.35 };
    }
    this.restocker.carryingBoxId = null;
    this.restocker.placeTimer = 0;
  }

  getCashierProcessTime() {
    const level = this.gameState.staff.cashier.level ?? 1;
    return Math.max(0.8, STAFF_BASE.cashier.processTime - Math.max(0, level - 1) * 0.2);
  }

  getRestockerMoveSpeed() {
    const level = this.gameState.staff.restocker.level ?? 1;
    return STAFF_BASE.restocker.moveSpeed + Math.max(0, level - 1) * 0.3;
  }

  getRestockerPlaceDelay() {
    const level = this.gameState.staff.restocker.level ?? 1;
    return Math.max(0.2, STAFF_BASE.restocker.placeDelay - Math.max(0, level - 1) * 0.1);
  }
}
