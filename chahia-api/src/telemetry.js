import mqtt from "mqtt";
import axios from "axios";
import { EventEmitter } from "events";
import Telemetry from "./models/Telemetry.js";
import Alert from "./models/Alert.js";

export const telemetryBus = new EventEmitter();

// ===================== CONFIGURATION =====================
const N8N_BASE_URL = (process.env.N8N_BASE_URL || "http://127.0.0.1:5678").replace(/\/+$/, "");
const N8N_ANOMALY_WEBHOOK_PATH = process.env.N8N_ANOMALY_WEBHOOK_PATH || "webhook/chahia-anomaly";
const N8N_PROOF_WEBHOOK_PATH = process.env.N8N_PROOF_WEBHOOK_PATH || "webhook/chahia-proof";
const N8N_ENABLED = (process.env.N8N_ENABLED ?? "false").toLowerCase() === "true";

// ===================== HARDWARE STATUS (HEARTBEAT) =====================
let hardwareStatus = {
  online: false,
  lastSeen: 0,
  deviceId: "ESP32-01",
  rssi: null,
  lastTelemetry: null
};

const HEARTBEAT_TIMEOUT_MS = 30000; // 30 secondes

// État du hardware Blynk pour éviter les logs répétitifs
let lastBlynkHardwareState = null;
let hardwareStateChangeCount = 0;

// ===================== FONCTIONS UTILITAIRES =====================
function toNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toBool01(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "boolean") return v;
  const s = String(v).trim().toLowerCase();
  if (s === "true") return true;
  if (s === "false") return false;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return n === 1;
}

function normalizeNullableBoolean(value, fallback = null) {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "boolean") return value;
  const s = String(value).trim().toLowerCase();
  if (s === "true" || s === "1") return true;
  if (s === "false" || s === "0") return false;
  return Boolean(value);
}

function textOrNull(v) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s ? s : null;
}

function normalizeDtcCodes(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item || "").trim().toUpperCase()).filter(Boolean).slice(0, 20);
  }
  if (typeof value === "string") {
    return value.split(/[;,\s]+/).map((item) => item.trim().toUpperCase()).filter(Boolean).slice(0, 20);
  }
  return [];
}

function normalizeDtcCount(value, codes = []) {
  const n = toNum(value);
  if (n !== null) return Math.max(0, Math.floor(n));
  return normalizeDtcCodes(codes).length;
}

function normalizeBatteryStatus(status, voltage) {
  const explicit = String(status || "").trim().toUpperCase();
  if (["GOOD", "LOW", "CRITICAL", "UNKNOWN"].includes(explicit)) return explicit;
  const v = toNum(voltage);
  if (v === null) return "UNKNOWN";
  if (v < 11.8) return "CRITICAL";
  if (v < 12.2) return "LOW";
  return "GOOD";
}

function normalizeEngineHealthScore(vehicle = {}) {
  const explicit = toNum(vehicle?.engineHealthScore);
  if (explicit !== null) return Math.max(0, Math.min(100, explicit));

  let score = 100;
  const coolant = toNum(vehicle?.coolantTempC);
  const rpm = toNum(vehicle?.rpm);
  const batteryVoltage = toNum(vehicle?.batteryVoltage);
  const dtcCount = normalizeDtcCount(vehicle?.dtcCount, vehicle?.dtcCodes);
  const milOn = toBool01(vehicle?.milOn) ?? false;
  const obdConnected = toBool01(vehicle?.obdConnected) ?? false;

  if (!obdConnected) score -= 15;
  if (coolant !== null) {
    if (coolant >= 110) score -= 35;
    else if (coolant >= 100) score -= 20;
    else if (coolant < 55) score -= 8;
  }
  if (rpm !== null && rpm > 4500) score -= 8;
  if (batteryVoltage !== null) {
    if (batteryVoltage < 11.8) score -= 28;
    else if (batteryVoltage < 12.2) score -= 12;
  }
  if (milOn) score -= 20;
  score -= Math.min(30, dtcCount * 10);

  return Math.max(0, Math.min(100, Math.round(score)));
}

