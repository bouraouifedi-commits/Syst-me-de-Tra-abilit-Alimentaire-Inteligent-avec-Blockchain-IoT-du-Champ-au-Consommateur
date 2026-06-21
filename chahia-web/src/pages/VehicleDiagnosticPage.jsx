import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  RefreshCcw,
  Loader2,
  Activity,
  AlertTriangle,
  ShieldAlert,
  Cpu,
  Car,
  Gauge,
  BatteryCharging,
  Thermometer,
  Fuel,
  Wifi,
  Network,
  Wrench,
} from "lucide-react";
import { Link } from "react-router-dom";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5050";
const TELEMETRY_LATEST = `${API_BASE}/telemetry/latest`;
const TELEMETRY_HISTORY = `${API_BASE}/telemetry/history`;
const TELEMETRY_STREAM = `${API_BASE}/telemetry/stream`;

function asBool(v) {
  if (v === true || v === false) return v;
  if (v === 1 || v === "1") return true;
  if (v === 0 || v === "0") return false;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    if (["true", "yes", "on", "connected", "fixed", "detected"].includes(s)) return true;
    if (["false", "no", "off", "disconnected", "clear", "no fix", "nofix"].includes(s)) return false;
  }
  return null;
}

function asNumber(v, fallback = null) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeDtcCodes(value) {
  if (Array.isArray(value)) {
    return value
      .map((item) => String(item || "").trim().toUpperCase())
      .filter(Boolean);
  }

  if (typeof value === "string") {
    return value
      .split(/[;,\s]+/)
      .map((item) => item.trim().toUpperCase())
      .filter(Boolean);
  }

  return [];
}

function normalizeLatestPayload(j) {
  const raw = j?.data || j?.latest || j || null;
  if (!raw || typeof raw !== "object") return null;

  const dtcCodes = normalizeDtcCodes(raw?.vehicle?.dtcCodes ?? raw?.dtcCodes);

  return {
    ...raw,
    _id: raw?._id ?? null,
    ts: raw?.ts ?? raw?.timestamp ?? raw?.createdAt ?? Date.now(),
    ai: {
      riskClass: raw?.ai?.riskClass ?? raw?.riskClass ?? "UNKNOWN",
      riskScore: asNumber(raw?.ai?.riskScore ?? raw?.riskScore),
      modelVersion: raw?.ai?.modelVersion ?? raw?.modelVersion ?? null,
    },
    vehicle: {
      vin: raw?.vehicle?.vin ?? raw?.vin ?? null,
      brand: raw?.vehicle?.brand ?? raw?.brand ?? null,
      model: raw?.vehicle?.model ?? raw?.model ?? null,
      speedKph: asNumber(raw?.vehicle?.speedKph ?? raw?.speedKph ?? raw?.V7, 0),
      rpm: asNumber(raw?.vehicle?.rpm ?? raw?.rpm ?? raw?.V8, 0),
      coolantTempC: asNumber(raw?.vehicle?.coolantTempC ?? raw?.coolantTempC ?? raw?.V9),
      distanceKm: asNumber(raw?.vehicle?.distanceKm ?? raw?.distanceKm ?? raw?.V10, 0),
      obdConnected: asBool(raw?.vehicle?.obdConnected ?? raw?.obdConnected) === true,
      engineLoadPct: asNumber(raw?.vehicle?.engineLoadPct ?? raw?.engineLoadPct),
      throttlePct: asNumber(raw?.vehicle?.throttlePct ?? raw?.throttlePct),
      fuelLevelPct: asNumber(raw?.vehicle?.fuelLevelPct ?? raw?.fuelLevelPct),
      batteryVoltage: asNumber(raw?.vehicle?.batteryVoltage ?? raw?.batteryVoltage),
      batteryStatus: raw?.vehicle?.batteryStatus
        ? String(raw.vehicle.batteryStatus).trim().toUpperCase()
        : raw?.batteryStatus
          ? String(raw.batteryStatus).trim().toUpperCase()
          : null,
      milOn: asBool(raw?.vehicle?.milOn ?? raw?.milOn) === true,
      dtcCount: asNumber(raw?.vehicle?.dtcCount ?? raw?.dtcCount, dtcCodes.length),
      dtcCodes,
      engineHealthScore: asNumber(raw?.vehicle?.engineHealthScore ?? raw?.engineHealthScore),
      engineHealthStatus: raw?.vehicle?.engineHealthStatus
        ? String(raw.vehicle.engineHealthStatus).trim().toUpperCase()
        : raw?.engineHealthStatus
          ? String(raw.engineHealthStatus).trim().toUpperCase()
          : null,
    },
  };
}

