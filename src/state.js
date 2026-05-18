import { Shelf } from "./Shelf.js";
import { createInventory, createProducts } from "./ProductCatalog.js";

export const STARTING_MONEY = 500;
export const STARTING_STORE_LEVEL = 1;

export const SHELF_LAYOUT = [
  { id: "shelf-1", position: { x: -2.6, z: -1.8 }, unlocked: true, buildObjectId: "initial-shelf-1", shelfTypeId: "basic_shelf", capacity: 10 },
];

export const WALL_LAYOUT = [
  { id: "initial-wall-back", position: { x: 0, y: 1.25, z: -5.5 }, size: [13, 2.5, 0.18], rotation: 0 },
  { id: "initial-wall-left", position: { x: -6.5, y: 1.25, z: 0 }, size: [0.18, 2.5, 11], rotation: 0 },
  { id: "initial-wall-right", position: { x: 6.5, y: 1.25, z: 0 }, size: [0.18, 2.5, 11], rotation: 0 },
];

export function ensurePreplacedObjects() {
  GameState.shelves
    .filter((shelf) => shelf.unlocked)
    .forEach((shelf) => {
      shelf.buildObjectId = shelf.buildObjectId ?? `initial-${shelf.id}`;
      if (GameState.placedObjects.some((object) => object.id === shelf.buildObjectId)) {
        return;
      }

      GameState.placedObjects.push({
        id: shelf.buildObjectId,
        itemId: "basic_shelf",
        type: "shelf",
        attractiveness: 0,
        editable: true,
        refundable: false,
        preExisting: true,
        cost: 0,
        shelfTypeId: shelf.shelfTypeId ?? "basic_shelf",
        position: { x: shelf.position.x, y: 0, z: shelf.position.z },
        rotation: { x: 0, y: shelf.rotation ?? 0, z: 0 },
      });
    });

  WALL_LAYOUT.forEach((wall) => {
    if (GameState.placedObjects.some((object) => object.id === wall.id)) return;
    GameState.placedObjects.push({
      id: wall.id,
      itemId: "store_wall",
      type: "structure",
      attractiveness: 0.04,
      editable: true,
      refundable: false,
      preExisting: true,
      cost: 0,
      size: wall.size,
      position: { ...wall.position },
      rotation: { x: 0, y: wall.rotation, z: 0 },
    });
  });
}

export const GameState = {
  money: STARTING_MONEY,
  totalEarned: 0,
  products: createProducts(),
  selectedProductId: "milk",
  storeStyle: {
    wallColor: "#f3efe3",
    floorStyle: "tiles",
    floorTint: "#ffffff",
    ownedStyles: ["wall_f3efe3", "floor_tiles", "floor_tint_ffffff"],
  },
  inventory: createInventory(),
  day: 1,
  timeOfDay: 8 * 60,
  storeOpen: true,
  customerSpeedLevel: 1,
  storeLevel: STARTING_STORE_LEVEL,
  storeXP: 0,
  storeRating: { stars: 1, maxStars: 5, score: 0 },
  customerRating: 1,
  shelves: SHELF_LAYOUT.map((shelf) => new Shelf(shelf.id, shelf.position, shelf)),
  placedObjects: [],
  buildInventory: {
    basic_shelf: 1,
  },
  buildMode: {
    active: false,
    selectedItemId: "basic_shelf",
    selectedObjectId: null,
  },
  cashierMode: {
    active: false,
    combo: 0,
    lastTip: 0,
  },
  stockingMode: {
    active: false,
    boxId: null,
    shelfId: null,
    placed: 0,
    feedback: "",
  },
  menu: {
    active: true,
  },
  uiOpen: false,
  tutorial: {
    active: false,
    completed: false,
    skipped: false,
    stepIndex: 0,
    feedback: "",
    activeStepId: null,
    startPosition: { x: 0, z: 3.8 },
  },
  uiState: {
    managementVisible: false,
    activePanel: "store",
    cameraRotated: false,
  },
  boxes: [],
  customers: [],
  staff: {
    cashier: { hired: false, level: 0 },
    restocker: { hired: false, level: 0 },
  },
  player: {
    position: { x: 0, z: 3.8 },
    rotation: 0,
    speed: 5.2,
    carryingBoxId: null,
    atCashier: false,
    isMoving: false,
  },
  cashierQueue: [],
  stats: {
    served: 0,
    lostCustomers: 0,
    idleIncomePerSecond: 0,
  },
  selectedShelfId: "shelf-1",
  contextPrompt: null,
  message: "Pick up a delivery box with E, then restock the shelf.",
  notifications: [],
};

ensurePreplacedObjects();

export function resetGameState() {
  GameState.money = STARTING_MONEY;
  GameState.totalEarned = 0;
  GameState.products = createProducts();
  GameState.selectedProductId = "milk";
  GameState.storeStyle = {
    wallColor: "#f3efe3",
    floorStyle: "tiles",
    floorTint: "#ffffff",
    ownedStyles: ["wall_f3efe3", "floor_tiles", "floor_tint_ffffff"],
  };
  GameState.inventory = createInventory();
  GameState.day = 1;
  GameState.timeOfDay = 8 * 60;
  GameState.storeOpen = true;
  GameState.customerSpeedLevel = 1;
  GameState.storeLevel = STARTING_STORE_LEVEL;
  GameState.storeXP = 0;
  GameState.storeRating = { stars: 1, maxStars: 5, score: 0 };
  GameState.customerRating = 1;
  GameState.boxes = [];
  GameState.customers = [];
  GameState.placedObjects = [];
  GameState.buildInventory = { basic_shelf: 1 };
  GameState.buildMode = { active: false, selectedItemId: "basic_shelf", selectedObjectId: null };
  GameState.cashierMode = { active: false, combo: 0, lastTip: 0 };
  GameState.stockingMode = { active: false, boxId: null, shelfId: null, placed: 0, feedback: "" };
  GameState.menu = { active: true };
  GameState.uiOpen = false;
  GameState.tutorial = {
    active: false,
    completed: false,
    skipped: false,
    stepIndex: 0,
    feedback: "",
    activeStepId: null,
    startPosition: { x: 0, z: 3.8 },
  };
  GameState.uiState = { managementVisible: false, activePanel: "store", cameraRotated: false };
  GameState.cashierQueue = [];
  GameState.staff.cashier = { hired: false, level: 0 };
  GameState.staff.restocker = { hired: false, level: 0 };
  GameState.player.position = { x: 0, z: 3.8 };
  GameState.player.rotation = 0;
  GameState.player.carryingBoxId = null;
  GameState.player.atCashier = false;
  GameState.player.isMoving = false;
  GameState.stats.served = 0;
  GameState.stats.lostCustomers = 0;
  GameState.stats.idleIncomePerSecond = 0;
  GameState.selectedShelfId = "shelf-1";
  GameState.contextPrompt = null;
  GameState.message = "Pick up a delivery box with E, then restock the shelf.";
  GameState.notifications = [];

  GameState.shelves = SHELF_LAYOUT.map((shelf) => new Shelf(shelf.id, shelf.position, shelf));
  ensurePreplacedObjects();
}
