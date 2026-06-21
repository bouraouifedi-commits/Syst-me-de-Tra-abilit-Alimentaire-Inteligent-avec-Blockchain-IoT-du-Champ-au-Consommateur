export function inferDtcFamily(code = "") {
  const c = String(code).trim().toUpperCase()[0];
  if (c === "P") return "POWERTRAIN";
  if (c === "C") return "CHASSIS";
  if (c === "B") return "BODY";
  if (c === "U") return "NETWORK";
  return "UNKNOWN";
}

export function analyzeVehicleDiagnostic(payload = {}, history = []) {
  const vehicle = payload?.vehicle || payload || {};
  const dtcCodes = Array.isArray(vehicle?.dtcCodes) ? vehicle.dtcCodes : [];

  const rpm = Number(vehicle?.rpm);
  const coolant = Number(vehicle?.coolantTempC);
  const battery = Number(vehicle?.batteryVoltage);
  const engineLoad = Number(vehicle?.engineLoadPct);
  const throttle = Number(vehicle?.throttlePct);
  const fuel = Number(vehicle?.fuelLevelPct);
  const milOn = vehicle?.milOn === true;

  let alertLevel = "LOW";
  let score = 15;

  const findings = [];
  const possibleCauses = [];
  const recommendedActions = [];
  const impactedSystems = new Set();

  if (milOn) {
    score += 18;
    findings.push("MIL is active.");
  }

  for (const code of dtcCodes) {
    const family = inferDtcFamily(code);
    impactedSystems.add(family);

    if (code === "P0300") {
      alertLevel = "HIGH";
      score += 25;
      findings.push("Random/multiple cylinder misfire detected.");
      possibleCauses.push(
        "Ignition coil problem",
        "Worn spark plugs",
        "Fuel injector imbalance"
      );
      recommendedActions.push(
        "Inspect spark plugs",
        "Test ignition coils",
        "Check fuel injectors"
      );
    } else if (code === "P0171") {
      if (alertLevel === "LOW") alertLevel = "MEDIUM";
      score += 18;
      findings.push("Engine is running lean.");
      possibleCauses.push(
        "Vacuum leak",
        "MAF sensor contamination",
        "Low fuel pressure"
      );
      recommendedActions.push(
        "Inspect intake leaks",
        "Clean/test MAF sensor",
        "Check fuel pressure"
      );
    } else if (code === "P0420") {
      if (alertLevel === "LOW") alertLevel = "MEDIUM";
      score += 15;
      findings.push("Catalyst efficiency below threshold.");
      possibleCauses.push(
        "Catalytic converter degradation",
        "Oxygen sensor issue",
        "Exhaust leak"
      );
      recommendedActions.push(
        "Inspect catalytic converter",
        "Check O2 sensors",
        "Inspect exhaust system"
      );
    } else if (family === "NETWORK") {
      alertLevel = "HIGH";
      score += 20;
      findings.push(`Network communication fault detected (${code}).`);
      possibleCauses.push(
        "CAN bus wiring issue",
        "Module power supply issue",
        "ECU communication failure"
      );
      recommendedActions.push(
        "Inspect CAN bus wiring",
        "Check module grounds and power",
        "Test affected ECU communication"
      );
    } else if (family === "CHASSIS") {
      if (alertLevel === "LOW") alertLevel = "MEDIUM";
      score += 14;
      findings.push(`Chassis-related fault detected (${code}).`);
      possibleCauses.push(
        "Wheel speed sensor issue",
        "Steering angle sensor problem",
        "ABS/ESP module fault"
      );
      recommendedActions.push(
        "Inspect ABS sensors",
        "Check steering angle calibration",
        "Scan ABS/ESP module"
      );
    } else if (family === "BODY") {
      if (alertLevel === "LOW") alertLevel = "MEDIUM";
      score += 10;
      findings.push(`Body-related fault detected (${code}).`);
      possibleCauses.push(
        "Door/lock module issue",
        "HVAC sensor issue",
        "Airbag or restraint circuit fault"
      );
      recommendedActions.push(
        "Inspect BCM/body module",
        "Check wiring and comfort systems",
        "Validate airbag-related circuits if applicable"
      );
    } else {
      score += 8;
      findings.push(`Unmapped diagnostic code detected (${code}).`);
      recommendedActions.push("Consult manufacturer-specific diagnostic documentation.");
    }
  }

  if (Number.isFinite(coolant) && coolant >= 105) {
    alertLevel = "HIGH";
    score += 16;
    findings.push("Coolant temperature exceeds safe threshold.");
    possibleCauses.push(
      "Cooling fan issue",
      "Low coolant level",
      "Thermostat malfunction"
    );
    recommendedActions.push(
      "Check coolant level",
      "Inspect radiator fan",
      "Inspect thermostat and cooling circuit"
    );
  }

  if (Number.isFinite(battery) && battery < 12.0) {
    if (alertLevel === "LOW") alertLevel = "MEDIUM";
    score += 12;
    findings.push("Battery voltage is below nominal operating range.");
    possibleCauses.push(
      "Weak battery",
      "Alternator undercharging",
      "Electrical load issue"
    );
    recommendedActions.push(
      "Test battery condition",
      "Measure alternator output",
      "Inspect charging circuit"
    );
  }

  if (Number.isFinite(engineLoad) && Number.isFinite(rpm) && engineLoad > 85 && rpm > 4200) {
    if (alertLevel === "LOW") alertLevel = "MEDIUM";
    score += 8;
    findings.push("Engine is operating under sustained stress.");
    recommendedActions.push("Check combustion, cooling, and lubrication under load.");
  }

  if (Number.isFinite(throttle) && throttle > 80 && Number.isFinite(fuel) && fuel < 15) {
    if (alertLevel === "LOW") alertLevel = "MEDIUM";
    score += 6;
    findings.push("High throttle with low fuel reserve.");
    recommendedActions.push("Refuel and monitor fuel system response.");
  }

  const recent = Array.isArray(history) ? history.slice(-20) : [];
  const anomalyCount = recent.filter((item) => {
    const v = item?.vehicle || {};
    return (
      v?.milOn === true ||
      (Array.isArray(v?.dtcCodes) && v.dtcCodes.length > 0) ||
      Number(v?.coolantTempC) >= 105 ||
      Number(v?.batteryVoltage) < 12.0
    );
  }).length;

  if (anomalyCount >= 5) {
    if (alertLevel !== "HIGH") alertLevel = "HIGH";
    score += 10;
    findings.push("Repeated abnormal events detected in recent history.");
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  if (score >= 85) alertLevel = "CRITICAL";
  else if (score >= 65 && alertLevel !== "CRITICAL") alertLevel = "HIGH";
  else if (score >= 40 && alertLevel === "LOW") alertLevel = "MEDIUM";

  const impacted = [...impactedSystems];
  const mostImpactedSystem = impacted[0] || "NONE";

  return {
    alertLevel,
    score,
    summary:
      findings.join(" ") || "No active DTC or critical telemetry anomaly detected.",
    mostImpactedSystem,
    possibleCauses: [...new Set(possibleCauses)].slice(0, 6),
    recommendedActions: [...new Set(recommendedActions)].slice(0, 6),
    anomalyCount,
  };
}