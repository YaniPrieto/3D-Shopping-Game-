import { ensureStoreRating, updateStoreRating } from "./RatingSystem.js";

const ENTRANCE = { x: 0, z: 7.2 };
const EXIT = { x: -4.9, z: 7.2 };
const CASHIER = { x: 4.25, z: 3.05 };
const SPAWN_CONFIG = {
  baseInterval: 4,
  minInterval: 1,
  maxInterval: 9,
};
const CUSTOMER_CAP_BY_STARS = {
  1: 5,
  2: 10,
  3: 18,
  4: 28,
  5: 40,
};
const CUSTOMER_TYPES = {
  BROWSER: "browser",
  DIRECT: "direct",
  WINDOW: "window",
};
const NO_STOCK_LINES = [
  "Hmm... nothing here.",
  "Out of stock?",
  "That's disappointing.",
];
const SUBSTITUTE_LINES = [
  "No {wanted}... maybe {fallback} will do.",
  "I guess I'll take {fallback} instead.",
  "{wanted} is gone. {fallback} works.",
];
const PRODUCT_THOUGHT_TEMPLATES = [
  "I need {product}.",
  "Let me grab {product}.",
  "Hope they have {product}.",
  "{product} should be here.",
  "Maybe I'll get {product}.",
];
const TYPE_THOUGHTS = {
  [CUSTOMER_TYPES.DIRECT]: [
    "Get in, get it, leave.",
    "I just need this quickly.",
    "No time to waste.",
  ],
  [CUSTOMER_TYPES.BROWSER]: [
    "Let me look around first.",
    "Maybe I'll find something.",
    "What do I need today?",
  ],
  [CUSTOMER_TYPES.WINDOW]: [
    "Just browsing.",
    "Not sure I'll buy.",
    "I'll walk around a bit.",
  ],
};
const FALLBACK_LINES_BY_TYPE = {
  [CUSTOMER_TYPES.DIRECT]: "No {wanted}? Fine, {fallback}.",
  [CUSTOMER_TYPES.BROWSER]: "Hmm... maybe I'll try {fallback} instead.",
  [CUSTOMER_TYPES.WINDOW]: "Eh... I'll just grab {fallback}.",
};
const LEAVE_LINES = [
  "Nothing I need... I'm leaving.",
  "Maybe next time.",
  "No luck today.",
];
const WINDOW_LINES = [
  "Just looking around.",
  "Nice little store.",
  "I'll come back later.",
];
const OBSERVE_LINES = [
  "Oh, that looks nice.",
  "That display is neat.",
  "Nice touch.",
];
const PRODUCT_PREFERENCE = {
  milk: 1.0,
  bread: 0.9,
  cereal: 0.7,
  juice: 0.8,
};
const BROWSE_POINTS = [
  { x: -3.6, z: 2.6 },
  { x: -1.2, z: 0.65 },
  { x: 1.6, z: 2.1 },
  { x: 3.1, z: -0.4 },
];
const DECISION_RANGE = 2.5;

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function moveToward(entity, target, speed, deltaTime) {
  const dx = target.x - entity.position.x;
  const dz = target.z - entity.position.z;
  const length = Math.hypot(dx, dz);
  if (length < 0.04) {
    entity.isMoving = false;
    return true;
  }

  const step = Math.min(length, speed * deltaTime);
  entity.position.x += (dx / length) * step;
  entity.position.z += (dz / length) * step;
  entity.rotation = Math.atan2(dx, dz);
  entity.isMoving = step > 0.001;
  return distance(entity.position, target) < 0.12;
}

