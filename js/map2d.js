// Interactive pan-and-zoom 2D SVG map of individual Seattle permitting sites
// Shares verified SDCI permit coordinates, 2026 One Seattle Plan centers, parks, roads, and Link Light Rail.
import {
  DENSITY_ZONES,
  LINK_1_LINE,
  LINK_2_LINE,
  SEATTLE_ROADS,
  SEATTLE_PARKS,
  SEATTLE_GEO_POLYGONS,
  fmtNum
} from "./seattle-3d-data.js";

const BOUNDS = {
  minLat: 47.482,
  maxLat: 47.768,
  minLng: -122.444,
  maxLng: -122.218
};

const BASE_W = 800;
const BASE_H = 1020;

const STAGE_COLOR = {
  issued: "#1b4d3e",
  review: "#c46c19",
  ready: "#234e70"
};

const NEIGHBORHOOD_LABELS = [
  { name: "Northgate", lat: 47.711, lng: -122.326 },
  { name: "NE 130th", lat: 47.727, lng: -122.322 },
  { name: "Lake City", lat: 47.721, lng: -122.290 },
  { name: "Bitter Lake", lat: 47.727, lng: -122.352 },
  { name: "Ballard", lat: 47.674, lng: -122.385 },
  { name: "Green Lake", lat: 47.680, lng: -122.334 },
  { name: "Roosevelt", lat: 47.679, lng: -122.314 },
  { name: "U-District", lat: 47.661, lng: -122.313 },
  { name: "Fremont", lat: 47.654, lng: -122.352 },
  { name: "Queen Anne", lat: 47.637, lng: -122.357 },
  { name: "SLU", lat: 47.624, lng: -122.337 },
  { name: "Capitol Hill", lat: 47.622, lng: -122.315 },
  { name: "Downtown", lat: 47.608, lng: -122.336 },
  { name: "Central Dist.", lat: 47.606, lng: -122.301 },
  { name: "Mt Baker", lat: 47.579, lng: -122.299 },
  { name: "Beacon Hill", lat: 47.567, lng: -122.313 },
  { name: "West Seattle", lat: 47.561, lng: -122.386 },
  { name: "Rainier Valley", lat: 47.542, lng: -122.281 }
];

const WATER_LABELS = [
  { name: "Puget Sound", lat: 47.608, lng: -122.416 },
  { name: "Elliott Bay", lat: 47.601, lng: -122.368 },
  { name: "Lake Washington", lat: 47.632, lng: -122.244 }
];

export function project2D(lat, lng) {
  const x = ((lng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng)) * BASE_W;
  const y = ((BOUNDS.maxLat - lat) / (BOUNDS.maxLat - BOUNDS.minLat)) * BASE_H;
  return [Number(x.toFixed(1)), Number(y.toFixed(1))];
}

function polyPath(coords) {
  return (
    coords
      .map(([lat, lng], i) => {
        const [x, y] = project2D(lat, lng);
        return `${i === 0 ? "M" : "L"}${x},${y}`;
      })
      .join(" ") + " Z"
  );
}

function linePath(coords) {
  return coords
    .map(([lat, lng], i) => {
      const [x, y] = project2D(lat, lng);
      return `${i === 0 ? "M" : "L"}${x},${y}`;
    })
    .join(" ");
}

