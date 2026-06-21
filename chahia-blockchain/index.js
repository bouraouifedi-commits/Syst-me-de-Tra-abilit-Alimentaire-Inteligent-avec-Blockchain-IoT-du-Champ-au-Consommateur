import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { ethers } from "ethers";
import { computeTelemetryHash, computeOBDHash } from "../services/hashService.js";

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

// Validation des variables d'environnement
if (!RPC_URL) throw new Error("Missing RPC_URL in .env");
if (!PRIVATE_KEY) throw new Error("Missing PRIVATE_KEY in .env");
if (!CONTRACT_ADDRESS) throw new Error("Missing CONTRACT_ADDRESS in .env");

// Connexion MongoDB
await mongoose.connect(MONGO_URI);
console.log("✅ MongoDB connected:", MONGO_URI);

// Schémas MongoDB
const telemetrySchema = new mongoose.Schema({}, { strict: false, collection: "telemetries" });
const proofSchema = new mongoose.Schema({}, { strict: false, collection: "integrityproofs" });

const Telemetry = mongoose.models.TelemetryService || mongoose.model("TelemetryService", telemetrySchema);
const IntegrityProof = mongoose.models.IntegrityProofService || mongoose.model("IntegrityProofService", proofSchema);

// ABI complet du contrat V2
const ABI = [
  // Fonctions d'écriture
  "function grantRole(address user, uint8 role) external",
  "function revokeRole(address user) external",
  "function createLot(string calldata lotId, string calldata productName, string calldata productType, string calldata note) external",
  "function addDocument(string calldata lotId, string calldata cid) external",
  "function updateStatus(string calldata lotId, uint8 newStatus, string calldata note, string calldata cid) external",
  
  // Fonctions de télémétrie
  "function addTelemetry(string calldata lotId, uint256 timestamp, int16 tempX10, uint16 humX10, int32 latX1e6, int32 lngX1e6, uint16 speedKph, uint16 rpm, bool irDetection, uint16 poidsCl, bool obdConnected, bytes32 dataHash) external",
  "function addOBDData(string calldata lotId, uint8 engineLoadPct, uint8 throttlePct, uint8 fuelLevelPct, uint8 engineHealth, bool milOn, uint8 dtcCount, uint16 batteryMv, bytes32 obdHash) external",
  
  // Fonctions de lecture
  "function getLot(string calldata lotId) external view returns (string memory productName, string memory productType, address owner, uint8 status, uint256 createdAt, uint256 updatedAt, uint256 docCount, uint256 historyCount)",
  "function getTelemetryCount(string calldata lotId) external view returns (uint256)",
  "function getLatestTelemetry(string calldata lotId) external view returns (bool exists, tuple(uint256 timestamp, int16 tempX10, uint16 humX10, int32 latX1e6, int32 lngX1e6, uint16 speedKph, uint16 rpm, bool irDetection, uint16 poidsCl, bool obdConnected, bytes32 dataHash) memory reading)",
  "function verifyDataIntegrity(string calldata lotId, uint256 telemetryIndex, bytes32 expectedHash) external view returns (bool valid)",
  
  // Events
  "event TelemetryAdded(string indexed lotId, uint256 timestamp, bytes32 dataHash, address indexed oracle)",
  "event OBDDataAdded(string indexed lotId, uint256 timestamp, bytes32 obdHash, address indexed oracle)",
  "event LotStatusUpdated(string indexed lotId, uint8 status, address indexed actor, string note)"
];

// Configuration blockchain
const provider = new ethers.JsonRpcProvider(RPC_URL);
const wallet = new ethers.Wallet(PRIVATE_KEY, provider);
const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, wallet);

console.log("🔗 Blockchain connected:");
console.log("  Network:", NETWORK_NAME);
console.log("  Contract:", CONTRACT_ADDRESS);
console.log("  Signer:", wallet.address);

// ============ ROUTES ============

