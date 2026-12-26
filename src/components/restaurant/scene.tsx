"use client";

import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { Mood, SceneId } from "@/components/genie/types";
import { SCENE_THEMES } from "@/components/restaurant/themes";

const STREET_POS = new THREE.Vector3(0, 1.7, 9.2);
const STREET_LOOK = new THREE.Vector3(0, 1.8, 0);
const WALK_POS = new THREE.Vector3(0, 1.58, -1.7);
const WALK_LOOK = new THREE.Vector3(0, 1.08, -4.3);
const TABLE_POS = new THREE.Vector3(0, 1.42, -2.15);
const TABLE_LOOK = new THREE.Vector3(0, 1.05, -4.4);

function CameraRig({
  scene,
  reducedMotion,
}: {
  scene: SceneId;
  reducedMotion: boolean;
}) {
  const { camera } = useThree();
  const look = useRef(STREET_LOOK.clone());
  const streetPos =
    typeof window !== "undefined" && window.innerWidth < 768
      ? new THREE.Vector3(0, 1.85, 11.4)
      : STREET_POS;
  const goalPos =
    scene === "street" ? streetPos : scene === "walking" ? WALK_POS : TABLE_POS;
  const goalLook =
    scene === "street" ? STREET_LOOK : scene === "walking" ? WALK_LOOK : TABLE_LOOK;

  useFrame((_, dt) => {
    if (reducedMotion || scene !== "walking") {
      camera.position.copy(scene === "street" ? streetPos : TABLE_POS);
      look.current.copy(scene === "street" ? STREET_LOOK : TABLE_LOOK);
    } else {
      camera.position.lerp(goalPos, 1 - Math.exp(-dt * 1.7));
      look.current.lerp(goalLook, 1 - Math.exp(-dt * 1.7));
    }
    camera.lookAt(look.current);
  });

  return null;
}

function SignBoard() {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#F7F3EA";
      ctx.fillRect(0, 0, 512, 128);
      ctx.strokeStyle = "#A7793D";
      ctx.lineWidth = 8;
      ctx.strokeRect(8, 8, 496, 112);
      ctx.fillStyle = "#191815";
      ctx.font = "700 42px 'Plus Jakarta Sans', ui-sans-serif, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("TWIGGY GENIE", 256, 68);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }, []);

  return (
    <mesh position={[0, 3.97, 0.1]}>
      <boxGeometry args={[2.7, 0.52, 0.06]} />
      <meshStandardMaterial map={texture} />
    </mesh>
  );
}

function WindowPane({
  position,
  color,
  trim,
}: {
  position: [number, number, number];
  color: string;
  trim: string;
}) {
  return (
    <group position={position}>
      <mesh>
        <planeGeometry args={[0.98, 1.28]} />
        <meshStandardMaterial color={trim} />
      </mesh>
      <mesh position={[0, 0, 0.02]}>
        <planeGeometry args={[0.82, 1.1]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={1.15}
        />
      </mesh>
      <mesh position={[0, 0, 0.03]}>
        <boxGeometry args={[0.03, 1.1, 0.02]} />
        <meshStandardMaterial color={trim} />
      </mesh>
      <mesh position={[0, 0, 0.03]}>
        <boxGeometry args={[0.82, 0.03, 0.02]} />
        <meshStandardMaterial color={trim} />
      </mesh>
    </group>
  );
}

function Lamp({
  position,
  color,
  intensity,
}: {
  position: [number, number, number];
  color: string;
  intensity: number;
}) {
  return (
    <group position={position}>
      <mesh position={[0, 0.28, 0]}>
        <cylinderGeometry args={[0.015, 0.015, 0.46, 8]} />
        <meshStandardMaterial color="#A7793D" />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.09, 16, 16]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.8} />
      </mesh>
      <pointLight color={color} intensity={intensity} distance={8} />
    </group>
  );
}

function StreetLamp({
  position,
  color,
}: {
  position: [number, number, number];
  color: string;
}) {
  return (
    <group position={position}>
      <mesh position={[0, 1.35, 0]}>
        <cylinderGeometry args={[0.035, 0.05, 2.7, 8]} />
        <meshStandardMaterial color="#26231E" />
      </mesh>
      <mesh position={[0, 2.78, 0]}>
        <sphereGeometry args={[0.12, 16, 16]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.7} />
      </mesh>
      <pointLight position={[0, 2.7, 0]} color={color} intensity={5} distance={8} />
    </group>
  );
}