export function createSeattle2DMap({
  container,
  tooltipEl,
  onSelectPermit,
  onSelectZone
}) {
  const state = {
    permits: [],
    mode: "gap",
    stageFilter: "all",
    hb1110: false,
    selectedPermitNum: null,
    selectedZoneId: null,
    // ViewBox pan & zoom state
    vbX: 0,
    vbY: 0,
    vbW: BASE_W,
    vbH: BASE_H
  };

  let svgEl = null;
  let isDragging = false;
  let dragMoved = false;
  let dragStart = null;
  let dragStartVB = null;

  function clampViewBox() {
    state.vbW = Math.max(130, Math.min(BASE_W * 1.15, state.vbW));
    state.vbH = (state.vbW * BASE_H) / BASE_W;
    const minX = -BASE_W * 0.15;
    const maxX = BASE_W * 1.15 - state.vbW;
    const minY = -BASE_H * 0.12;
    const maxY = BASE_H * 1.12 - state.vbH;
    state.vbX = Math.max(minX, Math.min(maxX, state.vbX));
    state.vbY = Math.max(minY, Math.min(maxY, state.vbY));
  }

  function applyViewBox() {
    if (!svgEl) return;
    clampViewBox();
    svgEl.setAttribute(
      "viewBox",
      `${state.vbX.toFixed(1)} ${state.vbY.toFixed(1)} ${state.vbW.toFixed(1)} ${state.vbH.toFixed(1)}`
    );
  }

  function zoomBy(factor, cxRatio = 0.5, cyRatio = 0.5) {
    const newW = Math.max(130, Math.min(BASE_W * 1.15, state.vbW * factor));
    const newH = (newW * BASE_H) / BASE_W;
    state.vbX += (state.vbW - newW) * cxRatio;
    state.vbY += (state.vbH - newH) * cyRatio;
    state.vbW = newW;
    state.vbH = newH;
    applyViewBox();
  }

  function focusLatLng(lat, lng, zoomScale = 2.4) {
    const [px, py] = project2D(lat, lng);
    const newW = Math.max(150, Math.min(BASE_W, BASE_W / zoomScale));
    const newH = (newW * BASE_H) / BASE_W;
    state.vbW = newW;
    state.vbH = newH;
    state.vbX = px - newW / 2;
    state.vbY = py - newH / 2;
    applyViewBox();
  }

  function resetView() {
    state.vbX = 0;
    state.vbY = 0;
    state.vbW = BASE_W;
    state.vbH = BASE_H;
    applyViewBox();
  }

  function render() {
    const filteredPermits = state.permits.filter((p) => {
      if (state.stageFilter !== "all" && p.stage !== state.stageFilter) return false;
      return true;
    });

    // Sort largest first so smaller sites render on top and stay clickable
    const sortedPermits = [...filteredPermits].sort((a, b) => b.units - a.units);

    const landFill = state.hb1110 ? "#f2e1cb" : "#f5efe2";
    const showZones = state.mode === "gap" || state.mode === "zoning";
    const showPermits = state.mode === "gap" || state.mode === "permits";

    const parksSvg = SEATTLE_PARKS.map(
      (park) =>
        `<path d="${polyPath(park.coords)}" fill="#cfe0c6" stroke="#7d9676" stroke-width="0.9" />`
    ).join("");

    const roadsSvg = SEATTLE_ROADS.map(
      (road) =>
        `<path d="${linePath(road.coords)}" fill="none" stroke="#c3b9a8" stroke-width="${Math.max(1.2, road.width * 13).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" />`
    ).join("");

    const link1Coords = LINK_1_LINE.map((s) => [s.lat, s.lng]);
    const link2Coords = LINK_2_LINE.map((s) => [s.lat, s.lng]);
    const linkStationsSvg = [...LINK_1_LINE, ...LINK_2_LINE.slice(1)]
      .map((s) => {
        const [x, y] = project2D(s.lat, s.lng);
        return `<circle cx="${x}" cy="${y}" r="2.6" fill="#faf7f2" stroke="#171614" stroke-width="1" />`;
      })
      .join("");

    const zonesSvg = showZones
      ? DENSITY_ZONES.map((z) => {
          const [x1, y1] = project2D(z.lat + z.heightDegLat / 2, z.lng - z.widthDegLng / 2);
          const [x2, y2] = project2D(z.lat - z.heightDegLat / 2, z.lng + z.widthDegLng / 2);
          const w = Math.max(8, x2 - x1);
          const h = Math.max(8, y2 - y1);
          const isHigh = z.opportunityTier === "high";
          const isActive = z.opportunityTier === "active";
          const fill = isHigh ? "#b23225" : isActive ? "#1b4d3e" : "#234e70";
          const fillOpacity = state.mode === "zoning" ? (isHigh ? 0.28 : 0.2) : isHigh ? 0.17 : 0.12;
          const isSelected = z.id === state.selectedZoneId;
          return `
            <rect
              x="${x1.toFixed(1)}"
              y="${y1.toFixed(1)}"
              width="${w.toFixed(1)}"
              height="${h.toFixed(1)}"
              rx="3"
              fill="${fill}"
              fill-opacity="${fillOpacity}"
              stroke="${isSelected ? "#171614" : fill}"
              stroke-width="${isSelected ? 2.4 : 1.3}"
              stroke-dasharray="${isSelected ? "none" : "4 3"}"
              class="map2d-zone"
              data-zone-id="${z.id}"
              tabindex="0"
              role="button"
              aria-label="${z.name}, ${z.maxHeightFt} foot height cap, ${fmtNum(z.gapUnits)} untapped units"
            />
          `;
        }).join("")
      : "";

    const permitsSvg = showPermits
      ? sortedPermits
          .map((p, idx) => {
            const [x, y] = project2D(p.lat, p.lng);
            const r = Math.max(4.4, Math.min(16.5, 3.2 + Math.sqrt(Math.max(1, p.units)) * 0.45));
            const color = STAGE_COLOR[p.stage] || STAGE_COLOR.review;
            const isSelected = p.permitnum === state.selectedPermitNum;
            return `
              <g class="map2d-site" data-idx="${idx}" tabindex="0" role="button" aria-label="${p.address}, ${fmtNum(p.units)} units, ${p.status}">
                ${
                  isSelected
                    ? `<circle cx="${x}" cy="${y}" r="${(r + 5.5).toFixed(1)}" fill="none" stroke="#b23225" stroke-width="2.6" />`
                    : ""
                }
                <circle
                  cx="${x}"
                  cy="${y}"
                  r="${r.toFixed(1)}"
                  fill="${color}"
                  fill-opacity="${isSelected ? 1 : 0.88}"
                  stroke="${isSelected ? "#171614" : "#faf7f2"}"
                  stroke-width="${isSelected ? 1.8 : 1.15}"
                />
              </g>
            `;
          })
          .join("")
      : "";

    const waterLabelsSvg = WATER_LABELS.map((w) => {
      const [x, y] = project2D(w.lat, w.lng);
      return `<text x="${x}" y="${y}" text-anchor="middle" class="map2d-water-label">${w.name}</text>`;
    }).join("");

    const labelsSvg = NEIGHBORHOOD_LABELS.map((l) => {
      const [x, y] = project2D(l.lat, l.lng);
      return `<text x="${x}" y="${y}" text-anchor="middle" class="map2d-place-label">${l.name}</text>`;
    }).join("");

    container.innerHTML = `
      <div class="map2d-toolbar" role="region" aria-label="2D individual site map controls">
        <div class="map2d-stage-group" role="group" aria-label="Filter 2D sites by stage">
          <button type="button" class="map2d-pill ${state.stageFilter === "all" ? "is-active" : ""}" data-stage="all">All (${fmtNum(state.permits.length)})</button>
          <button type="button" class="map2d-pill ${state.stageFilter === "issued" ? "is-active" : ""}" data-stage="issued">Issued</button>
          <button type="button" class="map2d-pill ${state.stageFilter === "review" ? "is-active" : ""}" data-stage="review">In Review</button>
          <button type="button" class="map2d-pill ${state.stageFilter === "ready" ? "is-active" : ""}" data-stage="ready">Ready</button>
        </div>
        <div class="map2d-zoom-group" role="group" aria-label="2D map zoom">
          <button type="button" class="map2d-icon-btn" id="map2d-zoom-in" aria-label="Zoom in 2D map">+</button>
          <button type="button" class="map2d-icon-btn" id="map2d-zoom-out" aria-label="Zoom out 2D map">-</button>
        </div>
      </div>
      <svg class="map2d-svg" id="map2d-svg" preserveAspectRatio="xMidYMid meet" aria-label="2D map of individual Seattle housing permit sites">
        <rect x="-200" y="-200" width="${BASE_W + 400}" height="${BASE_H + 400}" fill="#b7ced6" />
        <path d="${polyPath(SEATTLE_GEO_POLYGONS.mainland)}" fill="${landFill}" stroke="#708992" stroke-width="1.4" />
        <path d="${polyPath(SEATTLE_GEO_POLYGONS.westSeattle)}" fill="${landFill}" stroke="#708992" stroke-width="1.4" />
        <path d="${polyPath(SEATTLE_GEO_POLYGONS.mercerIsland)}" fill="#ece5d6" stroke="#708992" stroke-width="1.2" />
        <path d="${polyPath(SEATTLE_GEO_POLYGONS.lakeUnion)}" fill="#b7ced6" stroke="#708992" stroke-width="1.1" />
        <path d="${polyPath(SEATTLE_GEO_POLYGONS.greenLake)}" fill="#b7ced6" stroke="#708992" stroke-width="1.0" />
        ${parksSvg}
        ${roadsSvg}
        <path d="${linePath(link1Coords)}" fill="none" stroke="#1b4d3e" stroke-width="2.2" stroke-opacity="0.82" />
        <path d="${linePath(link2Coords)}" fill="none" stroke="#234e70" stroke-width="2.2" stroke-opacity="0.82" />
        ${linkStationsSvg}
        <g>${zonesSvg}</g>
        <g>${permitsSvg}</g>
        ${waterLabelsSvg}
        ${labelsSvg}
      </svg>
    `;

    svgEl = container.querySelector("#map2d-svg");
    applyViewBox();

    // Stage filter buttons
    container.querySelectorAll("[data-stage]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.stageFilter = btn.dataset.stage;
        render();
      });
    });

    // Zoom buttons
    container.querySelector("#map2d-zoom-in").addEventListener("click", () => zoomBy(0.72));
    container.querySelector("#map2d-zoom-out").addEventListener("click", () => zoomBy(1.38));

    // Wheel zoom around pointer
    svgEl.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const rect = svgEl.getBoundingClientRect();
        const cx = (e.clientX - rect.left) / Math.max(1, rect.width);
        const cy = (e.clientY - rect.top) / Math.max(1, rect.height);
        zoomBy(e.deltaY > 0 ? 1.18 : 0.85, cx, cy);
      },
      { passive: false }
    );

    // Drag pan
    svgEl.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      isDragging = true;
      dragMoved = false;
      dragStart = { x: e.clientX, y: e.clientY };
      dragStartVB = { x: state.vbX, y: state.vbY };
      svgEl.classList.add("is-grabbing");
    });

    const onMove = (e) => {
      if (!isDragging || !svgEl) return;
      const dx = e.clientX - dragStart.x;
      const dy = e.clientY - dragStart.y;
      if (Math.hypot(dx, dy) > 4) dragMoved = true;
      const rect = svgEl.getBoundingClientRect();
      const scaleX = state.vbW / Math.max(1, rect.width);
      const scaleY = state.vbH / Math.max(1, rect.height);
      state.vbX = dragStartVB.x - dx * scaleX;
      state.vbY = dragStartVB.y - dy * scaleY;
      applyViewBox();
    };

    const onUp = () => {
      if (!isDragging) return;
      isDragging = false;
      if (svgEl) svgEl.classList.remove("is-grabbing");
    };

    svgEl.addEventListener("pointermove", onMove);
    svgEl.addEventListener("pointerup", onUp);
    svgEl.addEventListener("pointerleave", onUp);

    // Individual site hover & click
    container.querySelectorAll(".map2d-site").forEach((el) => {
      const permit = sortedPermits[Number(el.dataset.idx)];
      el.addEventListener("pointermove", (e) => {
        if (isDragging) return;
        tooltipEl.innerHTML = `<strong>${permit.address}</strong> (${fmtNum(permit.units)} units)<br>${permit.permitnum} · ${permit.status} · Click to inspect`;
        tooltipEl.style.left = `${Math.min(window.innerWidth - 255, e.clientX + 14)}px`;
        tooltipEl.style.top = `${Math.max(60, e.clientY - 12)}px`;
        tooltipEl.hidden = false;
      });
      el.addEventListener("pointerleave", () => {
        tooltipEl.hidden = true;
      });
      const activate = () => {
        if (dragMoved) return;
        state.selectedPermitNum = permit.permitnum;
        state.selectedZoneId = null;
        render();
        if (onSelectPermit) onSelectPermit(permit);
      };
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        activate();
      });
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          activate();
        }
      });
    });

    // Zoning polygon hover & click
    container.querySelectorAll(".map2d-zone").forEach((el) => {
      const zone = DENSITY_ZONES.find((z) => z.id === el.dataset.zoneId);
      if (!zone) return;
      el.addEventListener("pointermove", (e) => {
        if (isDragging) return;
        tooltipEl.innerHTML = `<strong>${zone.name}</strong> (${zone.maxHeightFt} ft cap)<br>+${fmtNum(zone.gapUnits)} room to grow · Click details`;
        tooltipEl.style.left = `${Math.min(window.innerWidth - 255, e.clientX + 14)}px`;
        tooltipEl.style.top = `${Math.max(60, e.clientY - 12)}px`;
        tooltipEl.hidden = false;
      });
      el.addEventListener("pointerleave", () => {
        tooltipEl.hidden = true;
      });
      const activate = () => {
        if (dragMoved) return;
        state.selectedZoneId = zone.id;
        state.selectedPermitNum = null;
        render();
        if (onSelectZone) onSelectZone(zone);
      };
      el.addEventListener("click", activate);
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          activate();
        }
      });
    });
  }

  return {
    setPermits(points) {
      state.permits = points;
      render();
    },
    setMode(mode) {
      state.mode = mode;
      render();
    },
    setHB1110(enabled) {
      state.hb1110 = enabled;
      render();
    },
    selectPermit(permitnum, lat, lng) {
      state.selectedPermitNum = permitnum;
      state.selectedZoneId = null;
      if (typeof lat === "number" && typeof lng === "number") {
        focusLatLng(lat, lng, 3.0);
      }
      render();
    },
    selectZone(zoneId, lat, lng) {
      state.selectedZoneId = zoneId;
      state.selectedPermitNum = null;
      if (typeof lat === "number" && typeof lng === "number") {
        focusLatLng(lat, lng, 2.2);
      }
      render();
    },
    focusLatLng,
    resetView() {
      state.selectedPermitNum = null;
      state.selectedZoneId = null;
      resetView();
      render();
    }
  };
}
