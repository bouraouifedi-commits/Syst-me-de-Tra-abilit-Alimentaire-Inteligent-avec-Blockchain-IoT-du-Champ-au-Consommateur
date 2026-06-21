import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  BatteryCharging,
  CircleAlert,
  DoorOpen,
  Fuel,
  Gauge,
  ShieldCheck,
  Thermometer,
  Wifi,
  Wrench,
  Cpu,
  Zap,
} from "lucide-react";

const BRAND_LOGOS = {
  TOYOTA:
    "https://upload.wikimedia.org/wikipedia/commons/9/9d/Toyota_carlogo.svg",
  BMW: "https://upload.wikimedia.org/wikipedia/commons/4/44/BMW.svg",
  MERCEDES:
    "https://upload.wikimedia.org/wikipedia/commons/9/90/Mercedes-Logo.svg",
  AUDI: "https://upload.wikimedia.org/wikipedia/commons/6/6f/Audi_logo.svg",
  FORD: "https://upload.wikimedia.org/wikipedia/commons/3/3e/Ford_logo_flat.svg",
  HONDA:
    "https://upload.wikimedia.org/wikipedia/commons/7/7b/Honda_Logo.svg",
  NISSAN:
    "https://upload.wikimedia.org/wikipedia/commons/2/23/Nissan_2020_logo.svg",
  HYUNDAI:
    "https://upload.wikimedia.org/wikipedia/commons/4/44/Hyundai_Motor_Company_logo.svg",
  KIA: "https://upload.wikimedia.org/wikipedia/commons/1/13/KIA_logo2.svg",
  PEUGEOT:
    "https://upload.wikimedia.org/wikipedia/commons/f/f4/Peugeot_2021_Logo.svg",
  RENAULT:
    "https://upload.wikimedia.org/wikipedia/commons/8/8e/Renault_2021_Text.svg",
  VOLKSWAGEN:
    "https://upload.wikimedia.org/wikipedia/commons/6/6d/Volkswagen_logo_2019.svg",
  DEFAULT:
    "https://upload.wikimedia.org/wikipedia/commons/8/8b/OOjs_UI_icon_car.svg",
};

const VEHICLE_IMAGES = {
  TOYOTA:
    "https://images.unsplash.com/photo-1559416523-140ddc3d238c?auto=format&fit=crop&w=1200&q=80",
  BMW:
    "https://images.unsplash.com/photo-1555215695-3004980ad54e?auto=format&fit=crop&w=1200&q=80",
  MERCEDES:
    "https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1200&q=80",
  AUDI:
    "https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=1200&q=80",
  FORD:
    "https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=1200&q=80",
  HONDA:
    "https://images.unsplash.com/photo-1617469767053-d3b523a0b982?auto=format&fit=crop&w=1200&q=80",
  NISSAN:
    "https://images.unsplash.com/photo-1609521263047-f8f205293f24?auto=format&fit=crop&w=1200&q=80",
  HYUNDAI:
    "https://images.unsplash.com/photo-1606664515524-ed2f786a0bd6?auto=format&fit=crop&w=1200&q=80",
  KIA:
    "https://images.unsplash.com/photo-1618843479313-40f8afb4b4d8?auto=format&fit=crop&w=1200&q=80",
  PEUGEOT:
    "https://images.unsplash.com/photo-1544636331-e26879cd4d9b?auto=format&fit=crop&w=1200&q=80",
  RENAULT:
    "https://images.unsplash.com/photo-1502877338535-766e1452684a?auto=format&fit=crop&w=1200&q=80",
  VOLKSWAGEN:
    "https://images.unsplash.com/photo-1494976688153-c7689d7c1fd3?auto=format&fit=crop&w=1200&q=80",
  DEFAULT:
    "https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=1200&q=80",
};

