import { Canvas } from "@react-three/fiber";
import { ContactShadows, OrbitControls } from "@react-three/drei";
import InteractiveVehicleModel from "./InteractiveVehicleModel";

export default function InteractiveVehicleCanvas({ safeData = null }) {
  return (
    <div className="relative h-[300px] md:h-[320px] w-full overflow-hidden rounded-[24px] border border-white/10 bg-white/[0.03]">
      <Canvas
        frameloop="demand"
        dpr={[1, 1.25]}
        camera={{ position: [0, 1.15, 6.9], fov: 24 }}
        shadows
      >
        <color attach="background" args={["#081122"]} />

        <ambientLight intensity={0.7} />

        <directionalLight
          position={[6, 8, 5]}
          intensity={1.6}
          color="#eef8ff"
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />

        <pointLight position={[-3, 2.5, 4]} intensity={0.55} color="#22d3ee" />
        <pointLight position={[3, 2.5, -3]} intensity={0.4} color="#86efac" />

        <mesh position={[0, -1.24, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.7, 2.35, 64]} />
          <meshBasicMaterial color="#22d3ee" transparent opacity={0.8} />
        </mesh>

        <mesh position={[0, -1.23, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.55, 1.45, 64]} />
          <meshBasicMaterial color="#86efac" transparent opacity={0.28} />
        </mesh>

        <InteractiveVehicleModel
          modelPath="/car.glb"
          scale={0.72}
          position={[0, -0.48, 0]}
          rotation={[0, -Math.PI / 3.15, 0]}
        />

        <ContactShadows
          position={[0, -1.24, 0]}
          opacity={0.2}
          scale={7}
          blur={1.8}
          far={2}
        />

        <OrbitControls
          enablePan={false}
          enableZoom={true}
          enableRotate={true}
          autoRotate={false}
          minDistance={5.9}
          maxDistance={7.4}
        />
      </Canvas>
    </div>
  );
}