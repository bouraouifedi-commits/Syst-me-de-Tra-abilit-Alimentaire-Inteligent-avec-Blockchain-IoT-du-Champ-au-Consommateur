import { Center, useGLTF } from "@react-three/drei";
import { useMemo } from "react";

export default function VehicleModel({ modelPath = "/car.glb" }) {
  const { scene } = useGLTF(modelPath);
  const model = useMemo(() => scene.clone(true), [scene]);

  model.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;

      if (obj.material) {
        obj.material.envMapIntensity = 1.2;
      }
    }
  });

  return (
    <Center>
      <primitive
        object={model}
        scale={1.12}
        position={[0, -0.52, 0]}
        rotation={[0, -Math.PI / 3.4, 0]}
      />
    </Center>
  );
}