const WMI_BRAND_MAP = {
  JT: "TOYOTA",
  JT1: "TOYOTA",
  JTD: "TOYOTA",
  JTE: "TOYOTA",
  "1HG": "HONDA",
  "2HG": "HONDA",
  JHM: "HONDA",
  WBA: "BMW",
  WBS: "BMW",
  WMW: "BMW",
  WDD: "MERCEDES",
  WDB: "MERCEDES",
  WAU: "AUDI",
  TRU: "AUDI",
  "1FA": "FORD",
  "1FB": "FORD",
  "1FM": "FORD",
  "3FA": "FORD",
  JN1: "NISSAN",
  "5N1": "NISSAN",
  KMH: "HYUNDAI",
  KNA: "KIA",
  VF3: "PEUGEOT",
  VF1: "RENAULT",
  WVW: "VOLKSWAGEN",
  WVG: "VOLKSWAGEN",
};

function cn(...classes) {
  return classes.filter(Boolean).join(" ");
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function formatNumber(value, digits = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return n.toFixed(digits);
}

function getBrandFromVinFallback(vin = "") {
  const upper = String(vin || "").trim().toUpperCase();
  if (upper.length < 2) return "UNKNOWN";
  const p3 = upper.slice(0, 3);
  const p2 = upper.slice(0, 2);
  return WMI_BRAND_MAP[p3] || WMI_BRAND_MAP[p2] || "UNKNOWN";
}

function getYearFromVin(vin = "") {
  if (!vin || vin.length < 10) return "----";

  const code = String(vin[9]).toUpperCase();
  const yearMap = {
    A: 2010,
    B: 2011,
    C: 2012,
    D: 2013,
    E: 2014,
    F: 2015,
    G: 2016,
    H: 2017,
    J: 2018,
    K: 2019,
    L: 2020,
    M: 2021,
    N: 2022,
    P: 2023,
    R: 2024,
    S: 2025,
    T: 2026,
    V: 2027,
    W: 2028,
    X: 2029,
    Y: 2030,
    "1": 2001,
    "2": 2002,
    "3": 2003,
    "4": 2004,
    "5": 2005,
    "6": 2006,
    "7": 2007,
    "8": 2008,
    "9": 2009,
  };

  return yearMap[code] || "----";
}

function inferVehicleModel(brand) {
  switch (brand) {
    case "TOYOTA":
      return "RAV4";
    case "BMW":
      return "X3";
    case "MERCEDES":
      return "GLC";
    case "AUDI":
      return "A4";
    case "FORD":
      return "Escape";
    case "HONDA":
      return "CR-V";
    case "NISSAN":
      return "Qashqai";
    case "HYUNDAI":
      return "Tucson";
    case "KIA":
      return "Sportage";
    case "PEUGEOT":
      return "3008";
    case "RENAULT":
      return "Austral";
    case "VOLKSWAGEN":
      return "Passat";
    default:
      return "Connected Unit";
  }
}

async function decodeVehicleInfo(vin) {
  if (!vin || vin.length < 6) {
    return {
      brand: "SMART VEHICLE",
      model: "Connected Unit",
      year: "----",
      logo: BRAND_LOGOS.DEFAULT,
      image: VEHICLE_IMAGES.DEFAULT,
    };
  }

  try {
    const res = await fetch(`/api/vehicle/decode-vin/${vin}`);
    if (res.ok) {
      const json = await res.json();
      const rawBrand = String(
        json?.brand || getBrandFromVinFallback(vin) || "UNKNOWN"
      ).toUpperCase();

      const brand = rawBrand === "UNKNOWN" ? "SMART VEHICLE" : rawBrand;

      return {
        brand,
        model:
          json?.model ||
          (rawBrand !== "UNKNOWN" ? inferVehicleModel(rawBrand) : "Connected Unit"),
        year: json?.year || getYearFromVin(vin),
        logo:
          rawBrand !== "UNKNOWN"
            ? BRAND_LOGOS[rawBrand] || BRAND_LOGOS.DEFAULT
            : BRAND_LOGOS.DEFAULT,
        image:
          rawBrand !== "UNKNOWN"
            ? VEHICLE_IMAGES[rawBrand] || VEHICLE_IMAGES.DEFAULT
            : VEHICLE_IMAGES.DEFAULT,
      };
    }
  } catch {
    // fallback silent
  }

  const rawBrand = getBrandFromVinFallback(vin).toUpperCase();
  const brand = rawBrand === "UNKNOWN" ? "SMART VEHICLE" : rawBrand;

  return {
    brand,
    model: rawBrand !== "UNKNOWN" ? inferVehicleModel(rawBrand) : "Connected Unit",
    year: getYearFromVin(vin),
    logo: rawBrand !== "UNKNOWN" ? BRAND_LOGOS[rawBrand] || BRAND_LOGOS.DEFAULT : BRAND_LOGOS.DEFAULT,
    image: rawBrand !== "UNKNOWN" ? VEHICLE_IMAGES[rawBrand] || VEHICLE_IMAGES.DEFAULT : VEHICLE_IMAGES.DEFAULT,
  };
}

function getBatteryMeta(voltage, explicitStatus) {
  const v = Number(voltage);
  const status = String(explicitStatus || "").trim().toUpperCase();

  let label = "UNKNOWN";
  if (["GOOD", "LOW", "CRITICAL", "UNKNOWN"].includes(status)) {
    label = status;
  } else if (Number.isFinite(v)) {
    if (v < 11.8) label = "CRITICAL";
    else if (v < 12.2) label = "LOW";
    else label = "GOOD";
  }

  return label;
}

function getEngineHealth(vehicle) {
  let score = Number(vehicle?.engineHealthScore);

  if (!Number.isFinite(score)) {
    score = 100;

    const coolant = Number(vehicle?.coolantTempC);
    const rpm = Number(vehicle?.rpm);
    const batteryVoltage = Number(vehicle?.batteryVoltage);
    const dtcCount = Number.isFinite(Number(vehicle?.dtcCount))
      ? Number(vehicle?.dtcCount)
      : Array.isArray(vehicle?.dtcCodes)
        ? vehicle.dtcCodes.length
        : 0;
    const milOn = vehicle?.milOn === true;
    const obdConnected = vehicle?.obdConnected === true;

    if (!obdConnected) score -= 15;
    if (Number.isFinite(coolant)) {
      if (coolant >= 110) score -= 35;
      else if (coolant >= 100) score -= 20;
      else if (coolant < 55) score -= 8;
    }
    if (Number.isFinite(rpm) && rpm > 4500) score -= 8;
    if (Number.isFinite(batteryVoltage)) {
      if (batteryVoltage < 11.8) score -= 28;
      else if (batteryVoltage < 12.2) score -= 12;
    }
    if (milOn) score -= 20;

    score -= Math.min(30, dtcCount * 10);
    score = clamp(Math.round(score), 0, 100);
  }

  const explicitStatus = String(vehicle?.engineHealthStatus || "")
    .trim()
    .toUpperCase();

  const label =
    ["EXCELLENT", "GOOD", "WATCH", "CRITICAL"].includes(explicitStatus)
      ? explicitStatus
      : score >= 85
        ? "EXCELLENT"
        : score >= 70
          ? "GOOD"
          : score >= 45
            ? "WATCH"
            : "CRITICAL";

  return { score, label };
}

function StatCard({ icon, label, value, sub, accent = "cyan" }) {
  const accentClass =
    accent === "green"
      ? "border-emerald-400/30 shadow-[0_0_30px_rgba(74,222,128,.12)]"
      : accent === "amber"
        ? "border-amber-300/30 shadow-[0_0_30px_rgba(251,191,36,.10)]"
        : accent === "red"
          ? "border-rose-400/30 shadow-[0_0_30px_rgba(248,113,113,.10)]"
          : "border-cyan-300/30 shadow-[0_0_30px_rgba(34,211,238,.10)]";

  return (
    <div
      className={cn(
        "rounded-[28px] border bg-slate-950/35 p-5 backdrop-blur-xl",
        accentClass
      )}
    >
      <div className="flex items-center gap-4">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-white/80">
          {icon}
        </div>

        <div className="min-w-0">
          <div className="text-sm text-white/60">{label}</div>
          <div className="mt-1 text-[1.95rem] font-black leading-none tracking-tight text-white">
            {value}
          </div>
          {sub ? <div className="mt-2 text-sm text-white/55">{sub}</div> : null}
        </div>
      </div>
    </div>
  );
}

function SystemBadge({ icon, text }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-white/75">
      {icon}
      {text}
    </span>
  );
}

