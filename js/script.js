// Site-wide: deter casual copying of text/images (drag, copy, right-click
// save). This is NOT real protection — it doesn't stop anyone using dev
// tools or view-source, and every asset (including font files) still has
// to reach the browser as a plain download for the page to render at all.
// It only removes the easy, accidental paths (drag-out, Ctrl/Cmd-C,
// right-click > Save As).
document.addEventListener("dragstart", (e) => e.preventDefault());
document.addEventListener("copy", (e) => e.preventDefault());
document.addEventListener("contextmenu", (e) => e.preventDefault());

// Site-wide: the interactive glyph-point editor used on the homepage hero
// (index.html only).

// SVG path data for the homepage hero glyph (hand-drawn "a" letterform)
const originalPathData =
  "M533.01,558.67c0,108.31-106.89,200.95-219.48,200.95-86.94,0-153.92-49.88-153.92-143.94,0-111.16,58.43-148.22,158.19-168.17l215.2-44.18v155.34ZM34.2,179.57l115.44,75.53c51.31-82.66,129.69-116.86,238-116.86,89.79,0,145.37,24.23,145.37,76.96,0,39.9-25.65,69.83-65.56,79.81l-232.3,51.31C89.79,377.67,0,456.05,0,621.37c0,151.07,104.04,266.51,276.48,266.51,109.74,0,185.27-48.46,257.96-129.69h12.83v105.46h142.52V286.46C689.78,89.79,604.27,0,387.65,0,216.63,0,92.64,57.01,34.2,179.57Z";

// Picked once per page load — the hero glyph's fill (render() below reuses
// this instead of re-rolling, since render() runs on every drag frame).
// Pure red, green, or blue only — not a random mix, which tends pastel/muddy.
const heroGlyphRgb = [0, 0, 0];
heroGlyphRgb[Math.floor(Math.random() * 3)] = 255;
const heroGlyphColor = `rgb(${heroGlyphRgb[0]}, ${heroGlyphRgb[1]}, ${heroGlyphRgb[2]})`;

// Canvas setup
const svg = document.getElementById("canvas");
const viewBoxWidth = 689.78;
const viewBoxHeight = 887.88;

function setupCanvas() {
  const canvasWidth = window.innerWidth;
  const canvasHeight = window.innerHeight;

  svg.setAttribute("width", canvasWidth);
  svg.setAttribute("height", canvasHeight);
  svg.setAttribute("viewBox", `0 0 ${viewBoxWidth} ${viewBoxHeight}`);
}

if (svg) {
  setupCanvas();
}
window.addEventListener("resize", () => {
  if (!svg) return;
  setupCanvas();
  applyTransformations();
  if (window.innerWidth <= 768) {
    startMobileAnimation();
  } else {
    if (mobileAnimRAF) {
      cancelAnimationFrame(mobileAnimRAF);
      mobileAnimRAF = null;
    }
    render();
  }
});

