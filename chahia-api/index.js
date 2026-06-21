import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import multer from "multer";
import axios from "axios";
import FormData from "form-data";
import Web3 from "web3";
import mongoose from "mongoose";

import Telemetry from "./src/models/Telemetry.js";
import Alert from "./src/models/Alert.js";
import IntegrityProof from "./src/models/IntegrityProof.js";
import { startMqttIngest, telemetryBus, getHardwareStatus } from "./src/telemetry.js";
import { IsolationForest } from "./src/isoforest.js";
import { buildLotFeatures } from "./src/features.js";

dotenv.config();

const app = express();
app.use(express.json({ limit: "1mb" }));

const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || "http://localhost:5173";
app.use(cors({ origin: FRONTEND_ORIGIN }));

const PORT = Number(process.env.PORT || 5050);
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/chahia";
const USE_MONGO = process.env.USE_MONGO !== "false";   // true by default
const RPC_URL = process.env.RONIN_URL;
const CONTRACT_ADDRESS = process.env.CONTRACT_ADDRESS;
const PINATA_JWT = process.env.PINATA_JWT;
const PINATA_GATEWAY = process.env.PINATA_GATEWAY || "https://gateway.pinata.cloud/ipfs/";

const N8N_WEBHOOK_URL = process.env.N8N_WEBHOOK_URL || "http://localhost:5678/webhook/chahia-alert";
const N8N_ENABLED = process.env.N8N_ENABLED !== "false";

if (!RPC_URL) throw new Error("Missing RONIN_URL in .env");
if (!CONTRACT_ADDRESS) throw new Error("Missing CONTRACT_ADDRESS in .env");
if (!PINATA_JWT) throw new Error("Missing PINATA_JWT in .env");

// ========== GLOBAL SLEEP HELPER ==========
async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ========== IN‑MEMORY FALLBACK (when MongoDB is OFF) ==========
if (!USE_MONGO) {
  console.log("ℹ️  USE_MONGO=false → Using in-memory storage (MongoDB disabled)");

  const genId = () => {
    const chars = "abcdef0123456789";
    let id = "";
    for (let i = 0; i < 24; i++) id += chars[Math.floor(Math.random() * 16)];
    return id;
  };

  const store = {
    telemetry: [],
    alert: [],
    integrityproof: []
  };

  const createMockModel = (collectionName) => {
    const coll = store[collectionName];

    const applyQuery = (arr, sortObj, limitVal) => {
      let result = [...arr];
      if (sortObj && typeof sortObj === "object") {
        const keys = Object.keys(sortObj);
        if (keys.length) {
          const key = keys[0];
          const dir = sortObj[key] === -1 ? -1 : 1;
          result.sort((a, b) => {
            if (a[key] == null) return 1;
            if (b[key] == null) return -1;
            if (a[key] < b[key]) return -dir;
            if (a[key] > b[key]) return dir;
            return 0;
          });
        }
      }
      if (limitVal !== undefined && limitVal >= 0) {
        result = result.slice(0, limitVal);
      }
      return result;
    };

    return {
      create: async (doc) => {
        const newDoc = { ...doc, _id: doc._id || genId(), createdAt: new Date(), updatedAt: new Date() };
        coll.push(newDoc);
        return {
          ...newDoc,
          toObject() { return { ...this }; },
          toJSON() { return { ...this }; }
        };
      },

      find: (query = {}) => {
        let filterFn = () => true;
        if (query && typeof query === "object") {
          filterFn = (doc) => {
            for (const k in query) {
              if (doc[k] !== query[k]) return false;
            }
            return true;
          };
        }

        const chain = {
          _filterFn: filterFn,
          _sortObj: null,
          _limitVal: undefined,

          sort(sortObj) {
            this._sortObj = sortObj;
            return this;
          },
          limit(n) {
            this._limitVal = n;
            return this;
          },
          async lean() {
            const filtered = coll.filter(this._filterFn);
            const result = applyQuery(filtered, this._sortObj, this._limitVal);
            return JSON.parse(JSON.stringify(result));
          },
          async exec() {
            return this.lean();
          }
        };
        return chain;
      },

      findOne: (query = {}) => {
        const chain = {
          _filterFn: (doc) => {
            for (const k in query) {
              if (doc[k] !== query[k]) return false;
            }
            return true;
          },
          _sortObj: null,
          sort(sortObj) {
            this._sortObj = sortObj;
            return this;
          },
          async lean() {
            const filtered = coll.filter(this._filterFn);
            const sorted = applyQuery(filtered, this._sortObj, 1);
            const doc = sorted[0] || null;
            return doc ? JSON.parse(JSON.stringify(doc)) : null;
          }
        };
        return chain;
      },

      findByIdAndUpdate: async (id, update, options = {}) => {
        const idx = coll.findIndex(doc => doc._id === id);
        if (idx === -1) return null;
        if (update && update.$set) {
          Object.assign(coll[idx], update.$set);
        }
        coll[idx].updatedAt = new Date();
        if (options.new) {
          return { ...coll[idx], toObject() { return { ...this }; } };
        }
        return { ...coll[idx], toObject() { return { ...this }; } };
      }
    };
  };

  // Replace the actual Mongoose models with in‑memory mock versions
  Object.assign(Telemetry, createMockModel("telemetry"));
  Object.assign(Alert, createMockModel("alert"));
  Object.assign(IntegrityProof, createMockModel("integrityproof"));
}


// ========== MONGOOSE CONNECTION (only when USE_MONGO=true) ==========
let connectMongoWithRetry;   // will be assigned below

