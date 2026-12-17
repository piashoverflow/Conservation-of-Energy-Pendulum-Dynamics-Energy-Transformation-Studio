import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Leaf,
  Flame,
  Zap,
  Droplets,
  Sun,
  Sprout,
  Factory,
  Atom,
  BatteryCharging,
  Gauge,
} from 'lucide-react';
import {
  ENERGY_SYSTEMS,
  EVERYDAY_DEVICE_OVERRIDES,
  UI_TEXT,
} from '../data/translations';
import type {
  EnergyStage,
  EnergySystemId,
  EverydayDevice,
  Lang,
} from '../types/studio';
import { GreenSlider } from './GreenSlider';
import { EnergyBar } from './EnergyBar';

interface Module3EnergyChainsProps {
  lang: Lang;
  resetSignal: number;
}

type SpeedOption = 0.5 | 1 | 1.5;

const SYSTEM_ICONS: Record<EnergySystemId, typeof Droplets> = {
  hydro: Droplets,
  solarWind: Sun,
  biomassGeo: Sprout,
  fossil: Factory,
  nuclear: Atom,
  everyday: BatteryCharging,
};

export function Module3EnergyChains({ lang, resetSignal }: Module3EnergyChainsProps) {
  const [selectedId, setSelectedId] = useState<EnergySystemId>('hydro');
  const [everydayDevice, setEverydayDevice] = useState<EverydayDevice>('motor');
  const [inputPower, setInputPower] = useState<number>(400);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<SpeedOption>(1);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const baseSystem = useMemo(
    () => ENERGY_SYSTEMS.find((s) => s.id === selectedId) ?? ENERGY_SYSTEMS[0],
    [selectedId]
  );

  // Merge Everyday Device override dynamically when selectedId === 'everyday'
  const activeSystem = useMemo(() => {
    if (baseSystem.id !== 'everyday') return baseSystem;
    const ov = EVERYDAY_DEVICE_OVERRIDES[everydayDevice];
    const updatedStages: EnergyStage[] = baseSystem.stages.map((st, idx) =>
      idx === baseSystem.stages.length - 1
        ? {
            ...st,
            title: ov.stageTitle,
            energyForm: ov.stageEnergy,
            color: ov.color,
          }
        : st
    );
    return {
      ...baseSystem,
      usefulPercent: ov.usefulPercent,
      wastePercent: ov.wastePercent,
      usefulLabel: ov.usefulLabel,
      chainFormula: ov.chainFormula,
      stages: updatedStages,
    };
  }, [baseSystem, everydayDevice]);

  // Global reset
  useEffect(() => {
    if (resetSignal === 0) return;
    setSelectedId('hydro');
    setEverydayDevice('motor');
    setInputPower(ENERGY_SYSTEMS[0].defaultInput);
    setIsPlaying(true);
    setSpeed(1);
  }, [resetSignal]);

  const handleSelectSystem = (id: EnergySystemId) => {
    setSelectedId(id);
    const sys = ENERGY_SYSTEMS.find((s) => s.id === id);
    if (sys) {
      setInputPower(sys.defaultInput);
    }
  };

  // Ref for smooth 60 FPS canvas animation
  const animConfigRef = useRef({
    system: activeSystem,
    everydayDevice,
    inputPower,
    isPlaying,
    speed,
    lang,
  });

  useEffect(() => {
    animConfigRef.current = {
      system: activeSystem,
      everydayDevice,
      inputPower,
      isPlaying,
      speed,
      lang,
    };
  }, [activeSystem, everydayDevice, inputPower, isPlaying, speed, lang]);

  // Main 60 FPS Multi-Stage Energy Schematic Canvas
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
    let phase = 0;

    // Helper: draw custom animated vector glyph inside each conversion stage node
    const drawStageGlyph = (
      icon: EnergyStage['icon'],
      cx: number,
      cy: number,
      r: number,
      color: string,
      t: number,
      device: EverydayDevice
    ) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (icon === 'reservoir') {
        // Animated water waves behind dam
        ctx.fillStyle = 'rgba(2, 132, 199, 0.18)';
        ctx.fillRect(-r, -r * 0.2, r * 1.4, r * 1.0);
        ctx.beginPath();
        for (let i = -r; i <= r * 0.4; i += 3) {
          const wy = -r * 0.25 + Math.sin(i * 0.3 + t * 5) * 2.5;
          if (i === -r) ctx.moveTo(i, wy);
          else ctx.lineTo(i, wy);
        }
        ctx.stroke();
        // Dam wall
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.moveTo(r * 0.35, -r * 0.7);
        ctx.lineTo(r * 0.7, -r * 0.7);
        ctx.lineTo(r * 0.9, r * 0.8);
        ctx.lineTo(r * 0.35, r * 0.8);
        ctx.closePath();
        ctx.fill();
      } else if (icon === 'flow') {
        // Diagonal penstock jet streaks
        for (let k = -1; k <= 1; k++) {
          const offset = ((t * 28 + k * 9) % 18) - 9;
          ctx.beginPath();
          ctx.moveTo(-r * 0.7 + offset * 0.4, k * 6 - 3);
          ctx.lineTo(r * 0.2 + offset * 0.4, k * 6 + 3);
          ctx.stroke();
        }
      } else if (icon === 'turbine') {
        // Spinning 4-blade rotor
        ctx.rotate(t * 4.5);
        for (let b = 0; b < 4; b++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.ellipse(r * 0.45, 0, r * 0.42, r * 0.18, 0, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(5, 150, 105, 0.25)';
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, 0, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (icon === 'grid') {
        // Power bolt
        ctx.beginPath();
        ctx.moveTo(2, -r * 0.75);
        ctx.lineTo(-r * 0.45, 2);
        ctx.lineTo(1, 2);
        ctx.lineTo(-2, r * 0.75);
        ctx.lineTo(r * 0.48, -2);
        ctx.lineTo(0, -2);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
      } else if (icon === 'sunWind') {
        // Rotating sun rays
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2);
        ctx.fill();
        ctx.rotate(t * 1.2);
        for (let i = 0; i < 8; i++) {
          ctx.rotate(Math.PI / 4);
          ctx.beginPath();
          ctx.moveTo(r * 0.52, 0);
          ctx.lineTo(r * 0.82, 0);
          ctx.strokeStyle = '#d97706';
          ctx.stroke();
        }
      } else if (icon === 'inverter') {
        // AC sine wave inside box
        ctx.strokeStyle = color;
        ctx.beginPath();
        for (let x = -r * 0.7; x <= r * 0.7; x += 2) {
          const y = Math.sin(x * 0.35 - t * 6) * (r * 0.36);
          if (x === -r * 0.7) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      } else if (icon === 'biomass') {
        // Stylized leaf / organic energy
        ctx.fillStyle = 'rgba(22, 163, 74, 0.22)';
        ctx.beginPath();
        ctx.moveTo(-r * 0.5, r * 0.55);
        ctx.quadraticCurveTo(-r * 0.7, -r * 0.65, r * 0.65, -r * 0.6);
        ctx.quadraticCurveTo(r * 0.6, r * 0.65, -r * 0.5, r * 0.55);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-r * 0.5, r * 0.55);
        ctx.lineTo(r * 0.4, -r * 0.35);
        ctx.stroke();
      } else if (icon === 'boiler') {
        // Animated flame / thermal waves
        const flick = Math.sin(t * 10) * 2;
        ctx.fillStyle = 'rgba(234, 88, 12, 0.24)';
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.72 + flick);
        ctx.quadraticCurveTo(r * 0.68, 0, 0, r * 0.72);
        ctx.quadraticCurveTo(-r * 0.68, 0, 0, -r * 0.72 + flick);
        ctx.fill();
        ctx.stroke();
      } else if (icon === 'coal') {
        // Fuel blocks
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.roundRect(-r * 0.7, 0, r * 0.65, r * 0.55, 3);
        ctx.roundRect(0.5, -r * 0.1, r * 0.65, r * 0.65, 3);
        ctx.roundRect(-r * 0.35, -r * 0.62, r * 0.7, r * 0.55, 3);
        ctx.fill();
      } else if (icon === 'nuclear') {
        // Rotating atomic orbits
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(0, 0, 4, 0, Math.PI * 2);
        ctx.fill();
        for (let k = 0; k < 3; k++) {
          ctx.save();
          ctx.rotate((k * Math.PI) / 3 + t * 1.4);
          ctx.beginPath();
          ctx.ellipse(0, 0, r * 0.78, r * 0.28, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      } else if (icon === 'battery') {
        ctx.strokeRect(-r * 0.7, -r * 0.45, r * 1.25, r * 0.9);
        ctx.fillRect(r * 0.55, -r * 0.2, r * 0.22, r * 0.4);
        const chargeW = r * 0.95;
        ctx.fillStyle = 'rgba(2, 132, 199, 0.25)';
        ctx.fillRect(-r * 0.58, -r * 0.33, chargeW, r * 0.66);
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.fillText('+ −', -r * 0.08, 3.5);
      } else if (icon === 'circuit') {
        // Moving current pulse along wire
        ctx.strokeRect(-r * 0.65, -r * 0.45, r * 1.3, r * 0.9);
        const dotX = -r * 0.65 + (((t * 36) % (r * 1.3)));
        ctx.fillStyle = '#059669';
        ctx.beginPath();
        ctx.arc(dotX, -r * 0.45, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (icon === 'device') {
        if (device === 'motor') {
          ctx.rotate(t * 6.5);
          for (let b = 0; b < 3; b++) {
            ctx.rotate((Math.PI * 2) / 3);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(r * 0.72, 0);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(r * 0.72, 0, 3, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (device === 'bulb') {
          const glow = 0.22 + 0.12 * Math.sin(t * 7);
          ctx.fillStyle = `rgba(245, 158, 11, ${glow})`;
          ctx.beginPath();
          ctx.arc(0, -2, r * 0.82, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#d97706';
          ctx.beginPath();
          ctx.arc(0, -3, r * 0.46, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#475569';
          ctx.fillRect(-5, r * 0.42, 10, 6);
        } else {
          // Heater glowing coils
          ctx.strokeStyle = '#e11d48';
          for (let row = -1; row <= 1; row++) {
            ctx.beginPath();
            for (let x = -r * 0.65; x <= r * 0.65; x += 3) {
              const y = row * 7 + Math.sin(x * 0.7) * 2.5;
              if (x === -r * 0.65) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
          }
        }
      }

      ctx.restore();
    };

    const draw = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const cfg = animConfigRef.current;
      const sys = cfg.system;
      const powerNorm =
        (cfg.inputPower - sys.minInput) / Math.max(1, sys.maxInput - sys.minInput);

      if (cfg.isPlaying) {
        const flowSpeed = (0.75 + powerNorm * 1.15) * cfg.speed;
        phase += rawDt * flowSpeed;
      }

      const usefulVal = (cfg.inputPower * sys.usefulPercent) / 100;
      const wasteVal = (cfg.inputPower * sys.wastePercent) / 100;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // Soft scientific sky-blue studio canvas
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, '#f8fcff');
      bgGrad.addColorStop(1, '#f0f9ff');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle schematic dot grid
      ctx.fillStyle = 'rgba(14, 165, 233, 0.12)';
      for (let gx = 24; gx < width; gx += 28) {
        for (let gy = 24; gy < height; gy += 28) {
          ctx.beginPath();
          ctx.arc(gx, gy, 1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const padX = Math.max(18, width * 0.035);
      const topBannerH = 54;

      // Top Flow Header Strip
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(padX, 14, width - padX * 2, topBannerH, 12);
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 13px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'left';
      ctx.fillText(sys.name[cfg.lang], padX + 14, 36);

      ctx.font = '600 11.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#0369a1';
      ctx.fillText(
        `Ein = ${cfg.inputPower} ${sys.unit}  →  Useful = ${usefulVal.toFixed(1)} ${sys.unit} (${sys.usefulPercent}%)  +  Heat = ${wasteVal.toFixed(1)} ${sys.unit} (${sys.wastePercent}%)`,
        padX + 14,
        55
      );

      // Main Schematic Geometry
      const stageCount = sys.stages.length;
      const stagesAreaLeft = padX + 8;
      const splitAreaW = Math.min(205, Math.max(145, width * 0.25));
      const stagesAreaRight = width - padX - splitAreaW - 22;
      const stagesSpanW = Math.max(220, stagesAreaRight - stagesAreaLeft);

      const flowCenterY = Math.round(height * 0.44);
      const cardW = Math.min(124, Math.max(82, (stagesSpanW - (stageCount - 1) * 26) / stageCount));
      const cardH = 128;
      const gapX = stageCount > 1 ? (stagesSpanW - stageCount * cardW) / (stageCount - 1) : 0;

      const stageCenters: { x: number; y: number }[] = [];
      for (let i = 0; i < stageCount; i++) {
        const cx = stagesAreaLeft + i * (cardW + gapX) + cardW / 2;
        stageCenters.push({ x: cx, y: flowCenterY });
      }

      // Draw Connecting Pipes & Animated Energy Packets between Stages
      const basePipeW = 10 + powerNorm * 10;
      for (let i = 0; i < stageCount - 1; i++) {
        const x1 = stageCenters[i].x + cardW / 2;
        const x2 = stageCenters[i + 1].x - cardW / 2;
        const y = flowCenterY;

        // Pipe outer casing
        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = basePipeW + 4;
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(x1, y);
        ctx.lineTo(x2, y);
        ctx.stroke();

        // Pipe active fluid interior
        const pGrad = ctx.createLinearGradient(x1, y, x2, y);
        pGrad.addColorStop(0, sys.stages[i].color);
        pGrad.addColorStop(1, sys.stages[i + 1].color);
        ctx.strokeStyle = pGrad;
        ctx.lineWidth = basePipeW;
        ctx.globalAlpha = 0.28;
        ctx.beginPath();
        ctx.moveTo(x1, y);
        ctx.lineTo(x2, y);
        ctx.stroke();
        ctx.globalAlpha = 1;

        // Glowing moving energy packets
        const packetCount = 3 + Math.round(powerNorm * 2);
        for (let p = 0; p < packetCount; p++) {
          const frac = (phase * 0.9 + p / packetCount) % 1;
          const px = x1 + frac * (x2 - x1);
          ctx.save();
          ctx.shadowColor = sys.stages[i + 1].color;
          ctx.shadowBlur = 8;
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = sys.stages[i + 1].color;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(px, y, 4.5 + powerNorm * 1.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // Draw Output Sankey Fork from Last Stage to Useful Output (top-right) & Waste Heat (bottom-right)
      const lastStageRightX = stageCenters[stageCount - 1].x + cardW / 2;
      const outputCardX = width - padX - splitAreaW + 10;
      const outputCardW = splitAreaW - 14;
      const usefulY = flowCenterY - 62;
      const wasteY = flowCenterY + 68;
      const usefulCardH = 78;
      const wasteCardH = 74;

      const usefulPipeW = Math.max(5, (sys.usefulPercent / 100) * (basePipeW + 4));
      const wastePipeW = Math.max(4, (sys.wastePercent / 100) * (basePipeW + 4));

      // Helper for cubic bezier point
      const evalBezier = (
        t: number,
        x0: number,
        y0: number,
        cx1: number,
        cy1: number,
        cx2: number,
        cy2: number,
        x3: number,
        y3: number
      ) => {
        const u = 1 - t;
        return {
          x: u * u * u * x0 + 3 * u * u * t * cx1 + 3 * u * t * t * cx2 + t * t * t * x3,
          y: u * u * u * y0 + 3 * u * u * t * cy1 + 3 * u * t * t * cy2 + t * t * t * y3,
        };
      };

      const forkMidX = (lastStageRightX + outputCardX) / 2;

      // 1) Useful Output Curved Conduit (Emerald)
      ctx.strokeStyle = 'rgba(5, 150, 105, 0.25)';
      ctx.lineWidth = usefulPipeW;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lastStageRightX, flowCenterY - 6);
      ctx.bezierCurveTo(forkMidX, flowCenterY - 6, forkMidX, usefulY, outputCardX, usefulY);
      ctx.stroke();

      const usefulPackets = Math.max(2, Math.round((sys.usefulPercent / 100) * 5));
      for (let p = 0; p < usefulPackets; p++) {
        const frac = (phase * 0.85 + p / usefulPackets) % 1;
        const pt = evalBezier(
          frac,
          lastStageRightX,
          flowCenterY - 6,
          forkMidX,
          flowCenterY - 6,
          forkMidX,
          usefulY,
          outputCardX,
          usefulY
        );
        ctx.save();
        ctx.shadowColor = '#059669';
        ctx.shadowBlur = 9;
        ctx.fillStyle = '#10b981';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4.5 + powerNorm * 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // 2) Waste Heat Curved Conduit (Rose-Red)
      ctx.strokeStyle = 'rgba(225, 29, 72, 0.22)';
      ctx.lineWidth = wastePipeW;
      ctx.beginPath();
      ctx.moveTo(lastStageRightX, flowCenterY + 6);
      ctx.bezierCurveTo(forkMidX, flowCenterY + 6, forkMidX, wasteY, outputCardX, wasteY);
      ctx.stroke();

      const wastePackets = Math.max(1, Math.round((sys.wastePercent / 100) * 5));
      for (let p = 0; p < wastePackets; p++) {
        const frac = (phase * 0.72 + p / wastePackets) % 1;
        const pt = evalBezier(
          frac,
          lastStageRightX,
          flowCenterY + 6,
          forkMidX,
          flowCenterY + 6,
          forkMidX,
          wasteY,
          outputCardX,
          wasteY
        );
        ctx.save();
        ctx.shadowColor = '#e11d48';
        ctx.shadowBlur = 7;
        ctx.fillStyle = '#fb7185';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3.8 + powerNorm * 1.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Draw Each Stage Node Card
      sys.stages.forEach((stage, idx) => {
        const { x: cx, y: cy } = stageCenters[idx];
        const left = cx - cardW / 2;
        const top = cy - cardH / 2;

        // If Fossil Fuel furnace stage, render rising animated CO2 greenhouse smoke plume!
        if (sys.co2Plume && idx === 1) {
          for (let s = 0; s < 5; s++) {
            const pFrac = (phase * 0.55 + s * 0.2) % 1;
            const sx = cx + Math.sin(pFrac * 6 + s) * 14;
            const sy = top - 10 - pFrac * 52;
            const sr = 6 + pFrac * 12;
            ctx.fillStyle = `rgba(100, 116, 139, ${(0.34 * (1 - pFrac)).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(sx, sy, sr, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.font = '700 10px "JetBrains Mono", monospace';
          ctx.fillStyle = '#be123c';
          ctx.textAlign = 'center';
          ctx.fillText('CO₂ ↑', cx, top - 10);
        }

        // Card container
        ctx.save();
        ctx.shadowColor = 'rgba(2, 132, 199, 0.12)';
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 4;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(left, top, cardW, cardH, 14);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // Top colored indicator band
        ctx.fillStyle = stage.color;
        ctx.beginPath();
        ctx.roundRect(left + 12, top + 6, cardW - 24, 4, 2);
        ctx.fill();

        // Stage number subtle label
        ctx.font = '700 9.5px "JetBrains Mono", monospace';
        ctx.fillStyle = '#64748b';
        ctx.textAlign = 'left';
        ctx.fillText(`0${idx + 1}`, left + 10, top + 24);

        // Animated Stage Vector Glyph
        drawStageGlyph(stage.icon, cx, top + 52, 22, stage.color, phase, cfg.everydayDevice);

        // Stage Title & Energy Form
        ctx.font = '700 11px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'center';
        ctx.fillText(stage.title[cfg.lang], cx, top + 96, cardW - 10);

        ctx.font = '600 10px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
        ctx.fillStyle = stage.color;
        ctx.fillText(stage.energyForm[cfg.lang], cx, top + 114, cardW - 10);
      });

      // Useful Output Receiver Box (Top-Right)
      ctx.save();
      ctx.fillStyle = '#ecfdf5';
      ctx.strokeStyle = '#059669';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(outputCardX, usefulY - usefulCardH / 2, outputCardW, usefulCardH, 12);
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 11px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
      ctx.fillStyle = '#065f46';
      ctx.textAlign = 'left';
      ctx.fillText(UI_TEXT.m3.canvasUseful[cfg.lang], outputCardX + 10, usefulY - 16, outputCardW - 18);

      ctx.font = '800 15px "JetBrains Mono", monospace';
      ctx.fillStyle = '#047857';
      ctx.fillText(
        `${usefulVal.toFixed(1)} ${sys.unit} (${sys.usefulPercent}%)`,
        outputCardX + 10,
        usefulY + 6,
        outputCardW - 18
      );

      ctx.font = '600 10px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
      ctx.fillStyle = '#065f46';
      ctx.fillText(sys.usefulLabel[cfg.lang], outputCardX + 10, usefulY + 24, outputCardW - 18);
      ctx.restore();

      // Waste Heat Receiver Box (Bottom-Right)
      ctx.save();
      ctx.fillStyle = '#fff1f2';
      ctx.strokeStyle = '#e11d48';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(outputCardX, wasteY - wasteCardH / 2, outputCardW, wasteCardH, 12);
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 11px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
      ctx.fillStyle = '#9f1239';
      ctx.textAlign = 'left';
      ctx.fillText(UI_TEXT.m3.canvasWaste[cfg.lang], outputCardX + 10, wasteY - 14, outputCardW - 18);

      ctx.font = '800 14px "JetBrains Mono", monospace';
      ctx.fillStyle = '#be123c';
      ctx.fillText(
        `${wasteVal.toFixed(1)} ${sys.unit} (${sys.wastePercent}%)`,
        outputCardX + 10,
        wasteY + 7,
        outputCardW - 18
      );

      ctx.font = '600 9.5px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
      ctx.fillStyle = '#9f1239';
      ctx.fillText(sys.wasteLabel[cfg.lang], outputCardX + 10, wasteY + 24, outputCardW - 18);
      ctx.restore();

      // Bottom Conservation Split Bar (100% = Useful + Waste Heat)
      const barY = height - 62;
      const barW = width - padX * 2;
      const barH = 26;
      const usefulBarW = (barW * sys.usefulPercent) / 100;
      const wasteBarW = barW - usefulBarW;

      ctx.font = '700 11px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'left';
      ctx.fillText(
        `${UI_TEXT.m3.canvasInput[cfg.lang]} (100% = ${cfg.inputPower} ${sys.unit})`,
        padX,
        barY - 8
      );

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(padX, barY, barW, barH, 8);
      ctx.clip();

      ctx.fillStyle = '#059669';
      ctx.fillRect(padX, barY, usefulBarW, barH);

      ctx.fillStyle = '#e11d48';
      ctx.fillRect(padX + usefulBarW, barY, wasteBarW, barH);
      ctx.restore();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(padX + usefulBarW, barY);
      ctx.lineTo(padX + usefulBarW, barY + barH);
      ctx.stroke();

      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      if (usefulBarW > 75) {
        ctx.fillText(`${sys.usefulPercent}%`, padX + usefulBarW / 2, barY + 17);
      }
      if (wasteBarW > 65) {
        ctx.fillText(`${sys.wastePercent}%`, padX + usefulBarW + wasteBarW / 2, barY + 17);
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const usefulPower = (inputPower * activeSystem.usefulPercent) / 100;
  const wastePower = (inputPower * activeSystem.wastePercent) / 100;

  // Normalize carbon footprint bar (0 to 900 g/kWh scale)
  const carbonBarPct = Math.min(100, Math.max(3, (activeSystem.carbonGPerKwh / 900) * 100));

  return (
    <div className="w-full flex-1 flex flex-col lg:flex-row gap-2.5 items-stretch">
      {/* LEFT SIDEBAR: Fixed Control Dock */}
      <aside className="w-full lg:w-[300px] xl:w-[340px] shrink-0 bg-white/95 backdrop-blur-sm border border-sky-200 rounded-2xl shadow-sm p-4 xl:p-5 flex flex-col gap-4">
        <div className="border-b border-sky-100 pb-3">
          <h2 className="text-[15px] font-extrabold text-slate-950">
            {UI_TEXT.m3.selectSystem[lang]}
          </h2>
        </div>

        {/* 6 Classic Energy Conversion Systems Selector */}
        <div className="space-y-1.5">
          {ENERGY_SYSTEMS.map((sys) => {
            const Icon = SYSTEM_ICONS[sys.id];
            const isSelected = sys.id === selectedId;
            return (
              <button
                key={sys.id}
                type="button"
                onClick={() => handleSelectSystem(sys.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-sky-700 text-white border-sky-800 shadow-xs'
                    : 'bg-sky-50/60 hover:bg-sky-100/80 text-slate-900 border-sky-200'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isSelected
                        ? 'text-sky-100'
                        : sys.category === 'renewable'
                        ? 'text-emerald-600'
                        : sys.category === 'nonRenewable'
                        ? 'text-rose-600'
                        : 'text-sky-700'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="text-xs font-bold truncate">{sys.shortName[lang]}</span>
                </span>
                <span
                  className={`text-[10.5px] font-semibold shrink-0 ${
                    isSelected
                      ? 'text-sky-100'
                      : sys.category === 'renewable'
                      ? 'text-emerald-700'
                      : sys.category === 'nonRenewable'
                      ? 'text-rose-700'
                      : 'text-sky-800'
                  }`}
                >
                  {sys.category === 'renewable'
                    ? lang === 'bn'
                      ? 'নবায়নযোগ্য'
                      : 'Renewable'
                    : sys.category === 'nonRenewable'
                    ? lang === 'bn'
                      ? 'অনবায়নযোগ্য'
                      : 'Non-Renew.'
                    : lang === 'bn'
                    ? 'ব্যবহারিক'
                    : 'Device'}
                </span>
              </button>
            );
          })}
        </div>

        {/* Sub-device switcher for Everyday Device Chain */}
        {selectedId === 'everyday' && (
          <div className="space-y-1.5 border-t border-sky-100 pt-3">
            <p className="text-xs font-bold text-slate-800">
              {UI_TEXT.m3.deviceLoadLabel[lang]}
            </p>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-sky-50 border border-sky-200 rounded-xl">
              {(['motor', 'bulb', 'heater'] as EverydayDevice[]).map((dev) => (
                <button
                  key={dev}
                  type="button"
                  onClick={() => setEverydayDevice(dev)}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    everydayDevice === dev
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-800 hover:bg-white'
                  }`}
                >
                  {UI_TEXT.m3.devices[dev][lang]}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Input Energy Flow Rate Slider */}
        <div className="border-t border-sky-100 pt-3.5">
          <GreenSlider
            label={UI_TEXT.m3.inputFlowRate[lang]}
            value={inputPower}
            min={activeSystem.minInput}
            max={activeSystem.maxInput}
            step={activeSystem.stepInput}
            unit={activeSystem.unit}
            minLabel={`${activeSystem.minInput} ${activeSystem.unit}`}
            maxLabel={`${activeSystem.maxInput} ${activeSystem.unit}`}
            onChange={setInputPower}
          />
        </div>

        {/* Playback Controls */}
        <div className="space-y-3 border-t border-sky-100 pt-3.5 mt-auto">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors cursor-pointer"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? UI_TEXT.common.pause[lang] : UI_TEXT.common.play[lang]}</span>
          </button>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span className="inline-flex items-center gap-1">
                <Gauge className="w-3.5 h-3.5 text-sky-700" aria-hidden="true" />
                {UI_TEXT.common.slowMotion[lang]}
              </span>
              <span className="font-mono font-bold text-slate-900">{speed}×</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-sky-50 border border-sky-200 rounded-xl">
              {([0.5, 1, 1.5] as SpeedOption[]).map((opt) => (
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
            {UI_TEXT.m3.stageHeading[lang]}
          </h2>
          <span className="text-xs font-bold text-sky-800">
            {activeSystem.categoryLabel[lang]}
          </span>
        </div>

        <div
          ref={containerRef}
          className="relative flex-1 min-h-[480px] lg:min-h-[540px] w-full rounded-xl overflow-hidden border border-sky-100"
        >
          <canvas ref={canvasRef} className="block w-full h-full" />
        </div>
      </section>

      {/* RIGHT TELEMETRY PANEL */}
      <aside className="w-full lg:w-[295px] xl:w-[330px] shrink-0 bg-white/95 backdrop-blur-sm border border-sky-200 rounded-2xl shadow-sm p-4 xl:p-5 flex flex-col gap-4">
        {/* Source Classification Header */}
        <div className="border-b border-sky-100 pb-3 space-y-1.5">
          <div className="text-[11px] font-bold text-slate-500">
            {UI_TEXT.m3.classification[lang]}
          </div>
          <div
            className={`flex items-center gap-2 p-2.5 rounded-xl border font-extrabold text-xs ${
              activeSystem.category === 'renewable'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : activeSystem.category === 'nonRenewable'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-sky-50 border-sky-200 text-sky-900'
            }`}
          >
            {activeSystem.category === 'renewable' ? (
              <Leaf className="w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : activeSystem.category === 'nonRenewable' ? (
              <Flame className="w-4 h-4 shrink-0 text-rose-600" aria-hidden="true" />
            ) : (
              <Zap className="w-4 h-4 shrink-0 text-sky-700" aria-hidden="true" />
            )}
            <span>{activeSystem.categoryLabel[lang]}</span>
          </div>
        </div>

        {/* Transformation Formula */}
        <div className="space-y-1.5">
          <h3 className="text-xs font-extrabold text-slate-900">
            {UI_TEXT.m3.transformationFormula[lang]}
          </h3>
          <div className="p-3 rounded-xl bg-slate-950 text-sky-100 text-xs font-semibold leading-relaxed">
            {activeSystem.chainFormula[lang]}
          </div>
        </div>

        {/* Useful Output vs Waste Heat Breakdown */}
        <div className="space-y-3 border-t border-sky-100 pt-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-emerald-800">{UI_TEXT.m3.usefulOutput[lang]}</span>
              <span className="font-mono tabular-nums text-slate-950">
                {usefulPower.toFixed(1)} {activeSystem.unit} ({activeSystem.usefulPercent}%)
              </span>
            </div>
            <EnergyBar
              percent={activeSystem.usefulPercent}
              fillClass="fill-emerald-600"
              trackClass="fill-emerald-100"
              label="Useful Output Percentage"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-rose-700">{UI_TEXT.m3.wasteHeat[lang]}</span>
              <span className="font-mono tabular-nums text-slate-950">
                {wastePower.toFixed(1)} {activeSystem.unit} ({activeSystem.wastePercent}%)
              </span>
            </div>
            <EnergyBar
              percent={activeSystem.wastePercent}
              fillClass="fill-rose-600"
              trackClass="fill-rose-100"
              label="Waste Heat Percentage"
            />
          </div>
        </div>

        {/* Environmental Impact & Sustainability Scorecard */}
        <div className="space-y-3 border-t border-sky-100 pt-3">
          <h3 className="text-xs font-extrabold text-slate-900">
            {UI_TEXT.m3.impactTitle[lang]}
          </h3>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-slate-700">{UI_TEXT.m3.carbonFootprint[lang]}</span>
              <span className="font-mono tabular-nums text-slate-950">
                {activeSystem.carbonGPerKwh} g/kWh
              </span>
            </div>
            <EnergyBar
              percent={carbonBarPct}
              fillClass={
                activeSystem.carbonRating === 'high'
                  ? 'fill-rose-600'
                  : activeSystem.carbonRating === 'low'
                  ? 'fill-amber-500'
                  : 'fill-emerald-600'
              }
              trackClass="fill-slate-100"
              label="Carbon Footprint"
            />
            <div className="text-[11px] font-semibold text-slate-600">
              {UI_TEXT.m3.carbonRatings[activeSystem.carbonRating][lang]}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-slate-700">{UI_TEXT.m3.sustainability[lang]}</span>
              <span className="font-mono tabular-nums text-emerald-700">
                {activeSystem.sustainabilityScore} / 100
              </span>
            </div>
            <EnergyBar
              percent={activeSystem.sustainabilityScore}
              fillClass={
                activeSystem.sustainabilityScore >= 75
                  ? 'fill-emerald-600'
                  : activeSystem.sustainabilityScore >= 45
                  ? 'fill-amber-500'
                  : 'fill-rose-600'
              }
              trackClass="fill-sky-100"
              label="Sustainability Rating"
            />
          </div>
        </div>

        {/* Scientific Summary Note */}
        <p className="text-xs font-medium text-slate-700 leading-relaxed bg-sky-50/80 border border-sky-200 rounded-xl p-3 mt-auto">
          {activeSystem.summaryNote[lang]}
        </p>
      </aside>
    </div>
  );
}