// Parse SVG path to extract points
function parsePath(d) {
  const paths = [];
  let currentPath = [];
  let currentX = 0,
    currentY = 0;
  let startX = 0,
    startY = 0;

  const commands = d.match(/[MLCQSTAZHVmlcqstavhz][^MLCQSTAZHVmlcqstavhz]*/gi) || [];

  for (const cmd of commands) {
    const type = cmd[0];
    const args = cmd
      .slice(1)
      .trim()
      .replace(/(\d)-/g, "$1 -")
      .split(/[\s,]+/)
      .filter((s) => s)
      .map(Number);

    switch (type) {
      case "M":
        if (currentPath.length > 0) {
          paths.push(currentPath);
        }
        currentPath = [];
        currentX = args[0];
        currentY = args[1];
        startX = currentX;
        startY = currentY;
        currentPath.push({ x: currentX, y: currentY, type: "oncurve", isStart: true });
        break;

      case "L":
        currentX = args[0];
        currentY = args[1];
        currentPath.push({ x: currentX, y: currentY, type: "oncurve" });
        break;

      case "l":
        currentX += args[0];
        currentY += args[1];
        currentPath.push({ x: currentX, y: currentY, type: "oncurve" });
        break;

      case "H":
        currentX = args[0];
        currentPath.push({ x: currentX, y: currentY, type: "oncurve" });
        break;

      case "h":
        currentX += args[0];
        currentPath.push({ x: currentX, y: currentY, type: "oncurve" });
        break;

      case "V":
        currentY = args[0];
        currentPath.push({ x: currentX, y: currentY, type: "oncurve" });
        break;

      case "v":
        currentY += args[0];
        currentPath.push({ x: currentX, y: currentY, type: "oncurve" });
        break;

      case "C":
        for (let i = 0; i < args.length; i += 6) {
          currentPath.push({ x: args[i], y: args[i + 1], type: "offcurve" });
          currentPath.push({ x: args[i + 2], y: args[i + 3], type: "offcurve" });
          currentX = args[i + 4];
          currentY = args[i + 5];
          currentPath.push({ x: currentX, y: currentY, type: "oncurve" });
        }
        break;

      case "c":
        for (let i = 0; i < args.length; i += 6) {
          currentPath.push({
            x: currentX + args[i],
            y: currentY + args[i + 1],
            type: "offcurve",
          });
          currentPath.push({
            x: currentX + args[i + 2],
            y: currentY + args[i + 3],
            type: "offcurve",
          });
          currentX += args[i + 4];
          currentY += args[i + 5];
          currentPath.push({ x: currentX, y: currentY, type: "oncurve" });
        }
        break;

      case "Z":
      case "z":
        // Remove duplicate end point when it coincides with the start (closed path)
        if (currentPath.length > 1) {
          const last = currentPath[currentPath.length - 1];
          const first = currentPath[0];
          if (Math.abs(last.x - first.x) < 1.0 && Math.abs(last.y - first.y) < 1.0) {
            currentPath.pop();
          }
        }
        currentX = startX;
        currentY = startY;
        break;
    }
  }

  if (currentPath.length > 0) {
    paths.push(currentPath);
  }

  return paths;
}

// Build path string from points
function buildPath(paths) {
  let d = "";

  for (const path of paths) {
    if (path.length === 0) continue;

    let i = 0;
    d += `M${path[i].x.toFixed(2)},${path[i].y.toFixed(2)}`;
    i++;

    while (i < path.length) {
      const pt = path[i];

      if (pt.type === "oncurve") {
        d += `L${pt.x.toFixed(2)},${pt.y.toFixed(2)}`;
        i++;
      } else if (pt.type === "offcurve") {
        if (
          i + 2 <= path.length &&
          path[i + 1] &&
          path[i + 1].type === "offcurve" &&
          path[i + 2] &&
          path[i + 2].type === "oncurve"
        ) {
          d += `C${path[i].x.toFixed(2)},${path[i].y.toFixed(2)},${path[i + 1].x.toFixed(
            2,
          )},${path[i + 1].y.toFixed(2)},${path[i + 2].x.toFixed(2)},${path[i + 2].y.toFixed(2)}`;
          i += 3;
        } else if (path[i + 1] && path[i + 1].type === "offcurve" && i + 2 >= path.length) {
          // Trailing offcurve pair — close back to start point
          d += `C${path[i].x.toFixed(2)},${path[i].y.toFixed(2)},${path[i + 1].x.toFixed(2)},${path[i + 1].y.toFixed(2)},${path[0].x.toFixed(2)},${path[0].y.toFixed(2)}`;
          i += 2;
        } else {
          i++;
        }
      } else {
        i++;
      }
    }

    d += "Z";
  }

  return d;
}

// State
const originalPaths = parsePath(originalPathData);
let paths = null;
let homePaths = null;
let mobileAnimRAF = null;

function applyTransformations() {
  // Deep copy of original paths
  paths = JSON.parse(JSON.stringify(originalPaths));

  // Scale based on screen size
  const centerX = viewBoxWidth / 2;
  const centerY = viewBoxHeight / 2;
  let scale = 0.95;

  // Mobile scaling (390px and below)
  if (window.innerWidth <= 390) {
    scale *= 0.9;
  }

  for (const path of paths) {
    for (const pt of path) {
      pt.x = (pt.x - centerX) * scale + centerX;
      pt.y = (pt.y - centerY) * scale + centerY;
    }
  }

  // Shift right on desktop only
  if (window.innerWidth > 768) {
    for (const path of paths) {
      for (const pt of path) {
        pt.x -= 20;
      }
    }
  }

  homePaths = JSON.parse(JSON.stringify(paths));
}