if (USE_MONGO) {
  mongoose.connection.on("connected", () => {
    console.log("✅ Mongo connected:", MONGO_URI);
  });

  mongoose.connection.on("error", (err) => {
    console.error("❌ Mongo error:", err.message);
  });

  mongoose.connection.on("disconnected", () => {
    console.warn("⚠️ Mongo disconnected");
  });

  connectMongoWithRetry = async function (maxRetries = 10, delayMs = 5000) {
    let lastError = null;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        console.log(`🔄 Mongo connect attempt ${attempt}/${maxRetries}...`);
        await mongoose.connect(MONGO_URI, {
          serverSelectionTimeoutMS: 5000,
          socketTimeoutMS: 45000,
        });
        return;
      } catch (err) {
        lastError = err;
        console.error(`❌ Mongo connection failed (attempt ${attempt}/${maxRetries}):`, err.message);
        if (attempt < maxRetries) {
          await sleep(delayMs);
        }
      }
    }
    throw lastError;
  };

} else {
  // No MongoDB – just resolve immediately
  connectMongoWithRetry = async function () { };
}

// ===================== UPLOAD, ABI, ETC. (unchanged) =====================
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const ABI = [
  {
    inputs: [{ internalType: "string", name: "lotId", type: "string" }],
    name: "getLot",
    outputs: [
      { internalType: "string", name: "", type: "string" },
      { internalType: "string", name: "", type: "string" },
      { internalType: "address", name: "", type: "address" },
      { internalType: "uint8", name: "", type: "uint8" },
      { internalType: "uint256", name: "", type: "uint256" },
      { internalType: "uint256", name: "", type: "uint256" }
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [
      { internalType: "string", name: "lotId", type: "string" },
      { internalType: "uint256", name: "index", type: "uint256" }
    ],
    name: "getHistoryEvent",
    outputs: [
      { internalType: "uint256", name: "", type: "uint256" },
      { internalType: "address", name: "", type: "address" },
      { internalType: "uint8", name: "", type: "uint8" },
      { internalType: "string", name: "", type: "string" },
      { internalType: "string", name: "", type: "string" }
    ],
    stateMutability: "view",
    type: "function",
  }
];

const web3 = new Web3(RPC_URL);
const contract = new web3.eth.Contract(ABI, CONTRACT_ADDRESS);

const model = new IsolationForest({ nTrees: 120, sampleSize: 64 });
let modelReady = false;
let httpServer = null;
let mqttStarted = false;

// Throttle map for n8n alerts
const alertThrottleMap = new Map();
const ALERT_THROTTLE_MS = 300000; // 5 minutes

// ===================== FETCH LOT DATA (unchanged) =====================
async function fetchLotData(lotId) {
  const lot = await contract.methods.getLot(lotId).call();
  const historyLen = Number(lot[5]);

  const statusSeq = [];
  const timeSeq = [];
  const actorSet = new Set();

  for (let i = 0; i < historyLen; i++) {
    const e = await contract.methods.getHistoryEvent(lotId, i).call();
    const ts = Number(e[0]);
    const actor = String(e[1]);
    const st = Number(e[2]);

    timeSeq.push(ts);
    statusSeq.push(st);
    actorSet.add(actor.toLowerCase());
  }

  return {
    lotId,
    documentsLen: Number(lot[4]),
    historyLen,
    statusSeq,
    timeSeq,
    actorCount: actorSet.size,
  };
}

// ===================== N8N FUNCTIONS (unchanged) =====================
async function sendAlertToN8n(alertData) {
  if (!N8N_ENABLED) {
    console.log("ℹ️ n8n désactivé, alerte non envoyée");
    return null;
  }

  try {
    const throttleKey = `${alertData.deviceId}_${alertData.type}`;
    const lastSent = alertThrottleMap.get(throttleKey);

    if (lastSent && Date.now() - lastSent < ALERT_THROTTLE_MS) {
      console.log(`⏳ Alerte throttlée pour ${throttleKey} (dernier envoi il y a ${Math.round((Date.now() - lastSent) / 1000)}s)`);
      return null;
    }

    console.log(`📤 Envoi alerte à n8n: ${N8N_WEBHOOK_URL}`);

    const response = await fetch(N8N_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        alertType: alertData.type,
        severity: alertData.severity,
        message: alertData.message,
        deviceId: alertData.deviceId,
        lotId: alertData.lotId,
        temperature: alertData.temperature,
        humidity: alertData.humidity,
        poids: alertData.poids,
        irDetection: alertData.irDetection,
        riskClass: alertData.riskClass,
        riskScore: alertData.riskScore,
        timestamp: alertData.timestamp || Math.floor(Date.now() / 1000),
        source: "backend"
      }),
      signal: AbortSignal.timeout(5000)
    });

    if (response.ok) {
      alertThrottleMap.set(throttleKey, Date.now());
      const result = await response.json();
      console.log(`✅ n8n a répondu:`, result);
      return result;
    } else {
      console.warn(`⚠️ n8n a répondu avec statut ${response.status}`);
      return null;
    }
  } catch (e) {
    console.error("❌ Erreur d'envoi à n8n:", e.message);
    return null;
  }
}

