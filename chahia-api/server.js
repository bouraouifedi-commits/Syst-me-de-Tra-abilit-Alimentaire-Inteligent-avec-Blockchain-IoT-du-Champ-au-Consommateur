import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { ethers } from "ethers";
import crypto from "crypto";

dotenv.config();

const app = express();
app.use(express.json({ limit: "1mb" }));

const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || "http://localhost:5173";
app.use(cors({ origin: FRONTEND_ORIGIN }));

const PORT = Number(process.env.PORT || 6060);
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/chahia";

const RPC_URL = process.env.RPC_URL;
const PRIVATE_KEY = process.env.PRIVATE_KEY;
const CONTRACT_ADDRESS = process.env.CONTRACT_ADDRESS;
const NETWORK_NAME = process.env.NETWORK_NAME || "ronin";

if (!RPC_URL) throw new Error("Missing RPC_URL");
if (!PRIVATE_KEY) throw new Error("Missing PRIVATE_KEY");
if (!CONTRACT_ADDRESS) throw new Error("Missing CONTRACT_ADDRESS");

await mongoose.connect(MONGO_URI);
console.log("Mongo connected:", MONGO_URI);

const telemetrySchema = new mongoose.Schema({}, { strict: false, collection: "telemetries" });
const proofSchema = new mongoose.Schema({}, { strict: false, collection: "integrityproofs" });

const Telemetry = mongoose.models.Telemetry || mongoose.model("Telemetry", telemetrySchema);
const IntegrityProof =
  mongoose.models.IntegrityProof || mongoose.model("IntegrityProof", proofSchema);

/** =========================
 * SMART CONTRACT ABI
 * ========================= */
const ABI = [
  {
    inputs: [
      { internalType: "string", name: "lotId", type: "string" },
      { internalType: "uint256", name: "timestamp", type: "uint256" },
      { internalType: "int16", name: "tempX10", type: "int16" },
      { internalType: "uint16", name: "humX10", type: "uint16" },
      { internalType: "bytes32", name: "dataHash", type: "bytes32" }
    ],
    name: "addTelemetry",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function"
  }
];

/** =========================
 * BLOCKCHAIN INIT
 * ========================= */
const provider = new ethers.JsonRpcProvider(RPC_URL);
const wallet = new ethers.Wallet(PRIVATE_KEY, provider);
const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, wallet);

/** =========================
 * HELPERS
 * ========================= */
function buildPayload(data) {
  return {
    // IoT
    temperature: data.temperature ?? null,
    humidity: data.humidity ?? null,
    poids: data.poids ?? null,
    ir: data.irDetection ?? null,

    // GPS
    latitude: data.latitude ?? null,
    longitude: data.longitude ?? null,
    satellites: data.satellites ?? null,

    // 🚗 OBD2
    speed: data.speed ?? null,
    rpm: data.rpm ?? null,
    coolantTemp: data.coolantTemp ?? null,
    distance: data.distance ?? null,
    obdConnected: data.obdConnected ?? null,

    // Meta
    deviceId: data.deviceId ?? "ESP32-01",
    lotId: data.lotId ?? "LOT-001",
    timestamp: data.timestamp
  };
}

function generateHash(payload) {
  const json = JSON.stringify(payload);
  return "0x" + crypto.createHash("sha256").update(json).digest("hex");
}

/** =========================
 * ROUTES
 * ========================= */
app.get("/health", (_, res) => {
  res.json({
    ok: true,
    network: NETWORK_NAME,
    contractAddress: CONTRACT_ADDRESS,
    signer: wallet.address,
  });
});

/** =========================
 * STORE BLOCKCHAIN PROOF
 * ========================= */
app.post("/proof/store", async (req, res) => {
  try {
    const data = req.body || {};

    if (!data.telemetryId) {
      return res.status(400).json({ error: "telemetryId_required" });
    }

    const unixTs = Number(data.timestamp);
    if (!Number.isFinite(unixTs) || unixTs <= 0) {
      return res.status(400).json({ error: "invalid_timestamp" });
    }

    /** 🔥 BUILD FULL PAYLOAD (IoT + OBD2) */
    const payload = buildPayload(data);

    /** 🔐 HASH FULL DATA */
    const hash = generateHash(payload);

    /** FORMAT FOR CONTRACT */
    const tempX10 = Math.round((Number(data.temperature) || 0) * 10);
    const humX10 = Math.round((Number(data.humidity) || 0) * 10);

    /** 🚀 SEND TO BLOCKCHAIN */
    const tx = await contract.addTelemetry(
      String(data.lotId || "LOT-001"),
      BigInt(unixTs),
      tempX10,
      humX10,
      hash
    );

    const receipt = await tx.wait();

    /** UPDATE TELEMETRY */
    await Telemetry.findByIdAndUpdate(
      data.telemetryId,
      {
        $set: {
          dataHash: hash,
          txHash: tx.hash,
        },
      },
      { new: true }
    );

    /** SAVE PROOF */
    const proof = await IntegrityProof.create({
      telemetryId: data.telemetryId,
      deviceId: payload.deviceId,
      lotId: payload.lotId,
      timestamp: unixTs,
      hash,
      txHash: tx.hash,
      network: NETWORK_NAME,
      payload, // 🔥 IMPORTANT (full traceability)
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    return res.status(201).json({
      ok: true,
      data: {
        txHash: tx.hash,
        blockNumber: receipt?.blockNumber ?? null,
        hash,
        payload,
      },
    });

  } catch (e) {
    console.error(e);
    return res.status(500).json({
      error: "proof_store_failed",
      details: e.message,
    });
  }
});

app.listen(PORT, () => {
  console.log(`Blockchain service running on http://localhost:${PORT}`);
});