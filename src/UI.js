import { getBuildItem } from "./BuildCatalog.js";
import { getIconDataUrl } from "./IconSystem.js";
import { getStoreRatingDisplay } from "./RatingSystem.js";

const UI_STATE_KEY = "uiState";
const DEFAULT_UI_STATE = {
  pricing: true,
  inventory: true,
  shelves: true,
  staff_cashier: true,
  staff_restocker: true,
};

const BUILD_STYLE_CATEGORY = { id: "styles", name: "Styles" };
const BUILD_STYLE_GROUPS = [
  {
    title: "Walls",
    items: [
      { label: "White", id: "wall_f8fafc", type: "wall", value: "#f8fafc", cost: 200 },
      { label: "Beige", id: "wall_e7dcc7", type: "wall", value: "#e7dcc7", cost: 200 },
      { label: "Blue", id: "wall_cfe8ff", type: "wall", value: "#cfe8ff", cost: 200 },
      { label: "Sage", id: "wall_cfe3d2", type: "wall", value: "#cfe3d2", cost: 220 },
      { label: "Warm Clay", id: "wall_d9b99b", type: "wall", value: "#d9b99b", cost: 220 },
      { label: "Charcoal", id: "wall_3f4642", type: "wall", value: "#3f4642", cost: 260 },
      { label: "Rose", id: "wall_f1c7c7", type: "wall", value: "#f1c7c7", cost: 240 },
      { label: "Mint", id: "wall_c7eadc", type: "wall", value: "#c7eadc", cost: 240 },
    ],
  },
  {
    title: "Floors",
    items: [
      { label: "Tiles", id: "floor_tiles", type: "floor", value: "tiles", cost: 300 },
      { label: "Wood", id: "floor_wood", type: "floor", value: "wood", cost: 300 },
      { label: "Concrete", id: "floor_concrete", type: "floor", value: "concrete", cost: 300 },
      { label: "Checker", id: "floor_checker", type: "floor", value: "checker", cost: 360 },
      { label: "Marble", id: "floor_marble", type: "floor", value: "marble", cost: 420 },
      { label: "Dark Tile", id: "floor_dark_tile", type: "floor", value: "dark_tile", cost: 380 },
      { label: "Carpet", id: "floor_carpet", type: "floor", value: "carpet", cost: 340 },
      { label: "Herringbone", id: "floor_herringbone", type: "floor", value: "herringbone", cost: 460 },
    ],
  },
  {
    title: "Floor Tint",
    items: [
      { label: "Natural", id: "floor_tint_ffffff", type: "floor_tint", value: "#ffffff", cost: 0 },
      { label: "Warm", id: "floor_tint_f0c08a", type: "floor_tint", value: "#f0c08a", cost: 140 },
      { label: "Cool", id: "floor_tint_9fc6e8", type: "floor_tint", value: "#9fc6e8", cost: 140 },
      { label: "Sage", id: "floor_tint_a9c9a6", type: "floor_tint", value: "#a9c9a6", cost: 160 },
      { label: "Rose", id: "floor_tint_e8a7a7", type: "floor_tint", value: "#e8a7a7", cost: 160 },
      { label: "Dark", id: "floor_tint_7a7f78", type: "floor_tint", value: "#7a7f78", cost: 180 },
    ],
  },
];

const ICONS = {
  build: "🔨",
  box: "📦",
  cashier: "🧾",
  customers: "👥",
  inventory: "🧺",
  money: "💰",
  shop: "🛒",
  speed: "👟",
  staff: "👥",
  store: "🏪",
  success: "✓",
};

export class UI {
  constructor(gameState, economySystem, storageSystem, gameManager, buildManager) {
    this.gameState = gameState;
    this.economySystem = economySystem;
    this.storageSystem = storageSystem;
    this.gameManager = gameManager;
    this.buildManager = buildManager;
    this.cache = new Map();
    this.shelfControls = new Map();
    this.productControls = new Map();
    this.productShopControls = new Map();
    this.buildItemControls = new Map();
    this.buildListSignature = "";
    this.purchaseQuantities = new Map();
    this.managementVisible = false;
    this.activeManagementPanel = "store";
    this.productShopOpen = false;
    this.guideVisible = false;
    this.uiState = this.loadUIState();

    this.elements = {
      money: document.querySelector("#money"),
      dayTime: document.querySelector("#day-time"),
      storeLevel: document.querySelector("#store-level"),
      queue: document.querySelector("#queue"),
      moneyHUD: document.querySelector("#moneyHUD"),
      timeHUD: document.querySelector("#timeHUD"),
      levelHUD: document.querySelector("#levelHUD"),
      queueHUD: document.querySelector("#queueHUD"),
      hud: document.querySelector("#hud"),
      topBar: document.querySelector(".top-bar"),
      leftPanel: document.querySelector(".left-panel"),
      rightPanel: document.querySelector(".right-panel"),
      bottomBar: document.querySelector(".bottom-bar"),
      managementNav: document.querySelector("#management-nav"),
      managementClose: document.querySelector("#management-close"),
      managementTabButtons: [...document.querySelectorAll("[data-management-panel]")],
      stock: document.querySelector("#stock"),
      message: document.querySelector("#message"),
      shelfList: document.querySelector("#shelf-list"),
      pricingList: document.querySelector("#pricing-list"),
      inventoryList: document.querySelector("#inventory-list"),
      price: document.querySelector("#price"),
      inventoryStatus: document.querySelector("#inventory-status"),
      staffSummary: document.querySelector("#staff-summary"),
      cashierStatus: document.querySelector("#cashier-status"),
      cashierStatusDetail: document.querySelector("#cashier-status-detail"),
      restockerStatus: document.querySelector("#restocker-status"),
      restockerStatusDetail: document.querySelector("#restocker-status-detail"),
      notifications: document.querySelector("#notifications"),
      saveButton: document.querySelector("#save-button"),
      resetButton: document.querySelector("#reset-button"),
      buyBoxButton: document.querySelector("#buy-box"),
      quickRestockButton: document.querySelector("#quick-restock"),
      toggleStoreButton: document.querySelector("#toggle-store"),
      hireCashierButton: document.querySelector("#hire-cashier"),
      hireRestockerButton: document.querySelector("#hire-restocker"),
      speedButton: document.querySelector("#upgrade-speed"),
      expandButton: document.querySelector("#expand-store"),
      previewIcon: document.querySelector("#preview-icon"),
      previewName: document.querySelector("#preview-name"),
      previewDetails: document.querySelector("#preview-details"),
      buildPanel: document.querySelector("#build-panel"),
      buildStatus: document.querySelector("#build-status"),
      buildPlace: document.querySelector("#build-place"),
      buildPlaceName: document.querySelector("#build-place-name"),
      buildConfirmButton: document.querySelector("#build-confirm"),
      buildCancelButton: document.querySelector("#build-cancel"),
      buildExitButton: document.querySelector("#build-exit"),
      buildSnapToggle: document.querySelector("#build-snap-toggle"),
      buildGridToggle: document.querySelector("#build-grid-toggle"),
      buildTabs: document.querySelector("#build-tabs"),
      buildList: document.querySelector("#build-list"),
      buildEdit: document.querySelector("#build-edit"),
      buildSelectedName: document.querySelector("#build-selected-name"),
      buildMoveButton: document.querySelector("#build-move"),
      buildRotateButton: document.querySelector("#build-rotate"),
      buildDeleteButton: document.querySelector("#build-delete"),
      cashierScreen: document.querySelector("#cashier-screen"),
      cashierItems: document.querySelector("#cashier-items"),
      cashierTotal: document.querySelector("#cashier-total"),
      cashierPayment: document.querySelector("#cashier-payment"),
      cashierInput: document.querySelector("#cashier-input"),
      cashierFeedback: document.querySelector("#cashier-feedback"),
      cashierCombo: document.querySelector("#cashier-combo"),
      cashierTime: document.querySelector("#cashier-time"),
      cashierTimeBar: document.querySelector("#cashier-time-bar"),
      cashierTimer: document.querySelector(".cashier-timer"),
      cashierKeypad: document.querySelector("#cashier-keypad"),
      cashierExit: document.querySelector("#cashier-exit"),
      stockingScreen: document.querySelector("#stocking-screen"),
      stockingIcon: document.querySelector("#stocking-icon"),
      stockingTitle: document.querySelector("#stocking-title"),
      stockingShelf: document.querySelector("#stocking-shelf"),
      stockingBox: document.querySelector("#stocking-box"),
      stockingFeedback: document.querySelector("#stocking-feedback"),
      stockingSlots: document.querySelector("#stocking-slots"),
      stockingExit: document.querySelector("#stocking-exit"),
      mainMenu: document.querySelector("#main-menu"),
      menuPlay: document.querySelector("#menu-play"),
      menuContinue: document.querySelector("#menu-continue"),
      menuSettings: document.querySelector("#menu-settings"),
      tutorialCard: document.querySelector("#tutorial-card"),
      tutorialText: document.querySelector("#tutorial-text"),
      tutorialNext: document.querySelector("#tutorial-next"),
      tutorialSkip: document.querySelector("#tutorial-skip"),
      productShop: document.querySelector("#product-shop"),
      productShopList: document.querySelector("#product-shop-list"),
      productShopClose: document.querySelector("#product-shop-close"),
      guidePanel: document.querySelector("#guide-panel"),
      guideToggle: document.querySelector("#guide-toggle"),
      contextPrompt: document.querySelector("#context-prompt"),
    };

    this.bindEvents();
    this.bindGameEvents();
    this.createShelfControls();
    this.createProductControls();
    this.createProductShopControls();
    this.createBuildControls();
    this.bindCashierControls();
    this.bindMenuControls();
    this.bindTutorialControls();
    this.renderCollapsibleSections();
    this.bindDraggablePanels();
  }