applyTransformations();

let selectedPoint = null;
let isDragging = false;

function getSVGCoords(e) {
  const pt = svg.createSVGPoint();
  pt.x = e.clientX;
  pt.y = e.clientY;
  const svgPt = pt.matrixTransform(svg.getScreenCTM().inverse());
  return { x: svgPt.x, y: svgPt.y };
}

function movePoint(pathIdx, pointIdx, newX, newY) {
  const pt = paths[pathIdx][pointIdx];
  const deltaX = newX - pt.x;
  const deltaY = newY - pt.y;

  pt.x = newX;
  pt.y = newY;

  // If this is an oncurve point, move connected offcurve points
  if (pt.type === "oncurve") {
    const path = paths[pathIdx];

    // Move previous offcurve point(s)
    if (pointIdx > 0 && path[pointIdx - 1].type === "offcurve") {
      path[pointIdx - 1].x += deltaX;
      path[pointIdx - 1].y += deltaY;

      // Check second previous point for cubic curves
      if (pointIdx > 1 && path[pointIdx - 2].type === "offcurve") {
        path[pointIdx - 2].x += deltaX;
        path[pointIdx - 2].y += deltaY;
      }
    }

    // Move next offcurve point(s)
    if (pointIdx < path.length - 1 && path[pointIdx + 1].type === "offcurve") {
      path[pointIdx + 1].x += deltaX;
      path[pointIdx + 1].y += deltaY;

      // Check second next point for cubic curves
      if (pointIdx < path.length - 2 && path[pointIdx + 2].type === "offcurve") {
        path[pointIdx + 2].x += deltaX;
        path[pointIdx + 2].y += deltaY;
      }
    }
  }
}

function render() {
  svg.innerHTML = "";

  // Draw filled glyph
  const glyphPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
  const pathData = buildPath(paths);
  glyphPath.setAttribute("d", pathData);
  glyphPath.setAttribute("class", "hero__glyph-fill");
  glyphPath.setAttribute("fill", heroGlyphColor);
  svg.appendChild(glyphPath);

  // Draw handle lines first (so they appear behind points)
  for (let pathIdx = 0; pathIdx < paths.length; pathIdx++) {
    const path = paths[pathIdx];

    for (let i = 0; i < path.length; i++) {
      const pt = path[i];

      if (pt.type === "offcurve") {
        // Find the oncurve point before this offcurve
        let prevOncurveIdx = -1;
        for (let j = i - 1; j >= 0; j--) {
          if (path[j].type === "oncurve") {
            prevOncurveIdx = j;
            break;
          }
        }

        // Find the oncurve point after this offcurve
        let nextOncurveIdx = -1;
        for (let j = i + 1; j < path.length; j++) {
          if (path[j].type === "oncurve") {
            nextOncurveIdx = j;
            break;
          }
        }

        // Draw line from previous oncurve to this offcurve (if this is first offcurve in segment)
        if (prevOncurveIdx >= 0 && i === prevOncurveIdx + 1) {
          const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
          line.setAttribute("x1", path[prevOncurveIdx].x);
          line.setAttribute("y1", path[prevOncurveIdx].y);
          line.setAttribute("x2", pt.x);
          line.setAttribute("y2", pt.y);
          line.setAttribute("class", "hero__handle-line");
          svg.appendChild(line);
        }

        // Draw line from this offcurve to next oncurve (if this is last offcurve in segment)
        if (
          nextOncurveIdx >= 0 &&
          (nextOncurveIdx === i + 1 || (path[i + 1] && path[i + 1].type === "oncurve"))
        ) {
          const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
          line.setAttribute("x1", pt.x);
          line.setAttribute("y1", pt.y);
          line.setAttribute("x2", path[nextOncurveIdx].x);
          line.setAttribute("y2", path[nextOncurveIdx].y);
          line.setAttribute("class", "hero__handle-line");
          svg.appendChild(line);
        }
      }
    }
  }

  // Draw points
  for (let pathIdx = 0; pathIdx < paths.length; pathIdx++) {
    const path = paths[pathIdx];

    for (let i = 0; i < path.length; i++) {
      const pt = path[i];
      const isSelected =
        selectedPoint && selectedPoint.pathIdx === pathIdx && selectedPoint.pointIdx === i;

      const isMobile = window.innerWidth <= 768;

      if (pt.type === "oncurve") {
        const size = isMobile ? 11 : 9;
        const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        rect.setAttribute("x", pt.x - size / 2);
        rect.setAttribute("y", pt.y - size / 2);
        rect.setAttribute("width", size);
        rect.setAttribute("height", size);
        rect.setAttribute("class", "hero__point--oncurve" + (isSelected ? " hero__point--selected" : ""));
        rect.setAttribute("data-path", pathIdx);
        rect.setAttribute("data-point", i);
        svg.appendChild(rect);
      } else {
        const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        circle.setAttribute("cx", pt.x);
        circle.setAttribute("cy", pt.y);
        circle.setAttribute("r", isMobile ? 7 : 5);
        circle.setAttribute("class", "hero__point--offcurve" + (isSelected ? " hero__point--selected" : ""));
        circle.setAttribute("data-path", pathIdx);
        circle.setAttribute("data-point", i);
        svg.appendChild(circle);
      }
    }
  }
}

