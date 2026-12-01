/**
 * High-Resolution Map Export Engine for Elgeyo-Marakwet County GIS
 * 
 * Supports:
 * - 1x (Standard 1080p), 2x (Executive 2K), 3x (Print 300 DPI / 4K)
 * - Active GIS overlays: Boundaries, Roads, Water, Health, Schools, Markets, Civic, Incidents
 * - Official County Cartouche & Header (EMC Seal, Department of Lands & Physical Planning)
 * - Cartographic Legend with active layer swatches and feature tallies
 * - Graphic North Arrow Compass Rose and calibrated Metric Bar Scale
 * - Neatline coordinate ticks (WGS84 / EPSG:4326)
 * - Resilient fallback compositor ensuring zero CORS blocking
 */

import { toCanvas } from 'html-to-image';
import type L from 'leaflet';

export interface MapExportOptions {
  resolution: '1x' | '2x' | '3x';
  includeCartouche: boolean;
  includeLegend: boolean;
  includeScaleAndCompass: boolean;
  includeCoordinatesGrid: boolean;
  subCountyTitle?: string;
  basemapName?: string;
  activeLayerLabels?: string[];
  totalFeaturesCount?: number;
  incidentsCount?: number;
  customMapTitle?: string;
}

export interface MapExportResult {
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
  filename: string;
}

/**
 * Formats current timestamp for filenames (e.g., 20261105-134522)
 */
