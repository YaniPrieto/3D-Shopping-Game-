import { getProduct } from "./ProductCatalog.js";
import { updateStoreRating } from "./RatingSystem.js";

const MAX_DELIVERY_BOXES = 20;
const DELIVERY_BOX_UNITS = 5;

export class EconomySystem {
  constructor(gameState) {
    this.gameState = gameState;
  }

  get demandModifier() {
    const product = this.getSelectedProduct();
    return this.getPurchaseProbability(product);
  }

  get profitPerSale() {
    const product = this.getSelectedProduct();
    return Math.max(0, product.currentPrice - product.baseCost);
  }

  sellToCustomer(customer) {
    const product = this.getProduct(customer.productId);
    const revenue = product.currentPrice * customer.items;
    this.gameState.money += revenue;
    console.log("Money added:", revenue, "automated checkout");
    this.gameState.totalEarned += revenue;
    this.addStoreXP(revenue);
    this.updateRating(8);
    this.gameState.stats.served += 1;
    return revenue;
  }

  recordCustomerSale(customer) {
    const revenue = customer.checkoutTotal ?? 0;
    this.gameState.totalEarned += revenue;
    this.addStoreXP(revenue);
    this.updateRating(8);
    this.gameState.stats.served += 1;
  }

  adjustRating(delta) {
    return this.updateRating(delta);
  }

  updateRating(points) {
    return updateStoreRating(this.gameState, points);
  }

  addStoreXP(amount) {
    this.gameState.storeXP += Math.max(1, Math.floor(amount));
    while (this.gameState.storeXP >= this.getNextLevelXP()) {
      this.gameState.storeXP -= this.getNextLevelXP();
      this.gameState.storeLevel += 1;
      this.gameState.message = `Store reached level ${this.gameState.storeLevel}.`;
    }
  }

  getProduct(productId) {
    return getProduct(this.gameState.products, productId);
  }

  getSelectedProduct() {
    return this.getProduct(this.gameState.selectedProductId);
  }

  getProfit(product) {
    return product.currentPrice - product.baseCost;
  }

  getPurchaseProbability(product) {
    const markup = product.currentPrice / Math.max(1, product.baseCost);
    return Math.max(0.08, Math.min(1.45, product.demand * (1.55 - (markup - 1) * 0.55)));
  }

  toggleStoreOpen() {
    this.gameState.storeOpen = !this.gameState.storeOpen;
    this.gameState.message = this.gameState.storeOpen ? "Store opened." : "Store closed. Current customers will finish.";
    return true;
  }

  buyDeliveryBox(productId = this.gameState.selectedProductId) {
    return this.buyDeliveryBoxes(productId, 1);
  }

  buyDeliveryBoxes(productId = this.gameState.selectedProductId, quantity = 1) {
    const product = this.getProduct(productId);
    const amount = Math.max(1, Math.min(MAX_DELIVERY_BOXES, Math.floor(Number(quantity) || 1)));
    const boxCost = this.getBoxCost(productId);
    const totalCost = boxCost * amount;
    if (!this.isProductUnlocked(product)) {
      this.gameState.message = `${product.name} requires store level ${product.unlockLevel ?? 1}.`;
      return false;
    }
    const slots = this.getAvailableBoxSlots();
    if (amount > slots) {
      this.gameState.message = `Delivery area only has room for ${slots} more box${slots === 1 ? "" : "es"}.`;
      return false;
    }
    if (this.gameState.money < totalCost) {
      this.gameState.message = `Need $${totalCost} to buy ${amount} ${product.name} box${amount === 1 ? "" : "es"}.`;
      return false;
    }

    this.gameState.money -= totalCost;
    this.gameState.pendingBoxOrder = this.gameState.pendingBoxOrder ?? [];
    for (let i = 0; i < amount; i += 1) {
      this.gameState.pendingBoxOrder.push(product.id);
    }
    this.gameState.message = `Purchased ${amount} ${product.name} box${amount === 1 ? "" : "es"}.`;
    return true;
  }