function normalizeEngineHealthStatus(vehicle = {}) {
  const explicit = String(vehicle?.engineHealthStatus || "").trim().toUpperCase();
  if (["EXCELLENT", "GOOD", "WATCH", "CRITICAL", "UNKNOWN"].includes(explicit)) {
    return explicit;
  }
  const score = normalizeEngineHealthScore(vehicle);
  if (score >= 85) return "EXCELLENT";
  if (score >= 70) return "GOOD";
  if (score >= 45) return "WATCH";
  return "CRITICAL";
}

function normalizeRiskScore(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  if (n <= 1) return Math.max(0, Math.min(100, n * 100));
  return Math.max(0, Math.min(100, n));
}

function normalizeRiskClass(v) {
  if (v === null || v === undefined || v === "") return "UNKNOWN";
  const s = String(v).trim().toUpperCase();
  if (s === "NORMAL") return "LOW";
  if (["LOW", "MEDIUM", "HIGH", "UNKNOWN"].includes(s)) return s;
  if (s === "RISQUE_THERMIQUE" || s === "THERMAL_RISK" || s === "THERMAL RISK") return "HIGH";
  if (s === "RISQUE_MECANIQUE" || s === "MECHANICAL_RISK" || s === "MECHANICAL RISK") return "MEDIUM";
  return "UNKNOWN";
}

