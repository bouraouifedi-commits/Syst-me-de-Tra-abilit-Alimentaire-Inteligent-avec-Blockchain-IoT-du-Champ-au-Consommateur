import mongoose from "mongoose";

const AlertSchema = new mongoose.Schema(
  {
    deviceId: {
      type: String,
      default: "ESP32-01",
      index: true,
    },
    lotId: {
      type: String,
      default: "LOT-001",
      index: true,
    },
    telemetryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Telemetry",
      index: true,
      default: null,
    },
    type: {
      type: String,
      required: true,
      index: true,
    },
    severity: {
      type: String,
      enum: ["low", "medium", "high", "critical"],
      default: "high",
      index: true,
    },
    status: {
      type: String,
      enum: ["open", "acknowledged", "resolved"],
      default: "open",
      index: true,
    },
    message: {
      type: String,
      required: true,
    },
    source: {
      type: String,
      default: "n8n",
      index: true,
    },
    telemetry: {
      temperature: { type: Number, default: null },
      humidity: { type: Number, default: null },
      poids: { type: Number, default: null },
      irDetection: { type: Boolean, default: null },
      riskClass: { type: String, default: "UNKNOWN" },
      riskScore: { type: Number, default: null },
      ts: { type: Number, default: null },
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model("Alert", AlertSchema);