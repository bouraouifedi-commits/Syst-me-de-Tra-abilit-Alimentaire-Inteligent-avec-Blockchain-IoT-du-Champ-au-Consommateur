import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useGLTF, useAnimations } from "@react-three/drei";
import * as THREE from "three";

function normalizeName(value) {
  return String(value || "").trim().toUpperCase();
}

function findBestDoorAnimationName(actionNames = []) {
  const normalized = actionNames.map((name) => ({
    original: name,
    upper: normalizeName(name),
  }));

  const priorities = [
    ["DOOR", "LEFT"],
    ["LEFT", "DOOR"],
    ["DOOR", "L"],
    ["FRONT", "LEFT", "DOOR"],
    ["LEFT", "FRONT", "DOOR"],
    ["DOOR", "RIGHT"],
    ["RIGHT", "DOOR"],
    ["DOOR", "R"],
    ["DOOR"],
  ];

  for (const tokens of priorities) {
    const found = normalized.find((item) =>
      tokens.every((token) => item.upper.includes(token))
    );
    if (found) return found.original;
  }

  return actionNames[0] || null;
}

export default function InteractiveVehicleModel({
  modelPath = "/car.glb",
  scale = 1,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
}) {
  const rootRef = useRef(null);
  const { scene, animations } = useGLTF(modelPath);

  const clonedScene = useMemo(() => {
    const clone = scene.clone(true);

    clone.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;

        if (obj.material) {
          obj.material.envMapIntensity = 1.0;
        }
      }
    });

    return clone;
  }, [scene]);

  const { actions, names } = useAnimations(animations, rootRef);
  const [isDoorOpen, setIsDoorOpen] = useState(false);

  const selectedDoorAnimation = useMemo(() => {
    return findBestDoorAnimationName(names || []);
  }, [names]);

  useEffect(() => {
    if (!selectedDoorAnimation) return;
    const action = actions?.[selectedDoorAnimation];
    if (!action) return;

    action.enabled = true;
    action.clampWhenFinished = true;
    action.setLoop(THREE.LoopOnce, 1);
    action.reset();
    action.time = 0;
    action.paused = true;
    action.play();

    return () => {
      try {
        action.stop();
      } catch {
        // ignore
      }
    };
  }, [actions, selectedDoorAnimation]);

  const toggleDoor = useCallback(() => {
    if (!selectedDoorAnimation) return;

    const action = actions?.[selectedDoorAnimation];
    if (!action) return;

    action.enabled = true;
    action.clampWhenFinished = true;
    action.setLoop(THREE.LoopOnce, 1);
    action.paused = false;

    if (!isDoorOpen) {
      action.reset();
      action.timeScale = 1;
      action.time = 0;
      action.play();
    } else {
      action.reset();
      action.timeScale = -1;
      action.time = action.getClip().duration;
      action.play();
    }

    setIsDoorOpen((prev) => !prev);
  }, [actions, isDoorOpen, selectedDoorAnimation]);

  return (
    <group
      ref={rootRef}
      scale={scale}
      position={position}
      rotation={rotation}
      onClick={(e) => {
        e.stopPropagation();
        toggleDoor();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = selectedDoorAnimation ? "pointer" : "default";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "default";
      }}
    >
      <primitive object={clonedScene} />
    </group>
  );
}

useGLTF.preload("/car.glb");