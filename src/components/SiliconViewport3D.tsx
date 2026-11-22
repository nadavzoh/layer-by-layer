import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RotateCcw, Box, ArrowDownToLine, Slice } from 'lucide-react';
import type { Layout2DData } from '../types/chip';

interface SiliconViewport3DProps {
  modelUrl: string;
  layout: Layout2DData;
  visibleLayers: Record<string, boolean>;
  explodeAmount: number; // 0 to 1
  cutawayFraction: number; // 0 to 1 (1 = full chip, 0.5 = half slice)
  selectedNetId: number | null;
  heightClass?: string;
}

const LAYER_ORDER_INDEX: Record<string, number> = {
  layer_substrate: -1,
  layer_cells: 0,
  layer_poly: 0.4,
  layer_mcon: 1.0,
  layer_li1: 1.7,
  layer_via: 2.3,
  layer_met1: 3.1,
  layer_via2: 3.8,
  layer_met2: 4.6,
  layer_via3: 5.3,
  layer_met3: 6.2,
  layer_via4: 7.0,
  layer_met4: 7.9,
  layer_met5: 9.4,
};

export function SiliconViewport3D({
  modelUrl,
  layout,
  visibleLayers,
  explodeAmount,
  cutawayFraction,
  selectedNetId,
  heightClass = 'h-[540px]',
}: SiliconViewport3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const layerNodesRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const clipPlaneRef = useRef<THREE.Plane>(new THREE.Plane(new THREE.Vector3(-1, 0, 0), 15));
  const highlightGroupRef = useRef<THREE.Group | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});

  const setCameraPreset = (preset: 'iso' | 'top' | 'side') => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    if (preset === 'iso') {
      cam.position.set(19, 17.5, 21.5);
      ctrl.target.set(0, 2.5, 0);
    } else if (preset === 'top') {
      cam.position.set(0.01, 29, 0.01);
      ctrl.target.set(0, 1.5, 0);
    } else {
      cam.position.set(0, 5.5, 25);
      ctrl.target.set(0, 3.0, 0);
    }
    ctrl.update();
    requestRenderRef.current();
  };

  // Boot Three.js renderer + load glTF model
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    setStatus('loading');
    setErrorMsg('');

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
    } catch (err) {
      setStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'WebGL context unavailable');
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 540);
    renderer.setClearColor('#0B0F17', 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.localClippingEnabled = true;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // Subtle spatial reference grid beneath silicon substrate
    const grid = new THREE.GridHelper(32, 32, 0x26344f, 0x151e2e);
    grid.position.y = -1.2;
    scene.add(grid);

    const camera = new THREE.PerspectiveCamera(
      40,
      (container.clientWidth || 800) / (container.clientHeight || 540),
      0.1,
      400
    );
    camera.position.set(19, 17.5, 21.5);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 2.5, 0);
    controls.maxDistance = 85;
    controls.minDistance = 4;
    controls.update();
    controlsRef.current = controls;

    // Clean studio-style CAD lighting rig
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.9);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 1.55);
    key.position.set(18, 28, 16);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x60a5fa, 0.75);
    rim.position.set(-20, 14, -18);
    scene.add(rim);

    const highlightGroup = new THREE.Group();
    highlightGroup.name = 'selected_net_highlight';
    scene.add(highlightGroup);
    highlightGroupRef.current = highlightGroup;

    // Load glTF (.glb)
    const loader = new GLTFLoader();
    let disposed = false;

    loader.load(
      modelUrl,
      (gltf) => {
        if (disposed) return;
        const map = new Map<string, THREE.Object3D>();
        gltf.scene.traverse((obj) => {
          if (obj.name.startsWith('layer_')) {
            map.set(obj.name, obj);
          }
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) {
              m.clippingPlanes = [clipPlaneRef.current];
              m.clipShadows = true;
              m.side = THREE.DoubleSide;
            }
          }
        });
        layerNodesRef.current = map;
        scene.add(gltf.scene);
        setStatus('ready');
        scheduleRender();
      },
      undefined,
      (err) => {
        if (disposed) return;
        setStatus('error');
        setErrorMsg(err instanceof Error ? err.message : 'Could not load 3D silicon model');
      }
    );

    let rafId = 0;
    let framePending = false;
    let interacting = false;

    const renderFrame = () => {
      framePending = false;
      if (disposed) return;
      const moved = controls.update();
      renderer.render(scene, camera);
      if (interacting || moved) {
        scheduleRender();
      }
    };

    const scheduleRender = () => {
      if (disposed || framePending) return;
      framePending = true;
      rafId = requestAnimationFrame(renderFrame);
    };

    requestRenderRef.current = scheduleRender;

    const onStart = () => {
      interacting = true;
      scheduleRender();
    };
    const onEnd = () => {
      interacting = false;
      scheduleRender();
    };
    controls.addEventListener('start', onStart);
    controls.addEventListener('end', onEnd);
    controls.addEventListener('change', scheduleRender);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(10, Math.floor(entry.contentRect.width));
        const h = Math.max(10, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        scheduleRender();
      }
    });
    ro.observe(container);
    scheduleRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      controls.removeEventListener('start', onStart);
      controls.removeEventListener('end', onEnd);
      controls.removeEventListener('change', scheduleRender);
      requestRenderRef.current = () => {};
      ro.disconnect();
      controls.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry?.dispose();
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => m.dispose());
        }
      });
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      layerNodesRef.current.clear();
    };
  }, [modelUrl]);

  // Update layer visibility, Z-explode, and clipping plane reactively at 60fps
  useEffect(() => {
    if (status !== 'ready') return;
    const nodes = layerNodesRef.current;
    const explodeScale = explodeAmount * 1.15;

    for (const [nodeName, obj] of nodes.entries()) {
      const layerId = nodeName.replace('layer_', '');
      if (layerId === 'substrate' || layerId === 'cells') {
        obj.visible = true;
      } else {
        obj.visible = visibleLayers[layerId] !== false;
      }
      const orderIdx = LAYER_ORDER_INDEX[nodeName] ?? 0;
      obj.position.y = Math.max(0, orderIdx) * explodeScale;
    }

    // Cutaway plane slides along world X from +13 (full chip visible) to -12
    clipPlaneRef.current.constant = -12.5 + cutawayFraction * 25.5;
    requestRenderRef.current();
  }, [cutawayFraction, explodeAmount, status, visibleLayers]);

  // Update glowing 3D overlay when a specific net is selected
  useEffect(() => {
    const group = highlightGroupRef.current;
    if (!group || status !== 'ready') return;
    while (group.children.length > 0) {
      const child = group.children[0] as THREE.Mesh;
      child.geometry?.dispose();
      (child.material as THREE.Material)?.dispose();
      group.remove(child);
    }
    if (selectedNetId === null) {
      requestRenderRef.current();
      return;
    }

    const [x0, y0, x1, y1] = layout.dieBox;
    const cx = (x0 + x1) * 0.5;
    const cy = (y0 + y1) * 0.5;
    const span = Math.max(x1 - x0, y1 - y0, 1);
    const scaleXy = 24.0 / span;
    const scaleZ = Math.max(scaleXy * 2.2, 0.45);
    const explodeScale = explodeAmount * 1.15;

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.4,
      clippingPlanes: [clipPlaneRef.current],
    });

    for (const layer of layout.layers) {
      if (!visibleLayers[layer.id]) continue;
      const rects = layout.rectsByLayer[layer.id] ?? [];
      const orderIdx = LAYER_ORDER_INDEX[`layer_${layer.id}`] ?? 0;
      const yOffset = Math.max(0, orderIdx) * explodeScale;

      for (const r of rects) {
        if (r[4] !== selectedNetId) continue;
        const w = Math.max(0.08, (r[2] - r[0]) * scaleXy + 0.04);
        const d = Math.max(0.08, (r[3] - r[1]) * scaleXy + 0.04);
        const h = Math.max(0.08, layer.thicknessUm * scaleZ + 0.05);
        const geo = new THREE.BoxGeometry(w, h, d);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(
          ((r[0] + r[2]) * 0.5 - cx) * scaleXy,
          (layer.zBottomUm + layer.thicknessUm * 0.5) * scaleZ + yOffset,
          -((r[1] + r[3]) * 0.5 - cy) * scaleXy
        );
        group.add(mesh);
      }
    }
    requestRenderRef.current();
  }, [explodeAmount, layout, selectedNetId, status, visibleLayers]);

  return (
    <div className={`relative w-full overflow-hidden bg-[#0B0F17] ${heightClass}`}>
      <div
        ref={mountRef}
        className="h-full w-full"
        aria-label={`Interactive 3D SKY130 metal stack for ${layout.specimenId}`}
      />

      {status === 'loading' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0B0F17]/80">
          <div className="rounded-md border border-[#263148] bg-[#0F1624] px-4 py-2.5 font-mono text-xs text-[#CBD5E1]">
            Loading SKY130 3D glTF geometry...
          </div>
        </div>
      )}

      {status === 'error' && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0B0F17]/95 p-6 text-center">
          <div className="max-w-sm rounded-md border border-[#451A1A] bg-[#1C1113] p-4 text-xs text-[#FCA5A5]">
            <p className="font-semibold text-[#FECACA]">3D WebGL view unavailable</p>
            <p className="mt-1 text-[#FCA5A5]/90">{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Floating dark HUD: camera presets */}
      <div className="absolute right-3 top-3 flex items-center gap-1 rounded-[10px] border border-ds-scope-border bg-ds-scope-panel/95 p-1 backdrop-blur-xs">
        <button
          type="button"
          onClick={() => setCameraPreset('iso')}
          className="inline-flex items-center gap-1.5 rounded-[7px] px-3 py-2 font-ds-mono text-xs font-semibold text-[#E2E8F0] hover:bg-[#1E293B] hover:text-white"
        >
          <Box className="h-3.5 w-3.5" strokeWidth={1.9} />
          Isometric
        </button>
        <button
          type="button"
          onClick={() => setCameraPreset('top')}
          className="inline-flex items-center gap-1.5 rounded-[7px] px-3 py-2 font-ds-mono text-xs font-semibold text-[#E2E8F0] hover:bg-[#1E293B] hover:text-white"
        >
          <ArrowDownToLine className="h-3.5 w-3.5" strokeWidth={1.9} />
          Top
        </button>
        <button
          type="button"
          onClick={() => setCameraPreset('side')}
          className="inline-flex items-center gap-1.5 rounded-[7px] px-3 py-2 font-ds-mono text-xs font-semibold text-[#E2E8F0] hover:bg-[#1E293B] hover:text-white"
        >
          <Slice className="h-3.5 w-3.5" strokeWidth={1.9} />
          Stack
        </button>
        <button
          type="button"
          title="Reset camera"
          onClick={() => setCameraPreset('iso')}
          className="rounded-[7px] p-2 text-[#E2E8F0] hover:bg-[#1E293B] hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.9} />
        </button>
      </div>

      <div className="pointer-events-none absolute bottom-3 left-3 rounded-[9px] border border-ds-scope-border bg-ds-scope-panel/92 px-3 py-2 font-ds-mono text-xs text-[#E2E8F0]">
        Drag to orbit, right-drag to pan, scroll to zoom
      </div>
    </div>
  );
}