async function checkThresholdsAndAlert(telemetryData) {
  const temperature = Number(telemetryData.temperature);
  const humidity = Number(telemetryData.humidity);
  const poids = Number(telemetryData.poids);
  const irDetection = telemetryData.irDetection === true;
  const riskClass = telemetryData.ai?.riskClass || "UNKNOWN";
  const riskScore = Number(telemetryData.ai?.riskScore) || 0;

  let shouldAlert = false;
  let alertType = "";
  let alertMessage = "";
  let severity = "low";

  if (Number.isFinite(temperature)) {
    if (temperature > 8) {
      shouldAlert = true;
      alertType = "temperature_high";
      severity = "critical";
      alertMessage += `🚨 TEMPÉRATURE CRITIQUE: ${temperature.toFixed(1)}°C (Max: 8°C)\n`;
    } else if (temperature > 6) {
      shouldAlert = true;
      alertType = "temperature_warning";
      severity = "high";
      alertMessage += `⚠️ TEMPÉRATURE ÉLEVÉE: ${temperature.toFixed(1)}°C (Seuil: 6°C)\n`;
    } else if (temperature < -2) {
      shouldAlert = true;
      alertType = "temperature_low";
      severity = "high";
      alertMessage += `❄️ TEMPÉRATURE BASSE: ${temperature.toFixed(1)}°C (Min: -2°C)\n`;
    }
  }

  if (Number.isFinite(humidity)) {
    if (humidity > 90) {
      shouldAlert = true;
      alertType = alertType || "humidity_high";
      severity = severity === "critical" ? "critical" : "medium";
      alertMessage += `💧 HUMIDITÉ ÉLEVÉE: ${humidity.toFixed(0)}% (Max: 90%)\n`;
    } else if (humidity < 30) {
      shouldAlert = true;
      alertType = alertType || "humidity_low";
      severity = severity === "critical" ? "critical" : "medium";
      alertMessage += `🏜️ HUMIDITÉ BASSE: ${humidity.toFixed(0)}% (Min: 30%)\n`;
    }
  }

  if (Number.isFinite(poids) && poids < 5) {
    shouldAlert = true;
    alertType = alertType || "volume_low";
    severity = severity === "critical" ? "critical" : "high";
    alertMessage += `📦 VOLUME FAIBLE: ${poids.toFixed(2)}L (Min: 5L)\n`;
  }

  if (irDetection) {
    shouldAlert = true;
    alertType = alertType || "ir_detection";
    severity = "medium";
    alertMessage += `👁️ DÉTECTION IR ACTIVE\n`;
  }

  if (riskClass === "HIGH" || riskScore >= 70) {
    shouldAlert = true;
    alertType = alertType || "ai_high_risk";
    severity = "critical";
    alertMessage += `🤖 IA RISQUE ÉLEVÉ: ${riskClass} (${riskScore.toFixed(0)}/100)\n`;
  }

  if (shouldAlert) {
    console.log(`🚨 Alerte détectée: ${alertType} (${severity})`);

    try {
      const alertDoc = await Alert.create({
        deviceId: telemetryData.deviceId || "ESP32-01",
        lotId: telemetryData.lotId || "LOT-001",
        telemetryId: telemetryData._id || null,
        type: alertType,
        severity: severity,
        status: "open",
        message: alertMessage.trim(),
        source: "backend-auto",
        telemetry: {
          temperature: temperature,
          humidity: humidity,
          poids: poids,
          irDetection: irDetection,
          riskClass: riskClass,
          riskScore: riskScore,
          ts: telemetryData.ts || Math.floor(Date.now() / 1000),
        },
      });

      console.log(`✅ Alerte sauvegardée MongoDB: ${alertDoc._id}`);

      await sendAlertToN8n({
        type: alertType,
        severity: severity,
        message: alertMessage.trim(),
        deviceId: telemetryData.deviceId || "ESP32-01",
        lotId: telemetryData.lotId || "LOT-001",
        temperature: temperature,
        humidity: humidity,
        poids: poids,
        irDetection: irDetection,
        riskClass: riskClass,
        riskScore: riskScore,
        timestamp: telemetryData.ts || Math.floor(Date.now() / 1000),
      });

    } catch (e) {
      console.error("❌ Erreur création alerte:", e.message);
    }
  }

  return shouldAlert;
}

