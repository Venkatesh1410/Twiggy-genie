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
  const goalPos =
    scene === "street" ? STREET_POS : scene === "walking" ? WALK_POS : TABLE_POS;
  const goalLook =
    scene === "street" ? STREET_LOOK : scene === "walking" ? WALK_LOOK : TABLE_LOOK;

  useFrame((_, dt) => {
    if (reducedMotion || scene !== "walking") {
      camera.position.copy(scene === "street" ? STREET_POS : TABLE_POS);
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
      ctx.fillStyle = "#f6ead4";
      ctx.fillRect(0, 0, 512, 128);
      ctx.fillStyle = "#6b3f24";
      ctx.font = "700 54px Georgia, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Twiggy Genie", 256, 68);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }, []);

  return (
    <mesh position={[0, 3.55, 0.08]}>
      <boxGeometry args={[2.6, 0.55, 0.08]} />
      <meshStandardMaterial map={texture} />
    </mesh>
  );
}

function WindowPane({
  position,
  color,
}: {
  position: [number, number, number];
  color: string;
}) {
  return (
    <mesh position={position}>
      <planeGeometry args={[0.85, 1.15]} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={1.4}
      />
    </mesh>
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
      <mesh>
        <sphereGeometry args={[0.12, 16, 16]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2} />
      </mesh>
      <pointLight color={color} intensity={intensity} distance={8} />
    </group>
  );
}

function Tree({ position, leaf }: { position: [number, number, number]; leaf: string }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.6, 0]}>
        <cylinderGeometry args={[0.08, 0.12, 1.2, 8]} />
        <meshStandardMaterial color="#4a2e1c" />
      </mesh>
      <mesh position={[0, 1.45, 0]}>
        <sphereGeometry args={[0.55, 12, 12]} />
        <meshStandardMaterial color={leaf} />
      </mesh>
    </group>
  );
}

function Neighbor({
  position,
  size,
  color,
}: {
  position: [number, number, number];
  size: [number, number, number];
  color: string;
}) {
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} />
    </mesh>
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
        <boxGeometry args={[0.38, 0.06, 0.38]} />
        <meshStandardMaterial color={wood} />
      </mesh>
      <mesh position={[0, 0.68, -0.16]}>
        <boxGeometry args={[0.38, 0.46, 0.06]} />
        <meshStandardMaterial color={wood} />
      </mesh>
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.04, 0.05, 0.4, 8]} />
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
    <group ref={group} position={[1.15, 0, -4.15]}>
      <mesh position={[0, 0.55, 0]}>
        <capsuleGeometry args={[0.22, 0.7, 6, 12]} />
        <meshStandardMaterial color="#f3e6cf" />
      </mesh>
      <mesh position={[0, 1.22, 0]}>
        <sphereGeometry args={[0.18, 16, 16]} />
        <meshStandardMaterial color="#c9956a" />
      </mesh>
      <mesh position={[0, 0.95, 0.02]} rotation={[0.2, 0, 0.4]}>
        <torusGeometry args={[0.2, 0.045, 8, 16]} />
        <meshStandardMaterial color="#d9782a" />
      </mesh>
      <mesh position={[0.28, 0.72, 0.12]}>
        <sphereGeometry args={[0.07, 12, 12]} />
        <meshStandardMaterial color={lamp} emissive={lamp} emissiveIntensity={1.6} />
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
        <meshStandardMaterial color="#3b2418" />
      </mesh>

      <mesh position={[0, 0.72, -4.35]}>
        <cylinderGeometry args={[0.95, 0.95, 0.08, 24]} />
        <meshStandardMaterial color="#f0dfc0" />
      </mesh>
      <mesh position={[0, 0.36, -4.35]}>
        <cylinderGeometry args={[0.12, 0.16, 0.72, 12]} />
        <meshStandardMaterial color={theme.wood} />
      </mesh>
      <Chair position={[-0.85, 0, -3.7]} wood={theme.wood} />
      <Chair position={[0.85, 0, -3.7]} wood={theme.wood} />
      <Chair position={[0, 0, -5.05]} wood={theme.wood} />

      <mesh position={[-2.2, 0.7, -2.4]}>
        <cylinderGeometry args={[0.55, 0.55, 0.06, 20]} />
        <meshStandardMaterial color="#e8d3ae" />
      </mesh>
      <mesh position={[-2.2, 0.34, -2.4]}>
        <cylinderGeometry args={[0.08, 0.1, 0.68, 10]} />
        <meshStandardMaterial color={theme.wood} />
      </mesh>
      <Chair position={[-2.2, 0, -1.75]} wood={theme.wood} />
      <mesh position={[2.2, 0.7, -2.6]}>
        <cylinderGeometry args={[0.55, 0.55, 0.06, 20]} />
        <meshStandardMaterial color="#e8d3ae" />
      </mesh>
      <mesh position={[2.2, 0.34, -2.6]}>
        <cylinderGeometry args={[0.08, 0.1, 0.68, 10]} />
        <meshStandardMaterial color={theme.wood} />
      </mesh>
      <Chair position={[2.2, 0, -1.95]} wood={theme.wood} />

      <Lamp position={[-1.6, 3.3, -3.2]} color={theme.lamp} intensity={8} />
      <Lamp position={[1.6, 3.3, -3.2]} color={theme.lamp} intensity={8} />
      <Lamp position={[0, 3.4, -4.6]} color={theme.lamp} intensity={10} />

      <Tree position={[-3.2, 0, -5.3]} leaf={theme.leaf} />
      <Tree position={[3.2, 0, -5.3]} leaf={theme.leaf} />
      <HostFigure lamp={theme.lamp} reducedMotion={reducedMotion} />

      <mesh
        position={[-0.55, 1.15, 0.02]}
        rotation={[0, doorOpen ? -1.15 : 0, 0]}
      >
        <boxGeometry args={[0.7, 2.3, 0.08]} />
        <meshStandardMaterial color="#3a2216" />
      </mesh>
    </group>
  );
}