function DialGauge({ value = 0, max = 100, label, unit }) {
  const safeValue = clamp(Number(value) || 0, 0, max || 1);
  const deg = max > 0 ? (safeValue / max) * 270 : 0;

  return (
    <div className="rounded-[34px] border border-emerald-300/15 bg-slate-950/40 p-5 shadow-[0_20px_60px_rgba(0,0,0,.35)] backdrop-blur-xl">
      <div className="mb-3 text-center text-sm font-medium text-white/65">
        {label}
      </div>

      <div className="relative mx-auto h-48 w-48">
        <div
          className="absolute inset-0 rounded-full"
          style={{
            background: `conic-gradient(from 225deg, rgba(110,231,183,.95) 0deg, rgba(34,211,238,.95) ${deg}deg, rgba(255,255,255,.08) ${deg}deg 270deg, transparent 270deg 360deg)`,
          }}
        />
        <div className="absolute inset-[14px] rounded-full border border-white/10 bg-[#0b1220]" />
        <div className="absolute inset-[28px] rounded-full border border-cyan-300/10 bg-[radial-gradient(circle_at_50%_30%,rgba(56,189,248,.12),rgba(2,6,23,.94)_70%)]" />

        <div className="relative z-10 flex h-full flex-col items-center justify-center text-center">
          <div className="text-4xl font-black text-white">
            {Math.round(safeValue)}
          </div>
          <div className="mt-1 text-sm text-white/55">{unit}</div>
        </div>
      </div>
    </div>
  );
}