// ===================== NORMALISATION TÉLÉMÉTRIE =====================
function normalizeTelemetry(data, source) {
  const temperature = data.temperature ?? data.temp;
  const humidity = data.humidity ?? data.hum;
  const vehicleSource = data.vehicle || {};

  const speedKph = toNum(vehicleSource.speedKph ?? data.speedKph);
  const rpm = toNum(vehicleSource.rpm ?? data.rpm);
  const coolantTempC = toNum(vehicleSource.coolantTempC ?? data.coolantTempC);
  const distanceKm = toNum(vehicleSource.distanceKm ?? data.distanceKm);
  const batteryVoltage = toNum(vehicleSource.batteryVoltage ?? data.batteryVoltage);

  const frontPassengerDoorOpen = normalizeNullableBoolean(
    vehicleSource.frontPassengerDoorOpen ?? vehicleSource?.doors?.fr ?? data.frontPassengerDoorOpen ?? data?.doors?.fr,
    false
  );

  const frontLeftDoorOpen = normalizeNullableBoolean(
    vehicleSource.frontLeftDoorOpen ?? vehicleSource?.doors?.fl ?? data.frontLeftDoorOpen ?? data?.doors?.fl,
    false
  );

  const rearLeftDoorOpen = normalizeNullableBoolean(
    vehicleSource.rearLeftDoorOpen ?? vehicleSource?.doors?.rl ?? data.rearLeftDoorOpen ?? data?.doors?.rl,
    false
  );

  const rearRightDoorOpen = normalizeNullableBoolean(
    vehicleSource.rearRightDoorOpen ?? vehicleSource?.doors?.rr ?? data.rearRightDoorOpen ?? data?.doors?.rr,
    false
  );

  const trunkOpen = normalizeNullableBoolean(
    vehicleSource.trunkOpen ?? vehicleSource?.doors?.trunk ?? data.trunkOpen ?? data?.doors?.trunk,
    false
  );

  return {
    deviceId: data.deviceId || "ESP32-01",
    lotId: data.lotId || "LOT-001",

    temperature: toNum(temperature),
    humidity: toNum(humidity),

    ts: typeof data.ts === "number" && Number.isFinite(data.ts) ? data.ts : Math.floor(Date.now() / 1000),

    irDetection: typeof data.irDetection === "boolean" ? data.irDetection : toBool01(data.irDetection),

    poids: toNum(data.poids),

    location: {
      latitude: toNum(data.location?.latitude ?? data.latitude ?? data.lat),
      longitude: toNum(data.location?.longitude ?? data.longitude ?? data.lng),
      altitude: toNum(data.location?.altitude ?? data.altitude),
      speedKmph: toNum(data.location?.speedKmph ?? data.speedKmph),
      gpsFixed: typeof data.location?.gpsFixed === "boolean"
        ? data.location.gpsFixed
        : typeof data.gpsFixed === "boolean"
          ? data.gpsFixed
          : toBool01(data.gpsFixed) ?? false,
      satellites: toNum(data.location?.satellites ?? data.satellites) ?? 0,
    },

    vehicle: {
      vin: textOrNull(vehicleSource.vin ?? data.vin),
      brand: textOrNull(vehicleSource.brand ?? data.brand),
      model: textOrNull(vehicleSource.model ?? data.model),
      year: toNum(vehicleSource.year ?? data.year),

      speedKph,
      rpm,
      coolantTempC,
      distanceKm,

      obdConnected: typeof vehicleSource.obdConnected === "boolean"
        ? vehicleSource.obdConnected
        : typeof data.obdConnected === "boolean"
          ? data.obdConnected
          : toBool01(data.obdConnected) ?? false,

      engineLoadPct: toNum(vehicleSource.engineLoadPct ?? data.engineLoadPct),
      throttlePct: toNum(vehicleSource.throttlePct ?? data.throttlePct),
      fuelLevelPct: toNum(vehicleSource.fuelLevelPct ?? data.fuelLevelPct),
      batteryVoltage,
      batteryStatus: normalizeBatteryStatus(vehicleSource.batteryStatus ?? data.batteryStatus, batteryVoltage),

      milOn: typeof vehicleSource.milOn === "boolean"
        ? vehicleSource.milOn
        : typeof data.milOn === "boolean"
          ? data.milOn
          : toBool01(data.milOn) ?? false,

      dtcCount: normalizeDtcCount(vehicleSource.dtcCount ?? data.dtcCount, vehicleSource.dtcCodes ?? data.dtcCodes),
      dtcCodes: normalizeDtcCodes(vehicleSource.dtcCodes ?? data.dtcCodes),

      engineHealthScore: normalizeEngineHealthScore({
        ...vehicleSource,
        coolantTempC,
        rpm,
        batteryVoltage,
        dtcCount: vehicleSource.dtcCount ?? data.dtcCount,
        dtcCodes: vehicleSource.dtcCodes ?? data.dtcCodes,
        milOn: vehicleSource.milOn ?? data.milOn,
        obdConnected: vehicleSource.obdConnected ?? data.obdConnected,
        engineHealthScore: vehicleSource.engineHealthScore ?? data.engineHealthScore,
      }),

      engineHealthStatus: normalizeEngineHealthStatus({
        ...vehicleSource,
        coolantTempC,
        rpm,
        batteryVoltage,
        dtcCount: vehicleSource.dtcCount ?? data.dtcCount,
        dtcCodes: vehicleSource.dtcCodes ?? data.dtcCodes,
        milOn: vehicleSource.milOn ?? data.milOn,
        obdConnected: vehicleSource.obdConnected ?? data.obdConnected,
        engineHealthStatus: vehicleSource.engineHealthStatus ?? data.engineHealthStatus,
        engineHealthScore: vehicleSource.engineHealthScore ?? data.engineHealthScore,
      }),

      isElectric: normalizeNullableBoolean(vehicleSource.isElectric ?? data.isElectric, false),
      isThermal: normalizeNullableBoolean(vehicleSource.isThermal ?? data.isThermal, false),
      isCharging: normalizeNullableBoolean(vehicleSource.isCharging ?? data.isCharging, false),
      electricPowerKw: toNum(vehicleSource.electricPowerKw ?? data.electricPowerKw),
      regenPowerKw: toNum(vehicleSource.regenPowerKw ?? data.regenPowerKw),

      rearLeftTyrePressureBar: toNum(
        vehicleSource.rearLeftTyrePressureBar ?? vehicleSource.leftRearTyrePressureBar ??
        vehicleSource.tpmsRlBar ?? data.rearLeftTyrePressureBar ?? data.leftRearTyrePressureBar ?? data.tpmsRlBar
      ),

      frontPassengerDoorOpen,
      frontLeftDoorOpen,
      rearLeftDoorOpen,
      rearRightDoorOpen,
      trunkOpen,
    },

    storage: {
      doorOpen: data.storage?.doorOpen ?? null,
      coolingOn: data.storage?.coolingOn ?? null,
      battery: data.storage?.battery ?? null,
      rssi: toNum(data.rssi) ?? data.storage?.rssi ?? null,
    },

    ai: {
      riskClass: normalizeRiskClass(data.ai?.riskClass ?? data.riskClass),
      riskScore: normalizeRiskScore(data.ai?.riskScore ?? data.riskScore),
      modelVersion: textOrNull(data.ai?.modelVersion ?? data.modelVersion),
    },

    dataHash: textOrNull(data.dataHash),
    txHash: textOrNull(data.txHash),

    source,
  };
}

