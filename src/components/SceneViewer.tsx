import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Environment, Grid } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { PLYLoader } from "three/examples/jsm/loaders/PLYLoader.js";
import {
  randomPosition,
  randomRotation,
  randomScale,
  randomLightIntensity,
} from "../utils/randomization";

export interface ModelStats {
  dimensions: [number, number, number];
  triangles: number;
  meshes: number;
}

export interface SceneViewerProps {
  modelUrl: string | null;
  fileName: string | null;
  randomize?: number;
  wireframe?: boolean;
  autoCenter?: boolean;
  backgroundMode?: "dark" | "studio";
  fitTrigger?: number;
  onModelStats?: (stats: ModelStats | null) => void;
  onModelError?: (error: string | null) => void;
}

function disposeObject(root: THREE.Object3D) {
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry?.dispose();
      const materials = Array.isArray(child.material)
        ? child.material
        : [child.material];
      for (const mat of materials) {
        if (mat) {
          mat.dispose();
        }
      }
    }
  });
}

function computeStats(root: THREE.Object3D): ModelStats {
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);

  let triangles = 0;
  let meshes = 0;
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      meshes += 1;
      const geom = child.geometry;
      if (geom) {
        if (geom.index) {
          triangles += Math.floor(geom.index.count / 3);
        } else if (geom.attributes.position) {
          triangles += Math.floor(geom.attributes.position.count / 3);
        }
      }
    }
  });

  return {
    dimensions: [size.x, size.y, size.z],
    triangles,
    meshes,
  };
}

function applyWireframe(root: THREE.Object3D, wireframe: boolean) {
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      const materials = Array.isArray(child.material)
        ? child.material
        : [child.material];
      for (const mat of materials) {
        if (mat && "wireframe" in mat) {
          (mat as THREE.MeshStandardMaterial).wireframe = wireframe;
        }
      }
    }
  });
}

