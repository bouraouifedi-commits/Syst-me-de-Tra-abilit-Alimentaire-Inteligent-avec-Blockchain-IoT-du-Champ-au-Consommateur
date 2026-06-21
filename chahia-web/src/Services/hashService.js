import { ethers } from "ethers";

/**
 * Calcule le hash Keccak256 de toutes les données de télémétrie
 * pour garantir l'intégrité on-chain
 */
export function computeTelemetryHash(telemetry) {
  const abiCoder = ethers.AbiCoder.defaultAbiCoder();
  
  // Normaliser toutes les valeurs
  const tempX10 = Math.round((telemetry.temperature || 0) * 10);
  const humX10 = Math.round((telemetry.humidity || 0) * 10);
  const latX1e6 = Math.round((telemetry.location?.latitude || 0) * 1e6);
  const lngX1e6 = Math.round((telemetry.location?.longitude || 0) * 1e6);
  const speed = Math.round(telemetry.vehicle?.speedKph || 0);
  const rpm = Math.round(telemetry.vehicle?.rpm || 0);
  const irDetection = telemetry.irDetection ? 1 : 0;
  const poids = Math.round((telemetry.poids || 0) * 100); // centilitres
  const obdConnected = telemetry.vehicle?.obdConnected ? 1 : 0;

  // Encoder et hasher toutes les données IoT + OBD2
  return ethers.keccak256(
    abiCoder.encode(
      [
        "string",   // lotId
        "uint256",  // timestamp
        "int16",    // tempX10
        "uint16",   // humX10
        "int32",    // latX1e6
        "int32",    // lngX1e6
        "uint16",   // speed
        "uint16",   // rpm
        "uint8",    // irDetection
        "uint16",   // poids (centilitres)
        "uint8"     // obdConnected
      ],
      [
        telemetry.lotId || "LOT-001",
        telemetry.ts || Math.floor(Date.now() / 1000),
        tempX10,
        humX10,
        latX1e6,
        lngX1e6,
        speed,
        rpm,
        irDetection,
        poids,
        obdConnected
      ]
    )
  );
}

/**
 * Vérifie l'intégrité des données en recalculant le hash
 */
export function verifyTelemetryIntegrity(telemetry, expectedHash) {
  const computedHash = computeTelemetryHash(telemetry);
  return computedHash === expectedHash;
}

/**
 * Calcule un hash pour les données OBD2 étendues
 */
export function computeOBDHash(vehicleData) {
  const abiCoder = ethers.AbiCoder.defaultAbiCoder();
  
  return ethers.keccak256(
    abiCoder.encode(
      [
        "uint8",   // engineLoadPct
        "uint8",   // throttlePct
        "uint8",   // fuelLevelPct
        "uint8",   // engineHealthScore
        "bool",    // milOn
        "uint8",   // dtcCount
        "uint16"   // batteryVoltage (mV)
      ],
      [
        Math.round(vehicleData.engineLoadPct || 0),
        Math.round(vehicleData.throttlePct || 0),
        Math.round(vehicleData.fuelLevelPct || 0),
        Math.round(vehicleData.engineHealthScore || 0),
        vehicleData.milOn || false,
        vehicleData.dtcCount || 0,
        Math.round((vehicleData.batteryVoltage || 0) * 100)
      ]
    )
  );
}