// ===================== FRONTEND HELPERS (unchanged) =====================
function toFrontend(doc) {
  if (!doc) return null;

  return {
    _id: doc._id ?? null,
    deviceId: doc.deviceId,
    lotId: doc.lotId,
    ts: doc.ts ?? null,
    temperature: doc.temperature ?? null,
    humidity: doc.humidity ?? null,
    irDetection: doc.irDetection ?? null,
    poids: doc.poids ?? null,
    location: {
      latitude: doc.location?.latitude ?? null,
      longitude: doc.location?.longitude ?? null,
      gpsFixed: doc.location?.gpsFixed ?? false,
      satellites: doc.location?.satellites ?? 0,
    },
    vehicle: {
      vin: doc.vehicle?.vin ?? null,
      brand: doc.vehicle?.brand ?? null,
      model: doc.vehicle?.model ?? null,
      year: doc.vehicle?.year ?? null,
      speedKph: doc.vehicle?.speedKph ?? null,
      rpm: doc.vehicle?.rpm ?? null,
      coolantTempC: doc.vehicle?.coolantTempC ?? null,
      distanceKm: doc.vehicle?.distanceKm ?? null,
      obdConnected: doc.vehicle?.obdConnected ?? false,
      engineLoadPct: doc.vehicle?.engineLoadPct ?? null,
      throttlePct: doc.vehicle?.throttlePct ?? null,
      fuelLevelPct: doc.vehicle?.fuelLevelPct ?? null,
      batteryVoltage: doc.vehicle?.batteryVoltage ?? null,
      batteryStatus: doc.vehicle?.batteryStatus ?? "UNKNOWN",
      milOn: doc.vehicle?.milOn ?? false,
      dtcCount: doc.vehicle?.dtcCount ?? 0,
      dtcCodes: doc.vehicle?.dtcCodes ?? [],
      engineHealthScore: doc.vehicle?.engineHealthScore ?? null,
      engineHealthStatus: doc.vehicle?.engineHealthStatus ?? "UNKNOWN",
      isElectric: doc.vehicle?.isElectric ?? false,
      isThermal: doc.vehicle?.isThermal ?? false,
      isCharging: doc.vehicle?.isCharging ?? false,
      electricPowerKw: doc.vehicle?.electricPowerKw ?? null,
      regenPowerKw: doc.vehicle?.regenPowerKw ?? null,
      frontLeftDoorOpen: doc.vehicle?.frontLeftDoorOpen ?? false,
      frontPassengerDoorOpen: doc.vehicle?.frontPassengerDoorOpen ?? false,
      rearLeftDoorOpen: doc.vehicle?.rearLeftDoorOpen ?? false,
      rearRightDoorOpen: doc.vehicle?.rearRightDoorOpen ?? false,
      trunkOpen: doc.vehicle?.trunkOpen ?? false,
    },
    storage: {
      doorOpen: doc.storage?.doorOpen ?? null,
      coolingOn: doc.storage?.coolingOn ?? null,
      battery: doc.storage?.battery ?? null,
      rssi: doc.storage?.rssi ?? null,
    },
    ai: {
      riskClass: doc.ai?.riskClass ?? "UNKNOWN",
      riskScore: doc.ai?.riskScore ?? null,
      modelVersion: doc.ai?.modelVersion ?? null,
    },
    dataHash: doc.dataHash || null,
    txHash: doc.txHash || null,
    source: doc.source || null,
    createdAt: doc.createdAt || null,
    updatedAt: doc.updatedAt || null,
  };
}

function toAlertFrontend(doc) {
  if (!doc) return null;

  return {
    _id: doc._id ?? null,
    deviceId: doc.deviceId ?? null,
    lotId: doc.lotId ?? null,
    telemetryId: doc.telemetryId ?? null,
    type: doc.type ?? null,
    severity: doc.severity ?? null,
    status: doc.status ?? null,
    message: doc.message ?? null,
    source: doc.source ?? null,
    telemetry: {
      temperature: doc.telemetry?.temperature ?? null,
      humidity: doc.telemetry?.humidity ?? null,
      poids: doc.telemetry?.poids ?? null,
      irDetection: doc.telemetry?.irDetection ?? null,
      riskClass: doc.telemetry?.riskClass ?? "UNKNOWN",
      riskScore: doc.telemetry?.riskScore ?? null,
      ts: doc.telemetry?.ts ?? null,
    },
    createdAt: doc.createdAt ?? null,
    updatedAt: doc.updatedAt ?? null,
  };
}

function toProofFrontend(doc) {
  if (!doc) return null;

  return {
    _id: doc._id ?? null,
    telemetryId: doc.telemetryId ?? null,
    deviceId: doc.deviceId ?? null,
    lotId: doc.lotId ?? null,
    timestamp: doc.timestamp ?? null,
    hash: doc.hash ?? null,
    txHash: doc.txHash ?? null,
    network: doc.network ?? null,
    source: doc.source ?? null,
    createdAt: doc.createdAt ?? null,
    updatedAt: doc.updatedAt ?? null,
  };
}

function normalizeRiskScore(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  if (n <= 1) return Math.max(0, Math.min(100, n * 100));
  return Math.max(0, Math.min(100, n));
}

function normalizeRiskClass(value) {
  if (value === null || value === undefined || value === "") return "UNKNOWN";
  const s = String(value).trim().toUpperCase();
  if (s === "NORMAL" || s === "LOW") return "LOW";
  if (s === "MEDIUM") return "MEDIUM";
  if (s === "HIGH" || s === "RISQUE_THERMIQUE" || s === "THERMAL_RISK" || s === "THERMAL RISK") return "HIGH";
  if (s === "RISQUE_MECANIQUE" || s === "MECHANICAL_RISK" || s === "MECHANICAL RISK") return "MEDIUM";
  return "UNKNOWN";
}

function normalizeNumber(value, fallback = null) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeDtcCodes(value) {
  if (Array.isArray(value)) return value.map((item) => String(item || "").trim().toUpperCase()).filter(Boolean).slice(0, 20);
  if (typeof value === "string") return value.split(/[;,\s]+/).map((item) => item.trim().toUpperCase()).filter(Boolean).slice(0, 20);
  return [];
}

function normalizeDtcCount(value, codes = []) {
  const n = normalizeNumber(value);
  if (n !== null) return Math.max(0, Math.floor(n));
  return normalizeDtcCodes(codes).length;
}

function normalizeBatteryStatus(status, voltage) {
  const explicit = String(status || "").trim().toUpperCase();
  if (["GOOD", "LOW", "CRITICAL", "UNKNOWN"].includes(explicit)) return explicit;
  const v = normalizeNumber(voltage);
  if (v === null) return "UNKNOWN";
  if (v < 11.8) return "CRITICAL";
  if (v < 12.2) return "LOW";
  return "GOOD";
}