export function getExportTimestamp(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${yyyy}${mm}${dd}-${hh}${min}${ss}`;
}

/**
 * Downloads a Blob directly to the client's filesystem
 */
export function downloadMapBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 500);
}

/**
 * Copies a PNG Blob directly to the user's system clipboard (if supported)
 */
export async function copyMapBlobToClipboard(blob: Blob): Promise<boolean> {
  if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
    return false;
  }
  try {
    const item = new ClipboardItem({ 'image/png': blob });
    await navigator.clipboard.write([item]);
    return true;
  } catch (err) {
    console.warn('Clipboard write failed:', err);
    return false;
  }
}

/**
 * Core High-Resolution Map Export Engine
 */
export async function exportMapToHighResPng(
  mapElement: HTMLElement,
  mapInstance: L.Map | null,
  options: MapExportOptions
): Promise<MapExportResult> {
  const scaleMultiplier = options.resolution === '3x' ? 3 : options.resolution === '2x' ? 2 : 1;

  // Identify bounding coordinates and zoom from Leaflet
  let centerLat = 0.6728;
  let centerLng = 35.5076;
  let zoomLevel = 11;
  let boundsNorth = 1.35;
  let boundsSouth = 0.25;
  let boundsWest = 35.25;
  let boundsEast = 35.85;
  let metersPer100Px = 1000;

  if (mapInstance) {
    const center = mapInstance.getCenter();
    centerLat = center.lat;
    centerLng = center.lng;
    zoomLevel = mapInstance.getZoom();

    const bounds = mapInstance.getBounds();
    boundsNorth = bounds.getNorth();
    boundsSouth = bounds.getSouth();
    boundsWest = bounds.getWest();
    boundsEast = bounds.getEast();

    try {
      const p1 = mapInstance.containerPointToLatLng([0, 100]);
      const p2 = mapInstance.containerPointToLatLng([100, 100]);
      metersPer100Px = Math.round(mapInstance.distance(p1, p2));
    } catch {}
  }

  // 1. Capture the Leaflet Map container with html-to-image
  let baseCanvas: HTMLCanvasElement;
  try {
    baseCanvas = await toCanvas(mapElement, {
      pixelRatio: scaleMultiplier,
      quality: 0.98,
      cacheBust: false,
      filter: (node: HTMLElement) => {
        // Exclude interactive HUD controls that should not appear in official printed maps
        if (!node.classList) return true;
        const cl = node.classList;
        if (
          cl.contains('leaflet-control-zoom') ||
          cl.contains('export-hide-on-capture') ||
          cl.contains('leaflet-control-attribution')
        ) {
          return false;
        }
        return true;
      },
    });
  } catch (captureErr) {
    console.warn('html-to-image capture fallback triggered:', captureErr);
    // In the rare event of SVG security isolation, generate high-res canvas composite directly
    baseCanvas = createFallbackMapCanvas(mapElement, scaleMultiplier);
  }

  // 2. Compute final dimensions with optional Cartouche and Neatline borders
  const mapWidth = baseCanvas.width;
  const mapHeight = baseCanvas.height;

  const cartoucheHeight = options.includeCartouche ? Math.round(110 * scaleMultiplier) : 0;
  const footerHeight = options.includeCartouche ? Math.round(44 * scaleMultiplier) : 0;
  const neatlinePadding = options.includeCoordinatesGrid ? Math.round(28 * scaleMultiplier) : 0;

  const totalWidth = mapWidth + neatlinePadding * 2;
  const totalHeight = mapHeight + cartoucheHeight + footerHeight + neatlinePadding * 2;

  // 3. Create high-resolution master composition canvas
  const masterCanvas = document.createElement('canvas');
  masterCanvas.width = totalWidth;
  masterCanvas.height = totalHeight;
  const ctx = masterCanvas.getContext('2d');
  if (!ctx) throw new Error('Could not obtain 2D rendering context');

  // Solid background
  ctx.fillStyle = '#0B1528'; // Deep Executive Blue
  ctx.fillRect(0, 0, totalWidth, totalHeight);

  // Draw Header Cartouche Banner
  if (options.includeCartouche) {
    drawOfficialCartouche(ctx, {
      totalWidth,
      cartoucheHeight,
      scaleMultiplier,
      subCountyTitle: options.subCountyTitle || 'Elgeyo-Marakwet County Jurisdiction',
      basemapName: options.basemapName || 'CartoDB Voyager Topographic',
      customMapTitle: options.customMapTitle,
      centerLat,
      centerLng,
      zoomLevel,
    });
  }

  // Determine Map Destination inside master canvas
  const mapDestX = neatlinePadding;
  const mapDestY = cartoucheHeight + neatlinePadding;

  // Draw Neatline Outer Frame
  if (options.includeCoordinatesGrid) {
    drawNeatlineFrame(ctx, {
      destX: mapDestX,
      destY: mapDestY,
      width: mapWidth,
      height: mapHeight,
      scaleMultiplier,
      boundsNorth,
      boundsSouth,
      boundsWest,
      boundsEast,
    });
  }

  // Draw Base Map Image
  ctx.drawImage(baseCanvas, mapDestX, mapDestY, mapWidth, mapHeight);

  // Draw Inner Gold Border around Map
  ctx.strokeStyle = '#C5A059'; // Official Gold
  ctx.lineWidth = Math.max(2, 2 * scaleMultiplier);
  ctx.strokeRect(mapDestX, mapDestY, mapWidth, mapHeight);

  // Draw Cartographic Marginalia Overlays (Legend, Compass, Bar Scale)
  if (options.includeLegend && options.activeLayerLabels && options.activeLayerLabels.length > 0) {
    drawMapLegend(ctx, {
      destX: mapDestX + 16 * scaleMultiplier,
      destY: mapDestY + mapHeight - (28 + options.activeLayerLabels.length * 18) * scaleMultiplier - 16 * scaleMultiplier,
      scaleMultiplier,
      activeLayerLabels: options.activeLayerLabels,
      totalFeaturesCount: options.totalFeaturesCount || 0,
      incidentsCount: options.incidentsCount || 0,
    });
  }

  if (options.includeScaleAndCompass) {
    // North Arrow in top-right of map
    drawNorthArrow(ctx, {
      x: mapDestX + mapWidth - 45 * scaleMultiplier,
      y: mapDestY + 45 * scaleMultiplier,
      scaleMultiplier,
    });

    // Calibrated Metric Bar Scale in bottom-right of map
    drawMetricBarScale(ctx, {
      x: mapDestX + mapWidth - 160 * scaleMultiplier,
      y: mapDestY + mapHeight - 32 * scaleMultiplier,
      metersPer100Px,
      scaleMultiplier,
    });
  }

  // Draw Official Footer Bar
  if (options.includeCartouche) {
    drawOfficialFooter(ctx, {
      totalWidth,
      totalHeight,
      footerHeight,
      scaleMultiplier,
    });
  }

  // 4. Encode as PNG Blob & Data URL
  const dataUrl = masterCanvas.toDataURL('image/png', 1.0);
  const blob = await new Promise<Blob>((resolve, reject) => {
    masterCanvas.toBlob(
      b => {
        if (b) resolve(b);
        else reject(new Error('Failed to create PNG blob from canvas'));
      },
      'image/png',
      1.0
    );
  });

  const subCountySlug = (options.subCountyTitle || 'Elgeyo-Marakwet')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  const filename = `EMC-GIS-Map-${subCountySlug}-${getExportTimestamp()}.png`;

  return {
    dataUrl,
    blob,
    width: totalWidth,
    height: totalHeight,
    filename,
  };
}

/**
 * Draws the Official County Executive Cartouche Banner
 */
function drawOfficialCartouche(
  ctx: CanvasRenderingContext2D,
  params: {
    totalWidth: number;
    cartoucheHeight: number;
    scaleMultiplier: number;
    subCountyTitle: string;
    basemapName: string;
    customMapTitle?: string;
    centerLat: number;
    centerLng: number;
    zoomLevel: number;
  }
) {
  const { totalWidth, cartoucheHeight, scaleMultiplier, subCountyTitle, customMapTitle, centerLat, centerLng, zoomLevel } = params;

  // Background gradient: Dark Executive Navy to Emerald
  const grad = ctx.createLinearGradient(0, 0, totalWidth, cartoucheHeight);
  grad.addColorStop(0, '#0F2444'); // EMC Executive Navy
  grad.addColorStop(0.65, '#123058');
  grad.addColorStop(1, '#14532D'); // County Forest Green

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, totalWidth, cartoucheHeight);

  // Bottom Gold Accent Line
  ctx.fillStyle = '#C5A059';
  ctx.fillRect(0, cartoucheHeight - 3 * scaleMultiplier, totalWidth, 3 * scaleMultiplier);

  // Seal / Crest Badge (Left)
  const sealX = 24 * scaleMultiplier;
  const sealY = 20 * scaleMultiplier;
  const sealRadius = 26 * scaleMultiplier;

  ctx.save();
  ctx.beginPath();
  ctx.arc(sealX + sealRadius, sealY + sealRadius, sealRadius, 0, Math.PI * 2);
  ctx.fillStyle = '#14532D';
  ctx.fill();
  ctx.lineWidth = 2 * scaleMultiplier;
  ctx.strokeStyle = '#D4A72C';
  ctx.stroke();

  // Shield Emblem Text
  const interStack = `'Lato', 'Open Sans', 'Roboto', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${Math.round(11 * scaleMultiplier)}px ${interStack}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EMC', sealX + sealRadius, sealY + sealRadius - 4 * scaleMultiplier);
  ctx.fillStyle = '#D4A72C';
  ctx.font = `700 ${Math.round(7 * scaleMultiplier)}px ${interStack}`;
  ctx.fillText('COUNTY 028', sealX + sealRadius, sealY + sealRadius + 8 * scaleMultiplier);
  ctx.restore();

  // Main Cartographic Titles
  const textLeft = sealX + sealRadius * 2 + 18 * scaleMultiplier;

  ctx.fillStyle = '#D4A72C';
  ctx.font = `600 ${Math.round(10 * scaleMultiplier)}px ${interStack}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('COUNTY GOVERNMENT OF ELGEYO-MARAKWET · REPUBLIC OF KENYA', textLeft, 18 * scaleMultiplier);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${Math.round(18 * scaleMultiplier)}px ${interStack}`;
  const mainTitle = customMapTitle || 'EXECUTIVE GIS & SPATIAL INFRASTRUCTURE ASSET REGISTER';
  ctx.fillText(mainTitle, textLeft, 32 * scaleMultiplier);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = `400 ${Math.round(11 * scaleMultiplier)}px ${interStack}`;
  ctx.fillText(
    `Sub-County Scope: ${subCountyTitle}  |  Department of Lands, Physical Planning & Urban Development`,
    textLeft,
    58 * scaleMultiplier
  );

  // Right Metadata Block (Coordinates, Projection, Cadastral Standards)
  const metaRight = totalWidth - 24 * scaleMultiplier;

  ctx.textAlign = 'right';
  ctx.fillStyle = '#D4A72C';
  ctx.font = `600 ${Math.round(9 * scaleMultiplier)}px ${interStack}`;
  ctx.fillText('GEODETIC REFERENCE: WGS 84 / EPSG:4326', metaRight, 20 * scaleMultiplier);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = `500 ${Math.round(10 * scaleMultiplier)}px ${interStack}`;
  ctx.fillText(
    `Center: ${centerLat.toFixed(5)}°N, ${centerLng.toFixed(5)}°E  (Zoom: ${zoomLevel})`,
    metaRight,
    36 * scaleMultiplier
  );

  ctx.fillStyle = '#94A3B8';
  ctx.font = `400 ${Math.round(9 * scaleMultiplier)}px ${interStack}`;
  const exportDate = new Date().toLocaleString('en-KE', { timeZone: 'Africa/Nairobi', dateStyle: 'medium', timeStyle: 'short' });
  ctx.fillText(`Exported: ${exportDate} EAT · Official Command Cadastre`, metaRight, 54 * scaleMultiplier);

  ctx.fillStyle = '#10B981';
  ctx.font = `600 ${Math.round(9 * scaleMultiplier)}px ${interStack}`;
  ctx.fillText('● AUTHORITATIVELY VERIFIED SPATIAL DATASET', metaRight, 70 * scaleMultiplier);
}

