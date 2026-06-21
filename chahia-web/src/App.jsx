import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import Web3 from "web3";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import SmartVehicleTracker from "./components/SmartVehicleTracker";
import {
  ShieldCheck,
  Wallet,
  Network,
  Thermometer,
  Droplets,
  Warehouse,
  Copy,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  Sparkles,
  Shield,
  Radio,
  RefreshCcw,
  LogOut,
  MapPin,
  Weight,
  ScanSearch,
  Satellite,
  Clock3,
  Cpu,
  Globe,
  Link2,
  Car,
  Gauge,
  Activity,
  Battery,
  DoorOpen,
  AlertCircle,
} from "lucide-react";
import { CONTRACT_ADDRESS, CONTRACT_ABI } from "./contract";
import { useAuth } from "./auth/AuthContext";
import GPSMap from "./components/GPSMap";
import { computeTelemetryHash } from "./services/hashService";

/** =========================
 * CONFIG
 * ========================= */
const SAIGON_CHAIN_ID_DEC = 202601;
const SAIGON_CHAIN_ID_HEX = "0x" + SAIGON_CHAIN_ID_DEC.toString(16);

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5050";
const BLOCKCHAIN_API = import.meta.env.VITE_BLOCKCHAIN_API || "http://localhost:6060";

const TELEMETRY_LATEST = `${API_BASE}/telemetry/latest`;
const TELEMETRY_HISTORY = `${API_BASE}/telemetry/history`;
const TELEMETRY_STREAM = `${API_BASE}/telemetry/stream`;
const RISK_ENDPOINT = `${API_BASE}/risk-score`;

const explorerAddr = (address) =>
  address ? `https://saigon-explorer.roninchain.com/address/${address}` : "#";

const explorerTx = (txHash) =>
  txHash ? `https://saigon-explorer.roninchain.com/tx/${txHash}` : "#";

/** =========================
 * I18N
 * ========================= */
const dictionaries = {
  fr: {
    dashboardTitle: "Telemetry Dashboard",
    dashboardSub:
      "ESP32 + Blynk monitoring with IoT telemetry, TinyML anomaly detection and blockchain verification.",
    network: "Réseau",
    wallet: "Portefeuille",
    user: "Utilisateur",
    connect: "Connect MetaMask",
    connected: "Connecté",
    logout: "Logout",
    device: "Device",
    lastSeen: "Dernière mise à jour",
    temperature: "Température",
    humidity: "Humidité",
    anomalyRisk: "Risque d'anomalie",
    source: "Source",
    irDetection: "Détection IR",
    detected: "DETECTED",
    clear: "CLEAR",
    poids: "Volume",
    ultrasonicWeight: "Volume calibré par ultrason",
    liveAI: "IA Live",
    gps: "GPS",
    validPosition: "Position valide",
    waitingFix: "En attente du fix",
    gpsLocation: "GPS Location",
    realTimeTracking: "Real-time tracking and live map",
    gpsFixed: "GPS Fixed",
    searching: "Searching",
    latitude: "Latitude",
    longitude: "Longitude",
    satellites: "Satellites",
    gpsStatus: "Statut GPS",
    lastUpdate: "Dernière mise à jour",
    openGoogleMaps: "Open current position in Google Maps",
    blockchainLayer: "Blockchain layer",
    offline: "Offline",
    openContract: "Open contract on explorer",
    copyContract: "Copy contract address",
    expectedNetwork: "Expected network",
    refreshTelemetry: "Refresh telemetry",
    environmentDetection: "Environment & Detection",
    liveSensors: "Live sensor values and TinyML result from backend datastreams.",
    tinyMlLabel: "TinyML Label",
    tinyMlScore: "TinyML Score",
    telemetryFeed: "Telemetry Feed",
    telemetryFeedDesc: "Recent temperature, humidity, IR, volume and TinyML samples.",
    time: "Time",
    temp: "Temp",
    hum: "Hum",
    ir: "IR",
    ia: "IA",
    noTelemetry: "No telemetry yet. Make sure the backend is receiving values.",
    tipSse: "Tip: if SSE /telemetry/stream is enabled, the dashboard updates instantly.",
    live: "Live",
    vehicleTraceability: "Véhicule Traçabilité",
    vehicleDesc: "OBD2 live metrics fused with IoT telemetry.",
    vehicleDetails: "Open details",
    speed: "Vitesse",
    rpm: "RPM moteur",
    coolantTemp: "Température liquide",
    distanceTravelled: "Distance parcourue",
    obdStatus: "OBD Status",
    obdConnected: "Connected",
    obdDisconnected: "Disconnected",
    gpsDatastream: "Flux GPS",
    gnssQuality: "Qualité GNSS",
    locationLock: "État du verrouillage position",
    fixed: "FIXED",
    noFix: "NO FIX",
    anomalyRiskIA: "Anomaly Risk (IA)",
    analyzing: "Analyzing…",
    normal: "normal",
    openLink: "Open link",
    copied: "Copied",
    copyFailed: "Could not copy.",
    welcome: "Welcome",
    welcomeText: "Connect MetaMask and start telemetry monitoring.",
    wrongNetwork: "Wrong network",
    switchNetwork: `Switch to Ronin Saigon (chainId ${SAIGON_CHAIN_ID_DEC}).`,
    connectionFailed: "Connection failed",
    telemetryError: "Telemetry",
    blockchainSend: "Store on Blockchain",
    blockchainSending: "Sending proof...",
    blockchainSent: "Proof stored",
    blockchainError: "Blockchain error",
    blockchainNoTelemetry: "No telemetry data available",
    blockchainTxStored: "Telemetry proof stored on blockchain",
    blockchainProof: "Blockchain proof",
    txHash: "Tx Hash",
    engineLoad: "Charge moteur",
    throttle: "Accélérateur",
    fuelLevel: "Niveau carburant",
    batteryVoltage: "Tension batterie",
    batteryStatus: "Statut batterie",
    milStatus: "Voyant moteur",
    dtcCodes: "Codes défaut",
    doors: "Portes",
    doorFL: "Porte AVG",
    doorFR: "Porte AVD",
    doorRL: "Porte ARG",
    doorRR: "Porte ARD",
    trunk: "Coffre",
    tyrePressure: "Pression pneus",
    rearLeft: "Arrière gauche",
    engineHealth: "Santé moteur",
    excellent: "EXCELLENT",
    good: "BON",
    watch: "SURVEILLER",
    critical: "CRITIQUE",
    unknown: "INCONNU",
    blockchainVerified: "Vérifié Blockchain",
    blockchainNotVerified: "Non vérifié",
    dataIntegrity: "Intégrité des données",
    hashVerified: "Hash vérifié",
    hashMismatch: "Hash incorrect",
  },
  en: {
    dashboardTitle: "Telemetry Dashboard",
    dashboardSub:
      "ESP32 + Blynk monitoring with IoT telemetry, TinyML anomaly detection and blockchain verification.",
    network: "Network",
    wallet: "Wallet",
    user: "User",
    connect: "Connect MetaMask",
    connected: "Connected",
    logout: "Logout",
    device: "Device",
    lastSeen: "Last seen",
    temperature: "Temperature",
    humidity: "Humidity",
    anomalyRisk: "Anomaly Risk",
    source: "Source",
    irDetection: "IR Detection",
    detected: "DETECTED",
    clear: "CLEAR",
    poids: "Volume",
    ultrasonicWeight: "Ultrasonic calibrated volume",
    liveAI: "Live AI",
    gps: "GPS",
    validPosition: "Valid position",
    waitingFix: "Waiting for fix",
    gpsLocation: "GPS Location",
    realTimeTracking: "Real-time tracking and live map",
    gpsFixed: "GPS Fixed",
    searching: "Searching",
    latitude: "Latitude",
    longitude: "Longitude",
    satellites: "Satellites",
    gpsStatus: "GPS Status",
    lastUpdate: "Last update",
    openGoogleMaps: "Open current position in Google Maps",
    blockchainLayer: "Blockchain layer",
    offline: "Offline",
    openContract: "Open contract on explorer",
    copyContract: "Copy contract address",
    expectedNetwork: "Expected network",
    refreshTelemetry: "Refresh telemetry",
    environmentDetection: "Environment & Detection",
    liveSensors: "Live sensor values and TinyML result from backend datastreams.",
    tinyMlLabel: "TinyML Label",
    tinyMlScore: "TinyML Score",
    telemetryFeed: "Telemetry Feed",
    telemetryFeedDesc: "Recent temperature, humidity, IR, volume and TinyML samples.",
    time: "Time",
    temp: "Temp",
    hum: "Hum",
    ir: "IR",
    ia: "AI",
    noTelemetry: "No telemetry yet. Make sure the backend is receiving values.",
    tipSse: "Tip: if SSE /telemetry/stream is enabled, the dashboard updates instantly.",
    live: "Live",
    vehicleTraceability: "Vehicle Traceability",
    vehicleDesc: "OBD2 live metrics fused with IoT telemetry.",
    vehicleDetails: "Open details",
    speed: "Speed",
    rpm: "Engine RPM",
    coolantTemp: "Coolant Temperature",
    distanceTravelled: "Distance Travelled",
    obdStatus: "OBD Status",
    obdConnected: "Connected",
    obdDisconnected: "Disconnected",
    gpsDatastream: "GPS datastream",
    gnssQuality: "GNSS quality",
    locationLock: "Location lock status",
    fixed: "FIXED",
    noFix: "NO FIX",
    anomalyRiskIA: "Anomaly Risk (IA)",
    analyzing: "Analyzing…",
    normal: "normal",
    openLink: "Open link",
    copied: "Copied",
    copyFailed: "Could not copy.",
    welcome: "Welcome",
    welcomeText: "Connect MetaMask and start telemetry monitoring.",
    wrongNetwork: "Wrong network",
    switchNetwork: `Switch to Ronin Saigon (chainId ${SAIGON_CHAIN_ID_DEC}).`,
    connectionFailed: "Connection failed",
    telemetryError: "Telemetry",
    blockchainSend: "Store on Blockchain",
    blockchainSending: "Sending proof...",
    blockchainSent: "Proof stored",
    blockchainError: "Blockchain error",
    blockchainNoTelemetry: "No telemetry data available",
    blockchainTxStored: "Telemetry proof stored on blockchain",
    blockchainProof: "Blockchain proof",
    txHash: "Tx Hash",
    engineLoad: "Engine Load",
    throttle: "Throttle",
    fuelLevel: "Fuel Level",
    batteryVoltage: "Battery Voltage",
    batteryStatus: "Battery Status",
    milStatus: "Check Engine",
    dtcCodes: "DTC Codes",
    doors: "Doors",
    doorFL: "Front Left",
    doorFR: "Front Right",
    doorRL: "Rear Left",
    doorRR: "Rear Right",
    trunk: "Trunk",
    tyrePressure: "Tyre Pressure",
    rearLeft: "Rear Left",
    engineHealth: "Engine Health",
    excellent: "EXCELLENT",
    good: "GOOD",
    watch: "WATCH",
    critical: "CRITICAL",
    unknown: "UNKNOWN",
    blockchainVerified: "Blockchain Verified",
    blockchainNotVerified: "Not Verified",
    dataIntegrity: "Data Integrity",
    hashVerified: "Hash Verified",
    hashMismatch: "Hash Mismatch",
  },
};