function Tree({ position, leaf }: { position: [number, number, number]; leaf: string }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.6, 0]}>
        <cylinderGeometry args={[0.07, 0.1, 1.2, 8]} />
        <meshStandardMaterial color="#26231E" />
      </mesh>
      <mesh position={[0, 1.45, 0]}>
        <sphereGeometry args={[0.48, 12, 12]} />
        <meshStandardMaterial color={leaf} />
      </mesh>
    </group>
  );
}

function Neighbor({
  position,
  size,
  color,
  windowColor,
}: {
  position: [number, number, number];
  size: [number, number, number];
  color: string;
  windowColor: string;
}) {
  return (
    <group position={position}>
      <mesh>
        <boxGeometry args={size} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, 0.35, size[2] / 2 + 0.02]}>
        <planeGeometry args={[0.55, 0.7]} />
        <meshStandardMaterial
          color={windowColor}
          emissive={windowColor}
          emissiveIntensity={0.7}
        />
      </mesh>
    </group>
  );
}

function Chair({
  position,
  wood,
}: {
  position: [number, number, number];
  wood: string;
}) {
  return (
    <group position={position}>
      <mesh position={[0, 0.42, 0]}>
        <boxGeometry args={[0.38, 0.05, 0.38]} />
        <meshStandardMaterial color={wood} />
      </mesh>
      <mesh position={[0, 0.68, -0.16]}>
        <boxGeometry args={[0.38, 0.46, 0.05]} />
        <meshStandardMaterial color={wood} />
      </mesh>
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.035, 0.045, 0.4, 8]} />
        <meshStandardMaterial color={wood} />
      </mesh>
    </group>
  );
}

function HostFigure({
  lamp,
  reducedMotion,
}: {
  lamp: string;
  reducedMotion: boolean;
}) {
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (group.current && !reducedMotion) {
      group.current.position.y = Math.sin(clock.elapsedTime * 1.4) * 0.03;
    }
  });

  return (
    <group ref={group} position={[1.55, 0, -3.85]}>
      <mesh position={[0, 0.38, 0]}>
        <capsuleGeometry args={[0.16, 0.42, 6, 12]} />
        <meshStandardMaterial color="#191815" />
      </mesh>
      <mesh position={[0, 0.92, 0]}>
        <capsuleGeometry args={[0.2, 0.48, 6, 12]} />
        <meshStandardMaterial color="#191815" />
      </mesh>
      <mesh position={[0, 1.12, 0.08]}>
        <boxGeometry args={[0.16, 0.22, 0.04]} />
        <meshStandardMaterial color="#F7F3EA" />
      </mesh>
      <mesh position={[0, 1.32, 0]}>
        <sphereGeometry args={[0.16, 16, 16]} />
        <meshStandardMaterial color="#D0AD74" />
      </mesh>
      <mesh position={[0, 1.02, 0.04]} rotation={[0.15, 0, 0.2]}>
        <torusGeometry args={[0.18, 0.028, 8, 16]} />
        <meshStandardMaterial color="#A7793D" />
      </mesh>
      <mesh position={[0.28, 0.78, 0.12]}>
        <sphereGeometry args={[0.055, 12, 12]} />
        <meshStandardMaterial color={lamp} emissive={lamp} emissiveIntensity={1.5} />
      </mesh>
    </group>
  );
}

