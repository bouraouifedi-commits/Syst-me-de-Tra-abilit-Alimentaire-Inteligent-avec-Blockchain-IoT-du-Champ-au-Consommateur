import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, RefreshCcw, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import VehicleCockpitPanel from "../components/VehicleCockpitPanel.jsx";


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
    return value.map((item) => String(item || "").trim().toUpperCase()).filter(Boolean);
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

  const latitude = asNumber(
    raw?.location?.latitude ??
      raw?.gps?.latitude ??
      raw?.latitude ??
      raw?.gpsLat
  );

  const longitude = asNumber(
    raw?.location?.longitude ??
      raw?.gps?.longitude ??
      raw?.longitude ??
      raw?.gpsLng
  );

  const gpsFixed = asBool(
    raw?.location?.gpsFixed ??
      raw?.gps?.gpsFixed ??
      raw?.gpsFixed
  );

  const satellites = asNumber(
    raw?.location?.satellites ??
      raw?.gps?.satellites ??
      raw?.satellites,
    0
  );

  const speedKph = asNumber(raw?.vehicle?.speedKph ?? raw?.speedKph ?? raw?.V7, 0);
  const rpm = asNumber(raw?.vehicle?.rpm ?? raw?.rpm ?? raw?.V8, 0);
  const coolantTempC = asNumber(raw?.vehicle?.coolantTempC ?? raw?.coolantTempC ?? raw?.V9);
  const distanceKm = asNumber(raw?.vehicle?.distanceKm ?? raw?.distanceKm ?? raw?.V10, 0);
  const obdConnected = asBool(raw?.vehicle?.obdConnected ?? raw?.obdConnected);
  const engineLoadPct = asNumber(raw?.vehicle?.engineLoadPct ?? raw?.engineLoadPct);
  const throttlePct = asNumber(raw?.vehicle?.throttlePct ?? raw?.throttlePct);
  const fuelLevelPct = asNumber(raw?.vehicle?.fuelLevelPct ?? raw?.fuelLevelPct);
  const batteryVoltage = asNumber(raw?.vehicle?.batteryVoltage ?? raw?.batteryVoltage);
  const batteryStatus = raw?.vehicle?.batteryStatus ?? raw?.batteryStatus ?? null;
  const milOn = asBool(raw?.vehicle?.milOn ?? raw?.milOn);
  const dtcCodes = normalizeDtcCodes(raw?.vehicle?.dtcCodes ?? raw?.dtcCodes);
  const dtcCount = asNumber(raw?.vehicle?.dtcCount ?? raw?.dtcCount, dtcCodes.length);
  const engineHealthScore = asNumber(raw?.vehicle?.engineHealthScore ?? raw?.engineHealthScore);
  const engineHealthStatus = raw?.vehicle?.engineHealthStatus ?? raw?.engineHealthStatus ?? null;

  const rearLeftTyrePressureBar = asNumber(
    raw?.vehicle?.rearLeftTyrePressureBar ??
      raw?.vehicle?.leftRearTyrePressureBar ??
      raw?.vehicle?.tpmsRlBar ??
      raw?.tpmsRlBar ??
      raw?.rearLeftTyrePressureBar
  );

  const frontPassengerDoorOpen = asBool(
    raw?.vehicle?.frontPassengerDoorOpen ??
      raw?.vehicle?.doors?.fr ??
      raw?.doors?.fr ??
      raw?.frontPassengerDoorOpen
  );

  const frontLeftDoorOpen = asBool(
    raw?.vehicle?.frontLeftDoorOpen ??
      raw?.vehicle?.doors?.fl ??
      raw?.doors?.fl ??
      raw?.frontLeftDoorOpen
  );

  const rearLeftDoorOpen = asBool(
    raw?.vehicle?.rearLeftDoorOpen ??
      raw?.vehicle?.doors?.rl ??
      raw?.doors?.rl ??
      raw?.rearLeftDoorOpen
  );

  const rearRightDoorOpen = asBool(
    raw?.vehicle?.rearRightDoorOpen ??
      raw?.vehicle?.doors?.rr ??
      raw?.doors?.rr ??
      raw?.rearRightDoorOpen
  );

  const trunkOpen = asBool(
    raw?.vehicle?.trunkOpen ??
      raw?.vehicle?.doors?.trunk ??
      raw?.doors?.trunk ??
      raw?.trunkOpen
  );

  const brand = raw?.vehicle?.brand ?? raw?.brand ?? null;
  const model = raw?.vehicle?.model ?? raw?.model ?? null;
  const year = asNumber(raw?.vehicle?.year ?? raw?.year);

  const hybridBatteryPct = asNumber(
    raw?.vehicle?.hybridBatteryPct ?? raw?.hybridBatteryPct
  );

  const electricPowerKw = asNumber(
    raw?.vehicle?.electricPowerKw ?? raw?.electricPowerKw
  );

  const regenPowerKw = asNumber(
    raw?.vehicle?.regenPowerKw ?? raw?.regenPowerKw
  );

  const validLat = Number.isFinite(latitude) && Math.abs(latitude) <= 90;
  const validLng = Number.isFinite(longitude) && Math.abs(longitude) <= 180;
  const nonZeroGps = !(latitude === 0 && longitude === 0);

  return {
    ...raw,
    _id: raw?._id ?? null,
    ts: raw?.ts ?? raw?.timestamp ?? raw?.createdAt ?? Date.now(),
    location: {
      latitude: validLat && nonZeroGps ? latitude : null,
      longitude: validLng && nonZeroGps ? longitude : null,
      gpsFixed: gpsFixed === true,
      satellites: Number.isFinite(satellites) ? satellites : 0,
    },
    ai: {
      riskClass: raw?.ai?.riskClass ?? raw?.riskClass ?? "UNKNOWN",
      riskScore: asNumber(raw?.ai?.riskScore ?? raw?.riskScore),
      modelVersion: raw?.ai?.modelVersion ?? raw?.modelVersion ?? null,
    },
    vehicle: {
      vin: raw?.vehicle?.vin ?? raw?.vin ?? null,
      brand: brand ? String(brand).trim().toUpperCase() : null,
      model: model ? String(model).trim().toUpperCase() : null,
      year: Number.isFinite(year) ? year : null,
      speedKph: Number.isFinite(speedKph) ? speedKph : 0,
      rpm: Number.isFinite(rpm) ? rpm : 0,
      coolantTempC: Number.isFinite(coolantTempC) ? coolantTempC : null,
      distanceKm: Number.isFinite(distanceKm) ? distanceKm : 0,
      obdConnected: obdConnected === true,
      engineLoadPct: Number.isFinite(engineLoadPct) ? engineLoadPct : null,
      throttlePct: Number.isFinite(throttlePct) ? throttlePct : null,
      fuelLevelPct: Number.isFinite(fuelLevelPct) ? fuelLevelPct : null,
      batteryVoltage: Number.isFinite(batteryVoltage) ? batteryVoltage : null,
      batteryStatus: batteryStatus ? String(batteryStatus).trim().toUpperCase() : null,
      milOn: milOn === true,
      dtcCount: Number.isFinite(dtcCount) ? Math.max(0, Math.round(dtcCount)) : dtcCodes.length,
      dtcCodes,
      engineHealthScore: Number.isFinite(engineHealthScore) ? engineHealthScore : null,
      engineHealthStatus: engineHealthStatus ? String(engineHealthStatus).trim().toUpperCase() : null,
      rearLeftTyrePressureBar: Number.isFinite(rearLeftTyrePressureBar) ? rearLeftTyrePressureBar : null,
      frontPassengerDoorOpen: frontPassengerDoorOpen === true,
      frontLeftDoorOpen: frontLeftDoorOpen === true,
      rearLeftDoorOpen: rearLeftDoorOpen === true,
      rearRightDoorOpen: rearRightDoorOpen === true,
      trunkOpen: trunkOpen === true,
      doors: {
        fl: frontLeftDoorOpen === true,
        fr: frontPassengerDoorOpen === true,
        rl: rearLeftDoorOpen === true,
        rr: rearRightDoorOpen === true,
        trunk: trunkOpen === true,
      },
      hybridBatteryPct: Number.isFinite(hybridBatteryPct) ? hybridBatteryPct : null,
      electricPowerKw: Number.isFinite(electricPowerKw) ? electricPowerKw : null,
      regenPowerKw: Number.isFinite(regenPowerKw) ? regenPowerKw : null,
    },
  };
}

