export const PRODUCT_DEFINITIONS = [
  {
    id: "milk",
    name: "Milk",
    icon: "icons/milk.png",
    iconGlyph: "M",
    baseCost: 5,
    currentPrice: 8,
    demand: 1.0,
    unlockLevel: 1,
  },
  {
    id: "bread",
    name: "Bread",
    icon: "icons/bread.png",
    iconGlyph: "B",
    baseCost: 3,
    currentPrice: 6,
    demand: 1.15,
    unlockLevel: 1,
  },
  {
    id: "cereal",
    name: "Cereal",
    icon: "icons/cereal.png",
    iconGlyph: "C",
    baseCost: 4,
    currentPrice: 7,
    demand: 0.9,
    unlockLevel: 2,
  },
];

export function createProducts() {
  return PRODUCT_DEFINITIONS.map((product) => ({ ...product }));
}

export function createInventory() {
  return Object.fromEntries(PRODUCT_DEFINITIONS.map((product) => [
    product.id,
    {
      loose: 0,
    },
  ]));
}

export function getProduct(products, productId) {
  return products.find((product) => product.id === productId) ?? products[0];
}