function DiningRoom({
  theme,
  doorOpen,
  reducedMotion,
}: {
  theme: (typeof SCENE_THEMES)[Mood];
  doorOpen: boolean;
  reducedMotion: boolean;
}) {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -3]} receiveShadow>
        <planeGeometry args={[8, 6.2]} />
        <meshStandardMaterial color={theme.floor} />
      </mesh>
      <mesh position={[0, 2.2, -6]}>
        <boxGeometry args={[8, 4.4, 0.16]} />
        <meshStandardMaterial color={theme.wall} />
      </mesh>
      <mesh position={[-4, 2.2, -3]}>
        <boxGeometry args={[0.16, 4.4, 6.2]} />
        <meshStandardMaterial color={theme.wall} />
      </mesh>
      <mesh position={[4, 2.2, -3]}>
        <boxGeometry args={[0.16, 4.4, 6.2]} />
        <meshStandardMaterial color={theme.wall} />
      </mesh>
      <mesh position={[0, 4.35, -3]}>
        <boxGeometry args={[8, 0.12, 6.2]} />
        <meshStandardMaterial color="#191815" />
      </mesh>
      <mesh position={[-2.4, 2.35, -5.9]}>
        <boxGeometry args={[0.08, 0.28, 0.08]} />
        <meshStandardMaterial color={theme.trim} />
      </mesh>
      <mesh position={[2.4, 2.35, -5.9]}>
        <boxGeometry args={[0.08, 0.28, 0.08]} />
        <meshStandardMaterial color={theme.trim} />
      </mesh>

      <mesh position={[0, 0.72, -4.35]}>
        <cylinderGeometry args={[0.95, 0.95, 0.06, 32]} />
        <meshStandardMaterial color="#F7F3EA" />
      </mesh>
      <mesh position={[0, 0.755, -4.35]}>
        <torusGeometry args={[0.95, 0.018, 8, 32]} />
        <meshStandardMaterial color={theme.trim} />
      </mesh>
      <mesh position={[0, 0.36, -4.35]}>
        <cylinderGeometry args={[0.1, 0.14, 0.72, 12]} />
        <meshStandardMaterial color={theme.wood} />
      </mesh>
      <mesh position={[0, 0.86, -4.35]}>
        <cylinderGeometry args={[0.035, 0.04, 0.16, 10]} />
        <meshStandardMaterial color="#F7F3EA" />
      </mesh>
      <mesh position={[0, 0.98, -4.35]}>
        <sphereGeometry args={[0.035, 10, 10]} />
        <meshStandardMaterial color={theme.lamp} emissive={theme.lamp} emissiveIntensity={1.6} />
      </mesh>
      <Chair position={[-0.85, 0, -3.7]} wood={theme.wood} />
      <Chair position={[0.85, 0, -3.7]} wood={theme.wood} />
      <Chair position={[0, 0, -5.05]} wood={theme.wood} />

      <mesh position={[-2.2, 0.7, -2.4]}>
        <cylinderGeometry args={[0.52, 0.52, 0.05, 24]} />
        <meshStandardMaterial color="#EEE9DF" />
      </mesh>
      <mesh position={[-2.2, 0.34, -2.4]}>
        <cylinderGeometry args={[0.07, 0.09, 0.68, 10]} />
        <meshStandardMaterial color={theme.wood} />
      </mesh>
      <Chair position={[-2.2, 0, -1.75]} wood={theme.wood} />
      <mesh position={[2.2, 0.7, -2.6]}>
        <cylinderGeometry args={[0.52, 0.52, 0.05, 24]} />
        <meshStandardMaterial color="#EEE9DF" />
      </mesh>
      <mesh position={[2.2, 0.34, -2.6]}>
        <cylinderGeometry args={[0.07, 0.09, 0.68, 10]} />
        <meshStandardMaterial color={theme.wood} />
      </mesh>
      <Chair position={[2.2, 0, -1.95]} wood={theme.wood} />

      <Lamp position={[-1.6, 3.3, -3.2]} color={theme.lamp} intensity={8} />
      <Lamp position={[1.6, 3.3, -3.2]} color={theme.lamp} intensity={8} />
      <Lamp position={[0, 3.4, -4.6]} color={theme.lamp} intensity={10} />

      <Tree position={[-3.2, 0, -5.3]} leaf={theme.leaf} />
      <Tree position={[3.2, 0, -5.3]} leaf={theme.leaf} />
      <HostFigure lamp={theme.lamp} reducedMotion={reducedMotion} />

      {doorOpen ? (
        <>
          <mesh position={[0, 1.2, 0.01]}>
            <boxGeometry args={[1.28, 2.42, 0.08]} />
            <meshStandardMaterial color={theme.trim} />
          </mesh>
          <mesh position={[-0.55, 1.15, 0.04]} rotation={[0, -1.15, 0]}>
            <boxGeometry args={[0.7, 2.3, 0.06]} />
            <meshStandardMaterial color="#191815" />
          </mesh>
        </>
      ) : null}
    </group>
  );
}

