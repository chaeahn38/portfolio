// Scatters the typeface cards on typefaces-index.html at random, non-
// overlapping positions inside .type-grid, re-rolled on every page load.
// Rejection sampling: each card tries random spots until one doesn't overlap
// an already-placed card (plus a clearance gap); if a card can't find room
// after enough tries, the canvas grows taller and it keeps trying — with
// only 6 cards this settles almost immediately.
document.addEventListener("DOMContentLoaded", () => {
  const container = document.querySelector(".type-grid");
  if (!container) return;
  const cards = Array.from(container.querySelectorAll(".type-grid__card"));
  if (!cards.length) return;

  const GAP = 24;
  const MAX_ATTEMPTS = 300;
  const GROWTH_FACTOR = 1.25;
  const MAX_HEIGHT = 6000;

  function scatter() {
    const containerWidth = container.clientWidth;
    let height = Math.max(container.clientHeight, window.innerHeight * 0.75);

    const sizes = cards.map((card) => {
      const rect = card.getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    });

    const order = cards.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }

    const placed = [];
    for (const i of order) {
      const { width, height: h } = sizes[i];
      const maxX = Math.max(containerWidth - width, 0);
      let attempts = 0;
      let x, y;

      while (true) {
        const maxY = Math.max(height - h, 0);
        x = Math.random() * maxX;
        y = Math.random() * maxY;

        const overlaps = placed.some(
          (box) =>
            x < box.x + box.width + GAP &&
            x + width + GAP > box.x &&
            y < box.y + box.height + GAP &&
            y + h + GAP > box.y,
        );

        if (!overlaps) break;

        attempts++;
        if (attempts > MAX_ATTEMPTS) {
          height = Math.min(height * GROWTH_FACTOR, MAX_HEIGHT);
          attempts = 0;
        }
      }

      placed.push({ x, y, width, height: h });
      cards[i].style.left = `${x}px`;
      cards[i].style.top = `${y}px`;
    }

    container.style.height = `${height}px`;
    cards.forEach((card) => {
      card.style.opacity = "1";
    });
  }

  function ready() {
    requestAnimationFrame(scatter);
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(ready);
  } else {
    ready();
  }

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const containerWidth = container.clientWidth;
      const containerHeight = container.clientHeight;
      cards.forEach((card) => {
        const rect = card.getBoundingClientRect();
        const maxX = Math.max(containerWidth - rect.width, 0);
        const maxY = Math.max(containerHeight - rect.height, 0);
        const currentLeft = parseFloat(card.style.left) || 0;
        const currentTop = parseFloat(card.style.top) || 0;
        card.style.left = `${Math.min(currentLeft, maxX)}px`;
        card.style.top = `${Math.min(currentTop, maxY)}px`;
      });
    }, 150);
  });
});
