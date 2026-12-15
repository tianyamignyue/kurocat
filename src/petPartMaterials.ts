import * as THREE from 'three';
import { contactSoftShadows } from './contactSoftShadows';

// ACES compresses bright color channels unevenly. Recover the pigment's channel
// ratios while retaining the luminance variation from fur and corneal reflections.
export const daylightPigment = `
  float pigmentPeak = max3(diffuseColor.rgb);
  float pigmentChroma = pigmentPeak - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
  float litPeak = max3(gl_FragColor.rgb);
  float white = min(gl_FragColor.r, min(gl_FragColor.g, gl_FragColor.b));
  float recovery = 0.76 * uHighSun * smoothstep(0.10, 0.44, pigmentChroma)
    * smoothstep(0.04, 0.42, litPeak) * (1.0 - smoothstep(0.36, 0.86, white));
  const vec3 luma = vec3(0.2126, 0.7152, 0.0722);
  // Leave headroom for fiber highlights instead of clipping the dominant channel.
  float gain = 0.92 * dot(gl_FragColor.rgb, luma) / max(dot(diffuseColor.rgb, luma), 0.0001);
  vec3 pigment = diffuseColor.rgb * min(gain, 1.0 / max(pigmentPeak, 0.0001));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, pigment, recovery);
`;

/** Only remember meshes actually covered by wardrobe textures or custom eye colors. */
export class WardrobeMaterials {
  private readonly overrides = new Map<THREE.Mesh, { base: THREE.Mesh['material']; custom: THREE.Material }>();

  set(mesh: THREE.Mesh, custom: THREE.Material): void {
    const base = this.overrides.get(mesh)?.base ?? mesh.material;
    this.overrides.set(mesh, { base, custom });
    mesh.material = custom;
  }

  clear(): void {
    for (const [mesh, { base, custom }] of this.overrides) {
      if (mesh.material === custom) mesh.material = base;
    }
    this.overrides.clear();
  }

  /** Let the renderer swap the underlying coat even while a custom part is worn. */
  withBaseMaterials(update: () => void): void {
    if (!this.overrides.size) return update();
    for (const [mesh, entry] of this.overrides) mesh.material = entry.base;
    try {
      update();
    } finally {
      for (const [mesh, entry] of this.overrides) {
        entry.base = mesh.material;
        mesh.material = entry.custom;
      }
    }
  }
}

interface PartPaint {
  key: string;
  /** Optional per-instance atlas UVs and varyings, shared with the classic material. */
  vertex?: string;
  glsl: string;
  sample: string;
  masked?: boolean;
}

const paintByMaterial = new WeakMap<THREE.Material, PartPaint>();

export function withPartPaint(material: THREE.ShaderMaterial, paint: PartPaint): THREE.ShaderMaterial {
  paintByMaterial.set(material, paint);
  return material;
}

function applyPaint(shader: Parameters<THREE.Material['onBeforeCompile']>[0],
  paint: PartPaint, source: THREE.ShaderMaterial): void {
  Object.assign(shader.uniforms, source.uniforms);
  shader.vertexShader = (paint.vertex ?? '') + '\nvarying vec2 partUv;\n' + shader.vertexShader.replace(
    '#include <uv_vertex>', `#include <uv_vertex>\n partUv = ${paint.vertex ? 'getPartUv()' : 'uv'};`);
  shader.fragmentShader = 'varying vec2 partUv;\n' + paint.glsl + '\n' + shader.fragmentShader.replace(
    '#include <map_fragment>', `#include <map_fragment>\n diffuseColor *= ${paint.sample};`);
}

type Source = THREE.MeshBasicMaterial | THREE.MeshStandardMaterial | THREE.ShaderMaterial;
interface Variant {
  physical: THREE.MeshPhysicalMaterial;
  depth?: THREE.MeshDepthMaterial;
  distance?: THREE.MeshDistanceMaterial;
  dispose: () => void;
}

export class PetPartMaterials {
  constructor(private readonly highSun: THREE.IUniform<number>) {}

  private readonly variants = new Map<Source, Variant>();
  private readonly originals = new WeakMap<THREE.Mesh, {
    material: Source; cast: boolean; receive: boolean; depth?: THREE.Material; distance?: THREE.Material;
  }>();

  setRendering(root: THREE.Object3D, enabled: boolean, sky: THREE.Texture | undefined, intensity: number): void {
    root.traverse(mesh => {
      if (!(mesh instanceof THREE.Mesh)) return;
      const original = this.originals.get(mesh);
      if (!enabled) {
        if (original) {
          mesh.material = original.material;
          mesh.castShadow = original.cast;
          mesh.receiveShadow = original.receive;
          mesh.customDepthMaterial = original.depth;
          mesh.customDistanceMaterial = original.distance;
          this.originals.delete(mesh);
        }
        return;
      }
      const source = mesh.material;
      // Leave screen-space indicators, effect planes and the physical coat alone.
      if (original || mesh.userData.ignorePartLighting || !source.depthTest
        || source instanceof THREE.MeshPhysicalMaterial) return;
      if (!(source instanceof THREE.MeshBasicMaterial || source instanceof THREE.MeshStandardMaterial
        || source instanceof THREE.ShaderMaterial)) return;
      if (source instanceof THREE.ShaderMaterial && !source.uniforms.uBase && !source.uniforms.uMap
        && !paintByMaterial.has(source)) return;
      const variant = this.variants.get(source) ?? this.create(source);
      this.originals.set(mesh, { material: source, cast: mesh.castShadow, receive: mesh.receiveShadow,
        depth: mesh.customDepthMaterial, distance: mesh.customDistanceMaterial });
      variant.physical.envMap = sky ?? null;
      variant.physical.envMapIntensity = intensity;
      mesh.material = variant.physical;
      mesh.castShadow = mesh.userData.castPartShadow !== false;
      mesh.customDepthMaterial = mesh.castShadow ? variant.depth : undefined;
      mesh.customDistanceMaterial = mesh.castShadow ? variant.distance : undefined;
      mesh.receiveShadow = true;
    });
  }