function randomChoice(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function randFloat(min, max) {
  return min + Math.random() * (max - min);
}

function withOffset(point, radius = 0.25) {
  return {
    x: point.x + randFloat(-radius, radius),
    z: point.z + randFloat(-radius, radius),
  };
}

export class CustomerAI {
  constructor(gameState, economySystem) {
    this.gameState = gameState;
    this.economySystem = economySystem;
    this.spawnTimer = this.getSpawnInterval();
    this.nextId = 1;
  }

  update(deltaTime) {
    this.spawnTimer -= deltaTime;
    if (this.spawnTimer <= 0) {
      this.trySpawn();
      this.spawnTimer = this.getSpawnInterval();
    }

    this.gameState.customers.forEach((customer) => this.updateCustomer(customer, deltaTime));
    this.gameState.customers = this.gameState.customers.filter((customer) => !customer.remove);
  }

  trySpawn() {
    if (!this.gameState.storeOpen) {
      return;
    }

    const unlockedShelves = this.gameState.shelves.filter((shelf) => shelf.unlocked);
    const maxCustomers = this.getMaxCustomers();
    if (unlockedShelves.length === 0 || this.gameState.customers.length >= maxCustomers) {
      return;
    }

    const customerType = randomChoice([CUSTOMER_TYPES.BROWSER, CUSTOMER_TYPES.DIRECT, CUSTOMER_TYPES.WINDOW]);
    const customer = {
      id: `customer-${this.nextId++}`,
      type: customerType,
      state: "UNDECIDED",
      position: withOffset(ENTRANCE, 0.32),
      rotation: 0,
      targetOffset: { x: randFloat(-0.18, 0.18), z: randFloat(-0.18, 0.18) },
      moveSpeed: 0.8 * randFloat(0.9, 1.1) * (customerType === CUSTOMER_TYPES.DIRECT ? 1.15 : 1),
      targetShelfId: null,
      productId: null,
      requestedProductId: null,
      desiredQuantity: 1,
      intentStatus: "hidden",
      mood: "waiting",
      items: 0,
      payTimer: 0,
      queueWait: 0,
      satisfiedTimer: 0,
      outOfStockTimer: 0,
      timeInStore: 0,
      thinkTime: randFloat(2, 5),
      idleTime: 0,
      observeTime: 0,
      previousState: null,
      observedObjectId: null,
      pauseCooldown: randFloat(1, 2.5),
      browseTimer: 0,
      browseLimit: customerType === CUSTOMER_TYPES.BROWSER ? 1.8 + Math.random() * 1.8 : 3.2 + Math.random() * 2.4,
      browseTarget: this.getWanderTarget(customerType),
      narrativeText: "",
      narrativeTimer: 0,
      thoughtText: "",
      queuedThoughtText: "",
      queuedThoughtTimer: 0,
      queueIndex: -1,
      color: 0x4e9ee8 + Math.floor(Math.random() * 0x202020),
      isMoving: false,
      hasShoppingBag: false,
      shoppingBagType: null,
    };
    this.assignPersonalityThought(customer);
    this.gameState.customers.push(customer);
  }

  chooseDesiredProduct() {
    const options = this.gameState.products.filter((product) => this.economySystem.isProductUnlocked(product));
    const total = options.reduce((sum, product) => sum + Math.max(0.1, product.demand ?? 1), 0);
    let roll = Math.random() * total;
    return options.find((product) => {
      roll -= Math.max(0.1, product.demand ?? 1);
      return roll <= 0;
    }) ?? options[0] ?? null;
  }

  assignCustomerThought(customer) {
    const product = this.economySystem.getProduct(customer.requestedProductId);
    const productThought = this.getProductThought(product.id);
    customer.thoughtText = productThought;
    customer.queuedThoughtText = "";
    customer.queuedThoughtTimer = 0;
    this.say(customer, productThought);
  }

  assignPersonalityThought(customer) {
    const typeThought = randomChoice(TYPE_THOUGHTS[customer.type] ?? TYPE_THOUGHTS[CUSTOMER_TYPES.BROWSER]);
    customer.thoughtText = "";
    customer.queuedThoughtText = "";
    customer.queuedThoughtTimer = 0;
    this.say(customer, typeThought);
  }

  getProductName(productId) {
    return this.economySystem.getProduct(productId)?.name ?? "item";
  }

  getProductThought(productId) {
    const name = this.getProductName(productId).toLowerCase();
    return randomChoice(PRODUCT_THOUGHT_TEMPLATES).replace("{product}", name);
  }

  updateCustomer(customer, deltaTime) {
    customer.isMoving = false;
    customer.timeInStore = (customer.timeInStore ?? 0) + deltaTime;
    customer.narrativeTimer = Math.max(0, (customer.narrativeTimer ?? 0) - deltaTime);
    customer.fallbackNoticeTimer = Math.max(0, (customer.fallbackNoticeTimer ?? 0) - deltaTime);
    customer.pauseCooldown = Math.max(0, (customer.pauseCooldown ?? 0) - deltaTime);
    this.updateQueuedThought(customer, deltaTime);
    const speed = (customer.moveSpeed ?? 0.8) + this.gameState.customerSpeedLevel * 0.05;
    const requestedProductId = customer.requestedProductId ?? customer.productId;
    let shelf = this.gameState.shelves.find((candidate) => candidate.id === customer.targetShelfId);
    const product = requestedProductId ? this.economySystem.getProduct(requestedProductId) : null;

    if (customer.state === "THINK") {
      customer.thinkDelay = Math.max(0, (customer.thinkDelay ?? 0) - deltaTime);
      customer.rotation += Math.sin(customer.timeInStore * 3.4) * deltaTime * 0.18;
      if (customer.thinkDelay <= 0) {
        if (customer.thinkPurpose === "decide") {
          customer.thinkPurpose = null;
          this.decideWhatToBuy(customer);
        } else {
          customer.state = customer.nextStateAfterThink ?? "ENTER";
        }
        customer.nextStateAfterThink = null;
      }
      return;
    }

    if (customer.state === "IDLE") {
      customer.idleTime -= deltaTime;
      customer.rotation += Math.sin(customer.timeInStore * 2.6) * deltaTime * 0.28;
      if (customer.idleTime <= 0) {
        customer.state = customer.previousState ?? "UNDECIDED";
        customer.previousState = null;
        customer.pauseCooldown = randFloat(2.5, 5);
      }
      return;
    }

    if (customer.state === "OBSERVE") {
      const decor = this.getObservedDecoration(customer);
      if (decor) {
        customer.rotation = Math.atan2(decor.position.x - customer.position.x, decor.position.z - customer.position.z);
      }
      customer.observeTime -= deltaTime;
      if (customer.observeTime <= 0) {
        customer.state = customer.previousState ?? "UNDECIDED";
        customer.previousState = null;
        customer.observedObjectId = null;
        customer.pauseCooldown = randFloat(3, 5.5);
      }
      return;
    }

    if (this.maybePauseCustomer(customer)) {
      return;
    }

    if (customer.state === "UNDECIDED") {
      customer.browseTimer += deltaTime;
      customer.intentStatus = "hidden";
      customer.mood = "waiting";
      if (!customer.browseTarget || distance(customer.position, customer.browseTarget) < 0.18) {
        customer.browseTarget = this.getWanderTarget(customer.type);
      }
      moveToward(customer, customer.browseTarget, speed * (customer.type === CUSTOMER_TYPES.DIRECT ? 0.9 : 0.72), deltaTime);
      const nearbyShelf = this.findNearbyShelf(customer, DECISION_RANGE);
      const minimumBrowse = customer.type === CUSTOMER_TYPES.DIRECT ? 0.7 : customer.type === CUSTOMER_TYPES.BROWSER ? 2.2 : 3.2;
      if (nearbyShelf && customer.timeInStore >= minimumBrowse) {
        this.startDecisionThink(customer, nearbyShelf);
        return;
      }
      if (customer.browseTimer >= customer.browseLimit && customer.type === CUSTOMER_TYPES.WINDOW) {
        this.say(customer, randomChoice(WINDOW_LINES));
        customer.state = "EXIT";
      }
      return;
    }

    if (customer.state === "ENTER") {
      if (!this.isShelfValidForRequest(shelf, requestedProductId, customer.desiredQuantity)) {
        shelf = this.findShelfForProduct(requestedProductId, customer.desiredQuantity);
        customer.targetShelfId = shelf?.id ?? null;
      }
      if (!shelf) {
        this.handleUnavailable(customer, requestedProductId);
        return;
      }

      customer.intentStatus = "waiting";
      customer.mood = "waiting";
      const target = shelf ? {
        x: shelf.position.x + (customer.targetOffset?.x ?? 0),
        z: shelf.position.z + 0.95 + (customer.targetOffset?.z ?? 0),
      } : CASHIER;
      if (moveToward(customer, target, speed, deltaTime)) {
        customer.state = "SHOP";
        customer.shopTimer = Math.max(0.65, customer.thinkTime, 3 - customer.timeInStore);
      }
      return;
    }

    if (customer.state === "SHOP") {
      customer.shopTimer -= deltaTime;
      if (customer.shopTimer <= 0) {
        const acceptsPrice = Math.random() <= this.economySystem.getPurchaseProbability(product);
        if (!this.isShelfValidForRequest(shelf, requestedProductId, customer.desiredQuantity)) {
          this.handleUnavailable(customer, requestedProductId);
        } else if (!this.shouldPurchase(customer, requestedProductId)) {
          this.declinePurchase(customer, requestedProductId);
        } else if (acceptsPrice && shelf.takeStock(requestedProductId, customer.desiredQuantity)) {
          customer.items = customer.desiredQuantity;
          customer.productId = requestedProductId;
          customer.intentStatus = "satisfied";
          customer.mood = "happy";
          customer.satisfiedTimer = 0.62;
          customer.state = "SATISFIED";
        } else {
          customer.items = 0;
          customer.intentStatus = "unavailable";
          customer.mood = "angry";
          customer.outOfStockTimer = 0.95;
          customer.state = "OUT_OF_STOCK";
          this.gameState.stats.lostCustomers += 1;
          this.adjustRating(-0.08);
          this.say(customer, `${product.name} is too pricey.`);
          this.gameState.message = acceptsPrice ? `${product.name} is out of stock.` : `${product.name} is priced too high.`;
        }
      }
      return;
    }

    if (customer.state === "SATISFIED") {
      customer.satisfiedTimer -= deltaTime;
      if (customer.satisfiedTimer <= 0) {
        customer.state = "QUEUE";
        customer.intentStatus = "waiting";
        customer.mood = "waiting";
        if (!this.gameState.cashierQueue.includes(customer.id)) {
          this.gameState.cashierQueue.push(customer.id);
        }
      }
      return;
    }

    if (customer.state === "OUT_OF_STOCK") {
      customer.outOfStockTimer -= deltaTime;
      if (customer.outOfStockTimer <= 0) {
        customer.state = "EXIT";
      }
      return;
    }

    if (customer.state === "QUEUE") {
      customer.queueWait += deltaTime;
      customer.mood = customer.queueWait > 7 ? "angry" : "waiting";
      customer.queueIndex = this.gameState.cashierQueue.indexOf(customer.id);
      const queueSpot = {
        x: CASHIER.x + ((customer.queueIndex % 2 === 0) ? 0.05 : -0.05),
        z: CASHIER.z + 0.85 + Math.max(0, customer.queueIndex) * 0.72 + (customer.targetOffset?.z ?? 0) * 0.25,
      };
      const arrived = moveToward(customer, queueSpot, speed, deltaTime);
      if (arrived) {
        customer.rotation = Math.atan2(CASHIER.x - customer.position.x, CASHIER.z - customer.position.z);
      }
      if (customer.queueIndex === 0 && customer.payTimer <= 0) {
        customer.payTimer = 1.15;
      }
      return;
    }

    if (customer.state === "PAY") {
      customer.payTimer -= deltaTime;
      if (customer.payTimer <= 0) {
        this.finishPayment(customer);
      }
      return;
    }

    if (customer.state === "CHECKOUT") {
      return;
    }

    if (customer.state === "EXIT" && moveToward(customer, EXIT, speed * 1.1, deltaTime)) {
      customer.remove = true;
    }
  }

  startDecisionThink(customer, nearbyShelf) {
    customer.state = "THINK";
    customer.thinkPurpose = "decide";
    customer.nearbyShelfId = nearbyShelf.id;
    customer.thinkDelay = randFloat(
      customer.type === CUSTOMER_TYPES.DIRECT ? 0.75 : 1,
      customer.type === CUSTOMER_TYPES.DIRECT ? 1.35 : 2.5,
    );
    this.say(customer, "Hmm...");
  }

  decideWhatToBuy(customer) {
    if (customer.type === CUSTOMER_TYPES.WINDOW && Math.random() < 0.65) {
      customer.thoughtText = "";
      customer.intentStatus = "hidden";
      this.say(customer, "Hmm... just looking.");
      customer.state = "UNDECIDED";
      customer.browseLimit = Math.min(customer.browseLimit, customer.browseTimer + randFloat(0.8, 1.6));
      return;
    }

    const noBuyChance = customer.type === CUSTOMER_TYPES.DIRECT ? 0.08 : customer.type === CUSTOMER_TYPES.BROWSER ? 0.2 : 0.45;
    if (Math.random() < noBuyChance) {
      customer.thoughtText = "";
      customer.intentStatus = "hidden";
      this.say(customer, "Hmm... just looking.");
      customer.state = customer.type === CUSTOMER_TYPES.WINDOW ? "EXIT" : "UNDECIDED";
      return;
    }

    const product = this.chooseDesiredProduct();
    if (!product) {
      customer.state = "EXIT";
      return;
    }
    customer.requestedProductId = product.id;
    customer.productId = product.id;
    customer.desiredQuantity = 1 + Math.floor(Math.random() * 2);
    customer.intentStatus = "waiting";
    customer.mood = "waiting";
    const targetShelf = this.findShelfForProduct(product.id, customer.desiredQuantity);
    customer.targetShelfId = targetShelf?.id ?? customer.nearbyShelfId ?? null;
    this.assignCustomerThought(customer);
    customer.state = "ENTER";
  }

  startPayment(customer) {
    if (customer.state !== "QUEUE" || this.gameState.cashierQueue[0] !== customer.id) {
      return false;
    }

    customer.state = "PAY";
    customer.intentStatus = "satisfied";
    customer.mood = "happy";
    customer.payTimer = 0.9;
    return true;
  }

  finishPayment(customer) {
    if (customer.checkoutTotal == null) {
      this.economySystem.sellToCustomer(customer);
    } else {
      this.economySystem.recordCustomerSale(customer);
    }
    this.gameState.cashierQueue = this.gameState.cashierQueue.filter((id) => id !== customer.id);
    customer.hasShoppingBag = customer.items > 0;
    customer.shoppingBagType = customer.shoppingBagType ?? (Math.random() < 0.5 ? "paper" : "plastic");
    customer.state = "EXIT";
  }

  handleUnavailable(customer, requestedProductId) {
    const requestedProduct = this.economySystem.getProduct(requestedProductId);
    this.say(customer, randomChoice(NO_STOCK_LINES));
    const substitute = this.findSubstituteProduct(requestedProductId, customer.desiredQuantity);
    if (substitute) {
      this.triggerFallback(customer, requestedProduct, substitute);
      return;
    }

    this.say(customer, randomChoice(LEAVE_LINES));
    customer.items = 0;
    customer.intentStatus = "unavailable";
    customer.mood = "angry";
    customer.outOfStockTimer = 1.25;
    customer.state = "OUT_OF_STOCK";
    this.gameState.stats.lostCustomers += 1;
    this.adjustRating(-0.1);
    this.gameState.message = `${requestedProduct.name} is unavailable.`;
  }

  triggerFallback(customer, requestedProduct, substitute) {
    const template = FALLBACK_LINES_BY_TYPE[customer.type] ?? randomChoice(SUBSTITUTE_LINES);
    const line = template
      .replace("{wanted}", requestedProduct.name.toLowerCase())
      .replace("{fallback}", substitute.product.name.toLowerCase());
    this.say(customer, line);
    customer.thoughtText = line;
    customer.queuedThoughtText = "";
    customer.queuedThoughtTimer = 0;
    customer.fallbackFromProductId = requestedProduct.id;
    customer.fallbackToProductId = substitute.product.id;
    customer.fallbackNoticeTimer = 2.2;
    customer.requestedProductId = substitute.product.id;
    customer.productId = substitute.product.id;
    customer.targetShelfId = substitute.shelf.id;
    customer.intentStatus = "switching";
    customer.mood = "waiting";
    customer.state = "THINK";
    customer.thinkDelay = 1 + Math.random() * 0.7;
    customer.nextStateAfterThink = "ENTER";
    customer.shopTimer = 0;
    this.gameState.message = `${requestedProduct.name} unavailable. Customer switched to ${substitute.product.name}.`;
  }

  say(customer, text) {
    customer.narrativeText = text;
    customer.narrativeTimer = 2.6;
  }

  updateQueuedThought(customer, deltaTime) {
    if (!customer.queuedThoughtText) return;
    customer.queuedThoughtTimer = Math.max(0, (customer.queuedThoughtTimer ?? 0) - deltaTime);
    if (customer.queuedThoughtTimer <= 0 && customer.narrativeTimer <= 0) {
      customer.thoughtText = customer.queuedThoughtText;
      this.say(customer, customer.queuedThoughtText);
      customer.queuedThoughtText = "";
    }
  }

  shouldPurchase(customer, productId) {
    return Math.random() < this.getPurchaseChance(customer, productId);
  }

  getPurchaseChance(customer, productId) {
    const typeBase = {
      [CUSTOMER_TYPES.WINDOW]: 0.3,
      [CUSTOMER_TYPES.BROWSER]: 0.6,
      [CUSTOMER_TYPES.DIRECT]: 0.9,
    }[customer.type] ?? 0.8;
    return Math.max(0.05, Math.min(0.98, typeBase * (PRODUCT_PREFERENCE[productId] ?? 1)));
  }

  declinePurchase(customer, productId) {
    const productName = this.getProductName(productId);
    customer.items = 0;
    customer.intentStatus = "unavailable";
    customer.mood = "waiting";
    customer.thoughtText = "Hmm... maybe not.";
    customer.state = "EXIT";
    this.say(customer, "Hmm... maybe not.");
    this.gameState.message = `Customer decided not to buy ${productName}.`;
  }

  maybePauseCustomer(customer) {
    if (!["UNDECIDED", "ENTER"].includes(customer.state) || customer.pauseCooldown > 0) {
      return false;
    }

    const nearbyDecor = this.findNearbyDecoration(customer);
    const observeChance = customer.type === CUSTOMER_TYPES.WINDOW ? 0.018 : 0.008;
    if (nearbyDecor && Math.random() < observeChance) {
      customer.previousState = customer.state;
      customer.state = "OBSERVE";
      customer.observeTime = randFloat(1.6, 2.6);
      customer.observedObjectId = nearbyDecor.id;
      customer.pauseCooldown = randFloat(3, 5);
      this.say(customer, randomChoice(OBSERVE_LINES));
      return true;
    }

    const idleChance = customer.type === CUSTOMER_TYPES.DIRECT ? 0.002 : 0.006;
    if (Math.random() < idleChance) {
      customer.previousState = customer.state;
      customer.state = "IDLE";
      customer.idleTime = randFloat(1.5, 3.5);
      customer.pauseCooldown = randFloat(3, 5);
      return true;
    }

    return false;
  }

  findNearbyDecoration(customer) {
    return this.gameState.placedObjects.find((object) => (
      object.type === "decoration"
      && object.position
      && distance(customer.position, object.position) < 2.5
    )) ?? null;
  }

  findNearbyShelf(customer, range) {
    return this.gameState.shelves
      .filter((shelf) => shelf.unlocked && distance(customer.position, shelf.position) < range)
      .sort((a, b) => distance(customer.position, a.position) - distance(customer.position, b.position))[0] ?? null;
  }

  getWanderTarget(customerType = CUSTOMER_TYPES.BROWSER) {
    const shelves = this.gameState.shelves.filter((shelf) => shelf.unlocked);
    const shelfBias = customerType === CUSTOMER_TYPES.DIRECT ? 0.8 : customerType === CUSTOMER_TYPES.BROWSER ? 0.55 : 0.35;
    if (shelves.length > 0 && Math.random() < shelfBias) {
      const shelf = randomChoice(shelves);
      return withOffset({ x: shelf.position.x, z: shelf.position.z + 1.05 }, 0.45);
    }
    return randomChoice(BROWSE_POINTS);
  }

  getObservedDecoration(customer) {
    return this.gameState.placedObjects.find((object) => object.id === customer.observedObjectId) ?? null;
  }

  isShelfValidForRequest(shelf, requestedProductId, quantity = 1) {
    return Boolean(
      shelf
      && shelf.unlocked
      && shelf.getStock(requestedProductId) >= quantity,
    );
  }

  findShelfForProduct(productId, quantity = 1) {
    return this.gameState.shelves
      .filter((shelf) => this.isShelfValidForRequest(shelf, productId, quantity))
      .sort((a, b) => b.getStock(productId) - a.getStock(productId))[0] ?? null;
  }

  findSubstituteProduct(originalProductId, quantity = 1) {
    const options = this.gameState.shelves
      .flatMap((shelf) => Object.keys(shelf.stockByProduct)
        .filter((productId) => productId !== originalProductId && this.isShelfValidForRequest(shelf, productId, quantity))
        .map((productId) => ({
        shelf,
        product: this.economySystem.getProduct(productId),
      })));
    return options.sort((a, b) => (
      this.economySystem.getPurchaseProbability(b.product) - this.economySystem.getPurchaseProbability(a.product)
    ))[0] ?? null;
  }

  get rating() {
    return ensureStoreRating(this.gameState).stars;
  }

  getSpawnInterval() {
    const decorationDemand = this.gameState.placedObjects.reduce((total, object) => total + (object.attractiveness ?? 0), 0);
    const shelfDemand = this.gameState.shelves.reduce((total, shelf) => total + shelf.attractiveness, 0) + decorationDemand;
    const activePressure = this.gameState.customers.length / Math.max(1, this.getMaxCustomers());
    const interval = (SPAWN_CONFIG.baseInterval - this.rating * 0.6)
      - shelfDemand * 0.18
      - this.gameState.storeLevel * 0.12
      + activePressure * 3.2;
    return Math.max(SPAWN_CONFIG.minInterval, Math.min(SPAWN_CONFIG.maxInterval, interval));
  }

  getMaxCustomers() {
    return CUSTOMER_CAP_BY_STARS[this.rating] ?? CUSTOMER_CAP_BY_STARS[1];
  }

  adjustRating(delta) {
    const points = Math.abs(delta) <= 1 ? delta * 100 : delta;
    return updateStoreRating(this.gameState, points);
  }
}
