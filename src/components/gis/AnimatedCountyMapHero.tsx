import React, { useEffect, useRef, useState, useMemo } from 'react';
import { VERIFIED_COUNTY_BOUNDARY_RING } from './CountyMap';
import { Compass } from 'lucide-react';

interface AnchorNode {
  id: string;
  name: string;
  role: string;
  subCounty: string;
  lat: number;
  lng: number;
  elevation: string;
  isCapital?: boolean;
  labelAlign?: 'left' | 'right';
}

const COUNTY_ANCHOR_NODES: AnchorNode[] = [
  { id: 'iten', name: 'Iten', role: 'County Capital & Executive HQ', subCounty: 'Keiyo North', lat: 0.6731, lng: 35.5081, elevation: '2,400m ASL', isCapital: true, labelAlign: 'left' },
  { id: 'kapsowar', name: 'Kapsowar', role: 'Sub-County Civic Centre', subCounty: 'Marakwet West', lat: 0.9782, lng: 35.4523, elevation: '2,240m ASL', labelAlign: 'left' },
  { id: 'tambach', name: 'Tambach', role: 'Heritage & Academic Centre', subCounty: 'Keiyo North', lat: 0.6012, lng: 35.5334, elevation: '1,960m ASL', labelAlign: 'right' },
  { id: 'chepkorio', name: 'Chepkorio', role: 'Highland Agricultural Hub', subCounty: 'Keiyo South', lat: 0.3951, lng: 35.5412, elevation: '2,580m ASL', labelAlign: 'left' },
  { id: 'tot', name: 'Tot', role: 'Kerio Valley Commercial Center', subCounty: 'Marakwet East', lat: 1.1574, lng: 35.6543, elevation: '1,020m ASL', labelAlign: 'right' },
  { id: 'chebiemit', name: 'Chebiemit', role: 'Administrative Watch', subCounty: 'Marakwet West', lat: 0.8351, lng: 35.4712, elevation: '2,310m ASL', labelAlign: 'left' },
  { id: 'kapyego', name: 'Kapyego', role: 'Cherangany Water Tower Watch', subCounty: 'Marakwet East', lat: 1.0812, lng: 35.4215, elevation: '2,750m ASL', labelAlign: 'left' },
  { id: 'kimwarer', name: 'Kimwarer', role: 'Southern Valley Economic Zone', subCounty: 'Keiyo South', lat: 0.3820, lng: 35.6120, elevation: '1,120m ASL', labelAlign: 'right' },
  { id: 'rimoi', name: 'Rimoi', role: 'Wildlife & Eco-Reserve', subCounty: 'Keiyo North', lat: 0.6512, lng: 35.6350, elevation: '1,150m ASL', labelAlign: 'right' },
];

const NETWORK_LINKS: [string, string][] = [
  ['iten', 'tambach'],
  ['tambach', 'chepkorio'],
  ['chepkorio', 'kimwarer'],
  ['iten', 'chebiemit'],
  ['chebiemit', 'kapsowar'],
  ['kapsowar', 'kapyego'],
  ['kapyego', 'tot'],
  ['tot', 'rimoi'],
  ['rimoi', 'kimwarer'],
  ['iten', 'rimoi'],
  ['chebiemit', 'tambach'],
];

// Authoritative geographic extent computed directly from VERIFIED_COUNTY_BOUNDARY_RING
const RING_LNGS = VERIFIED_COUNTY_BOUNDARY_RING.map(([lng]) => lng);
const RING_LATS = VERIFIED_COUNTY_BOUNDARY_RING.map(([, lat]) => lat);
const COUNTY_LNG_MIN = Math.min(...RING_LNGS);
const COUNTY_LNG_MAX = Math.max(...RING_LNGS);
const COUNTY_LAT_MIN = Math.min(...RING_LATS);
const COUNTY_LAT_MAX = Math.max(...RING_LATS);
const COUNTY_LNG_CENTER = (COUNTY_LNG_MIN + COUNTY_LNG_MAX) / 2;
const COUNTY_LAT_CENTER = (COUNTY_LAT_MIN + COUNTY_LAT_MAX) / 2;
const COUNTY_LNG_SPAN = COUNTY_LNG_MAX - COUNTY_LNG_MIN; // ~0.39 deg
const COUNTY_LAT_SPAN = COUNTY_LAT_MAX - COUNTY_LAT_MIN; // ~0.86 deg
// Cosine latitude correction near equator (~0.8 deg N -> ~0.9999)
const COS_LAT = Math.cos((COUNTY_LAT_CENTER * Math.PI) / 180);

