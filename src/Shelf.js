export class Shelf {
  constructor(id, position, options = {}) {
    this.id = id;
    this.position = position;
    this.level = 1;
    this.shelfTypeId = options.shelfTypeId ?? options.itemId ?? "basic_shelf";
    this.fixedCapacity = options.capacity ?? 10;
    this.stockByProduct = options.stockByProduct ?? {};
    this.productId = options.productId ?? Object.entries(this.stockByProduct).find(([, amount]) => amount > 0)?.[0] ?? null;
    this.unlocked = options.unlocked ?? false;
    this.rotation = options.rotation ?? 0;
    this.buildObjectId = options.buildObjectId ?? null;
    this.restockProgress = 0;
    this.lastPlacedProductId = null;
    this.hovered = false;
  }

  get capacity() {
    return this.fixedCapacity;
  }

  get currentStock() {
    return Object.values(this.stockByProduct).reduce((total, amount) => total + amount, 0);
  }

  get primaryProductId() {
    return this.productId ?? Object.entries(this.stockByProduct).find(([, amount]) => amount > 0)?.[0] ?? null;
  }

  get slots() {
    return Object.entries(this.stockByProduct).map(([productId, quantity]) => ({ productId, quantity }));
  }

  get attractiveness() {
    return this.unlocked ? 1 + this.capacity / 40 + this.currentStock / Math.max(1, this.capacity) : 0;
  }

  getStock(productId) {
    return this.stockByProduct[productId] ?? 0;
  }

  addStock(productId, amount) {
    const accepted = Math.min(amount, this.capacity - this.currentStock);
    if (accepted > 0) {
      this.productId = this.productId ?? productId;
      this.lastPlacedProductId = productId;
      this.stockByProduct[productId] = this.getStock(productId) + accepted;
    }
    return accepted;
  }

  takeStock(productId, amount) {
    if (this.getStock(productId) < amount) {
      return false;
    }

    this.stockByProduct[productId] -= amount;
    if (this.stockByProduct[productId] <= 0) {
      delete this.stockByProduct[productId];
    }
    if (this.currentStock <= 0) {
      this.productId = null;
    } else if (this.productId === productId && !this.stockByProduct[productId]) {
      this.productId = Object.entries(this.stockByProduct).find(([, quantity]) => quantity > 0)?.[0] ?? null;
    }
    return true;
  }

  serialize() {
    return {
      id: this.id,
      level: 1,
      shelfTypeId: this.shelfTypeId,
      capacity: this.capacity,
      productId: this.productId,
      stockByProduct: this.stockByProduct,
      unlocked: this.unlocked,
      rotation: this.rotation,
      buildObjectId: this.buildObjectId,
    };
  }
}