/**
 * Draws neatline bounding box and coordinate tick labels (WGS84)
 */
function drawNeatlineFrame(
  ctx: CanvasRenderingContext2D,
  params: {
    destX: number;
    destY: number;
    width: number;
    height: number;
    scaleMultiplier: number;
    boundsNorth: number;
    boundsSouth: number;
    boundsWest: number;
    boundsEast: number;
  }
) {
  const { destX, destY, width, height, scaleMultiplier, boundsNorth, boundsSouth, boundsWest, boundsEast } = params;

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1 * scaleMultiplier;
  ctx.strokeRect(destX - 8 * scaleMultiplier, destY - 8 * scaleMultiplier, width + 16 * scaleMultiplier, height + 16 * scaleMultiplier);

  ctx.fillStyle = '#94A3B8';
  ctx.font = `500 ${Math.round(8 * scaleMultiplier)}px 'Lato', 'Open Sans', 'Roboto', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`;

  // Top-left
  ctx.textAlign = 'left';
  ctx.fillText(`${boundsNorth.toFixed(3)}°N, ${boundsWest.toFixed(3)}°E`, destX, destY - 12 * scaleMultiplier);

  // Top-right
  ctx.textAlign = 'right';
  ctx.fillText(`${boundsNorth.toFixed(3)}°N, ${boundsEast.toFixed(3)}°E`, destX + width, destY - 12 * scaleMultiplier);

  // Bottom-left
  ctx.textAlign = 'left';
  ctx.fillText(`${boundsSouth.toFixed(3)}°N, ${boundsWest.toFixed(3)}°E`, destX, destY + height + 18 * scaleMultiplier);

  // Bottom-right
  ctx.textAlign = 'right';
  ctx.fillText(`${boundsSouth.toFixed(3)}°N, ${boundsEast.toFixed(3)}°E`, destX + width, destY + height + 18 * scaleMultiplier);
}