const activeSpringPoints = new Map();
let multiSpringRAF = null;
const SPRING_STIFFNESS = 0.01;
const SPRING_DAMPING = 0.1;

function getAffected(pathIdx, pointIdx) {
  const path = paths[pathIdx];
  const affected = [pointIdx];
  if (path[pointIdx].type === "oncurve") {
    if (pointIdx > 0 && path[pointIdx - 1].type === "offcurve") {
      affected.push(pointIdx - 1);
      if (pointIdx > 1 && path[pointIdx - 2].type === "offcurve") affected.push(pointIdx - 2);
    }
    if (pointIdx < path.length - 1 && path[pointIdx + 1].type === "offcurve") {
      affected.push(pointIdx + 1);
      if (pointIdx < path.length - 2 && path[pointIdx + 2].type === "offcurve")
        affected.push(pointIdx + 2);
    }
  }
  return affected;
}

function addSpringBack(pathIdx, pointIdx) {
  const key = `${pathIdx}-${pointIdx}`;
  const homePath = homePaths[pathIdx];
  const pt = paths[pathIdx][pointIdx];
  activeSpringPoints.set(key, {
    pathIdx,
    affected: getAffected(pathIdx, pointIdx),
    offsetX: pt.x - homePath[pointIdx].x,
    offsetY: pt.y - homePath[pointIdx].y,
    vx: 0,
    vy: 0,
  });
  if (!multiSpringRAF) runMultiSpring();
}

function runMultiSpring() {
  function tick() {
    if (activeSpringPoints.size === 0) {
      multiSpringRAF = null;
      return;
    }

    for (const [key, s] of activeSpringPoints) {
      const path = paths[s.pathIdx];
      const homePath = homePaths[s.pathIdx];

      s.vx = (s.vx - s.offsetX * SPRING_STIFFNESS) * SPRING_DAMPING;
      s.vy = (s.vy - s.offsetY * SPRING_STIFFNESS) * SPRING_DAMPING;
      s.offsetX += s.vx;
      s.offsetY += s.vy;

      for (const idx of s.affected) {
        path[idx].x = homePath[idx].x + s.offsetX;
        path[idx].y = homePath[idx].y + s.offsetY;
      }

      if (
        Math.abs(s.offsetX) < 0.4 &&
        Math.abs(s.offsetY) < 0.4 &&
        Math.abs(s.vx) < 0.15 &&
        Math.abs(s.vy) < 0.15
      ) {
        for (const idx of s.affected) {
          path[idx].x = homePath[idx].x;
          path[idx].y = homePath[idx].y;
        }
        activeSpringPoints.delete(key);
      }
    }

    render();
    multiSpringRAF = requestAnimationFrame(tick);
  }
  multiSpringRAF = requestAnimationFrame(tick);
}

