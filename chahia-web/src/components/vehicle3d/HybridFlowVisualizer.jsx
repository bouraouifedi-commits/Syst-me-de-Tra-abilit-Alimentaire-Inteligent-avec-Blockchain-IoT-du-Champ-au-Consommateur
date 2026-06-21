import { useRef } from "react";
import { useFrame } from "@react-three/fiber";

function PulseDots({ points, color, reverse = false, speed = 1 }) {
  const ref = useRef();

  useFrame((state) => {
    if (!ref.current) return;
    const t = state.clock.getElapsedTime() * speed;

    ref.current.children.forEach((child, i) => {
      const local = ((t + i * 0.15) % 1 + 1) % 1;
      const p = reverse ? 1 - local : local;

      const a = points[0];
      const b = points[1];

      child.position.set(
        a[0] + (b[0] - a[0]) * p,
        a[1] + (b[1] - a[1]) * p,
        a[2] + (b[2] - a[2]) * p
      );
    });
  });

  return (
    <group ref={ref}>
      {Array.from({ length: 6 }).map((_, i) => (
        <mesh key={i}>
          <sphereGeometry args={[0.04, 14, 14]} />
          <meshBasicMaterial color={color} transparent opacity={0.9} />
        </mesh>
      ))}
    </group>
  );
}

function FlowLine({ start, end, color }) {
  return (
    <line>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          array={new Float32Array([...start, ...end])}
          count={2}
          itemSize={3}
        />
      </bufferGeometry>
      <lineBasicMaterial color={color} transparent opacity={0.45} />
    </line>
  );
}

export default function HybridFlowVisualizer({
  isElectric,
  isThermal,
  isCharging,
}) {
  const battery = [0, -1.05, 0];
  const engine = [0, -0.35, 0];
  const frontWheel = [1.35, -1.1, 0.78];
  const rearWheel = [-1.35, -1.1, 0.78];

  if (isCharging) {
    return (
      <group>
        <FlowLine start={frontWheel} end={battery} color="#22c55e" />
        <FlowLine start={rearWheel} end={battery} color="#86efac" />
        <PulseDots points={[frontWheel, battery]} color="#22c55e" reverse speed={0.9} />
        <PulseDots points={[rearWheel, battery]} color="#86efac" reverse speed={0.8} />
      </group>
    );
  }

  if (isElectric) {
    return (
      <group>
        <FlowLine start={battery} end={frontWheel} color="#22d3ee" />
        <FlowLine start={battery} end={rearWheel} color="#34d399" />
        <PulseDots points={[battery, frontWheel]} color="#22d3ee" speed={1.0} />
        <PulseDots points={[battery, rearWheel]} color="#34d399" speed={0.9} />
      </group>
    );
  }

  if (isThermal) {
    return (
      <group>
        <FlowLine start={engine} end={frontWheel} color="#f97316" />
        <FlowLine start={engine} end={rearWheel} color="#ef4444" />
        <PulseDots points={[engine, frontWheel]} color="#f97316" speed={1.0} />
        <PulseDots points={[engine, rearWheel]} color="#ef4444" speed={0.9} />
      </group>
    );
  }

  return null;
}