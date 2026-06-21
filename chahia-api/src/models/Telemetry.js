import mongoose from "mongoose";

const TelemetrySchema = new mongoose.Schema(
  {
    deviceId: {
      type: String,
      default: "ESP32-01",
      index: true,
      trim: true,
    },

    lotId: {
      type: String,
      default: "LOT-001",
      index: true,
      trim: true,
    },

    // ===================== CORE SENSORS =====================
    temperature: {
      type: Number,
      required: [true, "Temperature is required"],
      min: -40,
      max: 125,
    },

    humidity: {
      type: Number,
      required: [true, "Humidity is required"],
      min: 0,
      max: 100,
    },

    irDetection: {
      type: Boolean,
      default: null,
    },

    poids: {
      type: Number,
      default: null,
      min: 0,
    },

    // ===================== LOCATION =====================
    location: {
      type: new mongoose.Schema(
        {
          latitude: { 
            type: Number, 
            default: null,
            min: -90,
            max: 90
          },
          longitude: { 
            type: Number, 
            default: null,
            min: -180,
            max: 180
          },
          altitude: {
            type: Number,
            default: null
          },
          speedKmph: {
            type: Number,
            default: null,
            min: 0
          },
          gpsFixed: { 
            type: Boolean, 
            default: false 
          },
          satellites: { 
            type: Number, 
            default: 0, 
            min: 0,
            max: 32
          },
        },
        { _id: false }
      ),
      default: () => ({}),
    },

    // ===================== VEHICLE (OBD2) =====================
    vehicle: {
      type: new mongoose.Schema(
        {
          // Identification
          vin: {
            type: String,
            default: null,
            trim: true,
            uppercase: true,
            maxlength: 17,
          },
          brand: {
            type: String,
            default: "UNKNOWN",
            trim: true,
          },
          model: {
            type: String,
            default: "UNKNOWN",
            trim: true,
          },
          year: {
            type: Number,
            default: 0,
            min: 0,
            max: new Date().getFullYear() + 1,
            validate: {
              validator: function (v) {
                return v === 0 || (v >= 1900 && v <= new Date().getFullYear() + 1);
              },
              message: 'Year must be 0 or between 1900 and current year + 1'
            }
          },

          // Core OBD
          speedKph: { 
            type: Number, 
            default: 0, 
            min: 0,
            max: 300
          },
          rpm: { 
            type: Number, 
            default: 0, 
            min: 0,
            max: 10000
          },
          coolantTempC: { 
            type: Number, 
            default: -1,
            min: -40,
            max: 150
          },
          distanceKm: { 
            type: Number, 
            default: 0, 
            min: 0 
          },
          obdConnected: { 
            type: Boolean, 
            default: false 
          },

          // Advanced metrics
          engineLoadPct: { 
            type: Number, 
            default: 0, 
            min: 0, 
            max: 100 
          },
          throttlePct: { 
            type: Number, 
            default: 0, 
            min: 0, 
            max: 100 
          },
          fuelLevelPct: { 
            type: Number, 
            default: 0, 
            min: 0, 
            max: 100 
          },

          // Battery
          batteryVoltage: { 
            type: Number, 
            default: 0,
            min: 0,
            max: 16
          },
          batteryStatus: {
            type: String,
            enum: ["GOOD", "LOW", "CRITICAL", "UNKNOWN"],
            default: "UNKNOWN",
            trim: true,
            uppercase: true,
          },

          // Alerts
          milOn: { 
            type: Boolean, 
            default: false 
          },

          // Diagnostic
          dtcCount: { 
            type: Number, 
            default: 0, 
            min: 0,
            max: 100
          },
          dtcCodes: { 
            type: [String], 
            default: [],
            validate: {
              validator: function(v) {
                return v.length <= 20;
              },
              message: "Maximum 20 DTC codes allowed"
            }
          },

          // Engine Health
          engineHealthScore: { 
            type: Number, 
            default: 0, 
            min: 0, 
            max: 100 
          },
          engineHealthStatus: {
            type: String,
            enum: ["EXCELLENT", "GOOD", "WATCH", "CRITICAL", "UNKNOWN"],
            default: "UNKNOWN",
            trim: true,
            uppercase: true,
          },

          // Hybrid / Electric
          isElectric: {
            type: Boolean,
            default: false
          },
          isThermal: {
            type: Boolean,
            default: false
          },
          isCharging: {
            type: Boolean,
            default: false
          },
          electricPowerKw: {
            type: Number,
            default: 0,
            min: -500,
            max: 500
          },
          regenPowerKw: {
            type: Number,
            default: 0,
            min: 0,
            max: 500
          },

          // Tyre Pressure
          rearLeftTyrePressureBar: {
            type: Number,
            default: 0,
            min: 0,
            max: 6,
          },
          frontLeftTyrePressureBar: {
            type: Number,
            default: 0,
            min: 0,
            max: 6,
          },
          frontRightTyrePressureBar: {
            type: Number,
            default: 0,
            min: 0,
            max: 6,
          },
          rearRightTyrePressureBar: {
            type: Number,
            default: 0,
            min: 0,
            max: 6,
          },

          // Doors State
          frontPassengerDoorOpen: { 
            type: Boolean, 
            default: false 
          },
          frontLeftDoorOpen: { 
            type: Boolean, 
            default: false 
          },
          rearLeftDoorOpen: { 
            type: Boolean, 
            default: false 
          },
          rearRightDoorOpen: { 
            type: Boolean, 
            default: false 
          },
          trunkOpen: { 
            type: Boolean, 
            default: false 
          },
        },
        { _id: false }
      ),
      default: () => ({}),
    },

    // ===================== STORAGE =====================
    storage: {
      type: new mongoose.Schema(
        {
          doorOpen: { 
            type: Boolean, 
            default: null 
          },
          coolingOn: { 
            type: Boolean, 
            default: null 
          },
          battery: { 
            type: Number, 
            default: null, 
            min: 0, 
            max: 100 
          },
          rssi: { 
            type: Number, 
            default: null,
            min: -100,
            max: 0
          },
        },
        { _id: false }
      ),
      default: () => ({}),
    },

    // ===================== AI =====================
    ai: {
      type: new mongoose.Schema(
        {
          riskClass: {
            type: String,
            enum: ["LOW", "MEDIUM", "HIGH", "UNKNOWN"],
            default: "UNKNOWN",
            trim: true,
            uppercase: true,
          },
          riskScore: {
            type: Number,
            default: 0,
            min: 0,
            max: 100,
          },
          modelVersion: {
            type: String,
            default: null,
            trim: true,
          },
        },
        { _id: false }
      ),
      default: () => ({}),
    },

    // ===================== BLOCKCHAIN =====================
    dataHash: { 
      type: String, 
      default: null, 
      trim: true,
      maxlength: 66,
    },
    txHash: { 
      type: String, 
      default: null, 
      trim: true,
      maxlength: 66,
    },

    // ===================== META =====================
    ts: {
      type: Number,
      index: true,
      default: () => Math.floor(Date.now() / 1000),
    },

    source: {
      type: String,
      enum: ["esp32-mqtt", "esp32-http", "blynk", "mqtt", "manual", "n8n"],
      default: "esp32-mqtt",
      trim: true,
      lowercase: true,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// ===================== INDEXES =====================
TelemetrySchema.index({ deviceId: 1, ts: -1 });
TelemetrySchema.index({ lotId: 1, ts: -1 });
TelemetrySchema.index({ "ai.riskClass": 1, ts: -1 });
TelemetrySchema.index({ source: 1, ts: -1 });
TelemetrySchema.index({ "vehicle.obdConnected": 1, ts: -1 });

// ===================== VIRTUALS =====================
TelemetrySchema.virtual("ageSeconds").get(function() {
  return Math.floor(Date.now() / 1000) - (this.ts || 0);
});

TelemetrySchema.virtual("dataFreshness").get(function() {
  const age = this.ageSeconds;
  if (age <= 30) return "FRESH";
  if (age <= 60) return "STALE";
  if (age <= 300) return "OLD";
  return "ANCIENT";
});

TelemetrySchema.virtual("hasObdData").get(function() {
  return this.vehicle?.obdConnected === true;
});

TelemetrySchema.virtual("hasGpsFix").get(function() {
  return this.location?.gpsFixed === true && 
         this.location?.latitude != null && 
         this.location?.longitude != null;
});

// ===================== MIDDLEWARE =====================
TelemetrySchema.pre("save", function(next) {
  if (this.temperature > 100) {
    console.warn(`⚠️ Abnormal temperature: ${this.temperature}°C`);
  }
  
  if (this.humidity > 100 || this.humidity < 0) {
    console.warn(`⚠️ Abnormal humidity: ${this.humidity}%`);
  }

  if (this.vehicle?.dtcCodes) {
    this.vehicle.dtcCodes = this.vehicle.dtcCodes
      .map(code => String(code).trim().toUpperCase())
      .filter(code => code && code !== "NONE" && code.length >= 4)
      .slice(0, 20);
  }

  if (this.vehicle?.batteryVoltage > 0 && !this.vehicle?.batteryStatus) {
    const v = this.vehicle.batteryVoltage;
    if (v < 11.8) this.vehicle.batteryStatus = "CRITICAL";
    else if (v < 12.2) this.vehicle.batteryStatus = "LOW";
    else this.vehicle.batteryStatus = "GOOD";
  }

  if (this.vehicle?.obdConnected && !this.vehicle?.engineHealthStatus) {
    const score = this.vehicle.engineHealthScore || 100;
    if (score >= 85) this.vehicle.engineHealthStatus = "EXCELLENT";
    else if (score >= 70) this.vehicle.engineHealthStatus = "GOOD";
    else if (score >= 45) this.vehicle.engineHealthStatus = "WATCH";
    else this.vehicle.engineHealthStatus = "CRITICAL";
  }

  if (!this.ts) {
    this.ts = Math.floor(Date.now() / 1000);
  }

  next();
});

// ===================== STATICS =====================
TelemetrySchema.statics.getLatest = async function(deviceId = null, lotId = null) {
  const query = {};
  if (deviceId) query.deviceId = deviceId;
  if (lotId) query.lotId = lotId;
  return this.findOne(query).sort({ ts: -1 }).lean();
};

TelemetrySchema.statics.getHistory = async function(options = {}) {
  const { deviceId = null, lotId = null, startTs = null, endTs = null, limit = 100, skip = 0, sort = -1 } = options;
  const query = {};
  if (deviceId) query.deviceId = deviceId;
  if (lotId) query.lotId = lotId;
  if (startTs || endTs) { query.ts = {}; if (startTs) query.ts.$gte = startTs; if (endTs) query.ts.$lte = endTs; }
  return this.find(query).sort({ ts: sort }).limit(Math.min(limit, 500)).skip(skip).lean();
};

TelemetrySchema.statics.getStats = async function(deviceId, periodHours = 24) {
  const since = Math.floor(Date.now() / 1000) - (periodHours * 3600);
  const result = await this.aggregate([
    { $match: { deviceId, ts: { $gte: since } } },
    { $group: { _id: null, avgTemp: { $avg: "$temperature" }, minTemp: { $min: "$temperature" }, maxTemp: { $max: "$temperature" }, avgHumidity: { $avg: "$humidity" }, minHumidity: { $min: "$humidity" }, maxHumidity: { $max: "$humidity" }, avgSpeed: { $avg: "$vehicle.speedKph" }, maxSpeed: { $max: "$vehicle.speedKph" }, avgRpm: { $avg: "$vehicle.rpm" }, maxRpm: { $max: "$vehicle.rpm" }, avgRiskScore: { $avg: "$ai.riskScore" }, obdUptime: { $avg: { $cond: ["$vehicle.obdConnected", 1, 0] } }, count: { $sum: 1 } } }
  ]);
  return result[0] || null;
};

TelemetrySchema.statics.getWithObd = async function(limit = 50) {
  return this.find({ "vehicle.obdConnected": true }).sort({ ts: -1 }).limit(limit).lean();
};

TelemetrySchema.statics.getSuspicious = async function(limit = 50) {
  return this.find({ $or: [ { temperature: { $gt: 8 } }, { humidity: { $gt: 90 } }, { humidity: { $lt: 30 } }, { "vehicle.coolantTempC": { $gt: 100 } }, { "vehicle.milOn": true }, { "vehicle.batteryVoltage": { $lt: 11.8 } } ] }).sort({ ts: -1 }).limit(limit).lean();
};

export default mongoose.models.Telemetry || mongoose.model("Telemetry", TelemetrySchema);