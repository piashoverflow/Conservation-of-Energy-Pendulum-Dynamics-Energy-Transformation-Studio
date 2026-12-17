import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Gauge, MoveRight } from 'lucide-react';
import { GRAVITY, UI_TEXT } from '../data/translations';
import type { Lang } from '../types/studio';
import { GreenSlider } from './GreenSlider';
import { EnergyBar } from './EnergyBar';

interface Module2PendulumProps {
  lang: Lang;
  resetSignal: number;
}

type SpeedOption = 0.25 | 0.5 | 1;

interface TelemetrySnapshot {
  thetaDeg: number;
  h: number;
  v: number;
  ep: number;
  ek: number;
  eth: number;
  eTotal: number;
}

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export function Module2Pendulum({ lang, resetSignal }: Module2PendulumProps) {
  const [initialAngleDeg, setInitialAngleDeg] = useState<number>(40); // 5 to 60 deg
  const [mass, setMass] = useState<number>(2.0); // 0.5 to 10 kg
  const [length, setLength] = useState<number>(1.8); // 0.5 to 3.0 m
  const [dampingPct, setDampingPct] = useState<number>(0); // 0 to 100%
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<SpeedOption>(1);
  const [showVectors, setShowVectors] = useState<boolean>(true);

  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(() => {
    const h0 = 1.8 * (1 - Math.cos(40 * DEG_TO_RAD));
    const e0 = 2.0 * GRAVITY * h0;
    return {
      thetaDeg: 40,
      h: h0,
      v: 0,
      ep: e0,
      ek: 0,
      eth: 0,
      eTotal: e0,
    };
  });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isHoverBob, setIsHoverBob] = useState(false);

  const simRef = useRef({
    theta: 40 * DEG_TO_RAD,
    omega: 0,
    theta0: 40 * DEG_TO_RAD,
    m: 2.0,
    L: 1.8,
    dampingPct: 0,
    eTotal: 2.0 * GRAVITY * 1.8 * (1 - Math.cos(40 * DEG_TO_RAD)),
    eth: 0,
    isPlaying: true,
    speed: 1 as SpeedOption,
    showVectors: true,
    isDragging: false,
    trail: [] as number[],
  });

  const geomRef = useRef({
    pivotX: 250,
    pivotY: 74,
    rodPx: 260,
    bobX: 250,
    bobY: 334,
    bobR: 18,
  });

  const relaunchFromAngle = useCallback((angleDeg: number, mVal: number, lVal: number) => {
    const rad = angleDeg * DEG_TO_RAD;
    const h0 = lVal * (1 - Math.cos(rad));
    const e0 = mVal * GRAVITY * h0;
    simRef.current.theta = rad;
    simRef.current.theta0 = Math.abs(rad);
    simRef.current.omega = 0;
    simRef.current.eTotal = e0;
    simRef.current.eth = 0;
    simRef.current.trail = [rad];
    setTelemetry({
      thetaDeg: angleDeg,
      h: h0,
      v: 0,
      ep: e0,
      ek: 0,
      eth: 0,
      eTotal: e0,
    });
  }, []);

  // Global reset handler
  useEffect(() => {
    if (resetSignal === 0) return;
    setInitialAngleDeg(40);
    setMass(2.0);
    setLength(1.8);
    setDampingPct(0);
    setIsPlaying(true);
    setSpeed(1);
    setShowVectors(true);
    simRef.current.m = 2.0;
    simRef.current.L = 1.8;
    simRef.current.dampingPct = 0;
    simRef.current.isPlaying = true;
    simRef.current.speed = 1;
    simRef.current.showVectors = true;
    relaunchFromAngle(40, 2.0, 1.8);
  }, [resetSignal, relaunchFromAngle]);

  // Sync live toggles without restarting swing
  useEffect(() => {
    simRef.current.isPlaying = isPlaying;
    simRef.current.speed = speed;
    simRef.current.showVectors = showVectors;
    simRef.current.dampingPct = dampingPct;
  }, [isPlaying, speed, showVectors, dampingPct]);

  // When mass or length changes via slider, recalculate energy scale cleanly
  const handleAngleSlider = (val: number) => {
    setInitialAngleDeg(val);
    relaunchFromAngle(val, simRef.current.m, simRef.current.L);
  };

  const handleMassSlider = (val: number) => {
    setMass(val);
    simRef.current.m = val;
    const s = simRef.current;
    const h0 = s.L * (1 - Math.cos(s.theta0));
    s.eTotal = val * GRAVITY * h0;
    const h = s.L * (1 - Math.cos(s.theta));
    const ep = val * GRAVITY * h;
    const ek = 0.5 * val * (s.L * s.omega) * (s.L * s.omega);
    s.eth = s.dampingPct === 0 ? 0 : Math.max(0, s.eTotal - ep - ek);
  };

  const handleLengthSlider = (val: number) => {
    setLength(val);
    simRef.current.L = val;
    relaunchFromAngle(initialAngleDeg, simRef.current.m, val);
  };

  const handleReleaseAgain = () => {
    relaunchFromAngle(initialAngleDeg, mass, length);
    simRef.current.isPlaying = true;
    setIsPlaying(true);
  };

  // Main 60 FPS Canvas & RK4 Physics Loop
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
    let uiAcc = 0;

    // Exact RK4 integrator for damped nonlinear pendulum
    const stepRK4 = (dt: number) => {
      const s = simRef.current;
      const gOverL = GRAVITY / s.L;
      // Map 0..100% slider to realistic viscous damping coefficient c (0 to 0.72 s^-1)
      const c = (s.dampingPct / 100) * 0.72;

      const accel = (th: number, om: number) => -gOverL * Math.sin(th) - c * om;

      const k1t = s.omega;
      const k1o = accel(s.theta, s.omega);

      const k2t = s.omega + 0.5 * dt * k1o;
      const k2o = accel(s.theta + 0.5 * dt * k1t, s.omega + 0.5 * dt * k1o);

      const k3t = s.omega + 0.5 * dt * k2o;
      const k3o = accel(s.theta + 0.5 * dt * k2t, s.omega + 0.5 * dt * k2o);

      const k4t = s.omega + dt * k3o;
      const k4o = accel(s.theta + dt * k3t, s.omega + dt * k3o);

      s.theta += (dt / 6) * (k1t + 2 * k2t + 2 * k3t + k4t);
      s.omega += (dt / 6) * (k1o + 2 * k2o + 2 * k3o + k4o);
    };

    const drawArrow = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      color: string,
      label: string
    ) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (len < 7) return;
      const ang = Math.atan2(dy, dx);

      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      const head = 8.5;
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - head * Math.cos(ang - 0.42), y2 - head * Math.sin(ang - 0.42));
      ctx.lineTo(x2 - head * Math.cos(ang + 0.42), y2 - head * Math.sin(ang + 0.42));
      ctx.closePath();
      ctx.fill();

      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(label, x2 + Math.cos(ang) * 14, y2 + Math.sin(ang) * 14 + 4);
      ctx.restore();
    };

    const draw = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const s = simRef.current;

      if (s.isPlaying && !s.isDragging) {
        const simDt = rawDt * s.speed;
        const subSteps = 6;
        const hDt = simDt / subSteps;
        for (let i = 0; i < subSteps; i++) {
          stepRK4(hDt);
        }

        // Track subtle trail
        s.trail.push(s.theta);
        if (s.trail.length > 55) s.trail.shift();
      }

      // Compute exact energies
      const h = Math.max(0, s.L * (1 - Math.cos(s.theta)));
      const v = Math.abs(s.L * s.omega);
      const ep = s.m * GRAVITY * h;
      let ek = 0.5 * s.m * v * v;

      // For exact 0% frictionless ideal mode, clamp floating drift so Ep + Ek = Etotal strictly
      let eth = 0;
      if (s.dampingPct === 0) {
        ek = Math.max(0, s.eTotal - ep);
        eth = 0;
      } else {
        eth = Math.max(s.eth, Math.min(s.eTotal, s.eTotal - ep - ek));
        s.eth = eth;
      }

      uiAcc += rawDt;
      if (uiAcc >= 0.032) {
        uiAcc = 0;
        setTelemetry({
          thetaDeg: s.theta * RAD_TO_DEG,
          h,
          v,
          ep,
          ek,
          eth,
          eTotal: s.eTotal,
        });
      }

      // Render Canvas
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // Clean studio sky background
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, '#f8fcff');
      bgGrad.addColorStop(1, '#f0f9ff');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Layout: Pendulum Arena (Left ~66%) + Triple Energy Bar Gauges (Right ~34%)
      const gaugeZoneW = Math.min(240, Math.max(175, width * 0.34));
      const arenaW = Math.max(240, width - gaugeZoneW);
      const pivotX = arenaW * 0.5;
      const pivotY = 58;

      // Visual rod length scales realistically with L (0.5m -> 3.0m)
      const maxRodByHeight = Math.max(140, height - pivotY - 96);
      const maxRodByWidth = Math.max(120, (arenaW * 0.44) / Math.sin(62 * DEG_TO_RAD));
      const maxRod = Math.min(maxRodByHeight, maxRodByWidth);
      const rodPx = maxRod * (0.45 + 0.55 * ((s.L - 0.5) / 2.5));
      const bobR = 13 + ((s.m - 0.5) / 9.5) * 10;

      const bobX = pivotX + rodPx * Math.sin(s.theta);
      const bobY = pivotY + rodPx * Math.cos(s.theta);
      const lowestY = pivotY + rodPx;

      geomRef.current = { pivotX, pivotY, rodPx, bobX, bobY, bobR };

      // Vertical separator before Gauge Zone
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(arenaW, 18);
      ctx.lineTo(arenaW, height - 18);
      ctx.stroke();

      // Overhead ceiling mount beam
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(pivotX - 70, pivotY - 14, 140, 12, 4);
      ctx.fill();

      // Subtle vertical equilibrium line (theta = 0)
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(pivotX, lowestY + 34);
      ctx.stroke();
      ctx.setLineDash([]);

      // Curved Protractor Arc (-60° to +60°)
      const arcR = Math.min(rodPx * 0.52, 118);
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, arcR, Math.PI / 2 - 60 * DEG_TO_RAD, Math.PI / 2 + 60 * DEG_TO_RAD);
      ctx.stroke();

      // Protractor degree ticks
      ctx.font = '600 9.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'center';
      for (let deg = -60; deg <= 60; deg += 15) {
        const a = Math.PI / 2 - deg * DEG_TO_RAD;
        const inner = deg % 30 === 0 ? arcR - 7 : arcR - 4;
        const outer = arcR + 4;
        ctx.strokeStyle = deg === 0 ? '#0284c7' : '#94a3b8';
        ctx.lineWidth = deg === 0 ? 1.8 : 1;
        ctx.beginPath();
        ctx.moveTo(pivotX + Math.cos(a) * inner, pivotY + Math.sin(a) * inner);
        ctx.lineTo(pivotX + Math.cos(a) * outer, pivotY + Math.sin(a) * outer);
        ctx.stroke();

        if (deg % 30 === 0) {
          ctx.fillText(
            `${Math.abs(deg)}°`,
            pivotX + Math.cos(a) * (arcR + 16),
            pivotY + Math.sin(a) * (arcR + 16) + 3
          );
        }
      }

      // Highlighted current angle wedge inside protractor
      if (Math.abs(s.theta) > 0.01) {
        const startA = Math.PI / 2;
        const endA = Math.PI / 2 - s.theta;
        ctx.fillStyle = 'rgba(2, 132, 199, 0.12)';
        ctx.beginPath();
        ctx.moveTo(pivotX, pivotY);
        ctx.arc(pivotX, pivotY, arcR, Math.min(startA, endA), Math.max(startA, endA));
        ctx.closePath();
        ctx.fill();
      }

      // Full swing arc guide (dotted path at bob radius)
      ctx.strokeStyle = 'rgba(14, 165, 233, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.arc(
        pivotX,
        pivotY,
        rodPx,
        Math.PI / 2 - s.theta0,
        Math.PI / 2 + s.theta0
      );
      ctx.stroke();
      ctx.setLineDash([]);

      // Recent motion trail along arc
      if (s.trail.length > 2) {
        for (let i = 1; i < s.trail.length; i++) {
          const alpha = (i / s.trail.length) * 0.45;
          const t1 = s.trail[i - 1];
          const t2 = s.trail[i];
          ctx.strokeStyle = `rgba(5, 150, 105, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(pivotX + rodPx * Math.sin(t1), pivotY + rodPx * Math.cos(t1));
          ctx.lineTo(pivotX + rodPx * Math.sin(t2), pivotY + rodPx * Math.cos(t2));
          ctx.stroke();
        }
      }

      // Horizontal Dashed Datum Line at lowest point (h = 0)
      const datumLeft = Math.max(20, pivotX - rodPx * Math.sin(60 * DEG_TO_RAD) - 18);
      const datumRight = Math.min(arenaW - 20, pivotX + rodPx * Math.sin(60 * DEG_TO_RAD) + 18);
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(datumLeft, lowestY);
      ctx.lineTo(datumRight, lowestY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = '600 11px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
      ctx.fillStyle = '#0369a1';
      ctx.textAlign = 'center';
      ctx.fillText(UI_TEXT.m2.datumLine[lang], pivotX, lowestY + 24);

      // Vertical Rise h indicator from datum line to bob
      if (lowestY - bobY > 8) {
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(bobX, bobY);
        ctx.lineTo(bobX, lowestY);
        ctx.stroke();

        // Small horizontal cap ticks
        ctx.beginPath();
        ctx.moveTo(bobX - 5, lowestY);
        ctx.lineTo(bobX + 5, lowestY);
        ctx.stroke();

        ctx.font = '700 10.5px "JetBrains Mono", monospace';
        ctx.fillStyle = '#0369a1';
        ctx.textAlign = bobX >= pivotX ? 'left' : 'right';
        ctx.fillText(
          `h=${h.toFixed(2)}m`,
          bobX >= pivotX ? bobX + 8 : bobX - 8,
          (bobY + lowestY) / 2 + 3
        );
      }

      // Pendulum Rod / String
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(bobX, bobY);
      ctx.stroke();

      // Pivot bearing pin
      ctx.fillStyle = '#0284c7';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Vectors (Tangential Velocity v & Restoring Force Ft)
      if (s.showVectors) {
        // Unit tangent vector in direction of increasing theta: (cos(theta), -sin(theta))
        const tx = Math.cos(s.theta);
        const ty = -Math.sin(s.theta);

        // Velocity vector proportional to v / vmax
        const h0 = Math.max(0.01, s.L * (1 - Math.cos(Math.max(0.15, s.theta0))));
        const vRef = Math.sqrt(2 * GRAVITY * h0);
        const vSigned = s.L * s.omega;
        const vArrowLen = (vSigned / Math.max(0.5, vRef)) * 66;
        if (Math.abs(vArrowLen) > 5) {
          drawArrow(
            bobX,
            bobY,
            bobX + tx * vArrowLen,
            bobY + ty * vArrowLen,
            '#059669',
            'v'
          );
        }

        // Restoring force Ft = -m g sin(theta) along tangent
        const fArrowLen = -Math.sin(s.theta) * 74;
        if (Math.abs(fArrowLen) > 5) {
          drawArrow(
            bobX,
            bobY,
            bobX + tx * fArrowLen,
            bobY + ty * fArrowLen,
            '#d97706',
            'Ft'
          );
        }
      }

      // Pendulum Bob (Interactive Drag Handle)
      ctx.save();
      ctx.shadowColor = s.isDragging ? 'rgba(5, 150, 105, 0.42)' : 'rgba(2, 132, 199, 0.3)';
      ctx.shadowBlur = s.isDragging ? 16 : 10;
      ctx.shadowOffsetY = 3;

      const bobGrad = ctx.createRadialGradient(
        bobX - bobR * 0.32,
        bobY - bobR * 0.32,
        bobR * 0.14,
        bobX,
        bobY,
        bobR
      );
      bobGrad.addColorStop(0, '#e0f2fe');
      bobGrad.addColorStop(0.5, s.isDragging ? '#059669' : '#0284c7');
      bobGrad.addColorStop(1, '#0f172a');

      ctx.fillStyle = bobGrad;
      ctx.beginPath();
      ctx.arc(bobX, bobY, bobR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(bobX, bobY, bobR, 0, Math.PI * 2);
      ctx.stroke();

      // Subtle dashed drag affordance halo while hovering or dragging
      if (s.isDragging) {
        ctx.strokeStyle = '#059669';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(bobX, bobY, bobR + 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Live angle callout badge next to bob while dragging
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.fillStyle = '#047857';
        ctx.textAlign = 'center';
        ctx.fillText(`θ₀ = ${Math.abs(s.theta * RAD_TO_DEG).toFixed(1)}°`, bobX, bobY - bobR - 12);
      }

      // ================================================================
      // RIGHT ZONE: REAL-TIME TRIPLE ENERGY BAR GAUGES + TOTAL BAR
      // ================================================================
      const gxLeft = arenaW + 16;
      const gxRight = width - 16;
      const gTop = 58;
      const gBottom = height - 62;
      const gHeight = Math.max(140, gBottom - gTop);
      const gWidth = Math.max(120, gxRight - gxLeft);

      ctx.font = '700 12.5px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.fillText(UI_TEXT.m2.gaugeTitle[lang], arenaW + gaugeZoneW / 2, 30);

      // Reference Total Energy Top Dashed Line across all 4 bars
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(gxLeft, gTop);
      ctx.lineTo(gxRight, gTop);
      ctx.stroke();
      ctx.setLineDash([]);

      // Ground baseline for gauges
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(gxLeft, gBottom);
      ctx.lineTo(gxRight, gBottom);
      ctx.stroke();

      const bars = [
        { label: 'Ep', val: ep, color1: '#0284c7', color2: '#38bdf8', bg: '#e0f2fe' },
        { label: 'Ek', val: ek, color1: '#047857', color2: '#10b981', bg: '#d1fae5' },
        { label: 'Eth', val: eth, color1: '#e11d48', color2: '#fb7185', bg: '#ffe4e6' },
        { label: 'Etot', val: s.eTotal, color1: '#0f172a', color2: '#334155', bg: '#e2e8f0' },
      ];

      const barGap = 10;
      const barW = Math.max(22, (gWidth - barGap * (bars.length + 1)) / bars.length);
      const maxVal = Math.max(0.01, s.eTotal);

      bars.forEach((b, idx) => {
        const bx = gxLeft + barGap + idx * (barW + barGap);
        const frac = Math.min(1, Math.max(0, b.val / maxVal));
        const bh = frac * gHeight;

        // Track background
        ctx.fillStyle = b.bg;
        ctx.beginPath();
        ctx.roundRect(bx, gTop, barW, gHeight, [6, 6, 2, 2]);
        ctx.fill();

        // Active filled bar
        if (bh > 1) {
          const bGrad = ctx.createLinearGradient(bx, gBottom - bh, bx, gBottom);
          bGrad.addColorStop(0, b.color2);
          bGrad.addColorStop(1, b.color1);
          ctx.fillStyle = bGrad;
          ctx.beginPath();
          ctx.roundRect(bx, gBottom - bh, barW, bh, [6, 6, 0, 0]);
          ctx.fill();
        }

        // Value readout above or near top
        ctx.font = '700 9.5px "JetBrains Mono", monospace';
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'center';
        const valStr = b.val >= 100 ? b.val.toFixed(0) : b.val.toFixed(1);
        ctx.fillText(`${valStr}J`, bx + barW / 2, gBottom - bh - 5 > gTop + 10 ? gBottom - bh - 6 : gTop - 6);

        // Bar name underneath axis
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.fillStyle = b.color1;
        ctx.fillText(b.label, bx + barW / 2, gBottom + 18);
      });

      // Conservation equation footer under bars
      ctx.font = '600 10.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#334155';
      ctx.textAlign = 'center';
      ctx.fillText('Ep + Ek + Eth = Etotal', arenaW + gaugeZoneW / 2, gBottom + 40);

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [lang]);

  // Direct Mouse/Touch Grab & Pull on Pendulum Bob
  const updateBobFromPointer = (clientX: number, clientY: number, canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const g = geomRef.current;

    const dx = px - g.pivotX;
    const dy = Math.max(12, py - g.pivotY);
    let angleRad = Math.atan2(dx, dy);

    // Clamp between -60 deg and +60 deg
    const maxRad = 60 * DEG_TO_RAD;
    angleRad = Math.max(-maxRad, Math.min(maxRad, angleRad));

    const s = simRef.current;
    s.theta = angleRad;
    s.omega = 0;
    const absDeg = Math.max(5, Math.min(60, Math.abs(angleRad * RAD_TO_DEG)));
    s.theta0 = absDeg * DEG_TO_RAD;
    const h = s.L * (1 - Math.cos(angleRad));
    const e0 = s.m * GRAVITY * h;
    s.eTotal = Math.max(e0, s.m * GRAVITY * s.L * (1 - Math.cos(5 * DEG_TO_RAD)));
    s.eth = 0;
    s.trail = [angleRad];

    setInitialAngleDeg(Math.round(absDeg));
    setTelemetry({
      thetaDeg: angleRad * RAD_TO_DEG,
      h,
      v: 0,
      ep: e0,
      ek: 0,
      eth: 0,
      eTotal: e0,
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const g = geomRef.current;

    const dist = Math.hypot(px - g.bobX, py - g.bobY);
    if (dist <= g.bobR + 28) {
      simRef.current.isDragging = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      updateBobFromPointer(e.clientX, e.clientY, e.currentTarget);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const g = geomRef.current;

    if (simRef.current.isDragging) {
      updateBobFromPointer(e.clientX, e.clientY, e.currentTarget);
      return;
    }

    const dist = Math.hypot(px - g.bobX, py - g.bobY);
    setIsHoverBob(dist <= g.bobR + 24);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (simRef.current.isDragging) {
      simRef.current.isDragging = false;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      // Ensure release angle is at least 5 degrees if dropped near center
      const s = simRef.current;
      if (Math.abs(s.theta) < 5 * DEG_TO_RAD) {
        const sign = s.theta >= 0 ? 1 : -1;
        s.theta = sign * 5 * DEG_TO_RAD;
      }
      s.theta0 = Math.abs(s.theta);
      const h0 = s.L * (1 - Math.cos(s.theta0));
      s.eTotal = s.m * GRAVITY * h0;
      s.eth = 0;
      s.omega = 0;
      s.isPlaying = true;
      setInitialAngleDeg(Math.round(s.theta0 * RAD_TO_DEG));
      setIsPlaying(true);
    }
  };

  // Derived Telemetry
  const h0Max = length * (1 - Math.cos(initialAngleDeg * DEG_TO_RAD));
  const vMaxTheoretical = Math.sqrt(2 * GRAVITY * h0Max);
  const periodT = 2 * Math.PI * Math.sqrt(length / GRAVITY);
  const eTot = Math.max(0.0001, telemetry.eTotal);
  const epPct = (telemetry.ep / eTot) * 100;
  const ekPct = (telemetry.ek / eTot) * 100;
  const ethPct = (telemetry.eth / eTot) * 100;

  return (
    <div className="w-full flex-1 flex flex-col lg:flex-row gap-2.5 items-stretch">
      {/* LEFT SIDEBAR: Fixed Control Dock */}
      <aside className="w-full lg:w-[300px] xl:w-[340px] shrink-0 bg-white/95 backdrop-blur-sm border border-sky-200 rounded-2xl shadow-sm p-4 xl:p-5 flex flex-col gap-4 xl:gap-5">
        <div className="flex items-center justify-between border-b border-sky-100 pb-3">
          <h2 className="text-[15px] font-extrabold text-slate-950">
            {UI_TEXT.common.controlsTitle[lang]}
          </h2>
          <span className="font-mono text-xs font-semibold text-sky-700">RK4 · 240Hz</span>
        </div>

        <div className="space-y-4">
          <GreenSlider
            label={UI_TEXT.m2.initialAngle[lang]}
            value={initialAngleDeg}
            min={5}
            max={60}
            step={1}
            unit="°"
            onChange={handleAngleSlider}
          />

          <GreenSlider
            label={UI_TEXT.m2.bobMass[lang]}
            value={mass}
            min={0.5}
            max={10}
            step={0.5}
            decimals={1}
            unit="kg"
            onChange={handleMassSlider}
          />

          <GreenSlider
            label={UI_TEXT.m2.stringLength[lang]}
            value={length}
            min={0.5}
            max={3.0}
            step={0.1}
            decimals={1}
            unit="m"
            onChange={handleLengthSlider}
          />

          <div className="space-y-2 pt-1">
            <GreenSlider
              label={UI_TEXT.m2.damping[lang]}
              value={dampingPct}
              min={0}
              max={100}
              step={1}
              unit="%"
              minLabel="0% (Ideal)"
              maxLabel="100% (Heavy)"
              onChange={(val) => setDampingPct(val)}
            />
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setDampingPct(0);
                  relaunchFromAngle(initialAngleDeg, mass, length);
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  dampingPct === 0
                    ? 'bg-emerald-600 text-white border-emerald-700'
                    : 'bg-sky-50 text-slate-800 border-sky-200 hover:bg-sky-100'
                }`}
              >
                {UI_TEXT.m2.frictionless[lang]}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDampingPct(35);
                  relaunchFromAngle(initialAngleDeg, mass, length);
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  dampingPct > 0
                    ? 'bg-rose-600 text-white border-rose-700'
                    : 'bg-sky-50 text-slate-800 border-sky-200 hover:bg-sky-100'
                }`}
              >
                {UI_TEXT.m2.realisticDamping[lang]}
              </button>
            </div>
          </div>
        </div>

        {/* Vector Toggle */}
        <label className="flex items-center justify-between gap-2 text-xs font-bold text-slate-800 border-t border-sky-100 pt-3.5 cursor-pointer select-none">
          <span className="inline-flex items-center gap-1.5">
            <MoveRight className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
            <span>{UI_TEXT.m2.showVectors[lang]}</span>
          </span>
          <input
            type="checkbox"
            checked={showVectors}
            onChange={(e) => setShowVectors(e.target.checked)}
            className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
          />
        </label>

        {/* Playback Controls */}
        <div className="space-y-3 border-t border-sky-100 pt-4 mt-auto">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors cursor-pointer"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{isPlaying ? UI_TEXT.common.pause[lang] : UI_TEXT.common.play[lang]}</span>
            </button>
            <button
              type="button"
              onClick={handleReleaseAgain}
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
        </div>
      </aside>

      {/* CENTER CANVAS STAGE */}
      <section className="flex-1 min-w-0 bg-white/95 backdrop-blur-sm border border-sky-200 rounded-2xl shadow-sm p-4 flex flex-col">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 mb-2 border-b border-sky-100">
          <h2 className="text-[15px] font-extrabold text-slate-950">
            {UI_TEXT.m2.stageHeading[lang]}
          </h2>
          <p className="text-xs font-medium text-slate-600">{UI_TEXT.m2.dragHint[lang]}</p>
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
              isHoverBob ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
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

        {/* Energy Bars */}
        <div className="space-y-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-sky-800">{UI_TEXT.common.potentialEnergy[lang]}</span>
              <span className="font-mono tabular-nums text-slate-950">
                {telemetry.ep.toFixed(2)} J ({epPct.toFixed(0)}%)
              </span>
            </div>
            <EnergyBar
              percent={epPct}
              fillClass="fill-sky-600"
              trackClass="fill-sky-100"
              label="Potential Energy"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-emerald-800">{UI_TEXT.common.kineticEnergy[lang]}</span>
              <span className="font-mono tabular-nums text-slate-950">
                {telemetry.ek.toFixed(2)} J ({ekPct.toFixed(0)}%)
              </span>
            </div>
            <EnergyBar
              percent={ekPct}
              fillClass="fill-emerald-600"
              trackClass="fill-emerald-100"
              label="Kinetic Energy"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-rose-700">{UI_TEXT.common.thermalEnergy[lang]}</span>
              <span className="font-mono tabular-nums text-slate-950">
                {telemetry.eth.toFixed(2)} J ({ethPct.toFixed(0)}%)
              </span>
            </div>
            <EnergyBar
              percent={ethPct}
              fillClass="fill-rose-600"
              trackClass="fill-rose-100"
              label="Thermal Heat"
            />
          </div>

          <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-900">
              {UI_TEXT.common.totalEnergy[lang]}
            </span>
            <span className="font-mono tabular-nums text-sm font-extrabold text-slate-950">
              {telemetry.eTotal.toFixed(2)} J
            </span>
          </div>
        </div>

        {/* Live Kinematics Readouts */}
        <div className="grid grid-cols-2 gap-2.5 border-t border-sky-100 pt-3">
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-600">{UI_TEXT.m2.verticalRise[lang]}</div>
            <div className="font-mono tabular-nums text-sm font-bold text-sky-800 mt-0.5">
              {telemetry.h.toFixed(3)} m
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-600">{UI_TEXT.m2.currentAngle[lang]}</div>
            <div className="font-mono tabular-nums text-sm font-bold text-slate-950 mt-0.5">
              {telemetry.thetaDeg.toFixed(1)}°
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-600">{UI_TEXT.m2.instSpeed[lang]}</div>
            <div className="font-mono tabular-nums text-sm font-bold text-emerald-700 mt-0.5">
              {telemetry.v.toFixed(2)} m/s
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-600">{UI_TEXT.m2.maxSpeed[lang]}</div>
            <div className="font-mono tabular-nums text-sm font-bold text-slate-950 mt-0.5">
              {vMaxTheoretical.toFixed(2)} m/s
            </div>
          </div>
          <div className="col-span-2 p-2.5 rounded-xl bg-sky-50/70 border border-sky-200 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">{UI_TEXT.m2.period[lang]}</span>
            <span className="font-mono tabular-nums text-sm font-extrabold text-sky-900">
              {periodT.toFixed(2)} s
            </span>
          </div>
        </div>

        {/* Formula & Conservation Summary */}
        <div className="border-t border-sky-100 pt-3 space-y-2 mt-auto">
          <div className="p-3 rounded-xl bg-slate-950 text-sky-50 font-mono text-[11px] leading-relaxed space-y-1 tabular-nums">
            <div className="text-sky-300">Ep = mgL(1 − cos θ) = {telemetry.ep.toFixed(2)} J</div>
            <div className="text-emerald-300">Ek = ½mv² = {telemetry.ek.toFixed(2)} J</div>
            <div className="text-amber-300">vmax = √(2gh₀) = {vMaxTheoretical.toFixed(2)} m/s</div>
          </div>
          <p className="text-xs font-medium text-slate-700 leading-relaxed bg-sky-50/80 border border-sky-200 rounded-xl p-3">
            {dampingPct === 0 ? UI_TEXT.m2.dampingNoteIdeal[lang] : UI_TEXT.m2.dampingNoteDamped[lang]}
          </p>
        </div>
      </aside>
    </div>
  );
}