function normalizeEngineHealthScore(vehicle = {}) {
  const explicit = normalizeNumber(vehicle?.engineHealthScore);
  if (explicit !== null) return Math.max(0, Math.min(100, explicit));
  let score = 100;
  const coolant = normalizeNumber(vehicle?.coolantTempC);
  const rpm = normalizeNumber(vehicle?.rpm);
  const batteryVoltage = normalizeNumber(vehicle?.batteryVoltage);
  const dtcCount = normalizeDtcCount(vehicle?.dtcCount, vehicle?.dtcCodes);
  const milOn = normalizeNullableBoolean(vehicle?.milOn, false) === true;
  const obdConnected = normalizeNullableBoolean(vehicle?.obdConnected, false) === true;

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
  return Math.max(0, Math.min(100, Math.round(score)));
}

function normalizeEngineHealthStatus(vehicle = {}) {
  const explicit = String(vehicle?.engineHealthStatus || "").trim().toUpperCase();
  if (["EXCELLENT", "GOOD", "WATCH", "CRITICAL", "UNKNOWN"].includes(explicit)) return explicit;
  const score = normalizeEngineHealthScore(vehicle);
  if (score >= 85) return "EXCELLENT";
  if (score >= 70) return "GOOD";
  if (score >= 45) return "WATCH";
  return "CRITICAL";
}

function normalizeUnixTs(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return Math.floor(Date.now() / 1000);
  return n > 1e12 ? Math.floor(n / 1000) : Math.floor(n);
}

function normalizeNullableBoolean(value, fallback = null) {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "boolean") return value;
  const s = String(value).trim().toLowerCase();
  if (s === "true" || s === "1") return true;
  if (s === "false" || s === "0") return false;
  return Boolean(value);
}

// ===================== ROUTES =====================

app.get("/health", (_, res) => {
  const hwStatus = getHardwareStatus();
  res.json({
    ok: true,
    mongoState: USE_MONGO ? mongoose.connection.readyState : 0,   // 0 = disconnected / in-memory
    n8nEnabled: N8N_ENABLED,
    n8nWebhookUrl: N8N_WEBHOOK_URL,
    hardware: {
      online: hwStatus.online,
      lastSeen: hwStatus.lastSeen,
      deviceId: hwStatus.deviceId,
      rssi: hwStatus.rssi,
    },
  });
});

app.get("/hardware/status", (_, res) => {
  res.json(getHardwareStatus());
});

app.post("/telemetry", async (req, res) => {
  try {
    const body = req.body ?? {};

    const location = body.location ?? {};
    const vehicle = body.vehicle ?? {};
    const storage = body.storage ?? {};
    const ai = body.ai ?? {};

    const temperature = Number(body.temperature);
    const humidity = Number(body.humidity);

    if (!isFinite(temperature) || !isFinite(humidity)) {
      return res.status(400).json({
        ok: false,
        error: "invalid_payload",
        message: "temperature and humidity must be valid numbers",
      });
    }

    const telemetryPayload = {
      deviceId: body.deviceId || "ESP32-01",
      lotId: body.lotId || "LOT-001",
      ts: normalizeUnixTs(body.ts),

      temperature,
      humidity,
      irDetection: normalizeNullableBoolean(body.irDetection, null),
      poids: normalizeNumber(body.poids),

      location: {
        latitude: normalizeNumber(location.latitude ?? body.latitude),
        longitude: normalizeNumber(location.longitude ?? body.longitude),
        gpsFixed: normalizeNullableBoolean(location.gpsFixed ?? body.gpsFixed, false),
        satellites: normalizeNumber(location.satellites ?? body.satellites, 0),
        altitude: normalizeNumber(location.altitude),
        speedKmph: normalizeNumber(location.speedKmph),
      },

      vehicle: {
        vin: vehicle.vin ?? body.vin ?? null,
        brand: vehicle.brand ?? body.brand ?? null,
        model: vehicle.model ?? body.model ?? null,
        year: normalizeNumber(vehicle.year ?? body.year, 0),
        speedKph: normalizeNumber(vehicle.speedKph ?? body.speedKph, 0),
        rpm: normalizeNumber(vehicle.rpm ?? body.rpm, 0),
        coolantTempC: normalizeNumber(vehicle.coolantTempC ?? body.coolantTempC),
        distanceKm: normalizeNumber(vehicle.distanceKm ?? body.distanceKm, 0),
        obdConnected: normalizeNullableBoolean(vehicle.obdConnected ?? body.obdConnected, false),
        engineLoadPct: normalizeNumber(vehicle.engineLoadPct ?? body.engineLoadPct),
        throttlePct: normalizeNumber(vehicle.throttlePct ?? body.throttlePct),
        fuelLevelPct: normalizeNumber(vehicle.fuelLevelPct ?? body.fuelLevelPct),
        batteryVoltage: normalizeNumber(vehicle.batteryVoltage ?? body.batteryVoltage),
        batteryStatus: normalizeBatteryStatus(vehicle.batteryStatus ?? body.batteryStatus, vehicle.batteryVoltage ?? body.batteryVoltage),
        milOn: normalizeNullableBoolean(vehicle.milOn ?? body.milOn, false),
        dtcCount: normalizeDtcCount(vehicle.dtcCount ?? body.dtcCount, vehicle.dtcCodes ?? body.dtcCodes),
        dtcCodes: normalizeDtcCodes(vehicle.dtcCodes ?? body.dtcCodes),
        engineHealthScore: normalizeEngineHealthScore({ ...vehicle, ...body }),
        engineHealthStatus: normalizeEngineHealthStatus({ ...vehicle, ...body }),
        isElectric: normalizeNullableBoolean(vehicle.isElectric ?? body.isElectric, false),
        isThermal: normalizeNullableBoolean(vehicle.isThermal ?? body.isThermal, false),
        isCharging: normalizeNullableBoolean(vehicle.isCharging ?? body.isCharging, false),
        electricPowerKw: normalizeNumber(vehicle.electricPowerKw ?? body.electricPowerKw),
        regenPowerKw: normalizeNumber(vehicle.regenPowerKw ?? body.regenPowerKw),
        frontLeftDoorOpen: normalizeNullableBoolean(vehicle.frontLeftDoorOpen ?? body.frontLeftDoorOpen, false),
        frontPassengerDoorOpen: normalizeNullableBoolean(vehicle.frontPassengerDoorOpen ?? body.frontPassengerDoorOpen, false),
        rearLeftDoorOpen: normalizeNullableBoolean(vehicle.rearLeftDoorOpen ?? body.rearLeftDoorOpen, false),
        rearRightDoorOpen: normalizeNullableBoolean(vehicle.rearRightDoorOpen ?? body.rearRightDoorOpen, false),
        trunkOpen: normalizeNullableBoolean(vehicle.trunkOpen ?? body.trunkOpen, false),
      },

      storage: {
        doorOpen: normalizeNullableBoolean(storage.doorOpen, null),
        coolingOn: normalizeNullableBoolean(storage.coolingOn, null),
        battery: normalizeNumber(storage.battery),
        rssi: normalizeNumber(storage.rssi),
      },

      ai: {
        riskClass: normalizeRiskClass(ai.riskClass ?? body.riskClass),
        riskScore: normalizeRiskScore(ai.riskScore ?? body.riskScore),
        modelVersion: ai.modelVersion ?? body.modelVersion ?? "tinyml-weight-v1",
      },

      dataHash: body.dataHash || null,
      txHash: body.txHash || null,
      source: body.source || "esp32-http",
    };

    const telemetryDoc = await Telemetry.create(telemetryPayload);
    telemetryBus.emit("telemetry", telemetryDoc);

    // Vérifier les seuils en arrière-plan
    const docObject = telemetryDoc.toObject ? telemetryDoc.toObject() : telemetryDoc;
    checkThresholdsAndAlert(docObject).catch(err => {
      console.error("❌ Erreur vérification seuils:", err.message);
    });

    return res.status(201).json({
      ok: true,
      data: toFrontend(docObject),
    });

  } catch (e) {
    console.error("POST /telemetry error:", e);
    return res.status(500).json({
      ok: false,
      error: "telemetry_create_failed",
      details: e.message,
    });
  }
});