function normalizeHistoryPayload(j) {
  const h = j?.data || j?.items || j || [];
  if (!Array.isArray(h)) return [];
  return h.map(normalizeLatestPayload).filter(Boolean);
}

function mergeHistory(prev, nextItem, limit = 120) {
  const nextTs = Number(nextItem?.ts || 0);
  const nextId = nextItem?._id || "";

  const merged = [
    ...prev.filter((item) => {
      const sameId = nextId && item?._id && item._id === nextId;
      const sameTs = nextTs && Number(item?.ts || 0) === nextTs;
      return !(sameId || sameTs);
    }),
    nextItem,
  ];

  return merged
    .sort((a, b) => Number(a?.ts || 0) - Number(b?.ts || 0))
    .slice(-limit);
}

function getDtcFamily(code = "") {
  const c = String(code).trim().toUpperCase()[0];
  if (c === "P") return "POWERTRAIN";
  if (c === "C") return "CHASSIS";
  if (c === "B") return "BODY";
  if (c === "U") return "NETWORK";
  return "UNKNOWN";
}

function groupDtcsByFamily(dtcCodes = []) {
  return dtcCodes.reduce(
    (acc, code) => {
      const family = getDtcFamily(code);
      acc[family].push(code);
      return acc;
    },
    {
      POWERTRAIN: [],
      CHASSIS: [],
      BODY: [],
      NETWORK: [],
      UNKNOWN: [],
    }
  );
}

function inferDtcMeta(code) {
  const map = {
    P0300: {
      title: "Random/Multiple Cylinder Misfire",
      system: "Engine / Combustion",
      severity: "HIGH",
      description: "Multiple cylinders are misfiring intermittently.",
      action: "Inspect spark plugs, ignition coils, injectors, and fuel delivery.",
    },
    P0171: {
      title: "System Too Lean (Bank 1)",
      system: "Fuel / Air Intake",
      severity: "MEDIUM",
      description: "Air-fuel mixture is too lean.",
      action: "Check vacuum leaks, MAF sensor, injectors, and fuel pressure.",
    },
    P0420: {
      title: "Catalyst System Efficiency Below Threshold",
      system: "Emissions / Catalytic Converter",
      severity: "MEDIUM",
      description: "Catalyst efficiency appears degraded.",
      action: "Check oxygen sensors, exhaust leaks, and catalytic converter condition.",
    },
    P0117: {
      title: "Engine Coolant Temperature Sensor Low Input",
      system: "Cooling / Sensor",
      severity: "MEDIUM",
      description: "Coolant temperature sensor reports abnormal low input.",
      action: "Inspect ECT sensor, wiring, and coolant system.",
    },
    C0035: {
      title: "Left Front Wheel Speed Sensor Circuit",
      system: "ABS",
      severity: "HIGH",
      description: "Wheel speed sensor signal is invalid or missing.",
      action: "Inspect wheel speed sensor, wiring, and ABS ring.",
    },
    C1234: {
      title: "Steering Angle Sensor Fault",
      system: "ESP / Stability",
      severity: "MEDIUM",
      description: "Steering angle signal is implausible.",
      action: "Calibrate or inspect steering angle sensor and stability system.",
    },
    B0020: {
      title: "Airbag Deployment Loop Fault",
      system: "Airbag / Safety",
      severity: "HIGH",
      description: "Airbag circuit fault detected.",
      action: "Inspect airbag harness, connectors, crash sensors, and module.",
    },
    B1A12: {
      title: "Cabin Temperature Sensor Fault",
      system: "HVAC",
      severity: "LOW",
      description: "Cabin temperature sensor signal abnormal.",
      action: "Inspect cabin temp sensor and HVAC control module.",
    },
    U0100: {
      title: "Lost Communication with ECM/PCM",
      system: "CAN Network",
      severity: "HIGH",
      description: "Main engine controller is not responding on the network.",
      action: "Check CAN bus integrity, ECM power supply, grounds, and connectors.",
    },
    U0121: {
      title: "Lost Communication with ABS Module",
      system: "CAN Network / ABS",
      severity: "HIGH",
      description: "ABS control module is not responding on CAN bus.",
      action: "Check ABS module power, grounds, and CAN communication lines.",
    },
  };

  const meta = map[String(code || "").toUpperCase()];
  if (meta) return meta;

  const family = getDtcFamily(code);
  if (family === "POWERTRAIN") {
    return {
      title: "Powertrain Fault",
      system: "Engine / Transmission / Emissions",
      severity: "MEDIUM",
      description: "Generic powertrain-related diagnostic trouble code.",
      action: "Inspect engine, transmission, and emissions-related sensors and actuators.",
    };
  }
  if (family === "CHASSIS") {
    return {
      title: "Chassis Fault",
      system: "ABS / ESP / Steering / Suspension",
      severity: "MEDIUM",
      description: "Generic chassis-related diagnostic trouble code.",
      action: "Inspect braking, stability control, steering, and suspension systems.",
    };
  }
  if (family === "BODY") {
    return {
      title: "Body System Fault",
      system: "Comfort / Safety / Interior Electronics",
      severity: "LOW",
      description: "Generic body-related diagnostic trouble code.",
      action: "Inspect body control module, wiring, locks, windows, or comfort systems.",
    };
  }
  if (family === "NETWORK") {
    return {
      title: "Communication Fault",
      system: "CAN / ECU Network",
      severity: "HIGH",
      description: "Generic communication-related diagnostic trouble code.",
      action: "Inspect CAN lines, ECU power/ground, and network topology.",
    };
  }

  return {
    title: "Unknown Fault",
    system: "Unknown",
    severity: "LOW",
    description: "No detailed mapping available for this DTC.",
    action: "Consult manufacturer service documentation.",
  };
}