function getInitialLang() {
  return localStorage.getItem("chahia_lang") || "fr";
}

/** =========================
 * HELPERS
 * ========================= */
function shortAddr(address) {
  if (!address || typeof address !== "string") return "";
  if (address.length <= 10) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function shortHash(hash) {
  if (!hash || typeof hash !== "string") return "";
  if (hash.length <= 18) return hash;
  return `${hash.slice(0, 10)}…${hash.slice(-8)}`;
}

function classNames(...xs) {
  return xs.filter(Boolean).join(" ");
}

function toMs(ts) {
  const n = Number(ts);
  if (!Number.isFinite(n)) return null;
  return n < 2e12 ? n * 1000 : n;
}

function formatTs(ts) {
  try {
    const ms = toMs(ts);
    if (!ms) return "—";
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString();
  } catch {
    return "—";
  }
}

function formatRelativeTime(ts) {
  try {
    const ms = toMs(ts);
    if (!ms) return "—";
    const diff = Date.now() - ms;
    const seconds = Math.floor(diff / 1000);
    
    if (seconds < 5) return "just now";
    if (seconds < 60) return `${seconds}s ago`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  } catch {
    return "—";
  }
}

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

function toneDot(tone) {
  return tone === "danger"
    ? "bg-rose-400"
    : tone === "warn"
      ? "bg-amber-300"
      : tone === "ok"
        ? "bg-emerald-400"
        : "bg-white/30";
}

function asBool(value) {
  if (value === true || value === false) return value;
  if (value === 1 || value === "1") return true;
  if (value === 0 || value === "0") return false;
  if (typeof value === "string") {
    const v = value.trim().toLowerCase();
    if (["true", "yes", "on", "detected", "fixed"].includes(v)) return true;
    if (["false", "no", "off", "clear", "nofix", "no fix"].includes(v)) return false;
  }
  return null;
}

function toSafeNumber(v, fallback = null) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeAiLevel(v) {
  const s = String(v || "").trim().toUpperCase();
  if (s === "NORMAL") return "LOW";
  if (["LOW", "MEDIUM", "HIGH"].includes(s)) return s;
  return "UNKNOWN";
}

function riskTone(level) {
  const l = normalizeAiLevel(level);
  if (l === "HIGH") return "danger";
  if (l === "MEDIUM") return "warn";
  if (l === "LOW") return "ok";
  return "neutral";
}

function normalizeLatestPayload(j) {
  const raw = j?.data || j?.latest || j || null;
  if (!raw || typeof raw !== "object") return null;

  const rearLeftTyrePressureBar = toSafeNumber(
    raw?.vehicle?.rearLeftTyrePressureBar ??
      raw?.vehicle?.leftRearTyrePressureBar ??
      raw?.vehicle?.tpmsRlBar ??
      raw?.tpmsRlBar ??
      raw?.rearLeftTyrePressureBar,
    null
  );

  const frontPassengerDoorOpen = asBool(
    raw?.vehicle?.frontPassengerDoorOpen ??
      raw?.vehicle?.doors?.fr ??
      raw?.doors?.fr ??
      raw?.frontPassengerDoorOpen
  );

  const frontLeftDoorOpen = asBool(
    raw?.vehicle?.frontLeftDoorOpen ??
      raw?.vehicle?.doors?.fl ??
      raw?.doors?.fl ??
      raw?.frontLeftDoorOpen
  );

  const rearLeftDoorOpen = asBool(
    raw?.vehicle?.rearLeftDoorOpen ??
      raw?.vehicle?.doors?.rl ??
      raw?.doors?.rl ??
      raw?.rearLeftDoorOpen
  );

  const rearRightDoorOpen = asBool(
    raw?.vehicle?.rearRightDoorOpen ??
      raw?.vehicle?.doors?.rr ??
      raw?.doors?.rr ??
      raw?.rearRightDoorOpen
  );

  const trunkOpen = asBool(
    raw?.vehicle?.trunkOpen ??
      raw?.vehicle?.doors?.trunk ??
      raw?.doors?.trunk ??
      raw?.trunkOpen
  );

  const latitude = toSafeNumber(
    raw?.location?.latitude ??
      raw?.gps?.latitude ??
      raw?.latitude ??
      raw?.gpsLat
  );

  const longitude = toSafeNumber(
    raw?.location?.longitude ??
      raw?.gps?.longitude ??
      raw?.longitude ??
      raw?.gpsLng
  );

  const gpsFixed = asBool(
    raw?.location?.gpsFixed ??
      raw?.gps?.gpsFixed ??
      raw?.gpsFixed
  );

  const satellites = toSafeNumber(
    raw?.location?.satellites ??
      raw?.gps?.satellites ??
      raw?.satellites,
    0
  );

  const poids = toSafeNumber(
    raw?.poids ??
      raw?.weight ??
      raw?.mass ??
      raw?.V3
  );

  const aiRiskScore = toSafeNumber(
    raw?.ai?.riskScore ??
      raw?.riskScore ??
      raw?.aiScore ??
      raw?.confidence
  );

  const aiRiskClass =
    raw?.ai?.riskClass ??
    raw?.riskClass ??
    raw?.predictedLabel ??
    raw?.label ??
    "UNKNOWN";

  const aiModelVersion =
    raw?.ai?.modelVersion ??
    raw?.modelVersion ??
    null;

  const speedKph = toSafeNumber(
    raw?.vehicle?.speedKph ?? raw?.speedKph ?? raw?.V7,
    0
  );
  const rpm = toSafeNumber(
    raw?.vehicle?.rpm ?? raw?.rpm ?? raw?.V8,
    0
  );
  const coolantTempC = toSafeNumber(
    raw?.vehicle?.coolantTempC ?? raw?.coolantTempC ?? raw?.V9
  );
  const distanceKm = toSafeNumber(
    raw?.vehicle?.distanceKm ?? raw?.distanceKm ?? raw?.V10,
    0
  );
  const obdConnected = asBool(
    raw?.vehicle?.obdConnected ?? raw?.obdConnected
  );
  const engineLoadPct = toSafeNumber(
    raw?.vehicle?.engineLoadPct ?? raw?.engineLoadPct
  );
  const throttlePct = toSafeNumber(
    raw?.vehicle?.throttlePct ?? raw?.throttlePct
  );
  const fuelLevelPct = toSafeNumber(
    raw?.vehicle?.fuelLevelPct ?? raw?.fuelLevelPct
  );
  const batteryVoltage = toSafeNumber(
    raw?.vehicle?.batteryVoltage ?? raw?.batteryVoltage
  );
  const batteryStatus =
    raw?.vehicle?.batteryStatus ?? raw?.batteryStatus ?? null;
  const milOn = asBool(raw?.vehicle?.milOn ?? raw?.milOn);

  const dtcCodes = Array.isArray(raw?.vehicle?.dtcCodes)
    ? raw.vehicle.dtcCodes.filter(Boolean)
    : typeof (raw?.vehicle?.dtcCodes ?? raw?.dtcCodes) === "string"
      ? String(raw?.vehicle?.dtcCodes ?? raw?.dtcCodes)
          .split(/[;,\s]+/)
          .map((item) => item.trim())
          .filter(Boolean)
      : [];

  const dtcCount = toSafeNumber(
    raw?.vehicle?.dtcCount ?? raw?.dtcCount,
    dtcCodes.length
  );

  const engineHealthScore = toSafeNumber(
    raw?.vehicle?.engineHealthScore ?? raw?.engineHealthScore
  );

  const engineHealthStatus =
    raw?.vehicle?.engineHealthStatus ?? raw?.engineHealthStatus ?? null;

  const validLat = Number.isFinite(latitude) && Math.abs(latitude) <= 90;
  const validLng = Number.isFinite(longitude) && Math.abs(longitude) <= 180;
  const nonZeroGps = !(latitude === 0 && longitude === 0);

  return {
    ...raw,
    _id: raw?._id ?? null,
    deviceId: raw?.deviceId || "ESP32-01",
    lotId: raw?.lotId || "LOT-001",
    ts: raw?.ts ?? raw?.timestamp ?? raw?.createdAt ?? Date.now(),
    temperature: toSafeNumber(raw?.temperature),
    humidity: toSafeNumber(raw?.humidity),
    poids: Number.isFinite(poids) ? poids : null,
    irDetection: asBool(raw?.irDetection ?? raw?.irState ?? raw?.ir),
    dataHash: raw?.dataHash ?? null,
    txHash: raw?.txHash ?? null,
    location: {
      latitude: validLat && nonZeroGps ? latitude : null,
      longitude: validLng && nonZeroGps ? longitude : null,
      gpsFixed: gpsFixed === true,
      satellites: Number.isFinite(satellites) ? satellites : 0,
    },
    ai: {
      riskClass: normalizeAiLevel(aiRiskClass),
      riskScore: Number.isFinite(aiRiskScore) ? aiRiskScore : null,
      modelVersion: aiModelVersion || null,
    },
    vehicle: {
      speedKph: Number.isFinite(speedKph) ? speedKph : 0,
      rpm: Number.isFinite(rpm) ? rpm : 0,
      coolantTempC: Number.isFinite(coolantTempC) ? coolantTempC : null,
      distanceKm: Number.isFinite(distanceKm) ? distanceKm : 0,
      obdConnected: obdConnected === true,
      engineLoadPct: Number.isFinite(engineLoadPct) ? engineLoadPct : null,
      throttlePct: Number.isFinite(throttlePct) ? throttlePct : null,
      fuelLevelPct: Number.isFinite(fuelLevelPct) ? fuelLevelPct : null,
      batteryVoltage: Number.isFinite(batteryVoltage) ? batteryVoltage : null,
      batteryStatus: batteryStatus ? String(batteryStatus).toUpperCase() : null,
      milOn: milOn === true,
      dtcCount: Number.isFinite(dtcCount)
        ? Math.max(0, Math.round(dtcCount))
        : dtcCodes.length,
      dtcCodes,
      engineHealthScore: Number.isFinite(engineHealthScore)
        ? engineHealthScore
        : null,
      engineHealthStatus: engineHealthStatus
        ? String(engineHealthStatus).toUpperCase()
        : null,
      rearLeftTyrePressureBar: Number.isFinite(rearLeftTyrePressureBar)
        ? rearLeftTyrePressureBar
        : null,
      frontPassengerDoorOpen: frontPassengerDoorOpen === true,
      frontLeftDoorOpen: frontLeftDoorOpen === true,
      rearLeftDoorOpen: rearLeftDoorOpen === true,
      rearRightDoorOpen: rearRightDoorOpen === true,
      trunkOpen: trunkOpen === true,
      doors: {
        fl: frontLeftDoorOpen === true,
        fr: frontPassengerDoorOpen === true,
        rl: rearLeftDoorOpen === true,
        rr: rearRightDoorOpen === true,
        trunk: trunkOpen === true,
      },
    },
  };
}

function normalizeHistoryPayload(payload) {
  const history = payload?.data || payload?.items || payload || [];
  if (!Array.isArray(history)) return [];
  return history
    .map((item) => normalizeLatestPayload(item))
    .filter(Boolean);
}

/** =========================
 * UI COMPONENTS
 * ========================= */
function Toast({ toast, onClose, t }) {
  if (!toast || !toast.text) return null;

  const iconMap = {
    success: <CheckCircle2 className="h-5 w-5" />,
    warn: <AlertTriangle className="h-5 w-5" />,
    error: <XCircle className="h-5 w-5" />,
    info: <Sparkles className="h-5 w-5" />,
  };

  const styleMap = {
    success: "ring-emerald-400/30 bg-emerald-500/10",
    warn: "ring-amber-400/30 bg-amber-500/10",
    error: "ring-rose-400/30 bg-rose-500/10",
    info: "ring-yellow-400/30 bg-yellow-500/10",
  };

  const type = toast.type || "info";

  return (
    <AnimatePresence>
      <motion.div
        initial={{ y: -12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: -12, opacity: 0 }}
        className={classNames(
          "fixed left-1/2 top-5 z-50 w-[92%] max-w-2xl -translate-x-1/2 rounded-2xl",
          "ring-1 backdrop-blur-xl shadow-[0_20px_60px_rgba(0,0,0,.45)] border border-white/10",
          styleMap[type]
        )}
      >
        <div className="flex items-start gap-3 p-4">
          <div className="mt-0.5 text-white/90">{iconMap[type]}</div>

          <div className="flex-1">
            <div className="text-sm font-semibold text-white/95">
              {toast.title || "Info"}
            </div>

            <div className="text-sm text-white/80 mt-0.5 break-words">
              {toast.text}
            </div>

            {toast.href && (
              <a
                href={toast.href}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-2 text-xs text-white/80 hover:text-white"
              >
                <ExternalLink className="h-4 w-4" />
                {t.openLink}
              </a>
            )}
          </div>

          <button
            onClick={onClose}
            className="rounded-xl p-2 text-white/70 hover:text-white hover:bg-white/10 transition"
            aria-label="close"
          >
            ✕
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

function Stat({ icon, label, value, sub, right, onClick }) {
  return (
    <button
      onClick={onClick}
      disabled={!onClick}
      className={classNames(
        "text-left rounded-2xl border border-white/10 bg-white/[0.04] p-4",
        "shadow-[0_18px_45px_rgba(0,0,0,.35)]",
        onClick
          ? "hover:bg-white/[0.06] transition cursor-pointer"
          : "cursor-default"
      )}
    >
      <div className="flex items-center gap-3">
        <div className="rounded-xl border border-white/10 bg-white/[0.05] p-2">
          {icon}
        </div>

        <div className="flex-1">
          <div className="text-xs text-white/60">{label}</div>

          <div className="text-lg font-black tracking-tight text-white/95">
            {value ?? "—"}
          </div>

          {sub && <div className="text-xs text-white/55 mt-0.5">{sub}</div>}
        </div>

        {right}
      </div>
    </button>
  );
}

function GlassCard({ title, desc, icon, right, children }) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] shadow-[0_18px_55px_rgba(0,0,0,.40)] overflow-hidden">
      <div className="p-5 border-b border-white/10 bg-gradient-to-b from-white/[0.06] to-transparent">
        <div className="flex items-start gap-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-2">
            {icon}
          </div>
          <div className="flex-1">
            <div className="text-base font-black text-white/95">{title}</div>
            <div className="text-sm text-white/60 mt-0.5">{desc}</div>
          </div>
          {right}
        </div>
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

function RiskBadge({ risk, loading, source, t }) {
  const level = risk?.level || "—";
  const score = typeof risk?.score === "number" ? risk.score : null;

  const toneMap = {
    HIGH: "border-rose-400/30 bg-rose-500/10 text-rose-100",
    MEDIUM: "border-amber-300/30 bg-amber-500/10 text-amber-100",
    LOW: "border-emerald-400/30 bg-emerald-500/10 text-emerald-100",
  };

  const tone = toneMap[level] || "border-white/10 bg-white/[0.03] text-white/80";

  return (
    <div className={classNames("rounded-2xl border px-4 py-3", tone)}>
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2">
          <Shield className="h-4 w-4" />
          <span className="text-xs opacity-90">{t.anomalyRiskIA}</span>
        </div>
        <div className="text-xs opacity-90">
          {loading ? t.analyzing : score !== null ? `${score.toFixed(1)}/100` : "—"}
        </div>
      </div>
      <div className="mt-1 text-sm font-black">{level}</div>
      <div className="mt-1 text-xs opacity-80 break-words">
        {risk?.reasons?.join(", ") || t.normal}
      </div>
      <div className="mt-2 text-[11px] opacity-70">
        {t.source}: {source || "—"}
      </div>
    </div>
  );
}

function RingGauge({ value = 0, max = 100, label, unit, icon }) {
  const safeValue = clamp(Number(value) || 0, 0, max);
  const deg = (safeValue / max) * 270;

  return (
    <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
      <div className="mb-3 flex items-center gap-2 text-xs text-white/60">
        {icon}
        <span>{label}</span>
      </div>

      <div className="mx-auto flex h-36 w-36 items-center justify-center rounded-full relative">
        <div
          className="absolute inset-0 rounded-full"
          style={{
            background: `conic-gradient(from 225deg, rgba(255,80,80,0.95) 0deg, rgba(255,196,64,0.95) ${deg}deg, rgba(255,255,255,0.08) ${deg}deg 270deg, transparent 270deg 360deg)`,
          }}
        />
        <div className="absolute inset-[12px] rounded-full bg-[#0b1220] border border-white/10" />
        <div className="relative z-10 text-center">
          <div className="text-2xl font-black text-white">
            {Math.round(safeValue)}
          </div>
          <div className="text-xs text-white/55">{unit}</div>
        </div>
      </div>
    </div>
  );
}

function getBatteryTone(voltage, status) {
  const s = String(status || "").toUpperCase();
  const v = Number(voltage);
  if (s === "CRITICAL" || (Number.isFinite(v) && v < 11.8)) {
    return { label: "Critical", cls: "text-rose-200" };
  }
  if (s === "LOW" || (Number.isFinite(v) && v < 12.2)) {
    return { label: "Low", cls: "text-amber-200" };
  }
  if (s === "GOOD" || Number.isFinite(v)) {
    return { label: "Good", cls: "text-emerald-200" };
  }
  return { label: "Unknown", cls: "text-white/70" };
}

function getEngineHealthMeta(vehicle = {}) {
  const explicitScore = Number(vehicle?.engineHealthScore);
  let score = Number.isFinite(explicitScore) ? Math.max(0, Math.min(100, explicitScore)) : 100;

  if (!Number.isFinite(explicitScore)) {
    const coolant = Number(vehicle?.coolantTempC);
    const rpm = Number(vehicle?.rpm);
    const batteryVoltage = Number(vehicle?.batteryVoltage);
    const dtcCount = Number(vehicle?.dtcCount) || (Array.isArray(vehicle?.dtcCodes) ? vehicle.dtcCodes.length : 0);
    const milOn = asBool(vehicle?.milOn) === true;
    const obdConnected = asBool(vehicle?.obdConnected) === true;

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
    score = Math.max(0, Math.min(100, Math.round(score)));
  }

  const explicitStatus = String(vehicle?.engineHealthStatus || "").toUpperCase();
  const label = ["EXCELLENT", "GOOD", "WATCH", "CRITICAL"].includes(explicitStatus)
    ? explicitStatus
    : score >= 85
      ? "EXCELLENT"
      : score >= 70
        ? "GOOD"
        : score >= 45
          ? "WATCH"
          : "CRITICAL";

  const cls =
    label === "EXCELLENT"
      ? "text-emerald-200"
      : label === "GOOD"
        ? "text-lime-200"
        : label === "WATCH"
          ? "text-amber-200"
          : "text-rose-200";

  return { score, label, cls };
}

function VehicleTraceabilityCard({ telemetry, t }) {
  const v = telemetry?.vehicle || {};

  const speed = Number(v?.speedKph);
  const rpm = Number(v?.rpm);
  const obdConnected = v?.obdConnected === true;
  const engineHealthScore = Number.isFinite(Number(v?.engineHealthScore))
    ? Number(v.engineHealthScore)
    : 0;

  const engineHealthLabel =
    typeof v?.engineHealthStatus === "string" && v.engineHealthStatus.trim()
      ? v.engineHealthStatus.trim().toUpperCase()
      : engineHealthScore >= 85
        ? "EXCELLENT"
        : engineHealthScore >= 70
          ? "GOOD"
          : engineHealthScore >= 45
            ? "WATCH"
            : "CRITICAL";

  const translateEngineStatus = (status) => {
    const map = {
      EXCELLENT: t.excellent,
      GOOD: t.good,
      WATCH: t.watch,
      CRITICAL: t.critical,
      UNKNOWN: t.unknown,
    };
    return map[status] || status;
  };

  // Vérification blockchain
  const hasBlockchainProof = !!telemetry?.txHash;
  const hasDataHash = !!telemetry?.dataHash;

  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] shadow-[0_18px_55px_rgba(0,0,0,.40)] overflow-hidden">
      <div className="p-5 border-b border-white/10 bg-gradient-to-b from-white/[0.06] to-transparent">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-base font-black text-white/95">
              {t.vehicleTraceability}
            </div>
            <div className="mt-1 text-sm text-white/60">
              {t.vehicleDesc}
            </div>
            {/* Badge de vérification blockchain */}
            {hasBlockchainProof && (
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs text-emerald-100">
                <ShieldCheck className="h-3 w-3" />
                {t.blockchainVerified}
              </div>
            )}
          </div>

          <Link
            to="/vehicle"
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-300/20 bg-cyan-400/10 px-3 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-400/15 transition"
          >
            <Car className="h-4 w-4" />
            {t.vehicleDetails}
          </Link>
        </div>
      </div>

      <div className="p-5">
        {/* 4 jauges principales */}
        <div className="grid gap-3 md:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <div className="text-xs text-white/60">{t.obdStatus}</div>
            <div
              className={`mt-2 text-lg font-black ${
                obdConnected ? "text-emerald-200" : "text-amber-200"
              }`}
            >
              {obdConnected ? t.obdConnected : t.obdDisconnected}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <div className="text-xs text-white/60">{t.speed}</div>
            <div className="mt-2 text-lg font-black text-white/95">
              {Number.isFinite(speed) ? `${Math.round(speed)} km/h` : "—"}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <div className="text-xs text-white/60">{t.rpm}</div>
            <div className="mt-2 text-lg font-black text-white/95">
              {Number.isFinite(rpm) ? Math.round(rpm) : "—"}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <div className="text-xs text-white/60">{t.engineHealth}</div>
            <div className="mt-2 text-lg font-black text-cyan-100">
              {engineHealthScore}/100
            </div>
            <div className="mt-1 text-xs text-white/55">
              {translateEngineStatus(engineHealthLabel)}
            </div>
          </div>
        </div>

        {/* Indicateur d'intégrité blockchain */}
        {hasDataHash && (
          <div className="mt-3 rounded-2xl border border-white/10 bg-black/20 p-3">
            <div className="flex items-center justify-between">
              <div className="text-xs text-white/60">{t.dataIntegrity}</div>
              <div className={`text-xs font-semibold ${hasBlockchainProof ? 'text-emerald-200' : 'text-amber-200'}`}>
                {hasBlockchainProof ? t.hashVerified : t.hashMismatch}
              </div>
            </div>
            <div className="mt-1 text-xs text-white/40 font-mono truncate">
              {telemetry.dataHash}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** =========================
 * APP
 * ========================= */
export default function App() {
  const { signOut, user } = useAuth();

  const [lang, setLang] = useState(getInitialLang());
  const t = dictionaries[lang] || dictionaries.fr;

  const [account, setAccount] = useState("");
  const [chainId, setChainId] = useState("");
  const [contract, setContract] = useState(null);

  const [telemetry, setTelemetry] = useState(null);
  const [history, setHistory] = useState([]);
  const [risk, setRisk] = useState(null);
  const [riskSource, setRiskSource] = useState("—");
  const [proofInfo, setProofInfo] = useState(null);
  const [onlineStatus, setOnlineStatus] = useState("UNKNOWN");

  const sseRef = useRef(null);
  const toastTimeoutRef = useRef(null);

  const [toast, setToast] = useState({
    type: "info",
    title: t.welcome,
    text: t.welcomeText,
    href: "",
  });

  const [loading, setLoading] = useState({
    connect: false,
    telemetry: false,
    risk: false,
    blockchain: false,
  });

  const isConnected = useMemo(() => !!account && !!contract, [account, contract]);
  const isSaigon = useMemo(
    () => chainId?.toLowerCase() === SAIGON_CHAIN_ID_HEX.toLowerCase(),
    [chainId]
  );

  useEffect(() => {
    localStorage.setItem("chahia_lang", lang);
  }, [lang]);

  useEffect(() => {
    setToast((prev) =>
      prev?.text
        ? prev
        : {
            type: "info",
            title: t.welcome,
            text: t.welcomeText,
            href: "",
          }
    );
  }, [t.welcome, t.welcomeText]);

  const toggleLang = useCallback(() => {
    setLang((prev) => (prev === "fr" ? "en" : "fr"));
  }, []);

  const show = useCallback((type, title, text, href = "") => {
    setToast({ type, title, text, href });
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }
    toastTimeoutRef.current = setTimeout(
      () => setToast({ type: "", title: "", text: "", href: "" }),
      5200
    );
  }, []);

  const copy = useCallback(async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      show("success", t.copied, text);
    } catch {
      show("warn", "Copy", t.copyFailed);
    }
  }, [show, t.copied, t.copyFailed]);

  const connect = useCallback(async () => {
    try {
      setLoading((s) => ({ ...s, connect: true }));
      if (!window.ethereum) {
        throw new Error("MetaMask is not installed or disabled.");
      }

      await window.ethereum.request({ method: "eth_requestAccounts" });
      const currentChain = await window.ethereum.request({
        method: "eth_chainId",
      });
      setChainId(currentChain);

      if (currentChain.toLowerCase() !== SAIGON_CHAIN_ID_HEX.toLowerCase()) {
        show("warn", t.wrongNetwork, t.switchNetwork);
        try {
          await window.ethereum.request({
            method: "wallet_switchEthereumChain",
            params: [{ chainId: SAIGON_CHAIN_ID_HEX }],
          });
          const after = await window.ethereum.request({
            method: "eth_chainId",
          });
          setChainId(after);
        } catch {
          // ignore
        }
      }

      const web3 = new Web3(window.ethereum);
      const accounts = await web3.eth.getAccounts();
      const c = new web3.eth.Contract(CONTRACT_ABI, CONTRACT_ADDRESS);

      setAccount(accounts[0]);
      setContract(c);

      show("success", t.connected, `Wallet: ${shortAddr(accounts[0])}`);

      window.ethereum.removeAllListeners?.("accountsChanged");
      window.ethereum.removeAllListeners?.("chainChanged");
      window.ethereum.on?.("accountsChanged", (accs) =>
        setAccount(accs?.[0] || "")
      );
      window.ethereum.on?.("chainChanged", (x) => setChainId(x));
    } catch (e) {
      show("error", t.connectionFailed, e?.message || "Error");
    } finally {
      setLoading((s) => ({ ...s, connect: false }));
    }
  }, [show, t]);

  const loadTelemetry = useCallback(async () => {
    try {
      setLoading((s) => ({ ...s, telemetry: true }));

      const [latestRes, histRes] = await Promise.all([
        fetch(TELEMETRY_LATEST),
        fetch(`${TELEMETRY_HISTORY}?limit=40`),
      ]);

      const latestText = await latestRes.text();
      const histText = await histRes.text();

      let latestJson;
      let histJson;

      try {
        latestJson = JSON.parse(latestText);
      } catch {
        throw new Error(
          `Latest is not JSON. First chars: ${latestText.slice(0, 60)}`
        );
      }

      try {
        histJson = JSON.parse(histText);
      } catch {
        throw new Error(
          `History is not JSON. First chars: ${histText.slice(0, 60)}`
        );
      }

      if (!latestRes.ok) {
        throw new Error(latestJson?.error || "telemetry latest error");
      }
      if (!histRes.ok) {
        throw new Error(histJson?.error || "telemetry history error");
      }

      setOnlineStatus(latestJson?.status || "UNKNOWN");

      const latestPayload = normalizeLatestPayload(latestJson);
      const historyPayload = normalizeHistoryPayload(histJson);

      setTelemetry(latestPayload);
      setHistory(historyPayload);
    } catch (e) {
      show("error", t.telemetryError, e?.message || "Error");
    } finally {
      setLoading((s) => ({ ...s, telemetry: false }));
    }
  }, [show, t.telemetryError]);

  const startSSE = useCallback(() => {
    try {
      if (sseRef.current) {
        sseRef.current.close();
      }
      
      const es = new EventSource(TELEMETRY_STREAM);
      sseRef.current = es;

      es.onopen = () => {
        console.log("SSE connected");
      };

      es.onmessage = (ev) => {
        try {
          const j = JSON.parse(ev.data);
          const payload = normalizeLatestPayload(j);
          if (!payload) return;

          setTelemetry(payload);
          setOnlineStatus("ONLINE");
          setHistory((prev) => {
            const exists = prev.some(p => p._id === payload._id);
            if (exists) return prev;
            const next = [...prev, payload];
            return next.slice(-60);
          });
        } catch {
          // ignore
        }
      };

      es.onerror = () => {
        console.log("SSE disconnected, falling back to polling");
        try {
          es.close();
        } catch {
          // ignore
        }
        sseRef.current = null;
      };
    } catch {
      sseRef.current = null;
    }
  }, []);

  const useArduinoRiskOrFallback = useCallback(() => {
    const aiLevel = normalizeAiLevel(telemetry?.ai?.riskClass);
    const aiScore = Number(telemetry?.ai?.riskScore);

    if (aiLevel !== "UNKNOWN" && Number.isFinite(aiScore)) {
      setRisk({
        level: aiLevel,
        score: clamp(aiScore, 0, 100),
        reasons: [
          `Live TinyML label: ${aiLevel}`,
          `Model: ${telemetry?.ai?.modelVersion || "unknown"}`,
          "Source: Arduino smoothed inference",
        ],
      });
      setRiskSource("Arduino TinyML");
      return true;
    }

    return false;
  }, [telemetry]);

  const loadRisk = useCallback(async (deviceId) => {
    if (useArduinoRiskOrFallback()) return;

    try {
      setLoading((s) => ({ ...s, risk: true }));
      const id = deviceId || telemetry?.deviceId || "ESP32-01";

      const r = await fetch(
        `${RISK_ENDPOINT}?deviceId=${encodeURIComponent(id)}`
      );
      const j = await r.json();

      if (!r.ok) throw new Error(j?.error || "risk error");

      setRisk(j);
      setRiskSource("Backend fallback");
    } catch {
      const points = (history || []).slice(-25);
      if (points.length >= 6) {
        const temps = points
          .map((p) => Number(p.temperature))
          .filter(Number.isFinite);
        const hums = points
          .map((p) => Number(p.humidity))
          .filter(Number.isFinite);
        const poidsArr = points
          .map((p) => Number(p.poids))
          .filter(Number.isFinite);

        const tMin = Math.min(...temps);
        const tMax = Math.max(...temps);
        const hMin = Math.min(...hums);
        const hMax = Math.max(...hums);
        const pMin = poidsArr.length ? Math.min(...poidsArr) : 0;
        const pMax = poidsArr.length ? Math.max(...poidsArr) : 0;

        const tRisk =
          (tMax > 6 ? 20 : 0) +
          (tMax > 10 ? 25 : 0) +
          (tMin < -2 ? 10 : 0);
        const hRisk = (hMax > 85 ? 15 : 0) + (hMin < 35 ? 10 : 0);
        const pRisk = Math.abs(pMax - pMin) > 8 ? 15 : 0;

        const score = clamp(tRisk + hRisk + pRisk, 0, 100);
        const level = score >= 70 ? "HIGH" : score >= 40 ? "MEDIUM" : "LOW";

        setRisk({
          level,
          score,
          reasons: [
            "Fallback heuristic",
            `Temp range ${tMin.toFixed(1)} → ${tMax.toFixed(1)}°C`,
            `Hum range ${hMin.toFixed(0)} → ${hMax.toFixed(0)}%`,
            `Volume range ${pMin.toFixed(1)} → ${pMax.toFixed(1)}`,
          ],
        });
        setRiskSource("Local fallback");
      } else {
        setRisk(null);
        setRiskSource("No source");
      }
    } finally {
      setLoading((s) => ({ ...s, risk: false }));
    }
  }, [history, telemetry, useArduinoRiskOrFallback]);

  const storeOnBlockchain = useCallback(async () => {
    try {
      if (!telemetry?._id) {
        show("warn", t.blockchainError, t.blockchainNoTelemetry);
        return;
      }

      setLoading((s) => ({ ...s, blockchain: true }));

      show("info", t.blockchainProof, t.blockchainSending);

      const tsMs = toMs(telemetry?.ts);
      const unixTs = tsMs ? Math.floor(tsMs / 1000) : Math.floor(Date.now() / 1000);

      // Calculer le hash avec le service de hachage
      const dataHash = computeTelemetryHash({
        ...telemetry,
        ts: unixTs
      });

      // Construire le payload avec hash
      const payload = {
        telemetryId: telemetry._id,
        deviceId: telemetry.deviceId || "ESP32-01",
        lotId: telemetry.lotId || "LOT-001",
        timestamp: unixTs,

        // IoT
        temperature: telemetry.temperature ?? null,
        humidity: telemetry.humidity ?? null,
        poids: telemetry.poids ?? null,
        irDetection: telemetry.irDetection ?? null,

        // GPS
        latitude: telemetry.location?.latitude ?? null,
        longitude: telemetry.location?.longitude ?? null,
        satellites: telemetry.location?.satellites ?? 0,

        // OBD2
        speed: telemetry.vehicle?.speedKph ?? 0,
        rpm: telemetry.vehicle?.rpm ?? 0,
        coolantTemp: telemetry.vehicle?.coolantTempC ?? null,
        distance: telemetry.vehicle?.distanceKm ?? 0,
        obdConnected: telemetry.vehicle?.obdConnected ?? false,
        
        // OBD2 Extended
        engineLoadPct: telemetry.vehicle?.engineLoadPct ?? null,
        throttlePct: telemetry.vehicle?.throttlePct ?? null,
        fuelLevelPct: telemetry.vehicle?.fuelLevelPct ?? null,
        engineHealth: telemetry.vehicle?.engineHealthScore ?? null,
        milOn: telemetry.vehicle?.milOn ?? false,
        dtcCount: telemetry.vehicle?.dtcCount ?? 0,
        batteryVoltage: telemetry.vehicle?.batteryVoltage ?? null,
        
        // Hash pour vérification blockchain
        hash: dataHash
      };

      const res = await fetch(`${BLOCKCHAIN_API}/proof/store`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.details || data?.error || "Blockchain error");
      }

      const result = data?.data || null;
      setProofInfo(result);

      if (result?.txHash) {
        setTelemetry((prev) =>
          prev
            ? {
                ...prev,
                txHash: result.txHash,
                dataHash: result.hash ?? prev.dataHash,
              }
            : prev
        );
      }

      show(
        "success",
        t.blockchainSent,
        result?.txHash
          ? `${t.blockchainTxStored}: ${shortHash(result.txHash)}`
          : t.blockchainTxStored
      );
    } catch (e) {
      show("error", t.blockchainError, e?.message || "Error");
    } finally {
      setLoading((s) => ({ ...s, blockchain: false }));
    }
  }, [telemetry, show, t]);

  // Initialisation
  useEffect(() => {
    loadTelemetry();
    startSSE();

    const id = setInterval(() => {
      if (!sseRef.current) {
        loadTelemetry();
      }
    }, 5000);

    return () => {
      clearInterval(id);
      if (toastTimeoutRef.current) {
        clearTimeout(toastTimeoutRef.current);
      }
      try {
        sseRef.current?.close();
      } catch {
        // ignore
      }
      sseRef.current = null;
    };
  }, [loadTelemetry, startSSE]);

  useEffect(() => {
    if (!telemetry) return;
    loadRisk(telemetry?.deviceId);
  }, [telemetry?.ts, loadRisk, telemetry]);

  const chainLabel = chainId
    ? isSaigon
      ? "Ronin Saigon"
      : `Chain ${parseInt(chainId, 16)}`
    : "No network";

  const tVal = Number(telemetry?.temperature);
  const hVal = Number(telemetry?.humidity);
  const poids = Number(telemetry?.poids);

  const tempTone = !Number.isFinite(tVal)
    ? "neutral"
    : tVal > 10
      ? "danger"
      : tVal > 6
        ? "warn"
        : tVal < -2
          ? "warn"
          : "ok";

  const humTone = !Number.isFinite(hVal)
    ? "neutral"
    : hVal > 85
      ? "warn"
      : hVal < 35
        ? "warn"
        : "ok";

  const poidsTone = !Number.isFinite(poids)
    ? "neutral"
    : poids > 20
      ? "warn"
      : poids > 5
        ? "ok"
        : "neutral";

  const deviceId = telemetry?.deviceId || "—";
  const lastSeen = telemetry?.ts ? formatRelativeTime(telemetry.ts) : "—";
  const lastSeenFull = telemetry?.ts ? formatTs(telemetry.ts) : "—";

  const irDetection = asBool(telemetry?.irDetection);

  const latitude = Number(telemetry?.location?.latitude);
  const longitude = Number(telemetry?.location?.longitude);
  const gpsFixed = asBool(telemetry?.location?.gpsFixed);
  const satellites = Number(telemetry?.location?.satellites);

  const hasGps =
    gpsFixed === true &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180 &&
    !(latitude === 0 && longitude === 0);

  const liveAiLevel = normalizeAiLevel(telemetry?.ai?.riskClass);
  const liveAiScore = Number(telemetry?.ai?.riskScore);
  const liveAiModel = telemetry?.ai?.modelVersion || "—";

  return (
    <div className="min-h-full text-white/90">
      <Toast
        toast={toast}
        onClose={() => setToast({ type: "", title: "", text: "", href: "" })}
        t={t}
      />

      <div className="pointer-events-none fixed inset-0">
        <div className="absolute inset-0 opacity-80 bg-[radial-gradient(850px_520px_at_65%_18%,rgba(255,193,7,.18),transparent)]" />
        <div className="absolute inset-0 opacity-80 bg-[radial-gradient(950px_560px_at_25%_75%,rgba(244,63,94,.22),transparent)]" />
        <div className="absolute inset-0 opacity-70 bg-[radial-gradient(900px_520px_at_50%_110%,rgba(185,28,28,.25),transparent)]" />
      </div>

      <div className="relative mx-auto max-w-7xl px-5 py-8">
        {/* Header */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-white/70">
              <Sparkles className="h-4 w-4" />
              <span className="text-xs">Chahia • Food Traceability (V2)</span>
              <span className={`ml-2 inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border ${
                onlineStatus === "ONLINE" 
                  ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-100"
                  : "border-amber-400/30 bg-amber-500/10 text-amber-100"
              }`}>
                <span className={`h-1.5 w-1.5 rounded-full ${
                  onlineStatus === "ONLINE" ? "bg-emerald-400" : "bg-amber-400"
                }`} />
                {onlineStatus}
              </span>
            </div>

            <h1 className="text-2xl md:text-3xl font-black tracking-tight">
              {t.dashboardTitle} <span className="text-white/70">Chahia</span>
            </h1>

            <p className="text-sm text-white/60 max-w-2xl">{t.dashboardSub}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={toggleLang}
              className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 shadow-[0_18px_45px_rgba(0,0,0,.35)] hover:bg-white/[0.06] transition"
            >
              <span className="inline-flex items-center gap-2 text-sm font-semibold">
                <Globe className="h-4 w-4" />
                {lang.toUpperCase()}
              </span>
            </button>

            <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-2 shadow-[0_18px_45px_rgba(0,0,0,.35)]">
              <div className="flex items-center gap-2">
                <Network className="h-4 w-4 text-white/70" />
                <div className="text-xs text-white/70">{t.network}</div>
              </div>
              <div className="text-sm font-semibold">{chainLabel}</div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-2 shadow-[0_18px_45px_rgba(0,0,0,.35)]">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-white/70" />
                <div className="text-xs text-white/70">{t.wallet}</div>
              </div>
              <div className="text-sm font-semibold">
                {account ? shortAddr(account) : "Not connected"}
              </div>
            </div>

            {user ? (
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-2 shadow-[0_18px_45px_rgba(0,0,0,.35)]">
                <div className="text-xs text-white/70">{t.user}</div>
                <div className="text-sm font-semibold">
                  {user?.email || user?.name || "Signed in"}
                </div>
              </div>
            ) : null}

            <button
              onClick={connect}
              disabled={loading.connect}
              className={classNames(
                "rounded-2xl px-4 py-3 font-black shadow-[0_18px_45px_rgba(0,0,0,.35)] border border-white/10",
                "bg-gradient-to-b from-rose-500 to-amber-400",
                "hover:brightness-110 active:brightness-95 transition",
                "disabled:opacity-60 disabled:cursor-not-allowed text-black/90"
              )}
            >
              <span className="inline-flex items-center gap-2">
                {loading.connect ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <ShieldCheck className="h-5 w-5" />
                )}
                {account ? t.connected : t.connect}
              </span>
            </button>

            <button
              onClick={() => {
                signOut();
                window.location.href = "/auth";
              }}
              className="rounded-2xl px-4 py-3 font-black border border-white/10 bg-red-500/80 hover:bg-red-500 transition text-white shadow-[0_18px_45px_rgba(0,0,0,.35)]"
            >
              <span className="inline-flex items-center gap-2">
                <LogOut className="h-5 w-5" />
                {t.logout}
              </span>
            </button>
          </div>
        </div>

        {/* Stats Row 1 */}
        <div className="mt-6 grid gap-3 md:grid-cols-4">
          <Stat
            icon={<Radio className="h-5 w-5 text-white/80" />}
            label={t.device}
            value={deviceId}
            sub={`${t.lastSeen}: ${lastSeen}`}
          />

          <Stat
            icon={<Thermometer className="h-5 w-5 text-white/80" />}
            label={t.temperature}
            value={Number.isFinite(tVal) ? `${tVal.toFixed(1)} °C` : "—"}
            sub="Live from backend"
            right={
              <span
                className={classNames(
                  "h-2.5 w-2.5 rounded-full",
                  toneDot(tempTone)
                )}
              />
            }
          />

          <Stat
            icon={<Droplets className="h-5 w-5 text-white/80" />}
            label={t.humidity}
            value={Number.isFinite(hVal) ? `${hVal.toFixed(0)} %` : "—"}
            sub="Live from backend"
            right={
              <span
                className={classNames(
                  "h-2.5 w-2.5 rounded-full",
                  toneDot(humTone)
                )}
              />
            }
          />

          <Stat
            icon={<Shield className="h-5 w-5 text-white/80" />}
            label={t.anomalyRisk}
            value={
              risk
                ? `${risk.level} • ${risk.score?.toFixed?.(1) ?? risk.score}/100`
                : "—"
            }
            sub={loading.risk ? t.analyzing : `${t.source}: ${riskSource}`}
            onClick={() => loadRisk(deviceId)}
          />
        </div>

        {/* Stats Row 2 */}
        <div className="mt-3 grid gap-3 md:grid-cols-4">
          <Stat
            icon={<ScanSearch className="h-5 w-5 text-white/80" />}
            label={t.irDetection}
            value={irDetection == null ? "—" : irDetection ? t.detected : t.clear}
            sub="TCRT5000"
            right={
              <span
                className={classNames(
                  "h-2.5 w-2.5 rounded-full",
                  irDetection == null
                    ? "bg-white/30"
                    : irDetection
                      ? "bg-amber-300"
                      : "bg-emerald-400"
                )}
              />
            }
          />

          <Stat
            icon={<Weight className="h-5 w-5 text-white/80" />}
            label={t.poids}
            value={
              Number.isFinite(poids)
                ? `${poids.toFixed(2)} ${lang === "fr" ? "L" : "L"}`
                : "—"
            }
            sub={t.ultrasonicWeight}
            right={
              <span
                className={classNames(
                  "h-2.5 w-2.5 rounded-full",
                  toneDot(poidsTone)
                )}
              />
            }
          />

          <Stat
            icon={<Cpu className="h-5 w-5 text-white/80" />}
            label={t.liveAI}
            value={liveAiLevel}
            sub={
              Number.isFinite(liveAiScore)
                ? `${liveAiScore.toFixed(1)}/100 • ${liveAiModel}`
                : liveAiModel
            }
            right={
              <span
                className={classNames(
                  "h-2.5 w-2.5 rounded-full",
                  toneDot(riskTone(liveAiLevel))
                )}
              />
            }
          />

          <Stat
            icon={<MapPin className="h-5 w-5 text-white/80" />}
            label={t.gps}
            value={
              hasGps ? `${latitude.toFixed(5)}, ${longitude.toFixed(5)}` : "—"
            }
            sub={gpsFixed ? t.validPosition : t.waitingFix}
          />
        </div>

        {/* Main Content */}
        <div className="mt-6 grid gap-4 lg:grid-cols-[380px_1fr]">
          {/* Left Column */}
          <div className="space-y-4">
            <GlassCard
              title={t.gpsLocation}
              desc={t.realTimeTracking}
              icon={<MapPin className="h-5 w-5 text-white/80" />}
              right={
                <div
                  className={classNames(
                    "text-xs rounded-full px-3 py-1 border",
                    gpsFixed
                      ? "border-emerald-400/20 bg-emerald-500/10 text-emerald-100"
                      : "border-amber-300/20 bg-amber-500/10 text-amber-100"
                  )}
                >
                  {gpsFixed ? t.gpsFixed : t.searching}
                </div>
              }
            >
              <GPSMap lat={hasGps ? latitude : 0} lng={hasGps ? longitude : 0} />

              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                  <div className="text-xs text-white/60">{t.latitude}</div>
                  <div className="mt-1 text-lg font-black">
                    {hasGps ? latitude.toFixed(6) : "—"}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                  <div className="text-xs text-white/60">{t.longitude}</div>
                  <div className="mt-1 text-lg font-black">
                    {hasGps ? longitude.toFixed(6) : "—"}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                  <div className="flex items-center gap-2 text-xs text-white/60">
                    <Satellite className="h-4 w-4" />
                    <span>{t.satellites}</span>
                  </div>
                  <div className="mt-1 text-lg font-black">
                    {Number.isFinite(satellites) ? satellites : "—"}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                  <div className="text-xs text-white/60">{t.gpsStatus}</div>
                  <div className="mt-1 text-lg font-black">
                    {gpsFixed ? (
                      <span className="text-emerald-200">{t.validPosition}</span>
                    ) : (
                      <span className="text-amber-200">{t.searching}...</span>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-black/20 p-4 md:col-span-2">
                  <div className="flex items-center gap-2 text-xs text-white/60">
                    <Clock3 className="h-4 w-4" />
                    <span>{t.lastUpdate}</span>
                  </div>
                  <div className="mt-1 text-sm font-semibold">{lastSeenFull}</div>

                  {hasGps ? (
                    <a
                      href={`https://www.google.com/maps?q=${latitude},${longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 inline-flex items-center gap-2 text-sm text-amber-200 hover:text-white transition"
                    >
                      <ExternalLink className="h-4 w-4" />
                      {t.openGoogleMaps}
                    </a>
                  ) : null}
                </div>
              </div>
            </GlassCard>

            <VehicleTraceabilityCard telemetry={telemetry} t={t} />

            <div className="rounded-3xl border border-white/10 bg-white/[0.04] shadow-[0_18px_55px_rgba(0,0,0,.40)] p-5">
              <div className="flex items-center justify-between">
                <div className="text-sm font-black text-white/90">
                  {t.blockchainLayer}
                </div>
                <div
                  className={classNames(
                    "text-xs px-2 py-1 rounded-full border border-white/10 bg-white/[0.03]",
                    isConnected ? "text-emerald-200" : "text-white/60"
                  )}
                >
                  {isConnected ? t.connected : t.offline}
                </div>
              </div>

              <div className="mt-4 space-y-2">
                <button
                  onClick={() =>
                    window.open(explorerAddr(CONTRACT_ADDRESS), "_blank")
                  }
                  className="w-full rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-left hover:bg-white/[0.06] transition"
                >
                  <div className="flex items-center gap-2">
                    <ExternalLink className="h-4 w-4 text-white/70" />
                    <div className="text-sm font-semibold">
                      {t.openContract}
                    </div>
                  </div>
                  <div className="text-xs text-white/60 mt-1 break-all">
                    {CONTRACT_ADDRESS}
                  </div>
                </button>

                <button
                  onClick={() => copy(CONTRACT_ADDRESS)}
                  className="w-full rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-left hover:bg-white/[0.06] transition"
                >
                  <div className="flex items-center gap-2">
                    <Copy className="h-4 w-4 text-white/70" />
                    <div className="text-sm font-semibold">
                      {t.copyContract}
                    </div>
                  </div>
                  <div className="text-xs text-white/60 mt-1">
                    Use for verification & audits
                  </div>
                </button>

                <button
                  onClick={storeOnBlockchain}
                  disabled={loading.blockchain || !telemetry?._id}
                  className={classNames(
                    "w-full rounded-2xl px-4 py-3 font-black border border-white/10",
                    "bg-gradient-to-b from-rose-500 to-amber-400 text-black/90",
                    "hover:brightness-110 active:brightness-95 transition",
                    "disabled:opacity-60 disabled:cursor-not-allowed"
                  )}
                >
                  <span className="inline-flex items-center justify-center gap-2">
                    {loading.blockchain ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <Link2 className="h-5 w-5" />
                    )}
                    {loading.blockchain
                      ? t.blockchainSending
                      : t.blockchainSend}
                  </span>
                </button>
              </div>

              <div className="mt-4 text-xs text-white/55">
                {t.expectedNetwork}: <b>Ronin Saigon</b> (chainId{" "}
                {SAIGON_CHAIN_ID_DEC})
              </div>

              {proofInfo?.txHash || telemetry?.txHash ? (
                <div className="mt-4 rounded-2xl border border-white/10 bg-black/20 p-4">
                  <div className="text-xs text-white/60">{t.txHash}</div>
                  <div className="mt-1 text-sm font-semibold break-all">
                    {proofInfo?.txHash || telemetry?.txHash}
                  </div>
                  <button
                    onClick={() => window.open(explorerTx(proofInfo?.txHash || telemetry?.txHash), "_blank")}
                    className="mt-2 text-xs text-amber-200 hover:text-white transition"
                  >
                    View on Explorer →
                  </button>
                </div>
              ) : null}
            </div>

            <RiskBadge risk={risk} loading={loading.risk} source={riskSource} t={t} />

            <button
              onClick={loadTelemetry}
              disabled={loading.telemetry}
              className={classNames(
                "w-full rounded-2xl px-4 py-3 font-black border border-white/10",
                "bg-white/[0.06] hover:bg-white/[0.10] transition",
                "disabled:opacity-60 disabled:cursor-not-allowed"
              )}
            >
              <span className="inline-flex items-center justify-center gap-2">
                {loading.telemetry ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <RefreshCcw className="h-5 w-5" />
                )}
                {t.refreshTelemetry}
              </span>
            </button>
          </div>

          {/* Right Column */}
          <div className="space-y-4">
            <GlassCard
              title={t.environmentDetection}
              desc={t.liveSensors}
              icon={<Warehouse className="h-5 w-5 text-white/80" />}
              right={
                <div className="text-xs rounded-full px-3 py-1 border border-white/10 bg-white/[0.03] text-white/70">
                  {t.live}
                </div>
              }
            >
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                  <div className="text-xs text-white/60">{t.irDetection}</div>
                  <div className="mt-1 text-lg font-black">
                    {irDetection == null ? "—" : irDetection ? (
                      <span className="text-amber-200">{t.detected}</span>
                    ) : (
                      <span className="text-emerald-200">{t.clear}</span>
                    )}
                  </div>
                  <div className="text-xs text-white/55 mt-1">
                    TCRT5000 sensor
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                  <div className="text-xs text-white/60">{t.poids}</div>
                  <div className="mt-1 text-lg font-black">
                    {Number.isFinite(poids)
                      ? `${poids.toFixed(2)} ${lang === "fr" ? "L" : "L"}`
                      : "—"}
                  </div>
                  <div className="text-xs text-white/55 mt-1">
                    {t.ultrasonicWeight}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                  <div className="text-xs text-white/60">{t.tinyMlLabel}</div>
                  <div className="mt-1 text-lg font-black">
                    <span
                      className={
                        liveAiLevel === "HIGH"
                          ? "text-rose-200"
                          : liveAiLevel === "MEDIUM"
                            ? "text-amber-200"
                            : liveAiLevel === "LOW"
                              ? "text-emerald-200"
                              : "text-white"
                      }
                    >
                      {liveAiLevel}
                    </span>
                  </div>
                  <div className="text-xs text-white/55 mt-1">
                    Smoothed label from ESP32
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                  <div className="text-xs text-white/60">{t.tinyMlScore}</div>
                  <div className="mt-1 text-lg font-black">
                    {Number.isFinite(liveAiScore)
                      ? `${liveAiScore.toFixed(1)} / 100`
                      : "—"}
                  </div>
                  <div className="text-xs text-white/55 mt-1">
                    {liveAiModel}
                  </div>
                </div>
              </div>
            </GlassCard>

            <GlassCard
              title={t.telemetryFeed}
              desc={t.telemetryFeedDesc}
              icon={<Radio className="h-5 w-5 text-white/80" />}
              right={
                <div className="text-xs rounded-full px-3 py-1 border border-white/10 bg-white/[0.03] text-white/70">
                  Last {Math.min(history?.length || 0, 40)}
                </div>
              }
            >
              <div className="rounded-2xl border border-white/10 bg-black/20 overflow-hidden">
                <div className="grid grid-cols-6 gap-0 px-4 py-3 text-xs font-bold text-white/70 border-b border-white/10 bg-white/[0.03]">
                  <div>{t.time}</div>
                  <div>{t.temp}</div>
                  <div>{t.hum}</div>
                  <div>{t.ir}</div>
                  <div>{t.poids}</div>
                  <div>{t.ia}</div>
                </div>

                <div className="max-h-[320px] overflow-auto">
                  {(history || [])
                    .slice()
                    .reverse()
                    .slice(0, 40)
                    .map((row, i) => {
                      const rt = Number(row?.temperature);
                      const rh = Number(row?.humidity);
                      const rp = Number(row?.poids);
                      const rir = asBool(row?.irDetection);
                      const rAiLabel = normalizeAiLevel(row?.ai?.riskClass);
                      const rAiScore = Number(row?.ai?.riskScore);

                      return (
                        <div
                          key={row?._id || `${row?.ts}-${i}`}
                          className="grid grid-cols-6 gap-0 px-4 py-3 border-b border-white/5 text-sm hover:bg-white/[0.03] transition"
                        >
                          <div className="text-white/70 text-xs">
                            {formatRelativeTime(row?.ts)}
                          </div>
                          <div className="font-black">
                            {Number.isFinite(rt) ? rt.toFixed(1) : "—"}
                          </div>
                          <div className="font-black">
                            {Number.isFinite(rh) ? rh.toFixed(0) : "—"}
                          </div>
                          <div className="font-black">
                            {rir == null ? "—" : rir ? "YES" : "NO"}
                          </div>
                          <div className="font-black">
                            {Number.isFinite(rp)
                              ? `${rp.toFixed(2)} L`
                              : "—"}
                          </div>
                          <div className="font-black">
                            {rAiLabel !== "UNKNOWN"
                              ? `${rAiLabel}${Number.isFinite(rAiScore) ? ` (${rAiScore.toFixed(0)})` : ""}`
                              : "—"}
                          </div>
                        </div>
                      );
                    })}

                  {!history || history.length === 0 ? (
                    <div className="p-4 text-sm text-white/55">
                      {t.noTelemetry}
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="mt-4 text-xs text-white/55">{t.tipSse}</div>
            </GlassCard>
          </div>
        </div>

        <div className="mt-8 text-center text-xs text-white/40">
          Chahia Food-Traceability • ESP32 • Backend • Blockchain • TinyML • OBD2
        </div>
      </div>
    </div>
  );
}