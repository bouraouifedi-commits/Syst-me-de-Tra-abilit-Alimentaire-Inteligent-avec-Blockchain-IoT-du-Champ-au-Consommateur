import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

function GhostMaterial({ opacity = 0.18, emissiveIntensity = 1 }) {
  return (
    <meshPhysicalMaterial
      color="#9be7ff"
      transparent
      opacity={opacity}
      roughness={0.08}
      metalness={0.65}
      emissive="#38d9ff"
      emissiveIntensity={emissiveIntensity}
      wireframe
    />
  );
}

function GlassMaterial({ opacity = 0.12 }) {
  return (
    <meshPhysicalMaterial
      color="#d8fbff"
      transparent
      opacity={opacity}
      roughness={0.02}
      metalness={0.2}
      emissive="#7de7ff"
      emissiveIntensity={0.35}
    />
  );
}

function buildSideProfileShape() {
  const s = new THREE.Shape();

  s.moveTo(-2.25, -0.15);
  s.lineTo(-1.95, 0.18);
  s.quadraticCurveTo(-1.3, 0.78, -0.4, 0.92);
  s.quadraticCurveTo(0.55, 1.02, 1.15, 0.86);
  s.quadraticCurveTo(1.72, 0.72, 2.08, 0.28);
  s.lineTo(2.28, -0.12);
  s.lineTo(1.68, -0.12);
  s.quadraticCurveTo(1.45, -0.05, 1.3, -0.02);
  s.lineTo(-1.25, -0.02);
  s.quadraticCurveTo(-1.45, -0.06, -1.7, -0.12);
  s.closePath();

  return s;
}

function buildCabinShape() {
  const s = new THREE.Shape();

  s.moveTo(-0.92, 0.05);
  s.lineTo(-0.48, 0.58);
  s.quadraticCurveTo(0.02, 0.85, 0.62, 0.78);
  s.lineTo(0.95, 0.38);
  s.quadraticCurveTo(0.68, 0.08, 0.15, 0.02);
  s.lineTo(-0.7, 0.02);
  s.closePath();

  return s;
}

function Wheel({ x, z }) {
  return (
    <group position={[x, -0.15, z]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.38, 0.11, 18, 48]} />
        <meshPhysicalMaterial
          color="#7de7ff"
          wireframe
          transparent
          opacity={0.4}
          emissive="#3ddcff"
          emissiveIntensity={1.1}
        />
      </mesh>

      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.18, 0.03, 12, 32]} />
        <meshBasicMaterial color="#c9fbff" transparent opacity={0.9} />
      </mesh>
    </group>
  );
}