function Callout({ title, value, danger = false, className = "" }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "absolute rounded-2xl border px-4 py-3 backdrop-blur-xl",
        danger
          ? "border-rose-400/25 bg-rose-500/10"
          : "border-cyan-300/20 bg-cyan-400/10",
        className
      )}
    >
      <div className="text-[11px] uppercase tracking-[0.18em] text-white/45">
        {title}
      </div>
      <div
        className={cn(
          "mt-1 text-lg font-bold",
          danger ? "text-rose-200" : "text-cyan-100"
        )}
      >
        {value}
      </div>
    </motion.div>
  );
}

function VehicleImage3D({ image, doorOpen }) {
  return (
    <div className="relative mx-auto h-[390px] w-full max-w-[820px]" style={{ perspective: "1400px" }}>
      <div className="absolute inset-x-[12%] bottom-0 h-10 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="absolute inset-x-[8%] bottom-8 h-[126px] rounded-[999px] border border-emerald-300/15 bg-[radial-gradient(circle_at_center,rgba(110,231,183,.12),rgba(15,23,42,.05)_55%,transparent_75%)]" />
      <div className="absolute inset-x-[15%] bottom-[56px] h-[88px] rounded-[999px] border border-cyan-200/20 shadow-[0_0_60px_rgba(110,231,183,.16)]" />

      <motion.div
        initial={{ opacity: 0, y: 20, rotateX: 10 }}
        animate={{
          opacity: 1,
          y: [0, -4, 0],
          rotateY: [-7, 7, -7],
          rotateX: [6, 8, 6],
        }}
        transition={{
          opacity: { duration: 0.5 },
          y: { duration: 6, repeat: Infinity, ease: "easeInOut" },
          rotateY: { duration: 8, repeat: Infinity, ease: "easeInOut" },
          rotateX: { duration: 8, repeat: Infinity, ease: "easeInOut" },
        }}
        className="absolute inset-x-0 top-4 mx-auto h-[280px] w-[700px] max-w-full"
        style={{ transformStyle: "preserve-3d" }}
      >
        <div className="relative h-full w-full">
          <img
            src={image}
            alt="vehicle"
            className="h-full w-full rounded-[28px] object-cover shadow-[0_30px_80px_rgba(0,0,0,.38)]"
          />

          <div className="absolute inset-0 rounded-[28px] bg-gradient-to-t from-slate-950/35 via-transparent to-white/5" />
          <div className="absolute inset-0 rounded-[28px] border border-cyan-200/15" />

          <motion.div
            animate={doorOpen ? { opacity: 1, scale: 1.05 } : { opacity: 0.45, scale: 1 }}
            transition={{ duration: 0.35 }}
            className="absolute right-[18%] top-[36%] h-[18%] w-[10%] rounded-xl border border-rose-300/35 bg-rose-400/15 shadow-[0_0_25px_rgba(251,113,133,.20)]"
          />
        </div>
      </motion.div>
    </div>
  );
}