function Street({ theme }: { theme: (typeof SCENE_THEMES)[Mood] }) {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 6]}>
        <planeGeometry args={[28, 18]} />
        <meshStandardMaterial color={theme.ground} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 2.4]}>
        <planeGeometry args={[16, 3.2]} />
        <meshStandardMaterial color="#26231E" />
      </mesh>

      <Neighbor
        position={[-7.2, 2.1, 0.4]}
        size={[4.2, 4.2, 3.4]}
        color="#191815"
        windowColor={theme.window}
      />
      <Neighbor
        position={[7.4, 2.4, 0.2]}
        size={[4.6, 4.8, 3.6]}
        color="#26231E"
        windowColor={theme.window}
      />

      <mesh position={[0, 2.55, -0.2]}>
        <boxGeometry args={[6.2, 4.4, 0.3]} />
        <meshStandardMaterial color={theme.facade} />
      </mesh>
      <mesh position={[0, 4.63, -0.05]}>
        <boxGeometry args={[6.5, 0.18, 0.42]} />
        <meshStandardMaterial color="#26231E" />
      </mesh>
      <WindowPane position={[-1.85, 2.7, 0.02]} color={theme.window} trim={theme.trim} />
      <WindowPane position={[1.85, 2.7, 0.02]} color={theme.window} trim={theme.trim} />
      <mesh position={[0, 1.5, 0.03]}>
        <planeGeometry args={[1.28, 2.48]} />
        <meshStandardMaterial color={theme.trim} />
      </mesh>
      <mesh position={[0, 1.48, 0.05]}>
        <planeGeometry args={[1.08, 2.28]} />
        <meshStandardMaterial color="#191815" />
      </mesh>
      <mesh position={[0, 2.28, 0.06]}>
        <planeGeometry args={[0.72, 0.38]} />
        <meshStandardMaterial
          color={theme.window}
          emissive={theme.window}
          emissiveIntensity={0.7}
        />
      </mesh>
      <mesh position={[0.38, 1.42, 0.07]}>
        <sphereGeometry args={[0.045, 12, 12]} />
        <meshStandardMaterial color="#D0AD74" />
      </mesh>
      <mesh position={[0, 2.97, 0.16]}>
        <boxGeometry args={[4.8, 0.035, 0.18]} />
        <meshStandardMaterial color={theme.trim} />
      </mesh>
      <SignBoard />

      <StreetLamp position={[-3.5, 0, 2.2]} color={theme.lamp} />
      <StreetLamp position={[3.5, 0, 2.2]} color={theme.lamp} />
      <Tree position={[-4.6, 0, 2.6]} leaf={theme.leaf} />
      <Tree position={[4.8, 0, 2.8]} leaf={theme.leaf} />
    </group>
  );
}

export function RestaurantScene({
  scene,
  mood,
  reducedMotion,
}: {
  scene: SceneId;
  mood: Mood;
  reducedMotion: boolean;
}) {
  const theme = SCENE_THEMES[mood];
  const indoor = scene !== "street";

  return (
    <>
      <color attach="background" args={[theme.sky]} />
      <fog attach="fog" args={[indoor ? "#26231E" : theme.fog, indoor ? 5 : 10, indoor ? 14 : 26]} />
      <ambientLight intensity={indoor ? theme.ambient * 0.55 : theme.ambient} />
      <directionalLight
        position={[4, 8, 6]}
        intensity={indoor ? 0.18 : 0.38}
        color="#D0AD74"
      />
      {indoor ? <pointLight position={[0, 2.4, -4.2]} color={theme.lamp} intensity={6} distance={10} /> : null}
      <CameraRig scene={scene} reducedMotion={reducedMotion} />
      <Street theme={theme} />
      <DiningRoom theme={theme} doorOpen={indoor} reducedMotion={reducedMotion} />
    </>
  );
}