export default function VehicleGhost() {
  const groupRef = useRef();

  const sideShape = useMemo(() => buildSideProfileShape(), []);
  const cabinShape = useMemo(() => buildCabinShape(), []);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    groupRef.current.rotation.y += delta * 0.16;
  });

  return (
    <group ref={groupRef} position={[0, -0.65, 0]} scale={1.18}>
      {/* platform glow */}
      <mesh position={[0, -0.42, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.15, 3.25, 64]} />
        <meshBasicMaterial color="#7dd3fc" transparent opacity={0.22} />
      </mesh>

      <mesh position={[0, -0.405, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.65, 2.72, 64]} />
        <meshBasicMaterial color="#86efac" transparent opacity={0.82} />
      </mesh>

      <mesh position={[0, -0.39, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.32, 48]} />
        <meshBasicMaterial color="#7dd3fc" transparent opacity={0.55} />
      </mesh>

      {/* car body volume */}
      <mesh position={[0, 0.25, 0]}>
        <boxGeometry args={[3.95, 0.62, 1.7]} />
        <meshPhysicalMaterial
          color="#7de7ff"
          transparent
          opacity={0.08}
          roughness={0.08}
          metalness={0.5}
          emissive="#38d9ff"
          emissiveIntensity={0.5}
        />
      </mesh>

      {/* left side profile */}
      <mesh position={[0, 0.22, 0.87]}>
        <extrudeGeometry
          args={[
            sideShape,
            {
              depth: 0.03,
              bevelEnabled: false,
            },
          ]}
        />
        <GhostMaterial opacity={0.24} emissiveIntensity={1.15} />
      </mesh>

      {/* right side profile */}
      <mesh position={[0, 0.22, -0.9]} rotation={[0, Math.PI, 0]}>
        <extrudeGeometry
          args={[
            sideShape,
            {
              depth: 0.03,
              bevelEnabled: false,
            },
          ]}
        />
        <GhostMaterial opacity={0.24} emissiveIntensity={1.15} />
      </mesh>

      {/* roof / cabin volume */}
      <mesh position={[0.05, 0.78, 0]}>
        <boxGeometry args={[1.95, 0.52, 1.35]} />
        <meshPhysicalMaterial
          color="#9fe8ff"
          transparent
          opacity={0.08}
          emissive="#50e3ff"
          emissiveIntensity={0.45}
          roughness={0.06}
          metalness={0.35}
        />
      </mesh>

      {/* left cabin outline */}
      <mesh position={[-0.15, 0.66, 0.71]}>
        <extrudeGeometry
          args={[
            cabinShape,
            {
              depth: 0.02,
              bevelEnabled: false,
            },
          ]}
        />
        <GhostMaterial opacity={0.25} emissiveIntensity={1.05} />
      </mesh>

      {/* right cabin outline */}
      <mesh position={[0.15, 0.66, -0.73]} rotation={[0, Math.PI, 0]}>
        <extrudeGeometry
          args={[
            cabinShape,
            {
              depth: 0.02,
              bevelEnabled: false,
            },
          ]}
        />
        <GhostMaterial opacity={0.25} emissiveIntensity={1.05} />
      </mesh>

      {/* windshield */}
      <mesh position={[0.48, 0.8, 0]} rotation={[0, 0, -0.48]}>
        <boxGeometry args={[0.06, 0.72, 1.22]} />
        <GlassMaterial opacity={0.14} />
      </mesh>

      {/* rear glass */}
      <mesh position={[-0.62, 0.76, 0]} rotation={[0, 0, 0.36]}>
        <boxGeometry args={[0.06, 0.54, 1.12]} />
        <GlassMaterial opacity={0.13} />
      </mesh>

      {/* roof line */}
      <mesh position={[-0.02, 1.02, 0]}>
        <boxGeometry args={[1.12, 0.04, 1.12]} />
        <meshBasicMaterial color="#baf7ff" transparent opacity={0.5} />
      </mesh>

      {/* front grille line */}
      <mesh position={[1.78, 0.2, 0]}>
        <boxGeometry args={[0.05, 0.22, 1.15]} />
        <meshBasicMaterial color="#7de7ff" transparent opacity={0.55} />
      </mesh>

      {/* rear line */}
      <mesh position={[-1.78, 0.22, 0]}>
        <boxGeometry args={[0.05, 0.2, 1.05]} />
        <meshBasicMaterial color="#7de7ff" transparent opacity={0.45} />
      </mesh>

      {/* front bumper lower */}
      <mesh position={[1.65, 0.02, 0]}>
        <boxGeometry args={[0.2, 0.12, 1.18]} />
        <meshBasicMaterial color="#59d9ff" transparent opacity={0.35} />
      </mesh>

      {/* visible front left door */}
      <mesh position={[0.15, 0.36, 0.89]}>
        <boxGeometry args={[0.72, 0.42, 0.03]} />
        <meshPhysicalMaterial
          color="#9cefff"
          transparent
          opacity={0.2}
          emissive="#40dcff"
          emissiveIntensity={0.95}
          wireframe
        />
      </mesh>

      {/* visible rear left door */}
      <mesh position={[-0.58, 0.35, 0.89]}>
        <boxGeometry args={[0.68, 0.38, 0.03]} />
        <meshPhysicalMaterial
          color="#9cefff"
          transparent
          opacity={0.16}
          emissive="#40dcff"
          emissiveIntensity={0.8}
          wireframe
        />
      </mesh>

      {/* door separator */}
      <mesh position={[-0.2, 0.4, 0.905]}>
        <boxGeometry args={[0.015, 0.5, 0.015]} />
        <meshBasicMaterial color="#c7fbff" transparent opacity={0.7} />
      </mesh>

      {/* wheels */}
      <Wheel x={1.25} z={0.86} />
      <Wheel x={1.25} z={-0.86} />
      <Wheel x={-1.28} z={0.86} />
      <Wheel x={-1.28} z={-0.86} />
    </group>
  );
}