import { Center, useGLTF } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";

function smooth(current, target, alpha = 0.08) {
  return current + (target - current) * alpha;
}

export default function VehicleModelDynamic({
  modelPath,
  doorStates,
  windowStates,
  onReady,
}) {
  const { scene } = useGLTF(modelPath);
  const model = useMemo(() => scene.clone(true), [scene]);

  const partsRef = useRef({
    doorFL: null,
    doorFR: null,
    doorRL: null,
    doorRR: null,
    windowFL: null,
    windowFR: null,
    windowRL: null,
    windowRR: null,
  });

  useEffect(() => {
    const parts = {
      doorFL: null,
      doorFR: null,
      doorRL: null,
      doorRR: null,
      windowFL: null,
      windowFR: null,
      windowRL: null,
      windowRR: null,
    };

    model.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (obj.material) obj.material.envMapIntensity = 1.15;
      }

      const n = String(obj.name || "").toUpperCase();

      if (["DOOR_FL", "DOORFL", "FRONTLEFTDOOR"].includes(n)) parts.doorFL = obj;
      if (["DOOR_FR", "DOORFR", "FRONTRIGHTDOOR"].includes(n)) parts.doorFR = obj;
      if (["DOOR_RL", "DOORRL", "REARLEFTDOOR"].includes(n)) parts.doorRL = obj;
      if (["DOOR_RR", "DOORRR", "REARRIGHTDOOR"].includes(n)) parts.doorRR = obj;

      if (["WINDOW_FL", "WINDOWFL"].includes(n)) parts.windowFL = obj;
      if (["WINDOW_FR", "WINDOWFR"].includes(n)) parts.windowFR = obj;
      if (["WINDOW_RL", "WINDOWRL"].includes(n)) parts.windowRL = obj;
      if (["WINDOW_RR", "WINDOWRR"].includes(n)) parts.windowRR = obj;
    });

    partsRef.current = parts;
    onReady?.();
  }, [model, onReady]);

  useFrame(() => {
    const p = partsRef.current;

    if (p.doorFL) p.doorFL.rotation.y = smooth(p.doorFL.rotation.y, doorStates?.fl ? 0.95 : 0);
    if (p.doorFR) p.doorFR.rotation.y = smooth(p.doorFR.rotation.y, doorStates?.fr ? -0.95 : 0);
    if (p.doorRL) p.doorRL.rotation.y = smooth(p.doorRL.rotation.y, doorStates?.rl ? 0.82 : 0);
    if (p.doorRR) p.doorRR.rotation.y = smooth(p.doorRR.rotation.y, doorStates?.rr ? -0.82 : 0);

    if (p.windowFL) p.windowFL.position.y = smooth(p.windowFL.position.y, doorStates?.fl ? -0.18 : 0);
    if (p.windowFR) p.windowFR.position.y = smooth(p.windowFR.position.y, doorStates?.fr ? -0.18 : 0);
    if (p.windowRL) p.windowRL.position.y = smooth(p.windowRL.position.y, windowStates?.rl ? -0.18 : 0);
    if (p.windowRR) p.windowRR.position.y = smooth(p.windowRR.position.y, windowStates?.rr ? -0.18 : 0);
  });

    return (
    <Center>
        <primitive
        object={model}
        scale={0.72}
        position={[0, -0.52, 0]}
        rotation={[0, -Math.PI / 3.15, 0]}
        />
    </Center>
    );
}