  private create(source: Source): Variant {
    const standard = source instanceof THREE.MeshStandardMaterial ? source : undefined;
    const surface = source instanceof THREE.ShaderMaterial ? undefined : source;
    const custom = source instanceof THREE.ShaderMaterial ? source : undefined;
    const uniforms = custom?.uniforms;
    const paint = paintByMaterial.get(source);
    const spec = uniforms?.uSpec?.value ?? 0.15;
    const physical = new THREE.MeshPhysicalMaterial({
      roughness: standard?.roughness ?? source.userData.roughness
        ?? (paint?.masked ? 0.22 : THREE.MathUtils.clamp(0.92 - spec, 0.18, 0.9)),
      metalness: standard?.metalness ?? source.userData.metalness ?? 0,
      vertexColors: source.vertexColors,
      side: source.side, shadowSide: THREE.DoubleSide,
      transparent: source.transparent, opacity: source.opacity,
      depthTest: source.depthTest, depthWrite: source.depthWrite,
      polygonOffset: source.polygonOffset, polygonOffsetFactor: source.polygonOffsetFactor,
      polygonOffsetUnits: source.polygonOffsetUnits,
      alphaTest: source.transparent ? 0.008 : source.alphaTest,
      map: surface?.map ?? (paint ? null : uniforms?.uMap?.value ?? null),
    });
    if (paint?.key === 'eye') {
      physical.specularIntensity = 0;
      physical.clearcoat = 0.65;
      physical.clearcoatRoughness = 0.16;
    }
    // Skin changes and LED animations update the same linear color in both modes.
    physical.color = surface?.color ?? uniforms?.uBase?.value ?? physical.color;
    if (standard) {
      physical.emissive = standard.emissive;
      physical.emissiveIntensity = standard.emissiveIntensity;
      physical.emissiveMap = standard.emissiveMap;
    } else if (surface && source.userData.emissiveIntensity) {
      physical.emissive = surface.color;
      physical.emissiveIntensity = source.userData.emissiveIntensity;
    } else if (uniforms?.uGlow) {
      physical.emissive = uniforms.uGlow.value;
      physical.emissiveIntensity = uniforms.uGlowAmt.value;
    }
    physical.onBeforeRender = () => {
      physical.opacity = source.opacity;
      if (standard) {
        // The fishing rod changes finish without replacing its source material.
        physical.roughness = standard.roughness;
        physical.metalness = standard.metalness;
        physical.emissiveIntensity = standard.emissiveIntensity;
      }
      if (uniforms?.uGlowAmt) physical.emissiveIntensity = uniforms.uGlowAmt.value;
      if (!paint && uniforms?.uMap) physical.map = uniforms.uMap.value;
    };
    physical.customProgramCacheKey = () => paint?.key ?? 'pet-part';
    physical.onBeforeCompile = shader => {
      shader.fragmentShader = contactSoftShadows(shader.fragmentShader);
      if (paint && custom) applyPaint(shader, paint, custom);
      if (paint?.key === 'eye') {
        // The iris follows the face patch. Only the reflective cornea has a domed normal.
        shader.vertexShader = 'varying vec3 corneaNormal;\n' + shader.vertexShader.replace(
          '#include <uv_vertex>', `#include <uv_vertex>
          corneaNormal = normalMatrix * vec3((uv * 2.0 - 1.0) * 1.25, 1.0);`);
        shader.uniforms.uHighSun = this.highSun;
        shader.fragmentShader = 'varying vec3 corneaNormal;\nuniform float uHighSun;\n' + shader.fragmentShader
          .replace('#include <clearcoat_normal_fragment_maps>', 'clearcoatNormal = normalize(corneaNormal);')
          .replace('#include <tonemapping_fragment>', `#include <tonemapping_fragment>\n${daylightPigment}`);
      }
    };
    let depth: THREE.MeshDepthMaterial | undefined;
    if (paint?.masked || (source.transparent && surface?.map)) {
      depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      depth.customProgramCacheKey = () => paint?.key ?? 'pet-decal';
      depth.onBeforeCompile = shader => {
        if (paint && custom) applyPaint(shader, paint, custom);
        // Opacity also animates between frames (especially for blush).
        shader.uniforms.partOpacity = { get value() { return source.opacity; } };
        shader.fragmentShader = 'uniform float partOpacity;\n' + shader.fragmentShader.replace(
          '#include <alphatest_fragment>', 'if (diffuseColor.a * partOpacity < 0.15) discard;');
      };
    }
    const distance = depth ? new THREE.MeshDistanceMaterial() : undefined;
    if (depth && distance) {
      distance.customProgramCacheKey = depth.customProgramCacheKey;
      distance.onBeforeCompile = depth.onBeforeCompile;
    }
    const dispose = () => {
      source.removeEventListener('dispose', dispose);
      physical.dispose();
      depth?.dispose();
      distance?.dispose();
      this.variants.delete(source);
    };
    source.addEventListener('dispose', dispose);
    const variant = { physical, depth, distance, dispose };
    this.variants.set(source, variant);
    return variant;
  }

  setEnvironment(sky: THREE.Texture, intensity: number): void {
    for (const { physical } of this.variants.values()) {
      physical.envMap = sky;
      physical.envMapIntensity = intensity;
    }
  }

  dispose(): void {
    for (const variant of this.variants.values()) variant.dispose();
  }
}
