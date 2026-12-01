import * as THREE from 'three';

/**
 * Generates an authoritative, photorealistic procedural satellite & geological
 * topographic texture for the Elgeyo-Marakwet Escarpment 3D Digital Terrain Model.
 * 
 * Texture incorporates:
 * - Western Highland Plateau: Agricultural mosaic, high-altitude rainforest, Iten town layout
 * - Central Escarpment Wall: Exposed sedimentary and basalt rock stratification, vertical cliff striations, talus scree slopes
 * - Winding C51 Iten-Tambach Hairpin Highway: Realistic paved road switchbacks cut into the cliff
 * - Eastern Kerio Valley Floor: Semi-arid acacia savanna, alluvial red soils, Tot mango irrigation groves
 * - Kerio River: Serpentine river corridor with sandbars and lush riparian vegetation
 * - Northern Cherang'any: Deep emerald montane forest canopy
 * - Southern Metkei: Forested ridges and Fluorspar gorge
 * - Topographic Contour Lines: 100m elevation isolines
 * - Geographical settlement and geographic labels
 */
export function generateEscarpmentTexture(options: {
  showContours?: boolean;
  showLabels?: boolean;
  showRoad?: boolean;
  showRiver?: boolean;
} = {}): { texture: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const {
    showContours = true,
    showLabels = true,
    showRoad = true,
    showRiver = true,
  } = options;

  const width = 2048;
  const height = 2048;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Bump map canvas for surface rock roughness
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 1024;
  bumpCanvas.height = 1024;
  const bCtx = bumpCanvas.getContext('2d');

  if (!ctx || !bCtx) {
    const dummy = new THREE.CanvasTexture(canvas);
    return { texture: dummy, bumpMap: dummy };
  }

  // Helper for pseudo-random deterministic noise
  const pseudoNoise = (x: number, y: number, seed: number = 1337): number => {
    const n = Math.sin(x * 12.9898 + y * 78.233 + seed) * 43758.5453;
    return n - Math.floor(n);
  };

  // 1. BASE GEOLOGICAL BIOMES (West to East Gradient)
  // X: 0 (West - Highland Plateau) -> 2048 (East - Kerio Valley Floor)
  // Y: 0 (North - Cherangany) -> 2048 (South - Keiyo South Highlands)

  const imgData = ctx.createImageData(width, height);
  const data = imgData.data;

  const bImgData = bCtx.createImageData(1024, 1024);
  const bData = bImgData.data;

  // Escarpment rim position (X ~ 45% of width, meandering naturally)
  for (let y = 0; y < height; y++) {
    const v = y / height;
    // Escarpment rim meanders naturally along North-South axis
    const rimXNorm = 0.44 + Math.sin(v * 7.5) * 0.035 + Math.cos(v * 16.0) * 0.015;
    const rimX = rimXNorm * width;
    const cliffWidth = width * 0.16; // Cliff face transition zone (~320px)

    // River corridor in the valley (X ~ 74%)
    const riverXNorm = 0.74 + Math.sin(v * 6.0) * 0.05 + Math.cos(v * 14.0) * 0.02;
    const riverX = riverXNorm * width;

    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const u = x / width;

      // Base colors
      let r = 0;
      let g = 0;
      let b = 0;
      let bump = 128;

      if (x < rimX) {
        // ZONE 1: WESTERN HIGHLAND PLATEAU (Iten, Kaptagat, Chepkorio: 2,400m - 2,700m)
        // Lush agricultural patchwork: dark forest greens, fertile red volcanic soil parcels, golden crop fields
        const farmScale = 28;
        const farmCellX = Math.floor(x / farmScale);
        const farmCellY = Math.floor(y / farmScale);
        const farmType = pseudoNoise(farmCellX, farmCellY);

        if (v < 0.28) {
          // Cherangany Northern Montane Rainforest (Deep Emerald)
          r = 22 + Math.floor(pseudoNoise(x * 0.05, y * 0.05) * 14);
          g = 68 + Math.floor(pseudoNoise(x * 0.05, y * 0.05, 2) * 22);
          b = 38 + Math.floor(pseudoNoise(x * 0.05, y * 0.05, 3) * 12);
          bump = 180 + Math.floor(pseudoNoise(x * 0.1, y * 0.1) * 60);
        } else if (farmType < 0.35) {
          // Lush Tea & Maize Field (Vibrant Highland Green)
          r = 38 + Math.floor(farmType * 20);
          g = 95 + Math.floor(farmType * 35);
          b = 45 + Math.floor(farmType * 15);
          bump = 140;
        } else if (farmType < 0.65) {
          // Indigenous Forest Canopy (Deep Forest Green)
          r = 24 + Math.floor(farmType * 18);
          g = 72 + Math.floor(farmType * 25);
          b = 34 + Math.floor(farmType * 12);
          bump = 210;
        } else if (farmType < 0.85) {
          // Ploughed Red Volcanic Loam (Rich Terracotta Red Earth of Iten)
          r = 138 + Math.floor(farmType * 30);
          g = 65 + Math.floor(farmType * 15);
          b = 42 + Math.floor(farmType * 10);
          bump = 110;
        } else {
          // Harvested Golden Highland Wheat / Pasture
          r = 145 + Math.floor(farmType * 25);
          g = 135 + Math.floor(farmType * 20);
          b = 68 + Math.floor(farmType * 15);
          bump = 130;
        }

        // Town cluster around Iten (u ~ 0.40, v ~ 0.42)
        const distIten = Math.hypot(u - 0.40, v - 0.42);
        if (distIten < 0.035) {
          const buildingNoise = pseudoNoise(x * 0.2, y * 0.2);
          if (buildingNoise > 0.45) {
            r = 160; g = 158; b = 155; // Concrete and iron roofing
            bump = 240;
          }
        }

      } else if (x >= rimX && x < rimX + cliffWidth) {
        // ZONE 2: THE GREAT RIFT VALLEY ESCARPMENT WALL (Vertical cliff drops 1,400m!)
        // Exposed geological strata: ochre basalt, ferruginous sandstone, cliff fissures, talus slopes
        const t = (x - rimX) / cliffWidth;
        const strataNoise = Math.sin(t * 32.0 + Math.sin(v * 40.0) * 1.5);
        const verticalFissure = Math.sin(v * 120.0 + pseudoNoise(Math.floor(x / 4), Math.floor(y / 4)) * 3.0);

        if (strataNoise > 0.3) {
          // Rocky Sandstone Ledge (Ochre / Burnt Orange)
          r = 178 + Math.floor(strataNoise * 30);
          g = 112 + Math.floor(strataNoise * 20);
          b = 58 + Math.floor(strataNoise * 15);
          bump = 230;
        } else if (strataNoise < -0.3) {
          // Volcanic Basalt Band (Dark Charcoal Brown)
          r = 92 + Math.floor(Math.abs(strataNoise) * 20);
          g = 68 + Math.floor(Math.abs(strataNoise) * 15);
          b = 52 + Math.floor(Math.abs(strataNoise) * 12);
          bump = 250;
        } else {
          // Weathered Escarpment Scrub & Terracotta Talus
          r = 142 + Math.floor(verticalFissure * 18);
          g = 94 + Math.floor(verticalFissure * 15);
          b = 54 + Math.floor(verticalFissure * 10);
          bump = 190;
        }

        // Green shrub clumps clinging to cliff crevices
        if (pseudoNoise(x * 0.08, y * 0.08) > 0.72) {
          r = 45; g = 85; b = 40;
          bump = 160;
        }

      } else {
        // ZONE 3: KERIO VALLEY BASIN FLOOR (Altitude: 950m - 1,150m)
        // Semi-arid acacia savanna, red alluvium, riverine oasis, Rimoi game reserve
        const distToRiver = Math.abs(x - riverX);
        const savannaNoise = pseudoNoise(x * 0.04, y * 0.04);

        if (distToRiver < 18) {
          // Kerio River Stream (Deep Azure Blue Ribbon)
          r = 28; g = 86; b = 148;
          bump = 40; // Silky smooth water
        } else if (distToRiver < 48) {
          // Riverine Gallery Forest (Lush Evergreen Riparian Trees)
          r = 30 + Math.floor(savannaNoise * 15);
          g = 88 + Math.floor(savannaNoise * 25);
          b = 42 + Math.floor(savannaNoise * 15);
          bump = 180;
        } else if (distToRiver < 90) {
          // River Alluvial Sandbanks & Silt
          r = 172 + Math.floor(savannaNoise * 20);
          g = 148 + Math.floor(savannaNoise * 18);
          b = 104 + Math.floor(savannaNoise * 12);
          bump = 80;
        } else if (v < 0.25) {
          // Northern Valley Irrigation Farms (Tot & Arror Mango Orchards)
          r = 42 + Math.floor(savannaNoise * 20);
          g = 102 + Math.floor(savannaNoise * 30);
          b = 48 + Math.floor(savannaNoise * 15);
          bump = 150;
        } else if (v > 0.40 && v < 0.65 && u > 0.68) {
          // Rimoi National Reserve Savanna (Golden Acacia Scrub & Wildlife Range)
          r = 168 + Math.floor(savannaNoise * 25);
          g = 142 + Math.floor(savannaNoise * 20);
          b = 82 + Math.floor(savannaNoise * 15);
          bump = 120;
        } else {
          // Red-earth Savanna & Acacia Thornveld
          r = 152 + Math.floor(savannaNoise * 22);
          g = 118 + Math.floor(savannaNoise * 18);
          b = 74 + Math.floor(savannaNoise * 12);
          bump = 130;
        }
      }

      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);

  // Fill bump map
  for (let by = 0; by < 1024; by++) {
    for (let bx = 0; bx < 1024; bx++) {
      const srcIdx = (Math.floor(by * 2) * width + Math.floor(bx * 2)) * 4;
      const bIdx = (by * 1024 + bx) * 4;
      const bVal = data[srcIdx]; // use red channel as bump intensity
      bData[bIdx] = bVal;
      bData[bIdx + 1] = bVal;
      bData[bIdx + 2] = bVal;
      bData[bIdx + 3] = 255;
    }
  }
  bCtx.putImageData(bImgData, 0, 0);

  // 2. DRAW THE FAMOUS C51 ITEN-TAMBACH-KABARNET ESCARPMENT HIGHWAY
  if (showRoad) {
    ctx.save();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#22262b'; // Dark asphalt road surface
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();

    // The road starts in Iten (u ~ 0.40, v ~ 0.42), snakes with dramatic hairpin switchbacks down the cliff to Tambach (u ~ 0.52, v ~ 0.47) and crosses the valley floor
    const roadPoints = [
      { x: width * 0.28, y: height * 0.41 },
      { x: width * 0.36, y: height * 0.415 },
      { x: width * 0.41, y: height * 0.42 }, // Iten Viewpoint Rim
      // Hairpin Switchback 1
      { x: width * 0.46, y: height * 0.425 },
      { x: width * 0.44, y: height * 0.435 },
      // Hairpin Switchback 2
      { x: width * 0.48, y: height * 0.442 },
      { x: width * 0.45, y: height * 0.450 },
      // Hairpin Switchback 3 (Kolol Viewpoint)
      { x: width * 0.50, y: height * 0.458 },
      { x: width * 0.47, y: height * 0.465 },
      // Tambach Plateau
      { x: width * 0.53, y: height * 0.470 }, // Tambach Town
      // Descending to Valley Floor
      { x: width * 0.58, y: height * 0.485 },
      { x: width * 0.65, y: height * 0.500 },
      { x: width * 0.74, y: height * 0.510 }, // Kerio River Bridge Crossing
      { x: width * 0.85, y: height * 0.520 },
    ];

    ctx.moveTo(roadPoints[0].x, roadPoints[0].y);
    for (let i = 1; i < roadPoints.length; i++) {
      ctx.lineTo(roadPoints[i].x, roadPoints[i].y);
    }
    ctx.stroke();

    // Road White Centerline
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#ffffff';
    ctx.setLineDash([8, 8]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 3. DRAW TOPOGRAPHIC CONTOUR LINES (Fine 100m Isolines)
  if (showContours) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1.0;

    // Draw contour lines running along the North-South cliff face
    const contourCount = 14;
    for (let c = 0; c < contourCount; c++) {
      const uBase = 0.44 + (c / contourCount) * 0.16;
      ctx.beginPath();
      for (let y = 0; y < height; y += 12) {
        const v = y / height;
        const x = (uBase + Math.sin(v * 7.5 + c) * 0.02) * width;
        if (y === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Latitude & Longitude coordinate grid marks
    ctx.strokeStyle = 'rgba(212, 167, 44, 0.22)'; // Gold county coordinate grid
    ctx.lineWidth = 1.2;
    for (let g = 1; g < 6; g++) {
      const gx = (g / 6) * width;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, height);
      ctx.stroke();

      const gy = (g / 6) * height;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(width, gy);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. EMBEDDED GEOGRAPHIC SETTLEMENT LABELS
  if (showLabels) {
    ctx.save();
    ctx.font = '700 22px "Lato", "Open Sans", "Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const labels = [
      { text: 'ITEN (2,400m ASL)', x: width * 0.38, y: height * 0.40, sub: 'County HQ · Home of Champions', color: '#ffffff', badge: '#14532D' },
      { text: 'TAMBACH (1,960m ASL)', x: width * 0.54, y: height * 0.46, sub: 'Escarpment Historic College', color: '#ffffff', badge: '#14532D' },
      { text: 'KAPSOWAR (2,240m ASL)', x: width * 0.35, y: height * 0.22, sub: 'Marakwet West Civic Centre', color: '#ffffff', badge: '#0F2444' },
      { text: 'TOT (1,020m ASL)', x: width * 0.76, y: height * 0.18, sub: 'Valley Irrigation & Mango Hub', color: '#ffffff', badge: '#854D0E' },
      { text: 'CHEPKORIO (2,580m ASL)', x: width * 0.36, y: height * 0.72, sub: 'Keiyo South High Country', color: '#ffffff', badge: '#14532D' },
      { text: 'RIMOI NATIONAL RESERVE', x: width * 0.78, y: height * 0.56, sub: 'Kerio Valley Elephant Sanctuary', color: '#ffffff', badge: '#78350F' },
      { text: 'KERIO RIVER BASIN', x: width * 0.75, y: height * 0.85, sub: 'Rift Valley Alluvial Floor', color: '#ffffff', badge: '#0369A1' },
      { text: 'CHERANG\'ANY HILLS (3,300m)', x: width * 0.30, y: height * 0.10, sub: 'Water Tower & Indigenous Forest', color: '#ffffff', badge: '#064E3B' },
    ];

    labels.forEach(lbl => {
      // Draw background pill
      const textWidth = ctx.measureText(lbl.text).width;
      const pillW = textWidth + 24;
      const pillH = 34;

      ctx.fillStyle = 'rgba(5, 24, 13, 0.85)';
      ctx.beginPath();
      ctx.roundRect(lbl.x - pillW / 2, lbl.y - pillH / 2, pillW, pillH, 8);
      ctx.fill();

      ctx.strokeStyle = '#D4A72C'; // Gold border
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Label text
      ctx.fillStyle = lbl.color;
      ctx.fillText(lbl.text, lbl.x, lbl.y);
    });

    ctx.restore();
  }

  // Create Three.js textures with anisotropic filtering and sRGB color space
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;

  return { texture, bumpMap };
}
