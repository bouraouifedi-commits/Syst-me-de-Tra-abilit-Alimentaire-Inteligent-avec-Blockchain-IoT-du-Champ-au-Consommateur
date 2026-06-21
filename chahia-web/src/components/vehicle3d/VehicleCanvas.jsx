import { memo, useEffect, useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import {
  OrbitControls,
  ContactShadows,
  Preload,
  BakeShadows,
} from "@react-three/drei";
import { EffectComposer, Bloom, Vignette } from "@react-three/postprocessing";
import VehicleModelDynamic from "./VehicleModelDynamic";
import HybridFlowVisualizer from "./HybridFlowVisualizer";
import { resolveVehicleModelPath } from "./resolveVehicleModel";

function StagePlatform({ mode }) {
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
      <mesh position={[0, -1.25, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.8, 2.4, 64]} />
        <meshBasicMaterial color={outerColor} transparent opacity={0.85} />
      </mesh>

      <mesh position={[0, -1.24, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.6, 1.5, 64]} />
        <meshBasicMaterial color={innerColor} transparent opacity={0.38} />
      </mesh>
    </group>
  );
}

function VehicleCanvasInner({ safeData }) {
  const [ready, setReady] = useState(false);

  const modelPath = useMemo(() => {
    return resolveVehicleModelPath({
      vin: safeData.vin,
      brand: safeData.brand,
      model: safeData.model,
    });
  }, [safeData.vin, safeData.brand, safeData.model]);

  useEffect(() => {
    setReady(false);
  }, [modelPath]);

  return (
    <div className="relative h-[280px] md:h-[320px] xl:h-[340px] w-full overflow-hidden rounded-[24px] border border-white/10 bg-white/[0.03]">
     <Canvas
        frameloop="demand"
        dpr={[1, 1.5]}
        camera={{ position: [0, 1.45, 6.8], fov: 24 }}
        shadows
     >
        <color attach="background" args={["#081122"]} />

        <ambientLight intensity={0.55} />
        <directionalLight position={[8, 10, 6]} intensity={2.2} color="#f0fbff" castShadow />
        <pointLight position={[-4, 3, 4]} intensity={1.0} color="#22d3ee" />
        <pointLight position={[4, 3, -4]} intensity={0.9} color="#86efac" />
        <spotLight position={[0, 8, 1]} angle={0.34} penumbra={1} intensity={1.8} color="#dffaff" />

        <BakeShadows />

        <StagePlatform mode={safeData.driveMode} />

        <VehicleModelDynamic
          modelPath={modelPath}
          doorStates={safeData.doors}
          windowStates={safeData.windows}
          onReady={() => setReady(true)}
        />

        <HybridFlowVisualizer
            isElectric={safeData.hybrid.isElectric}
            isThermal={safeData.hybrid.isThermal}
            isCharging={safeData.hybrid.isCharging}
        />

        <ContactShadows position={[0, -1.5, 0]} opacity={0.22} scale={8} blur={2} far={2} />

        <OrbitControls
            enablePan={false}
            minDistance={5.8}
            maxDistance={7.2}
            autoRotate
            autoRotateSpeed={0.28}
        />

        <EffectComposer>
          <Bloom intensity={0.72} luminanceThreshold={0.18} luminanceSmoothing={0.9} />
          <Vignette eskil={false} offset={0.08} darkness={0.56} />
        </EffectComposer>

        <Preload all />
      </Canvas>

      {!ready ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-white/55">
          Loading vehicle model...
        </div>
      ) : null}
    </div>
  );
}

const VehicleCanvas = memo(VehicleCanvasInner);
export default VehicleCanvas;