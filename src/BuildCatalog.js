const category = (id, name, items) => ({ id, name, items });

const shelf = (config) => ({
  type: "shelf",
  ...config,
});

const decoration = (config) => ({
  type: "decoration",
  unlockLevel: 1,
  attractiveness: 0,
  ...config,
});

const utility = (config) => ({
  type: "utility",
  unlockLevel: 1,
  attractiveness: 0,
  ...config,
});

const structure = (config) => ({
  type: "structure",
  unlockLevel: 1,
  attractiveness: 0,
  ...config,
});

const SHELVES = [
  shelf({
    id: "basic_shelf",
    name: "Basic Shelf",
    iconGlyph: "S",
    cost: 100,
    capacity: 10,
    rows: 2,
    cols: 5,
    width: 1.6,
    depth: 0.4,
    height: 1.2,
    unlockLevel: 1,
    size: [1.6, 1.2, 0.4],
  }),
  shelf({
    id: "wide_shelf",
    name: "Wide Shelf",
    iconGlyph: "W",
    cost: 250,
    capacity: 20,
    rows: 2,
    cols: 10,
    width: 3.2,
    depth: 0.4,
    height: 1.2,
    unlockLevel: 2,
    size: [3.2, 1.2, 0.4],
  }),
  shelf({
    id: "premium_shelf",
    name: "Premium Shelf",
    iconGlyph: "P",
    cost: 600,
    capacity: 40,
    rows: 4,
    cols: 10,
    width: 3.2,
    depth: 0.48,
    height: 1.6,
    unlockLevel: 4,
    size: [3.2, 1.6, 0.48],
  }),
];

const DECORATIONS = [
  decoration({
    id: "plant",
    name: "Plant",
    iconGlyph: "P",
    cost: 45,
    attractiveness: 0.18,
    size: [0.7, 1.1, 0.7],
  }),
  decoration({
    id: "poster",
    name: "Poster Stand",
    iconGlyph: "A",
    cost: 35,
    attractiveness: 0.12,
    size: [0.8, 1.35, 0.28],
  }),
  decoration({
    id: "display_fridge",
    name: "Display Fridge",
    iconGlyph: "F",
    cost: 180,
    unlockLevel: 2,
    attractiveness: 0.3,
    size: [1.05, 1.8, 0.65],
  }),
  decoration({
    id: "ceiling_light",
    name: "Ceiling Light",
    iconGlyph: "L",
    cost: 70,
    unlockLevel: 2,
    attractiveness: 0.22,
    size: [0.9, 0.25, 0.9],
  }),
];

// `visual` maps to a procedural mesh recipe in RenderSystem.createVisualDecorationMesh.
const ART = [
  decoration({ id: "canvas_landscape", name: "Landscape Canvas", iconGlyph: "A", cost: 65, attractiveness: 0.18, size: [0.95, 1.15, 0.16], visual: "wall_art", color: 0x5da7d8 }),
  decoration({ id: "abstract_frame", name: "Abstract Frame", iconGlyph: "A", cost: 80, attractiveness: 0.2, size: [0.9, 1.2, 0.16], visual: "wall_art", color: 0xe47b57 }),
  decoration({ id: "neon_sign", name: "Neon Sign", iconGlyph: "N", cost: 130, unlockLevel: 2, attractiveness: 0.32, size: [1.1, 0.75, 0.16], visual: "neon_sign", color: 0xff5fd7 }),
  decoration({ id: "floor_sculpture", name: "Floor Sculpture", iconGlyph: "S", cost: 160, unlockLevel: 2, attractiveness: 0.34, size: [0.65, 1.25, 0.65], visual: "sculpture", color: 0xd7d9dc }),
  decoration({ id: "gallery_stand", name: "Gallery Stand", iconGlyph: "G", cost: 105, unlockLevel: 2, attractiveness: 0.24, size: [0.85, 1.05, 0.55], visual: "gallery_stand", color: 0xeadcc6 }),
];

const ELECTRONICS = [
  decoration({ id: "security_camera", name: "Security Camera", iconGlyph: "C", cost: 115, unlockLevel: 2, attractiveness: 0.12, size: [0.45, 0.45, 0.45], visual: "camera", color: 0xdce3e8 }),
  decoration({ id: "speaker_pair", name: "Speaker Pair", iconGlyph: "S", cost: 140, unlockLevel: 2, attractiveness: 0.2, size: [0.75, 0.9, 0.35], visual: "speakers", color: 0x202528 }),
  decoration({ id: "digital_kiosk", name: "Digital Kiosk", iconGlyph: "K", cost: 230, unlockLevel: 3, attractiveness: 0.35, size: [0.65, 1.45, 0.45], visual: "kiosk", color: 0x2f80ed }),
  decoration({ id: "wall_monitor", name: "Wall Monitor", iconGlyph: "M", cost: 170, unlockLevel: 3, attractiveness: 0.25, size: [1.05, 0.75, 0.16], visual: "monitor", color: 0x55c2ff }),
  decoration({ id: "checkout_scanner", name: "Checkout Scanner", iconGlyph: "B", cost: 95, unlockLevel: 2, attractiveness: 0.1, size: [0.48, 0.38, 0.38], visual: "scanner", color: 0xee5f5f }),
];

