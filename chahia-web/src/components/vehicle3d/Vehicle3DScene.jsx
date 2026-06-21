import { useMemo, useRef } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, ContactShadows } from "@react-three/drei";
import { EffectComposer, Bloom, Vignette } from "@react-three/postprocessing";
import {
  Activity,
  BatteryCharging,
  Gauge,
  Thermometer,
  Wifi,
  DoorOpen,
  Zap,
  Battery,
  RotateCcw,
  Flame,
} from "lucide-react";
import VehicleModel from "./VehicleModel";
import HybridFlowVisualizer from "./HybridFlowVisualizer";

function buildSafeVehicleData(telemetry, previousSpeed = 0) {
  const v = telemetry?.vehicle || {};

  const speedKph = Number.isFinite(Number(v?.speedKph)) ? Number(v.speedKph) : 0;
  const rpm = Number.isFinite(Number(v?.rpm)) ? Number(v.rpm) : 0;
  const coolantTempC = Number.isFinite(Number(v?.coolantTempC))
    ? Number(v.coolantTempC)
    : 0;
  const batteryVoltage = Number.isFinite(Number(v?.batteryVoltage))
    ? Number(v.batteryVoltage)
    : null;
  const fuelLevelPct = Number.isFinite(Number(v?.fuelLevelPct))
    ? Number(v.fuelLevelPct)
    : null;
  const engineHealthScore = Number.isFinite(Number(v?.engineHealthScore))
    ? Number(v.engineHealthScore)
    : 0;
  const rearLeftTyrePressureBar = Number.isFinite(Number(v?.rearLeftTyrePressureBar))
    ? Number(v.rearLeftTyrePressureBar)
    : 2.3;

  const doorOpen =
    v?.doors?.fr === true ||
    v?.frontPassengerDoorOpen === true ||
    v?.doors?.fl === true ||
    v?.frontLeftDoorOpen === true;

  const explicitElectricPowerKw = Number.isFinite(Number(v?.electricPowerKw))
    ? Number(v.electricPowerKw)
    : null;

  const explicitRegenPowerKw = Number.isFinite(Number(v?.regenPowerKw))
    ? Number(v.regenPowerKw)
    : null;

  const hybridBatteryPct = Number.isFinite(Number(v?.hybridBatteryPct))
    ? Number(v.hybridBatteryPct)
    : null;

  const isElectric = rpm === 0 && speedKph > 0;
  const isThermal = rpm > 0;
  const isCharging =
    explicitRegenPowerKw !== null
      ? explicitRegenPowerKw > 0
      : previousSpeed > speedKph && speedKph > 5 && rpm === 0;

  const electricPowerKw =
    explicitElectricPowerKw !== null
      ? explicitElectricPowerKw
      : isElectric
        ? Math.min(120, Math.max(8, speedKph * 0.9))
        : 0;

  const regenPowerKw =
    explicitRegenPowerKw !== null
      ? explicitRegenPowerKw
      : isCharging
        ? Math.min(60, Math.max(5, (previousSpeed - speedKph) * 4))
        : 0;

  const driveMode = isCharging
    ? "REGEN"
    : isElectric
      ? "EV"
      : isThermal
        ? "THERMAL"
        : "IDLE";

  return {
    vin: telemetry?.vin || v?.vin || "NOT DETECTED",
    obdConnected: v?.obdConnected === true,
    speedKph,
    rpm,
    coolantTempC,
    batteryVoltage,
    fuelLevelPct,
    engineHealthScore,
    rearLeftTyrePressureBar,
    doorOpen,
    hybridBatteryPct,
    electricPowerKw,
    regenPowerKw,
    isElectric,
    isThermal,
    isCharging,
    driveMode,
  };
}