app.post("/trigger-alert", async (req, res) => {
  try {
    const { alertType, severity, message, deviceId, lotId, temperature, humidity, poids, irDetection, riskClass, riskScore, timestamp } = req.body;

    console.log("📩 Alerte reçue de n8n:", { alertType, severity });

    const alertDoc = await Alert.create({
      deviceId: deviceId || "ESP32-01",
      lotId: lotId || "LOT-001",
      type: alertType || "n8n_alert",
      severity: severity || "medium",
      status: "open",
      message: message || "Alerte reçue de n8n",
      source: "n8n",
      telemetry: {
        temperature: temperature ?? null,
        humidity: humidity ?? null,
        poids: poids ?? null,
        irDetection: irDetection ?? null,
        riskClass: riskClass ?? "UNKNOWN",
        riskScore: riskScore ?? null,
        ts: timestamp ?? Math.floor(Date.now() / 1000),
      },
    });

    telemetryBus.emit("alert", alertDoc);

    res.json({ 
      success: true, 
      alertId: alertDoc._id,
      message: "Alerte enregistrée et transmise au dashboard"
    });
  } catch (e) {
    console.error("❌ Erreur trigger-alert:", e.message);
    res.status(500).json({ error: e.message });
  }
});

app.post("/test-n8n", async (req, res) => {
  try {
    const testData = {
      type: "test_alert",
      severity: "low",
      message: "🧪 Test d'alerte depuis le backend Chahia",
      deviceId: "TEST-01",
      lotId: "LOT-TEST",
      temperature: 25,
      humidity: 60,
      poids: 10,
      irDetection: false,
      riskClass: "LOW",
      riskScore: 5,
      timestamp: Math.floor(Date.now() / 1000),
    };

    const result = await sendAlertToN8n(testData);

    res.json({
      success: true,
      n8nResponse: result,
      message: result ? "✅ n8n a bien reçu l'alerte" : "⚠️ n8n n'a pas répondu (vérifiez qu'il est activé)"
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get("/telemetry/latest", async (req, res) => {
  try {
    const lotId = req.query.lotId;
    const q = lotId ? { lotId } : {};
    
    const latest = await Telemetry.findOne(q).sort({ ts: -1 }).lean();
    const hwStatus = getHardwareStatus();

    if (!latest) {
      return res.json({
        data: null,
        status: hwStatus.online ? "ONLINE" : "OFFLINE",
        lastSeen: hwStatus.lastSeen,
        lastSeenSecondsAgo: hwStatus.lastSeen ? Math.floor((Date.now() - hwStatus.lastSeen) / 1000) : null,
        rssi: hwStatus.rssi,
      });
    }

    const now = Math.floor(Date.now() / 1000);
    const diffSeconds = now - latest.ts;

    return res.json({
      data: hwStatus.online ? toFrontend(latest) : null,
      status: hwStatus.online ? "ONLINE" : "OFFLINE",
      lastSeenSecondsAgo: diffSeconds,
      rssi: hwStatus.rssi,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get("/telemetry/history", async (req, res) => {
  try {
    const lotId = req.query.lotId;
    const limit = Math.min(Number(req.query.limit || 40), 500);
    const q = lotId ? { lotId } : {};
    const items = await Telemetry.find(q).sort({ ts: -1 }).limit(limit).lean();
    return res.json({ data: items.reverse().map(toFrontend) });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "telemetry_history_failed", details: e.message });
  }
});

app.get("/telemetry/stream", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const onData = (doc) => {
    res.write(`data: ${JSON.stringify(toFrontend(doc))}\n\n`);
  };

  const onStatus = (status) => {
    res.write(`event: status\ndata: ${JSON.stringify(status)}\n\n`);
  };

  const onAlert = (alert) => {
    res.write(`event: alert\ndata: ${JSON.stringify(toAlertFrontend(alert))}\n\n`);
  };

  telemetryBus.on("telemetry", onData);
  telemetryBus.on("hardware-status", onStatus);
  telemetryBus.on("alert", onAlert);

  req.on("close", () => {
    telemetryBus.off("telemetry", onData);
    telemetryBus.off("hardware-status", onStatus);
    telemetryBus.off("alert", onAlert);
  });
});

app.get("/alerts/latest", async (req, res) => {
  try {
    const lotId = req.query.lotId;
    const q = lotId ? { lotId } : {};
    const items = await Alert.find(q).sort({ createdAt: -1 }).limit(20).lean();
    return res.json({ data: items.map(toAlertFrontend) });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "alerts_latest_failed", details: e.message });
  }
});

app.get("/alerts/history", async (req, res) => {
  try {
    const lotId = req.query.lotId;
    const status = req.query.status;
    const limit = Math.min(Number(req.query.limit || 100), 500);

    const q = {};
    if (lotId) q.lotId = lotId;
    if (status) q.status = status;

    const items = await Alert.find(q).sort({ createdAt: -1 }).limit(limit).lean();
    return res.json({ data: items.map(toAlertFrontend) });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "alerts_history_failed", details: e.message });
  }
});

app.post("/alerts", async (req, res) => {
  try {
    const payload = req.body || {};

    const created = await Alert.create({
      deviceId: payload.deviceId || "ESP32-01",
      lotId: payload.lotId || "LOT-001",
      telemetryId: payload.telemetryId || null,
      type: payload.type || "high_risk_detected",
      severity: payload.severity || "high",
      status: payload.status || "open",
      message: payload.message || "High risk detected",
      source: payload.source || "n8n",
      telemetry: {
        temperature: payload.telemetry?.temperature ?? null,
        humidity: payload.telemetry?.humidity ?? null,
        poids: payload.telemetry?.poids ?? null,
        irDetection: payload.telemetry?.irDetection ?? null,
        riskClass: payload.telemetry?.riskClass ?? "UNKNOWN",
        riskScore: payload.telemetry?.riskScore ?? null,
        ts: payload.telemetry?.ts ?? null,
      },
    });

    telemetryBus.emit("alert", created);

    return res.status(201).json({ ok: true, data: toAlertFrontend(created.toObject()) });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "alert_create_failed", details: e.message });
  }
});

app.patch("/alerts/:id/status", async (req, res) => {
  try {
    const status = String(req.body?.status || "").trim();
    if (!["open", "acknowledged", "resolved"].includes(status)) {
      return res.status(400).json({ error: "invalid_status" });
    }

    const updated = await Alert.findByIdAndUpdate(req.params.id, { $set: { status } }, { new: true }).lean();

    if (!updated) {
      return res.status(404).json({ error: "alert_not_found" });
    }

    return res.json({ ok: true, data: toAlertFrontend(updated) });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "alert_status_update_failed", details: e.message });
  }
});

