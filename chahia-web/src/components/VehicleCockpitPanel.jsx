import { useMemo, useRef } from "react";
import {
  Activity,
  BatteryCharging,
  DoorOpen,
  Flame,
  Gauge,
  RotateCcw,
  Thermometer,
  Wifi,
  Zap,
} from "lucide-react";
import InteractiveVehicleCanvas from "./vehicle3d/InteractiveVehicleCanvas";

function toSafeNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function buildSafeVehicleData(telemetry, previousSpeed = 0) {
  const v = telemetry?.vehicle || {};

  const speedKph = toSafeNumber(v?.speedKph, 0);
  const rpm = toSafeNumber(v?.rpm, 0);
  const coolantTempC = toSafeNumber(v?.coolantTempC, 0);

  const batteryVoltageRaw = Number(v?.batteryVoltage);
  const batteryVoltage = Number.isFinite(batteryVoltageRaw) ? batteryVoltageRaw : null;

  const fuelLevelRaw = Number(v?.fuelLevelPct);
  const fuelLevelPct = Number.isFinite(fuelLevelRaw) ? fuelLevelRaw : null;

  const engineHealthScore = toSafeNumber(v?.engineHealthScore, 0);

  const isElectric = rpm === 0 && speedKph > 0;
  const isThermal = rpm > 0;
  const isCharging = previousSpeed > speedKph && speedKph > 5 && rpm === 0;

  return {
    vin: telemetry?.vin || v?.vin || "NOT DETECTED",
    brand: v?.brand || "",
    model: v?.model || "",
    year: v?.year || "",
    obdConnected: v?.obdConnected === true,

    speedKph,
    rpm,
    coolantTempC,
    batteryVoltage,
    fuelLevelPct,
    engineHealthScore,

    doors: {
      fl: v?.frontLeftDoorOpen === true || v?.doors?.fl === true,
      fr: v?.frontPassengerDoorOpen === true || v?.doors?.fr === true,
      rl: v?.rearLeftDoorOpen === true || v?.doors?.rl === true,
      rr: v?.rearRightDoorOpen === true || v?.doors?.rr === true,
    },

    hybrid: {
      isElectric,
      isThermal,
      isCharging,
    },
  };
}

function StatCard({ title, value, sub, icon }) {
  return (
    <div className="rounded-2xl border border-cyan-300/20 bg-slate-950/35 p-4 backdrop-blur-xl">
      <div className="flex items-center gap-2 text-xs text-white/60">
        {icon}
        <span>{title}</span>
      </div>

      <div className="mt-2 text-lg font-black text-cyan-100">
        {value}
      </div>

      {sub ? <div className="text-xs text-white/50">{sub}</div> : null}
    </div>
  );
}

export default function VehicleCockpitPanel({ telemetry, loading = false }) {
  const prevSpeedRef = useRef(0);

  const safeData = useMemo(() => {
    return buildSafeVehicleData(telemetry, prevSpeedRef.current);
  }, [telemetry]);

  prevSpeedRef.current = safeData.speedKph;

  const modeLabel = safeData.hybrid.isCharging
    ? "REGEN"
    : safeData.hybrid.isElectric
      ? "EV MODE"
      : safeData.hybrid.isThermal
        ? "THERMAL"
        : "IDLE";

  const anyDoorOpen =
    safeData.doors.fl ||
    safeData.doors.fr ||
    safeData.doors.rl ||
    safeData.doors.rr;

  return (
    <section className="rounded-3xl border border-white/10 bg-[#081122] p-5 shadow-[0_18px_55px_rgba(0,0,0,.35)]">
      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h2 className="text-xl font-black text-white">
            SMART VEHICLE
          </h2>
          <p className="text-sm text-white/50">
            Live telemetry cockpit
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-400/10 px-3 py-2 text-xs font-semibold text-cyan-200">
            <Wifi className="h-3.5 w-3.5" />
            {safeData.obdConnected ? "OBD ACTIVE" : "WAITING"}
          </span>

          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-white/70">
            {loading ? "SYNC..." : "LIVE"}
          </span>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[220px_minmax(0,1fr)_220px]">
        <div className="grid gap-3 self-start">
          <StatCard
            title="Mode"
            value={modeLabel}
            icon={
              safeData.hybrid.isElectric ? (
                <Zap className="h-4 w-4" />
              ) : safeData.hybrid.isCharging ? (
                <RotateCcw className="h-4 w-4" />
              ) : (
                <Flame className="h-4 w-4" />
              )
            }
          />

          <StatCard
            title="Door"
            value={anyDoorOpen ? "OPEN" : "CLOSED"}
            sub="Front / rear live state"
            icon={<DoorOpen className="h-4 w-4" />}
          />

          <StatCard
            title="Battery"
            value={safeData.batteryVoltage !== null ? `${safeData.batteryVoltage.toFixed(1)}V` : "N/A"}
            sub={
              safeData.fuelLevelPct !== null
                ? `Fuel ${Math.round(safeData.fuelLevelPct)}%`
                : undefined
            }
            icon={<BatteryCharging className="h-4 w-4" />}
          />
        </div>

        <InteractiveVehicleCanvas safeData={safeData} />

        <div className="grid gap-3 self-start">
          <StatCard
            title="Speed"
            value={`${Math.round(safeData.speedKph)} km/h`}
            icon={<Gauge className="h-4 w-4" />}
          />

          <StatCard
            title="RPM"
            value={Math.round(safeData.rpm)}
            icon={<Activity className="h-4 w-4" />}
          />

          <StatCard
            title="Temp"
            value={`${Math.round(safeData.coolantTempC)} °C`}
            icon={<Thermometer className="h-4 w-4" />}
          />
        </div>
      </div>
    </section>
  );
}