  bindGameEvents() {
    this.gameManager?.on("moneyChanged", () => this.pulse(this.elements.money));
    this.gameManager?.on("moneyChanged", () => this.animateMoneyHUD());
    this.gameManager?.on("shelfChanged", () => this.pulse(this.elements.stock));
    this.gameManager?.on("inventoryChanged", () => this.pulse(this.elements.inventoryStatus));
    this.gameManager?.on("staffChanged", () => this.pulse(this.elements.staffSummary));
    this.gameManager?.on("storeOpenChanged", (isOpen) => {
      this.notify(isOpen ? "Store opened" : "Store closed", isOpen ? "success" : "warning");
    });
    this.gameManager?.on("buildChanged", () => this.renderBuildControls());
    this.gameManager?.on("cashierChanged", () => this.renderCashier(this.gameManager?.cashierSystem?.getViewModel()));
    this.gameManager?.on("stockingChanged", () => this.renderStocking());
    this.gameManager?.on("tutorialChanged", () => this.renderTutorial());
    this.gameManager?.on("menuChanged", () => this.renderMenu());
  }

  bindMenuControls() {
    this.elements.menuPlay.addEventListener("click", () => {
      this.storageSystem.reset();
      this.gameState.storeOpen = false;
      this.gameState.menu.active = false;
      this.gameManager.ensureStartupBox();
      this.gameManager.tutorialSystem.start();
      this.notify("New store started", "success");
      this.createShelfControls();
      this.createProductControls();
      this.createProductShopControls();
      this.render(true);
    });

    this.elements.menuContinue.addEventListener("click", () => {
      this.gameState.menu.active = false;
      if (!this.gameState.tutorial.completed) this.gameManager.tutorialSystem.start();
      this.render(true);
    });

    this.elements.menuSettings.addEventListener("click", () => {
      this.notify("Settings are not available yet.", "warning");
    });
  }

  bindTutorialControls() {
    this.elements.tutorialNext.addEventListener("click", () => {
      if (!this.gameState.tutorial.active) return;
      this.gameState.tutorial.stepIndex += 1;
      if (this.gameState.tutorial.stepIndex >= this.gameManager.tutorialSystem.steps.length) {
        this.gameManager.tutorialSystem.complete();
      }
      this.renderTutorial();
    });

    this.elements.tutorialSkip.addEventListener("click", () => {
      this.gameManager.tutorialSystem.skip();
      this.storageSystem.saveSoon();
      this.renderTutorial();
    });
  }

