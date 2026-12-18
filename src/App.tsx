/*
 * ==============================================================================
 * CRITICAL DEVELOPER & CI/CD REMINDERS:
 * 1. NEVER DELETE .github/workflows/deploy.yml!
 *    This workflow file is strictly required for automated GitHub Pages deployment.
 * 2. UI THEME HARMONY & INTEGRITY:
 *    Always style dropdown menus, buttons, inputs, tabs, checkboxes, and interactive controls
 *    to fit the app's dark Minecraft ember palette:
 *    - Base surfaces: #070505 (bg), #0c0808 (panels), #110c0c (nested cards)
 *    - Borders: #1c1212, #221313, #301614, #521c16
 *    - Accents: #ff7043 (ember orange), #ff8a65, #4db6ac (teal), #9ccc65 (lime)
 *    - Sliders: Non-glowing matte sliders with tactile blocky thumbs
 * 3. NO BUTTON OVERFLOWS OR OVERLAPPING:
 *    Never allow buttons to overflow or overlap adjacent card borders!
 *    Always keep min-w-0 on flex/grid parent containers and inputs, and shrink-0
 *    with whitespace-nowrap on all action buttons.
 * ==============================================================================
 */

import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Sliders, 
  Map as MapIcon, 
  AlertTriangle, 
  Info, 
  HelpCircle, 
  RefreshCw, 
  CheckCircle2, 
  Sparkles, 
  Compass, 
  Activity,
  Layers,
  ChevronRight,
  TrendingUp,
  Award,
  Globe,
  ZoomIn,
  ZoomOut,
  Move,
  MapPin,
  ChevronLeft,
  ChevronUp,
  ChevronDown,
  Trash2,
  Plus,
  Terminal,
  FileText,
  X,
  BarChart2,
  Users,
  Shield,
  ShieldAlert,
  EyeOff,
  Eye,
  Clock,
  Laptop,
  MousePointerClick
} from "lucide-react";
import { EmberSelect } from "./components/EmberSelect";
import { 
  BACKWOODS_DIMENSIONS,
  VANILLA_DIMENSIONS, 
  Biome, 
  ClimatePoint, 
  ClimateRange, 
  getBiomeBounds 
} from "./biomeData";
import {
  logVisitorSession,
  subscribeToVisitorAnalytics,
  isDeviceOptedOut,
  setDeviceOptedOut,
  AnalyticsData
} from "./services/visitorTracking";

// Deterministic seed-based noise sampler matching standard Minecraft-like multi-noise systems
class SimplePerlin {
  private perm: Int32Array;

  constructor(rng: () => number) {
    this.perm = new Int32Array(512);
    const source = Array.from({ length: 256 }, (_, i) => i);
    // Shuffle using the seeded RNG
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const temp = source[i];
      source[i] = source[j];
      source[j] = temp;
    }
    for (let i = 0; i < 256; i++) {
      this.perm[i] = source[i];
      this.perm[i + 256] = source[i];
    }
  }

  private fade(t: number): number {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  private lerp(t: number, a: number, b: number): number {
    return a + t * (b - a);
  }

  private grad(hash: number, x: number, z: number): number {
    const h = hash & 15;
    const u = h < 8 ? x : z;
    const v = h < 4 ? z : (h === 12 || h === 14 ? x : 0);
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
  }

  public sample(x: number, z: number): number {
    const ix = Math.floor(x);
    const iz = Math.floor(z);

    const X = ix & 255;
    const Z = iz & 255;

    const fx = x - ix;
    const fz = z - iz;

    const u = this.fade(fx);
    const w = this.fade(fz);

    const AA = this.perm[this.perm[X] + Z];
    const AB = this.perm[this.perm[X] + Z + 1];
    const BA = this.perm[this.perm[X + 1] + Z];
    const BB = this.perm[this.perm[X + 1] + Z + 1];

    return this.lerp(w,
      this.lerp(u, this.grad(AA, fx, fz), this.grad(BA, fx - 1, fz)),
      this.lerp(u, this.grad(AB, fx, fz - 1), this.grad(BB, fx - 1, fz - 1))
    );
  }
}

class OctavePerlin {
  private samplers: SimplePerlin[];
  private amplitudes: number[];

  constructor(rng: () => number, octavesCount: number) {
    this.samplers = [];
    this.amplitudes = [];
    for (let i = 0; i < octavesCount; i++) {
      this.samplers.push(new SimplePerlin(rng));
      this.amplitudes.push(Math.pow(0.5, i));
    }
  }

  public sample(x: number, z: number): number {
    let total = 0;
    let freq = 1.0;
    let maxAmp = 0;
    for (let i = 0; i < this.samplers.length; i++) {
      total += this.amplitudes[i] * this.samplers[i].sample(x * freq, z * freq);
      maxAmp += this.amplitudes[i];
      freq *= 2.0;
    }
    return total / maxAmp;
  }
}

class DoublePerlin {
  private first: OctavePerlin;
  private second: OctavePerlin;

  constructor(rng: () => number, octavesCount: number) {
    this.first = new OctavePerlin(rng, octavesCount);
    this.second = new OctavePerlin(rng, octavesCount);
  }

  public sample(x: number, z: number): number {
    const v1 = this.first.sample(x, z);
    const v2 = this.second.sample(x + 15.5, z + 15.5);
    return (v1 + v2) * 0.5;
  }
}

const subtleNoise = (x: number, y: number, s: number) => {
  let n = ((x * 374761393 + y * 668265263 + s * 3266489917) >>> 0);
  n = (n ^ (n >> 13)) * 1274126177;
  return (((n ^ (n >> 16)) & 255) / 255);
};