app.get("/proofs/latest", async (req, res) => {
  try {
    const lotId = req.query.lotId;
    const q = lotId ? { lotId } : {};
    const items = await IntegrityProof.find(q).sort({ createdAt: -1 }).limit(20).lean();
    return res.json({ data: items.map(toProofFrontend) });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "proofs_latest_failed", details: e.message });
  }
});

app.get("/proofs/history", async (req, res) => {
  try {
    const lotId = req.query.lotId;
    const limit = Math.min(Number(req.query.limit || 100), 500);
    const q = lotId ? { lotId } : {};
    const items = await IntegrityProof.find(q).sort({ createdAt: -1 }).limit(limit).lean();
    return res.json({ data: items.map(toProofFrontend) });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "proofs_history_failed", details: e.message });
  }
});

app.post("/upload", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "file required" });
    }

    const fd = new FormData();
    fd.append("file", req.file.buffer, {
      filename: req.file.originalname || "file",
      contentType: req.file.mimetype || "application/octet-stream",
    });

    const pin = await axios.post("https://api.pinata.cloud/pinning/pinFileToIPFS", fd, {
      maxBodyLength: Infinity,
      headers: {
        ...fd.getHeaders(),
        Authorization: `Bearer ${PINATA_JWT}`,
      },
    });

    const cid = pin?.data?.IpfsHash;
    if (!cid) {
      return res.status(500).json({ error: "Pinata upload failed" });
    }

    return res.json({
      cid,
      url: `${PINATA_GATEWAY}${cid}`,
      name: req.file.originalname,
      size: req.file.size,
      type: req.file.mimetype,
    });
  } catch (e) {
    return res.status(500).json({ error: e?.response?.data?.error || e.message || "upload error" });
  }
});