export const AnimatedCountyMapHero: React.FC<{
  onExploreProjects?: () => void;
}> = () => {
  const [pulseTime, setPulseTime] = useState<number>(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState<{ w: number; h: number }>({ w: 1440, h: 720 });

  // Measure actual parent hero section dimensions so the SVG fills 100% edge-to-edge without cropping or distortion
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const w = Math.max(320, el.clientWidth || 1440);
      const h = Math.max(360, el.clientHeight || 720);
      setDims(prev => (prev.w === w && prev.h === h ? prev : { w, h }));
    };

    updateSize();

    const ro = new ResizeObserver(() => {
      updateSize();
    });
    ro.observe(el);
    window.addEventListener('resize', updateSize);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, []);

  // Smooth continuous animation ticker
  useEffect(() => {
    let animId: number;
    let start: number | null = null;
    const animate = (timestamp: number) => {
      if (!start) start = timestamp;
      const elapsed = timestamp - start;
      setPulseTime(elapsed / 1000);
      animId = requestAnimationFrame(animate);
    };
    animId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animId);
  }, []);

  // Isotropic (1:1 true geographic proportions) projection fitted to fill parent hero height cleanly
  const projection = useMemo(() => {
    const { w, h } = dims;
    const isWide = w >= 1024;
    const isTablet = w >= 640 && w < 1024;

    // Fit full North-South height (84% of container height) while keeping width proportional & never clipped
    const maxVerticalScale = (h * 0.84) / COUNTY_LAT_SPAN;
    const maxHorizontalScale = (w * (isWide ? 0.44 : isTablet ? 0.56 : 0.72)) / (COUNTY_LNG_SPAN * COS_LAT);
    const pxPerDeg = Math.min(maxVerticalScale, maxHorizontalScale);

    // Position county outline across open hero canvas (right-center on desktop for crisp readability behind left copy)
    const centerX = isWide ? w * 0.72 : isTablet ? w * 0.68 : w * 0.56;
    const centerY = h * 0.5;

    const project = (lng: number, lat: number): [number, number] => {
      const x = centerX + (lng - COUNTY_LNG_CENTER) * COS_LAT * pxPerDeg;
      const y = centerY - (lat - COUNTY_LAT_CENTER) * pxPerDeg;
      return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
    };

    return { project, pxPerDeg, centerX, centerY };
  }, [dims]);

  // Compute SVG polygon path string for county boundary
  const boundaryPath = useMemo(() => {
    const coords = VERIFIED_COUNTY_BOUNDARY_RING.map(([lng, lat]) => projection.project(lng, lat));
    return (
      coords.reduce((acc, [x, y], idx) => {
        return idx === 0 ? `M ${x} ${y}` : `${acc} L ${x} ${y}`;
      }, '') + ' Z'
    );
  }, [projection]);

  // Projected sub-county division lines across the verified county geometry
  const subCountyDividers = useMemo(() => {
    const splits = [
      [
        [35.37, 0.94],
        [35.73, 0.95],
      ],
      [
        [35.39, 0.72],
        [35.69, 0.70],
      ],
      [
        [35.38, 0.52],
        [35.64, 0.50],
      ],
    ] as const;

    return splits.map(([startPt, endPt]) => {
      const [x1, y1] = projection.project(startPt[0], startPt[1]);
      const [x2, y2] = projection.project(endPt[0], endPt[1]);
      return { x1, y1, x2, y2 };
    });
  }, [projection]);

  // Compute projected node positions
  const projectedNodes = useMemo(() => {
    return COUNTY_ANCHOR_NODES.map(node => {
      const [x, y] = projection.project(node.lng, node.lat);
      return { ...node, x, y };
    });
  }, [projection]);

  // Full-section edge-to-edge Rift Valley escarpment topographic contours spanning entire hero canvas
  const contourLines = useMemo(() => {
    const { w, h } = dims;
    const { centerX } = projection;
    const lines: string[] = [];
    const steps = 16;
    for (let i = 0; i < steps; i++) {
      const f = i / (steps - 1);
      const spreadX = (f - 0.5) * w * 0.92;
      const xStart = centerX + spreadX - w * 0.08;
      const xMid = centerX + spreadX + Math.sin(f * Math.PI * 1.5) * (w * 0.08);
      const xEnd = centerX + spreadX + w * 0.05;
      lines.push(`M ${xStart.toFixed(1)} -20 Q ${xMid.toFixed(1)} ${(h * 0.5).toFixed(1)} ${xEnd.toFixed(1)} ${h + 20}`);
    }
    return lines;
  }, [dims, projection]);

  // Full-section WGS84 coordinate graticule grid lines spanning edge to edge
  const graticule = useMemo(() => {
    const { w, h } = dims;
    const cols = 10;
    const rows = 6;
    const vLines = Array.from({ length: cols + 1 }, (_, i) => (i / cols) * w);
    const hLines = Array.from({ length: rows + 1 }, (_, i) => (i / rows) * h);
    return { vLines, hLines };
  }, [dims]);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 w-full h-full overflow-hidden select-none pointer-events-none"
      aria-hidden="true"
    >
      {/* Full-Section Topographic Mesh & Authoritative County GIS Layer */}
      <svg
        viewBox={`0 0 ${dims.w} ${dims.h}`}
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full opacity-90"
      >
        <defs>
          <linearGradient id="emcBoundaryGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
            <stop offset="50%" stopColor="#14532D" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#052E16" stopOpacity="0.52" />
          </linearGradient>

          <linearGradient id="networkLineGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#D4A72C" stopOpacity="0.80" />
            <stop offset="50%" stopColor="#34D399" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#D4A72C" stopOpacity="0.80" />
          </linearGradient>

          <radialGradient id="capitalPulseGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#D4A72C" stopOpacity="0.85" />
            <stop offset="45%" stopColor="#10B981" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#14532D" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="countyBackdropGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.20" />
            <stop offset="65%" stopColor="#14532D" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#04140B" stopOpacity="0" />
          </radialGradient>

          <filter id="glowEffect" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* 0. Edge-to-Edge Cadastral Graticule Grid & Ambient County Aura */}
        <g stroke="#10B981" strokeOpacity="0.08" strokeWidth="1">
          {graticule.vLines.map((x, idx) => (
            <line key={`vg-${idx}`} x1={x} y1={0} x2={x} y2={dims.h} />
          ))}
          {graticule.hLines.map((y, idx) => (
            <line key={`hg-${idx}`} x1={0} y1={y} x2={dims.w} y2={y} />
          ))}
        </g>

        <ellipse
          cx={projection.centerX}
          cy={projection.centerY}
          rx={dims.w * 0.28}
          ry={dims.h * 0.48}
          fill="url(#countyBackdropGlow)"
        />

        {/* 1. Edge-to-Edge Rift Valley Escarpment Terrain Contour Lines with subtle animated motion */}
        <g
          className="stroke-emerald-400/20 animate-hero-map-drift"
          fill="none"
          strokeWidth="1"
          strokeDasharray="4 8"
        >
          {contourLines.map((path, idx) => (
            <path key={`contour-${idx}`} d={path} />
          ))}
        </g>

        {/* 2. Official Elgeyo-Marakwet County Boundary Polygon (True Geodetic Proportions) */}
        <g>
          {/* Ambient Outer Glow */}
          <path
            d={boundaryPath}
            fill="none"
            stroke="#10B981"
            strokeWidth="10"
            strokeOpacity="0.18"
            filter="url(#glowEffect)"
          />

          {/* County Fill & Gold/Emerald Perimeter */}
          <path
            d={boundaryPath}
            fill="url(#emcBoundaryGradient)"
            stroke="#D4A72C"
            strokeWidth="2.2"
            strokeOpacity="0.88"
            strokeLinejoin="round"
          />

          {/* Crisp Internal Sub-County Operational Partition Lines */}
          {subCountyDividers.map((seg, idx) => (
            <line
              key={`subdiv-${idx}`}
              x1={seg.x1}
              y1={seg.y1}
              x2={seg.x2}
              y2={seg.y2}
              stroke="#34D399"
              strokeWidth="1"
              strokeOpacity="0.32"
              strokeDasharray="5 5"
            />
          ))}
        </g>

        {/* 3. Animated Inter-Hub Network Arteries */}
        <g fill="none">
          {NETWORK_LINKS.map(([sourceId, targetId], idx) => {
            const src = projectedNodes.find(n => n.id === sourceId);
            const tgt = projectedNodes.find(n => n.id === targetId);
            if (!src || !tgt) return null;

            const midX = (src.x + tgt.x) / 2 + (idx % 2 === 0 ? 18 : -18);
            const midY = (src.y + tgt.y) / 2;
            const pathD = `M ${src.x} ${src.y} Q ${midX} ${midY} ${tgt.x} ${tgt.y}`;

            return (
              <g key={`link-${sourceId}-${targetId}`}>
                <path
                  d={pathD}
                  stroke="#10B981"
                  strokeWidth="1.25"
                  strokeOpacity="0.35"
                />
                <path
                  d={pathD}
                  stroke="url(#networkLineGrad)"
                  strokeWidth="2.2"
                  strokeDasharray="36 160"
                  strokeDashoffset={-pulseTime * 80 * (1 + (idx % 3) * 0.18)}
                  strokeLinecap="round"
                  filter="url(#glowEffect)"
                />
              </g>
            );
          })}
        </g>

        {/* 4. Infrastructure & Administrative Anchor Nodes */}
        <g>
          {projectedNodes.map(node => {
            const isCapital = node.isCapital;
            const radarScale = 1 + (Math.sin(pulseTime * 2 + node.x * 0.015) + 1) * 0.42;
            const radarOpacity = Math.max(0, 0.65 - (radarScale - 1) * 0.72);
            const alignRight = node.labelAlign === 'right';
            const labelX = node.x + (alignRight ? 12 : -12);
            const anchor = alignRight ? 'start' : 'end';

            return (
              <g key={node.id}>
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={isCapital ? 22 * radarScale : 13 * radarScale}
                  fill="none"
                  stroke={isCapital ? '#D4A72C' : '#34D399'}
                  strokeWidth="1.4"
                  strokeOpacity={radarOpacity}
                />

                {isCapital && (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r="28"
                    fill="url(#capitalPulseGrad)"
                    className="animate-pulse"
                  />
                )}

                <circle
                  cx={node.x}
                  cy={node.y}
                  r={isCapital ? 5.5 : 3.5}
                  fill={isCapital ? '#F59E0B' : '#34D399'}
                  stroke="#FFFFFF"
                  strokeWidth={isCapital ? 1.8 : 1.1}
                />

                {dims.w >= 640 && (
                  <>
                    <text
                      x={labelX}
                      y={node.y + 3}
                      textAnchor={anchor}
                      className={`text-[11px] font-mono select-none tracking-wider ${
                        isCapital ? 'fill-[#FDE68A] font-bold' : 'fill-emerald-100/90 font-semibold'
                      }`}
                      style={{ textShadow: '0 2px 6px rgba(0,0,0,0.95)' }}
                    >
                      {node.name.toUpperCase()}
                      {isCapital ? ' (HQ)' : ''}
                    </text>

                    {dims.w >= 1024 && (
                      <text
                        x={labelX}
                        y={node.y + 15}
                        textAnchor={anchor}
                        className="text-[9px] font-mono fill-emerald-300/75 tracking-wide select-none"
                        style={{ textShadow: '0 1px 4px rgba(0,0,0,0.95)' }}
                      >
                        {node.elevation}
                      </text>
                    )}
                  </>
                )}
              </g>
            );
          })}
        </g>
      </svg>

      {/* Escarpment Altitude Compass Reference (Bottom-Right Corner Watermark) */}
      <div className="absolute bottom-4 right-6 hidden lg:flex flex-col items-end gap-0.5 pointer-events-none opacity-65 font-mono text-[10px] text-emerald-200">
        <div className="flex items-center gap-1.5">
          <Compass className="w-3.5 h-3.5 text-[#D4A72C]" />
          <span>ELGEYO-MARAKWET COUNTY · CODE 028</span>
        </div>
        <span>ELEVATION: 1,000m — 3,300m ASL · EPSG:4326</span>
      </div>
    </div>
  );
};