// Health check
app.get("/health", async (req, res) => {
  try {
    const balance = await provider.getBalance(wallet.address);
    res.json({
      ok: true,
      network: NETWORK_NAME,
      contractAddress: CONTRACT_ADDRESS,
      signer: wallet.address,
      balance: ethers.formatEther(balance),
      blockNumber: await provider.getBlockNumber()
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Stocker une preuve de télémétrie (IoT + OBD2)
app.post("/proof/store", async (req, res) => {
  try {
    const {
      telemetryId,
      deviceId,
      lotId,
      timestamp,
      temperature,
      humidity,
      latitude,
      longitude,
      speedKph,
      rpm,
      irDetection,
      poids,
      obdConnected,
      engineLoadPct,
      throttlePct,
      fuelLevelPct,
      engineHealth,
      milOn,
      dtcCount,
      batteryVoltage
    } = req.body || {};

    // Validation
    if (!telemetryId) {
      return res.status(400).json({ error: "telemetryId_required" });
    }
    if (!lotId) {
      return res.status(400).json({ error: "lotId_required" });
    }

    const unixTs = Number(timestamp);
    if (!Number.isFinite(unixTs) || unixTs <= 0) {
      return res.status(400).json({ error: "invalid_timestamp" });
    }

    // Normaliser les valeurs
    const tempX10 = Math.round((Number(temperature) || 0) * 10);
    const humX10 = Math.round((Number(humidity) || 0) * 10);
    const latX1e6 = Math.round((Number(latitude) || 0) * 1e6);
    const lngX1e6 = Math.round((Number(longitude) || 0) * 1e6);
    const speed = Math.round(Number(speedKph) || 0);
    const rpmVal = Math.round(Number(rpm) || 0);
    const irDetect = Boolean(irDetection);
    const poidsCl = Math.round((Number(poids) || 0) * 100);
    const obdConn = Boolean(obdConnected);

    // Calculer le hash principal IoT
    const telemetryData = {
      lotId,
      ts: unixTs,
      temperature: tempX10 / 10,
      humidity: humX10 / 10,
      location: {
        latitude: latX1e6 / 1e6,
        longitude: lngX1e6 / 1e6
      },
      vehicle: {
        speedKph: speed,
        rpm: rpmVal,
        obdConnected: obdConn
      },
      irDetection: irDetect,
      poids: poidsCl / 100
    };
    
    const dataHash = computeTelemetryHash(telemetryData);

    // Ajouter la télémétrie au contrat
    const tx1 = await contract.addTelemetry(
      String(lotId),
      BigInt(unixTs),
      tempX10,
      humX10,
      latX1e6,
      lngX1e6,
      speed,
      rpmVal,
      irDetect,
      poidsCl,
      obdConn,
      dataHash
    );
    
    const receipt1 = await tx1.wait();
    console.log("✅ Telemetry stored on-chain:", tx1.hash);

    // Si données OBD2 sont disponibles, les stocker aussi
    let obdTxHash = null;
    if (engineLoadPct !== undefined || throttlePct !== undefined) {
      const obdData = {
        engineLoadPct: Math.round(Number(engineLoadPct) || 0),
        throttlePct: Math.round(Number(throttlePct) || 0),
        fuelLevelPct: Math.round(Number(fuelLevelPct) || 0),
        engineHealth: Math.round(Number(engineHealth) || 0),
        milOn: Boolean(milOn),
        dtcCount: Math.round(Number(dtcCount) || 0),
        batteryVoltage: Number(batteryVoltage) || 0
      };
      
      const obdHash = computeOBDHash(obdData);
      const batteryMv = Math.round((obdData.batteryVoltage) * 100);
      
      const tx2 = await contract.addOBDData(
        String(lotId),
        obdData.engineLoadPct,
        obdData.throttlePct,
        obdData.fuelLevelPct,
        obdData.engineHealth,
        obdData.milOn,
        obdData.dtcCount,
        batteryMv,
        obdHash
      );
      
      const receipt2 = await tx2.wait();
      obdTxHash = tx2.hash;
      console.log("✅ OBD data stored on-chain:", tx2.hash);
    }

    // Mettre à jour MongoDB
    await Telemetry.findByIdAndUpdate(
      telemetryId,
      {
        $set: {
          dataHash: dataHash,
          txHash: tx1.hash,
          obdTxHash: obdTxHash,
          verifiedOnChain: true,
          blockNumber: receipt1.blockNumber
        }
      },
      { new: true }
    );

    // Créer une preuve d'intégrité
    const proof = await IntegrityProof.create({
      telemetryId,
      deviceId: deviceId || "ESP32-01",
      lotId,
      timestamp: unixTs,
      hash: dataHash,
      txHash: tx1.hash,
      obdTxHash: obdTxHash,
      network: NETWORK_NAME,
      contractAddress: CONTRACT_ADDRESS,
      signer: wallet.address,
      blockNumber: receipt1.blockNumber,
      source: "backend",
      createdAt: new Date(),
      updatedAt: new Date()
    });

    return res.status(201).json({
      ok: true,
      data: {
        telemetryId,
        proofId: proof._id,
        txHash: tx1.hash,
        obdTxHash,
        dataHash,
        blockNumber: receipt1.blockNumber,
        lotId,
        network: NETWORK_NAME
      }
    });
  } catch (e) {
    console.error("❌ Error storing proof:", e);
    return res.status(500).json({
      error: "proof_store_failed",
      details: e.reason || e.message
    });
  }
});

// Vérifier l'intégrité des données
app.post("/proof/verify", async (req, res) => {
  try {
    const { lotId, telemetryIndex, expectedHash } = req.body;
    
    if (!lotId || telemetryIndex === undefined || !expectedHash) {
      return res.status(400).json({ error: "missing_parameters" });
    }

    const valid = await contract.verifyDataIntegrity(
      lotId,
      telemetryIndex,
      expectedHash
    );

    return res.json({
      ok: true,
      valid,
      lotId,
      telemetryIndex,
      expectedHash
    });
  } catch (e) {
    return res.status(500).json({
      error: "verification_failed",
      details: e.message
    });
  }
});

// Obtenir le dernier enregistrement de télémétrie
app.get("/telemetry/latest/:lotId", async (req, res) => {
  try {
    const { lotId } = req.params;
    const result = await contract.getLatestTelemetry(lotId);
    
    if (!result[0]) {
      return res.json({ exists: false, message: "No telemetry found" });
    }

    const reading = result[1];
    return res.json({
      exists: true,
      lotId,
      timestamp: Number(reading.timestamp),
      temperature: Number(reading.tempX10) / 10,
      humidity: Number(reading.humX10) / 10,
      latitude: Number(reading.latX1e6) / 1e6,
      longitude: Number(reading.lngX1e6) / 1e6,
      speedKph: Number(reading.speedKph),
      rpm: Number(reading.rpm),
      irDetection: reading.irDetection,
      poids: Number(reading.poidsCl) / 100,
      obdConnected: reading.obdConnected,
      dataHash: reading.dataHash
    });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

app.listen(PORT, () => {
  console.log(`🚀 Blockchain service running on http://localhost:${PORT}`);
});