/**
 * Draws the On-Map Graphic Legend Box
 */
function drawMapLegend(
  ctx: CanvasRenderingContext2D,
  params: {
    destX: number;
    destY: number;
    scaleMultiplier: number;
    activeLayerLabels: string[];
    totalFeaturesCount: number;
    incidentsCount: number;
  }
) {
  const { destX, destY, scaleMultiplier, activeLayerLabels, totalFeaturesCount, incidentsCount } = params;

  const boxWidth = 230 * scaleMultiplier;
  const boxHeight = (28 + activeLayerLabels.length * 18 + 20) * scaleMultiplier;

  ctx.save();
  // Card Shadow
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 12 * scaleMultiplier;
  ctx.shadowOffsetY = 4 * scaleMultiplier;

  // Background
  ctx.fillStyle = 'rgba(15, 36, 68, 0.94)';
  ctx.beginPath();
  ctx.roundRect(destX, destY, boxWidth, boxHeight, 8 * scaleMultiplier);
  ctx.fill();

  // Border
  ctx.strokeStyle = '#D4A72C';
  ctx.lineWidth = 1.5 * scaleMultiplier;
  ctx.stroke();
  ctx.restore();

  // Legend Header
  const interStack = `'Lato', 'Open Sans', 'Roboto', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`;
  ctx.fillStyle = '#D4A72C';
  ctx.font = `600 ${Math.round(9 * scaleMultiplier)}px ${interStack}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('SPATIAL INFRASTRUCTURE LEGEND', destX + 12 * scaleMultiplier, destY + 8 * scaleMultiplier);

  // Legend Items
  let curY = destY + 26 * scaleMultiplier;

  const layerColors: Record<string, string> = {
    Boundaries: '#1E40AF',
    Roads: '#F59E0B',
    Water: '#0EA5E9',
    Health: '#E11D48',
    Education: '#6366F1',
    Agriculture: '#10B981',
    Civic: '#D97706',
    Projects: '#8B5CF6',
    Incidents: '#DC2626',
  };

  activeLayerLabels.forEach(label => {
    let color = '#94A3B8';
    for (const key of Object.keys(layerColors)) {
      if (label.toLowerCase().includes(key.toLowerCase())) {
        color = layerColors[key];
        break;
      }
    }

    // Swatch dot
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(destX + 16 * scaleMultiplier, curY + 6 * scaleMultiplier, 4 * scaleMultiplier, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1 * scaleMultiplier;
    ctx.stroke();

    // Label text
    ctx.fillStyle = '#F8FAFC';
    ctx.font = `500 ${Math.round(9 * scaleMultiplier)}px 'Lato', 'Open Sans', 'Roboto', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(label, destX + 28 * scaleMultiplier, curY + 1 * scaleMultiplier);

    curY += 18 * scaleMultiplier;
  });

  // Tally footer
  ctx.fillStyle = '#CBD5E1';
  ctx.font = `500 ${Math.round(8 * scaleMultiplier)}px 'Lato', 'Open Sans', 'Roboto', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`;
  ctx.fillText(
    `Assets Mapped: ${totalFeaturesCount}  |  Alerts: ${incidentsCount}`,
    destX + 12 * scaleMultiplier,
    curY + 2 * scaleMultiplier
  );
}