const FUN = [
  decoration({ id: "gumball_machine", name: "Gumball Machine", iconGlyph: "G", cost: 120, attractiveness: 0.28, size: [0.55, 1.15, 0.55], visual: "gumball", color: 0xef4e4e }),
  decoration({ id: "arcade_cabinet", name: "Arcade Cabinet", iconGlyph: "A", cost: 260, unlockLevel: 3, attractiveness: 0.42, size: [0.8, 1.55, 0.65], visual: "arcade", color: 0x845ec2 }),
  decoration({ id: "toy_display", name: "Toy Display", iconGlyph: "T", cost: 125, attractiveness: 0.27, size: [0.9, 1.0, 0.5], visual: "toy_display", color: 0xf2c94c }),
  decoration({ id: "prize_wheel", name: "Prize Wheel", iconGlyph: "W", cost: 150, unlockLevel: 2, attractiveness: 0.33, size: [0.85, 1.35, 0.45], visual: "prize_wheel", color: 0x56ccf2 }),
  decoration({ id: "photo_booth", name: "Photo Booth", iconGlyph: "P", cost: 240, unlockLevel: 3, attractiveness: 0.38, size: [0.95, 1.55, 0.7], visual: "booth", color: 0xeb5757 }),
];

const LIGHTS = [
  decoration({ id: "floor_lamp", name: "Floor Lamp", iconGlyph: "L", cost: 90, attractiveness: 0.22, size: [0.45, 1.55, 0.45], visual: "floor_lamp", color: 0xffe0a3 }),
  decoration({ id: "track_lights", name: "Track Lights", iconGlyph: "T", cost: 155, unlockLevel: 2, attractiveness: 0.28, size: [1.25, 0.28, 0.28], visual: "track_lights", color: 0xfff4bf }),
  decoration({ id: "wall_sconce", name: "Wall Sconce", iconGlyph: "S", cost: 85, attractiveness: 0.19, size: [0.42, 0.75, 0.22], visual: "sconce", color: 0xffd27d }),
  decoration({ id: "led_strip", name: "LED Strip", iconGlyph: "E", cost: 75, unlockLevel: 2, attractiveness: 0.2, size: [1.25, 0.18, 0.16], visual: "led_strip", color: 0x6ee7ff }),
  decoration({ id: "glow_column", name: "Glow Column", iconGlyph: "C", cost: 180, unlockLevel: 3, attractiveness: 0.35, size: [0.42, 1.45, 0.42], visual: "glow_column", color: 0xb8ff7a }),
];

const OUTDOOR = [
  decoration({ id: "bench", name: "Bench", iconGlyph: "B", cost: 110, attractiveness: 0.23, size: [1.25, 0.65, 0.55], visual: "bench", color: 0x9a6a43 }),
  decoration({ id: "trash_bin", name: "Trash Bin", iconGlyph: "T", cost: 70, attractiveness: 0.1, size: [0.48, 0.75, 0.48], visual: "bin", color: 0x3d4b40 }),
  decoration({ id: "bike_rack", name: "Bike Rack", iconGlyph: "R", cost: 95, unlockLevel: 2, attractiveness: 0.16, size: [1.0, 0.55, 0.45], visual: "bike_rack", color: 0xc8d0d0 }),
  decoration({ id: "sandwich_board", name: "Sandwich Board", iconGlyph: "A", cost: 55, attractiveness: 0.17, size: [0.65, 0.9, 0.45], visual: "sandwich_board", color: 0xf2d6a2 }),
  decoration({ id: "patio_table", name: "Patio Table", iconGlyph: "P", cost: 135, unlockLevel: 2, attractiveness: 0.25, size: [0.9, 0.75, 0.9], visual: "patio_table", color: 0xd5dde0 }),
];

const NATURE = [
  decoration({ id: "tall_plant", name: "Tall Plant", iconGlyph: "P", cost: 95, attractiveness: 0.26, size: [0.65, 1.55, 0.65], visual: "tall_plant", color: 0x3f8f56 }),
  decoration({ id: "flower_barrel", name: "Flower Barrel", iconGlyph: "F", cost: 85, attractiveness: 0.24, size: [0.65, 0.65, 0.65], visual: "flower_barrel", color: 0xf299c2 }),
  decoration({ id: "small_tree", name: "Small Tree", iconGlyph: "T", cost: 150, unlockLevel: 2, attractiveness: 0.34, size: [0.85, 1.75, 0.85], visual: "small_tree", color: 0x2f7d46 }),
  decoration({ id: "rock_garden", name: "Rock Garden", iconGlyph: "R", cost: 100, unlockLevel: 2, attractiveness: 0.22, size: [0.95, 0.35, 0.75], visual: "rock_garden", color: 0x9ea6a3 }),
  decoration({ id: "water_feature", name: "Water Feature", iconGlyph: "W", cost: 240, unlockLevel: 3, attractiveness: 0.42, size: [0.9, 0.75, 0.9], visual: "water_feature", color: 0x56ccf2 }),
];