// Mouse events
if (svg) {
  svg.addEventListener("mousedown", (e) => {
    const target = e.target;

    if (target.hasAttribute("data-path")) {
      const pathIdx = parseInt(target.getAttribute("data-path"));
      const pointIdx = parseInt(target.getAttribute("data-point"));
      // Remove this point's spring so drag takes full control
      activeSpringPoints.delete(`${pathIdx}-${pointIdx}`);

      selectedPoint = { pathIdx, pointIdx };
      isDragging = true;
      render();
      e.preventDefault();
    } else {
      selectedPoint = null;
      render();
    }
  });

  svg.addEventListener("mousemove", (e) => {
    const coords = getSVGCoords(e);

    if (isDragging && selectedPoint) {
      movePoint(selectedPoint.pathIdx, selectedPoint.pointIdx, coords.x, coords.y);
      render();
    }
  });

  svg.addEventListener("mouseup", () => {
    if (isDragging && selectedPoint) {
      addSpringBack(selectedPoint.pathIdx, selectedPoint.pointIdx);
    }
    isDragging = false;
  });

  svg.addEventListener("mouseleave", () => {
    if (isDragging && selectedPoint) {
      addSpringBack(selectedPoint.pathIdx, selectedPoint.pointIdx);
    }
    isDragging = false;
  });

  // Touch events for mobile
  svg.addEventListener(
    "touchstart",
    (e) => {
      if (mobileAnimRAF) return;
      const touch = e.touches[0];
      const target = document.elementFromPoint(touch.clientX, touch.clientY);

      if (target && target.hasAttribute("data-path")) {
        const pathIdx = parseInt(target.getAttribute("data-path"));
        const pointIdx = parseInt(target.getAttribute("data-point"));
        activeSpringPoints.delete(`${pathIdx}-${pointIdx}`);

        selectedPoint = { pathIdx, pointIdx };
        isDragging = true;
        render();
        e.preventDefault();
      }
    },
    { passive: false },
  );

  svg.addEventListener(
    "touchmove",
    (e) => {
      if (mobileAnimRAF) return;
      const touch = e.touches[0];
      const coords = getSVGCoords(touch);

      if (isDragging && selectedPoint) {
        movePoint(selectedPoint.pathIdx, selectedPoint.pointIdx, coords.x, coords.y);
        render();
        e.preventDefault();
      }
    },
    { passive: false },
  );

  svg.addEventListener("touchend", () => {
    if (isDragging && selectedPoint) {
      addSpringBack(selectedPoint.pathIdx, selectedPoint.pointIdx);
    }
    isDragging = false;
  });
}

function generateRandomTargets() {
  const spread = 180;
  return homePaths.map((path) =>
    path.map((pt) => ({
      ...pt,
      x: pt.x + (Math.random() - 0.5) * spread * 2,
      y: pt.y + (Math.random() - 0.5) * spread * 2,
    })),
  );
}

// Desktop first load: start the glyph's anchors scattered, then let every
// oncurve point spring back home exactly as it would after a mouse drag is
// released — same addSpringBack/runMultiSpring machinery, same speed,
// just kicked off automatically instead of by a mouseup.
function settleHomeFromScatter() {
  paths = generateRandomTargets();
  render();

  for (let pathIdx = 0; pathIdx < paths.length; pathIdx++) {
    for (let pointIdx = 0; pointIdx < paths[pathIdx].length; pointIdx++) {
      if (paths[pathIdx][pointIdx].type === "oncurve") {
        addSpringBack(pathIdx, pointIdx);
      }
    }
  }
}