function MetricCard({ title, value, sub, danger = false, tone = "cyan" }) {
  const toneClass =
    tone === "green"
      ? "border-emerald-300/20 bg-emerald-500/10"
      : tone === "orange"
        ? "border-orange-300/20 bg-orange-500/10"
        : tone === "red"
          ? "border-rose-400/25 bg-rose-500/10"
          : "border-cyan-300/20 bg-slate-950/35";

  return (
    <div
      className={[
        "rounded-2xl border px-4 py-3 backdrop-blur-xl",
        danger ? "border-rose-400/25 bg-rose-500/10" : toneClass,
      ].join(" ")}
    >
      <div className="text-[10px] uppercase tracking-[0.16em] text-white/45">
        {title}
      </div>
      <div className={["mt-1 text-base font-bold", danger ? "text-rose-200" : "text-cyan-100"].join(" ")}>
        {value}
      </div>
      {sub ? <div className="mt-1 text-[11px] text-white/55">{sub}</div> : null}
    </div>
  );
}

function SmallGauge({ label, value, unit, max = 100, colorMode = "cyan" }) {
  const safeValue = Number.isFinite(Number(value)) ? Number(value) : 0;
  const pct = Math.max(0, Math.min(100, (safeValue / max) * 100));
  const deg = (pct / 100) * 270;

  const gradient =
    colorMode === "green"
      ? `conic-gradient(from 225deg, rgba(134,239,172,.95) 0deg, rgba(16,185,129,.95) ${deg}deg, rgba(255,255,255,.08) ${deg}deg 270deg, transparent 270deg 360deg)`
      : colorMode === "orange"
        ? `conic-gradient(from 225deg, rgba(251,191,36,.95) 0deg, rgba(249,115,22,.95) ${deg}deg, rgba(255,255,255,.08) ${deg}deg 270deg, transparent 270deg 360deg)`
        : `conic-gradient(from 225deg, rgba(110,231,183,.95) 0deg, rgba(34,211,238,.95) ${deg}deg, rgba(255,255,255,.08) ${deg}deg 270deg, transparent 270deg 360deg)`;

  return (
    <div className="rounded-2xl border border-cyan-300/20 bg-slate-950/35 p-3 backdrop-blur-xl">
      <div className="text-[10px] uppercase tracking-[0.16em] text-white/45">
        {label}
      </div>

      <div className="relative mx-auto mt-2 h-24 w-24">
        <div
          className="absolute inset-0 rounded-full"
          style={{ background: gradient }}
        />
        <div className="absolute inset-[9px] rounded-full border border-white/10 bg-[#0b1220]" />
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center text-center">
          <div className="text-xl font-black text-white">{Math.round(safeValue)}</div>
          <div className="text-[10px] text-white/55">{unit}</div>
        </div>
      </div>
    </div>
  );
}

function StagePlatform({ mode = "IDLE" }) {
  const outerColor =
    mode === "REGEN"
      ? "#22c55e"
      : mode === "EV"
        ? "#22d3ee"
        : mode === "THERMAL"
          ? "#f97316"
          : "#22d3ee";

  const innerColor =
    mode === "REGEN"
      ? "#86efac"
      : mode === "EV"
        ? "#34d399"
        : mode === "THERMAL"
          ? "#ef4444"
          : "#86efac";

  return (
    <group>
      <mesh position={[0, -1.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.8, 2.4, 64]} />
        <meshBasicMaterial color={outerColor} transparent opacity={0.9} />
      </mesh>

      <mesh position={[0, -1.49, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.6, 1.5, 64]} />
        <meshBasicMaterial color={innerColor} transparent opacity={0.4} />
      </mesh>
    </group>
  );
}

