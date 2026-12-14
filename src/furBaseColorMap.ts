import * as THREE from 'three';
import type { FurPart } from './furShader3d';

/** Bake the existing coat pattern into unlit sRGB, independent of pose and studio lights. */
export class FurBaseColorMap {
  readonly target: THREE.WebGLRenderTarget;
  private readonly camera = new THREE.Camera();
  private readonly scene = new THREE.Scene();
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly plane: THREE.PlaneGeometry;
  private readonly useRestMesh: boolean;

  constructor(part: FurPart, defines: Record<string, number>, pattern: string,
    palette: Record<string, THREE.IUniform>, fibers: THREE.Texture) {
    this.useRestMesh = part === 'CAT_BODY' || part === 'QUADRUPED' || part === 'EAR';
    const size = part === 'CAT_BODY' || part === 'QUADRUPED' ? 1024 : part === 'PAW' ? 4 : 256;
    this.target = new THREE.WebGLRenderTarget(size, size, {
      colorSpace: THREE.SRGBColorSpace, depthBuffer: false, generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    this.target.texture.name = `Fur base color · ${part}${defines.LEFT ? ' left' : ''}`;
    if (this.useRestMesh) this.target.texture.wrapS = THREE.RepeatWrapping;
    this.plane = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.ShaderMaterial({
      defines: { ...defines, FUR_COLOR_BAKE: 1 }, uniforms: { ...palette, uFiberNormal: { value: fibers } },
      side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: `
        attribute vec3 rest;
        varying vec3 vRest, vFurNormal;
        varying float vAlong;
        varying vec2 vBakeUv;
        #ifdef QUADRUPED
          attribute vec4 quadPart;
          varying vec4 vQuadPart;
        #endif
        void main() {
          vRest = rest;
          vFurNormal = normal;
          vAlong = uv.y;
          vBakeUv = uv;
          #ifdef QUADRUPED
            vQuadPart = quadPart;
          #endif
          gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
        }`,
      fragmentShader: pattern + `
        uniform sampler2D uFiberNormal;
        void main() {
          vec3 p = vRest;
          #ifdef CAT_BODY
            float angle = 6.2831853 * vBakeUv.x;
            vec2 pigmentUv = vBakeUv * vec2(6.0, 5.0) + vec2(
              sin(angle) * (0.44 * p.y + 0.85 * smoothstep(1.14, 1.55, p.y))
              + 0.08 * sin(3.0 * angle + 5.0 * p.y), 1.25 * p.y);
            p += (texture2D(uFiberNormal, pigmentUv).a - 0.5) * vec3(0.024, 0.020, 0.0);
          #endif
          gl_FragColor = vec4(furBaseColor(p), 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(this.plane, material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  render(renderer: THREE.WebGLRenderer, geometry: THREE.BufferGeometry): void {
    this.mesh.geometry = this.useRestMesh ? geometry : this.plane;
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.target.dispose();
    this.mesh.material.dispose();
    this.plane.dispose();
  }
}