function normalizeHistoryPayload(j) {
  const h = j?.data || j?.items || j || [];
  if (!Array.isArray(h)) return [];
  return h.map(normalizeLatestPayload).filter(Boolean);
}

function mergeHistory(prev, nextItem, limit = 80) {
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

export default function VehicleDetailsPage() {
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
        fetch(`${TELEMETRY_HISTORY}?limit=60`, { cache: "no-store" }),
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
      console.error("Vehicle page telemetry error:", e);
      setError(e?.message || "Unable to load telemetry.");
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
          setHistory((prev) => mergeHistory(prev, payload, 80));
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
    }, 8000);

    return () => {
      clearInterval(id);
      cleanupSSE();
    };
  }, []);

  const latestRows = useMemo(() => {
    return (history || [])
      .slice()
      .sort((a, b) => Number(b?.ts || 0) - Number(a?.ts || 0))
      .slice(0, 20);
  }, [history]);

  return (
    <div className="min-h-full text-white/90">
      <div className="relative mx-auto max-w-7xl px-5 py-8">
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-2xl font-black tracking-tight md:text-3xl">
              Vehicle <span className="text-white/70">Details</span>
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-white/60">
              Real-time OBD2 metrics and full vehicle traceability view.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/"
              className="rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3 font-black transition hover:bg-white/[0.10]"
            >
              <span className="inline-flex items-center gap-2">
                <ArrowLeft className="h-5 w-5" />
                Back to dashboard
              </span>
            </Link>

            <Link
              to="/vehicle/diagnostic"
              className="rounded-2xl border border-cyan-300/20 bg-cyan-400/10 px-4 py-3 font-black text-cyan-100 transition hover:bg-cyan-400/15"
            >
              <span className="inline-flex items-center gap-2">
                Open DTC Diagnostic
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
            Vehicle telemetry error: {error}
          </div>
        ) : null}

        <VehicleCockpitPanel telemetry={telemetry} loading={loading} />

        <div className="mt-6 rounded-3xl border border-white/10 bg-white/[0.04] shadow-[0_18px_55px_rgba(0,0,0,.40)] overflow-hidden">
          <div className="border-b border-white/10 bg-gradient-to-b from-white/[0.06] to-transparent p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-base font-black text-white/95">DTC Diagnostic Summary</div>
                <div className="mt-0.5 text-sm text-white/60">
                  Quick diagnostic overview before opening the full diagnostic page.
                </div>
              </div>

              <Link
                to="/vehicle/diagnostic"
                className="rounded-xl border border-cyan-300/20 bg-cyan-400/10 px-3 py-2 text-sm font-bold text-cyan-100 transition hover:bg-cyan-400/15"
              >
                Open Full Diagnostic
              </Link>
            </div>
          </div>

          <div className="grid gap-3 p-5 md:grid-cols-4">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="text-xs text-white/60">DTC Count</div>
              <div className="mt-2 text-lg font-black text-cyan-100">
                {telemetry?.vehicle?.dtcCount ?? telemetry?.vehicle?.dtcCodes?.length ?? 0}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="text-xs text-white/60">MIL Status</div>
              <div className="mt-2 text-lg font-black text-cyan-100">
                {telemetry?.vehicle?.milOn ? "ON" : "OFF"}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="text-xs text-white/60">Engine Health</div>
              <div className="mt-2 text-lg font-black text-cyan-100">
                {telemetry?.vehicle?.engineHealthScore ?? 0}/100
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="text-xs text-white/60">Active Codes</div>
              <div className="mt-2 text-sm font-black text-cyan-100 break-words">
                {Array.isArray(telemetry?.vehicle?.dtcCodes) && telemetry.vehicle.dtcCodes.length > 0
                  ? telemetry.vehicle.dtcCodes.slice(0, 3).join(", ")
                  : "No active DTC"}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-8 rounded-3xl border border-white/10 bg-white/[0.04] shadow-[0_18px_55px_rgba(0,0,0,.40)] overflow-hidden">
          <div className="border-b border-white/10 bg-gradient-to-b from-white/[0.06] to-transparent p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-base font-black text-white/95">Vehicle Feed</div>
                <div className="mt-0.5 text-sm text-white/60">
                  Recent speed, RPM, coolant temperature and battery voltage.
                </div>
              </div>

              <div className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs text-white/70">
                Last {latestRows.length}
              </div>
            </div>
          </div>

          <div className="m-5 mt-0 overflow-hidden rounded-2xl border border-white/10 bg-black/20">
            <div className="grid grid-cols-5 gap-0 border-b border-white/10 bg-white/[0.03] px-4 py-3 text-xs font-bold text-white/70">
              <div>Time</div>
              <div>Speed</div>
              <div>RPM</div>
              <div>Coolant</div>
              <div>Battery</div>
            </div>

            <div className="max-h-[320px] overflow-auto">
              {latestRows.map((row, i) => {
                const rv = row?.vehicle || {};
                const rs = asNumber(rv?.speedKph);
                const rr = asNumber(rv?.rpm);
                const rc = asNumber(rv?.coolantTempC);
                const rb = asNumber(rv?.batteryVoltage);

                return (
                  <div
                    key={`${row?._id || row?.ts || i}-${i}`}
                    className="grid grid-cols-5 gap-0 border-b border-white/5 px-4 py-3 text-sm transition hover:bg-white/[0.03]"
                  >
                    <div className="text-xs text-white/70">
                      {new Date(Number(row?.ts || Date.now()) * 1000).toLocaleString()}
                    </div>
                    <div className="font-black">{rs !== null ? `${rs.toFixed(0)} km/h` : "—"}</div>
                    <div className="font-black">{rr !== null ? rr.toFixed(0) : "—"}</div>
                    <div className="font-black">{rc !== null ? `${rc.toFixed(1)} °C` : "—"}</div>
                    <div className="font-black">{rb !== null ? `${rb.toFixed(1)} V` : "—"}</div>
                  </div>
                );
              })}

              {latestRows.length === 0 ? (
                <div className="p-4 text-sm text-white/55">
                  No vehicle telemetry yet.
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}