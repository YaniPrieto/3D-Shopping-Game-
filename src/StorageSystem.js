import { Shelf } from "./Shelf.js";
import { getBuildItem } from "./BuildCatalog.js";
import { createStoreRating, ensureStoreRating } from "./RatingSystem.js";
import { GameState, STARTING_MONEY, STARTING_STORE_LEVEL, ensurePreplacedObjects, resetGameState } from "./state.js";

const SAVE_KEY = "saveData";
const LEGACY_SAVE_KEY = "supermarket-3d-incremental-v1";

export class StorageSystem {
  constructor(gameState) {
    this.gameState = gameState;
    this.saveTimer = null;
  }

  load() {
    const rawSave = localStorage.getItem(SAVE_KEY) ?? localStorage.getItem(LEGACY_SAVE_KEY);
    if (!rawSave) return;

    try {
      const save = JSON.parse(rawSave);
      const savedMoney = Number.isFinite(Number(save.money)) ? Number(save.money) : STARTING_MONEY;
      const savedStoreLevel = Math.max(1, Number(save.storeLevel) || STARTING_STORE_LEVEL);
      const savedStoreXP = Math.max(0, Number(save.storeXP) || 0);
      const saveLooksLikeOldCheatMode = savedMoney >= 100000 && savedStoreLevel >= 99;
      this.gameState.money = saveLooksLikeOldCheatMode ? STARTING_MONEY : savedMoney;
      this.gameState.totalEarned = Number.isFinite(Number(save.totalEarned)) ? Number(save.totalEarned) : 0;
      if (Array.isArray(save.products)) {
        this.gameState.products.forEach((product) => {
          const savedProduct = save.products.find((candidate) => candidate.id === product.id);
          if (savedProduct && Number.isFinite(Number(savedProduct.currentPrice))) {
            product.currentPrice = Number(savedProduct.currentPrice);
          }
        });
      }
      this.gameState.selectedProductId = this.gameState.products.some((product) => product.id === save.selectedProductId)
        ? save.selectedProductId
        : this.gameState.products[0].id;
      this.gameState.storeStyle = {
        wallColor: save.storeStyle?.wallColor ?? "#f3efe3",
        floorStyle: save.storeStyle?.floorStyle ?? "tiles",
        floorTint: save.storeStyle?.floorTint ?? "#ffffff",
        ownedStyles: Array.isArray(save.storeStyle?.ownedStyles)
          ? ["floor_tint_ffffff", ...save.storeStyle.ownedStyles.filter((id) => id !== "floor_tint_ffffff")]
          : ["wall_f3efe3", "floor_tiles", "floor_tint_ffffff"],
      };
      if (save.inventory && typeof save.inventory === "object") {
        Object.keys(this.gameState.inventory).forEach((productId) => {
          this.gameState.inventory[productId].loose = Math.max(0, Number(save.inventory[productId]?.loose) || 0);
        });
      }
      this.gameState.day = Math.max(1, Number(save.day) || 1);
      this.gameState.timeOfDay = Number.isFinite(Number(save.timeOfDay)) ? Number(save.timeOfDay) : 8 * 60;
      this.gameState.storeOpen = save.storeOpen ?? true;
      this.gameState.customerSpeedLevel = Math.max(1, Number(save.customerSpeedLevel) || 1);
      this.gameState.storeLevel = saveLooksLikeOldCheatMode ? STARTING_STORE_LEVEL : savedStoreLevel;
      this.gameState.storeXP = saveLooksLikeOldCheatMode ? 0 : savedStoreXP;
      this.gameState.storeRating = save.storeRating && typeof save.storeRating === "object"
        ? createStoreRating(save.storeRating.stars, save.storeRating.score)
        : createStoreRating(save.customerRating ?? 1, 0);
      ensureStoreRating(this.gameState);
      this.gameState.buildInventory = {
        basic_shelf: 1,
        ...(save.buildInventory && typeof save.buildInventory === "object" ? save.buildInventory : {}),
      };
      this.gameState.staff.cashier = save.staff?.cashier ?? { hired: false, level: 0 };
      this.gameState.staff.restocker = save.staff?.restocker ?? { hired: false, level: 0 };
      this.gameState.tutorial.completed = Boolean(save.tutorial?.completed);
      this.gameState.tutorial.skipped = Boolean(save.tutorial?.skipped);
      this.gameState.tutorial.active = false;

      if (Array.isArray(save.shelves)) {
        const initialShelves = this.gameState.shelves.slice(0, 6);
        this.gameState.shelves = initialShelves;
        this.gameState.shelves.forEach((shelf) => {
          const savedShelf = save.shelves.find((candidate) => candidate.id === shelf.id);
          if (!savedShelf) {
            shelf.stockByProduct = {};
            shelf.unlocked = false;
            shelf.buildObjectId = null;
            return;
          }
          shelf.level = 1;
          shelf.shelfTypeId = savedShelf.shelfTypeId ?? "basic_shelf";
          shelf.fixedCapacity = Number(savedShelf.capacity) || getBuildItem(shelf.shelfTypeId).capacity || 10;
          shelf.stockByProduct = savedShelf.stockByProduct ?? {};
          shelf.productId = savedShelf.productId ?? Object.entries(shelf.stockByProduct).find(([, amount]) => amount > 0)?.[0] ?? null;
          shelf.unlocked = Boolean(savedShelf.unlocked);
          shelf.rotation = Number(savedShelf.rotation) || 0;
          shelf.buildObjectId = savedShelf.buildObjectId ?? null;
        });
      }
      this.gameState.placedObjects = Array.isArray(save.placedObjects)
        ? save.placedObjects.map((object) => ({
          ...object,
          itemId: object.itemId ?? object.shelfTypeId ?? "basic_shelf",
          position: {
            x: Number(object.position?.x) || 0,
            y: Number(object.position?.y) || 0,
            z: Number(object.position?.z) || 0,
          },
          rotation: typeof object.rotation === "number"
            ? { x: 0, y: object.rotation, z: 0 }
            : {
              x: Number(object.rotation?.x) || 0,
              y: Number(object.rotation?.y) || 0,
              z: Number(object.rotation?.z) || 0,
            },
        }))
        : [];
      this.gameState.placedObjects
        .filter((object) => object.type === "shelf")
        .forEach((object) => {
          const existing = this.gameState.shelves.find((shelf) => shelf.buildObjectId === object.id);
          if (!existing && (object.preExisting || object.id.startsWith("initial-"))) {
            return;
          }
          if (!existing) {
            const savedShelf = save.shelves?.find((shelf) => shelf.buildObjectId === object.id || shelf.id === `shelf-${object.id}`);
            const item = getBuildItem(object.itemId);
            this.gameState.shelves.push(new Shelf(
              `shelf-${object.id}`,
              { x: object.position.x, z: object.position.z },
              {
                unlocked: true,
                buildObjectId: object.id,
                rotation: object.rotation.y,
                shelfTypeId: object.itemId,
                capacity: Number(savedShelf?.capacity) || item.capacity || 10,
                productId: savedShelf?.productId ?? null,
                stockByProduct: savedShelf?.stockByProduct ?? {},
              },
            ));
          }
        });
      ensurePreplacedObjects();
    } catch {
      localStorage.removeItem(SAVE_KEY);
      localStorage.removeItem(LEGACY_SAVE_KEY);
    }
  }

