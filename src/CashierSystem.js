export class CashierSystem {
  constructor(gameState, economySystem, customerAI) {
    this.gameState = gameState;
    this.economySystem = economySystem;
    this.customerAI = customerAI;
    this.active = false;
    this.transaction = null;
    this.input = "";
    this.feedback = "";
    this.feedbackType = "neutral";
    this.combo = 0;
    this.startedAt = 0;
    this.listeners = new Map();
    this.audioContext = null;

    window.addEventListener("keydown", (event) => this.handleKey(event));
  }

  on(eventName, callback) {
    if (!this.listeners.has(eventName)) this.listeners.set(eventName, new Set());
    this.listeners.get(eventName).add(callback);
  }

  emit(eventName, payload) {
    this.listeners.get(eventName)?.forEach((callback) => callback(payload));
  }

  start() {
    if (this.gameState.staff.cashier.hired) {
      this.feedback = "Cashier staff is handling checkout.";
      return false;
    }

    const customer = this.getQueuedCustomer();
    if (!customer) {
      this.feedback = "No customer is ready to pay.";
      return false;
    }

    this.active = true;
    this.gameState.cashierMode.active = true;
    this.input = "";
    this.feedback = "Enter the correct change.";
    this.feedbackType = "neutral";
    this.transaction = this.createTransaction(customer);
    this.startedAt = performance.now();
    customer.state = "CHECKOUT";
    customer.intentStatus = "waiting";
    this.emit("changed", this.getViewModel());
    return true;
  }

  stop() {
    if (this.transaction) {
      const customer = this.gameState.customers.find((candidate) => candidate.id === this.transaction.customerId);
      if (customer?.state === "CHECKOUT") {
        customer.state = "QUEUE";
        customer.intentStatus = "waiting";
      }
    }
    this.active = false;
    this.gameState.cashierMode.active = false;
    this.transaction = null;
    this.input = "";
    this.emit("changed", this.getViewModel());
  }

  createTransaction(customer) {
    const product = this.economySystem.getProduct(customer.productId);
    const items = Array.from({ length: customer.items }, () => ({
      productId: product.id,
      name: product.name,
      icon: product.icon,
      price: product.currentPrice,
    }));
    const total = this.roundCurrency(items.reduce((sum, item) => sum + item.price, 0));
    const payment = this.getPaymentAmount(total);
    return {
      customerId: customer.id,
      items,
      total,
      payment,
      expectedChange: this.roundCurrency(payment - total),
      attempts: 0,
      maxPatience: 22,
      patience: 22,
    };
  }

  getPaymentAmount(total) {
    const roundedChoices = [5, 10, 20, 50, 100].filter((value) => value >= total);
    if (this.gameState.stats.served < 8 && roundedChoices.length > 0) {
      return roundedChoices[0];
    }
    const cushion = 2 + Math.ceil(Math.random() * 12);
    return this.roundCurrency(Math.ceil(total + cushion));
  }

  update(deltaTime) {
    if (!this.active || !this.transaction) return;
    this.transaction.patience = Math.max(0, this.transaction.patience - deltaTime);
    if (this.transaction.patience <= 0) {
      this.feedback = "Customer lost patience. Transaction auto-corrected.";
      this.feedbackType = "danger";
      this.complete(false);
      return;
    }
    this.emit("changed", this.getViewModel());
  }

  press(value) {
    if (!this.active) return;
    this.playTone(620, 0.035);
    if (value === "C") {
      this.input = "";
    } else if (value === "ENTER") {
      this.submit();
      return;
    } else if (value === "." && !this.input.includes(".")) {
      this.input = this.input.length === 0 ? "0." : `${this.input}.`;
    } else if (/^\d$/.test(value) && this.input.length < 7) {
      this.input += value;
    }
    this.emit("changed", this.getViewModel());
  }

  submit() {
    const entered = this.roundCurrency(Number(this.input));
    if (!Number.isFinite(entered)) return;
    const correct = Math.abs(entered - this.transaction.expectedChange) < 0.01;
    this.transaction.attempts += 1;
    if (correct) {
      this.feedback = "Correct change.";
      this.feedbackType = "success";
      this.complete(true);
      return;
    }

    this.combo = 0;
    this.feedback = "Wrong change. Try again.";
    this.feedbackType = "danger";
    this.economySystem.updateRating(-4);
    this.playTone(180, 0.09);
    this.emit("changed", this.getViewModel());
  }

  complete(perfect) {
    const customer = this.gameState.customers.find((candidate) => candidate.id === this.transaction.customerId);
    if (!customer) {
      this.stop();
      return;
    }

    const elapsed = (performance.now() - this.startedAt) / 1000;
    const fast = elapsed < 8;
    if (perfect) this.combo += 1;
    else this.combo = 0;
    const tip = perfect ? Math.max(1, Math.floor((fast ? 2 : 1) * this.combo)) : 0;
    this.economySystem.updateRating(perfect ? (fast ? 6 : 3) : -10);
    customer.checkoutTotal = this.transaction.total;
    this.gameState.money += this.transaction.total;
    console.log("Money added:", this.transaction.total, "manual checkout");
    this.gameState.money += tip;
    if (tip > 0) console.log("Money added:", tip, "checkout tip");
    this.gameState.cashierMode.combo = this.combo;
    this.gameState.cashierMode.lastTip = tip;
    this.customerAI.finishPayment(customer);
    this.playTone(perfect ? 880 : 280, perfect ? 0.08 : 0.12);
    this.feedback = perfect ? `Drawer open. Tip +$${tip}.` : "Drawer open.";
    this.feedbackType = perfect ? "success" : "warning";
    this.emit("changed", this.getViewModel());
    window.setTimeout(() => this.stop(), 550);
  }

  handleKey(event) {
    if (!this.active) return;
    if (/^\d$/.test(event.key)) {
      event.preventDefault();
      this.press(event.key);
    } else if (event.key === ".") {
      event.preventDefault();
      this.press(".");
    } else if (event.key === "Backspace" || event.key.toLowerCase() === "c") {
      event.preventDefault();
      this.press("C");
    } else if (event.key === "Enter") {
      event.preventDefault();
      this.press("ENTER");
    } else if (event.key === "Escape") {
      event.preventDefault();
      this.stop();
    }
  }

  getQueuedCustomer() {
    return this.gameState.customers.find((customer) => (
      customer.id === this.gameState.cashierQueue[0] && customer.state === "QUEUE"
    ));
  }

  getViewModel() {
    return {
      active: this.active,
      transaction: this.transaction,
      input: this.input,
      feedback: this.feedback,
      feedbackType: this.feedbackType,
      combo: this.combo,
      timeLeft: this.transaction?.patience ?? 0,
      maxTime: this.transaction?.maxPatience ?? 1,
      timeRatio: this.transaction ? this.transaction.patience / this.transaction.maxPatience : 0,
    };
  }

  roundCurrency(value) {
    return Math.round(value * 100) / 100;
  }

  playTone(frequency, duration) {
    try {
      this.audioContext = this.audioContext ?? new AudioContext();
      const oscillator = this.audioContext.createOscillator();
      const gain = this.audioContext.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.value = 0.035;
      oscillator.connect(gain);
      gain.connect(this.audioContext.destination);
      oscillator.start();
      oscillator.stop(this.audioContext.currentTime + duration);
    } catch {
      // Audio can be unavailable until user gesture or in restricted browsers.
    }
  }
}