function startMobileAnimation(startScattered = false) {
  if (mobileAnimRAF) cancelAnimationFrame(mobileAnimRAF);

  let animState;
  let targets;

  if (startScattered) {
    // First load only: begin already scattered and settle home first,
    // rather than drifting away from home as every later cycle does.
    paths = generateRandomTargets();
    animState = "to-home";
    targets = JSON.parse(JSON.stringify(homePaths));
  } else {
    paths = JSON.parse(JSON.stringify(homePaths));
    animState = "to-random";
    targets = generateRandomTargets();
  }

  let vels = paths.map((path) => path.map(() => ({ x: 0, y: 0 })));

  const stiffness = 0.5;
  const damping = 0.15;

  function tick() {
    let settled = true;

    for (let pi = 0; pi < paths.length; pi++) {
      for (let i = 0; i < paths[pi].length; i++) {
        const pt = paths[pi][i];
        const tgt = targets[pi][i];
        const v = vels[pi][i];

        const dx = pt.x - tgt.x;
        const dy = pt.y - tgt.y;

        v.x = (v.x - dx * stiffness) * damping;
        v.y = (v.y - dy * stiffness) * damping;

        pt.x += v.x;
        pt.y += v.y;

        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5 || Math.abs(v.x) > 0.1 || Math.abs(v.y) > 0.1)
          settled = false;
      }
    }

    render();

    if (settled) {
      vels = paths.map((path) => path.map(() => ({ x: 0, y: 0 })));
      if (animState === "to-random") {
        animState = "to-home";
        targets = JSON.parse(JSON.stringify(homePaths));
      } else {
        animState = "to-random";
        targets = generateRandomTargets();
      }
    }

    mobileAnimRAF = requestAnimationFrame(tick);
  }

  mobileAnimRAF = requestAnimationFrame(tick);
}

// Initial render: on first visit the glyph's anchors start scattered and
// spring into place, rather than appearing already home.
if (svg) {
  if (window.innerWidth <= 768) {
    startMobileAnimation(true);
  } else {
    settleHomeFromScatter();
  }
}

// About panel: clicking "About" reveals the intro/links aside inline,
// replacing .header it was clicked from (.header__contact goes with it
// since it's nested inside). Delegated on document because the header
// (including #about-toggle) is injected asynchronously by include-header.js
// and may not exist yet when this script runs.
document.addEventListener("click", (e) => {
  const aboutToggle = e.target.closest("#about-toggle");
  if (!aboutToggle) return;
  const aboutPanel = document.getElementById("header__about");
  const siteHeader = document.querySelector(".header");
  if (!aboutPanel || !siteHeader) return;
  e.preventDefault();
  const opening = aboutPanel.hidden;
  aboutPanel.hidden = !opening;
  // Keep .header in the grid flow (so its row height doesn't collapse and
  // shift .content) — just hide it visually behind the absolutely
  // positioned .header__about panel.
  siteHeader.style.visibility = opening ? "hidden" : "";

  // On mobile, .header__about is tall enough to overlap .content — push
  // .content down by the panel's actual height while it's open. Desktop
  // keeps the panel as a non-shifting overlay, so this only applies ≤768px.
  const content = document.querySelector(".content");
  if (content) {
    if (opening && window.innerWidth <= 768) {
      const baseTop = content.getBoundingClientRect().top - aboutPanel.getBoundingClientRect().top;
      content.style.marginTop = `${aboutPanel.offsetHeight + baseTop}px`;
    } else {
      content.style.marginTop = "";
    }
  }
});

// Typefaces index: hovering a .type-grid__card reveals that typeface's blurb
// under the site name/tagline, in #header__type-preview (see header.html).
// Delegated on document since the header is injected asynchronously, and
// mouseover/mouseout (unlike mouseenter/mouseleave) bubble, so closest()
// can match a card from anywhere inside it.
document.addEventListener("mouseover", (e) => {
  const card = e.target.closest(".type-grid__card");
  if (!card || !card.dataset.preview) return;
  const preview = document.getElementById("header__type-preview");
  if (!preview) return;
  preview.textContent = card.dataset.preview;
  preview.hidden = false;
});

document.addEventListener("mouseout", (e) => {
  const card = e.target.closest(".type-grid__card");
  if (!card || card.contains(e.relatedTarget)) return;
  const preview = document.getElementById("header__type-preview");
  if (preview) preview.hidden = true;
});