export default function SmartVehicleTracker({ data, className = "" }) {
  const [vehicleInfo, setVehicleInfo] = useState({
    brand: "SMART VEHICLE",
    model: "Connected Unit",
    year: "----",
    logo: BRAND_LOGOS.DEFAULT,
    image: VEHICLE_IMAGES.DEFAULT,
  });

  const safeData = useMemo(() => {
    const vehicle = data?.vehicle || data || {};
    const ai = data?.ai || {};
    const vin = data?.vin || vehicle?.vin || "";

    const dtcCodes = Array.isArray(vehicle?.dtcCodes) ? vehicle.dtcCodes : [];
    const doorState =
      vehicle?.doors ||
      data?.doors || {
        fl: !!vehicle?.frontLeftDoorOpen,
        fr: !!vehicle?.frontPassengerDoorOpen,
        rl: !!vehicle?.rearLeftDoorOpen,
        rr: !!vehicle?.rearRightDoorOpen,
        trunk: !!vehicle?.trunkOpen,
      };

    const health = getEngineHealth(vehicle);

    return {
      vin,
      brandHint: String(vehicle?.brand || "").toUpperCase(),
      speedKph: Number.isFinite(Number(vehicle?.speedKph))
        ? Number(vehicle.speedKph)
        : 0,
      rpm: Number.isFinite(Number(vehicle?.rpm)) ? Number(vehicle.rpm) : 0,
      coolantTempC: Number.isFinite(Number(vehicle?.coolantTempC))
        ? Number(vehicle.coolantTempC)
        : null,
      distanceKm: Number.isFinite(Number(vehicle?.distanceKm))
        ? Number(vehicle.distanceKm)
        : 0,
      obdConnected: vehicle?.obdConnected === true,
      fuelLevelPct: Number.isFinite(Number(vehicle?.fuelLevelPct))
        ? Number(vehicle.fuelLevelPct)
        : null,
      batteryVoltage: Number.isFinite(Number(vehicle?.batteryVoltage))
        ? Number(vehicle.batteryVoltage)
        : null,
      batteryStatus: vehicle?.batteryStatus || null,
      milOn: vehicle?.milOn === true,
      dtcCount: Number.isFinite(Number(vehicle?.dtcCount))
        ? Math.max(0, Math.round(Number(vehicle.dtcCount)))
        : dtcCodes.length,
      dtcCodes,
      engineHealthScore: health.score,
      engineHealthLabel: health.label,
      rearLeftTyrePressureBar: Number.isFinite(Number(vehicle?.rearLeftTyrePressureBar))
        ? Number(vehicle.rearLeftTyrePressureBar)
        : Number.isFinite(Number(vehicle?.leftRearTyrePressureBar))
          ? Number(vehicle.leftRearTyrePressureBar)
          : Number.isFinite(Number(vehicle?.tpmsRlBar))
            ? Number(vehicle.tpmsRlBar)
            : 2.3,
      doors: {
        fl: !!doorState?.fl,
        fr: !!doorState?.fr,
        rl: !!doorState?.rl,
        rr: !!doorState?.rr,
        trunk: !!doorState?.trunk,
      },
      aiRiskClass: ai?.riskClass || null,
      aiRiskScore: Number.isFinite(Number(ai?.riskScore))
        ? Number(ai.riskScore)
        : null,
    };
  }, [data]);

  useEffect(() => {
    let mounted = true;

    async function load() {
      const info = await decodeVehicleInfo(safeData.vin);
      if (!mounted) return;

      if (
        safeData.brandHint &&
        safeData.brandHint !== "UNKNOWN" &&
        BRAND_LOGOS[safeData.brandHint]
      ) {
        setVehicleInfo({
          brand: safeData.brandHint,
          model: inferVehicleModel(safeData.brandHint),
          year: info?.year || "----",
          logo: BRAND_LOGOS[safeData.brandHint],
          image: VEHICLE_IMAGES[safeData.brandHint] || VEHICLE_IMAGES.DEFAULT,
        });
      } else {
        setVehicleInfo(info);
      }
    }

    load();
    return () => {
      mounted = false;
    };
  }, [safeData.vin, safeData.brandHint]);

  const batteryMeta = getBatteryMeta(
    safeData.batteryVoltage,
    safeData.batteryStatus
  );
  const hasDoorOpen = Object.values(safeData.doors).some(Boolean);

  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-[38px] border border-white/10",
        "bg-[radial-gradient(circle_at_20%_0%,rgba(59,130,246,.12),transparent_30%),radial-gradient(circle_at_80%_0%,rgba(16,185,129,.10),transparent_26%),linear-gradient(180deg,#081122_0%,#0a1221_55%,#07101c_100%)]",
        "p-5 md:p-7 shadow-[0_28px_90px_rgba(0,0,0,.42)]",
        className
      )}
    >
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute left-[-10%] top-[-18%] h-[340px] w-[340px] rounded-full bg-cyan-400/10 blur-[120px]" />
        <div className="absolute right-[-8%] top-[12%] h-[320px] w-[320px] rounded-full bg-emerald-400/10 blur-[120px]" />
      </div>

      <div className="relative z-10 flex flex-col gap-7">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
          <div>
            <div className="flex items-center gap-3">
              <img
                src={vehicleInfo.logo}
                alt={vehicleInfo.brand}
                className="h-10 w-10 rounded-full bg-white/90 object-contain p-1.5"
              />
              <div>
                <h2 className="text-2xl font-black tracking-tight text-white md:text-[2.1rem]">
                  SMART VEHICLE DIAGNOSTIC HUB{" "}
                  <span className="text-white/45">|</span>{" "}
                  <span className="text-cyan-200">[CHAHIA]</span> IOT TELEMETRY
                </h2>
                <p className="mt-1 max-w-3xl text-sm text-white/60 md:text-base">
                  Real-time OBD2 metrics integrated with Chahia&apos;s IoT
                  telemetry pipeline. Maintenance status visualization.
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <SystemBadge
                icon={<Wifi className="h-3.5 w-3.5" />}
                text={`OBD ${safeData.obdConnected ? "ONLINE" : "OFFLINE"}`}
              />
              <SystemBadge
                icon={<DoorOpen className="h-3.5 w-3.5" />}
                text={hasDoorOpen ? "DOOR EVENT" : "SECURED BODY"}
              />
              <SystemBadge
                icon={<Zap className="h-3.5 w-3.5" />}
                text={`BATTERY ${batteryMeta}`}
              />
              <SystemBadge
                icon={<Cpu className="h-3.5 w-3.5" />}
                text={`${vehicleInfo.brand} ${vehicleInfo.model} ${vehicleInfo.year}`}
              />
            </div>
          </div>

          <a
            href="/vehicle"
            className="inline-flex items-center gap-2 self-start rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-white/75 transition hover:bg-white/10 hover:text-white"
          >
            <Wifi className="h-4 w-4" />
            Dashboard
          </a>
        </div>

        <div className="grid gap-5 xl:grid-cols-[300px_minmax(0,1fr)_300px]">
          <div className="grid gap-4">
            <StatCard
              icon={<ShieldCheck className="h-5 w-5" />}
              label="Engine Health"
              value={`${safeData.engineHealthScore}/100`}
              sub={safeData.engineHealthLabel}
              accent="cyan"
            />

            <StatCard
              icon={<Wrench className="h-5 w-5" />}
              label="DTC (Diagnostic Trouble Codes)"
              value={safeData.dtcCount > 0 ? `${safeData.dtcCount} code(s)` : "No code"}
              sub={
                safeData.dtcCount > 0
                  ? safeData.dtcCodes.slice(0, 3).join(" • ")
                  : "System clean"
              }
              accent={safeData.dtcCount > 0 ? "amber" : "green"}
            />

            <StatCard
              icon={<Thermometer className="h-5 w-5" />}
              label="Engine Temp"
              value={
                safeData.coolantTempC !== null
                  ? `${Math.round(safeData.coolantTempC)}°C`
                  : "N/A"
              }
              sub={
                safeData.coolantTempC === null
                  ? "Sensor unavailable"
                  : safeData.coolantTempC >= 100
                    ? "WATCH"
                    : "IDEAL"
              }
              accent={
                safeData.coolantTempC !== null && safeData.coolantTempC >= 100
                  ? "amber"
                  : "cyan"
              }
            />
          </div>

          <div className="relative min-h-[450px] rounded-[34px] border border-white/10 bg-white/[0.03] px-3 py-4">
            <div className="absolute inset-0 rounded-[34px] bg-[linear-gradient(180deg,rgba(255,255,255,.03),rgba(255,255,255,.01))]" />

            <div className="relative z-10 px-3 pt-2 text-center">
              <div className="text-sm font-semibold tracking-[0.22em] text-white/45">
                {vehicleInfo.brand} {vehicleInfo.model} {vehicleInfo.year}
              </div>
            </div>

            <VehicleImage3D
              image={vehicleInfo.image}
              doorOpen={safeData.doors.fr}
            />

            <Callout
              title="Right Passenger Door"
              value={safeData.doors.fr ? "OPEN" : "CLOSED"}
              danger={safeData.doors.fr}
              className="right-[6%] top-[18%]"
            />

            <Callout
              title="Left Rear Tyre Pressure"
              value={`${formatNumber(safeData.rearLeftTyrePressureBar, 1) || "2.3"} bar`}
              className="left-[18%] bottom-[18%]"
            />

            {hasDoorOpen ? (
              <div className="absolute left-4 top-4 rounded-2xl border border-rose-400/20 bg-rose-500/10 px-4 py-2 text-sm text-rose-200 backdrop-blur-xl">
                <div className="flex items-center gap-2">
                  <CircleAlert className="h-4 w-4" />
                  Door alert detected
                </div>
              </div>
            ) : null}

            {safeData.aiRiskClass ? (
              <div className="absolute right-4 bottom-4 rounded-2xl border border-cyan-300/20 bg-cyan-400/10 px-4 py-2 text-sm text-cyan-100 backdrop-blur-xl">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4" />
                  AI {safeData.aiRiskClass}
                  {safeData.aiRiskScore !== null
                    ? ` • ${Math.round(safeData.aiRiskScore)}/100`
                    : ""}
                </div>
              </div>
            ) : null}
          </div>

          <div className="grid gap-4">
            <StatCard
              icon={<BatteryCharging className="h-5 w-5" />}
              label="Battery Voltage"
              value={
                safeData.batteryVoltage !== null
                  ? `${safeData.batteryVoltage.toFixed(1)}V`
                  : "N/A"
              }
              sub={batteryMeta}
              accent={
                batteryMeta === "GOOD"
                  ? "green"
                  : batteryMeta === "LOW"
                    ? "amber"
                    : "red"
              }
            />

            <StatCard
              icon={<Activity className="h-5 w-5" />}
              label="MIL"
              value={safeData.milOn ? "ON" : "OFF"}
              sub={safeData.milOn ? "Fault indicator active" : "No warning light"}
              accent={safeData.milOn ? "red" : "green"}
            />

            <StatCard
              icon={<Fuel className="h-5 w-5" />}
              label="Fuel Level"
              value={
                safeData.fuelLevelPct !== null
                  ? `${Math.round(safeData.fuelLevelPct)}%`
                  : "N/A"
              }
              sub={
                safeData.fuelLevelPct === null
                  ? "Not available"
                  : safeData.fuelLevelPct < 20
                    ? "LOW"
                    : "OK"
              }
              accent={
                safeData.fuelLevelPct !== null && safeData.fuelLevelPct < 20
                  ? "amber"
                  : "green"
              }
            />
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <DialGauge label="Speed" value={safeData.speedKph} max={220} unit="km/h" />
          <DialGauge label="Engine RPM" value={safeData.rpm} max={8000} unit="rpm" />
        </div>

        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-white/70">
          <SystemBadge
            icon={<Gauge className="h-3.5 w-3.5" />}
            text={`Distance ${safeData.distanceKm.toFixed(1)} km`}
          />
          <SystemBadge
            icon={<ShieldCheck className="h-3.5 w-3.5" />}
            text={`Health ${safeData.engineHealthLabel}`}
          />
          <SystemBadge
            icon={<Wrench className="h-3.5 w-3.5" />}
            text={`DTC ${safeData.dtcCount}`}
          />
        </div>
      </div>
    </section>
  );
}