function Street({ theme }: { theme: (typeof SCENE_THEMES)[Mood] }) {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 6]}>
        <planeGeometry args={[28, 18]} />
        <meshStandardMaterial color="#2c2a2e" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 2.4]}>
        <planeGeometry args={[16, 3.2]} />
        <meshStandardMaterial color="#6d6258" />
      </mesh>

      <Neighbor position={[-7.2, 2.1, 0.4]} size={[4.2, 4.2, 3.4]} color="#3a2a32" />
      <Neighbor position={[7.4, 2.4, 0.2]} size={[4.6, 4.8, 3.6]} color="#2f2834" />

      <mesh position={[0, 2.2, -0.2]}>
        <boxGeometry args={[7.4, 4.4, 0.3]} />
        <meshStandardMaterial color={theme.wood} />
      </mesh>
      <WindowPane position={[-2.1, 2.35, 0.02]} color={theme.window} />
      <WindowPane position={[2.1, 2.35, 0.02]} color={theme.window} />
      <mesh position={[0, 1.15, 0.04]}>
        <planeGeometry args={[1.15, 2.3]} />
        <meshStandardMaterial
          color="#1a100c"
          emissive={theme.lamp}
          emissiveIntensity={0.18}
        />
      </mesh>
      <mesh position={[0, 2.55, 0.18]}>
        <boxGeometry args={[7.6, 0.18, 0.7]} />
        <meshStandardMaterial color="#c4531a" />
      </mesh>
      <SignBoard />

      <Lamp position={[-3.4, 2.8, 2.2]} color={theme.lamp} intensity={6} />
      <Lamp position={[3.4, 2.8, 2.2]} color={theme.lamp} intensity={6} />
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
      <fog attach="fog" args={[theme.fog, indoor ? 6 : 10, indoor ? 16 : 26]} />
      <ambientLight intensity={theme.ambient} />
      <directionalLight
        position={[4, 8, 6]}
        intensity={indoor ? 0.35 : 0.55}
        color="#ffd7b0"
      />
      <CameraRig scene={scene} reducedMotion={reducedMotion} />
      <Street theme={theme} />
      <DiningRoom theme={theme} doorOpen={indoor} reducedMotion={reducedMotion} />
    </>
  );
}
