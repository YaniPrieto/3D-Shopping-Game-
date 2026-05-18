import { BuildManager } from "./BuildManager.js";
import { EconomySystem } from "./EconomySystem.js";
import { GameManager } from "./GameManager.js";
import { RenderSystem } from "./RenderSystem.js";
import { StorageSystem } from "./StorageSystem.js";
import { UI } from "./UI.js";
import { GameState } from "./state.js";

const canvas = document.querySelector("#game-canvas");

const economySystem = new EconomySystem(GameState);
const storageSystem = new StorageSystem(GameState);
storageSystem.load();

const renderSystem = new RenderSystem(canvas, GameState);
const buildManager = new BuildManager(GameState, renderSystem);
const gameManager = new GameManager({
  gameState: GameState,
  renderSystem,
  economySystem,
  ui: null,
  storageSystem,
  buildManager,
});
const ui = new UI(GameState, economySystem, storageSystem, gameManager, buildManager);
gameManager.setUI(ui);
ui.render(true);

gameManager.start();
