import mqtt from "mqtt";
import { EventEmitter } from "events";
import Telemetry from "./models/Telemetry.js";
import Alert from "./models/Alert.js";

export const telemetryBus = new EventEmitter();

// État du hardware
let hardwareStatus = {
  online: false,
  lastSeen: 0,
  deviceId: "ESP32-01",
  rssi: null,
  lastTelemetry: null
};

const MQTT_URL = process.env.MQTT_URL || "mqtt://127.0.0.1:1883";
const MQTT_TOPIC = process.env.MQTT_TOPIC || "chahia/telemetry";
const HEARTBEAT_TIMEOUT_MS = 30000;

let mqttClient = null;

// ===================== FONCTIONS UTILITAIRES =====================
function toNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toBool(v) {
  if (v === true || v === 1 || v === "1") return true;
  if (v === false || v === 0 || v === "0") return false;
  return null;
}

function normalizeRiskClass(value) {
  if (value === null || value === undefined || value === "") return "UNKNOWN";
  const s = String(value).trim().toUpperCase();
  if (s === "NORMAL") return "LOW";
  if (["LOW", "MEDIUM", "HIGH", "UNKNOWN"].includes(s)) return s;
  return "UNKNOWN";
}

function normalizeTelemetry(data, source = "mqtt") {
  const vehicle = data.vehicle || {};
  const location = data.location || {};
  const ai = data.ai || {};

  return {
    deviceId: data.deviceId || "ESP32-01",
    lotId: data.lotId || "LOT-001",
    ts: data.ts || Math.floor(Date.now() / 1000),

    temperature: toNum(data.temperature),
    humidity: toNum(data.humidity),
    irDetection: toBool(data.irDetection),
    poids: toNum(data.poids),

    location: {
      latitude: toNum(location.latitude),
      longitude: toNum(location.longitude),
      altitude: toNum(location.altitude),
      speedKmph: toNum(location.speedKmph),
      gpsFixed: toBool(location.gpsFixed) || false,
      satellites: toNum(location.satellites) || 0,
    },

    vehicle: {
      vin: vehicle.vin || null,
      brand: vehicle.brand || null,
      model: vehicle.model || null,
      year: toNum(vehicle.year) || null,
      speedKph: toNum(vehicle.speedKph) || 0,
      rpm: toNum(vehicle.rpm) || 0,
      coolantTempC: toNum(vehicle.coolantTempC),
      obdConnected: toBool(vehicle.obdConnected) || false,
      engineLoadPct: toNum(vehicle.engineLoadPct),
      throttlePct: toNum(vehicle.throttlePct),
      fuelLevelPct: toNum(vehicle.fuelLevelPct),
      batteryVoltage: toNum(vehicle.batteryVoltage),
      batteryStatus: vehicle.batteryStatus || "UNKNOWN",
      milOn: toBool(vehicle.milOn) || false,
      dtcCount: toNum(vehicle.dtcCount) || 0,
      dtcCodes: Array.isArray(vehicle.dtcCodes)
        ? vehicle.dtcCodes
        : typeof vehicle.dtcCodes === "string"
          ? vehicle.dtcCodes.split(/[;,\s]+/).filter(Boolean)
          : [],
      engineHealthScore: toNum(vehicle.engineHealthScore) || 0,
      engineHealthStatus: vehicle.engineHealthStatus || "UNKNOWN",
      isElectric: toBool(vehicle.isElectric) || false,
      isThermal: toBool(vehicle.isThermal) || false,
      isCharging: toBool(vehicle.isCharging) || false,
      electricPowerKw: toNum(vehicle.electricPowerKw),
      regenPowerKw: toNum(vehicle.regenPowerKw),
      frontLeftDoorOpen: toBool(vehicle.frontLeftDoorOpen) || false,
      frontPassengerDoorOpen: toBool(vehicle.frontPassengerDoorOpen) || false,
      rearLeftDoorOpen: toBool(vehicle.rearLeftDoorOpen) || false,
      rearRightDoorOpen: toBool(vehicle.rearRightDoorOpen) || false,
      trunkOpen: toBool(vehicle.trunkOpen) || false,
    },

    storage: {
      doorOpen: toBool(data.storage?.doorOpen),
      coolingOn: toBool(data.storage?.coolingOn),
      battery: toNum(data.storage?.battery),
      rssi: toNum(data.rssi) || toNum(data.storage?.rssi),
    },

    ai: {
      riskClass: normalizeRiskClass(ai.riskClass),
      riskScore: toNum(ai.riskScore),
      modelVersion: ai.modelVersion || null,
    },

    source: source,
  };
}

// ===================== MISE À JOUR HEARTBEAT =====================
function updateHeartbeat(data) {
  hardwareStatus.online = true;
  hardwareStatus.lastSeen = Date.now();
  hardwareStatus.deviceId = data.deviceId || "ESP32-01";
  hardwareStatus.rssi = data.rssi || data.storage?.rssi || null;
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
    });
  }
}, 5000);

// ===================== DÉMARRAGE MQTT =====================
export function startMqttIngest() {
  console.log(`🔌 Connecting MQTT: ${MQTT_URL}`);

  mqttClient = mqtt.connect(MQTT_URL, {
    reconnectPeriod: 3000,
    connectTimeout: 10000,
    clean: true,
  });

  mqttClient.on("connect", () => {
    console.log("✅ MQTT connected to broker");
    mqttClient.subscribe(MQTT_TOPIC, { qos: 1 }, (err) => {
      if (!err) {
        console.log(`📡 Subscribed to: ${MQTT_TOPIC}`);
      } else {
        console.error("❌ Subscription error:", err);
      }
    });
  });

  mqttClient.on("message", async (topic, message) => {
    try {
      const raw = message.toString();
      const data = JSON.parse(raw);

      updateHeartbeat(data);

      const normalized = normalizeTelemetry(data, "mqtt");
      const doc = await Telemetry.create(normalized);

      console.log(`💾 Saved: ${doc._id} | T:${normalized.temperature?.toFixed(1)}°C H:${normalized.humidity?.toFixed(0)}%`);

      hardwareStatus.lastTelemetry = doc;

      telemetryBus.emit("telemetry", doc);
      telemetryBus.emit("hardware-status", {
        online: true,
        lastSeen: hardwareStatus.lastSeen,
        rssi: hardwareStatus.rssi,
      });

    } catch (err) {
      console.error("❌ MQTT message error:", err.message);
    }
  });

  mqttClient.on("error", (err) => {
    console.error("❌ MQTT error:", err.message);
  });

  mqttClient.on("reconnect", () => {
    console.log("🔄 MQTT reconnecting...");
  });

  mqttClient.on("close", () => {
    console.log("⚠️ MQTT connection closed");
  });
}

// ===================== GETTERS =====================
export function getHardwareStatus() {
  return { ...hardwareStatus };
}

export function isHardwareOnline() {
  return hardwareStatus.online;
}