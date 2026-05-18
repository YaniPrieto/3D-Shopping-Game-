import * as THREE from "three";

const DATA_URL_CACHE = new Map();
const TEXTURE_CACHE = new Map();

const ICON_STYLES = {
  milk: { bg: "#e8f7ff", fg: "#2563eb", accent: "#93c5fd" },
  bread: { bg: "#fff3d7", fg: "#b45309", accent: "#fbbf24" },
  cereal: { bg: "#fff7ed", fg: "#c2410c", accent: "#fdba74" },
};

export function getIconDataUrl(product) {
  if (DATA_URL_CACHE.has(product.icon)) {
    return DATA_URL_CACHE.get(product.icon);
  }

  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  drawProductIcon(ctx, product, 0, 0, 128);

  const dataUrl = canvas.toDataURL("image/png");
  DATA_URL_CACHE.set(product.icon, dataUrl);
  return dataUrl;
}

export function drawProductIcon(ctx, product, x, y, size) {
  const style = ICON_STYLES[product.id] ?? { bg: "#f8fafc", fg: "#111827", accent: "#94a3b8" };
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 128, size / 128);
  ctx.fillStyle = style.bg;
  roundRect(ctx, 10, 10, 108, 108, 24);
  ctx.fill();

  ctx.fillStyle = style.accent;
  roundRect(ctx, 28, 26, 72, 78, 16);
  ctx.fill();

  ctx.fillStyle = "rgba(255,255,255,0.72)";
  roundRect(ctx, 40, 38, 48, 20, 9);
  ctx.fill();

  ctx.fillStyle = style.fg;
  ctx.font = "900 52px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(product.iconGlyph, 64, 73);

  ctx.strokeStyle = "rgba(17,24,39,0.18)";
  ctx.lineWidth = 5;
  roundRect(ctx, 10, 10, 108, 108, 24);
  ctx.stroke();
  ctx.restore();
}

export function getIconTexture(product) {
  if (TEXTURE_CACHE.has(product.icon)) {
    return TEXTURE_CACHE.get(product.icon);
  }

  const texture = new THREE.TextureLoader().load(getIconDataUrl(product));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  TEXTURE_CACHE.set(product.icon, texture);
  return texture;
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}