app.post("/train", async (req, res) => {
  try {
    const { lotIds } = req.body;

    if (!Array.isArray(lotIds) || lotIds.length < 5) {
      return res.status(400).json({ error: "lotIds[] required (>=5)" });
    }

    const X = [];
    for (const id of lotIds) {
      const d = await fetchLotData(id);
      X.push(buildLotFeatures({
        statusSeq: d.statusSeq,
        timeSeq: d.timeSeq,
        docCount: d.documentsLen,
        actorCount: d.actorCount,
      }));
    }

    model.fit(X);
    modelReady = true;

    return res.json({ ok: true, trainedOn: X.length });
  } catch (e) {
    return res.status(500).json({ error: e.message || "train failed" });
  }
});

app.get("/risk-score", async (req, res) => {
  try {
    const deviceId = req.query.deviceId || "ESP32-01";

    const points = await Telemetry.find({ deviceId }).sort({ ts: -1 }).limit(30).lean();

    if (points.length < 5) {
      return res.json({
        level: "LOW",
        score: 5,
        reasons: ["not_enough_data"],
      });
    }

    const temps = points.map((p) => Number(p.temperature)).filter(Number.isFinite);
    const hums = points.map((p) => Number(p.humidity)).filter(Number.isFinite);
    const poidsArr = points.map((p) => Number(p.poids)).filter(Number.isFinite);
    const aiScores = points.map((p) => Number(p.ai?.riskScore)).filter(Number.isFinite);

    const tMin = temps.length ? Math.min(...temps) : null;
    const tMax = temps.length ? Math.max(...temps) : null;
    const hMin = hums.length ? Math.min(...hums) : null;
    const hMax = hums.length ? Math.max(...hums) : null;
    const pMin = poidsArr.length ? Math.min(...poidsArr) : null;
    const pMax = poidsArr.length ? Math.max(...poidsArr) : null;

    let score = 0;
    const reasons = [];

    const now = Math.floor(Date.now() / 1000);
    const isStale = (now - points[0].ts) > 60;

    if (isStale) {
      score += 50;
      reasons.push("sensor_timeout_risk");
    }

    if (Number.isFinite(tMax) && tMax > 8) {
      score += 20;
      reasons.push("temperature_above_safe_range");
    }

    if (Number.isFinite(tMax) && tMax > 12) {
      score += 20;
      reasons.push("critical_temperature");
    }

    if (Number.isFinite(tMax) && Number.isFinite(tMin) && tMax - tMin > 5) {
      score += 10;
      reasons.push("temperature_instability");
    }

    if (Number.isFinite(hMax) && hMax > 90) {
      score += 10;
      reasons.push("humidity_high");
    }

    if (Number.isFinite(hMin) && hMin < 30) {
      score += 10;
      reasons.push("humidity_low");
    }

    if (Number.isFinite(pMax) && Number.isFinite(pMin) && Math.abs(pMax - pMin) > 10) {
      score += 15;
      reasons.push("poids_instability");
    }

    if (aiScores.length) {
      const avgAi = aiScores.reduce((a, b) => a + b, 0) / aiScores.length;
      if (avgAi >= 70) {
        score += 20;
        reasons.push("arduino_ai_high_risk");
      } else if (avgAi >= 40) {
        score += 10;
        reasons.push("arduino_ai_medium_risk");
      }
    }

    score = Math.min(100, score);
    const level =
      score >= 70 ? "HIGH" :
      score >= 40 ? "MEDIUM" :
      "LOW";

    return res.json({
      deviceId,
      score,
      level,
      reasons,
      stats: {
        tempRange: [tMin, tMax],
        humidityRange: [hMin, hMax],
        poidsRange: [pMin, pMax],
        samples: points.length,
        modelReady,
      },
    });
  } catch (e) {
    return res.status(500).json({ error: "risk_analysis_failed", message: e.message });
  }
});

// ===================== STARTUP =====================
async function startServer() {
  await connectMongoWithRetry(10, 5000);

  if (!mqttStarted) {
    startMqttIngest();
    mqttStarted = true;
  }

  httpServer = app.listen(PORT, "0.0.0.0", () => {
    console.log(`🚀 API running on http://localhost:${PORT}`);
    console.log(`🔗 n8n webhook: ${N8N_WEBHOOK_URL} (${N8N_ENABLED ? 'activé' : 'désactivé'})`);
    console.log(`📡 SSE stream: http://localhost:${PORT}/telemetry/stream`);
    console.log(`🔔 Alertes: http://localhost:${PORT}/alerts/latest`);
  });
}

async function shutdown(signal) {
  console.log(`\n🛑 ${signal} received, shutting down...`);
  try {
    if (httpServer) {
      await new Promise((resolve) => httpServer.close(resolve));
      console.log("✅ HTTP server closed");
    }
    if (USE_MONGO) {
      await mongoose.connection.close(false);
      console.log("✅ MongoDB connection closed");
    }
    console.log("👋 Shutdown complete");
    process.exit(0);
  } catch (err) {
    console.error("❌ Shutdown error:", err.message);
    process.exit(1);
  }
}

process.on("SIGINT", () => { shutdown("SIGINT"); });
process.on("SIGTERM", () => { shutdown("SIGTERM"); });

startServer().catch((err) => {
  console.error("❌ Startup failed:", err.message);
  process.exit(1);
});