// Websites index (websites.html only): shuffle .projects__item order on
// every page load — same grid/sizing as before, just a different card in
// each spot each time. Runs synchronously (script.js is loaded at the end
// of body, after the list already exists) so the reorder happens before
// first paint, ahead of the nth-child stagger reveal animation.
{
  const projectsList = document.querySelector(".projects__list");
  if (projectsList) {
    const items = Array.from(projectsList.querySelectorAll(".projects__item"));
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    items.forEach((item) => projectsList.appendChild(item));
  }
}

// Graphics index (graphics.html only): hovering/focusing a .graphics-grid__item
// shows its image(s) full-size in #graphics-preview, centered over the page —
// one image via data-img, several via data-images="a.jpg,b.jpg,c.jpg".
// Clicking the item (or the preview image itself) steps to the next image
// in sequence — 1-1, 1-2, 2-1, 2-2, ... — spilling into the next item once
// the current one's images run out, and wrapping back to the first item
// after the last. Clicking a *different* item jumps straight to its first
// image instead of waiting for the sequence to reach it. A click also
// "pins" the preview open, so it no longer closes when the mouse leaves —
// hover alone no longer changes or hides it once pinned; only another
// click (on a grid item or the image) does.
// Delegated on document for the same reason as the typefaces preview above —
// mouseover/mouseout bubble, so closest() matches a button from anywhere
// inside it; focusin/focusout cover keyboard and touch (no real hover there).
function graphicsImages(button) {
  if (button.dataset.images) return button.dataset.images.split(",").map((s) => s.trim());
  if (button.dataset.img) return [button.dataset.img];
  return [];
}

const graphicsItems = Array.from(document.querySelectorAll(".graphics-grid__item"));
let graphicsItemIndex = -1;
let graphicsImgIndex = 0;
let graphicsPinned = false;

// "1/3"-style counter on every item (single-image items just show "1/1"),
// kept in sync with whichever image is currently showing.
function updateSlideNum(button, index, total) {
  let el = button.querySelector(".graphics-grid__slide-num");
  if (!el) {
    el = document.createElement("span");
    el.className = "graphics-grid__slide-num";
    button.appendChild(el);
  }
  el.textContent = `${index + 1}/${total}`;
}

graphicsItems.forEach((button) => updateSlideNum(button, 0, graphicsImages(button).length));

function renderGraphicsPreview() {
  const button = graphicsItems[graphicsItemIndex];
  const images = button && graphicsImages(button);
  if (!button || !images || !images.length) return;
  const preview = document.getElementById("graphics-preview");
  const img = document.getElementById("graphics-preview__img");
  if (!preview || !img) return;
  img.src = images[graphicsImgIndex];
  img.alt = button.querySelector(".graphics-grid__title")?.textContent || "";
  preview.classList.add("active");
  updateSlideNum(button, graphicsImgIndex, images.length);
}

function hideGraphicsPreview() {
  const preview = document.getElementById("graphics-preview");
  if (preview) preview.classList.remove("active");
}

function showGraphicsItem(button) {
  graphicsItemIndex = graphicsItems.indexOf(button);
  graphicsImgIndex = 0;
  renderGraphicsPreview();
}

document.addEventListener("mouseover", (e) => {
  if (graphicsPinned) return;
  const button = e.target.closest(".graphics-grid__item");
  if (button) showGraphicsItem(button);
});

document.addEventListener("mouseout", (e) => {
  if (graphicsPinned) return;
  const button = e.target.closest(".graphics-grid__item");
  if (!button || button.contains(e.relatedTarget)) return;
  hideGraphicsPreview();
});

document.addEventListener("focusin", (e) => {
  if (graphicsPinned) return;
  const button = e.target.closest(".graphics-grid__item");
  if (button) showGraphicsItem(button);
});

document.addEventListener("focusout", (e) => {
  if (graphicsPinned) return;
  const button = e.target.closest(".graphics-grid__item");
  if (!button || button.contains(e.relatedTarget)) return;
  hideGraphicsPreview();
});