  save() {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      money: this.gameState.money,
      totalEarned: this.gameState.totalEarned,
      products: this.gameState.products.map((product) => ({
        id: product.id,
        currentPrice: product.currentPrice,
      })),
      selectedProductId: this.gameState.selectedProductId,
      storeStyle: this.gameState.storeStyle,
      inventory: this.gameState.inventory,
      day: this.gameState.day,
      timeOfDay: this.gameState.timeOfDay,
      storeOpen: this.gameState.storeOpen,
      customerSpeedLevel: this.gameState.customerSpeedLevel,
      storeLevel: this.gameState.storeLevel,
      storeXP: this.gameState.storeXP,
      storeRating: ensureStoreRating(this.gameState),
      customerRating: this.gameState.customerRating,
      buildInventory: this.gameState.buildInventory,
      staff: this.gameState.staff,
      placedObjects: this.gameState.placedObjects,
      shelves: this.gameState.shelves.map((shelf) => shelf.serialize()),
      tutorial: {
        completed: this.gameState.tutorial.completed,
        skipped: this.gameState.tutorial.skipped,
      },
      savedAt: Date.now(),
    }));
  }

  hasSave() {
    return Boolean(localStorage.getItem(SAVE_KEY) ?? localStorage.getItem(LEGACY_SAVE_KEY));
  }

  saveSoon() {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.save(), 500);
  }

  reset() {
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(LEGACY_SAVE_KEY);
    localStorage.removeItem("tutorialDone");
    resetGameState();
  }
}

export { GameState };