const UTILITIES = [
  utility({
    id: "queue_marker",
    name: "Queue Marker",
    iconGlyph: "Q",
    cost: 100,
    attractiveness: 0.08,
    size: [0.65, 0.12, 0.65],
  }),
];

const WALLS = [
  structure({
    id: "store_wall",
    name: "Store Wall Segment",
    iconGlyph: "W",
    cost: 180,
    attractiveness: 0.04,
    size: [2.0, 2.5, 0.18],
    visual: "store_wall",
    color: 0xf3efe3,
    blocksMovement: true,
  }),
  structure({
    id: "divider_wall",
    name: "Divider Wall",
    iconGlyph: "D",
    cost: 120,
    attractiveness: 0.08,
    size: [1.55, 1.65, 0.18],
    visual: "divider_wall",
    color: 0xe8e1d2,
    blocksMovement: true,
  }),
  structure({
    id: "half_wall",
    name: "Half Wall",
    iconGlyph: "H",
    cost: 90,
    attractiveness: 0.07,
    size: [1.45, 0.85, 0.2],
    visual: "half_wall",
    color: 0xd9c6aa,
    blocksMovement: true,
  }),
  structure({
    id: "glass_partition",
    name: "Glass Partition",
    iconGlyph: "G",
    cost: 160,
    unlockLevel: 2,
    attractiveness: 0.16,
    size: [1.55, 1.45, 0.14],
    visual: "glass_partition",
    color: 0xaedfff,
    blocksMovement: true,
  }),
  structure({
    id: "queue_railing",
    name: "Queue Railing",
    iconGlyph: "R",
    cost: 75,
    attractiveness: 0.06,
    size: [1.35, 0.8, 0.16],
    visual: "queue_railing",
    color: 0xbfc8c9,
    blocksMovement: true,
  }),
  structure({
    id: "doorway_frame",
    name: "Doorway Frame",
    iconGlyph: "F",
    cost: 140,
    unlockLevel: 2,
    attractiveness: 0.12,
    size: [1.25, 1.8, 0.22],
    visual: "doorway_frame",
    color: 0x8b5a38,
    blocksMovement: false,
  }),
  structure({
    id: "corner_divider",
    name: "Corner Divider",
    iconGlyph: "C",
    cost: 150,
    unlockLevel: 2,
    attractiveness: 0.1,
    size: [1.15, 1.45, 1.15],
    visual: "corner_divider",
    color: 0xe8e1d2,
    blocksMovement: true,
  }),
];

const STRUCTURE = [
  structure({
    id: "window",
    name: "Window",
    iconGlyph: "O",
    cost: 80,
    attractiveness: 0.1,
    size: [1.4, 1.1, 0.12],
  }),
];

export const BUILD_CATEGORIES = [
  category("shelves", "Shelves", SHELVES),
  category("decorations", "Decorations", DECORATIONS),
  category("art", "Art", ART),
  category("electronics", "Electronics", ELECTRONICS),
  category("fun", "Fun", FUN),
  category("lights", "Lights", LIGHTS),
  category("outdoor", "Outdoor", OUTDOOR),
  category("nature", "Nature", NATURE),
  category("utilities", "Utilities", UTILITIES),
  category("walls", "Walls", WALLS),
  category("structure", "Structure", STRUCTURE),
];

export const BUILD_ITEMS = BUILD_CATEGORIES.flatMap((entry) => entry.items);

export function getBuildItem(itemId) {
  if (itemId === "counter_marker") {
    return BUILD_ITEMS.find((item) => item.id === "queue_marker") ?? BUILD_ITEMS[0];
  }
  return BUILD_ITEMS.find((item) => item.id === itemId) ?? BUILD_ITEMS[0];
}

export function getShelfDefinition(itemId) {
  const item = getBuildItem(itemId);
  const rows = item.rows ?? 2;
  const cols = item.cols ?? Math.ceil((item.capacity ?? 10) / rows);
  return {
    ...item,
    rows,
    cols,
    capacity: rows * cols,
    width: item.width ?? item.size?.[0] ?? 1.6,
    height: item.height ?? item.size?.[1] ?? 1.2,
    depth: item.depth ?? item.size?.[2] ?? 0.4,
  };
}