  quickRestock() {
    const shelf = this.gameState.shelves
      .filter((candidate) => candidate.unlocked && candidate.currentStock < candidate.capacity)
      .sort((a, b) => (a.currentStock / a.capacity) - (b.currentStock / b.capacity))[0];

    if (!shelf) {
      this.gameState.message = "All shelves are stocked.";
      return false;
    }

    const missing = shelf.capacity - shelf.currentStock;
    const productId = shelf.primaryProductId ?? this.gameState.selectedProductId;
    const product = this.getProduct(productId);
    const available = this.gameState.inventory[productId]?.loose ?? 0;
    if (available <= 0) {
      this.gameState.message = `No opened ${product.name} inventory to restock.`;
      return false;
    }

    const amount = Math.min(1, missing, available);
    const cost = this.getQuickRestockCost(amount);
    if (this.gameState.money < cost) {
      this.gameState.message = "Not enough money for quick restock.";
      return false;
    }

    this.gameState.money -= cost;
    const added = shelf.addStock(productId, amount);
    this.gameState.inventory[productId].loose -= added;
    shelf.restockProgress = 1;
    this.gameState.message = `${product.name} shelf restocked by one item.`;
    return true;
  }

  hireCashier() {
    const cost = this.getCashierCost();
    if (this.gameState.staff.cashier.hired || this.gameState.money < cost) {
      return false;
    }

    this.gameState.money -= cost;
    this.gameState.staff.cashier = { hired: true, level: 1 };
    this.gameState.message = "Cashier hired. Checkout is automated.";
    return true;
  }

  hireRestocker() {
    const cost = this.getRestockerCost();
    if (this.gameState.staff.restocker.hired || this.gameState.money < cost) {
      return false;
    }

    this.gameState.money -= cost;
    this.gameState.staff.restocker = { hired: true, level: 1 };
    this.gameState.message = "Restocker hired. Shelves refill automatically.";
    return true;
  }

  upgradeCustomers() {
    const cost = this.getCustomerSpeedCost();
    if (this.gameState.money < cost) {
      return false;
    }

    this.gameState.money -= cost;
    this.gameState.customerSpeedLevel += 1;
    this.gameState.message = "Customers move faster.";
    return true;
  }

  expandStore() {
    const cost = this.getExpansionCost();
    if (this.gameState.money < cost) {
      return false;
    }

    this.gameState.money -= cost;
    this.gameState.storeLevel += 1;
    this.gameState.storeXP = 0;
    this.gameState.message = "Store level increased. New build items may be unlocked.";
    return true;
  }

  setPrice(productId, delta) {
    const product = this.getProduct(productId);
    product.currentPrice = Math.max(1, Math.min(40, product.currentPrice + delta));
  }

  selectProduct(productId) {
    const product = this.getProduct(productId);
    if (!this.isProductUnlocked(product)) {
      this.gameState.message = `${product.name} requires store level ${product.unlockLevel ?? 1}.`;
      return false;
    }
    this.gameState.selectedProductId = productId;
    return true;
  }

  isProductUnlocked(product) {
    return this.gameState.storeLevel >= (product.unlockLevel ?? 1);
  }

  getBoxQuantity() {
    return DELIVERY_BOX_UNITS;
  }

  getBoxCost(productId = this.gameState.selectedProductId) {
    const product = this.getProduct(productId);
    return product.baseCost * this.getBoxQuantity();
  }

  getBoxLimit() {
    return MAX_DELIVERY_BOXES;
  }

  getPendingBoxCount() {
    return this.gameState.pendingBoxOrder?.length ?? 0;
  }

  getAvailableBoxSlots() {
    return Math.max(0, this.getBoxLimit() - this.gameState.boxes.length - this.getPendingBoxCount());
  }

  getExpectedBoxProfit(productId = this.gameState.selectedProductId) {
    const product = this.getProduct(productId);
    return (product.currentPrice - product.baseCost) * this.getBoxQuantity();
  }

  getQuickRestockCost(units = 10) {
    return Math.max(18, Math.floor(units * 4.4));
  }

  getCashierCost() {
    return 360;
  }

  getRestockerCost() {
    return 520;
  }

  getCustomerSpeedCost() {
    return Math.floor(180 * Math.pow(1.55, this.gameState.customerSpeedLevel - 1));
  }

  getExpansionCost() {
    return Math.floor(700 * Math.pow(2.2, this.gameState.storeLevel - 1));
  }

  getNextLevelXP() {
    return Math.floor(120 * Math.pow(1.55, this.gameState.storeLevel - 1));
  }
}