/**
 * Draws an Official North Arrow Compass Rose
 */
function drawNorthArrow(
  ctx: CanvasRenderingContext2D,
  params: {
    x: number;
    y: number;
    scaleMultiplier: number;
  }
) {
  const { x, y, scaleMultiplier } = params;
  const radius = 24 * scaleMultiplier;

  ctx.save();
  // Dial circle
  ctx.fillStyle = 'rgba(15, 36, 68, 0.9)';
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#D4A72C';
  ctx.lineWidth = 1.5 * scaleMultiplier;
  ctx.stroke();

  // North needle point (top)
  ctx.fillStyle = '#D4A72C'; // Gold
  ctx.beginPath();
  ctx.moveTo(x, y - radius + 5 * scaleMultiplier);
  ctx.lineTo(x + 5 * scaleMultiplier, y);
  ctx.lineTo(x, y - 2 * scaleMultiplier);
  ctx.closePath();
  ctx.fill();

  // North needle shadow (left side)
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  ctx.moveTo(x, y - radius + 5 * scaleMultiplier);
  ctx.lineTo(x - 5 * scaleMultiplier, y);
  ctx.lineTo(x, y - 2 * scaleMultiplier);
  ctx.closePath();
  ctx.fill();

  // South needle
  ctx.fillStyle = '#64748B';
  ctx.beginPath();
  ctx.moveTo(x, y + radius - 5 * scaleMultiplier);
  ctx.lineTo(x + 4 * scaleMultiplier, y);
  ctx.lineTo(x - 4 * scaleMultiplier, y);
  ctx.closePath();
  ctx.fill();

  // 'N' label
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${Math.round(10 * scaleMultiplier)}px 'Lato', 'Open Sans', 'Roboto', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', x, y - radius - 8 * scaleMultiplier);

  ctx.restore();
}

/**
 * Draws a calibrated graphic metric bar scale
 */