document.addEventListener("click", (e) => {
  const button = e.target.closest(".graphics-grid__item");
  const onPreviewImg = e.target.closest("#graphics-preview__img");
  if (!button && !onPreviewImg) {
    // Click anywhere else closes a pinned preview.
    if (graphicsPinned) {
      graphicsPinned = false;
      hideGraphicsPreview();
    }
    return;
  }
  if (graphicsItems.length === 0) return;

  graphicsPinned = true;

  if (button && graphicsItems.indexOf(button) !== graphicsItemIndex) {
    // A different item than the one currently shown: switch to it.
    showGraphicsItem(button);
    return;
  }

  // Same item again, or the preview image itself: step to the next image
  // (1-1, 1-2, 2-1, ...) — past an item's last image, move on to the next
  // item's first, wrapping back to the very first item after the last one.
  const images = graphicsImages(graphicsItems[graphicsItemIndex]);
  graphicsImgIndex += 1;
  if (graphicsImgIndex >= images.length) {
    graphicsItemIndex = (graphicsItemIndex + 1) % graphicsItems.length;
    graphicsImgIndex = 0;
  }
  renderGraphicsPreview();
});

// Idle easter egg (every page except the homepage hero): after 3 minutes
// with no click/scroll/keyboard/pointer activity, tint the screen red,
// green, or blue, fading in from 0% to 95% opacity over a random 1-10s,
// and drop a giant lowercase "a" — in a random one of the 6 typefaces —
// centered on top in plain white.
//
// The "a" is one of 6 pre-extracted SVGs (asset/idle-a/<name>.svg, built
// from each font's real glyph outline via fontTools — see git history for
// the extraction script), not a live text node measured at runtime: every
// typeface's "a" sits differently within its own em box, and a previous
// getBBox()-based approach meant to compensate for that was fighting
// display:none timing. A plain <img> sized by CSS (height: 100vh) has
// none of that — each file's viewBox is already cropped tight to its own
// glyph ink, so a flat CSS height means every one fills the same height
// with no measurement step at all.
if (!document.body.classList.contains("home")) {
  const IDLE_MS_DESKTOP = 2 * 60 * 1000;
  const IDLE_MS_MOBILE = 30 * 1000;
  const IDLE_NAMES = ["terra", "actosk", "espinosa", "marelle", "eriksson", "sinfonie"];
  let idleTimer = null;
  let idleOverlay = null;
  let idleLetterImg = null;

  function showIdleOverlay() {
    if (!idleOverlay) {
      idleOverlay = document.createElement("div");
      idleOverlay.id = "idle-overlay";
      idleLetterImg = document.createElement("img");
      idleLetterImg.id = "idle-overlay__letter";
      idleLetterImg.alt = "";
      idleOverlay.appendChild(idleLetterImg);
      document.body.appendChild(idleOverlay);
    }

    const channel = Math.floor(Math.random() * 3); // 0 red, 1 green, 2 blue
    const rgb = [0, 0, 0];
    rgb[channel] = 255;
    const fadeInSeconds = 1 + Math.random() * 9; // 1-10s
    const name = IDLE_NAMES[Math.floor(Math.random() * IDLE_NAMES.length)];

    idleLetterImg.src = `/asset/idle-a/${name}.svg`;

    idleOverlay.style.background = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
    idleOverlay.style.transitionDuration = "0s";
    idleOverlay.style.opacity = "0";
    idleOverlay.classList.add("active");

    // Force the 0s/opacity:0 state to commit before switching to the real
    // fade duration — otherwise the opacity:0.95 below would just replace
    // it with no transition to animate through.
    void idleOverlay.offsetWidth;

    idleOverlay.style.transitionDuration = `${fadeInSeconds}s`;
    idleOverlay.style.opacity = "0.95";
  }

  function hideIdleOverlay() {
    if (!idleOverlay) return;
    idleOverlay.style.transitionDuration = "0s";
    idleOverlay.style.opacity = "0";
    idleOverlay.classList.remove("active");
  }

  function resetIdleTimer() {
    hideIdleOverlay();
    clearTimeout(idleTimer);
    const idleMs = window.innerWidth <= 768 ? IDLE_MS_MOBILE : IDLE_MS_DESKTOP;
    idleTimer = setTimeout(showIdleOverlay, idleMs);
  }

  ["click", "scroll", "mousemove", "keydown", "touchstart", "wheel"].forEach((evt) => {
    document.addEventListener(evt, resetIdleTimer, { passive: true });
  });

  resetIdleTimer();
}