// ===================== MISE À JOUR HEARTBEAT =====================
function updateHeartbeat(data) {
  hardwareStatus.online = true;
  hardwareStatus.lastSeen = Date.now();
  hardwareStatus.deviceId = data.deviceId || "ESP32-01";
  hardwareStatus.rssi = data.rssi ?? data.storage?.rssi ?? null;
}

// Vérification périodique du timeout
setInterval(() => {
  const now = Date.now();
  const timeSinceLastSeen = now - hardwareStatus.lastSeen;

  if (hardwareStatus.online && timeSinceLastSeen > HEARTBEAT_TIMEOUT_MS) {
    hardwareStatus.online = false;
    console.log(`⚠️ Hardware OFFLINE - No message for ${Math.round(timeSinceLastSeen / 1000)}s`);
    telemetryBus.emit("hardware-status", {
      online: false,
      lastSeen: hardwareStatus.lastSeen,
      deviceId: hardwareStatus.deviceId,
    });
  }
}, 5000);

// ===================== DÉTECTION D'ANOMALIES =====================
async function checkAnomalies(doc) {
  const alerts = [];

  // Température
  if (doc.temperature > 8) {
    alerts.push({
      type: "high_temperature",
      severity: doc.temperature > 12 ? "high" : "medium",
      message: `Temperature ${doc.temperature.toFixed(1)}°C exceeds safe range`,
    });
  }

  // Humidité
  if (doc.humidity > 90) {
    alerts.push({
      type: "high_humidity",
      severity: "medium",
      message: `Humidity ${doc.humidity.toFixed(0)}% too high`,
    });
  } else if (doc.humidity < 30) {
    alerts.push({
      type: "low_humidity",
      severity: "medium",
      message: `Humidity ${doc.humidity.toFixed(0)}% too low`,
    });
  }

  // OBD2
  if (doc.vehicle?.obdConnected) {
    if (doc.vehicle.coolantTempC > 110) {
      alerts.push({
        type: "engine_overheat",
        severity: "high",
        message: `Coolant temperature ${doc.vehicle.coolantTempC.toFixed(1)}°C critical`,
      });
    }
    if (doc.vehicle.milOn) {
      alerts.push({
        type: "check_engine",
        severity: "high",
        message: `Check engine light ON - DTC count: ${doc.vehicle.dtcCount}`,
      });
    }
    if (doc.vehicle.batteryVoltage < 11.8) {
      alerts.push({
        type: "low_battery",
        severity: "high",
        message: `Battery voltage ${doc.vehicle.batteryVoltage.toFixed(1)}V critical`,
      });
    }
  }

  // Créer les alertes
  for (const alert of alerts) {
    try {
      await Alert.create({
        deviceId: doc.deviceId,
        lotId: doc.lotId,
        telemetryId: doc._id,
        type: alert.type,
        severity: alert.severity,
        status: "open",
        message: alert.message,
        source: doc.source || "mqtt-auto",
        telemetry: {
          temperature: doc.temperature,
          humidity: doc.humidity,
          poids: doc.poids,
          irDetection: doc.irDetection,
          riskClass: doc.ai?.riskClass,
          riskScore: doc.ai?.riskScore,
          ts: doc.ts,
        },
      });
      console.log(`🚨 Alert created: ${alert.type}`);
    } catch (e) {
      console.error("Alert creation error:", e.message);
    }
  }
}