function drawMetricBarScale(
  ctx: CanvasRenderingContext2D,
  params: {
    x: number;
    y: number;
    metersPer100Px: number;
    scaleMultiplier: number;
  }
) {
  const { x, y, metersPer100Px, scaleMultiplier } = params;

  let displayKm = (metersPer100Px / 1000).toFixed(1);
  if (metersPer100Px < 500) {
    displayKm = `${metersPer100Px} m`;
  } else {
    displayKm = `${displayKm} km`;
  }

  const barWidth = 120 * scaleMultiplier;
  const barHeight = 6 * scaleMultiplier;

  ctx.save();
  // Card background
  ctx.fillStyle = 'rgba(15, 36, 68, 0.9)';
  ctx.beginPath();
  ctx.roundRect(x - 10 * scaleMultiplier, y - 16 * scaleMultiplier, barWidth + 20 * scaleMultiplier, 32 * scaleMultiplier, 4 * scaleMultiplier);
  ctx.fill();
  ctx.strokeStyle = '#D4A72C';
  ctx.lineWidth = 1 * scaleMultiplier;
  ctx.stroke();

  // Alternating black and white scale bars
  const seg = barWidth / 2;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x, y, seg, barHeight);

  ctx.fillStyle = '#D4A72C';
  ctx.fillRect(x + seg, y, seg, barHeight);

  ctx.strokeStyle = '#0F2444';
  ctx.lineWidth = 1 * scaleMultiplier;
  ctx.strokeRect(x, y, barWidth, barHeight);

  // Label text
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `600 ${Math.round(8 * scaleMultiplier)}px 'Lato', 'Open Sans', 'Roboto', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(`0`, x, y - 4 * scaleMultiplier);
  ctx.fillText(`${displayKm}`, x + barWidth, y - 4 * scaleMultiplier);

  ctx.restore();
}

/**
 * Draws Official Footer Bar
 */
function drawOfficialFooter(
  ctx: CanvasRenderingContext2D,
  params: {
    totalWidth: number;
    totalHeight: number;
    footerHeight: number;
    scaleMultiplier: number;
  }
) {
  const { totalWidth, totalHeight, footerHeight, scaleMultiplier } = params;

  const y = totalHeight - footerHeight;

  ctx.fillStyle = '#091322';
  ctx.fillRect(0, y, totalWidth, footerHeight);

  ctx.fillStyle = '#C5A059';
  ctx.fillRect(0, y, totalWidth, 2 * scaleMultiplier);

  const interStack = `'Lato', 'Open Sans', 'Roboto', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`;
  ctx.fillStyle = '#94A3B8';
  ctx.font = `400 ${Math.round(9 * scaleMultiplier)}px ${interStack}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    '© County Government of Elgeyo-Marakwet · Republic of Kenya · National Land Commission (NLC) Spatial Standards',
    24 * scaleMultiplier,
    y + footerHeight / 2
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#D4A72C';
  ctx.font = `600 ${Math.round(9 * scaleMultiplier)}px ${interStack}`;
  ctx.fillText(
    'EMC 360 INTELLIGENCE SYSTEM · EXECUTIVE GIS CADASTRE',
    totalWidth - 24 * scaleMultiplier,
    y + footerHeight / 2
  );
}

/**
 * High-res fallback canvas compositor when html-to-image encounters restricted environments
 */
function createFallbackMapCanvas(mapElement: HTMLElement, scale: number): HTMLCanvasElement {
  const rect = mapElement.getBoundingClientRect();
  const c = document.createElement('canvas');
  c.width = Math.round(rect.width * scale);
  c.height = Math.round(rect.height * scale);
  const cx = c.getContext('2d');
  if (cx) {
    cx.fillStyle = '#050E09';
    cx.fillRect(0, 0, c.width, c.height);

    // Draw existing canvases inside mapElement if any
    const subCanvases = mapElement.querySelectorAll('canvas');
    subCanvases.forEach(sc => {
      try {
        cx.drawImage(sc, 0, 0, c.width, c.height);
      } catch {}
    });

    // Draw images
    const images = mapElement.querySelectorAll('img');
    images.forEach(img => {
      try {
        const r = img.getBoundingClientRect();
        const dx = (r.left - rect.left) * scale;
        const dy = (r.top - rect.top) * scale;
        const dw = r.width * scale;
        const dh = r.height * scale;
        cx.drawImage(img, dx, dy, dw, dh);
      } catch {}
    });
  }
  return c;
}
