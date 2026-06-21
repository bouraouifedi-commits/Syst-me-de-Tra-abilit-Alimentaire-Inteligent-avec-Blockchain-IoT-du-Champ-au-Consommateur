import mongoose from "mongoose";

const IntegrityProofSchema = new mongoose.Schema(
  {
    telemetryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Telemetry",
      required: true,
      index: true,
    },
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
    timestamp: {
      type: Number,
      required: true,
      index: true,
    },
    hash: {
      type: String,
      required: true,
      index: true,
    },
    txHash: {
      type: String,
      required: true,
      index: true,
    },
    network: {
      type: String,
      default: "ronin",
      index: true,
    },
    source: {
      type: String,
      default: "n8n",
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

IntegrityProofSchema.index({ lotId: 1, timestamp: -1 });

const IntegrityProof =
  mongoose.models.IntegrityProof || mongoose.model("IntegrityProof", IntegrityProofSchema);

export default IntegrityProof;