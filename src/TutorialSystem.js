export class TutorialSystem {
  constructor(gameState) {
    this.gameState = gameState;
    this.advanceDelay = 0.65;
    this.advanceTimer = 0;
    this.pendingStepIndex = -1;
    this.startBoxCount = 0;
    this.steps = [
      {
        id: "movement",
        text: "Use WASD to walk around your store.",
        condition: () => this.distanceFromStart() > 0.8,
      },
      {
        id: "camera",
        text: "Hold the right mouse button and move the mouse to look around.",
        condition: () => this.gameState.uiState.cameraRotated,
      },
      {
        id: "open_ui",
        text: "Press TAB to open the big store menu.",
        condition: () => this.gameState.uiState.managementVisible,
      },
      {
        id: "navigate_shop",
        text: "Click Shop. This is where you buy boxes.",
        condition: () => this.gameState.uiState.activePanel === "shop",
      },
      {
        id: "buy_product",
        text: "Pick a product and press Buy. The box will appear in the loading area.",
        condition: () => this.gameState.boxes.length > this.startBoxCount,
      },
      {
        id: "pickup_box",
        text: "Close the menu. Walk to a box and press E to pick it up.",
        condition: () => Boolean(this.gameState.player.carryingBoxId),
      },
      {
        id: "stock_shelf",
        text: "Carry the box to a shelf. Look at the shelf and press E to stock it.",
        condition: () => this.gameState.shelves.some((shelf) => shelf.currentStock > 0),
      },
      {
        id: "open_store",
        text: "Open the menu with TAB. Press Open so customers can come in.",
        condition: () => this.gameState.storeOpen,
      },
      {
        id: "serve_customer",
        text: "When a customer is at the register, stand in the ring and press E.",
        condition: () => this.gameState.cashierMode.active || this.gameState.stats.served > 0,
      },
      {
        id: "cashier_game",
        text: "Use the keypad to give the customer the right change.",
        condition: () => this.gameState.stats.served > 0,
      },
    ];
  }

  start() {
    if (localStorage.getItem("tutorialDone") === "true" || this.gameState.tutorial.completed) {
      this.gameState.tutorial.active = false;
      this.gameState.tutorial.completed = true;
      return;
    }
    this.gameState.tutorial.active = true;
    this.gameState.tutorial.completed = false;
    this.gameState.tutorial.skipped = false;
    this.gameState.tutorial.stepIndex = 0;
    this.gameState.tutorial.feedback = "";
    this.gameState.tutorial.activeStepId = this.steps[0]?.id ?? null;
    this.gameState.tutorial.startPosition = { ...this.gameState.player.position };
    this.startBoxCount = this.gameState.boxes.length;
    this.advanceTimer = 0;
    this.pendingStepIndex = -1;
  }

  skip() {
    this.gameState.tutorial.active = false;
    this.gameState.tutorial.skipped = true;
    this.gameState.tutorial.completed = true;
    this.gameState.tutorial.feedback = "";
    this.gameState.tutorial.activeStepId = null;
    localStorage.setItem("tutorialDone", "true");
  }

  update(deltaTime = 0) {
    if (!this.gameState.tutorial.active || this.gameState.tutorial.completed) return;
    if (this.pendingStepIndex >= 0) {
      this.advanceTimer -= deltaTime;
      if (this.advanceTimer > 0) return;
      this.gameState.tutorial.stepIndex = this.pendingStepIndex;
      this.pendingStepIndex = -1;
      this.gameState.tutorial.feedback = "";
      const nextStep = this.getCurrentStep();
      this.gameState.tutorial.activeStepId = nextStep?.id ?? null;
      if (!nextStep) this.complete();
      return;
    }

    const step = this.getCurrentStep();
    if (!step) {
      this.complete();
      return;
    }
    this.gameState.tutorial.activeStepId = step.id;
    if (step.condition()) {
      const nextIndex = this.gameState.tutorial.stepIndex + 1;
      this.gameState.tutorial.feedback = "Done";
      if (nextIndex >= this.steps.length) {
        this.advanceTimer = this.advanceDelay;
        this.pendingStepIndex = nextIndex;
      } else {
        this.advanceTimer = this.advanceDelay;
        this.pendingStepIndex = nextIndex;
      }
    }
  }

  complete() {
    this.gameState.tutorial.active = false;
    this.gameState.tutorial.completed = true;
    this.gameState.tutorial.feedback = "";
    this.gameState.tutorial.activeStepId = null;
    localStorage.setItem("tutorialDone", "true");
  }

  getCurrentStep() {
    return this.steps[this.gameState.tutorial.stepIndex] ?? null;
  }

  distanceFromStart() {
    const start = this.gameState.tutorial.startPosition;
    const player = this.gameState.player.position;
    return Math.hypot(player.x - start.x, player.z - start.z);
  }
}