function severityScore(severity) {
  if (severity === "CRITICAL") return 100;
  if (severity === "HIGH") return 80;
  if (severity === "MEDIUM") return 55;
  if (severity === "LOW") return 25;
  return 10;
}

function analyzeVehicleDiagnostic(telemetry, history = []) {
  const v = telemetry?.vehicle || {};
  const dtcCodes = Array.isArray(v?.dtcCodes) ? v.dtcCodes : [];
  const grouped = groupDtcsByFamily(dtcCodes);

  const counts = {
    powertrain: grouped.POWERTRAIN.length,
    chassis: grouped.CHASSIS.length,
    body: grouped.BODY.length,
    network: grouped.NETWORK.length,
    unknown: grouped.UNKNOWN.length,
  };

  const familyCountPairs = [
    ["Powertrain", counts.powertrain],
    ["Chassis", counts.chassis],
    ["Body", counts.body],
    ["Network", counts.network],
    ["Unknown", counts.unknown],
  ];

  const mostImpactedSystem =
    familyCountPairs.sort((a, b) => b[1] - a[1])[0]?.[1] > 0
      ? familyCountPairs.sort((a, b) => b[1] - a[1])[0][0]
      : "None";

  const coolant = asNumber(v?.coolantTempC);
  const battery = asNumber(v?.batteryVoltage);
  const rpm = asNumber(v?.rpm);
  const engineLoad = asNumber(v?.engineLoadPct);
  const milOn = v?.milOn === true;

  let alertLevel = "LOW";
  let score = 15;
  const possibleCauses = [];
  const recommendedActions = [];
  const findings = [];

  if (milOn) {
    score += 18;
    findings.push("MIL is active.");
  }

  dtcCodes.forEach((code) => {
    const meta = inferDtcMeta(code);
    score += Math.min(25, severityScore(meta.severity) / 4);

    if (meta.severity === "HIGH") alertLevel = "HIGH";
    if (meta.severity === "MEDIUM" && alertLevel === "LOW") alertLevel = "MEDIUM";

    possibleCauses.push(meta.title);
    recommendedActions.push(meta.action);
  });

  if (Number.isFinite(coolant) && coolant >= 105) {
    alertLevel = "HIGH";
    score += 18;
    findings.push("Coolant temperature is above safe threshold.");
    possibleCauses.push("Cooling system inefficiency");
    recommendedActions.push("Inspect coolant level, radiator, thermostat, and fans.");
  }

  if (Number.isFinite(battery) && battery < 12.0) {
    if (alertLevel === "LOW") alertLevel = "MEDIUM";
    score += 12;
    findings.push("Battery voltage below nominal threshold.");
    possibleCauses.push("Weak battery or charging issue");
    recommendedActions.push("Test battery and alternator output.");
  }

  if (Number.isFinite(rpm) && rpm > 4200 && Number.isFinite(engineLoad) && engineLoad > 80) {
    if (alertLevel === "LOW") alertLevel = "MEDIUM";
    score += 8;
    findings.push("Vehicle operating under high engine stress.");
    possibleCauses.push("Sustained high load condition");
    recommendedActions.push("Check cooling, lubrication, and combustion stability.");
  }

  if (dtcCodes.length >= 4) {
    alertLevel = "HIGH";
    score += 15;
    findings.push("Multiple active DTCs detected simultaneously.");
  }

  if (dtcCodes.length === 0 && !milOn) {
    findings.push("No active DTC detected.");
    recommendedActions.push("Continue monitoring telemetry trends.");
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  if (score >= 85) alertLevel = "CRITICAL";
  else if (score >= 65 && alertLevel !== "CRITICAL") alertLevel = "HIGH";
  else if (score >= 40 && alertLevel === "LOW") alertLevel = "MEDIUM";

  const historySlice = history.slice(-20);
  const rpmAvg =
    historySlice.length > 0
      ? historySlice.reduce((sum, item) => sum + (asNumber(item?.vehicle?.rpm, 0) || 0), 0) / historySlice.length
      : 0;

  const coolantMax =
    historySlice.length > 0
      ? Math.max(...historySlice.map((item) => asNumber(item?.vehicle?.coolantTempC, 0) || 0))
      : 0;

  const batteryAvg =
    historySlice.length > 0
      ? historySlice.reduce((sum, item) => sum + (asNumber(item?.vehicle?.batteryVoltage, 0) || 0), 0) / historySlice.length
      : 0;

  return {
    alertLevel,
    score,
    summary:
      findings.join(" ") ||
      "No significant anomaly currently detected.",
    mostImpactedSystem,
    possibleCauses: [...new Set(possibleCauses)].slice(0, 6),
    recommendedActions: [...new Set(recommendedActions)].slice(0, 6),
    stats: {
      rpmAvg: Math.round(rpmAvg),
      coolantMax: Math.round(coolantMax),
      batteryAvg: Number.isFinite(batteryAvg) ? Number(batteryAvg.toFixed(1)) : 0,
      totalDtc: dtcCodes.length,
      ...counts,
    },
  };
}

function toneByLevel(level) {
  if (level === "CRITICAL") return "border-rose-400/25 bg-rose-500/10 text-rose-100";
  if (level === "HIGH") return "border-amber-300/25 bg-amber-500/10 text-amber-100";
  if (level === "MEDIUM") return "border-cyan-300/25 bg-cyan-400/10 text-cyan-100";
  return "border-emerald-400/25 bg-emerald-500/10 text-emerald-100";
}

function familyTitle(family) {
  if (family === "POWERTRAIN") return "Système de Propulsion (Powertrain) - Code P";
  if (family === "CHASSIS") return "Châssis - Code C";
  if (family === "BODY") return "Carrosserie (Body) - Code B";
  if (family === "NETWORK") return "Réseaux de Communication - Code U";
  return "Unknown / Other Codes";
}

function familyDescription(family) {
  if (family === "POWERTRAIN") {
    return "Moteur, transmission et émissions : injection, bougies, bobines, sondes O2, catalyseur, EGR.";
  }
  if (family === "CHASSIS") {
    return "Freinage, ABS, ESP/DSC, suspension et direction assistée électronique.";
  }
  if (family === "BODY") {
    return "Confort et sécurité intérieure : airbags, climatisation, éclairage, portes, vitres, verrouillage.";
  }
  if (family === "NETWORK") {
    return "Communication entre calculateurs : CAN bus, ECU non répondant, perte de communication.";
  }
  return "Codes non classés ou non identifiés.";
}

function StatCard({ icon, label, value, sub, tone = "cyan" }) {
  const toneClass =
    tone === "rose"
      ? "border-rose-400/25 bg-rose-500/10"
      : tone === "emerald"
        ? "border-emerald-400/25 bg-emerald-500/10"
        : tone === "amber"
          ? "border-amber-300/25 bg-amber-500/10"
          : "border-cyan-300/20 bg-slate-950/35";

  return (
    <div className={`rounded-2xl border px-4 py-4 backdrop-blur-xl ${toneClass}`}>
      <div className="flex items-center gap-3">
        <div className="rounded-xl border border-white/10 bg-white/5 p-2 text-white/80">
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-xs text-white/55">{label}</div>
          <div className="mt-1 text-xl font-black text-white">{value}</div>
          {sub ? <div className="mt-1 text-xs text-white/50">{sub}</div> : null}
        </div>
      </div>
    </div>
  );
}

function SectionCard({ title, desc, children, right }) {
  return (
    <div className="overflow-hidden rounded-3xl border border-white/10 bg-white/[0.04] shadow-[0_18px_55px_rgba(0,0,0,.40)]">
      <div className="border-b border-white/10 bg-gradient-to-b from-white/[0.06] to-transparent p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-base font-black text-white/95">{title}</div>
            {desc ? <div className="mt-1 text-sm text-white/60">{desc}</div> : null}
          </div>
          {right}
        </div>
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

function DtcTable({ codes }) {
  if (!codes.length) {
    return <div className="text-sm text-white/55">No code detected in this family.</div>;
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-black/20">
      <div className="grid grid-cols-[120px_160px_120px_minmax(0,1fr)_minmax(0,1fr)] gap-3 border-b border-white/10 bg-white/[0.03] px-4 py-3 text-xs font-bold text-white/70">
        <div>Code</div>
        <div>System</div>
        <div>Severity</div>
        <div>Description</div>
        <div>Recommended Action</div>
      </div>

      <div className="max-h-[360px] overflow-auto">
        {codes.map((code) => {
          const meta = inferDtcMeta(code);
          const sevTone =
            meta.severity === "HIGH"
              ? "text-rose-200"
              : meta.severity === "MEDIUM"
                ? "text-amber-200"
                : "text-emerald-200";

          return (
            <div
              key={code}
              className="grid grid-cols-[120px_160px_120px_minmax(0,1fr)_minmax(0,1fr)] gap-3 border-b border-white/5 px-4 py-3 text-sm"
            >
              <div className="font-black text-cyan-100">{code}</div>
              <div className="text-white/80">{meta.system}</div>
              <div className={`font-bold ${sevTone}`}>{meta.severity}</div>
              <div className="text-white/80">{meta.description}</div>
              <div className="text-white/70">{meta.action}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function VehicleDiagnosticPage() {
  const [telemetry, setTelemetry] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const sseRef = useRef(null);
  const retryTimerRef = useRef(null);

  async function loadTelemetry({ silent = false } = {}) {
    try {
      if (!silent) setLoading(true);
      setError("");

      const [latestRes, histRes] = await Promise.all([
        fetch(TELEMETRY_LATEST, { cache: "no-store" }),
        fetch(`${TELEMETRY_HISTORY}?limit=80`, { cache: "no-store" }),
      ]);

      const latestJson = await latestRes.json();
      const histJson = await histRes.json();

      if (!latestRes.ok) throw new Error(latestJson?.error || "Telemetry latest error");
      if (!histRes.ok) throw new Error(histJson?.error || "Telemetry history error");

      const latestPayload = normalizeLatestPayload(latestJson);
      const historyPayload = normalizeHistoryPayload(histJson);

      setTelemetry(latestPayload);
      setHistory(historyPayload);
    } catch (e) {
      console.error("Vehicle diagnostic telemetry error:", e);
      setError(e?.message || "Unable to load diagnostic telemetry.");
    } finally {
      if (!silent) setLoading(false);
    }
  }

  function cleanupSSE() {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }

    if (sseRef.current) {
      try {
        sseRef.current.close();
      } catch {
        // ignore
      }
      sseRef.current = null;
    }
  }

  function startSSE() {
    cleanupSSE();

    try {
      const es = new EventSource(TELEMETRY_STREAM);
      sseRef.current = es;

      es.onmessage = (ev) => {
        try {
          const j = JSON.parse(ev.data);
          const payload = normalizeLatestPayload(j);
          if (!payload) return;

          setError("");
          setTelemetry(payload);
          setHistory((prev) => mergeHistory(prev, payload, 120));
        } catch {
          // ignore malformed event
        }
      };

      es.onerror = () => {
        cleanupSSE();
        retryTimerRef.current = setTimeout(() => {
          loadTelemetry({ silent: true });
          startSSE();
        }, 3000);
      };
    } catch {
      sseRef.current = null;
    }
  }

  useEffect(() => {
    loadTelemetry();
    startSSE();

    const id = setInterval(() => {
      if (!sseRef.current) {
        loadTelemetry({ silent: true });
      }
    }, 9000);

    return () => {
      clearInterval(id);
      cleanupSSE();
    };
  }, []);

  const vehicle = telemetry?.vehicle || {};
  const dtcCodes = Array.isArray(vehicle?.dtcCodes) ? vehicle.dtcCodes : [];
  const grouped = useMemo(() => groupDtcsByFamily(dtcCodes), [dtcCodes]);
  const diagnostic = useMemo(
    () => analyzeVehicleDiagnostic(telemetry, history),
    [telemetry, history]
  );

  const vin = telemetry?.vin || vehicle?.vin || "NOT DETECTED";
  const obdConnected = vehicle?.obdConnected === true;
  const milOn = vehicle?.milOn === true;
  const health = Number.isFinite(Number(vehicle?.engineHealthScore))
    ? Number(vehicle.engineHealthScore)
    : 0;

  return (
    <div className="min-h-full text-white/90">
      <div className="relative mx-auto max-w-[1600px] px-5 py-8">
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-2xl font-black tracking-tight md:text-3xl">
              Vehicle <span className="text-white/70">Diagnostic</span>
            </h1>
            <p className="mt-2 max-w-3xl text-sm text-white/60">
              DTC analysis by OBD-II family: Powertrain (P), Chassis (C), Body (B), and Network (U), with AI-assisted diagnostic interpretation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/vehicle"
              className="rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3 font-black transition hover:bg-white/[0.10]"
            >
              <span className="inline-flex items-center gap-2">
                <ArrowLeft className="h-5 w-5" />
                Back to vehicle
              </span>
            </Link>

            <button
              onClick={() => loadTelemetry()}
              disabled={loading}
              className="rounded-2xl border border-white/10 bg-gradient-to-b from-rose-500 to-amber-400 px-4 py-3 font-black text-black/90 transition hover:brightness-110 disabled:opacity-60"
            >
              <span className="inline-flex items-center gap-2">
                {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <RefreshCcw className="h-5 w-5" />}
                Refresh
              </span>
            </button>
          </div>
        </div>

        {error ? (
          <div className="mb-6 rounded-2xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
            Diagnostic telemetry error: {error}
          </div>
        ) : null}

        <div className="grid gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
          <aside className="grid gap-5 self-start">
            <SectionCard
              title="Diagnostic Overview"
              desc="Live OBD-II vehicle status and global alert indicators."
            >
              <div className="grid gap-3">
                <StatCard
                  icon={<Wifi className="h-5 w-5" />}
                  label="OBD Status"
                  value={obdConnected ? "CONNECTED" : "WAITING"}
                  sub={`VIN: ${vin}`}
                  tone={obdConnected ? "emerald" : "amber"}
                />
                <StatCard
                  icon={<ShieldAlert className="h-5 w-5" />}
                  label="Global Alert Level"
                  value={diagnostic.alertLevel}
                  sub="AI-assisted risk classification"
                  tone={
                    diagnostic.alertLevel === "CRITICAL"
                      ? "rose"
                      : diagnostic.alertLevel === "HIGH"
                        ? "amber"
                        : diagnostic.alertLevel === "MEDIUM"
                          ? "cyan"
                          : "emerald"
                  }
                />
                <StatCard
                  icon={<Wrench className="h-5 w-5" />}
                  label="Active DTC"
                  value={dtcCodes.length}
                  sub="Detected diagnostic trouble codes"
                  tone={dtcCodes.length > 0 ? "amber" : "emerald"}
                />
                <StatCard
                  icon={<Activity className="h-5 w-5" />}
                  label="MIL"
                  value={milOn ? "ON" : "OFF"}
                  sub={milOn ? "Malfunction indicator active" : "No warning lamp"}
                  tone={milOn ? "rose" : "emerald"}
                />
                <StatCard
                  icon={<Cpu className="h-5 w-5" />}
                  label="AI Diagnostic Score"
                  value={`${diagnostic.score}/100`}
                  sub={`Most impacted system: ${diagnostic.mostImpactedSystem}`}
                />
                <StatCard
                  icon={<Car className="h-5 w-5" />}
                  label="Engine Health"
                  value={`${health}/100`}
                  sub="Computed engine health score"
                />
              </div>
            </SectionCard>

            <SectionCard
              title="Vehicle Statistics"
              desc="Telemetry-derived indicators relevant to diagnostic context."
            >
              <div className="grid gap-3">
                <StatCard
                  icon={<Gauge className="h-5 w-5" />}
                  label="Average RPM"
                  value={diagnostic.stats.rpmAvg}
                  sub="Recent historical average"
                />
                <StatCard
                  icon={<Thermometer className="h-5 w-5" />}
                  label="Max Coolant"
                  value={`${diagnostic.stats.coolantMax} °C`}
                  sub="Peak recent coolant temperature"
                  tone={diagnostic.stats.coolantMax >= 105 ? "amber" : "cyan"}
                />
                <StatCard
                  icon={<BatteryCharging className="h-5 w-5" />}
                  label="Avg Battery"
                  value={`${diagnostic.stats.batteryAvg} V`}
                  sub="Recent battery voltage average"
                  tone={diagnostic.stats.batteryAvg < 12.0 ? "amber" : "emerald"}
                />
                <StatCard
                  icon={<Fuel className="h-5 w-5" />}
                  label="Powertrain Codes"
                  value={diagnostic.stats.powertrain}
                  sub="P-family count"
                />
                <StatCard
                  icon={<Car className="h-5 w-5" />}
                  label="Chassis Codes"
                  value={diagnostic.stats.chassis}
                  sub="C-family count"
                />
                <StatCard
                  icon={<Activity className="h-5 w-5" />}
                  label="Body Codes"
                  value={diagnostic.stats.body}
                  sub="B-family count"
                />
                <StatCard
                  icon={<Network className="h-5 w-5" />}
                  label="Network Codes"
                  value={diagnostic.stats.network}
                  sub="U-family count"
                />
              </div>
            </SectionCard>

            <SectionCard
              title="AI Diagnostic Summary"
              desc="Rule-based intelligent interpretation of telemetry and DTC signals."
              right={
                <div className={`rounded-full border px-3 py-1 text-xs font-bold ${toneByLevel(diagnostic.alertLevel)}`}>
                  {diagnostic.alertLevel}
                </div>
              }
            >
              <div className="grid gap-4">
                <div>
                  <div className="text-xs uppercase tracking-[0.16em] text-white/45">Summary</div>
                  <div className="mt-2 text-sm text-white/80">{diagnostic.summary}</div>
                </div>

                <div>
                  <div className="text-xs uppercase tracking-[0.16em] text-white/45">Possible Causes</div>
                  <div className="mt-2 grid gap-2">
                    {diagnostic.possibleCauses.length ? (
                      diagnostic.possibleCauses.map((item, idx) => (
                        <div key={idx} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-white/80">
                          {item}
                        </div>
                      ))
                    ) : (
                      <div className="text-sm text-white/55">No significant cause inferred.</div>
                    )}
                  </div>
                </div>

                <div>
                  <div className="text-xs uppercase tracking-[0.16em] text-white/45">Recommended Actions</div>
                  <div className="mt-2 grid gap-2">
                    {diagnostic.recommendedActions.length ? (
                      diagnostic.recommendedActions.map((item, idx) => (
                        <div key={idx} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-white/80">
                          {item}
                        </div>
                      ))
                    ) : (
                      <div className="text-sm text-white/55">No action required for now.</div>
                    )}
                  </div>
                </div>
              </div>
            </SectionCard>
          </aside>

          <main className="grid gap-6">
            {["POWERTRAIN", "CHASSIS", "BODY", "NETWORK"].map((family) => (
              <SectionCard
                key={family}
                title={familyTitle(family)}
                desc={familyDescription(family)}
                right={
                  <div className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs text-white/70">
                    {grouped[family].length} active code(s)
                  </div>
                }
              >
                <DtcTable codes={grouped[family]} />
              </SectionCard>
            ))}

            {grouped.UNKNOWN.length > 0 ? (
              <SectionCard
                title={familyTitle("UNKNOWN")}
                desc={familyDescription("UNKNOWN")}
                right={
                  <div className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs text-white/70">
                    {grouped.UNKNOWN.length} active code(s)
                  </div>
                }
              >
                <DtcTable codes={grouped.UNKNOWN} />
              </SectionCard>
            ) : null}
          </main>
        </div>
      </div>
    </div>
  );
}