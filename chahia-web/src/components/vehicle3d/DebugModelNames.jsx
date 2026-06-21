import { useEffect } from "react";
import { useGLTF } from "@react-three/drei";

export default function DebugModelNames({ modelPath = "/car.glb" }) {
  const { scene } = useGLTF(modelPath);

  useEffect(() => {
    console.log("=== MODEL MESH NAMES ===");
    scene.traverse((obj) => {
      if (obj.isMesh) {
        console.log(obj.name);
      }
    });
  }, [scene]);

  return null;
}