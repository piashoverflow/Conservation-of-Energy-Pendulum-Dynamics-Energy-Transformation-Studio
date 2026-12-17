import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Gauge, Equal } from 'lucide-react';
import { GRAVITY, UI_TEXT } from '../data/translations';
import type { Lang } from '../types/studio';
import { GreenSlider } from './GreenSlider';
import { EnergyBar } from './EnergyBar';

interface Module1FreeFallProps {
  lang: Lang;
  resetSignal: number;
}

type SpeedOption = 0.25 | 0.5 | 1;

function formatEnergy(joules: number): string {
  if (joules >= 10000) {
    return `${(joules / 1000).toFixed(2)} kJ`;
  }
  return `${joules.toFixed(1)} J`;
}

export function Module1FreeFall({ lang, resetSignal }: Module1FreeFallProps) {
  const [releaseHeight, setReleaseHeight] = useState<number>(60); // H (10 - 100 m)
  const [mass, setMass] = useState<number>(10); // m (1 - 50 kg)
  const [currentHeight, setCurrentHeight] = useState<number>(60); // h = H - x
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<SpeedOption>(0.5);
  const [autoRepeat, setAutoRepeat] = useState<boolean>(true);
  const [activePreset, setActivePreset] = useState<'half' | 'third' | 'quarter' | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef<'tower' | 'graph' | null>(null);
  const [isHoverInteractive, setIsHoverInteractive] = useState(false);

  // Mutable animation state for smooth 60 FPS without React re-render overhead on physics internals
  const simRef = useRef({
    H: 60,
    m: 10,
    h: 60,
    t: 0,
    groundPause: 0,
    isPlaying: true,
    speed: 0.5 as SpeedOption,
    autoRepeat: true,
  });

  // Geometry layout cached from canvas draw for accurate hit-testing & scrubbing
  const layoutRef = useRef({
    towerTop: 64,
    towerBottom: 460,
    towerLeft: 40,
    towerRight: 230,
    graphLeft: 320,
    graphRight: 620,
    graphTop: 64,
    graphBottom: 460,
  });

  // Reset handler when global reset is triggered
  useEffect(() => {
    if (resetSignal === 0) return;
    setReleaseHeight(60);
    setMass(10);
    setCurrentHeight(60);
    setIsPlaying(true);
    setSpeed(0.5);
    setAutoRepeat(true);
    setActivePreset(null);
    simRef.current = {
      H: 60,
      m: 10,
      h: 60,
      t: 0,
      groundPause: 0,
      isPlaying: true,
      speed: 0.5,
      autoRepeat: true,
    };
  }, [resetSignal]);

  // Keep simRef synced with React controls
  useEffect(() => {
    const prevH = simRef.current.H;
    simRef.current.H = releaseHeight;
    simRef.current.m = mass;
    simRef.current.isPlaying = isPlaying;
    simRef.current.speed = speed;
    simRef.current.autoRepeat = autoRepeat;

    if (prevH !== releaseHeight) {
      // Preserve relative fraction when H changes
      const frac = prevH > 0 ? Math.min(1, Math.max(0, simRef.current.h / prevH)) : 1;
      const newH = frac * releaseHeight;
      simRef.current.h = newH;
      const x = Math.max(0, releaseHeight - newH);
      simRef.current.t = Math.sqrt((2 * x) / GRAVITY);
      setCurrentHeight(newH);
    }
  }, [releaseHeight, mass, isPlaying, speed, autoRepeat]);

  const setHeightDirectly = useCallback(
    (nextH: number, preset: 'half' | 'third' | 'quarter' | null = null) => {
      const clamped = Math.min(simRef.current.H, Math.max(0, nextH));
      const x = Math.max(0, simRef.current.H - clamped);
      simRef.current.h = clamped;
      simRef.current.t = Math.sqrt((2 * x) / GRAVITY);
      simRef.current.groundPause = 0;
      simRef.current.isPlaying = false;
      setCurrentHeight(clamped);
      setIsPlaying(false);
      setActivePreset(preset);
    },
    []
  );

  const handleDropAgain = useCallback(() => {
    simRef.current.h = simRef.current.H;
    simRef.current.t = 0;
    simRef.current.groundPause = 0;
    simRef.current.isPlaying = true;
    setCurrentHeight(simRef.current.H);
    setActivePreset(null);
    setIsPlaying(true);
  }, []);

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev;
      if (next && simRef.current.h <= 0.01) {
        simRef.current.h = simRef.current.H;
        simRef.current.t = 0;
        simRef.current.groundPause = 0;
        setCurrentHeight(simRef.current.H);
      }
      simRef.current.isPlaying = next;
      if (next) setActivePreset(null);
      return next;
    });
  }, []);

  // Main 60 FPS Canvas Rendering & Physics Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = container.clientWidth;
    let height = container.clientHeight;
    let dpr = window.devicePixelRatio || 1;

    const resize = () => {
      if (!container || !canvas) return;
      width = container.clientWidth;
      height = container.clientHeight;
      dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let uiSyncAccumulator = 0;

    const draw = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const s = simRef.current;

      // Advance free-fall kinematics
      if (s.isPlaying && !isDraggingRef.current) {
        const dt = rawDt * s.speed;
        const tTotal = Math.sqrt((2 * s.H) / GRAVITY);

        if (s.t < tTotal) {
          s.t = Math.min(tTotal, s.t + dt);
          const x = Math.min(s.H, 0.5 * GRAVITY * s.t * s.t);
          s.h = Math.max(0, s.H - x);
        } else {
          s.h = 0;
          if (s.autoRepeat) {
            s.groundPause += rawDt;
            if (s.groundPause >= 1.1) {
              s.t = 0;
              s.h = s.H;
              s.groundPause = 0;
            }
          } else {
            s.isPlaying = false;
            setIsPlaying(false);
          }
        }

        uiSyncAccumulator += rawDt;
        if (uiSyncAccumulator >= 0.032) {
          uiSyncAccumulator = 0;
          setCurrentHeight(s.h);
        }
      }

      // Compute physics values
      const H = s.H;
      const m = s.m;
      const h = s.h;
      const x = Math.max(0, H - h);
      const eTotal = m * GRAVITY * H;
      const ep = m * GRAVITY * h;
      const ek = m * GRAVITY * x;
      const v = Math.sqrt(2 * GRAVITY * x);

      // Clear & setup DPR transform
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // Subtle sky-tinted studio backdrop grid
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, '#f8fcff');
      bgGrad.addColorStop(1, '#f0f9ff');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Responsive layout math for Split View
      const isCompact = width < 640;
      const padTop = 58;
      const padBottom = 56;
      const padLeft = isCompact ? 16 : 24;
      const padRight = isCompact ? 18 : 28;
      const splitX = Math.round(width * 0.45);

      const towerTop = padTop + 14;
      const towerBottom = height - padBottom - 8;
      const towerHeightPx = Math.max(120, towerBottom - towerTop);

      const rulerX = padLeft + 34;
      const dropCenterX = rulerX + Math.min(72, Math.max(46, (splitX - padLeft) * 0.28));
      const stackedBarX = dropCenterX + Math.min(74, Math.max(44, (splitX - dropCenterX) * 0.46));
      const stackedBarW = Math.min(46, Math.max(30, splitX - stackedBarX - 24));

      const graphLeft = splitX + 54;
      const graphRight = width - padRight;
      const graphTop = towerTop;
      const graphBottom = towerBottom;
      const graphW = Math.max(120, graphRight - graphLeft);
      const graphH = towerHeightPx;

      layoutRef.current = {
        towerTop,
        towerBottom,
        towerLeft: padLeft,
        towerRight: splitX - 10,
        graphLeft,
        graphRight,
        graphTop,
        graphBottom,
      };

      // Divider between Left (Tower) and Right (E-h Graph)
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(splitX, 16);
      ctx.lineTo(splitX, height - 16);
      ctx.stroke();

      // Section Titles on Canvas
      ctx.font = '700 13px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'left';
      ctx.fillText(UI_TEXT.m1.towerTitle[lang], padLeft, 28);
      ctx.fillText(UI_TEXT.m1.graphTitle[lang], splitX + 18, 28);

      // ================================================================
      // LEFT HALF: CALIBRATED DROP TOWER + STACKED ENERGY COLUMN
      // ================================================================

      // Ground slab (Point C datum)
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(padLeft, towerBottom, splitX - padLeft - 14, 24);
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(padLeft, towerBottom);
      ctx.lineTo(splitX - 14, towerBottom);
      ctx.stroke();

      // Hatch lines on ground
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 1;
      for (let gx = padLeft + 6; gx < splitX - 18; gx += 12) {
        ctx.beginPath();
        ctx.moveTo(gx, towerBottom);
        ctx.lineTo(gx - 8, towerBottom + 16);
        ctx.stroke();
      }
      ctx.font = '600 11px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
      ctx.fillStyle = '#0369a1';
      ctx.textAlign = 'center';
      ctx.fillText(UI_TEXT.m1.groundLabel[lang], (padLeft + splitX - 14) / 2, towerBottom + 38);

      // Vertical Metric Ruler
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(rulerX, towerTop);
      ctx.lineTo(rulerX, towerBottom);
      ctx.stroke();

      const majorTicks = 5;
      ctx.font = '600 10.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#334155';
      ctx.textAlign = 'right';
      for (let i = 0; i <= majorTicks; i++) {
        const frac = i / majorTicks;
        const yPos = towerBottom - frac * towerHeightPx;
        const valM = frac * H;
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(rulerX - 6, yPos);
        ctx.lineTo(rulerX + 4, yPos);
        ctx.stroke();
        ctx.fillText(`${valM.toFixed(0)}m`, rulerX - 9, yPos + 3.5);

        // Subtle horizontal guide
        if (i > 0 && i < majorTicks) {
          ctx.strokeStyle = 'rgba(14, 165, 233, 0.14)';
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 4]);
          ctx.beginPath();
          ctx.moveTo(rulerX + 4, yPos);
          ctx.lineTo(dropCenterX + 32, yPos);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // Drop guide rail
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(dropCenterX, towerTop);
      ctx.lineTo(dropCenterX, towerBottom);
      ctx.stroke();
      ctx.setLineDash([]);

      // Release platform bracket at Point A
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(rulerX, towerTop - 4, dropCenterX - rulerX + 18, 4);

      // Point A marker (Top)
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.arc(dropCenterX, towerTop, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 11px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
      ctx.fillStyle = '#0369a1';
      ctx.textAlign = 'left';
      ctx.fillText('A (h = H)', dropCenterX + 10, towerTop - 8);

      // Point C marker (Bottom)
      ctx.fillStyle = '#059669';
      ctx.beginPath();
      ctx.arc(dropCenterX, towerBottom - 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#047857';
      ctx.fillText('C (h = 0)', dropCenterX + 12, towerBottom - 8);

      // Midpoint H/2 subtle indicator on tower
      const midY = towerBottom - towerHeightPx * 0.5;
      ctx.strokeStyle = 'rgba(5, 150, 105, 0.35)';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(rulerX + 4, midY);
      ctx.lineTo(dropCenterX + 26, midY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Sphere position (Point B)
      const hFrac = H > 0 ? h / H : 0;
      const sphereRadius = Math.min(18, Math.max(12, 11 + (m / 50) * 7));
      const sphereY = towerBottom - sphereRadius - hFrac * (towerHeightPx - sphereRadius);

      // Dimension bracket for x (fall distance) and h (remaining height)
      const dimX = dropCenterX - 24;
      if (sphereY - towerTop > 22) {
        ctx.strokeStyle = '#059669';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(dimX, towerTop + 2);
        ctx.lineTo(dimX, sphereY - sphereRadius - 2);
        ctx.stroke();
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.fillStyle = '#047857';
        ctx.textAlign = 'right';
        ctx.fillText(`x=${x.toFixed(1)}`, dimX - 4, (towerTop + sphereY - sphereRadius) / 2 + 3);
      }
      if (towerBottom - sphereY > 28) {
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(dimX, sphereY + sphereRadius + 2);
        ctx.lineTo(dimX, towerBottom - 2);
        ctx.stroke();
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.fillStyle = '#0369a1';
        ctx.textAlign = 'right';
        ctx.fillText(`h=${h.toFixed(1)}`, dimX - 4, (sphereY + sphereRadius + towerBottom) / 2 + 3);
      }

      // Velocity arrow downward from sphere
      const maxV = Math.sqrt(2 * GRAVITY * H);
      const vLen = maxV > 0 ? (v / maxV) * 44 : 0;
      if (vLen > 4) {
        const arrowStartY = sphereY + sphereRadius + 2;
        const arrowEndY = Math.min(towerBottom - 2, arrowStartY + vLen);
        ctx.strokeStyle = '#059669';
        ctx.fillStyle = '#059669';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(dropCenterX, arrowStartY);
        ctx.lineTo(dropCenterX, arrowEndY);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(dropCenterX, arrowEndY + 3);
        ctx.lineTo(dropCenterX - 5, arrowEndY - 5);
        ctx.lineTo(dropCenterX + 5, arrowEndY - 5);
        ctx.closePath();
        ctx.fill();
      }

      // Falling Sphere (Point B) with metallic scientific gradient + subtle drag halo
      ctx.save();
      ctx.shadowColor = 'rgba(2, 132, 199, 0.28)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;

      const ballGrad = ctx.createRadialGradient(
        dropCenterX - sphereRadius * 0.32,
        sphereY - sphereRadius * 0.35,
        sphereRadius * 0.15,
        dropCenterX,
        sphereY,
        sphereRadius
      );
      ballGrad.addColorStop(0, '#e0f2fe');
      ballGrad.addColorStop(0.45, '#0284c7');
      ballGrad.addColorStop(1, '#0f172a');

      ctx.fillStyle = ballGrad;
      ctx.beginPath();
      ctx.arc(dropCenterX, sphereY, sphereRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Outer crisp ring & Point B tag
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(dropCenterX, sphereY, sphereRadius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText('B', dropCenterX, sphereY + 4);

      // Stacked Energy Column (Right side of Tower area)
      const colTop = towerTop;
      const colH = towerHeightPx;
      const epFrac = eTotal > 0 ? ep / eTotal : 0;
      const ekFrac = eTotal > 0 ? ek / eTotal : 0;
      const epH = epFrac * colH;
      const ekH = ekFrac * colH;

      // Column container background
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(stackedBarX, colTop, stackedBarW, colH, 8);
      ctx.fill();
      ctx.stroke();

      // Clip interior for stacked Ep (top, sky-blue) & Ek (bottom, emerald-green)
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(stackedBarX + 1, colTop + 1, stackedBarW - 2, colH - 2, 7);
      ctx.clip();

      // Sky-Blue Ep block (top portion)
      if (epH > 0.5) {
        const epGrad = ctx.createLinearGradient(stackedBarX, colTop, stackedBarX + stackedBarW, colTop);
        epGrad.addColorStop(0, '#0284c7');
        epGrad.addColorStop(1, '#38bdf8');
        ctx.fillStyle = epGrad;
        ctx.fillRect(stackedBarX, colTop, stackedBarW, epH);
      }

      // Emerald-Green Ek block (bottom portion)
      if (ekH > 0.5) {
        const ekGrad = ctx.createLinearGradient(stackedBarX, towerBottom - ekH, stackedBarX + stackedBarW, towerBottom - ekH);
        ekGrad.addColorStop(0, '#047857');
        ekGrad.addColorStop(1, '#10b981');
        ctx.fillStyle = ekGrad;
        ctx.fillRect(stackedBarX, towerBottom - ekH, stackedBarW, ekH);
      }

      // Crisp interface line between Ep and Ek
      if (epH > 2 && ekH > 2) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(stackedBarX, colTop + epH);
        ctx.lineTo(stackedBarX + stackedBarW, colTop + epH);
        ctx.stroke();
      }
      ctx.restore();

      // Labels inside stacked column
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      if (epH > 24) {
        ctx.fillStyle = '#ffffff';
        ctx.fillText('Ep', stackedBarX + stackedBarW / 2, colTop + epH / 2 + 4);
      }
      if (ekH > 24) {
        ctx.fillStyle = '#ffffff';
        ctx.fillText('Ek', stackedBarX + stackedBarW / 2, towerBottom - ekH / 2 + 4);
      }

      // Constant Total Energy cap above stacked column
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(stackedBarX - 6, colTop);
      ctx.lineTo(stackedBarX + stackedBarW + 6, colTop);
      ctx.stroke();

      ctx.font = '700 10.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.fillText(`E=${formatEnergy(eTotal)}`, stackedBarX + stackedBarW / 2, colTop - 10);

      ctx.font = '600 10.5px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
      ctx.fillStyle = '#334155';
      ctx.fillText(UI_TEXT.m1.stackedBarTitle[lang], stackedBarX + stackedBarW / 2, towerBottom + 18);

      // ================================================================
      // RIGHT HALF: SYNCHRONIZED ENERGY (E) vs HEIGHT (h) GRAPH
      // ================================================================

      // Graph plot background
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(graphLeft, graphTop, graphW, graphH, 10);
      ctx.fill();
      ctx.stroke();

      // Grid lines (4x4)
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) {
        const gx = graphLeft + (graphW * i) / 4;
        const gy = graphTop + (graphH * i) / 4;
        ctx.beginPath();
        ctx.moveTo(gx, graphTop);
        ctx.lineTo(gx, graphBottom);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(graphLeft, gy);
        ctx.lineTo(graphRight, gy);
        ctx.stroke();
      }

      // Axes border
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(graphLeft, graphTop);
      ctx.lineTo(graphLeft, graphBottom);
      ctx.lineTo(graphRight, graphBottom);
      ctx.stroke();

      // Axis tick labels
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillStyle = '#475569';
      ctx.textAlign = 'center';
      for (let i = 0; i <= 4; i++) {
        const frac = i / 4;
        const gx = graphLeft + frac * graphW;
        ctx.fillText(`${(frac * H).toFixed(0)}`, gx, graphBottom + 16);
      }

      ctx.textAlign = 'right';
      for (let i = 0; i <= 4; i++) {
        const frac = i / 4;
        const gy = graphBottom - frac * graphH;
        const valJ = frac * eTotal;
        const lbl = valJ >= 1000 ? `${(valJ / 1000).toFixed(1)}k` : `${valJ.toFixed(0)}`;
        ctx.fillText(lbl, graphLeft - 7, gy + 3.5);
      }

      // Axis Titles
      ctx.font = '700 11.5px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.fillText(UI_TEXT.m1.axisHeight[lang], graphLeft + graphW / 2, graphBottom + 36);

      ctx.save();
      ctx.translate(splitX + 16, graphTop + graphH / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(UI_TEXT.m1.axisEnergy[lang], 0, 0);
      ctx.restore();

      // 1) Total Energy Horizontal Line: E = mgH
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(graphLeft, graphTop);
      ctx.lineTo(graphRight, graphTop);
      ctx.stroke();
      ctx.setLineDash([]);

      // 2) Potential Energy Line: Ep = mgh (rises from (0,0) to (H, mgH))
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(graphLeft, graphBottom);
      ctx.lineTo(graphRight, graphTop);
      ctx.stroke();

      // 3) Kinetic Energy Line: Ek = mg(H - h) (falls from (0, mgH) to (H, 0))
      ctx.strokeStyle = '#059669';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(graphLeft, graphTop);
      ctx.lineTo(graphRight, graphBottom);
      ctx.stroke();

      // Highlighted Intersection at h = H/2 (Ek = Ep = mgH/2)
      const crossX = graphLeft + graphW * 0.5;
      const crossY = graphTop + graphH * 0.5;

      ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(crossX, crossY);
      ctx.lineTo(crossX, graphBottom);
      ctx.stroke();
      ctx.setLineDash([]);

      // Intersection Diamond Marker
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(crossX, crossY - 7);
      ctx.lineTo(crossX + 7, crossY);
      ctx.lineTo(crossX, crossY + 7);
      ctx.lineTo(crossX - 7, crossY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Intersection Callout Label
      ctx.font = '700 10.5px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
      const crossLabel = UI_TEXT.m1.crossingLabel[lang];
      const textW = ctx.measureText(crossLabel).width;
      const boxW = textW + 14;
      const boxX = Math.min(graphRight - boxW - 4, Math.max(graphLeft + 4, crossX - boxW / 2));
      const boxY = crossY + 14;

      ctx.fillStyle = '#fffbeb';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, 22, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#92400e';
      ctx.textAlign = 'center';
      ctx.fillText(crossLabel, boxX + boxW / 2, boxY + 14.5);

      // Live Tracking Vertical Line & 3 Moving Nodes for current height h
      const curX = graphLeft + hFrac * graphW;
      const curEpY = graphBottom - epFrac * graphH;
      const curEkY = graphBottom - ekFrac * graphH;

      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(curX, graphTop);
      ctx.lineTo(curX, graphBottom);
      ctx.stroke();
      ctx.setLineDash([]);

      // Node: Total Energy
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(curX, graphTop, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Node: Ep
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.arc(curX, curEpY, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Node: Ek
      ctx.fillStyle = '#059669';
      ctx.beginPath();
      ctx.arc(curX, curEkY, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Clean inline graph legend along top-right of plot
      const legendY = graphTop - 12;
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';

      const legStartX = graphLeft + 4;
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(legStartX, legendY - 7, 10, 4);
      ctx.fillText('Ep=mgh', legStartX + 14, legendY - 1);

      ctx.fillStyle = '#059669';
      ctx.fillRect(legStartX + 76, legendY - 7, 10, 4);
      ctx.fillText('Ek=mg(H-h)', legStartX + 90, legendY - 1);

      if (graphW > 260) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(legStartX + 178, legendY - 7, 10, 4);
        ctx.fillText('E=mgH', legStartX + 192, legendY - 1);
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [lang]);

  // Pointer scrubbing on Drop Tower or E-h Graph
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const applyDrag = (mode: 'tower' | 'graph', px: number, py: number) => {
    const L = layoutRef.current;
    const H = simRef.current.H;
    if (mode === 'tower') {
      const frac = 1 - (py - L.towerTop) / Math.max(1, L.towerBottom - L.towerTop);
      setHeightDirectly(Math.min(1, Math.max(0, frac)) * H, null);
    } else {
      const frac = (px - L.graphLeft) / Math.max(1, L.graphRight - L.graphLeft);
      setHeightDirectly(Math.min(1, Math.max(0, frac)) * H, null);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getCanvasPoint(e);
    const L = layoutRef.current;
    if (x >= L.towerLeft && x <= L.towerRight && y >= L.towerTop - 20 && y <= L.towerBottom + 20) {
      isDraggingRef.current = 'tower';
      e.currentTarget.setPointerCapture(e.pointerId);
      applyDrag('tower', x, y);
    } else if (x >= L.graphLeft - 10 && x <= L.graphRight + 10 && y >= L.graphTop - 10 && y <= L.graphBottom + 10) {
      isDraggingRef.current = 'graph';
      e.currentTarget.setPointerCapture(e.pointerId);
      applyDrag('graph', x, y);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getCanvasPoint(e);
    const L = layoutRef.current;
    if (isDraggingRef.current) {
      applyDrag(isDraggingRef.current, x, y);
      return;
    }
    const overTower = x >= L.towerLeft && x <= L.towerRight && y >= L.towerTop - 16 && y <= L.towerBottom + 16;
    const overGraph = x >= L.graphLeft && x <= L.graphRight && y >= L.graphTop && y <= L.graphBottom;
    setIsHoverInteractive(overTower || overGraph);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isDraggingRef.current) {
      isDraggingRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  // Telemetry Calculations
  const fallX = Math.max(0, releaseHeight - currentHeight);
  const eTotal = mass * GRAVITY * releaseHeight;
  const ep = mass * GRAVITY * currentHeight;
  const ek = mass * GRAVITY * fallX;
  const speedV = Math.sqrt(2 * GRAVITY * fallX);
  const epPct = eTotal > 0 ? (ep / eTotal) * 100 : 0;
  const ekPct = eTotal > 0 ? (ek / eTotal) * 100 : 0;
  const ratioText =
    ep < 0.05 ? '∞ : 1' : `${(ek / ep).toFixed(2)} : 1`;

  return (
    <div className="w-full flex-1 flex flex-col lg:flex-row gap-2.5 items-stretch">
      {/* LEFT SIDEBAR: Fixed Control Dock */}
      <aside className="w-full lg:w-[300px] xl:w-[340px] shrink-0 bg-white/95 backdrop-blur-sm border border-sky-200 rounded-2xl shadow-sm p-4 xl:p-5 flex flex-col gap-4 xl:gap-5">
        <div className="flex items-center justify-between border-b border-sky-100 pb-3">
          <h2 className="text-[15px] font-extrabold text-slate-950">
            {UI_TEXT.common.controlsTitle[lang]}
          </h2>
          <span className="font-mono text-xs font-semibold text-sky-700">g = 9.8 m/s²</span>
        </div>

        {/* Sliders */}
        <div className="space-y-4">
          <GreenSlider
            label={UI_TEXT.m1.releaseHeight[lang]}
            value={releaseHeight}
            min={10}
            max={100}
            step={1}
            unit="m"
            onChange={(val) => {
              setReleaseHeight(val);
              setActivePreset(null);
            }}
          />

          <GreenSlider
            label={UI_TEXT.m1.mass[lang]}
            value={mass}
            min={1}
            max={50}
            step={1}
            unit="kg"
            onChange={setMass}
          />

          <GreenSlider
            label={UI_TEXT.m1.heightScrubber[lang]}
            value={currentHeight}
            min={0}
            max={releaseHeight}
            step={0.1}
            decimals={1}
            unit="m"
            minLabel="0 m (C)"
            maxLabel={`${releaseHeight} m (A)`}
            onChange={(val) => setHeightDirectly(val, null)}
          />
        </div>

        {/* One-Click Ratio Finder Presets */}
        <div className="space-y-2 border-t border-sky-100 pt-4">
          <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <Equal className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
            <span>{UI_TEXT.m1.ratioPresetsTitle[lang]}</span>
          </p>
          <div className="grid grid-cols-1 gap-2">
            {(
              [
                { key: 'half', hVal: releaseHeight / 2, label: UI_TEXT.m1.presetHalf[lang] },
                { key: 'third', hVal: releaseHeight / 3, label: UI_TEXT.m1.presetThird[lang] },
                { key: 'quarter', hVal: releaseHeight / 4, label: UI_TEXT.m1.presetQuarter[lang] },
              ] as const
            ).map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => setHeightDirectly(preset.hVal, preset.key)}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  activePreset === preset.key
                    ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                    : 'bg-sky-50/70 hover:bg-sky-100 text-slate-900 border-sky-200'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Playback & Slow-Motion Controls */}
        <div className="space-y-3 border-t border-sky-100 pt-4 mt-auto">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors cursor-pointer"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{isPlaying ? UI_TEXT.common.pause[lang] : UI_TEXT.common.play[lang]}</span>
            </button>
            <button
              type="button"
              onClick={handleDropAgain}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{UI_TEXT.common.replay[lang]}</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span className="inline-flex items-center gap-1">
                <Gauge className="w-3.5 h-3.5 text-sky-700" aria-hidden="true" />
                {UI_TEXT.common.slowMotion[lang]}
              </span>
              <span className="font-mono font-bold text-slate-900">{speed}×</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-sky-50 border border-sky-200 rounded-xl">
              {([0.25, 0.5, 1] as SpeedOption[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setSpeed(opt)}
                  className={`py-1.5 rounded-lg text-xs font-mono font-bold transition-colors cursor-pointer ${
                    speed === opt
                      ? 'bg-sky-700 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  {opt}×
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between text-xs font-semibold text-slate-800 pt-1 cursor-pointer select-none">
            <span>{UI_TEXT.common.autoRepeat[lang]}</span>
            <input
              type="checkbox"
              checked={autoRepeat}
              onChange={(e) => setAutoRepeat(e.target.checked)}
              className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
            />
          </label>
        </div>
      </aside>

      {/* CENTER CANVAS STAGE: Flexible Width */}
      <section className="flex-1 min-w-0 bg-white/95 backdrop-blur-sm border border-sky-200 rounded-2xl shadow-sm p-4 flex flex-col">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 mb-2 border-b border-sky-100">
          <h2 className="text-[15px] font-extrabold text-slate-950">
            {UI_TEXT.m1.stageHeading[lang]}
          </h2>
          <p className="text-xs font-medium text-slate-600">{UI_TEXT.m1.dragHint[lang]}</p>
        </div>

        <div
          ref={containerRef}
          className="relative flex-1 min-h-[480px] lg:min-h-[540px] w-full rounded-xl overflow-hidden border border-sky-100"
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`block w-full h-full touch-none ${
              isHoverInteractive ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
            }`}
          />
        </div>
      </section>

      {/* RIGHT TELEMETRY PANEL */}
      <aside className="w-full lg:w-[295px] xl:w-[330px] shrink-0 bg-white/95 backdrop-blur-sm border border-sky-200 rounded-2xl shadow-sm p-4 xl:p-5 flex flex-col gap-4">
        <div className="border-b border-sky-100 pb-3">
          <h2 className="text-[15px] font-extrabold text-slate-950">
            {UI_TEXT.common.telemetryTitle[lang]}
          </h2>
          <p className="text-xs font-semibold text-emerald-700 mt-0.5">
            {UI_TEXT.common.conservedBadge[lang]}
          </p>
        </div>

        {/* Energy Monitors */}
        <div className="space-y-3">
          {/* Ep */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-sky-800">{UI_TEXT.common.potentialEnergy[lang]}</span>
              <span className="font-mono tabular-nums text-slate-950">
                {formatEnergy(ep)} ({epPct.toFixed(1)}%)
              </span>
            </div>
            <EnergyBar
              percent={epPct}
              fillClass="fill-sky-600"
              trackClass="fill-sky-100"
              label="Potential Energy"
            />
          </div>

          {/* Ek */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-emerald-800">{UI_TEXT.common.kineticEnergy[lang]}</span>
              <span className="font-mono tabular-nums text-slate-950">
                {formatEnergy(ek)} ({ekPct.toFixed(1)}%)
              </span>
            </div>
            <EnergyBar
              percent={ekPct}
              fillClass="fill-emerald-600"
              trackClass="fill-emerald-100"
              label="Kinetic Energy"
            />
          </div>

          {/* Total Mechanical Energy */}
          <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-900">
              {UI_TEXT.common.totalEnergy[lang]}
            </span>
            <span className="font-mono tabular-nums text-sm font-extrabold text-slate-950">
              {formatEnergy(eTotal)}
            </span>
          </div>
        </div>

        {/* Live Kinematics Grid */}
        <div className="grid grid-cols-2 gap-2.5 border-t border-sky-100 pt-3">
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-600">{UI_TEXT.m1.fallDistance[lang]}</div>
            <div className="font-mono tabular-nums text-sm font-bold text-slate-950 mt-0.5">
              {fallX.toFixed(2)} m
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-600">{UI_TEXT.m1.velocity[lang]}</div>
            <div className="font-mono tabular-nums text-sm font-bold text-emerald-700 mt-0.5">
              {speedV.toFixed(2)} m/s
            </div>
          </div>
          <div className="col-span-2 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 flex items-center justify-between">
            <span className="text-xs font-bold text-amber-950">{UI_TEXT.m1.ratioLabel[lang]}</span>
            <span className="font-mono tabular-nums text-sm font-extrabold text-amber-900">
              {ratioText}
            </span>
          </div>
        </div>

        {/* Live Equation Substitution Card */}
        <div className="border-t border-sky-100 pt-3 space-y-2 mt-auto">
          <h3 className="text-xs font-extrabold text-slate-900">
            {UI_TEXT.m1.eqCardTitle[lang]}
          </h3>
          <div className="p-3 rounded-xl bg-slate-950 text-sky-50 font-mono text-[11.5px] leading-relaxed space-y-1.5 tabular-nums">
            <div className="flex justify-between gap-2">
              <span className="text-sky-300">Ep = mg(H−x)</span>
              <span>
                = {mass}×9.8×{currentHeight.toFixed(1)} = <strong className="text-sky-300">{ep.toFixed(1)} J</strong>
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-emerald-300">Ek = mgx</span>
              <span>
                = {mass}×9.8×{fallX.toFixed(1)} = <strong className="text-emerald-300">{ek.toFixed(1)} J</strong>
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-amber-300">v = √(2gx)</span>
              <span>
                = √(19.6×{fallX.toFixed(1)}) = <strong className="text-amber-200">{speedV.toFixed(2)} m/s</strong>
              </span>
            </div>
            <div className="border-t border-slate-800 pt-1.5 flex justify-between gap-2 text-white font-bold">
              <span>Etotal = Ep + Ek</span>
              <span>= {eTotal.toFixed(1)} J</span>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