// Precise number input component
function PreciseNumberInput({
  value,
  onChange,
  className = ""
}: {
  value: number;
  onChange: (val: number) => void;
  className?: string;
}) {
  const [tempValue, setTempValue] = useState<string>(value.toString());

  useEffect(() => {
    const parsedTemp = parseFloat(tempValue);
    if (isNaN(parsedTemp) || parsedTemp !== value) {
      setTempValue(value.toString());
    }
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const valStr = e.target.value;
    setTempValue(valStr);
    const parsed = parseFloat(valStr);
    if (!isNaN(parsed)) {
      onChange(parsed);
    }
  };

  const handleBlur = () => {
    const parsed = parseFloat(tempValue);
    if (isNaN(parsed)) {
      setTempValue(value.toString());
    } else {
      setTempValue(parsed.toString());
    }
  };

  return (
    <input
      type="text"
      value={tempValue}
      onChange={handleChange}
      onBlur={handleBlur}
      className={className}
    />
  );
}

// Default custom sandbox biomes (V2 structure, multi-point)
const DEFAULT_SANDBOX_BIOMES: Biome[] = [
  {
    id: "sandbox_valley",
    name: "Sandbox Valley",
    color: "#4db6ac",
    description: "A custom sandbox biome representing a warm, temperate valley.",
    baseRarity: 1.0,
    points: [
      {
        temp: { min: -0.4, max: 0.4 },
        hum: { min: -0.4, max: 0.4 },
        cont: { min: -0.5, max: 0.5 },
        eros: { min: -0.5, max: 0.5 },
        weird: { min: -0.5, max: 0.5 },
        depth: { min: -0.5, max: 0.5 }
      }
    ]
  },
  {
    id: "sandbox_peaks",
    name: "Sandbox Peaks",
    color: "#ff7043",
    description: "A rugged, custom sandbox biome representing sharp, frozen peaks.",
    baseRarity: 0.5,
    points: [
      {
        temp: { min: -1.0, max: -0.3 },
        hum: { min: -0.8, max: -0.2 },
        cont: { min: 0.2, max: 1.0 },
        eros: { min: 0.3, max: 0.9 },
        weird: { min: 0.4, max: 1.0 },
        depth: { min: 0.8, max: 2.0 }
      }
    ]
  }
];

// Helper to calculate 6D climate distance to a specific biome placement point
const calculatePointDistance = (
  t: number, h: number, c: number, e: number, w: number, d: number,
  pt: ClimatePoint
) => {
  // Use midpoint as the representative parameter point coordinate for MultiNoise nearest-neighbor matching
  const midT = (pt.temp.min + pt.temp.max) / 2;
  const midH = (pt.hum.min + pt.hum.max) / 2;
  const midC = (pt.cont.min + pt.cont.max) / 2;
  const midE = (pt.eros.min + pt.eros.max) / 2;
  const midW = (pt.weird.min + pt.weird.max) / 2;
  const midD = (pt.depth.min + pt.depth.max) / 2;

  const dT = t - midT;
  const dH = h - midH;
  const dC = c - midC;
  const dE = e - midE;
  const dW = w - midW;
  const dD = d - midD;

  return Math.sqrt(dT*dT + dH*dH + dC*dC + dE*dE + dW*dW + dD*dD);
};

// Helper to calculate 6D clamped distance (Accurate) to a specific biome placement point
const calculateClampedDistance = (
  t: number, h: number, c: number, e: number, w: number, d: number,
  pt: ClimatePoint
) => {
  const dT = t < pt.temp.min ? pt.temp.min - t : (t > pt.temp.max ? t - pt.temp.max : 0);
  const dH = h < pt.hum.min ? pt.hum.min - h : (h > pt.hum.max ? h - pt.hum.max : 0);
  const dC = c < pt.cont.min ? pt.cont.min - c : (c > pt.cont.max ? c - pt.cont.max : 0);
  const dE = e < pt.eros.min ? pt.eros.min - e : (e > pt.eros.max ? e - pt.eros.max : 0);
  const dW = w < pt.weird.min ? pt.weird.min - w : (w > pt.weird.max ? w - pt.weird.max : 0);
  const dD = d < pt.depth.min ? pt.depth.min - d : (d > pt.depth.max ? d - pt.depth.max : 0);

  let dist = Math.sqrt(dT*dT + dH*dH + dC*dC + dE*dE + dW*dW + dD*dD);
  if (dist === 0) {
    // If inside bounds, use midpoint distance scaled down by 0.001 as a tie-breaker
    const midT = (pt.temp.min + pt.temp.max) / 2;
    const midH = (pt.hum.min + pt.hum.max) / 2;
    const midC = (pt.cont.min + pt.cont.max) / 2;
    const midE = (pt.eros.min + pt.eros.max) / 2;
    const midW = (pt.weird.min + pt.weird.max) / 2;
    const midD = (pt.depth.min + pt.depth.max) / 2;

    const midDT = t - midT;
    const midDH = h - midH;
    const midDC = c - midC;
    const midDE = e - midE;
    const midDW = w - midW;
    const midDD = d - midD;

    const midDist = Math.sqrt(midDT*midDT + midDH*midDH + midDC*midDC + midDE*midDE + midDW*midDW + midDD*midDD);
    dist = midDist * 0.001;
  }
  return dist;
};

// Helper to calculate hypervolume of a 6D point box
const calculatePointVolume = (pt: ClimatePoint) => {
  const dT = Math.max(0.01, pt.temp.max - pt.temp.min);
  const dH = Math.max(0.01, pt.hum.max - pt.hum.min);
  const dC = Math.max(0.01, pt.cont.max - pt.cont.min);
  const dE = Math.max(0.01, pt.eros.max - pt.eros.min);
  const dW = Math.max(0.01, pt.weird.max - pt.weird.min);
  const dD = Math.max(0.01, pt.depth.max - pt.depth.min);
  return dT * dH * dC * dE * dW * dD;
};

// Helper to find the original default base rarity of a biome across all dimensions & sandboxes
const getOriginalBaseRarity = (biomeId: string): number => {
  for (const d of BACKWOODS_DIMENSIONS) {
    const found = d.biomes.find(b => b.id === biomeId);
    if (found) return found.baseRarity;
  }
  for (const d of VANILLA_DIMENSIONS) {
    const found = d.biomes.find(b => b.id === biomeId);
    if (found) return found.baseRarity;
  }
  const foundSandbox = DEFAULT_SANDBOX_BIOMES.find(b => b.id === biomeId);
  if (foundSandbox) return foundSandbox.baseRarity;
  return 1.0;
};

export default function App() {
  // Dimension state: custom Backwoods dimensions, Vanilla, or custom_sandbox
  const [selectedDimensionId, setSelectedDimensionId] = useState<string>("custom_sandbox");
  const [mobileTab, setMobileTab] = useState<"biomes" | "sliders" | "map">("biomes");
  const [dimensionBiomes, setDimensionBiomes] = useState<{ [dimId: string]: Biome[] }>(() => {
    const initial: { [dimId: string]: Biome[] } = {};
    for (const d of BACKWOODS_DIMENSIONS) {
      initial[d.id] = d.biomes;
    }
    for (const d of VANILLA_DIMENSIONS) {
      initial[d.id] = d.biomes;
    }
    
    // Only load the custom sandbox from local storage
    const savedSandbox = localStorage.getItem("sandbox_biomes_v3");
    if (savedSandbox) {
      try {
        initial["custom_sandbox"] = JSON.parse(savedSandbox);
      } catch (e) {
        initial["custom_sandbox"] = DEFAULT_SANDBOX_BIOMES;
      }
    } else {
      initial["custom_sandbox"] = DEFAULT_SANDBOX_BIOMES;
    }
    return initial;
  });

  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [weightInputVal, setWeightInputVal] = useState<string>("");
  const [isDraggingSlider, setIsDraggingSlider] = useState<boolean>(false);
  const [showClimatePresets, setShowClimatePresets] = useState<boolean>(false);
  const [showExporter, setShowExporter] = useState<boolean>(false);
  const [showHelpNoteModal, setShowHelpNoteModal] = useState<boolean>(false);
  const [showStatsModal, setShowStatsModal] = useState<boolean>(false);
  const [trackingOptedOut, setTrackingOptedOut] = useState<boolean>(isDeviceOptedOut);
  const [trackingNotice, setTrackingNotice] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsData>({
    totalVisits: 0,
    uniqueVisitors: 0,
    todayVisits: 0,
    records: [],
    isLive: false
  });

  // Close modals with Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowHelpNoteModal(false);
        setShowStatsModal(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Live Firestore visitor telemetry
  useEffect(() => {
    logVisitorSession();
    const unsubscribe = subscribeToVisitorAnalytics((data) => {
      setAnalytics(data);
    });
    return () => unsubscribe();
  }, []);

  // Double-click handler to stop/resume tracking device
  const handleToggleDeviceTracking = () => {
    const nextState = !trackingOptedOut;
    setTrackingOptedOut(nextState);
    setDeviceOptedOut(nextState);
    if (nextState) {
      setTrackingNotice("Device tracking stopped! Your device is now completely excluded from live visitor logs.");
    } else {
      setTrackingNotice("Device tracking re-enabled. Live telemetry resumed for this device.");
      logVisitorSession();
    }
    setTimeout(() => setTrackingNotice(null), 4000);
  };


  // Release slider drag cleanly even if pointer leaves the input before release
  useEffect(() => {
    if (!isDraggingSlider) {
      document.documentElement.classList.remove("is-grabbing");
      return;
    }
    document.documentElement.classList.add("is-grabbing");
    const stopDragging = () => setIsDraggingSlider(false);
    window.addEventListener("pointerup", stopDragging);
    window.addEventListener("pointercancel", stopDragging);
    window.addEventListener("blur", stopDragging);
    return () => {
      document.documentElement.classList.remove("is-grabbing");
      window.removeEventListener("pointerup", stopDragging);
      window.removeEventListener("pointercancel", stopDragging);
      window.removeEventListener("blur", stopDragging);
    };
  }, [isDraggingSlider]);

  // LocalStorage persistence for ONLY custom sandbox biomes (deferred while dragging slider for 60fps smoothness)
  useEffect(() => {
    if (!isDraggingSlider && dimensionBiomes["custom_sandbox"]) {
      localStorage.setItem("sandbox_biomes_v3", JSON.stringify(dimensionBiomes["custom_sandbox"]));
    }
  }, [dimensionBiomes["custom_sandbox"], isDraggingSlider]);

  const biomes = useMemo(() => {
    return dimensionBiomes[selectedDimensionId] || [];
  }, [dimensionBiomes, selectedDimensionId]);

  const selectedDimension = useMemo(() => {
    const d = BACKWOODS_DIMENSIONS.find(x => x.id === selectedDimensionId) || 
              VANILLA_DIMENSIONS.find(x => x.id === selectedDimensionId);
    if (d) return d;
    if (selectedDimensionId === "custom_sandbox") {
      return {
        id: "custom_sandbox",
        name: "Custom Sandbox",
        description: "Your own custom testing dimension containing your authored biomes.",
        seaLevel: 63,
        defaultBlock: "stone",
        defaultFixed: { temp: 0.0, hum: 0.0, cont: 0.0, eros: 0.0, weird: 0.0, depth: 0.0 }
      };
    }
    return null;
  }, [selectedDimensionId]);

  // Selected biome for manual point details / sliders
  const [selectedBiomeId, setSelectedBiomeId] = useState<string>("sandbox_valley");

  useEffect(() => {
    if (biomes.length > 0) {
      const exists = biomes.some(b => b.id === selectedBiomeId);
      if (!exists) {
        setSelectedBiomeId(biomes[0].id);
      }
    } else {
      setSelectedBiomeId("");
    }
  }, [biomes, selectedBiomeId]);

  // Noise Router Inputs replaced with static constants as the interactive panel was removed
  const routerTemp = 0.0;
  const routerHum = 0.0;
  const routerCont = 0.0;
  const routerEros = 0.0;
  const routerWeird = 0.0;
  const routerDepth = 0.0;

  // Selected Point Index for details slider panel
  const [selectedPointIndex, setSelectedPointIndex] = useState<number>(0);

  useEffect(() => {
    setSelectedPointIndex(0);
  }, [selectedBiomeId]);

  // Selected distance matching algorithm: Clamped Distance (Accurate) vs Midpoint Distance (Experimental)
  const [matchingAlgorithm, setMatchingAlgorithm] = useState<"clamped" | "midpoint">("clamped");

  // Seed settings for 2D Map simulation
  const [seedInput, setSeedInput] = useState<string>("42");

  const simulationSeed = useMemo(() => {
    const trimmed = seedInput.trim();
    if (!trimmed) return 0;
    if (/^[+-]?\d+$/.test(trimmed)) {
      try {
        const big = BigInt(trimmed);
        const MIN_LONG = -9223372036854775808n;
        const MAX_LONG = 9223372036854775807n;
        if (big >= MIN_LONG && big <= MAX_LONG) {
          return Number(big);
        }
      } catch (e) {}
    }
    let hash = 0;
    for (let i = 0; i < trimmed.length; i++) {
      hash = ((hash << 5) - hash) + trimmed.charCodeAt(i);
      hash |= 0;
    }
    return hash;
  }, [seedInput]);

  // Seed-based noise samplers initialized when simulationSeed changes
  const noiseSamplers = useMemo(() => {
    const createRng = (channelSeed: number) => {
      let s = channelSeed;
      return () => {
        s = (s * 1664525 + 1013904223) | 0;
        return (s >>> 0) / 4294967296;
      };
    };

    return {
      temp: new DoublePerlin(createRng(simulationSeed ^ 111111), 3),
      hum: new DoublePerlin(createRng(simulationSeed ^ 222222), 3),
      cont: new DoublePerlin(createRng(simulationSeed ^ 333333), 4),
      eros: new DoublePerlin(createRng(simulationSeed ^ 444444), 3),
      weird: new DoublePerlin(createRng(simulationSeed ^ 555555), 3),
      depth: new DoublePerlin(createRng(simulationSeed ^ 666666), 3),
      river: new DoublePerlin(createRng(simulationSeed ^ 777777), 2),
    };
  }, [simulationSeed]);

  // F3 Diagnostics Input & Parsing removed

  const handleUpdateCustomBiomeColor = (biomeId: string, color: string) => {
    setDimensionBiomes(prev => {
      const current = prev[selectedDimensionId] || [];
      const updated = current.map(b => b.id === biomeId ? { ...b, color } : b);
      return { ...prev, [selectedDimensionId]: updated };
    });
  };

  const handleUpdateCustomBiomeName = (biomeId: string, name: string) => {
    setDimensionBiomes(prev => {
      const current = prev[selectedDimensionId] || [];
      const updated = current.map(b => b.id === biomeId ? { ...b, name } : b);
      return { ...prev, [selectedDimensionId]: updated };
    });
  };

  const handleUpdateCustomBiomeBaseRarity = (biomeId: string, baseRarity: number, changeType?: "common" | "rare" | "multiply", multiplierFactor?: number) => {
    setDimensionBiomes(prev => {
      const current = prev[selectedDimensionId] || [];
      const updated = current.map(b => {
        if (b.id !== biomeId) return b;
        
        // Update points if we are editing sliders
        const updatedPoints = b.points.map((p, pIdx) => {
          if (pIdx !== selectedPointIndex) return p;
          
          if (changeType === "common") {
            // Reset to standard common wide ranges
            return {
              temp: { min: -0.3, max: 0.3 },
              hum: { min: -0.3, max: 0.3 },
              cont: { min: -0.3, max: 0.3 },
              eros: { min: -0.3, max: 0.3 },
              weird: { min: -0.3, max: 0.3 },
              depth: { min: -1.0, max: 1.0 }
            };
          } else if (changeType === "rare") {
            // Tighten to rare narrow ranges
            return {
              temp: { min: -0.1, max: 0.1 },
              hum: { min: -0.1, max: 0.1 },
              cont: { min: 0.4, max: 0.6 },
              eros: { min: 0.3, max: 0.5 },
              weird: { min: 0.2, max: 0.4 },
              depth: { min: -0.5, max: 0.5 }
            };
          } else if (changeType === "multiply" && multiplierFactor !== undefined) {
            // Scale the ranges based on multiplier factor
            const scaleRange = (range: { min: number, max: number }, factor: number) => {
              const mid = (range.min + range.max) / 2;
              const halfWidth = (range.max - range.min) / 2;
              // Wider if factor > 1 (making it more common/weighty), narrower if factor < 1 (making it more rare)
              const newHalfWidth = Math.max(0.01, halfWidth * factor);
              return {
                min: parseFloat(Math.max(-2.0, Math.min(2.0, mid - newHalfWidth)).toFixed(4)),
                max: parseFloat(Math.max(-2.0, Math.min(2.0, mid + newHalfWidth)).toFixed(4))
              };
            };
            return {
              temp: scaleRange(p.temp, multiplierFactor),
              hum: scaleRange(p.hum, multiplierFactor),
              cont: scaleRange(p.cont, multiplierFactor),
              eros: scaleRange(p.eros, multiplierFactor),
              weird: scaleRange(p.weird, multiplierFactor),
              depth: scaleRange(p.depth, multiplierFactor)
            };
          }
          return p;
        });

        return {
          ...b,
          baseRarity: parseFloat(Math.max(0.0001, Math.min(100.0, baseRarity)).toFixed(4)),
          points: updatedPoints
        };
      });
      return { ...prev, [selectedDimensionId]: updated };
    });
  };

  const handleCommitWeight = (biome: Biome, valStr: string) => {
    const parsed = parseFloat(valStr);
    if (!isNaN(parsed) && parsed > 0) {
      const newWeight = Math.max(0.0001, Math.min(100.0, parsed));
      const currentWeight = biome.baseRarity;
      if (Math.abs(newWeight - currentWeight) > 0.00001) {
        // Calculate multiplier factor based on weight ratio change
        const factor = newWeight / currentWeight;
        handleUpdateCustomBiomeBaseRarity(biome.id, newWeight, "multiply", factor);
      }
    } else {
      // Revert to current biome's weight if invalid input
      setWeightInputVal(biome.baseRarity.toString());
    }
  };

  const handleResetBiomeToDefault = (biomeId: string) => {
    let originalBiome: Biome | undefined;
    for (const d of BACKWOODS_DIMENSIONS) {
      const found = d.biomes.find(b => b.id === biomeId);
      if (found) { originalBiome = found; break; }
    }
    if (!originalBiome) {
      for (const d of VANILLA_DIMENSIONS) {
        const found = d.biomes.find(b => b.id === biomeId);
        if (found) { originalBiome = found; break; }
      }
    }
    if (!originalBiome) {
      originalBiome = DEFAULT_SANDBOX_BIOMES.find(b => b.id === biomeId);
    }

    if (originalBiome) {
      const orig = originalBiome;
      setDimensionBiomes(prev => {
        const current = prev[selectedDimensionId] || [];
        const updated = current.map(b => b.id === biomeId ? { ...b, baseRarity: orig.baseRarity, points: JSON.parse(JSON.stringify(orig.points)) } : b);
        return { ...prev, [selectedDimensionId]: updated };
      });
      setSelectedPointIndex(0);
    }
  };

  const handleApplyPreset = (type: "moderate" | "frequent" | "restored") => {
    if (type === "restored") {
      handleResetBiomeToDefault(selectedBiomeId);
      return;
    }

    setDimensionBiomes(prev => {
      const current = prev[selectedDimensionId] || [];
      const updated = current.map(b => {
        if (b.id !== selectedBiomeId) return b;
        
        const expandDim = (range: { min: number; max: number }, percent: number, minWidth: number) => {
          const center = (range.min + range.max) / 2;
          const halfWidth = (range.max - range.min) / 2;
          const newHalfWidth = Math.max(minWidth, halfWidth * percent);
          return {
            min: parseFloat(Math.max(-2.0, Math.min(2.0, center - newHalfWidth)).toFixed(4)),
            max: parseFloat(Math.max(-2.0, Math.min(2.0, center + newHalfWidth)).toFixed(4))
          };
        };

        const percent = type === "moderate" ? 1.35 : 1.75;
        const minWidth = type === "moderate" ? 0.15 : 0.3;

        return {
          ...b,
          points: b.points.map((p, pIdx) => {
            if (pIdx !== selectedPointIndex) return p;
            return {
              temp: expandDim(p.temp, percent, minWidth),
              hum: expandDim(p.hum, percent, minWidth),
              cont: expandDim(p.cont, percent, minWidth),
              eros: expandDim(p.eros, percent, minWidth),
              weird: expandDim(p.weird, percent, minWidth),
              depth: expandDim(p.depth, percent, minWidth)
            };
          })
        };
      });
      return { ...prev, [selectedDimensionId]: updated };
    });
  };

  const handleApplyClimateTemplate = (templateValues: {
    temp: { min: number; max: number };
    hum: { min: number; max: number };
    cont: { min: number; max: number };
    eros: { min: number; max: number };
    weird: { min: number; max: number };
    depth: { min: number; max: number };
  }) => {
    setDimensionBiomes(prev => {
      const current = prev[selectedDimensionId] || [];
      const updated = current.map(b => {
        if (b.id !== selectedBiomeId) return b;
        return {
          ...b,
          points: b.points.map((p, pIdx) => {
            if (pIdx !== selectedPointIndex) return p;
            return {
              temp: { min: parseFloat(templateValues.temp.min.toFixed(4)), max: parseFloat(templateValues.temp.max.toFixed(4)) },
              hum: { min: parseFloat(templateValues.hum.min.toFixed(4)), max: parseFloat(templateValues.hum.max.toFixed(4)) },
              cont: { min: parseFloat(templateValues.cont.min.toFixed(4)), max: parseFloat(templateValues.cont.max.toFixed(4)) },
              eros: { min: parseFloat(templateValues.eros.min.toFixed(4)), max: parseFloat(templateValues.eros.max.toFixed(4)) },
              weird: { min: parseFloat(templateValues.weird.min.toFixed(4)), max: parseFloat(templateValues.weird.max.toFixed(4)) },
              depth: { min: parseFloat(templateValues.depth.min.toFixed(4)), max: parseFloat(templateValues.depth.max.toFixed(4)) }
            };
          })
        };
      });
      return { ...prev, [selectedDimensionId]: updated };
    });
  };

  const handleAddCustomBiome = () => {
    const current = dimensionBiomes[selectedDimensionId] || [];
    const id = `custom_biome_${Date.now()}`;
    const newBiome: Biome = {
      id,
      name: `Custom Biome ${current.length + 1}`,
      color: `#${Math.floor(Math.random()*16777215).toString(16).padStart(6, '0')}`,
      description: "A custom biome with adjustable 6D climate placement regions.",
      baseRarity: 1.0,
      points: [
        {
          temp: { min: -0.5, max: 0.5 },
          hum: { min: -0.5, max: 0.5 },
          cont: { min: -0.5, max: 0.5 },
          eros: { min: -0.5, max: 0.5 },
          weird: { min: -0.5, max: 0.5 },
          depth: { min: -0.5, max: 0.5 }
        }
      ]
    };
    setDimensionBiomes(prev => {
      const cur = prev[selectedDimensionId] || [];
      return { ...prev, [selectedDimensionId]: [...cur, newBiome] };
    });
    setSelectedBiomeId(id);
  };

  const handleDeleteCustomBiome = (biomeId: string) => {
    setDimensionBiomes(prev => {
      const current = prev[selectedDimensionId] || [];
      const updated = current.filter(b => b.id !== biomeId);
      if (selectedBiomeId === biomeId) {
        setSelectedBiomeId(updated[0]?.id || "");
      }
      return { ...prev, [selectedDimensionId]: updated };
    });
  };

  // Manage Sandbox Biome placement points
  const handleAddPointToSelectedBiome = () => {
    setDimensionBiomes(prev => {
      const current = prev[selectedDimensionId] || [];
      const updated = current.map(b => {
        if (b.id !== selectedBiomeId) return b;
        return {
          ...b,
          points: [
            ...b.points,
            {
              temp: { min: -0.2, max: 0.2 },
              hum: { min: -0.2, max: 0.2 },
              cont: { min: -0.2, max: 0.2 },
              eros: { min: -0.2, max: 0.2 },
              weird: { min: -0.2, max: 0.2 },
              depth: { min: -0.2, max: 0.2 }
            }
          ]
        };
      });
      return { ...prev, [selectedDimensionId]: updated };
    });

    // Select the newly added point
    const currentList = dimensionBiomes[selectedDimensionId] || [];
    const currentBiome = currentList.find(b => b.id === selectedBiomeId);
    if (currentBiome) {
      setSelectedPointIndex(currentBiome.points.length);
    }
  };

  const handleDeletePointFromSelectedBiome = (idx: number) => {
    const currentList = dimensionBiomes[selectedDimensionId] || [];
    const currentBiome = currentList.find(b => b.id === selectedBiomeId);
    if (!currentBiome || currentBiome.points.length <= 1) return;

    setDimensionBiomes(prev => {
      const current = prev[selectedDimensionId] || [];
      const updated = current.map(b => {
        if (b.id !== selectedBiomeId) return b;
        return {
          ...b,
          points: b.points.filter((_, pIdx) => pIdx !== idx)
        };
      });
      return { ...prev, [selectedDimensionId]: updated };
    });
    setSelectedPointIndex(0);
  };

  const handlePointRangeChange = (
    biomeId: string,
    pointIdx: number,
    dim: "temp" | "hum" | "cont" | "eros" | "weird" | "depth",
    bound: "min" | "max",
    val: number
  ) => {
    setDimensionBiomes(prev => {
      const current = prev[selectedDimensionId] || [];
      const updated = current.map(b => {
        if (b.id !== biomeId) return b;
        return {
          ...b,
          points: b.points.map((p, pIdx) => {
            if (pIdx !== pointIdx) return p;
            return {
              ...p,
              [dim]: {
                ...p[dim],
                [bound]: parseFloat(val.toFixed(4))
              }
            };
          })
        };
      });
      return { ...prev, [selectedDimensionId]: updated };
    });
  };

  const handleRestoreDimensionDefaults = () => {
    let defaults: Biome[] = [];
    if (selectedDimensionId === "custom_sandbox") {
      defaults = DEFAULT_SANDBOX_BIOMES;
    } else {
      const dim = BACKWOODS_DIMENSIONS.find(d => d.id === selectedDimensionId) || 
                  VANILLA_DIMENSIONS.find(d => d.id === selectedDimensionId);
      if (dim) {
        defaults = dim.biomes;
      }
    }
    if (defaults.length > 0) {
      setDimensionBiomes(prev => ({
        ...prev,
        [selectedDimensionId]: defaults
      }));
      setSelectedBiomeId(defaults[0]?.id || "");
    }
  };

  // Rarity calculations based on 6D climate point hypervolumes and baseRarity
  const biomeRarities = useMemo(() => {
    let totalScore = 0;
    const items = biomes.map(biome => {
      let totalVolume = 0;
      for (const pt of biome.points) {
        totalVolume += calculatePointVolume(pt);
      }
      const score = totalVolume * biome.baseRarity;
      totalScore += score;
      return {
        id: biome.id,
        name: biome.name,
        color: biome.color,
        volume: totalVolume,
        score
      };
    });

    return items.map(item => {
      const spacePercent = totalScore > 0 ? (item.score / totalScore) * 100 : 0;
      
      // Determine display visual rank
      let rarityLabel = "Common";
      let colorClass = "text-emerald-400";
      if (spacePercent < 0.1) {
        rarityLabel = "Mythic";
        colorClass = "text-fuchsia-400 font-extrabold";
      } else if (spacePercent < 0.5) {
        rarityLabel = "Ultra Rare";
        colorClass = "text-pink-400 font-bold";
      } else if (spacePercent < 2.0) {
        rarityLabel = "Rare";
        colorClass = "text-amber-400 font-semibold";
      } else if (spacePercent < 6.0) {
        rarityLabel = "Uncommon";
        colorClass = "text-sky-400";
      }

      return {
        ...item,
        spacePercent,
        rarityLabel,
        colorClass
      };
    }).sort((a, b) => b.spacePercent - a.spacePercent);
  }, [biomes]);

  // Core distance matching algorithms: matching a query point to all biomes
  const matchingResults = useMemo(() => {
    const list = biomes.map(biome => {
      let minDistance = Infinity;
      let matchedPointIdx = 0;

      biome.points.forEach((pt, idx) => {
        const dist = matchingAlgorithm === "clamped"
          ? calculateClampedDistance(
              routerTemp, routerHum, routerCont, routerEros, routerWeird, routerDepth,
              pt
            )
          : calculatePointDistance(
              routerTemp, routerHum, routerCont, routerEros, routerWeird, routerDepth,
              pt
            );

        if (dist < minDistance) {
          minDistance = dist;
          matchedPointIdx = idx;
        }
      });

      // Map distance [0.0, 2.5] onto similarity percentage
      const similarity = Math.max(0, Math.min(100, (1 - minDistance / 2.0) * 100));

      return {
        biome,
        distance: minDistance,
        similarity,
        matchedPointIdx
      };
    });

    // Sort by distance ascending (closest match first)
    const sorted = [...list].sort((a, b) => a.distance - b.distance);
    return {
      best: sorted[0] || null,
      topMatches: sorted.slice(0, 10)
    };
  }, [biomes, routerTemp, routerHum, routerCont, routerEros, routerWeird, routerDepth, matchingAlgorithm]);

  // Selected biome structure
  const selectedBiome = useMemo(() => {
    return biomes.find(b => b.id === selectedBiomeId) || biomes[0];
  }, [biomes, selectedBiomeId]);

  // Active parameter point details for sliders
  const activePoint = useMemo(() => {
    if (!selectedBiome || selectedBiome.points.length === 0) return null;
    return selectedBiome.points[selectedPointIndex] || selectedBiome.points[0];
  }, [selectedBiome, selectedPointIndex]);

  // Sync weightInputVal when selectedBiome changes or its baseRarity is updated by other actions
  useEffect(() => {
    if (selectedBiome) {
      setWeightInputVal(selectedBiome.baseRarity.toString());
    }
  }, [selectedBiomeId, selectedBiome?.baseRarity]);

  // Canvas visualizer maps
  const [mapMode, setMapMode] = useState<"slice" | "chunkbase">("slice");
  const [xAxisDim, setXAxisDim] = useState<string>("temp");
  const [yAxisDim, setYAxisDim] = useState<string>("hum");

  const [chunkbaseX, setChunkbaseX] = useState<number>(0);
  const [chunkbaseZ, setChunkbaseZ] = useState<number>(0);
  const [chunkbaseZoom, setChunkbaseZoom] = useState<number>(1024);

  const [showOceans, setShowOceans] = useState<boolean>(true);
  const [showRivers, setShowRivers] = useState<boolean>(true);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragStartRef = useRef<{ x: number; y: number; cx: number; cz: number } | null>(null);
  const imageDataRef = useRef<ImageData | null>(null);
  const renderFnRef = useRef<() => void>(() => {});
  const rafIdRef = useRef<number>(0);

  // Hover coordinate inspection state
  const [hoveredCoords, setHoveredCoords] = useState<{
    x: number;
    z: number;
    t: number;
    h: number;
    c: number;
    e: number;
    w: number;
    d: number;
    biomeName: string | null;
    biomeColor: string | null;
    distance: number;
    similarity: number;
  } | null>(null);

  // Helper for computing simulated Multi-Noise values at any given (X, Z) in the world
  const getNoiseAtCoordinates = useCallback((worldX: number, worldZ: number, seed: number) => {
    const t = noiseSamplers.temp.sample(worldX * 0.0035, worldZ * 0.0035);
    const h = noiseSamplers.hum.sample(worldX * 0.0035, worldZ * 0.0035);
    const c = noiseSamplers.cont.sample(worldX * 0.0022, worldZ * 0.0022);
    const e = noiseSamplers.eros.sample(worldX * 0.0032, worldZ * 0.0032);
    const w = noiseSamplers.weird.sample(worldX * 0.0045, worldZ * 0.0045);
    const d = noiseSamplers.depth.sample(worldX * 0.0028, worldZ * 0.0028);
    const riverVal = noiseSamplers.river.sample(worldX * 0.015, worldZ * 0.015);
    return { t, h, c, e, w, d, riverVal };
  }, [noiseSamplers]);

  // Precompute Overworld ocean/river subsets once instead of allocating arrays per pixel
  const overworldWaterLookup = useMemo(() => {
    if (selectedDimensionId !== "overworld") {
      return { oceanBiomes: [] as Biome[], riverBiome: undefined as Biome | undefined, frozenRiverBiome: undefined as Biome | undefined };
    }
    return {
      oceanBiomes: biomes.filter(b => b.id.includes("ocean")),
      riverBiome: biomes.find(b => b.id === "river"),
      frozenRiverBiome: biomes.find(b => b.id === "frozen_river"),
    };
  }, [biomes, selectedDimensionId]);

  // Map arbitrary 6D climate back to closest matching biome
  const getBiomeAtNoise = useCallback((
    t: number, h: number, c: number, e: number, w: number, d: number, riverVal: number
  ) => {
    let bestBiome: Biome | null = null;
    let minDistance = Infinity;

    for (const b of biomes) {
      for (const pt of b.points) {
        const dist = matchingAlgorithm === "clamped"
          ? calculateClampedDistance(t, h, c, e, w, d, pt)
          : calculatePointDistance(t, h, c, e, w, d, pt);
        if (dist < minDistance) {
          minDistance = dist;
          bestBiome = b;
        }
      }
    }

    // Standard water overlays (Oceans & Rivers) - specific to Overworld dimension
    if (selectedDimensionId === "overworld") {
      if (showOceans && c < -0.19) {
        const { oceanBiomes } = overworldWaterLookup;
        let minOceanDist = Infinity;
        let matchedOcean = bestBiome;
        for (const b of oceanBiomes) {
          for (const pt of b.points) {
            const dist = matchingAlgorithm === "clamped"
              ? calculateClampedDistance(t, h, c, e, w, d, pt)
              : calculatePointDistance(t, h, c, e, w, d, pt);
            if (dist < minOceanDist) {
              minOceanDist = dist;
              matchedOcean = b;
            }
          }
        }
        if (matchedOcean) {
          bestBiome = matchedOcean;
        }
      } else if (showRivers && Math.abs(riverVal - 0.5) < 0.045 && c > -0.15) {
        const riverBiome = t < -0.45 ? overworldWaterLookup.frozenRiverBiome : overworldWaterLookup.riverBiome;
        if (riverBiome) bestBiome = riverBiome;
      }
    }

    return bestBiome;
  }, [biomes, showOceans, showRivers, selectedDimensionId, matchingAlgorithm, overworldWaterLookup]);

  // Pre-parse biome RGB to avoid string splitting and parseInt in tight pixel loops
  const biomeRgbMap = useMemo(() => {
    const map = new Map<string, [number, number, number]>();
    for (const b of biomes) {
      const hex = b.color.replace("#", "");
      const r = parseInt(hex.substring(0, 2), 16) || 0;
      const g = parseInt(hex.substring(2, 4), 16) || 0;
      const bv = parseInt(hex.substring(4, 6), 16) || 0;
      map.set(b.id, [r, g, bv]);
    }
    return map;
  }, [biomes]);

  // Keep latest render routine in a ref so continuous slider drags coalesce at 60fps without canceling in-flight frames
  renderFnRef.current = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    if (!imageDataRef.current || imageDataRef.current.width !== width || imageDataRef.current.height !== height) {
      imageDataRef.current = ctx.createImageData(width, height);
    }
    const imgData = imageDataRef.current;
    const data = imgData.data;
    const step = (isDragging || isDraggingSlider) ? 4 : 1;

    if (mapMode === "slice") {
      // 6D Coordinate Slice Projection
      for (let py = 0; py < height; py += step) {
        const valY = 1.0 - (py / height) * 2.0;

        for (let px = 0; px < width; px += step) {
          const valX = -1.0 + (px / width) * 2.0;

          let t = routerTemp;
          let h = routerHum;
          let c = routerCont;
          let e = routerEros;
          let w = routerWeird;
          let d = routerDepth;

          if (xAxisDim === "temp") t = valX;
          else if (xAxisDim === "hum") h = valX;
          else if (xAxisDim === "cont") c = valX;
          else if (xAxisDim === "eros") e = valX;
          else if (xAxisDim === "weird") w = valX;
          else if (xAxisDim === "depth") d = valX;

          if (yAxisDim === "temp") t = valY;
          else if (yAxisDim === "hum") h = valY;
          else if (yAxisDim === "cont") c = valY;
          else if (yAxisDim === "eros") e = valY;
          else if (yAxisDim === "weird") w = valY;
          else if (yAxisDim === "depth") d = valY;

          const matched = getBiomeAtNoise(t, h, c, e, w, d, 0.5);
          const rgb = matched ? (biomeRgbMap.get(matched.id) || [10, 7, 7]) : [10, 7, 7];

          const n = (subtleNoise(px, py, simulationSeed) * 12 - 6) | 0;
          const r_final = Math.max(0, Math.min(255, rgb[0] + n));
          const g_final = Math.max(0, Math.min(255, rgb[1] + n));
          const b_final = Math.max(0, Math.min(255, rgb[2] + n));

          for (let dy = 0; dy < step; dy++) {
            for (let dx = 0; dx < step; dx++) {
              const index = ((py + dy) * width + (px + dx)) * 4;
              if (index < data.length) {
                data[index] = r_final;
                data[index + 1] = g_final;
                data[index + 2] = b_final;
                data[index + 3] = 255;
              }
            }
          }
        }
      }
    } else {
      // Chunkbase 2D World Map Simulation
      for (let py = 0; py < height; py += step) {
        const worldZ = chunkbaseZ + (py - height / 2) * (chunkbaseZoom / height);

        for (let px = 0; px < width; px += step) {
          const worldX = chunkbaseX + (px - width / 2) * (chunkbaseZoom / width);

          const { t, h, c, e, w, d, riverVal } = getNoiseAtCoordinates(worldX, worldZ, simulationSeed);
          const matched = getBiomeAtNoise(t, h, c, e, w, d, riverVal);
          const rgb = matched ? (biomeRgbMap.get(matched.id) || [10, 7, 7]) : [10, 7, 7];

          const n = (subtleNoise(px, py, simulationSeed) * 10 - 5) | 0;
          const r_final = Math.max(0, Math.min(255, rgb[0] + n));
          const g_final = Math.max(0, Math.min(255, rgb[1] + n));
          const b_final = Math.max(0, Math.min(255, rgb[2] + n));

          for (let dy = 0; dy < step; dy++) {
            for (let dx = 0; dx < step; dx++) {
              const index = ((py + dy) * width + (px + dx)) * 4;
              if (index < data.length) {
                data[index] = r_final;
                data[index + 1] = g_final;
                data[index + 2] = b_final;
                data[index + 3] = 255;
              }
            }
          }
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
  };

  useEffect(() => {
    if (!rafIdRef.current) {
      rafIdRef.current = requestAnimationFrame(() => {
        rafIdRef.current = 0;
        renderFnRef.current();
      });
    }
  }, [
    biomes, biomeRgbMap, xAxisDim, yAxisDim, routerTemp, routerHum, routerCont, routerEros, routerWeird, routerDepth,
    mapMode, chunkbaseX, chunkbaseZ, chunkbaseZoom, showOceans, showRivers, simulationSeed,
    getNoiseAtCoordinates, getBiomeAtNoise, isDragging, isDraggingSlider
  ]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = 0;
      }
    };
  }, []);

  // Canvas Interactions
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (mapMode !== "chunkbase") return;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      cx: chunkbaseX,
      cz: chunkbaseZ
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (e.clientX - rect.left) * (canvas.width / rect.width);
    const py = (e.clientY - rect.top) * (canvas.height / rect.height);

    if (px >= 0 && px <= canvas.width && py >= 0 && py <= canvas.height) {
      if (mapMode === "chunkbase") {
        const worldX = Math.round(chunkbaseX + (px - canvas.width / 2) * (chunkbaseZoom / canvas.width));
        const worldZ = Math.round(chunkbaseZ + (py - canvas.height / 2) * (chunkbaseZoom / canvas.height));
        const { t, h, c, e: eros, w, d, riverVal } = getNoiseAtCoordinates(worldX, worldZ, simulationSeed);
        const matched = getBiomeAtNoise(t, h, c, eros, w, d, riverVal);

        let minDistance = Infinity;
        if (matched) {
          matched.points.forEach(pt => {
            const dist = matchingAlgorithm === "clamped"
              ? calculateClampedDistance(t, h, c, eros, w, d, pt)
              : calculatePointDistance(t, h, c, eros, w, d, pt);
            if (dist < minDistance) minDistance = dist;
          });
        }
        const similarity = Math.max(0, Math.min(100, (1 - minDistance / 2.0) * 100));

        setHoveredCoords({
          x: worldX,
          z: worldZ,
          t,
          h,
          c,
          e: eros,
          w,
          d,
          biomeName: matched ? matched.name : "None",
          biomeColor: matched ? matched.color : null,
          distance: minDistance,
          similarity
        });
      } else {
        const valX = -1.0 + (px / canvas.width) * 2.0;
        const valY = 1.0 - (py / canvas.height) * 2.0;

        let t = routerTemp;
        let h = routerHum;
        let c = routerCont;
        let eVal = routerEros;
        let w = routerWeird;
        let d = routerDepth;

        if (xAxisDim === "temp") t = valX;
        else if (xAxisDim === "hum") h = valX;
        else if (xAxisDim === "cont") c = valX;
        else if (xAxisDim === "eros") eVal = valX;
        else if (xAxisDim === "weird") w = valX;
        else if (xAxisDim === "depth") d = valX;

        if (yAxisDim === "temp") t = valY;
        else if (yAxisDim === "hum") h = valY;
        else if (yAxisDim === "cont") c = valY;
        else if (yAxisDim === "eros") eVal = valY;
        else if (yAxisDim === "weird") w = valY;
        else if (yAxisDim === "depth") d = valY;

        const matched = getBiomeAtNoise(t, h, c, eVal, w, d, 0.5);

        let minDistance = Infinity;
        if (matched) {
          matched.points.forEach(pt => {
            const dist = matchingAlgorithm === "clamped"
              ? calculateClampedDistance(t, h, c, eVal, w, d, pt)
              : calculatePointDistance(t, h, c, eVal, w, d, pt);
            if (dist < minDistance) minDistance = dist;
          });
        }
        const similarity = Math.max(0, Math.min(100, (1 - minDistance / 2.0) * 100));

        setHoveredCoords({
          x: parseFloat(valX.toFixed(3)),
          z: parseFloat(valY.toFixed(3)),
          t, h, c, e: eVal, w, d,
          biomeName: matched ? matched.name : "None",
          biomeColor: matched ? matched.color : null,
          distance: minDistance,
          similarity
        });
      }
    }

    if (isDragging && dragStartRef.current) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      const scale = chunkbaseZoom / canvas.width;
      setChunkbaseX(Math.round(dragStartRef.current.cx - dx * scale));
      setChunkbaseZ(Math.round(dragStartRef.current.cz - dy * scale));
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleMouseLeave = () => {
    setIsDragging(false);
    dragStartRef.current = null;
    setHoveredCoords(null);
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-[#070505] bg-[radial-gradient(ellipse_85%_35%_at_50%_0%,rgba(255,112,67,0.055),transparent)] text-[#b4ae9e] font-sans antialiased selection:bg-[#ff7043] selection:text-white overflow-x-hidden">
      
      {/* HEADER SECTION */}
      <header className="border-b border-[#221414] bg-[#0c0808]/95 backdrop-blur-sm py-2 sm:py-3 px-3 sm:px-6 shrink-0">
        <div className="max-w-[1720px] mx-auto w-full flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3 min-w-0">
          <div className="flex flex-col gap-0.5 min-w-0">
            <h1 className="text-base sm:text-xl font-bold tracking-tight text-white leading-tight break-words">
              Backwoods Biome Rarity Calculator
            </h1>
            <p className="hidden sm:block text-[13px] text-[#9b9485] leading-snug">Custom Mod Dimensions & Mojang Multi-Noise 6D Coordinate Matcher</p>
          </div>
          
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto min-w-0">
            {/* HELP NOTE BUTTON: Standard themed button with NO emoji */}
            <button
              type="button"
              onClick={() => setShowHelpNoteModal(true)}
              className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-[13px] bg-[#1a0f0e] hover:bg-[#281614] text-[#ff8a65] hover:text-white border border-[#521c16] hover:border-[#ff7043] px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-lg font-mono font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 max-w-full"
              title="Open multi-noise guide and biome configuration notes"
            >
              <FileText className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#ff7043] shrink-0" />
              <span>Help Note</span>
            </button>
            {/* SECRET BUTTON HIDDEN IN PLAIN SIGHT: Diagnostic telemetry & visitor tracking */}
            <button
              type="button"
              onClick={() => setShowStatsModal(true)}
              className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-[13px] bg-[#110c0c] hover:bg-[#1a0f0e] border border-[#2a1717] hover:border-[#521c16] px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-lg transition-colors cursor-pointer group min-w-0 max-w-full"
              title="Matrix Diagnostic & Visitor Analytics"
            >
              <span className="h-2 w-2 bg-emerald-500 rounded-full group-hover:bg-[#ff7043] transition-colors shrink-0"></span>
              <span className="text-[#b4ae9e] group-hover:text-[#ffab91] font-mono text-xs sm:text-[13px] transition-colors truncate">Precision: 6D Noise Matrix</span>
            </button>
          </div>
        </div>
      </header>

      {/* MOBILE SECTION NAVIGATION BAR (Eliminates excessive vertical scrolling on phones) */}
      <nav className="lg:hidden sticky top-0 z-30 border-b border-[#221414] bg-[#090606]/95 backdrop-blur-sm px-2.5 py-2 shrink-0" aria-label="Mobile workspace sections">
        <div className="grid grid-cols-3 gap-1 bg-[#110c0c] p-1 rounded-xl border border-[#261616] font-mono text-xs">
          <button
            type="button"
            onClick={() => { setMobileTab("biomes"); window.scrollTo({ top: 0 }); }}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg font-bold transition-colors cursor-pointer min-w-0 ${
              mobileTab === "biomes"
                ? "bg-[#ff7043] text-[#080808]"
                : "text-[#9b9485] hover:text-white"
            }`}
          >
            <Layers className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Biomes ({biomes.length})</span>
          </button>
          <button
            type="button"
            onClick={() => { setMobileTab("sliders"); window.scrollTo({ top: 0 }); }}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg font-bold transition-colors cursor-pointer min-w-0 ${
              mobileTab === "sliders"
                ? "bg-[#ff7043] text-[#080808]"
                : "text-[#9b9485] hover:text-white"
            }`}
          >
            <Sliders className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Tune 6D</span>
          </button>
          <button
            type="button"
            onClick={() => { setMobileTab("map"); window.scrollTo({ top: 0 }); }}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg font-bold transition-colors cursor-pointer min-w-0 ${
              mobileTab === "map"
                ? "bg-[#ff7043] text-[#080808]"
                : "text-[#9b9485] hover:text-white"
            }`}
          >
            <MapIcon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Map & Fit</span>
          </button>
        </div>
      </nav>

      {/* CORE CONTENT LAYOUT */}
      <main className="flex-1 w-full max-w-[1720px] mx-auto p-2.5 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-3.5 min-h-0 min-w-0 lg:h-[calc(100vh-70px)] lg:overflow-hidden">
        
        {/* LEFT COLUMN: SELECTION, ROUTER INPUTS, SLIDERS & DIAGNOSTICS (7 COLS) */}
        <section className={`lg:col-span-7 min-w-0 w-full flex-col gap-2.5 sm:gap-3 h-full lg:overflow-y-auto pr-0 lg:pr-2 pb-2 sm:pb-4 ${mobileTab === "map" ? "hidden lg:flex" : "flex"}`}>
          
          {/* DIMENSION SELECTOR & LIST */}
          <div className={`bg-[#0c0808] border border-[#221414] rounded-xl p-2.5 sm:p-4 shadow-[inset_0_1px_0_0_rgba(255,138,101,0.04)] min-w-0 ${mobileTab === "biomes" ? "block" : "hidden lg:block"}`}>
            <div className="bg-[#110c0c] border border-[#261616] p-2.5 sm:p-3 rounded-lg mb-3 min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0">
                <div className="flex flex-col gap-0.5 min-w-0">
                  <label className="text-[13px] text-[#ff7043] font-mono uppercase tracking-wider font-bold">
                    Active Worldgen Dimension
                  </label>
                  {selectedDimension && (
                    <span className="text-xs text-[#8f8879] font-mono break-words">
                      {biomes.length} biome{biomes.length === 1 ? "" : "s"}
                      {selectedDimension.seaLevel !== undefined ? ` · Sea Y=${selectedDimension.seaLevel}` : ""}
                      {selectedDimension.defaultBlock ? ` · ${selectedDimension.defaultBlock}` : ""}
                    </span>
                  )}
                </div>
                <div className="w-full sm:w-80 min-w-0">
                  <EmberSelect
                    ariaLabel="Active Worldgen Dimension"
                    value={selectedDimensionId}
                    onChange={setSelectedDimensionId}
                    groups={[
                      {
                        label: "Backwoods Mod Dimensions",
                        labelColorClass: "text-[#ff7043]",
                        options: [
                          { value: "the_grain", label: "The Grain (6 Biomes)" },
                          { value: "the_petrified_weald", label: "The Petrified Weald (5 Biomes)" },
                          { value: "backwoods", label: "The Backwoods (3 Biomes)" },
                          { value: "the_familiar", label: "The Familiar (8 Biomes)" },
                          { value: "rotting", label: "Rotting (1 Biome)" },
                          { value: "the_still", label: "The Still (1 Biome)" },
                          { value: "the_sub_strata", label: "The Sub Strata (1 Biome)" },
                          { value: "loss", label: "Loss (1 Biome)" },
                        ],
                      },
                      {
                        label: "Vanilla Minecraft Reference",
                        labelColorClass: "text-[#4db6ac]",
                        options: [
                          { value: "overworld", label: "Overworld (53 Biomes)" },
                          { value: "nether", label: "Nether (5 Biomes)" },
                        ],
                      },
                      {
                        label: "Sandbox Arena",
                        labelColorClass: "text-[#ffb74d]",
                        options: [
                          {
                            value: "custom_sandbox",
                            label: `Custom Sandbox (${(dimensionBiomes["custom_sandbox"] || []).length} Biomes)`,
                          },
                        ],
                      },
                    ]}
                  />
                </div>
              </div>
            </div>


            <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3 min-w-0">
              <h2 className="text-sm sm:text-[15px] font-bold tracking-wider uppercase text-white flex items-center gap-2 min-w-0">
                <Sliders className="h-4 w-4 text-[#ff7043] shrink-0" />
                <span className="truncate">Registered Biomes Directory</span>
              </h2>
              {selectedDimensionId === "custom_sandbox" && (
                <div className="flex flex-wrap gap-2">
                  {/* THEME REMINDER: Interactive buttons must use solid ember or emerald styling with #1c1212 borders */}
                  <button 
                    onClick={handleAddCustomBiome}
                    className="text-[13px] text-white hover:bg-[#203a20] transition-colors flex items-center gap-1.5 bg-[#142914] border border-[#235e23] px-3.5 py-1.5 rounded-lg cursor-pointer font-bold font-mono whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#4db6ac]" />
                    Add Biome
                  </button>
                  <button 
                    onClick={handleRestoreDimensionDefaults}
                    className="text-[13px] text-red-300 hover:bg-red-950/30 transition-colors flex items-center gap-1.5 bg-[#1a0c0c] border border-[#5c1a1a] px-3.5 py-1.5 rounded-lg cursor-pointer font-bold font-mono whitespace-nowrap shrink-0"
                    title="Restore default biomes and settings for this dimension"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-red-400" />
                    Reset Sandbox
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto pr-1">
              {biomes.map(b => {
                const isSelected = b.id === selectedBiomeId;
                const rarityInfo = biomeRarities.find(r => r.id === b.id);
                const isEditable = selectedDimensionId === "custom_sandbox";
                return (
                  <div
                    key={b.id}
                    onClick={() => setSelectedBiomeId(b.id)}
                    className={`p-2.5 sm:p-3 rounded-xl text-left border transition-colors flex flex-col justify-between min-w-0 cursor-pointer ${
                      isSelected 
                        ? "bg-[#221010] border-[#ff7043] ring-1 ring-[#ff7043]/25 text-white" 
                        : "bg-[#0e0909] border-[#221515] hover:border-[#472929] hover:bg-[#130c0c] text-[#b4ae9e]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 w-full min-w-0">
                      <div className="flex items-center gap-2 truncate flex-1 min-w-0" onClick={(e) => e.stopPropagation()}>
                        {isEditable ? (
                          <>
                            <input
                              type="color"
                              value={b.color}
                              onChange={(e) => handleUpdateCustomBiomeColor(b.id, e.target.value)}
                              className="w-4 h-4 rounded cursor-pointer border-0 p-0 bg-transparent shrink-0 focus:outline-none"
                              title="Set biome color"
                            />
                            <input
                              type="text"
                              value={b.name}
                              onChange={(e) => handleUpdateCustomBiomeName(b.id, e.target.value)}
                              className="bg-transparent border-b border-transparent hover:border-[#ff7043]/30 focus:border-[#ff7043] text-white font-semibold text-[13px] truncate focus:outline-none w-full py-0.5 font-mono"
                            />
                          </>
                        ) : (
                          <>
                            <span className="w-3 h-3 rounded-full shrink-0 ring-1 ring-white/15" style={{ backgroundColor: b.color }} />
                            <span className="font-semibold text-[13px] truncate font-mono text-white">{b.name}</span>
                          </>
                        )}
                      </div>
                      {isEditable && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteCustomBiome(b.id);
                          }}
                          className="p-1 text-red-400 hover:text-red-300 hover:bg-[#2c1313] rounded-md transition-colors shrink-0 cursor-pointer"
                          title="Delete custom biome"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="text-xs text-[#9b9485] flex items-center justify-between gap-2 mt-1.5 font-mono min-w-0">
                      <span className="truncate">Occurrence:</span>
                      <span className={`font-semibold shrink-0 ${rarityInfo?.colorClass}`}>
                        {rarityInfo ? rarityInfo.spacePercent.toFixed(3) : "0"}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* BIOME CONFIGURATION PLACEMENT POINTS */}
          {selectedBiome && (
            <div className={`bg-[#0c0808] border border-[#221414] rounded-xl p-2.5 sm:p-4 flex-col gap-2.5 sm:gap-3 shadow-[inset_0_1px_0_0_rgba(255,138,101,0.04)] min-w-0 ${mobileTab === "sliders" ? "flex" : "hidden lg:flex"}`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#221414] pb-2.5 gap-2 min-w-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-4 h-4 rounded-full shrink-0 ring-1 ring-white/20" style={{ backgroundColor: selectedBiome.color }} />
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-[15px] font-bold text-white break-words sm:truncate">{selectedBiome.name} Placement Regions</h3>
                    <p className="text-xs sm:text-[13px] text-[#9b9485] font-mono break-words">This biome generates in {selectedBiome.points.length} distinct multi-noise region{selectedBiome.points.length > 1 ? "s" : ""}</p>
                  </div>
                </div>

                {selectedDimensionId === "custom_sandbox" && (
                  <button
                    onClick={handleAddPointToSelectedBiome}
                    className="text-[13px] text-emerald-300 hover:bg-[#203a20] transition-colors bg-[#142914] border border-[#235e23] px-3.5 py-1.5 rounded-lg font-mono cursor-pointer font-bold shrink-0 whitespace-nowrap self-start sm:self-auto"
                  >
                    + Add Region
                  </button>
                )}
              </div>

              {/* Point Tabs */}
              <div className="flex flex-wrap gap-2 border-b border-[#221414] pb-2 min-w-0">
                {selectedBiome.points.map((pt, idx) => {
                  const vol = calculatePointVolume(pt);
                  return (
                    <button
                      key={idx}
                      onClick={() => setSelectedPointIndex(idx)}
                      className={`px-3 py-1.5 text-[13px] font-mono rounded-lg border transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 max-w-full ${
                        selectedPointIndex === idx
                          ? "bg-[#2c1512] text-white border-[#ff7043] font-semibold"
                          : "bg-[#0e0909] text-[#9b9485] border-[#221414] hover:border-[#472929] hover:text-white"
                      }`}
                    >
                      <span>Region #{idx + 1}</span>
                      <span className="text-xs text-[#8c8476]">
                        · Vol {vol.toFixed(4)}
                      </span>
                      {selectedDimensionId === "custom_sandbox" && selectedBiome.points.length > 1 && (
                        <span 
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeletePointFromSelectedBiome(idx);
                          }}
                          className="text-red-400 hover:text-red-300 ml-0.5 font-bold text-sm leading-none"
                          title="Delete region"
                        >
                          ×
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {activePoint ? (
                <div className="flex flex-col gap-3 mt-0.5 min-w-0">
                  
                  {/* Consolidated Generation Weight & Climate Scale Toolbar */}
                  <div className="bg-[#110c0c] border border-[#261616] p-3 rounded-xl flex flex-col gap-2.5 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[13px] font-mono text-[#4db6ac] font-bold uppercase tracking-wider">Weight:</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0.0001"
                          max="100.0"
                          value={weightInputVal}
                          onChange={(e) => setWeightInputVal(e.target.value)}
                          onBlur={() => handleCommitWeight(selectedBiome, weightInputVal)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              handleCommitWeight(selectedBiome, weightInputVal);
                            }
                          }}
                          className="w-20 bg-[#060404] border border-[#2a6b6b]/50 rounded-lg px-2.5 py-1 text-white text-[13px] font-mono text-center focus:outline-none focus:border-[#4db6ac]"
                        />
                        <button
                          onClick={() => handleResetBiomeToDefault(selectedBiome.id)}
                          className="text-[13px] bg-rose-950/40 text-rose-200 hover:bg-rose-950/70 border border-rose-900/60 rounded-lg px-3 py-1 font-mono cursor-pointer transition-colors font-semibold whitespace-nowrap shrink-0"
                          title="Reset biome baseRarity and climate slider values to original defaults"
                        >
                          Reset ({getOriginalBaseRarity(selectedBiome.id).toFixed(2)})
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[13px] font-mono text-[#ff7043] font-bold uppercase mr-1">Scale:</span>
                        <button 
                          onClick={() => handleApplyPreset("moderate")}
                          className="px-3 py-1 rounded-lg bg-[#ff7043] hover:bg-[#ff8a65] text-[#080808] font-bold text-[13px] font-mono transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          title="Expands ranges of this region around its coordinate center to boost generation chance."
                        >
                          Moderate
                        </button>
                        <button 
                          onClick={() => handleApplyPreset("frequent")}
                          className="px-3 py-1 rounded-lg bg-[#d84315] hover:bg-[#ff7043] text-white font-bold text-[13px] font-mono transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          title="Significantly broadens range boundaries of this region to make it common."
                        >
                          Frequent
                        </button>
                        <button 
                          onClick={() => handleApplyPreset("restored")}
                          className="px-3 py-1 rounded-lg bg-[#1d1212] border border-[#ff7043]/25 text-[#a4a090] hover:text-white hover:border-[#ff7043]/60 text-[13px] font-mono transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          title="Restores this biome to original mod repository settings."
                        >
                          Default
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-[#1f1313]">
                      <span className="text-xs font-mono text-[#8c8476] mr-1">Multipliers:</span>
                      <button 
                        onClick={() => handleUpdateCustomBiomeBaseRarity(selectedBiome.id, 1.0, "common")} 
                        className="px-2.5 py-1 bg-[#0d0909] border border-[#261717] hover:border-[#472929] hover:bg-[#191010] text-[#b4ae9e] hover:text-white rounded-md text-xs cursor-pointer font-mono transition-colors whitespace-nowrap shrink-0"
                      >
                        Common (1.0)
                      </button>
                      <button 
                        onClick={() => handleUpdateCustomBiomeBaseRarity(selectedBiome.id, 0.15, "rare")} 
                        className="px-2.5 py-1 bg-[#0d0909] border border-[#261717] hover:border-[#472929] hover:bg-[#191010] text-[#b4ae9e] hover:text-white rounded-md text-xs cursor-pointer font-mono transition-colors whitespace-nowrap shrink-0"
                      >
                        Rare (0.15)
                      </button>
                      <button 
                        onClick={() => {
                          const orig = getOriginalBaseRarity(selectedBiome.id);
                          handleUpdateCustomBiomeBaseRarity(selectedBiome.id, selectedBiome.baseRarity + orig * 1.0, "multiply", 2.0);
                        }} 
                        className="px-2.5 py-1 bg-[#4db6ac]/10 hover:bg-[#4db6ac]/20 border border-[#4db6ac]/30 text-[#4db6ac] rounded-md text-xs cursor-pointer font-mono font-semibold transition-colors whitespace-nowrap shrink-0"
                      >
                        +1.0x
                      </button>
                      <button 
                        onClick={() => {
                          const orig = getOriginalBaseRarity(selectedBiome.id);
                          handleUpdateCustomBiomeBaseRarity(selectedBiome.id, selectedBiome.baseRarity + orig * 0.5, "multiply", 1.5);
                        }} 
                        className="px-2.5 py-1 bg-[#4db6ac]/10 hover:bg-[#4db6ac]/20 border border-[#4db6ac]/30 text-[#4db6ac] rounded-md text-xs cursor-pointer font-mono font-semibold transition-colors whitespace-nowrap shrink-0"
                      >
                        +0.5x
                      </button>
                      <button 
                        onClick={() => {
                          const orig = getOriginalBaseRarity(selectedBiome.id);
                          handleUpdateCustomBiomeBaseRarity(selectedBiome.id, selectedBiome.baseRarity - orig * 0.25, "multiply", 0.75);
                        }} 
                        className="px-2.5 py-1 bg-[#101a18] border border-[#1f4741] hover:bg-[#1a2e2b] text-white rounded-md text-xs cursor-pointer font-mono font-semibold transition-colors whitespace-nowrap shrink-0"
                      >
                        -0.25x
                      </button>
                      <button 
                        onClick={() => {
                          const orig = getOriginalBaseRarity(selectedBiome.id);
                          handleUpdateCustomBiomeBaseRarity(selectedBiome.id, selectedBiome.baseRarity - orig * 0.5, "multiply", 0.5);
                        }} 
                        className="px-2.5 py-1 bg-[#101a18] border border-[#1f4741] hover:bg-[#1a2e2b] text-white rounded-md text-xs cursor-pointer font-mono font-semibold transition-colors whitespace-nowrap shrink-0"
                      >
                        -0.5x
                      </button>
                      <button 
                        onClick={() => {
                          const orig = getOriginalBaseRarity(selectedBiome.id);
                          handleUpdateCustomBiomeBaseRarity(selectedBiome.id, selectedBiome.baseRarity + orig * 2.0, "multiply", 3.0);
                        }} 
                        className="px-2.5 py-1 bg-[#4db6ac]/15 hover:bg-[#4db6ac]/25 border border-[#4db6ac]/35 text-[#4db6ac] rounded-md text-xs cursor-pointer font-mono font-semibold transition-colors whitespace-nowrap shrink-0"
                      >
                        +2.0x
                      </button>
                      <button 
                        onClick={() => {
                          const orig = getOriginalBaseRarity(selectedBiome.id);
                          handleUpdateCustomBiomeBaseRarity(selectedBiome.id, selectedBiome.baseRarity - orig * 0.75, "multiply", 0.25);
                        }} 
                        className="px-2.5 py-1 bg-[#101a18] border border-[#1f4741] hover:bg-[#1a2e2b] text-white rounded-md text-xs cursor-pointer font-mono font-semibold transition-colors whitespace-nowrap shrink-0"
                      >
                        -0.75x
                      </button>
                    </div>
                  </div>

                  {/* Compact, Non-Glowing, Non-Overlapping Sliders Grid */}
                  <div className="grid grid-cols-1 min-[520px]:grid-cols-2 gap-2 sm:gap-2.5">
                    {([
                      { key: "temp", name: "Temperature", colorClass: "text-[#ff8a65]" },
                      { key: "hum", name: "Humidity / Veg", colorClass: "text-[#4db6ac]" },
                      { key: "cont", name: "Continentalness", colorClass: "text-[#9ccc65]" },
                      { key: "eros", name: "Erosion", colorClass: "text-[#64b5f6]" },
                      { key: "weird", name: "Weirdness", colorClass: "text-[#ba68c8]" },
                      { key: "depth", name: "Depth", colorClass: "text-sky-400" },
                    ] as const).map(dim => {
                      const range = activePoint[dim.key];
                      return (
                        <div key={dim.key} className="bg-[#0e0909] border border-[#221414] p-2.5 sm:p-3 rounded-xl font-mono flex flex-col gap-1 sm:gap-1.5 min-w-0">
                          {/* Parameter Header: Name and range display */}
                          <div className="flex items-center justify-between gap-1.5 flex-wrap">
                            <span className={`text-[13px] font-bold uppercase tracking-tight truncate ${dim.colorClass}`}>{dim.name}</span>
                            <span className="text-xs text-[#9b9485] whitespace-nowrap">
                              [{range.min.toFixed(2)} to {range.max.toFixed(2)}]
                            </span>
                          </div>

                          <div className="flex flex-col gap-1.5 text-[13px]">
                            {/* Min bound */}
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs text-[#9b9485] font-bold w-8 sm:w-9 shrink-0">Min:</span>
                              <PreciseNumberInput
                                value={range.min}
                                onChange={(val) => handlePointRangeChange(selectedBiomeId, selectedPointIndex, dim.key, "min", val)}
                                className="w-14 sm:w-16 bg-[#060404] border border-[#421d17] rounded-md px-1.5 py-1 text-white text-center text-[13px] shrink-0 font-mono focus:border-[#ff7043] focus:outline-none"
                              />
                              <input
                                type="range"
                                min="-2.0"
                                max="2.0"
                                step="0.01"
                                value={range.min}
                                onPointerDown={() => setIsDraggingSlider(true)}
                                onBlur={() => setIsDraggingSlider(false)}
                                onChange={(e) => handlePointRangeChange(selectedBiomeId, selectedPointIndex, dim.key, "min", parseFloat(e.target.value))}
                                className="flex-1 min-w-0 w-full"
                              />
                            </div>
                            {/* Max bound */}
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs text-[#9b9485] font-bold w-8 sm:w-9 shrink-0">Max:</span>
                              <PreciseNumberInput
                                value={range.max}
                                onChange={(val) => handlePointRangeChange(selectedBiomeId, selectedPointIndex, dim.key, "max", val)}
                                className="w-14 sm:w-16 bg-[#060404] border border-[#421d17] rounded-md px-1.5 py-1 text-white text-center text-[13px] shrink-0 font-mono focus:border-[#ff7043] focus:outline-none"
                              />
                              <input
                                type="range"
                                min="-2.0"
                                max="2.0"
                                step="0.01"
                                value={range.max}
                                onPointerDown={() => setIsDraggingSlider(true)}
                                onBlur={() => setIsDraggingSlider(false)}
                                onChange={(e) => handlePointRangeChange(selectedBiomeId, selectedPointIndex, dim.key, "max", parseFloat(e.target.value))}
                                className="flex-1 min-w-0 w-full"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Collapsible Utility Panels: Climate Presets & MCreator Exporter */}
                  <div className="flex flex-col gap-2.5 mt-0.5 min-w-0">
                    {/* Presets Accordion */}
                    <div className="bg-[#110c0c] border border-[#261616] rounded-xl overflow-hidden min-w-0">
                      <button
                        type="button"
                        onClick={() => setShowClimatePresets(prev => !prev)}
                        className="w-full px-3 sm:px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#19100f] transition-colors cursor-pointer min-w-0"
                      >
                        <span className="text-xs sm:text-[13px] font-mono text-[#ff7043] font-bold uppercase tracking-wider flex items-center gap-2 min-w-0 flex-1">
                          <Sparkles className="h-4 w-4 text-[#ff7043] shrink-0" />
                          <span className="truncate">Quick Climate Presets (Applies to all 6 sliders)</span>
                        </span>
                        <ChevronDown className={`w-4 h-4 text-[#ff7043] shrink-0 transition-transform ${showClimatePresets ? "rotate-180" : ""}`} />
                      </button>

                      {showClimatePresets && (
                        <div className="p-3 pt-2.5 border-t border-[#221414]">
                          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 sm:grid-cols-3 gap-2.5">
                            {[
                              { name: "Plains-like", desc: "Flat, temperate, moderately dry", tag: "Plains", values: { temp: { min: -0.15, max: 0.15 }, hum: { min: -0.1, max: 0.1 }, cont: { min: 0.1, max: 0.4 }, eros: { min: 0.2, max: 0.6 }, weird: { min: -0.2, max: 0.2 }, depth: { min: 0.0, max: 0.2 } } },
                              { name: "Mountain Peaks", desc: "Cold, dry, rugged slopes", tag: "Peaks", values: { temp: { min: -0.5, max: 0.0 }, hum: { min: -0.3, max: 0.3 }, cont: { min: 0.55, max: 1.0 }, eros: { min: -0.8, max: -0.4 }, weird: { min: 0.3, max: 0.8 }, depth: { min: 0.5, max: 1.5 } } },
                              { name: "Desert Dunes", desc: "Hot, arid sand dunes", tag: "Desert", values: { temp: { min: 0.8, max: 1.5 }, hum: { min: -1.0, max: -0.6 }, cont: { min: 0.2, max: 0.6 }, eros: { min: -0.4, max: 0.2 }, weird: { min: -0.5, max: 0.5 }, depth: { min: -0.1, max: 0.1 } } },
                              { name: "Swampy Wet", desc: "Warm, extremely humid swamp", tag: "Swamp", values: { temp: { min: 0.4, max: 0.8 }, hum: { min: 0.6, max: 1.0 }, cont: { min: -0.1, max: 0.2 }, eros: { min: 0.2, max: 0.6 }, weird: { min: -0.3, max: 0.1 }, depth: { min: -0.2, max: 0.0 } } },
                              { name: "Deep Ocean", desc: "Wet, deep ocean floor", tag: "Ocean", values: { temp: { min: -0.2, max: 0.5 }, hum: { min: -0.5, max: 0.5 }, cont: { min: -1.0, max: -0.25 }, eros: { min: -0.5, max: 0.5 }, weird: { min: -1.0, max: 1.0 }, depth: { min: -1.5, max: -0.8 } } },
                              { name: "Underground Caves", desc: "Cool subterranean cave", tag: "Caves", values: { temp: { min: -0.1, max: 0.1 }, hum: { min: -0.1, max: 0.1 }, cont: { min: 0.2, max: 1.0 }, eros: { min: -0.2, max: 0.2 }, weird: { min: 0.4, max: 1.0 }, depth: { min: -1.5, max: -1.0 } } }
                            ].map(preset => (
                              <button
                                key={preset.name}
                                type="button"
                                onClick={() => handleApplyClimateTemplate(preset.values)}
                                className="px-3 py-2 bg-[#0d0909] border border-[#261616] hover:border-[#ff7043] hover:bg-[#150d0c] rounded-lg text-[13px] text-[#b4ae9e] text-left cursor-pointer transition-colors flex flex-col gap-1 min-w-0"
                                title={preset.desc}
                              >
                                <span className="font-bold text-white flex items-center justify-between gap-1.5 min-w-0">
                                  <span className="truncate">{preset.name}</span>
                                  <span className="text-xs font-mono text-[#ff8a65] shrink-0">{preset.tag}</span>
                                </span>
                                <span className="text-xs text-[#8c8476] leading-tight truncate">{preset.desc}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Exporter Accordion */}
                    <div className="bg-[#110c0c] border border-[#261616] rounded-xl overflow-hidden min-w-0">
                      <button
                        type="button"
                        onClick={() => setShowExporter(prev => !prev)}
                        className="w-full px-3 sm:px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#19100f] transition-colors cursor-pointer min-w-0"
                      >
                        <span className="text-xs sm:text-[13px] font-mono text-[#ff7043] font-bold uppercase tracking-wider flex items-center gap-2 min-w-0 flex-1">
                          <Terminal className="h-4 w-4 text-[#ff7043] shrink-0" />
                          <span className="truncate">MCreator Parameter Exporter</span>
                        </span>
                        <ChevronDown className={`w-4 h-4 text-[#ff7043] shrink-0 transition-transform ${showExporter ? "rotate-180" : ""}`} />
                      </button>

                      {showExporter && (
                        <div className="p-3 pt-2.5 border-t border-[#221414]">
                          <div className="flex flex-wrap items-center justify-between mb-2.5 gap-2">
                            <p className="text-xs text-[#9b9485] leading-relaxed">
                              Click values below to copy for MCreator min/max fields:
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                const jsonStr = JSON.stringify({
                                  temperature: [activePoint.temp.min, activePoint.temp.max],
                                  humidity: [activePoint.hum.min, activePoint.hum.max],
                                  continentalness: [activePoint.cont.min, activePoint.cont.max],
                                  erosion: [activePoint.eros.min, activePoint.eros.max],
                                  weirdness: [activePoint.weird.min, activePoint.weird.max],
                                  depth: [activePoint.depth.min, activePoint.depth.max]
                                }, null, 2);
                                navigator.clipboard.writeText(jsonStr);
                                setCopiedField("json");
                                setTimeout(() => setCopiedField(null), 1500);
                              }}
                              className="text-[13px] bg-[#ff7043]/15 hover:bg-[#ff7043]/25 text-[#ff8a65] border border-[#ff7043]/35 px-3 py-1.5 rounded-lg font-mono font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 whitespace-nowrap"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              {copiedField === "json" ? "Copied!" : "Copy All JSON"}
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[13px] font-mono">
                            {[
                              { label: "Temperature", min: activePoint.temp.min, max: activePoint.temp.max, key: "temp" },
                              { label: "Humidity / Veg", min: activePoint.hum.min, max: activePoint.hum.max, key: "hum" },
                              { label: "Continentalness", min: activePoint.cont.min, max: activePoint.cont.max, key: "cont" },
                              { label: "Erosion", min: activePoint.eros.min, max: activePoint.eros.max, key: "eros" },
                              { label: "Weirdness", min: activePoint.weird.min, max: activePoint.weird.max, key: "weird" },
                              { label: "Depth", min: activePoint.depth.min, max: activePoint.depth.max, key: "depth" }
                            ].map(field => (
                              <div key={field.label} className="bg-[#060404] border border-[#221414] p-2 rounded-lg flex flex-col gap-1.5 justify-between min-w-0">
                                <span className="text-[#b4ae9e] text-xs font-bold">{field.label}:</span>
                                <div className="flex items-center gap-2 justify-between min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard.writeText(field.min.toFixed(4));
                                      setCopiedField(`${field.key}-min`);
                                      setTimeout(() => setCopiedField(null), 1000);
                                    }}
                                    className="flex-1 min-w-0 px-2 py-1 bg-[#120b0b] border border-[#ff7043]/25 hover:border-[#ff7043]/60 text-white rounded-md text-center text-xs transition-colors cursor-pointer font-bold truncate"
                                  >
                                    {copiedField === `${field.key}-min` ? "Copied!" : `Min: ${field.min.toFixed(4)}`}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard.writeText(field.max.toFixed(4));
                                      setCopiedField(`${field.key}-max`);
                                      setTimeout(() => setCopiedField(null), 1000);
                                    }}
                                    className="flex-1 min-w-0 px-2 py-1 bg-[#120b0b] border border-[#ff7043]/25 hover:border-[#ff7043]/60 text-white rounded-md text-center text-xs transition-colors cursor-pointer font-bold truncate"
                                  >
                                    {copiedField === `${field.key}-max` ? "Copied!" : `Max: ${field.max.toFixed(4)}`}
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                </div>
              ) : null}
            </div>
          )}



        </section>

        {/* RIGHT COLUMN: VISUAL MAP & MATCHING RESULTS (5 COLS) */}
        <section className={`lg:col-span-5 min-w-0 w-full flex-col gap-2.5 sm:gap-3 h-full lg:overflow-y-auto pr-0 lg:pr-1.5 pb-2 sm:pb-4 ${mobileTab === "map" ? "flex" : "hidden lg:flex"}`}>
          
          {/* 2D PROJECTION CANVAS */}
          <div className="bg-[#0c0808] border border-[#221414] rounded-xl p-2.5 sm:p-4 flex flex-col gap-2.5 shadow-[inset_0_1px_0_0_rgba(255,138,101,0.04)] min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
              <h2 className="text-sm sm:text-[15px] font-bold tracking-wider uppercase text-white flex items-center gap-2 min-w-0">
                <MapIcon className="h-4 w-4 text-[#ff7043] shrink-0" />
                <span className="truncate">Interactive Visual Map</span>
              </h2>
              <div className="flex bg-[#110c0c] p-1 rounded-lg border border-[#261616] text-[13px] shrink-0 max-w-full">
                <button
                  onClick={() => setMapMode("slice")}
                  className={`px-2.5 sm:px-3 py-1 text-center text-[13px] font-mono rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${mapMode === "slice" ? "bg-[#ff7043] text-[#080808] font-bold" : "text-[#9b9485] hover:text-white"}`}
                >
                  6D Slice
                </button>
                <button
                  onClick={() => setMapMode("chunkbase")}
                  className={`px-2.5 sm:px-3 py-1 text-center text-[13px] font-mono rounded-md font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${mapMode === "chunkbase" ? "bg-[#ff7043] text-[#080808] font-bold" : "text-[#9b9485] hover:text-white"}`}
                >
                  <Globe className="h-3.5 w-3.5 shrink-0" />
                  World
                </button>
              </div>
            </div>

            {/* SEED & ALGORITHM COMPACT GRID */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[13px] min-w-0">
              {/* Seed */}
              <div className="bg-[#110c0c] border border-[#261616] p-2.5 rounded-xl flex flex-col justify-between gap-1.5 min-w-0 overflow-hidden">
                <div className="flex items-center justify-between font-mono min-w-0 gap-1">
                  <label className="text-xs text-[#ff7043] font-bold uppercase tracking-wider block truncate">
                    Seed
                  </label>
                  {seedInput.trim() !== simulationSeed.toString() && (
                    <span className="text-xs text-[#9b9485] shrink-0" title="Hashed signed 32-bit seed">
                      #{simulationSeed}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 min-w-0 w-full">
                  <input
                    type="text"
                    value={seedInput}
                    onChange={(e) => setSeedInput(e.target.value)}
                    placeholder="e.g. 42"
                    className="min-w-0 flex-1 w-0 bg-[#060404] border border-[#421d17] rounded-lg px-2.5 py-1.5 text-white text-[13px] font-mono focus:border-[#ff7043] focus:outline-none placeholder-[#593833]"
                  />
                  <button
                    onClick={() => setSeedInput((Math.floor(Math.random() * 999999999) + 1).toString())}
                    className="px-3 py-1.5 bg-[#1a0f0e] hover:bg-[#261513] border border-[#521c16] text-[#ff8a65] rounded-lg text-[13px] hover:border-[#ff7043]/70 transition-colors font-mono cursor-pointer shrink-0 font-bold whitespace-nowrap"
                  >
                    Random
                  </button>
                </div>
              </div>

              {/* Algorithm */}
              <div className="bg-[#110c0c] border border-[#261616] p-2.5 rounded-xl flex flex-col justify-between gap-1.5 min-w-0 overflow-hidden">
                <div className="flex items-center justify-between font-mono min-w-0 gap-1">
                  <label className="text-xs text-[#ff7043] font-bold uppercase tracking-wider block truncate">
                    Matching Rule
                  </label>
                  <span className="text-xs text-[#8c8476] truncate">
                    {matchingAlgorithm === "clamped" ? "Nearest Boundary" : "Euclidean"}
                  </span>
                </div>
                <div className="flex bg-[#060404] p-1 rounded-lg border border-[#221414] text-[13px] font-mono min-w-0">
                  <button
                    type="button"
                    onClick={() => setMatchingAlgorithm("clamped")}
                    className={`flex-1 min-w-0 px-2 py-1 text-center text-[13px] rounded-md font-bold transition-colors cursor-pointer truncate ${matchingAlgorithm === "clamped" ? "bg-[#ff7043] text-[#080808]" : "text-[#9b9485] hover:text-white"}`}
                    title="Accurate multi-axis range-clamped coordinate matching (with midpoint distance tie-breaker)"
                  >
                    Clamped (Real)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMatchingAlgorithm("midpoint")}
                    className={`flex-1 min-w-0 px-2 py-1 text-center text-[13px] rounded-md font-bold transition-colors cursor-pointer truncate ${matchingAlgorithm === "midpoint" ? "bg-[#ff7043] text-[#080808]" : "text-[#9b9485] hover:text-white"}`}
                    title="Straight-line distance approximation to range midpoint targets"
                  >
                    Midpoint
                  </button>
                </div>
              </div>
            </div>

            {mapMode === "slice" ? (
              <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5 text-[13px] font-mono min-w-0">
                <div className="min-w-0">
                  <label className="text-xs text-[#ff7043] font-bold uppercase tracking-wider block mb-1">X-Axis</label>
                  <EmberSelect
                    ariaLabel="X-Axis"
                    value={xAxisDim}
                    onChange={setXAxisDim}
                    buttonClassName="text-[13px]"
                    options={[
                      { value: "temp", label: "Temperature" },
                      { value: "hum", label: "Humidity" },
                      { value: "cont", label: "Continentalness" },
                      { value: "eros", label: "Erosion" },
                      { value: "weird", label: "Weirdness" },
                      { value: "depth", label: "Depth" },
                    ]}
                  />
                </div>
                <div className="min-w-0">
                  <label className="text-xs text-[#ff7043] font-bold uppercase tracking-wider block mb-1">Y-Axis</label>
                  <EmberSelect
                    ariaLabel="Y-Axis"
                    value={yAxisDim}
                    onChange={setYAxisDim}
                    buttonClassName="text-[13px]"
                    options={[
                      { value: "temp", label: "Temperature" },
                      { value: "hum", label: "Humidity" },
                      { value: "cont", label: "Continentalness" },
                      { value: "eros", label: "Erosion" },
                      { value: "weird", label: "Weirdness" },
                      { value: "depth", label: "Depth" },
                    ]}
                  />
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2 bg-[#110c0c] border border-[#261616] p-2.5 rounded-xl text-[13px] font-mono min-w-0">
                <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5 min-w-0">
                  <div className="min-w-0">
                    <label className="text-xs text-[#ff7043] block mb-1 font-bold">Center X</label>
                    <input
                      type="number"
                      value={chunkbaseX}
                      onChange={(e) => setChunkbaseX(parseInt(e.target.value) || 0)}
                      className="w-full min-w-0 bg-[#060404] border border-[#421d17] rounded-lg px-2.5 py-1.5 text-white text-[13px] font-mono focus:border-[#ff7043] focus:outline-none"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="text-xs text-[#ff7043] block mb-1 font-bold">Center Z</label>
                    <input
                      type="number"
                      value={chunkbaseZ}
                      onChange={(e) => setChunkbaseZ(parseInt(e.target.value) || 0)}
                      className="w-full min-w-0 bg-[#060404] border border-[#421d17] rounded-lg px-2.5 py-1.5 text-white text-[13px] font-mono focus:border-[#ff7043] focus:outline-none"
                    />
                  </div>
                </div>
                
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#221414] text-[13px] min-w-0">
                  <div className="flex flex-wrap gap-4">
                    <label className="flex items-center gap-2 cursor-pointer select-none text-[13px] text-[#b4ae9e] hover:text-white transition-colors">
                      <input
                        type="checkbox"
                        checked={showOceans}
                        onChange={(e) => setShowOceans(e.target.checked)}
                      />
                      <span>Oceans</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer select-none text-[13px] text-[#b4ae9e] hover:text-white transition-colors">
                      <input
                        type="checkbox"
                        checked={showRivers}
                        onChange={(e) => setShowRivers(e.target.checked)}
                      />
                      <span>Rivers</span>
                    </label>
                  </div>

                  <div className="w-full min-[420px]:w-auto min-[420px]:min-w-[190px]">
                    <EmberSelect
                      ariaLabel="World Map Zoom"
                      value={chunkbaseZoom.toString()}
                      onChange={(val) => setChunkbaseZoom(parseInt(val, 10))}
                      buttonClassName="py-1.5 text-[13px] text-[#ff8a65]"
                      options={[
                        { value: "128", label: "Zoom: 128 (Close)" },
                        { value: "512", label: "Zoom: 512 (Normal)" },
                        { value: "1024", label: "Zoom: 1024 (Wide)" },
                        { value: "2048", label: "Zoom: 2048 (World)" },
                      ]}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Canvas Frame */}
            <div className="flex flex-col items-center justify-center bg-[#050303] rounded-xl border border-[#221414] p-2.5 relative select-none overflow-hidden min-w-0 w-full">
              {mapMode === "chunkbase" ? (
                <>
                  <div className="absolute top-1.5 left-2.5 text-[11px] sm:text-xs text-[#8f6c66] font-mono pointer-events-none leading-tight">
                    X: {Math.round(chunkbaseX - chunkbaseZoom / 2)} <br />
                    Z: {Math.round(chunkbaseZ - chunkbaseZoom / 2)}
                  </div>
                  <div className="absolute top-1.5 right-2.5 text-[11px] sm:text-xs text-[#8f6c66] font-mono text-right pointer-events-none leading-tight">
                    X: {Math.round(chunkbaseX + chunkbaseZoom / 2)} <br />
                    Z: {Math.round(chunkbaseZ - chunkbaseZoom / 2)}
                  </div>
                </>
              ) : (
                <>
                  <div className="absolute top-1.5 right-2.5 text-[11px] sm:text-xs text-[#8f6c66] font-mono">
                    Y-Axis ({yAxisDim.toUpperCase()})
                  </div>
                  <div className="absolute bottom-1.5 left-2.5 text-[11px] sm:text-xs text-[#8f6c66] font-mono">
                    X-Axis ({xAxisDim.toUpperCase()})
                  </div>
                </>
              )}
              
              <canvas 
                ref={canvasRef} 
                width={400} 
                height={400}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseLeave}
                className={`rounded-lg shadow-2xl w-full max-w-[280px] sm:max-w-[350px] h-auto aspect-square border border-[#1f1212] transition select-none ${mapMode === "chunkbase" ? "cursor-grab active:cursor-grabbing" : "cursor-crosshair"}`}
              />

              {mapMode === "chunkbase" && (
                <div className="w-full flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#8c7975] mt-2 px-1 max-w-[280px] sm:max-w-[350px]">
                  <span className="flex items-center gap-1.5">
                    <Move className="h-3.5 w-3.5 text-[#ff7043] shrink-0" />
                    Drag to scroll
                  </span>
                  <span className="flex items-center gap-1.5">
                    <button onClick={() => { setChunkbaseX(0); setChunkbaseZ(0); }} className="px-2.5 py-1 bg-[#140a0a] border border-[#3a1d19] hover:border-[#ff7043] rounded-md text-[#ff8a65] cursor-pointer text-xs font-semibold transition-colors whitespace-nowrap shrink-0">Spawn (0,0)</button>
                    <button onClick={() => setChunkbaseZoom(prev => Math.max(128, prev / 2))} className="p-1.5 bg-[#140a0a] border border-[#3a1d19] hover:border-[#ff7043] rounded-md text-white cursor-pointer transition-colors" title="Zoom in"><ZoomIn className="h-3.5 w-3.5" /></button>
                    <button onClick={() => setChunkbaseZoom(prev => Math.min(4096, prev * 2))} className="p-1.5 bg-[#140a0a] border border-[#3a1d19] hover:border-[#ff7043] rounded-md text-white cursor-pointer transition-colors" title="Zoom out"><ZoomOut className="h-3.5 w-3.5" /></button>
                  </span>
                </div>
              )}
            </div>

            {/* Hover Tooltip / Inspect Details */}
            <div className="bg-[#060404] border border-[#221414] rounded-xl p-3 min-w-0">
              {hoveredCoords ? (
                <div className="flex flex-col gap-2 font-mono min-w-0">
                  <div className="flex flex-wrap items-center justify-between border-b border-[#221313] pb-1.5 gap-2 min-w-0">
                    <span className="text-[13px] text-[#ff7043] font-bold">
                      {mapMode === "chunkbase" ? `Block X: ${hoveredCoords.x}, Z: ${hoveredCoords.z}` : `Coords X: ${hoveredCoords.x}, Y: ${hoveredCoords.z}`}
                    </span>
                    <div className="flex items-center gap-2 truncate min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full inline-block shrink-0" style={{ backgroundColor: hoveredCoords.biomeColor || "#1e1e1e" }} />
                      <span className="text-[13px] font-bold text-white uppercase truncate">{hoveredCoords.biomeName}</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center text-[13px]">
                    <div className="bg-[#100a0a] p-1.5 rounded-lg border border-[#221313] min-w-0">
                      <span className="text-xs text-[#ff8a65] block font-bold">T</span>
                      <span className="font-bold text-white">{hoveredCoords.t.toFixed(2)}</span>
                    </div>
                    <div className="bg-[#100a0a] p-1.5 rounded-lg border border-[#221313] min-w-0">
                      <span className="text-xs text-[#4db6ac] block font-bold">H</span>
                      <span className="font-bold text-white">{hoveredCoords.h.toFixed(2)}</span>
                    </div>
                    <div className="bg-[#100a0a] p-1.5 rounded-lg border border-[#221313] min-w-0">
                      <span className="text-xs text-[#9ccc65] block font-bold">C</span>
                      <span className="font-bold text-white">{hoveredCoords.c.toFixed(2)}</span>
                    </div>
                    <div className="bg-[#100a0a] p-1.5 rounded-lg border border-[#221313] min-w-0">
                      <span className="text-xs text-[#64b5f6] block font-bold">E</span>
                      <span className="font-bold text-white">{hoveredCoords.e.toFixed(2)}</span>
                    </div>
                    <div className="bg-[#100a0a] p-1.5 rounded-lg border border-[#221313] min-w-0">
                      <span className="text-xs text-[#ba68c8] block font-bold">W</span>
                      <span className="font-bold text-white">{hoveredCoords.w.toFixed(2)}</span>
                    </div>
                    <div className="bg-[#100a0a] p-1.5 rounded-lg border border-[#221313] min-w-0">
                      <span className="text-xs text-sky-400 block font-bold">D</span>
                      <span className="font-bold text-white">{hoveredCoords.d.toFixed(2)}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#9b9485] border-t border-[#221313] pt-1.5">
                    <span>Similarity: <strong className="text-white">{hoveredCoords.similarity.toFixed(1)}%</strong></span>
                    <span>Distance Score: <strong className="text-white">{hoveredCoords.distance.toFixed(3)}</strong></span>
                  </div>
                </div>
              ) : (
                <div className="text-center text-[13px] text-[#8c8476] italic py-1.5 font-mono">
                  Hover cursor or drag over map to analyze climate values
                </div>
              )}
            </div>
          </div>

          {/* ACTIVE POINT CLIMATE QUERY RESULTS (6D DISTANCE MATCHING) */}
          <div className="bg-[#0c0808] border border-[#221414] rounded-xl p-3 sm:p-4 flex flex-col gap-2.5 shadow-[inset_0_1px_0_0_rgba(255,138,101,0.04)] min-w-0">
            <div className="min-w-0">
              <h3 className="text-sm sm:text-[15px] font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#ff7043] shrink-0" />
                <span>Climate Diagnostics</span>
              </h3>
              <p className="text-xs sm:text-[13px] text-[#9b9485] mt-0.5">
                Real-time 6D coordinate distance resolution across all biomes.
              </p>
            </div>

            {/* Best Match Hero Card */}
            {matchingResults.best && (
              <div className="bg-[#120a08] border border-[#522019] p-3 rounded-xl flex flex-col min-[420px]:flex-row min-[420px]:items-center justify-between gap-2.5 sm:gap-3 min-w-0">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg border border-white/20 shrink-0 flex items-center justify-center font-bold text-white shadow" style={{ backgroundColor: matchingResults.best.biome.color }}>
                    <Sparkles className="h-4 w-4 text-white" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-xs text-[#ff7043] font-bold uppercase tracking-wider font-mono block">Best Match</span>
                    <h4 className="text-sm sm:text-[15px] font-extrabold text-white mt-0.5 font-mono truncate">{matchingResults.best.biome.name}</h4>
                    <p className="text-xs sm:text-[13px] text-[#9b9485] truncate">{matchingResults.best.biome.description}</p>
                  </div>
                </div>
                <div className="flex min-[420px]:block items-baseline justify-between gap-3 text-left min-[420px]:text-right font-mono shrink-0 border-t min-[420px]:border-t-0 border-[#261616] pt-2 min-[420px]:pt-0">
                  <span className="text-xs text-[#9b9485] min-[420px]:block">Fit Accuracy</span>
                  <div className="flex min-[420px]:block items-baseline gap-2.5">
                    <span className="text-base sm:text-lg font-black text-emerald-400 min-[420px]:block">{matchingResults.best.similarity.toFixed(1)}%</span>
                    <span className="text-xs text-[#8c8476] min-[420px]:block">Dist: {matchingResults.best.distance.toFixed(4)}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Top 10 Closest List */}
            <div className="flex flex-col gap-1.5 min-w-0">
              <span className="text-[13px] text-[#ff7043] font-mono uppercase tracking-wider font-bold block">Top 10 Closest Dimension Biomes:</span>
              <div className="flex flex-col gap-1.5 max-h-44 overflow-y-auto pr-1">
                {matchingResults.topMatches.map((match, idx) => (
                  <div 
                    key={match.biome.id}
                    onClick={() => setSelectedBiomeId(match.biome.id)}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#0e0909] border border-[#221414] hover:border-[#ff7043]/40 hover:bg-[#140c0c] transition-colors cursor-pointer min-w-0"
                  >
                    <div className="flex items-center gap-2 truncate flex-1 min-w-0">
                      <span className="text-xs font-mono text-[#8c8476] w-5 text-right shrink-0">#{idx + 1}</span>
                      <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: match.biome.color }} />
                      <span className="text-[13px] text-white font-bold font-mono truncate">{match.biome.name}</span>
                      <span className="text-xs text-[#8c8476] font-mono shrink-0">
                        · R#{match.matchedPointIdx + 1}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 font-mono text-xs sm:text-[13px] shrink-0">
                      <span className="text-[#9b9485] whitespace-nowrap">Dist: <strong className="text-white">{match.distance.toFixed(3)}</strong></span>
                      <span className={`font-bold w-9 text-right ${match.similarity > 75 ? "text-emerald-400" : match.similarity > 40 ? "text-sky-400" : "text-[#9b9485]"}`}>
                        {match.similarity.toFixed(0)}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

        </section>

      </main>

      {/* FOOTER STATS SECTION */}
      <footer className="border-t border-[#221414] bg-[#0c0808] py-2 sm:py-2.5 px-3 sm:px-6 text-center text-[11px] sm:text-[13px] text-[#8c8476] shrink-0">
        <div className="max-w-[1720px] mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-2 font-mono min-w-0">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1 min-w-0">
            {/* SECRET BUTTON: Hidden in plain sight on the copyright glyph */}
            <button
              type="button"
              onClick={() => setShowStatsModal(true)}
              className="text-[#8c8476] hover:text-[#ff7043] transition-colors cursor-pointer select-none px-1"
              title="Matrix Diagnostics & Telemetry"
            >
              ©
            </button>
            <span className="break-words">2026 Mojang AB. Minecraft and worldgen variables are registered trademarks.</span>
          </div>
          <div className="hidden sm:flex flex-wrap items-center justify-center sm:justify-end gap-2 min-w-0">
            <span className="break-words">Precision 6D Multi-Noise matrix with optimized rendering and responsive layout.</span>
          </div>
        </div>
      </footer>

      {/* HELP NOTE MODAL: Clean, themed modal with NO emojis & Escape key close */}
      <AnimatePresence>
        {showHelpNoteModal && (
          <div 
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm cursor-pointer"
            onClick={() => setShowHelpNoteModal(false)}
          >
            <motion.div 
              initial={{ opacity: 0, scale: 0.98, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="bg-[#0c0808] border border-[#521c16] rounded-xl max-w-2xl w-full p-4 sm:p-6 shadow-2xl flex flex-col gap-4 max-h-[85vh] overflow-y-auto text-[#b4ae9e] font-mono cursor-default min-w-0"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-[#221313] pb-3.5 gap-2 min-w-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="h-5 w-5 text-[#ff7043] shrink-0" />
                  <h3 className="text-base sm:text-lg font-bold text-white truncate">Backwoods Biome Calculator Help Notes</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowHelpNoteModal(false)}
                  className="p-2 rounded-lg bg-[#160b0a] border border-[#3a1a17] hover:border-[#ff7043] text-[#ff7043] hover:text-white transition-colors cursor-pointer shrink-0"
                  title="Close help note (Esc)"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="flex flex-col gap-3 text-[13px] leading-relaxed">
                <div className="bg-[#110c0c] border border-[#261616] p-3.5 rounded-xl">
                  <h4 className="text-sm font-bold text-[#ff7043] uppercase mb-1.5">1. 6D Multi-Noise Parameters</h4>
                  <p className="text-[#c9c3b4] mb-2">
                    Minecraft 1.18+ and Backwoods use six continuous noise channels to position biomes across coordinate space:
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-[#9b9485]">
                    <li><strong className="text-[#ff8a65]">Temperature:</strong> Cold / frozen (-1.0) to hot / arid (+1.0).</li>
                    <li><strong className="text-[#4db6ac]">Humidity:</strong> Arid / dry (-1.0) to dense vegetation / swamp (+1.0).</li>
                    <li><strong className="text-[#9ccc65]">Continentalness:</strong> Deep oceans (-1.0) to coast (0.0) to far inland (+1.0).</li>
                    <li><strong className="text-[#64b5f6]">Erosion:</strong> Sharp mountain peaks (-1.0) to flat river valleys (+1.0).</li>
                    <li><strong className="text-[#ba68c8]">Weirdness:</strong> Common standard variants (-0.5 to +0.5) to rare anomalous peaks (+1.0).</li>
                    <li><strong className="text-sky-400">Depth:</strong> Surface / sky (+0.0 to +1.0) vs deep underground (-1.5 to -0.5).</li>
                  </ul>
                </div>

                <div className="bg-[#110c0c] border border-[#261616] p-3.5 rounded-xl">
                  <h4 className="text-sm font-bold text-[#4db6ac] uppercase mb-1.5">2. Matching Rules</h4>
                  <p className="text-[#c9c3b4]">
                    <strong className="text-white">Clamped (Real):</strong> Matches biomes by clamping coordinates to range boundaries, simulating true multi-box placement.<br />
                    <strong className="text-white">Midpoint:</strong> Fast Euclidean straight-line distance approximation to region centers.
                  </p>
                </div>

                <div className="bg-[#110c0c] border border-[#261616] p-3.5 rounded-xl">
                  <h4 className="text-sm font-bold text-[#9ccc65] uppercase mb-1.5">3. MCreator Export & Sandbox Customization</h4>
                  <p className="text-[#c9c3b4]">
                    Use the <em>MCreator Parameter Exporter</em> accordion below the sliders to click-to-copy exact min and max bounds for your MCreator workspace JSON. You can also select the <em>Custom Sandbox</em> dimension to create and tune your own biomes with persistent local storage.
                  </p>
                </div>

                <div className="bg-[#1a0c0c] border border-[#521c16] p-3.5 rounded-xl text-[13px]">
                  <h4 className="text-sm font-bold text-[#ff7043] uppercase mb-1.5">4. Repository & Deployment Reminders</h4>
                  <p className="text-[#c9c3b4]">
                    Never delete <code className="text-[#ffab91]">.github/workflows/deploy.yml</code>. It is mandatory for GitHub Pages deployment. Always ensure dropdowns and buttons follow the app's dark ember theme.
                  </p>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="border-t border-[#221313] pt-3.5 flex justify-between items-center text-[13px] text-[#8c8476]">
                <span>Press <kbd className="px-2 py-0.5 bg-[#1a0f0e] border border-[#521c16] rounded text-[#ff7043]">Esc</kbd> to close</span>
                <button
                  type="button"
                  onClick={() => setShowHelpNoteModal(false)}
                  className="px-4 py-2 bg-[#ff7043] hover:bg-[#ff8a65] text-[#080808] font-bold text-[13px] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Close Help Notes
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* STATS MODAL: Visitor tracking & device opt-out window (Backwoods-Wiki pattern) */}
      <AnimatePresence>
        {showStatsModal && (
          <div 
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md cursor-pointer"
            onClick={() => setShowStatsModal(false)}
          >
            <motion.div 
              initial={{ opacity: 0, scale: 0.98, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="bg-[#0c0808] border border-[#521c16] rounded-xl max-w-2xl w-full p-4 sm:p-6 shadow-2xl flex flex-col gap-4 max-h-[88vh] overflow-y-auto text-[#b4ae9e] font-mono cursor-default min-w-0"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-[#221313] pb-3.5 gap-2 min-w-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <BarChart2 className="h-5 w-5 text-[#ff7043] shrink-0" />
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2.5 flex-wrap">
                      <span>Visitor Analytics & Telemetry</span>
                      <span className="flex items-center gap-1.5 text-xs text-[#81c784] font-semibold">
                        <span className="h-2 w-2 rounded-full bg-emerald-400"></span>
                        Live Firestore
                      </span>
                    </h3>
                    <p className="text-xs sm:text-[13px] text-[#9b9485]">Real-time visitor counts and device telemetry controls</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowStatsModal(false)}
                  className="p-2 rounded-lg bg-[#160b0a] border border-[#3a1a17] hover:border-[#ff7043] text-[#ff7043] hover:text-white transition-colors cursor-pointer shrink-0"
                  title="Close analytics (Esc)"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Status Alert Banner if updated */}
              {trackingNotice && (
                <div className="bg-[#1f1110] border border-[#ff7043] text-[#ffab91] px-3.5 py-2.5 rounded-lg text-[13px] flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#ff7043] shrink-0" />
                  <span>{trackingNotice}</span>
                </div>
              )}

              {/* Analytics Key Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-[#110c0c] border border-[#261616] p-3 rounded-xl flex flex-col justify-between">
                  <div className="flex items-center justify-between text-[#9b9485] text-[13px]">
                    <span>Total Views</span>
                    <TrendingUp className="h-4 w-4 text-[#ff7043]" />
                  </div>
                  <span className="text-xl font-bold text-white mt-1.5">{analytics.totalVisits}</span>
                  <span className="text-xs text-[#8c8476]">All-time page loads</span>
                </div>

                <div className="bg-[#110c0c] border border-[#261616] p-3 rounded-xl flex flex-col justify-between">
                  <div className="flex items-center justify-between text-[#9b9485] text-[13px]">
                    <span>Unique Users</span>
                    <Users className="h-4 w-4 text-[#4db6ac]" />
                  </div>
                  <span className="text-xl font-bold text-white mt-1.5">{analytics.uniqueVisitors}</span>
                  <span className="text-xs text-[#8c8476]">Distinct browser profiles</span>
                </div>

                <div className="bg-[#110c0c] border border-[#261616] p-3 rounded-xl flex flex-col justify-between">
                  <div className="flex items-center justify-between text-[#9b9485] text-[13px]">
                    <span>Today</span>
                    <Clock className="h-4 w-4 text-[#9ccc65]" />
                  </div>
                  <span className="text-xl font-bold text-white mt-1.5">{analytics.todayVisits}</span>
                  <span className="text-xs text-[#8c8476]">Active sessions today</span>
                </div>

                <div className="bg-[#110c0c] border border-[#261616] p-3 rounded-xl flex flex-col justify-between">
                  <div className="flex items-center justify-between text-[#9b9485] text-[13px]">
                    <span>This Device</span>
                    {trackingOptedOut ? (
                      <EyeOff className="h-4 w-4 text-rose-400" />
                    ) : (
                      <Eye className="h-4 w-4 text-emerald-400" />
                    )}
                  </div>
                  <span className={`text-[13px] font-bold mt-1.5 ${trackingOptedOut ? "text-rose-400" : "text-emerald-400"}`}>
                    {trackingOptedOut ? "Opted Out" : "Tracking Active"}
                  </span>
                  <span className="text-xs text-[#8c8476]">
                    {trackingOptedOut ? "Excluded from stats" : "Logged in Firestore"}
                  </span>
                </div>
              </div>

              {/* PRIVACY CONTROL BOX: DOUBLE-CLICK TO STOP TRACKING DEVICE */}
              <div className="bg-[#140a09] border border-[#521c16] p-3.5 sm:p-4 rounded-xl flex flex-col gap-3">
                <div className="flex items-center justify-between flex-wrap gap-1.5">
                  <div className="flex items-center gap-2">
                    <Shield className="h-4.5 w-4.5 text-[#ff7043]" />
                    <h4 className="text-sm font-bold text-white uppercase tracking-wider">
                      Device Privacy & Opt-Out Control
                    </h4>
                  </div>
                  <span className="text-xs text-[#ff8a65] font-semibold">
                    Security Protocol
                  </span>
                </div>

                <p className="text-[13px] text-[#c9c3b4] leading-relaxed">
                  To protect your privacy or exclude developer/author visits from community metrics, you can stop tracking this device.
                </p>

                {/* DOUBLE-CLICK ACTION BUTTON */}
                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="button"
                    onDoubleClick={handleToggleDeviceTracking}
                    className={`w-full py-3 px-4 rounded-lg font-mono font-bold text-[13px] flex items-center justify-center gap-2 transition-colors cursor-pointer select-none border shadow-md ${
                      trackingOptedOut
                        ? "bg-[#142914] hover:bg-[#1b381b] text-emerald-300 border-[#235e23]"
                        : "bg-[#240e0b] hover:bg-[#331410] text-[#ff7043] hover:text-[#ff8a65] border-[#732219]"
                    }`}
                    title="Double-click to stop or resume tracking your device"
                  >
                    <MousePointerClick className="h-4 w-4 shrink-0" />
                    {trackingOptedOut
                      ? "Double-Click to Re-enable Tracking for This Device"
                      : "Double-Click to Stop Tracking My Device"}
                  </button>
                  <p className="text-xs text-[#8c8476] text-center">
                    Note: A fast <strong className="text-[#b4ae9e]">double-click</strong> is strictly required to prevent accidental toggling.
                  </p>
                </div>
              </div>

              {/* RECENT SESSION LOG TABLE */}
              <div className="bg-[#110c0c] border border-[#261616] p-3.5 rounded-xl flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-[13px] font-bold text-[#ff7043] uppercase tracking-wider flex items-center gap-2">
                    <Laptop className="h-4 w-4 text-[#ff7043]" />
                    Recent Recorded Sessions
                  </h4>
                  <span className="text-xs text-[#8c8476]">Last {analytics.records.length} entries</span>
                </div>

                <div className="divide-y divide-[#1f1313] max-h-44 overflow-y-auto pr-1.5">
                  {analytics.records.length === 0 ? (
                    <div className="py-4 text-center text-[13px] text-[#8c8476]">
                      {trackingOptedOut
                        ? "Device tracking is stopped. Double-click above to re-enable logging."
                        : "Waiting for first live visitor session..."}
                    </div>
                  ) : (
                    analytics.records.map((rec) => (
                      <div key={rec.id} className="py-2 flex items-center justify-between gap-2 text-[13px] font-mono min-w-0">
                        <div className="flex items-center gap-2.5 truncate min-w-0 flex-1">
                          <span className="text-[#8c8476] text-xs w-14 shrink-0">{rec.timestamp}</span>
                          <span className="text-white truncate">{rec.device}</span>
                          {rec.isCurrentDevice && (
                            <span className="text-xs text-[#ff7043] font-bold shrink-0">
                              · YOU
                            </span>
                          )}
                        </div>
                        <span className="text-[#9b9485] text-xs shrink-0">{rec.resolution}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Modal Footer */}
              <div className="border-t border-[#221313] pt-3.5 flex justify-between items-center text-[13px] text-[#8c8476]">
                <span>Press <kbd className="px-2 py-0.5 bg-[#1a0f0e] border border-[#521c16] rounded text-[#ff7043]">Esc</kbd> to close</span>
                <button
                  type="button"
                  onClick={() => setShowStatsModal(false)}
                  className="px-4 py-2 bg-[#ff7043] hover:bg-[#ff8a65] text-[#080808] font-bold text-[13px] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Close Analytics
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>

  );
}
