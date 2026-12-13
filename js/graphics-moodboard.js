// Graphics page moodboard: picks COUNT random images from asset/graphics-moodboard/,
// sizes each randomly (some big, some small) while keeping its own aspect
// ratio, and scatters them at random non-overlapping positions inside
// .graphics-moodboard — same rejection-sampling approach as
// js/typefaces-scatter.js, re-rolled on every page load.
//
// Width/height below are each image's actual pixel size (at most 1600px on
// its long side), used only to compute aspect ratio — not to cap display
// size, which MIN_WIDTH/MAX_WIDTH below control instead.
const MOODBOARD_IMAGES = [
  { file: "graphic-1.jpg", w: 1280, h: 1600 },
  { file: "graphic-2.jpg", w: 1127, h: 1600 },
  { file: "graphic-4.jpg", w: 1127, h: 1600 },
  { file: "graphic-6.jpg", w: 1140, h: 1600 },
  { file: "graphic-7.jpg", w: 1600, h: 958 },
  { file: "graphic-8.jpg", w: 1600, h: 1254 },
  { file: "graphic-9.jpg", w: 1131, h: 1600 },
  { file: "graphic-13.jpg", w: 1068, h: 1600 },
  { file: "graphic-16.jpg", w: 1600, h: 861 },
  { file: "graphic-17.jpg", w: 1600, h: 1100 },
  { file: "graphic-20.jpg", w: 1600, h: 1001 },
  { file: "graphic-21.jpg", w: 1144, h: 1600 },
  { file: "graphic-23.jpg", w: 1600, h: 1000 },
  { file: "graphic-24.jpg", w: 1135, h: 1600 },
  { file: "graphic-26.jpg", w: 1600, h: 1339 },
  { file: "graphic-27.jpg", w: 1600, h: 1219 },
  { file: "graphic-28.jpg", w: 1600, h: 1224 },
  { file: "graphic-33.jpg", w: 1049, h: 1600 },
  { file: "graphic-36.jpg", w: 1200, h: 1600 },
  { file: "graphic-39.jpg", w: 1119, h: 1600 },
  { file: "graphic-40.jpg", w: 607, h: 1600 },
  { file: "graphic-41.jpg", w: 1160, h: 1600 },
  { file: "graphic-42.jpg", w: 907, h: 1600 },
  { file: "graphic-43.jpg", w: 1600, h: 1156 },
  { file: "graphic-44.jpg", w: 1159, h: 1600 },
  { file: "graphic-46.jpg", w: 1150, h: 1600 },
  { file: "graphic-47.jpg", w: 1117, h: 1600 },
  { file: "graphic-49.jpg", w: 1171, h: 1600 },
  { file: "graphic-53.jpg", w: 1600, h: 1061 },
  { file: "graphic-56.jpg", w: 1600, h: 1063 },
  { file: "graphic-57.jpg", w: 988, h: 1600 },
  { file: "graphic-58.jpg", w: 1600, h: 1039 },
  { file: "graphic-61.jpg", w: 1131, h: 1600 },
  { file: "graphic-67.jpg", w: 1600, h: 1089 },
  { file: "graphic-68.jpg", w: 1600, h: 1096 },
  { file: "graphic-69.jpg", w: 1280, h: 1600 },
  { file: "graphic-70.jpg", w: 1280, h: 1600 },
  { file: "graphic-72.jpg", w: 1280, h: 1600 },
  { file: "graphic-74.jpg", w: 1600, h: 1131 },
  { file: "graphic-75.jpg", w: 1600, h: 1131 },
  { file: "graphic-76.jpg", w: 1118, h: 1600 },
  { file: "graphic-77.jpg", w: 1118, h: 1600 },
];

document.addEventListener("DOMContentLoaded", () => {
  const container = document.getElementById("graphics-moodboard");
  if (!container) return;

  // Mobile is usually on a slower connection and a narrower viewport (so
  // fewer images fit on screen anyway) — show less to keep the page load
  // light there.
  const COUNT = window.innerWidth <= 768 ? 8 : 20;
  const MIN_WIDTH = 120;
  const MAX_WIDTH = 420;
  // These stay small whenever they're picked, rather than sometimes
  // blowing up to MAX_WIDTH like everything else.
  const SMALL_MAX_WIDTH = 200;
  const SMALL_FILES = new Set(["graphic-40.jpg", "graphic-41.jpg", "graphic-42.jpg"]);
  const GAP = 20;
  const MAX_ATTEMPTS = 300;
  const GROWTH_FACTOR = 1.25;
  const MAX_HEIGHT = 6000;

  // Pick COUNT distinct images at random (partial Fisher-Yates).
  const pool = MOODBOARD_IMAGES.slice();
  const picks = [];
  for (let i = 0; i < COUNT && pool.length; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    picks.push(pool.splice(idx, 1)[0]);
  }

  const items = picks.map((pick) => {
    const maxWidth = SMALL_FILES.has(pick.file) ? SMALL_MAX_WIDTH : MAX_WIDTH;
    const width = MIN_WIDTH + Math.random() * (maxWidth - MIN_WIDTH);
    const height = width * (pick.h / pick.w);
    const img = document.createElement("img");
    img.className = "graphics-moodboard__img";
    img.src = `/asset/graphics-moodboard/${pick.file}`;
    img.alt = "";
    img.loading = "lazy";
    img.style.width = `${width}px`;
    img.style.height = `${height}px`;
    container.appendChild(img);
    return { el: img, width, height };
  });

  function scatter() {
    const containerWidth = container.clientWidth;
    let height = Math.max(container.clientHeight, window.innerHeight * 0.6);

    // One band per image, spanning the full container width edge to edge —
    // band 0 starts at x: 0 and the last band ends at the container's
    // right edge, so every run uses the whole width, left side included,
    // instead of pure-random x sometimes leaving an edge empty by chance.
    // Each item gets shuffled into a random band, then jitters inside it;
    // an image wider than its own band is clamped back into bounds, which
    // just means it leans against whichever edge its band is nearest.
    const bandWidth = containerWidth / items.length;
    const order = items.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }

    const placed = [];
    order.forEach((i, band) => {
      const { width, height: h } = items[i];
      const bandStart = band * bandWidth;
      const jitterRange = Math.max(bandWidth - width, 0);
      const maxX = Math.max(containerWidth - width, 0);
      let attempts = 0;
      let x, y;

      while (true) {
        const maxY = Math.max(height - h, 0);
        x = Math.min(Math.max(bandStart + Math.random() * jitterRange, 0), maxX);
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
      items[i].el.style.left = `${x}px`;
      items[i].el.style.top = `${y}px`;
    });

    container.style.height = `${height}px`;
    items.forEach(({ el }) => {
      el.style.opacity = "1";
    });
  }

  requestAnimationFrame(scatter);

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const containerWidth = container.clientWidth;
      const containerHeight = container.clientHeight;
      items.forEach(({ el, width, height }) => {
        const maxX = Math.max(containerWidth - width, 0);
        const maxY = Math.max(containerHeight - height, 0);
        const currentLeft = parseFloat(el.style.left) || 0;
        const currentTop = parseFloat(el.style.top) || 0;
        el.style.left = `${Math.min(currentLeft, maxX)}px`;
        el.style.top = `${Math.min(currentTop, maxY)}px`;
      });
    }, 150);
  });
});