  bindCashierControls() {
    this.gameManager?.cashierSystem?.on("changed", (viewModel) => this.renderCashier(viewModel));
    this.elements.cashierKeypad.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-key]");
      if (button) this.gameManager?.cashierSystem?.press(button.dataset.key);
    });
    this.elements.cashierExit.addEventListener("click", () => this.gameManager?.cashierSystem?.stop());
  }

  bindEvents() {
    this.elements.saveButton.addEventListener("click", () => {
      this.storageSystem.save();
      this.notify("Game saved", "success");
    });

    this.elements.resetButton.addEventListener("click", () => {
      this.storageSystem.reset();
      this.createShelfControls();
      this.createProductControls();
      this.createProductShopControls();
      this.createBuildControls();
      this.notify("Save reset", "warning");
      this.render(true);
    });

    this.elements.buyBoxButton.addEventListener("click", () => {
      this.productShopOpen = true;
      this.renderProductShop();
    });
    this.elements.quickRestockButton.addEventListener("click", () => {
      const ok = this.economySystem.quickRestock();
      this.notify(ok ? "Shelf restocked" : this.gameState.message || "Restock unavailable", ok ? "success" : "warning");
      this.storageSystem.saveSoon();
      this.render();
    });
    this.elements.toggleStoreButton.addEventListener("click", () => this.tryAction(
      () => this.economySystem.toggleStoreOpen(),
      this.gameState.storeOpen ? "Store closed" : "Store opened",
    ));
    this.elements.hireCashierButton.addEventListener("click", () => this.tryAction(() => this.economySystem.hireCashier(), "Cashier hired"));
    this.elements.hireRestockerButton.addEventListener("click", () => this.tryAction(() => this.economySystem.hireRestocker(), "Restocker hired"));
    this.elements.speedButton.addEventListener("click", () => this.tryAction(() => this.economySystem.upgradeCustomers(), "Customers move faster"));
    this.elements.expandButton.addEventListener("click", () => this.tryAction(() => this.economySystem.expandStore(), "Store expanded"));
    this.elements.buildMoveButton.addEventListener("click", () => {
      this.buildManager.beginMoveSelected();
      this.renderBuildControls();
    });
    this.elements.buildRotateButton.addEventListener("click", () => {
      this.buildManager.rotateSelected();
      this.renderBuildControls();
    });
    this.elements.buildDeleteButton.addEventListener("click", () => {
      this.buildManager.sellSelected();
      this.renderBuildControls();
      this.render();
    });
    this.elements.buildConfirmButton.addEventListener("click", () => {
      this.buildManager.confirmPlacement();
      this.renderBuildControls();
      this.render();
    });
    this.elements.buildCancelButton.addEventListener("click", () => {
      this.buildManager.cancelPlacement();
      this.renderBuildControls();
    });
    this.elements.buildSnapToggle.addEventListener("click", () => {
      this.buildManager.toggleGridSnap();
      this.renderBuildControls();
    });
    this.elements.buildGridToggle.addEventListener("click", () => {
      this.buildManager.toggleGridVisible();
      this.renderBuildControls();
    });
    this.elements.buildExitButton.addEventListener("click", () => {
      this.buildManager.setActive(false);
      this.renderBuildControls();
    });
    this.elements.productShopClose.addEventListener("click", () => {
      this.productShopOpen = false;
      this.renderProductShop();
    });
    this.elements.managementClose.addEventListener("click", () => this.closeManagementUI());
    this.elements.managementTabButtons.forEach((button) => {
      button.addEventListener("click", () => this.openManagementPanel(button.dataset.managementPanel));
    });
    this.elements.guideToggle.addEventListener("click", () => {
      this.guideVisible = !this.guideVisible;
      this.renderGuide();
    });
    this.elements.stockingIcon.draggable = false;
    this.elements.stockingExit.addEventListener("click", () => {
      this.gameManager?.playerController?.finishStocking("Stocking closed.");
      this.renderStocking();
    });
    document.querySelectorAll("[data-section-toggle]").forEach((button) => {
      button.addEventListener("click", () => this.toggleSection(button.dataset.sectionToggle));
    });
    document.querySelectorAll("[data-collapse-group]").forEach((button) => {
      button.addEventListener("click", () => this.toggleSectionGroup(button.dataset.collapseGroup));
    });
    window.addEventListener("keydown", (event) => this.handleShortcut(event));
    this.styleButtons = [...document.querySelectorAll("[data-wall-color], [data-floor-style], [data-floor-tint]")];
    document.querySelectorAll("[data-wall-color]").forEach((button) => {
      button.addEventListener("click", () => {
        this.buyOrApplyStyle({
          id: `wall_${button.dataset.wallColor.replace("#", "")}`,
          type: "wall",
          value: button.dataset.wallColor,
          cost: Number(button.dataset.cost) || 200,
        });
        this.storageSystem.saveSoon();
      });
    });
    document.querySelectorAll("[data-floor-style]").forEach((button) => {
      button.addEventListener("click", () => {
        this.buyOrApplyStyle({
          id: `floor_${button.dataset.floorStyle}`,
          type: "floor",
          value: button.dataset.floorStyle,
          cost: Number(button.dataset.cost) || 300,
        });
        this.storageSystem.saveSoon();
      });
    });
    document.querySelectorAll("[data-floor-tint]").forEach((button) => {
      button.addEventListener("click", () => {
        const cost = Number(button.dataset.cost);
        this.buyOrApplyStyle({
          id: `floor_tint_${button.dataset.floorTint.replace("#", "")}`,
          type: "floor_tint",
          value: button.dataset.floorTint,
          cost: Number.isFinite(cost) ? cost : 140,
        });
        this.storageSystem.saveSoon();
      });
    });
  }

  bindDraggablePanels() {
    [
      { panel: this.elements.managementNav, handle: this.elements.managementNav },
      { panel: this.elements.topBar, handle: this.elements.topBar },
      { panel: this.elements.leftPanel, handle: this.elements.leftPanel.querySelector(".panel-heading") },
      { panel: this.elements.rightPanel, handle: this.elements.rightPanel.querySelector(".panel-heading") },
      { panel: this.elements.buildPanel, handle: this.elements.buildPanel.querySelector(".panel-heading") },
      { panel: this.elements.bottomBar, handle: this.elements.bottomBar },
      { panel: document.querySelector(".product-shop-panel"), handle: document.querySelector(".shop-header") },
      { panel: document.querySelector(".pos-panel"), handle: document.querySelector(".pos-header") },
      { panel: document.querySelector(".stocking-panel"), handle: document.querySelector(".stocking-panel") },
    ].forEach(({ panel, handle }) => {
      this.makeDraggable(panel, handle);
      this.makeResizable(panel);
    });
  }

  makeDraggable(panel, handle) {
    if (!panel || !handle) return;
    panel.classList.add("draggable-panel");
    handle.classList.add("drag-handle");
    let isDragging = false;
    let offsetX = 0;
    let offsetY = 0;

    handle.addEventListener("mousedown", (event) => {
      if (!this.canManipulatePanel(panel)) return;
      if (
        event.button !== 0
        || event.target.closest("button, input, select, textarea, a, [draggable='true']")
      ) return;
      const rect = panel.getBoundingClientRect();
      isDragging = true;
      offsetX = event.clientX - rect.left;
      offsetY = event.clientY - rect.top;
      panel.style.position = "fixed";
      panel.style.left = `${rect.left}px`;
      panel.style.top = `${rect.top}px`;
      panel.style.width = `${rect.width}px`;
      panel.style.margin = "0";
      panel.style.zIndex = "46";
      panel.classList.add("is-dragging");
      event.preventDefault();
    });

    window.addEventListener("mousemove", (event) => {
      if (!isDragging) return;
      const maxX = Math.max(0, window.innerWidth - panel.offsetWidth);
      const maxY = Math.max(0, window.innerHeight - panel.offsetHeight);
      const x = Math.max(0, Math.min(maxX, event.clientX - offsetX));
      const y = Math.max(0, Math.min(maxY, event.clientY - offsetY));
      panel.style.left = `${x}px`;
      panel.style.top = `${y}px`;
    });

    window.addEventListener("mouseup", () => {
      if (!isDragging) return;
      isDragging = false;
      panel.style.zIndex = "";
      panel.classList.remove("is-dragging");
    });
  }

  makeResizable(panel) {
    if (!panel) return;
    panel.classList.add("resizable-panel");
    const handle = document.createElement("span");
    handle.className = "resize-handle";
    panel.append(handle);
    let isResizing = false;
    let startX = 0;
    let startY = 0;
    let startWidth = 0;
    let startHeight = 0;

    handle.addEventListener("mousedown", (event) => {
      if (!this.canManipulatePanel(panel)) return;
      isResizing = true;
      const rect = panel.getBoundingClientRect();
      startX = event.clientX;
      startY = event.clientY;
      startWidth = rect.width;
      startHeight = rect.height;
      panel.style.position = "fixed";
      panel.style.left = `${rect.left}px`;
      panel.style.top = `${rect.top}px`;
      panel.style.width = `${rect.width}px`;
      panel.style.height = `${rect.height}px`;
      panel.style.margin = "0";
      panel.style.zIndex = "47";
      panel.classList.add("is-resizing");
      event.preventDefault();
    });

    window.addEventListener("mousemove", (event) => {
      if (!isResizing) return;
      const rect = panel.getBoundingClientRect();
      const maxWidth = Math.max(260, window.innerWidth - rect.left);
      const maxHeight = Math.max(180, window.innerHeight - rect.top);
      const width = Math.max(260, Math.min(maxWidth, startWidth + event.clientX - startX));
      const height = Math.max(160, Math.min(maxHeight, startHeight + event.clientY - startY));
      panel.style.width = `${width}px`;
      panel.style.height = `${height}px`;
    });

    window.addEventListener("mouseup", () => {
      if (!isResizing) return;
      isResizing = false;
      panel.style.zIndex = "";
      panel.classList.remove("is-resizing");
    });
  }

  canManipulatePanel(panel) {
    if (this.gameState.menu.active) return false;
    if (panel === this.elements.buildPanel) return Boolean(this.buildManager?.active);
    if (panel?.classList.contains("product-shop-panel")) return this.productShopOpen;
    if (panel?.classList.contains("pos-panel")) return this.gameState.cashierMode.active;
    if (panel?.classList.contains("stocking-panel")) return this.gameState.stockingMode.active;
    return this.managementVisible;
  }

  loadUIState() {
    try {
      return { ...DEFAULT_UI_STATE, ...JSON.parse(localStorage.getItem(UI_STATE_KEY) ?? "{}") };
    } catch {
      return { ...DEFAULT_UI_STATE };
    }
  }

  saveUIState() {
    localStorage.setItem(UI_STATE_KEY, JSON.stringify(this.uiState));
  }

  toggleSection(sectionId) {
    this.uiState[sectionId] = !this.uiState[sectionId];
    this.saveUIState();
    this.renderCollapsibleSections();
  }

  toggleSectionGroup(groupId) {
    const sections = [...document.querySelectorAll(`[data-section-group="${groupId}"]`)]
      .map((section) => section.dataset.sectionId);
    const shouldExpand = sections.some((sectionId) => !this.uiState[sectionId]);
    sections.forEach((sectionId) => {
      this.uiState[sectionId] = shouldExpand;
    });
    this.saveUIState();
    this.renderCollapsibleSections();
  }

  renderCollapsibleSections() {
    document.querySelectorAll("[data-section-id]").forEach((section) => {
      const expanded = this.uiState[section.dataset.sectionId] !== false;
      section.classList.toggle("is-collapsed", !expanded);
      section.querySelector(".section-arrow").textContent = expanded ? "▼" : "▶";
    });

    document.querySelectorAll("[data-collapse-group]").forEach((button) => {
      const sections = [...document.querySelectorAll(`[data-section-group="${button.dataset.collapseGroup}"]`)];
      const allExpanded = sections.every((section) => this.uiState[section.dataset.sectionId] !== false);
      button.textContent = allExpanded ? "Collapse All" : "Expand All";
    });
  }

  handleShortcut(event) {
    if (event.repeat || this.gameState.cashierMode.active || this.gameState.menu.active) return;
    if (this.buildManager?.active) return;
    if (event.key === "Tab") {
      event.preventDefault();
      this.managementVisible = !this.managementVisible;
      this.renderManagementVisibility();
      return;
    }
    if (event.key.toLowerCase() === "p") {
      event.preventDefault();
      this.productShopOpen = !this.productShopOpen;
      this.renderProductShop();
    }
  }

  openManagementPanel(panelId) {
    if (panelId === "build") {
      this.managementVisible = false;
      this.buildManager?.setActive(true);
      this.renderBuildControls();
      this.renderManagementVisibility();
      return;
    }
    this.activeManagementPanel = panelId;
    this.managementVisible = true;
    if (this.buildManager?.active) this.buildManager.setActive(false);
    if (panelId === "shop") {
      this.productShopOpen = false;
      this.renderProductShop();
    }
    this.renderManagementVisibility();
  }

  closeManagementUI() {
    this.managementVisible = false;
    this.renderManagementVisibility();
  }

  syncBuildModeUI() {
    if (!this.buildManager?.active) return;
    this.managementVisible = false;
    this.productShopOpen = false;
    this.renderProductShop();
    this.renderManagementVisibility();
  }

  createBuildControls() {
    if (!this.buildManager) return;
    this.elements.buildTabs.innerHTML = "";
    this.elements.buildList.innerHTML = "";
    this.getBuildCategories().forEach((category) => {
      const tab = document.createElement("button");
      tab.type = "button";
      tab.textContent = category.name;
      tab.addEventListener("click", () => {
        this.activeBuildCategory = category.id;
        this.renderBuildControls();
      });
      this.elements.buildTabs.append(tab);
    });
    this.activeBuildCategory = this.activeBuildCategory ?? this.buildManager.categories[0].id;
    this.renderBuildControls();
  }

  getBuildCategories() {
    return [...this.buildManager.categories, BUILD_STYLE_CATEGORY];
  }

  renderBuildControls() {
    if (!this.buildManager) return;
    this.syncBuildModeUI();
    this.elements.buildPanel.hidden = !this.buildManager.active;
    this.elements.buildStatus.textContent = this.getBuildStatusText();
    this.renderBuildToolbar();
    this.renderBuildPlacementControls();
    this.renderBuildEditControls();
    this.renderBuildTabs();
    this.renderBuildItemList();
  }

  renderBuildPlacementControls() {
    const placingItem = this.getActiveBuildItem();
    const isPlacing = this.buildManager.buildState === "placing" && placingItem;

    this.elements.buildPlace.hidden = !isPlacing;
    if (!isPlacing) return;

    this.elements.buildPlaceName.textContent = this.buildManager.editMode === "move"
      ? `Move ${placingItem.name}`
      : placingItem.name;
    this.elements.buildConfirmButton.disabled = !this.buildManager.validPlacement;
  }

  renderBuildToolbar() {
    this.elements.buildSnapToggle.textContent = this.buildManager.snapToGrid ? "Grid Snap" : "Free Place";
    this.elements.buildSnapToggle.classList.toggle("selected", this.buildManager.snapToGrid);
    this.elements.buildGridToggle.textContent = this.buildManager.gridVisible ? "Grid On" : "Grid Off";
    this.elements.buildGridToggle.classList.toggle("selected", this.buildManager.gridVisible);
  }

  renderBuildEditControls() {
    const selectedObject = this.buildManager.getPlacedObject(this.buildManager.selectedObjectId);
    this.elements.buildEdit.hidden = !selectedObject || this.buildManager.editMode === "move";
    if (selectedObject) {
      const selectedItem = getBuildItem(selectedObject.itemId);
      const refund = this.buildManager.getSellRefund(selectedObject);
      this.elements.buildSelectedName.textContent = selectedItem.name;
      this.elements.buildDeleteButton.textContent = refund > 0
        ? `Sell ${this.formatMoney(refund)}`
        : "Remove";
    }
  }

  renderBuildTabs() {
    const categories = this.getBuildCategories();
    [...this.elements.buildTabs.children].forEach((tab, index) => {
      tab.classList.toggle("selected", categories[index].id === this.activeBuildCategory);
    });
  }

  renderBuildItemList() {
    const categories = this.getBuildCategories();
    const category = categories.find((candidate) => candidate.id === this.activeBuildCategory) ?? categories[0];
    if (category.id === BUILD_STYLE_CATEGORY.id) {
      this.renderBuildStyleList();
      return;
    }
    const signature = `${category.id}:${category.items.map((item) => item.id).join("|")}`;
    if (this.buildListSignature !== signature) {
      this.elements.buildList.innerHTML = "";
      this.buildItemControls.clear();
      this.refreshStyleButtonReferences();
      category.items.forEach((item) => {
        const controls = this.createBuildItemButton(item);
        this.buildItemControls.set(item.id, controls);
        this.elements.buildList.append(controls.button);
      });
      this.buildListSignature = signature;
    }
    category.items.forEach((item) => this.updateBuildItemButton(item));
  }

  renderBuildStyleList() {
    const signature = "styles";
    if (this.buildListSignature !== signature) {
      this.elements.buildList.innerHTML = "";
      this.buildItemControls.clear();
      BUILD_STYLE_GROUPS.forEach((group) => {
        const section = document.createElement("section");
        section.className = "build-style-group";
        const heading = document.createElement("div");
        heading.className = "section-title";
        const title = document.createElement("h2");
        title.textContent = group.title;
        const meta = document.createElement("span");
        meta.textContent = group.title === "Walls" ? "Paint" : "Material";
        heading.append(title, meta);
        const grid = document.createElement("div");
        grid.className = "button-grid three";
        group.items.forEach((style) => {
          const button = document.createElement("button");
          button.type = "button";
          button.dataset.label = style.label;
          button.dataset.cost = String(style.cost);
          if (style.type === "wall") button.dataset.wallColor = style.value;
          else if (style.type === "floor") button.dataset.floorStyle = style.value;
          else if (style.type === "floor_tint") button.dataset.floorTint = style.value;
          button.addEventListener("click", () => {
            this.buyOrApplyStyle(style);
            this.storageSystem.saveSoon();
          });
          grid.append(button);
        });
        section.append(heading, grid);
        this.elements.buildList.append(section);
      });
      this.buildListSignature = signature;
      this.refreshStyleButtonReferences();
    }
    this.renderStyleButtons();
  }

  refreshStyleButtonReferences() {
    this.styleButtons = [...document.querySelectorAll("[data-wall-color], [data-floor-style], [data-floor-tint]")];
  }

  createBuildItemButton(item) {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "build-item";
    const icon = document.createElement("span");
    const content = document.createElement("div");
    const name = document.createElement("strong");
    const status = document.createElement("small");
    content.append(name, status);
    row.append(icon, content);
    row.addEventListener("click", () => this.handleBuildItemClick(item));
    return { button: row, icon, name, status };
  }

  updateBuildItemButton(item) {
    const controls = this.buildItemControls.get(item.id);
    if (!controls) return;
    const unlocked = this.buildManager.isUnlocked(item);
    const owned = this.buildManager.getOwnedCount(item.id);
    const capacity = item.type === "shelf" ? ` - ${item.capacity} cap` : "";
    controls.button.classList.toggle("selected", item.id === this.gameState.buildMode.selectedItemId);
    controls.button.disabled = !unlocked || (owned <= 0 && this.gameState.money < item.cost);
    controls.icon.className = `build-icon build-icon-${item.id}${item.visual ? ` build-icon-${item.visual}` : ""}`;
    controls.icon.textContent = "";
    controls.icon.setAttribute("aria-hidden", "true");
    controls.name.textContent = item.name;
    controls.status.textContent = `${this.getBuildItemStatus(item, unlocked, owned)}${capacity}`;
  }

  getBuildItemStatus(item, unlocked, owned) {
    if (!unlocked) return `Requires level ${item.unlockLevel ?? 1}`;
    if (owned > 0) return `Owned ${owned} - Place`;
    return `Purchase $${item.cost}`;
  }

  handleBuildItemClick(item) {
    if (this.buildManager.buildState === "placing" && this.gameState.buildMode.selectedItemId === item.id) {
      this.notify("Move the ghost, then click the floor or press Confirm.", "warning");
      return;
    }
    const owned = this.buildManager.getOwnedCount(item.id);
    if (owned > 0) this.buildManager.selectItem(item.id);
    else if (this.buildManager.purchaseItem(item.id)) this.buildManager.selectItem(item.id);
    this.renderBuildControls();
    this.render();
  }

  getActiveBuildItem() {
    if (this.buildManager.currentBuildItem) return this.buildManager.currentBuildItem;
    if (this.buildManager.movingObject) return getBuildItem(this.buildManager.movingObject.itemId);
    return null;
  }

  getBuildStatusText() {
    if (this.buildManager.selectedObjectId) {
      return `Object selected. Choose Move, Rotate, or Remove. Placement ${this.buildManager.snapToGrid ? "grid" : "free"}.`;
    }
    if (this.buildManager.editMode === "move") {
      return `Moving object. Click the floor to confirm, or Cancel.`;
    }
    if (this.buildManager.buildState === "placing") {
      return `Move the ghost preview. Click the floor or press Confirm. Q/E rotates. ${this.buildManager.snapToGrid ? "Grid snap is on." : "Free placement is on."}`;
    }
    return `Choose one item to place, or click an object in the store to edit it. Toggle Grid Snap for exact or free placement.`;
  }

  tryAction(action, successText) {
    const ok = action();
    this.notify(ok ? successText : "Not enough money", ok ? "success" : "danger");
    this.storageSystem.saveSoon();
    this.render();
  }

  createShelfControls() {
    this.elements.shelfList.innerHTML = "";
    this.shelfControls.clear();

    this.gameState.shelves.forEach((shelf, index) => {
      const card = document.createElement("article");
      card.className = "shelf-row";
      const content = document.createElement("div");
      const title = document.createElement("h3");
      title.textContent = `Shelf ${index + 1}`;
      const meta = document.createElement("p");
      meta.className = "meta";
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.tooltip = "Open Build Mode to place or store shelves.";
      button.addEventListener("click", () => {
        this.buildManager?.setActive(true);
        this.notify("Use Build Mode to manage shelves", "warning");
        this.render();
      });

      content.append(title, meta);
      card.append(content, button);
      this.elements.shelfList.append(card);
      this.shelfControls.set(shelf.id, { button, meta, card });
    });
  }

  createProductControls() {
    this.elements.pricingList.innerHTML = "";
    this.elements.inventoryList.innerHTML = "";
    this.productControls.clear();

    this.gameState.products.forEach((product) => {
      const priceRow = this.createProductRow(product);
      const meta = priceRow.querySelector(".meta");
      const minus = document.createElement("button");
      const plus = document.createElement("button");
      const controls = document.createElement("div");
      controls.className = "price-stepper";
      minus.type = "button";
      plus.type = "button";
      minus.textContent = "-";
      plus.textContent = "+";
      minus.addEventListener("click", () => {
        this.economySystem.setPrice(product.id, -1);
        this.render();
      });
      plus.addEventListener("click", () => {
        this.economySystem.setPrice(product.id, 1);
        this.render();
      });
      priceRow.addEventListener("click", (event) => {
        if (event.target.tagName !== "BUTTON") {
          this.economySystem.selectProduct(product.id);
          this.render();
        }
      });
      controls.append(minus, plus);
      priceRow.append(controls);
      this.elements.pricingList.append(priceRow);

      const inventoryRow = this.createProductRow(product);
      const inventoryMeta = inventoryRow.querySelector(".meta");
      inventoryRow.classList.add("compact");
      this.elements.inventoryList.append(inventoryRow);
      this.productControls.set(product.id, { priceRow, meta, inventoryMeta });
    });
  }

  createProductShopControls() {
    this.elements.productShopList.innerHTML = "";
    this.productShopControls.clear();
    this.gameState.products.forEach((product) => {
      const card = document.createElement("article");
      card.className = "product-shop-item";
      const icon = document.createElement("img");
      icon.src = getIconDataUrl(product);
      icon.alt = product.name;
      const body = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = product.name;
      const meta = document.createElement("span");
      const total = document.createElement("span");
      total.className = "shop-total";
      const actions = document.createElement("div");
      actions.className = "product-shop-actions";
      const minus = document.createElement("button");
      const qty = document.createElement("input");
      const plus = document.createElement("button");
      const buy = document.createElement("button");
      minus.type = "button";
      plus.type = "button";
      buy.type = "button";
      minus.textContent = "-";
      plus.textContent = "+";
      buy.textContent = `${ICONS.shop} Buy`;
      qty.type = "number";
      qty.min = "1";
      qty.max = "20";
      qty.step = "1";
      qty.value = "1";
      minus.addEventListener("click", () => this.setPurchaseQuantity(product.id, this.getPurchaseQuantity(product.id) - 1));
      plus.addEventListener("click", () => this.setPurchaseQuantity(product.id, this.getPurchaseQuantity(product.id) + 1));
      qty.addEventListener("change", () => this.setPurchaseQuantity(product.id, qty.value));
      buy.addEventListener("click", () => {
        if (!this.economySystem.isProductUnlocked(product)) {
          this.notify(`${product.name} requires level ${product.unlockLevel ?? 1}`, "warning");
          return;
        }
        this.economySystem.selectProduct(product.id);
        const quantity = this.getPurchaseQuantity(product.id);
        const ok = this.economySystem.buyDeliveryBoxes(product.id, quantity);
        this.notify(ok ? `Purchased ${quantity} ${product.name} box${quantity === 1 ? "" : "es"}` : this.gameState.message || "Delivery unavailable", ok ? "success" : "danger");
        this.storageSystem.saveSoon();
        this.render();
      });
      actions.append(minus, qty, plus, buy);
      body.append(title, meta);
      card.append(icon, body, total, actions);
      card.addEventListener("click", (event) => {
        if (event.target.closest("button") || event.target.closest("input")) return;
        this.economySystem.selectProduct(product.id);
        this.render();
      });
      this.elements.productShopList.append(card);
      this.productShopControls.set(product.id, { card, meta, total, minus, plus, qty, buy });
    });
  }

  createProductRow(product) {
    const row = document.createElement("article");
    row.className = "product-row";
    const icon = document.createElement("img");
    icon.src = getIconDataUrl(product);
    icon.alt = product.name;
    const body = document.createElement("div");
    const title = document.createElement("h3");
    title.textContent = product.name;
    const meta = document.createElement("p");
    meta.className = "meta";
    body.append(title, meta);
    row.append(icon, body);
    return row;
  }

  render(force = false) {
    if (this.shelfControls.size !== this.gameState.shelves.length) {
      this.createShelfControls();
    }
    const totalStock = this.gameState.shelves.reduce((sum, shelf) => sum + shelf.currentStock, 0);
    const totalCapacity = this.gameState.shelves.filter((shelf) => shelf.unlocked).reduce((sum, shelf) => sum + shelf.capacity, 0);
    const boxesAvailable = this.gameState.boxes.filter((box) => !box.carriedBy).length;
    const lowestMissingStock = this.getLowestMissingStock();
    const quickRestockCost = this.economySystem.getQuickRestockCost(1);
    const hasLooseInventory = Object.values(this.gameState.inventory).some((entry) => entry.loose > 0);
    const selectedProduct = this.economySystem.getSelectedProduct();

    this.setText("money", this.elements.money, this.formatMoney(this.gameState.money), force);
    this.setText("moneyHUD", this.elements.moneyHUD, `💰 ${this.formatCompactMoney(this.gameState.money)}`, force);
    this.setText("dayTime", this.elements.dayTime, `Day ${this.gameState.day} - ${this.formatTime(this.gameState.timeOfDay)}`, force);
    this.setText("timeHUD", this.elements.timeHUD, `🕒 ${this.formatTime(this.gameState.timeOfDay)}`, force);
    this.setText(
      "storeLevel",
      this.elements.storeLevel,
      `${this.gameState.storeLevel} (${this.gameState.storeXP}/${this.economySystem.getNextLevelXP()} XP) - ${getStoreRatingDisplay(this.gameState)}`,
      force,
    );
    this.setText("levelHUD", this.elements.levelHUD, `⭐ Lv.${this.gameState.storeLevel}`, force);
    this.setText("queue", this.elements.queue, `${this.gameState.cashierQueue.length}`, force);
    this.setText("queueHUD", this.elements.queueHUD, `👥 ${this.gameState.cashierQueue.length}`, force);
    this.renderTopHudState();
    this.setText("stock", this.elements.stock, `${totalStock}/${totalCapacity || 0}`, force);
    this.setText("message", this.elements.message, this.gameState.message, force);
    this.setText("price", this.elements.price, `${selectedProduct.name} selected`, force);
    this.setText("inventory", this.elements.inventoryStatus, `${boxesAvailable}/${this.gameState.boxes.length} boxes ready`, force);
    const cashierStatus = this.getCashierStatus();
    const restockerStatus = this.getRestockerStatus();
    this.setText("cashierStatus", this.elements.cashierStatus, cashierStatus, force);
    this.setText("cashierStatusDetail", this.elements.cashierStatusDetail, cashierStatus, force);
    this.setText("restockerStatus", this.elements.restockerStatus, restockerStatus, force);
    this.setText("restockerStatusDetail", this.elements.restockerStatusDetail, restockerStatus, force);
    this.setText("staffSummary", this.elements.staffSummary, this.getStaffSummary(), force);

    this.setIconButton(this.elements.toggleStoreButton, this.gameState.storeOpen ? "⏸" : "▶", this.gameState.storeOpen ? "Close" : "Open", false);
    this.setButton(
      this.elements.buyBoxButton,
      `${ICONS.shop} Buy`,
      this.economySystem.getAvailableBoxSlots() <= 0,
    );
    this.setButton(
      this.elements.quickRestockButton,
      `${ICONS.box} Stock ${this.formatMoney(quickRestockCost)}`,
      lowestMissingStock <= 0 || !hasLooseInventory || this.gameState.money < quickRestockCost,
    );
    this.setButton(
      this.elements.hireCashierButton,
      this.gameState.staff.cashier.hired ? `${ICONS.cashier} Hired` : `${ICONS.cashier} Hire ${this.formatMoney(this.economySystem.getCashierCost())}`,
      this.gameState.staff.cashier.hired || this.gameState.money < this.economySystem.getCashierCost(),
    );
    this.setButton(
      this.elements.hireRestockerButton,
      this.gameState.staff.restocker.hired ? `${ICONS.box} Hired` : `${ICONS.box} Hire ${this.formatMoney(this.economySystem.getRestockerCost())}`,
      this.gameState.staff.restocker.hired || this.gameState.money < this.economySystem.getRestockerCost(),
    );
    this.setButton(this.elements.speedButton, `${ICONS.speed} Speed ${this.formatMoney(this.economySystem.getCustomerSpeedCost())}`, this.gameState.money < this.economySystem.getCustomerSpeedCost());
    this.setButton(this.elements.expandButton, `${ICONS.store} Expand ${this.formatMoney(this.economySystem.getExpansionCost())}`, this.gameState.money < this.economySystem.getExpansionCost());

    this.gameState.shelves.forEach((shelf) => this.renderShelf(shelf, force));
    this.gameState.products.forEach((product) => this.renderProduct(product, force));
    this.renderPurchasePreview(selectedProduct, force);
    this.renderBuildControls();
    this.renderCashier(this.gameManager?.cashierSystem?.getViewModel());
    this.renderStocking();
    this.renderProductShop();
    this.renderGuide();
    this.renderContextPrompt();
    this.renderStyleButtons();
    this.renderManagementVisibility();
    this.renderMenu();
    this.renderTutorial();
  }

  renderMenu() {
    this.elements.mainMenu.hidden = !this.gameState.menu.active;
    this.elements.menuContinue.disabled = !this.storageSystem.hasSave();
  }

  renderTutorial() {
    const step = this.gameManager?.tutorialSystem?.getCurrentStep();
    const visible = this.gameState.tutorial.active && !this.gameState.tutorial.completed && !this.gameState.menu.active;
    this.elements.tutorialCard.hidden = !visible;
    if (visible && step) {
      const feedback = this.gameState.tutorial.feedback ? ` ${ICONS.success}` : "";
      this.elements.tutorialText.textContent = `${step.text}${feedback}`;
      this.elements.tutorialText.title = step.text;
      this.elements.tutorialCard.dataset.step = step.id;
      this.elements.tutorialCard.classList.toggle("step-complete", Boolean(this.gameState.tutorial.feedback));
      this.elements.tutorialNext.hidden = true;
    } else {
      this.elements.tutorialCard.classList.remove("step-complete");
      this.elements.tutorialCard.removeAttribute("data-step");
    }
  }

  renderContextPrompt() {
    const prompt = this.gameState.contextPrompt;
    this.elements.contextPrompt.hidden = !prompt
      || this.gameState.uiOpen
      || this.gameState.menu.active
      || this.gameState.cashierMode.active
      || this.gameState.stockingMode.active;
    if (!prompt) return;
    this.elements.contextPrompt.replaceChildren();
    const key = document.createElement("span");
    key.className = "prompt-key";
    key.textContent = prompt.key;
    const icon = document.createElement("span");
    icon.className = "prompt-icon";
    icon.textContent = prompt.icon;
    const label = document.createElement("span");
    label.className = "prompt-label";
    label.textContent = prompt.label;
    this.elements.contextPrompt.append(key, icon, label);
  }

  renderCashier(viewModel) {
    if (!viewModel) return;
    this.elements.cashierScreen.hidden = !viewModel.active;
    if (!viewModel.active || !viewModel.transaction) return;

    this.elements.cashierItems.innerHTML = "";
    viewModel.transaction.items.forEach((item) => {
      const product = this.economySystem.getProduct(item.productId);
      const row = document.createElement("div");
      row.className = "cashier-item";
      row.innerHTML = `<img alt="${item.name}" src="${getIconDataUrl(product)}"><span>${item.name}</span><strong>${this.formatMoney(item.price)}</strong>`;
      this.elements.cashierItems.append(row);
    });

    this.elements.cashierTotal.textContent = this.formatMoney(viewModel.transaction.total);
    this.elements.cashierPayment.textContent = this.formatMoney(viewModel.transaction.payment);
    this.elements.cashierInput.textContent = viewModel.input.length > 0 ? this.formatMoney(Number(viewModel.input)) : "$0";
    this.elements.cashierCombo.textContent = `x${viewModel.combo}`;
    const ratio = Math.max(0, Math.min(1, viewModel.timeRatio ?? 0));
    const state = ratio <= 0.25 ? "danger" : ratio <= 0.5 ? "warning" : "safe";
    this.elements.cashierTime.textContent = `${(viewModel.timeLeft ?? 0).toFixed(1)}s`;
    this.elements.cashierTimeBar.style.width = `${ratio * 100}%`;
    this.elements.cashierTimer.dataset.state = state;
    this.elements.cashierFeedback.textContent = viewModel.feedback;
    this.elements.cashierFeedback.dataset.type = viewModel.feedbackType;
    this.elements.cashierScreen.dataset.flash = viewModel.feedbackType;
  }

  renderStocking() {
    const stocking = this.gameState.stockingMode;
    this.elements.stockingScreen.hidden = !stocking.active;
    if (!stocking.active) return;

    const box = this.gameState.boxes.find((candidate) => candidate.id === stocking.boxId);
    const shelf = this.gameState.shelves.find((candidate) => candidate.id === stocking.shelfId);
    if (!box || !shelf) return;

    const product = this.economySystem.getProduct(box.productId);
    const dataUrl = getIconDataUrl(product);
    if (this.elements.stockingIcon.src !== dataUrl) {
      this.elements.stockingIcon.src = dataUrl;
      this.elements.stockingIcon.alt = product.name;
    }
    this.elements.stockingTitle.textContent = `${product.name} to shelf`;
    this.elements.stockingShelf.textContent = `Shelf ${shelf.currentStock}/${shelf.capacity}`;
    this.elements.stockingBox.textContent = `Box ${box.units} left`;
    this.elements.stockingFeedback.textContent = stocking.feedback || "Press E to place the next item.";
    this.renderStockingSlots(shelf, product, stocking.lastPlacedIndex);
  }

  renderStockingSlots(shelf, product, lastPlacedIndex = -1) {
    this.elements.stockingSlots.innerHTML = "";
    const slotProducts = this.getShelfSlotProducts(shelf);
    const previewIconUrl = getIconDataUrl(product);
    for (let index = 0; index < shelf.capacity; index += 1) {
      const slotProductId = slotProducts[index] ?? null;
      const slotProduct = slotProductId ? this.economySystem.getProduct(slotProductId) : product;
      const slot = document.createElement("button");
      slot.type = "button";
      slot.className = "stocking-slot";
      slot.dataset.stockSlot = String(index);
      slot.classList.toggle("filled", Boolean(slotProductId));
      slot.classList.toggle("preview", !slotProductId);
      slot.classList.toggle("just-placed", index === lastPlacedIndex);
      slot.disabled = Boolean(slotProductId);
      const icon = document.createElement("img");
      icon.className = "stocking-slot-icon";
      icon.src = slotProductId ? getIconDataUrl(slotProduct) : previewIconUrl;
      icon.alt = slotProduct.name;
      slot.append(icon);
      this.elements.stockingSlots.append(slot);
    }
  }

  getShelfSlotProducts(shelf) {
    return Object.entries(shelf.stockByProduct)
      .flatMap(([productId, quantity]) => Array.from({ length: quantity }, () => productId));
  }

  placeStockFromUI() {
    this.gameManager?.playerController?.placeOneStockItem();
    this.renderStocking();
  }

  buyOrApplyStyle(style) {
    this.gameState.storeStyle.ownedStyles = this.gameState.storeStyle.ownedStyles ?? ["wall_f3efe3", "floor_tiles", "floor_tint_ffffff"];
    const owned = this.gameState.storeStyle.ownedStyles.includes(style.id);
    if (!owned) {
      if (this.gameState.money < style.cost) {
        this.notify(`Need ${this.formatMoney(style.cost)} to buy style`, "danger");
        return false;
      }
      this.gameState.money -= style.cost;
      this.gameState.storeStyle.ownedStyles.push(style.id);
      this.notify("Style purchased", "success");
    }

    if (style.type === "wall") this.gameManager?.renderSystem?.setWallColor(style.value);
    if (style.type === "floor") this.gameManager?.renderSystem?.setFloorStyle(style.value);
    if (style.type === "floor_tint") this.gameManager?.renderSystem?.setFloorTint(style.value);
    this.render(true);
    return true;
  }

  renderStyleButtons() {
    this.gameState.storeStyle.ownedStyles = this.gameState.storeStyle.ownedStyles ?? ["wall_f3efe3", "floor_tiles", "floor_tint_ffffff"];
    this.styleButtons?.forEach((button) => {
      const isWall = Boolean(button.dataset.wallColor);
      const isFloorTint = Boolean(button.dataset.floorTint);
      const value = isWall ? button.dataset.wallColor : isFloorTint ? button.dataset.floorTint : button.dataset.floorStyle;
      const id = isWall
        ? `wall_${value.replace("#", "")}`
        : isFloorTint
          ? `floor_tint_${value.replace("#", "")}`
          : `floor_${value}`;
      const explicitCost = Number(button.dataset.cost);
      const cost = Number.isFinite(explicitCost) ? explicitCost : (isWall ? 200 : isFloorTint ? 140 : 300);
      const owned = this.gameState.storeStyle.ownedStyles.includes(id);
      const active = isWall
        ? this.gameState.storeStyle.wallColor === value
        : isFloorTint
          ? (this.gameState.storeStyle.floorTint ?? "#ffffff") === value
          : this.gameState.storeStyle.floorStyle === value;
      const label = button.dataset.label ?? button.textContent.replace(/\s+\$.*$/, "").replace(/^Buy\s+|^Apply\s+|^Using\s+/, "");
      button.dataset.label = label;
      button.textContent = active ? `Using ${label}` : owned ? `Apply ${label}` : `Buy ${label} ${this.formatMoney(cost)}`;
      button.disabled = !owned && this.gameState.money < cost;
      button.classList.toggle("selected", active);
    });
  }

  renderProductShop() {
    this.elements.productShop.hidden = !this.productShopOpen;
    this.syncGameplayUiLock();
    this.gameState.products.forEach((product) => {
      const controls = this.productShopControls.get(product.id);
      if (!controls) return;
      const unlocked = this.economySystem.isProductUnlocked(product);
      const cost = this.economySystem.getBoxCost(product.id);
      const quantity = this.getPurchaseQuantity(product.id);
      const totalCost = cost * quantity;
      const slots = this.economySystem.getAvailableBoxSlots();
      const canBuy = unlocked && this.gameState.money >= totalCost && slots >= quantity;
      controls.card.classList.toggle("selected", product.id === this.gameState.selectedProductId);
      controls.card.classList.toggle("is-locked", !unlocked);
      controls.minus.disabled = quantity <= 1 || !unlocked;
      controls.plus.disabled = quantity >= 20 || quantity >= slots || !unlocked;
      controls.qty.disabled = !unlocked;
      controls.qty.value = String(quantity);
      controls.buy.disabled = !canBuy;
      controls.meta.textContent = unlocked
        ? `Box ${this.formatMoney(cost)} - ${this.economySystem.getBoxQuantity()} items - profit ${this.formatMoney(this.economySystem.getExpectedBoxProfit(product.id))}`
        : `Requires level ${product.unlockLevel ?? 1}`;
      controls.total.textContent = unlocked
        ? `${product.name} x${quantity} = ${this.formatMoney(totalCost)}`
        : "Locked";
    });
  }

  renderGuide() {
    this.elements.guidePanel.classList.toggle("is-collapsed", !this.guideVisible);
    this.elements.guideToggle.textContent = this.guideVisible ? "Hide" : "Guide";
  }

  renderTopHudState() {
    const queueSize = this.gameState.cashierQueue.length;
    const hour = Math.floor(this.gameState.timeOfDay / 60) % 24;
    this.elements.queueHUD.classList.toggle("warning", queueSize > 5);
    document.querySelector("#topHUD")?.classList.toggle("night", hour >= 18 || hour <= 6);
  }

  animateMoneyHUD() {
    this.elements.moneyHUD.classList.remove("money-pop");
    void this.elements.moneyHUD.offsetWidth;
    this.elements.moneyHUD.classList.add("money-pop");
  }

  renderManagementVisibility() {
    const visible = this.managementVisible && !this.gameState.menu.active;
    this.elements.hud.classList.toggle("management-hidden", !visible);
    this.elements.hud.dataset.activePanel = this.activeManagementPanel;
    this.elements.managementNav.hidden = !visible;
    this.gameState.uiState.managementVisible = visible;
    this.gameState.uiState.activePanel = this.activeManagementPanel;
    this.syncGameplayUiLock();
    this.elements.managementTabButtons.forEach((button) => {
      const selected = button.dataset.managementPanel === this.activeManagementPanel;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  }

  syncGameplayUiLock() {
    this.gameState.uiOpen = (
      this.gameState.menu.active ||
      this.productShopOpen ||
      this.buildManager?.active ||
      (this.managementVisible && !this.gameState.menu.active)
    ) && !this.gameState.cashierMode.active && !this.gameState.stockingMode.active;
  }

  renderProduct(product, force) {
    const controls = this.productControls.get(product.id);
    if (!controls) return;
    const profit = this.economySystem.getProfit(product);
    const shelfStock = this.getShelfStock(product.id);
    const boxStock = this.getBoxStock(product.id);
    const loose = this.gameState.inventory[product.id]?.loose ?? 0;
    const total = shelfStock + boxStock + loose;
    const marginClass = profit < 0 ? "loss" : profit <= 1 ? "low" : "profit";

    controls.priceRow.classList.toggle("selected", product.id === this.gameState.selectedProductId);
    controls.priceRow.classList.toggle("is-locked", !this.economySystem.isProductUnlocked(product));
    controls.priceRow.dataset.margin = marginClass;
    this.setText(
      `product-price:${product.id}`,
      controls.meta,
      this.economySystem.isProductUnlocked(product)
        ? `Price ${this.formatMoney(product.currentPrice)} - Base ${this.formatMoney(product.baseCost)} - Profit ${this.formatMoney(profit)} - demand x${this.economySystem.getPurchaseProbability(product).toFixed(2)}`
        : `Requires level ${product.unlockLevel ?? 1}`,
      force,
    );
    this.setText(
      `product-inventory:${product.id}`,
      controls.inventoryMeta,
      `${total} total / ${shelfStock} on shelf / ${loose} opened / ${boxStock} boxed`,
      force,
    );
  }

  renderPurchasePreview(product, force) {
    const dataUrl = getIconDataUrl(product);
    if (force || this.elements.previewIcon.src !== dataUrl) {
      this.elements.previewIcon.src = dataUrl;
      this.elements.previewIcon.alt = product.name;
    }
    this.setText("previewName", this.elements.previewName, `${product.name} Box`, force);
    this.setText(
      "previewDetails",
      this.elements.previewDetails,
      `${this.economySystem.getBoxQuantity()} items - Cost ${this.formatMoney(this.economySystem.getBoxCost(product.id))} - Expected profit ${this.formatMoney(this.economySystem.getExpectedBoxProfit(product.id))}`,
      force,
    );
  }

  renderShelf(shelf, force) {
    const controls = this.shelfControls.get(shelf.id);
    if (!controls) return;
    const meta = shelf.unlocked
      ? `${this.getShelfTypeName(shelf)} - ${shelf.currentStock}/${shelf.capacity} stock - ${this.getShelfProductNames(shelf)}`
      : "Stored or not placed";
    this.setText(`shelf:${shelf.id}`, controls.meta, meta, force);
    this.setButton(
      controls.button,
      "Build Mode",
      false,
    );
    controls.card.classList.toggle("is-locked", !shelf.unlocked);
  }

  setText(key, element, value, force) {
    if (force || this.cache.get(key) !== value) {
      element.textContent = value;
      this.cache.set(key, value);
    }
  }

  setButton(button, text, disabled) {
    if (button.textContent !== text) button.textContent = text;
    if (button.disabled !== disabled) button.disabled = disabled;
  }

  setIconButton(button, icon, label, disabled) {
    const text = `${icon} ${label}`;
    this.setButton(button, text, disabled);
    button.dataset.iconButton = "true";
  }

  getLowestMissingStock() {
    const shelf = this.gameState.shelves
      .filter((candidate) => candidate.unlocked && candidate.currentStock < candidate.capacity)
      .sort((a, b) => (a.currentStock / a.capacity) - (b.currentStock / b.capacity))[0];
    return shelf ? shelf.capacity - shelf.currentStock : 0;
  }

  getShelfStock(productId) {
    return this.gameState.shelves.reduce((sum, shelf) => sum + shelf.getStock(productId), 0);
  }

  getBoxStock(productId) {
    return this.gameState.boxes.filter((box) => box.productId === productId).reduce((sum, box) => sum + box.units, 0);
  }

  getShelfProductNames(shelf) {
    const names = Object.keys(shelf.stockByProduct).map((productId) => this.economySystem.getProduct(productId).name);
    return names.length > 0 ? names.join(", ") : "empty";
  }

  getShelfTypeName(shelf) {
    return getBuildItem(shelf.shelfTypeId ?? "basic_shelf").name;
  }

  getCashierStatus() {
    if (!this.gameState.staff.cashier.hired) return "Not hired";
    return this.gameState.cashierQueue.length > 0 ? "Working" : "Idle";
  }

  getRestockerStatus() {
    if (!this.gameState.staff.restocker.hired) return "Not hired";
    const hasLowShelf = this.gameState.shelves.some((shelf) => shelf.unlocked && shelf.currentStock < shelf.capacity);
    const hasBox = this.gameState.boxes.some((box) => box.units > 0);
    return hasLowShelf && hasBox ? "Working slowly" : "Idle";
  }

  getStaffSummary() {
    const hired = [this.gameState.staff.cashier.hired, this.gameState.staff.restocker.hired].filter(Boolean).length;
    return hired === 0 ? "No staff hired." : `${hired}/2 staff active. Automation handles valid tasks only.`;
  }

  notify(text, type = "success") {
    const item = document.createElement("div");
    item.className = `toast ${type}`;
    item.textContent = text;
    this.elements.notifications.append(item);
    requestAnimationFrame(() => item.classList.add("show"));
    window.setTimeout(() => {
      item.classList.remove("show");
      window.setTimeout(() => item.remove(), 220);
    }, 2200);
  }

  pulse(element) {
    element.classList.remove("pulse");
    void element.offsetWidth;
    element.classList.add("pulse");
  }

  getPurchaseQuantity(productId) {
    return this.purchaseQuantities.get(productId) ?? 1;
  }

  setPurchaseQuantity(productId, value) {
    const quantity = Math.max(1, Math.min(20, Math.floor(Number(value) || 1)));
    this.purchaseQuantities.set(productId, quantity);
    this.renderProductShop();
  }

  formatTime(minutes) {
    const normalized = Math.floor(minutes) % (24 * 60);
    const hour = Math.floor(normalized / 60).toString().padStart(2, "0");
    const minute = (normalized % 60).toString().padStart(2, "0");
    return `${hour}:${minute}`;
  }

  formatMoney(value) {
    const prefix = value < 0 ? "-$" : "$";
    const absolute = Math.abs(value);
    if (absolute >= 1000000) return `${prefix}${(absolute / 1000000).toFixed(2)}M`;
    if (absolute >= 1000) return `${prefix}${(absolute / 1000).toFixed(1)}K`;
    return `${prefix}${Math.floor(absolute)}`;
  }

  formatCompactMoney(value) {
    const prefix = value < 0 ? "-$" : "$";
    const absolute = Math.abs(value);
    if (absolute >= 1000000) return `${prefix}${(absolute / 1000000).toFixed(1)}M`;
    if (absolute >= 1000) return `${prefix}${(absolute / 1000).toFixed(1)}K`;
    return `${prefix}${Math.floor(absolute)}`;
  }
}