// ===================== N8N WORKFLOW TRIGGER =====================
async function triggerN8nWorkflows(doc) {
  if (!N8N_ENABLED) return;

  const payload = buildN8nPayload(doc);

  try {
    const results = await Promise.allSettled([
      axios.post(`${N8N_BASE_URL}/${N8N_ANOMALY_WEBHOOK_PATH}`, payload, { timeout: 10000 }),
      axios.post(`${N8N_BASE_URL}/${N8N_PROOF_WEBHOOK_PATH}`, payload, { timeout: 15000 }),
    ]);

    results.forEach((result, index) => {
      const webhookName = index === 0 ? 'anomaly' : 'proof';
      if (result.status === 'rejected') {
        const err = result.reason;
        if (err.code === 'ECONNREFUSED' || err.code === 'ENOTFOUND') {
          console.log(`⚠️ n8n ${webhookName} webhook unreachable - is n8n running?`);
        } else {
          console.error(`❌ n8n ${webhookName} webhook error:`, err?.message || err);
        }
      }
    });
  } catch (e) {
    console.error("❌ n8n trigger error:", e?.message || e);
  }
}

function buildN8nPayload(doc) {
  return {
    telemetryId: String(doc._id),
    deviceId: doc.deviceId,
    lotId: doc.lotId,

    temperature: doc.temperature ?? null,
    humidity: doc.humidity ?? null,
    irDetection: doc.irDetection ?? null,
    poids: doc.poids ?? null,

    latitude: doc.location?.latitude ?? null,
    longitude: doc.location?.longitude ?? null,
    gpsFixed: doc.location?.gpsFixed ?? false,
    satellites: doc.location?.satellites ?? 0,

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

    frontPassengerDoorOpen: doc.vehicle?.frontPassengerDoorOpen ?? false,
    frontLeftDoorOpen: doc.vehicle?.frontLeftDoorOpen ?? false,
    rearLeftDoorOpen: doc.vehicle?.rearLeftDoorOpen ?? false,
    rearRightDoorOpen: doc.vehicle?.rearRightDoorOpen ?? false,
    trunkOpen: doc.vehicle?.trunkOpen ?? false,

    riskClass: doc.ai?.riskClass ?? "UNKNOWN",
    riskScore: doc.ai?.riskScore ?? null,
    modelVersion: doc.ai?.modelVersion ?? null,

    ts: doc.ts ?? Math.floor(Date.now() / 1000),
    source: doc.source ?? "unknown",
    createdAt: doc.createdAt ?? null,
  };
}

// ===================== MQTT INGEST (PRINCIPAL) =====================
export function startMqttIngest() {
  const enabled = (process.env.MQTT_ENABLED ?? "true").toLowerCase() === "true";
  if (!enabled) {
    console.log("ℹ️ MQTT disabled (MQTT_ENABLED=false).");
    return;
  }

  const MQTT_URL = process.env.MQTT_URL || "mqtt://127.0.0.1:1883";
  const MQTT_TOPIC = process.env.MQTT_TOPIC || "chahia/telemetry";

  const client = mqtt.connect(MQTT_URL, {
    reconnectPeriod: 3000,
    connectTimeout: 10000,
    clean: true,
  });

  client.on("connect", () => {
    console.log("✅ MQTT connected:", MQTT_URL);
    client.subscribe(MQTT_TOPIC, { qos: 1 }, (err) => {
      if (err) {
        console.error("❌ MQTT subscribe error:", err);
      } else {
        console.log("📡 MQTT subscribed:", MQTT_TOPIC);
      }
    });
  });

  client.on("error", (e) => {
    console.error("❌ MQTT error:", e?.message || e);
  });

  client.on("reconnect", () => {
    console.log("🔄 MQTT reconnecting...");
  });

  client.on("close", () => {
    console.log("⚠️ MQTT connection closed");
  });

  client.on("message", async (_topic, message) => {
    try {
      const raw = message.toString();
      console.log("📨 MQTT message received");
      
      const data = JSON.parse(raw);
      
      // Mise à jour heartbeat IMMÉDIATE
      updateHeartbeat(data);
      
      const normalized = normalizeTelemetry(data, "mqtt");
      const doc = await Telemetry.create(normalized);
      
      hardwareStatus.lastTelemetry = doc;
      
      console.log(`💾 MQTT telemetry saved: ${doc._id} | T:${normalized.temperature?.toFixed(1)}°C H:${normalized.humidity?.toFixed(0)}% | OBD:${normalized.vehicle?.obdConnected ? '✅' : '❌'}`);
      
      // Émettre les événements
      telemetryBus.emit("telemetry", doc);
      telemetryBus.emit("hardware-status", {
        online: true,
        lastSeen: hardwareStatus.lastSeen,
        deviceId: hardwareStatus.deviceId,
        rssi: hardwareStatus.rssi,
      });
      
      // Vérifier les anomalies
      await checkAnomalies(doc);
      
      // Trigger n8n
      await triggerN8nWorkflows(doc);
      
    } catch (err) {
      console.error("❌ MQTT message processing error:", err?.message || err);
    }
  });
}

