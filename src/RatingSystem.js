const RATING_SCORE_PER_STAR = 100;

export function createStoreRating(stars = 1, score = 0) {
  return {
    stars: Math.max(1, Math.min(5, Math.floor(Number(stars) || 1))),
    maxStars: 5,
    score: Math.max(0, Math.min(RATING_SCORE_PER_STAR, Number(score) || 0)),
  };
}

export function ensureStoreRating(gameState) {
  if (!gameState.storeRating || typeof gameState.storeRating !== "object") {
    gameState.storeRating = createStoreRating(gameState.customerRating ?? 1, 0);
  }
  gameState.storeRating.maxStars = 5;
  gameState.storeRating.stars = Math.max(1, Math.min(5, Math.floor(Number(gameState.storeRating.stars) || 1)));
  gameState.storeRating.score = Math.max(0, Math.min(RATING_SCORE_PER_STAR, Number(gameState.storeRating.score) || 0));
  gameState.customerRating = gameState.storeRating.stars;
  return gameState.storeRating;
}

export function updateStoreRating(gameState, points) {
  const rating = ensureStoreRating(gameState);
  rating.score += Number(points) || 0;

  while (rating.score >= RATING_SCORE_PER_STAR && rating.stars < rating.maxStars) {
    rating.stars += 1;
    rating.score -= RATING_SCORE_PER_STAR;
  }

  while (rating.score < 0 && rating.stars > 1) {
    rating.stars -= 1;
    rating.score += RATING_SCORE_PER_STAR;
  }

  if (rating.stars >= rating.maxStars) rating.score = Math.min(RATING_SCORE_PER_STAR, rating.score);
  if (rating.stars <= 1) rating.score = Math.max(0, rating.score);
  rating.score = Math.max(0, Math.min(RATING_SCORE_PER_STAR, rating.score));
  gameState.customerRating = rating.stars;
  return rating;
}

export function getStoreRatingDisplay(gameState) {
  const rating = ensureStoreRating(gameState);
  const filled = "★".repeat(rating.stars);
  const empty = "☆".repeat(rating.maxStars - rating.stars);
  return `${filled}${empty} (${rating.stars}/${rating.maxStars})`;
}