export default function Vehicle3DScene({ telemetry, loading = false }) {
  const previousSpeedRef = useRef(0);

  const safeData = useMemo(() => {
    return buildSafeVehicleData(telemetry, previousSpeedRef.current);
  }, [telemetry]);

  previousSpeedRef.current = safeData.speedKph;

  const toneMode = safeData.isCharging
    ? "green"
    : safeData.isElectric
      ? "cyan"
      : safeData.isThermal
        ? "orange"
        : "cyan";

  const modeLabel = safeData.isCharging
    ? "ENERGY RECOVERY"
    : safeData.isElectric
      ? "EV MODE"
      : safeData.isThermal
        ? "THERMAL / HYBRID"
        : "STANDBY";

  return (
    <div className="relative overflow-hidden rounded-[28px] border border-white/10 bg-[radial-gradient(circle_at_20%_0%,rgba(59,130,246,.14),transparent_30%),radial-gradient(circle_at_80%_0%,rgba(16,185,129,.08),transparent_26%),linear-gradient(180deg,#081122_0%,#0a1221_55%,#07101c_100%)] shadow-[0_24px_60px_rgba(0,0,0,.38)]">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute left-[-8%] top-[-18%] h-[240px] w-[240px] rounded-full bg-cyan-400/10 blur-[110px]" />
        <div className="absolute right-[-8%] top-[12%] h-[220px] w-[220px] rounded-full bg-emerald-400/10 blur-[110px]" />
      </div>

      <div className="relative z-10 p-5">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-xl font-black tracking-tight text-white md:text-2xl">
              SMART VEHICLE TRACABILITY
            </h2>
            <p className="mt-1 text-sm text-white/60">
              Dynamic vehicle telemetry CHAHIA.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-400/10 px-3 py-2 text-[11px] font-semibold text-cyan-100">
              <Wifi className="h-3.5 w-3.5" />
              OBD {safeData.obdConnected ? "ACTIVE" : "WAITING"}
            </span>

            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-[11px] font-semibold text-white/75">
              <Activity className="h-3.5 w-3.5" />
              {loading ? "SYNCING..." : "LIVE"}
            </span>

            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-[11px] font-semibold text-white/75">
              {safeData.isCharging ? (
                <RotateCcw className="h-3.5 w-3.5" />
              ) : safeData.isElectric ? (
                <Zap className="h-3.5 w-3.5" />
              ) : (
                <Flame className="h-3.5 w-3.5" />
              )}
              {modeLabel}
            </span>
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-[220px_minmax(0,1fr)_220px]">
          <div className="grid gap-3 self-start">
            <MetricCard
              title="Vehicle"
              value={safeData.obdConnected ? "CONNECTED" : "WAITING"}
              sub={`VIN: ${safeData.vin}`}
              danger={!safeData.obdConnected}
              tone={toneMode}
            />
            <MetricCard
              title="Door Event"
              value={safeData.doorOpen ? "OPEN" : "CLOSED"}
              sub="Front passenger / front left"
              danger={safeData.doorOpen}
              tone={toneMode}
            />
            <MetricCard
              title="Rear Left Tyre"
              value={`${safeData.rearLeftTyrePressureBar.toFixed(1)} bar`}
              sub="Pressure"
              tone={toneMode}
            />
            <MetricCard
              title="Drive Mode"
              value={modeLabel}
              sub="Detected from live telemetry"
              tone={toneMode}
            />
          </div>

          <div className="relative h-[420px] overflow-hidden rounded-[26px] border border-white/10 bg-white/[0.03]">
            <Canvas camera={{ position: [0, 1.7, 8.8], fov: 28 }}>
              <color attach="background" args={["#081122"]} />

              <ambientLight intensity={0.55} />
              <directionalLight position={[8, 10, 6]} intensity={2.4} color="#f0fbff" />
              <pointLight position={[-4, 3, 4]} intensity={1.2} color="#22d3ee" />
              <pointLight position={[4, 3, -4]} intensity={1.0} color="#86efac" />
              <spotLight
                position={[0, 8, 1]}
                angle={0.34}
                penumbra={1}
                intensity={2.0}
                color="#dffaff"
              />

              <StagePlatform mode={safeData.driveMode} />
              <VehicleModel />
              <HybridFlowVisualizer
                isElectric={safeData.isElectric}
                isThermal={safeData.isThermal}
                isCharging={safeData.isCharging}
              />

              <ContactShadows
                position={[0, -1.5, 0]}
                opacity={0.26}
                scale={8.2}
                blur={2.1}
                far={2}
              />

              <OrbitControls
                enablePan={false}
                minDistance={6.5}
                maxDistance={10}
                autoRotate
                autoRotateSpeed={0.38}
              />

              <EffectComposer>
                <Bloom intensity={0.78} luminanceThreshold={0.18} luminanceSmoothing={0.9} />
                <Vignette eskil={false} offset={0.08} darkness={0.58} />
              </EffectComposer>
            </Canvas>

            <div className="pointer-events-none absolute left-3 top-3 rounded-2xl border border-cyan-300/20 bg-slate-950/30 px-3 py-2 backdrop-blur-xl">
              <div className="text-[10px] uppercase tracking-[0.16em] text-white/45">
                Unit
              </div>
              <div className="mt-1 text-sm font-bold text-cyan-100">
                {safeData.obdConnected ? "CONNECTED UNIT" : "STANDBY UNIT"}
              </div>
            </div>

            <div className="pointer-events-none absolute right-3 top-3 rounded-2xl border border-cyan-300/20 bg-slate-950/30 px-3 py-2 backdrop-blur-xl">
              <div className="text-[10px] uppercase tracking-[0.16em] text-white/45">
                Status
              </div>
              <div className={["mt-1 text-sm font-bold", safeData.doorOpen ? "text-rose-200" : "text-cyan-100"].join(" ")}>
                {safeData.doorOpen ? "DOOR OPEN" : modeLabel}
              </div>
            </div>
          </div>

          <div className="grid gap-3 self-start">
            <SmallGauge
              label={safeData.isElectric || safeData.isCharging ? "Electric Power" : "Speed"}
              value={safeData.isElectric || safeData.isCharging ? (safeData.isCharging ? safeData.regenPowerKw : safeData.electricPowerKw) : safeData.speedKph}
              unit={safeData.isElectric || safeData.isCharging ? "kW" : "km/h"}
              max={safeData.isElectric || safeData.isCharging ? 120 : 220}
              colorMode={toneMode}
            />

            <SmallGauge
              label="RPM"
              value={safeData.rpm}
              unit="rpm"
              max={8000}
              colorMode={safeData.isThermal ? "orange" : toneMode}
            />

            <SmallGauge
              label="Coolant"
              value={safeData.coolantTempC}
              unit="°C"
              max={140}
              colorMode={safeData.isThermal ? "orange" : toneMode}
            />

            <div className="rounded-2xl border border-cyan-300/20 bg-slate-950/35 p-3 backdrop-blur-xl">
              <div className="mb-2 text-[10px] uppercase tracking-[0.16em] text-white/45">
                Live Status
              </div>

              <div className="grid gap-2">
                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                  <div className="flex items-center gap-2 text-xs text-white/75">
                    <BatteryCharging className="h-3.5 w-3.5" />
                    Battery
                  </div>
                  <div className="text-sm font-black text-cyan-100">
                    {safeData.batteryVoltage !== null ? `${safeData.batteryVoltage.toFixed(1)}V` : "N/A"}
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                  <div className="flex items-center gap-2 text-xs text-white/75">
                    {safeData.isElectric ? <Battery className="h-3.5 w-3.5" /> : <Gauge className="h-3.5 w-3.5" />}
                    {safeData.isElectric ? "Hybrid Battery" : "Fuel"}
                  </div>
                  <div className="text-sm font-black text-cyan-100">
                    {safeData.isElectric
                      ? safeData.hybridBatteryPct !== null
                        ? `${Math.round(safeData.hybridBatteryPct)}%`
                        : "N/A"
                      : safeData.fuelLevelPct !== null
                        ? `${Math.round(safeData.fuelLevelPct)}%`
                        : "N/A"}
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                  <div className="flex items-center gap-2 text-xs text-white/75">
                    <Thermometer className="h-3.5 w-3.5" />
                    Health
                  </div>
                  <div className="text-sm font-black text-cyan-100">
                    {safeData.engineHealthScore}/100
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                  <div className="flex items-center gap-2 text-xs text-white/75">
                    <DoorOpen className="h-3.5 w-3.5" />
                    Door
                  </div>
                  <div className={["text-sm font-black", safeData.doorOpen ? "text-rose-200" : "text-cyan-100"].join(" ")}>
                    {safeData.doorOpen ? "OPEN" : "CLOSED"}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-4">
          <MetricCard title="OBD2" value={safeData.obdConnected ? "BRANCHÉ" : "EN ATTENTE"} tone={toneMode} />
          <MetricCard title="VIN" value={safeData.vin} tone={toneMode} />
          <MetricCard title="3D Model" value="Sedan Model" tone={toneMode} />
          <MetricCard title="Display" value={modeLabel} tone={toneMode} />
        </div>
      </div>
    </div>
  );
}