// ===================== BLYNK POLLING (SECONDAIRE - FALLBACK) =====================
export function startBlynkPolling() {
  const token = process.env.BLYNK_AUTH_TOKEN;
  const intervalMs = Math.max(parseInt(process.env.BLYNK_POLL_MS || "5000", 10), 3000);

  if (!token) {
    console.log("ℹ️ Blynk polling disabled (missing BLYNK_AUTH_TOKEN).");
    return;
  }

  console.log("✅ Blynk polling enabled (fallback mode):", { intervalMs: `${intervalMs}ms` });

  async function poll() {
    try {
      const statusUrl = `https://blynk.cloud/external/api/isHardwareConnected?token=${encodeURIComponent(token)}`;
      const statusRes = await axios.get(statusUrl, { timeout: 5000 });
      
      const isHardwareConnected = 
        statusRes.data === true || 
        statusRes.data === "true" || 
        statusRes.data === 1;

      if (lastBlynkHardwareState !== isHardwareConnected) {
        lastBlynkHardwareState = isHardwareConnected;
        hardwareStateChangeCount = 0;
        
        if (isHardwareConnected) {
          console.log("🟢 Blynk: hardware connected");
        } else {
          console.log("🟡 Blynk: hardware offline");
        }
      }

      if (!isHardwareConnected) {
        return;
      }

      const url = `https://blynk.cloud/external/api/get?token=${encodeURIComponent(token)}` +
        `&V0&V1&V2&V3&V4&V5&V6&V7&V8&V9&V10`;

      const r = await axios.get(url, { timeout: 10000 });
      const feed = r.data || {};

      const temperature = toNum(feed.V0);
      const humidity = toNum(feed.V1);

      if (!Number.isFinite(temperature) || !Number.isFinite(humidity)) {
        console.log("⚠️ Blynk: invalid sensor data, skipping");
        return;
      }

      const telemetryData = {
        deviceId: process.env.BLYNK_DEVICE_ID || "ESP32-01",
        lotId: process.env.BLYNK_LOT_ID || "LOT-001",
        temperature,
        humidity,
        irDetection: toBool01(feed.V2),
        poids: toNum(feed.V3),
        latitude: toNum(feed.V4),
        longitude: toNum(feed.V5),
        gpsFixed: toBool01(feed.V6),
        satellites: toNum(feed.V7),
        speedKph: toNum(feed.V8),
        rpm: toNum(feed.V9),
        coolantTempC: toNum(feed.V10),
        ts: Math.floor(Date.now() / 1000),
      };

      const doc = await Telemetry.create(normalizeTelemetry(telemetryData, "blynk"));
      
      console.log(`☁️ Blynk telemetry saved: ${doc._id} | T:${temperature.toFixed(1)}°C H:${humidity.toFixed(1)}%`);
      
      telemetryBus.emit("telemetry", doc);
      await triggerN8nWorkflows(doc);

    } catch (e) {
      if (e.code === 'ECONNABORTED') {
        console.error("⏱️ Blynk poll timeout");
      } else if (e.response?.status === 401 || e.response?.status === 403) {
        console.error("🔐 Blynk authentication failed - check BLYNK_AUTH_TOKEN");
      } else {
        console.error("❌ Blynk poll error:", e?.message || e);
      }
    }
  }

  poll();
  setInterval(poll, intervalMs);
}

// ===================== GETTERS =====================
export function getHardwareStatus() {
  return { ...hardwareStatus };
}

export function isHardwareOnline() {
  return hardwareStatus.online;
}

// ===================== EXPORTS POUR COMPATIBILITÉ =====================
export { normalizeTelemetry, triggerN8nWorkflows };