async function loadModelByExtension(
  url: string,
  fileName: string
): Promise<THREE.Object3D> {
  const ext = "." + (fileName.split(".").pop()?.toLowerCase() ?? "");

  if (ext === ".glb" || ext === ".gltf") {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(url);
    return gltf.scene;
  }

  if (ext === ".obj") {
    const loader = new OBJLoader();
    return loader.loadAsync(url);
  }

  if (ext === ".fbx") {
    const loader = new FBXLoader();
    return loader.loadAsync(url);
  }

  if (ext === ".stl") {
    const loader = new STLLoader();
    const geometry = await loader.loadAsync(url);
    geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({
      color: "#94a3b8",
      roughness: 0.45,
      metalness: 0.15,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  if (ext === ".ply") {
    const loader = new PLYLoader();
    const geometry = await loader.loadAsync(url);
    geometry.computeVertexNormals();
    const hasColors = Boolean(geometry.attributes.color);
    const material = new THREE.MeshStandardMaterial({
      color: hasColors ? "#ffffff" : "#94a3b8",
      vertexColors: hasColors,
      roughness: 0.5,
      metalness: 0.1,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  throw new Error(`Unsupported 3D preview format: ${ext}`);
}

interface LoadedModelProps {
  modelUrl: string;
  fileName: string;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
  wireframe: boolean;
  autoCenter: boolean;
  fitTrigger: number;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  onBoundsChange?: (maxDim: number) => void;
  onModelStats?: (stats: ModelStats | null) => void;
  onModelError?: (error: string | null) => void;
}

function LoadedModel({
  modelUrl,
  fileName,
  position,
  rotation,
  scale,
  wireframe,
  autoCenter,
  fitTrigger,
  controlsRef,
  onBoundsChange,
  onModelStats,
  onModelError,
}: LoadedModelProps) {
  const { camera } = useThree();
  const [rawObject, setRawObject] = useState<THREE.Object3D | null>(null);
  const desiredCameraPos = useRef<THREE.Vector3 | null>(null);
  const desiredTarget = useRef<THREE.Vector3 | null>(null);

  const frameObject = (obj: THREE.Object3D, immediate: boolean) => {
    const box = new THREE.Box3().setFromObject(obj);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    onBoundsChange?.(maxDim);

    const dist = maxDim * 2.1;
    const targetY = autoCenter ? size.y * 0.5 : center.y;
    const target = new THREE.Vector3(
      autoCenter ? 0 : center.x,
      targetY,
      autoCenter ? 0 : center.z
    );
    const nextPos = new THREE.Vector3(
      target.x + dist * 0.72,
      target.y + dist * 0.48,
      target.z + dist * 0.92
    );

    camera.near = Math.max(maxDim / 500, 0.0005);
    camera.far = Math.max(maxDim * 200, 500);
    camera.updateProjectionMatrix();

    if (immediate) {
      desiredCameraPos.current = null;
      desiredTarget.current = null;
      camera.position.copy(nextPos);
      if (controlsRef.current) {
        controlsRef.current.target.copy(target);
        controlsRef.current.update();
      }
    } else {
      desiredCameraPos.current = nextPos;
      desiredTarget.current = target;
    }
  };

  useFrame((_, delta) => {
    if (!desiredCameraPos.current || !desiredTarget.current) return;
    const alpha = 1 - Math.exp(-delta * 10);
    camera.position.lerp(desiredCameraPos.current, alpha);
    if (controlsRef.current) {
      controlsRef.current.target.lerp(desiredTarget.current, alpha);
      controlsRef.current.update();
    }
    if (camera.position.distanceTo(desiredCameraPos.current) < 0.001) {
      camera.position.copy(desiredCameraPos.current);
      if (controlsRef.current) {
        controlsRef.current.target.copy(desiredTarget.current);
        controlsRef.current.update();
      }
      desiredCameraPos.current = null;
      desiredTarget.current = null;
    }
  });

  useEffect(() => {
    let cancelled = false;
    let loaded: THREE.Object3D | null = null;

    onModelError?.(null);

    loadModelByExtension(modelUrl, fileName)
      .then((obj) => {
        if (cancelled) {
          disposeObject(obj);
          return;
        }
        loaded = obj;
        obj.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        setRawObject(obj);
        onModelStats?.(computeStats(obj));
        frameObject(obj, true);
      })
      .catch((err) => {
        if (cancelled) return;
        const msg =
          err instanceof Error ? err.message : "Failed to load 3D model";
        onModelError?.(msg);
        onModelStats?.(null);
        setRawObject(null);
      });

    return () => {
      cancelled = true;
      if (loaded) {
        disposeObject(loaded);
      }
    };
  }, [modelUrl, fileName]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (rawObject && fitTrigger > 0) {
      frameObject(rawObject, false);
    }
  }, [fitTrigger]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (rawObject) {
      applyWireframe(rawObject, wireframe);
    }
  }, [rawObject, wireframe]);

  const centerOffset = useMemo<[number, number, number]>(() => {
    if (!rawObject || !autoCenter) return [0, 0, 0];
    const box = new THREE.Box3().setFromObject(rawObject);
    const center = new THREE.Vector3();
    box.getCenter(center);
    return [-center.x, -box.min.y, -center.z];
  }, [rawObject, autoCenter]);

  if (!rawObject) return null;

  return (
    <group position={position} rotation={rotation} scale={scale}>
      <primitive object={rawObject} position={centerOffset} />
    </group>
  );
}

export default function SceneViewer({
  modelUrl,
  fileName,
  randomize = 0,
  wireframe = false,
  autoCenter = true,
  backgroundMode = "dark",
  fitTrigger = 0,
  onModelStats,
  onModelError,
}: SceneViewerProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const [boundsMaxDim, setBoundsMaxDim] = useState(1);
  const [localFit, setLocalFit] = useState(0);
  const isStudio = backgroundMode === "studio";

  const transform = useMemo(() => {
    if (randomize === 0) {
      return {
        position: [0, 0, 0] as [number, number, number],
        rotation: [0, 0, 0] as [number, number, number],
        scale: 1,
        lightIntensity: 2,
      };
    }
    return {
      position: randomPosition(),
      rotation: randomRotation(),
      scale: randomScale(),
      lightIntensity: randomLightIntensity(),
    };
  }, [randomize]);

  return (
    <div
      className="relative w-full h-full bg-[#0B0D10] overflow-hidden touch-none overscroll-none"
      onDoubleClick={() => {
        if (modelUrl) setLocalFit((n) => n + 1);
      }}
    >
      <Canvas
        shadows
        gl={{ preserveDrawingBuffer: true, antialias: true }}
        camera={{
          position: [3, 2, 5],
          fov: 50,
        }}
        style={{ width: "100%", height: "100%" }}
      >
        <color attach="background" args={[isStudio ? "#f4f4f5" : "#0b0d10"]} />
        <ambientLight intensity={0.75} />
        <directionalLight
          position={[5, 8, 5]}
          intensity={transform.lightIntensity}
          castShadow
        />

        {modelUrl && fileName && (
          <LoadedModel
            modelUrl={modelUrl}
            fileName={fileName}
            position={transform.position}
            rotation={transform.rotation}
            scale={transform.scale}
            wireframe={wireframe}
            autoCenter={autoCenter}
            fitTrigger={fitTrigger + localFit}
            controlsRef={controlsRef}
            onBoundsChange={setBoundsMaxDim}
            onModelStats={onModelStats}
            onModelError={onModelError}
          />
        )}

        <Grid
          infiniteGrid
          fadeDistance={Math.max(boundsMaxDim * 25, 30)}
          cellColor={isStudio ? "#d4d4d8" : "#1f242d"}
          sectionColor={isStudio ? "#a1a1aa" : "#2e3542"}
        />
        <OrbitControls
          ref={controlsRef}
          makeDefault
          enableDamping
          dampingFactor={0.075}
          zoomToCursor
          zoomSpeed={1.25}
          rotateSpeed={0.85}
          panSpeed={0.9}
          minDistance={boundsMaxDim * 0.25}
          maxDistance={Math.max(boundsMaxDim * 25, 20)}
        />
        <Environment preset="studio" />
      </Canvas>

      {!modelUrl && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="px-6 py-4 rounded-xl bg-[#111419]/90 backdrop-blur-md border border-white/10 text-center max-w-xs">
            <div className="w-9 h-9 mx-auto mb-3 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-center text-zinc-400">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 7.5l-9-5.25L3 7.5m18 0l-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9" />
              </svg>
            </div>
            <p className="text-sm font-medium text-zinc-200">
              No 3D model loaded
            </p>
            <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
              Upload a mesh or pick a sample asset to inspect geometry and test pose randomization.
            </p>
          </div>
        </div>
      )}

      {modelUrl && (
        <div className="absolute bottom-3 left-3 pointer-events-none px-2.5 py-1 rounded-md bg-black/45 backdrop-blur-md border border-white/10 text-[11px] text-zinc-400">
          Drag to orbit · Scroll to zoom at cursor · Double-click to fit
        </div>
      )}
    </div>
  );
}
