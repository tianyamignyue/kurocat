import * as THREE from 'three';

export type FurDetailMode = 'base' | 'fins' | 'shells';

// Both tiles are rooted in the coat. The side view resolves individual tapered
// tips, while the top view stores a height field shared by all shell slices.
function makeFiberTile(fin: boolean): THREE.DataTexture {
  const w = 256, h = fin ? 64 : 256;
  const pixels = new Uint8Array(w * h * 4);
  let seed = 43117;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const count = fin ? 696 : 3200;
  for (let i = 0; i < count; i++) {
    const x0 = random() * w, y0 = fin ? 0 : random() * h;
    const length = fin ? 16 + 47 * random() ** 1.6 : 7 + random() * 18;
    const lean = fin ? -0.32 - random() * 0.96 : (random() - 0.5) * 0.24;
    const strength = fin ? 0.7 + 0.3 * random() : 0.36 + 0.64 * random();
    const radius = fin ? 1.3 + random() : 0.9 + random();
    for (let y = Math.ceil(y0); y < y0 + length; y++) {
      const t = (y - y0) / length;
      const cx = x0 + lean * length * t * (0.7 + 0.3 * t);
      const width = radius * (1 - 0.78 * t);
      const weight = fin ? strength : strength * Math.sin(Math.PI * t);
      for (let x = Math.floor(cx - width); x <= cx + width; x++) {
        const idx = 4 * ((y % h) * w + ((x % w + w) % w));
        const value = 255 * weight * Math.max(0, 1 - Math.abs(x - cx) / (width + 0.25));
        pixels[idx] = Math.max(pixels[idx], value);
      }
    }
  }
  const tex = new THREE.DataTexture(pixels, w, h);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = fin ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export class FurDetailTiles {
  private fin?: THREE.DataTexture;
  private shell?: THREE.DataTexture;

  get(fin: boolean): THREE.DataTexture {
    return fin ? (this.fin ??= makeFiberTile(true)) : (this.shell ??= makeFiberTile(false));
  }

  dispose(): void {
    this.fin?.dispose();
    this.shell?.dispose();
  }
}

// Lathed ears/body store one meridian at a time. Spheres and animated tubes
// store one ring at a time. Root indices stay fixed as tube vertices move.
function makeFins(source: THREE.BufferGeometry, repeats: number, ear = false) {
  const lathe = source instanceof THREE.LatheGeometry;
  const sphere = source instanceof THREE.SphereGeometry;
  const uv = source.getAttribute('uv');
  let columns: number, rows: number;
  if (lathe) {
    columns = source.parameters.segments;
    rows = source.parameters.points.length;
  } else if (sphere) {
    columns = source.parameters.widthSegments;
    rows = source.parameters.heightSegments + 1;
  } else {
    let stride = 1;
    while (stride < uv.count && uv.getY(stride) === uv.getY(0)) stride++;
    columns = stride - 1;
    rows = uv.count / stride;
  }
  const roots: number[] = [], uvs: number[] = [], indices: number[] = [], along: number[] = [];
  const fiberUvs: number[] = [];
  const lengths = source.getAttribute('along');
  const first = lathe ? 1 : 0, end = lathe ? rows - 1 : rows;
  const columnStep = lathe && !ear && columns > 20 ? 2 : 1;
  for (let col = 0; col < columns; col += columnStep) {
    for (let row = first; row < end; row++) {
      const src = lathe ? col * rows + row : row * (columns + 1) + col;
      const start = roots.length * 2;
      roots.push(src);
      for (const depth of [0, 1]) {
        uvs.push(uv.getX(src), uv.getY(src));
        fiberUvs.push(row / (rows - 1) * repeats + col * 0.618034, depth);
        if (lengths) along.push(lengths.getX(src));
      }
      if (row > first) indices.push(start - 2, start - 1, start, start, start - 1, start + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(roots.length * 6), 3);
  const normals = new THREE.BufferAttribute(new Float32Array(roots.length * 6), 3);
  // A fin has one root UV at both ends of each hair. Supply the surface tangent
  // explicitly so the normal map does not derive its frame from a collapsed UV.
  const tangents = new THREE.BufferAttribute(new Float32Array(roots.length * 8), 4);
  if (!lathe && !sphere) {
    positions.setUsage(THREE.DynamicDrawUsage);
    normals.setUsage(THREE.DynamicDrawUsage);
    tangents.setUsage(THREE.DynamicDrawUsage);
  }
  geo.setAttribute('position', positions);
  geo.setAttribute('rest', positions);
  geo.setAttribute('normal', normals);
  geo.setAttribute('tangent', tangents);
  if (along.length) geo.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
  geo.setAttribute('fiberUv', new THREE.Float32BufferAttribute(fiberUvs, 2));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  const p = source.getAttribute('position'), n = source.getAttribute('normal');
  const root = new THREE.Vector3(), normal = new THREE.Vector3();
  const tangent = new THREE.Vector3(), bitangent = new THREE.Vector3();
  const uStep = lathe ? rows : 1, vStep = lathe ? 1 : columns + 1;
  function sync() {
    for (let i = 0; i < roots.length; i++) {
      const j = roots[i], v = i * 2;
      positions.setXYZ(v, p.getX(j), p.getY(j), p.getZ(j));
      normals.setXYZ(v, n.getX(j), n.getY(j), n.getZ(j));
      root.fromBufferAttribute(p, j);
      normal.fromBufferAttribute(n, j);
      tangent.fromBufferAttribute(p, j + uStep).sub(root);
      tangent.addScaledVector(normal, -tangent.dot(normal));
      if (tangent.lengthSq() < 1e-12) {
        tangent.set(Math.abs(normal.y) > 0.9 ? 1 : 0, Math.abs(normal.y) > 0.9 ? 0 : 1, 0).cross(normal);
      }
      tangent.normalize();
      const row = lathe ? j % rows : Math.floor(j / (columns + 1));
      const neighbor = row + 1 < rows ? j + vStep : j - vStep;
      bitangent.fromBufferAttribute(p, neighbor).sub(root);
      const sign = normal.cross(tangent).dot(bitangent) * (uv.getY(neighbor) - uv.getY(j));
      tangents.setXYZW(v, tangent.x, tangent.y, tangent.z, sign < 0 ? -1 : 1);
      tangents.copyAt(v + 1, tangents, v);
      positions.copyAt(v + 1, positions, v);
      normals.copyAt(v + 1, normals, v);
    }
    positions.needsUpdate = true;
    normals.needsUpdate = true;
    tangents.needsUpdate = true;
  }
  sync();
  return { geo, sync };
}

export class FurDetail {
  private strips: ReturnType<typeof makeFins>;
  private readonly fins: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  private shells?: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  constructor(private readonly body: THREE.Mesh, private readonly coat: THREE.MeshPhysicalMaterial,
    private readonly tiles: FurDetailTiles) {
    this.strips = this.makeStrips();
    this.fins = new THREE.Mesh(this.strips.geo, this.material(true));
    this.fins.name = 'Fur fins';
    this.fins.receiveShadow = true;
    this.fins.renderOrder = body.renderOrder + 0.3;
    this.fins.layers.mask = body.layers.mask;
    this.fins.frustumCulled = false;
    body.add(this.fins);
  }

  private makeStrips() {
    const geometry = this.body.geometry;
    if (this.coat.defines?.CAT_BODY) return makeFins(geometry, 8);
    // The side-view hairs lean toward decreasing U. Point them toward the tail tip.
    if (this.coat.defines?.TAIL && !(geometry instanceof THREE.SphereGeometry)) return makeFins(geometry, -2.8);
    if (this.coat.defines?.ARM && !(geometry instanceof THREE.SphereGeometry)) return makeFins(geometry, -1.4);
    if (this.coat.defines?.EAR) return makeFins(geometry, -2, true);
    return makeFins(geometry, 1.4);
  }

  setMode(mode: FurDetailMode): void {
    if (!this.fins.visible && mode !== 'base') this.strips.sync();
    this.fins.visible = mode !== 'base';
    if (mode === 'shells' && !this.shells) {
      const mesh = new THREE.InstancedMesh(this.shellGeometry(), this.material(false), 2);
      mesh.name = 'Fur shells';
      mesh.receiveShadow = true;
      mesh.renderOrder = this.body.renderOrder + 0.1;
      mesh.layers.mask = this.body.layers.mask;
      mesh.frustumCulled = false;
      this.body.add(mesh);
      this.shells = mesh;
    }
    if (this.shells) this.shells.visible = mode === 'shells';
  }

  private shellGeometry(): THREE.BufferGeometry {
    const geometry = this.body.geometry;
    if (!geometry.hasAttribute('furDepth')) {
      geometry.setAttribute('furDepth', new THREE.InstancedBufferAttribute(new Float32Array([0.34, 0.94]), 1));
    }
    return geometry;
  }

  setEnvironmentIntensity(intensity: number): void {
    this.fins.material.envMapIntensity = intensity;
    if (this.shells) this.shells.material.envMapIntensity = intensity;
  }

  setEnvironmentMap(texture: THREE.Texture): void {
    this.fins.material.envMap = texture;
    if (this.shells) this.shells.material.envMap = texture;
  }

  syncMovingRoots(): void {
    if (this.fins.visible) this.strips.sync();
  }

  updateGeometry(): void {
    this.fins.geometry.dispose();
    this.strips = this.makeStrips();
    this.fins.geometry = this.strips.geo;
    if (this.shells) this.shells.geometry = this.shellGeometry();
  }

  dispose(): void {
    this.fins.geometry.dispose();
    this.fins.removeFromParent();
    this.fins.material.dispose();
    if (this.shells) {
      this.shells.removeFromParent();
      this.shells.material.dispose();
      this.shells.dispose();
    }
  }

  private material(fin: boolean): THREE.MeshPhysicalMaterial {
    const mat = this.coat.clone();
    const cap = this.body.geometry instanceof THREE.SphereGeometry && (this.coat.defines?.TAIL || this.coat.defines?.ARM);
    mat.defines = { ...this.coat.defines, ...(fin ? { FUR_FIN: 1 } : { FUR_SHELL: 1 }) };
    if (cap) mat.defines.LIMB_CAP = 1;
    mat.depthWrite = false;
    mat.side = fin ? THREE.DoubleSide : THREE.FrontSide;
    mat.forceSinglePass = true;
    mat.onBeforeCompile = (shader, renderer) => {
      this.coat.onBeforeCompile(shader, renderer);
      shader.uniforms.uTile = { value: this.tiles.get(fin) };
      const varyings = `
        varying vec2 vFiberUv;
        #ifdef FUR_SHELL
          varying float vDepth;
        #endif
      `;
      shader.vertexShader = varyings + `
        #ifdef FUR_FIN
          attribute vec2 fiberUv;
        #else
          attribute float furDepth;
        #endif
      ` + shader.vertexShader.replace('#include <morphtarget_vertex>', `
        {
          vec3 p = position, n = normal;
          #ifdef CAT_BODY
            float face = smoothstep(1.2, 1.5, p.y) * smoothstep(0.24, 0.45, p.z);
            float crown = smoothstep(1.72, 1.94, p.y);
            float pile = mix(0.026, 0.010, face) * mix(1.0, 0.30, crown);
            // The lower flank rests on the hind paws in the seated and sleeping poses.
            pile *= smoothstep(0.08, 0.29, p.y);
          #elif defined(EAR)
            float pile = mix(0.013, 0.006, smoothstep(0.35, 0.86, normal.z));
            // Taper before the meridians meet; a full pile at the pole splits the ear tip.
            pile *= 1.0 - smoothstep(0.78, 0.97, uv.y);
          #elif defined(PAW)
            // Paws are unit spheres scaled separately along each axis.
            float top = smoothstep(0.22, 0.84, normal.y);
            float pile = mix(0.058, 0.046, top) * smoothstep(-0.24, 0.08, p.y);
            #ifdef FUR_FIN
              // Keep isolated silhouette hairs inside the soft outer coat.
              pile *= 0.58;
            #endif
          #elif defined(ARM) && !defined(LIMB_CAP)
            float armCoat = smoothstep(0.0, 0.28, along) * (1.0 - smoothstep(0.80, 1.0, along));
            float pile = mix(0.0088, 0.017, armCoat);
          #elif defined(TAIL) && !defined(LIMB_CAP)
            // Keep the coat flush at the root and blend into the rounded tip cap.
            float tailCoat = smoothstep(0.04, 0.35, along) * (1.0 - smoothstep(0.86, 1.0, along));
            float pile = mix(0.011, 0.023, tailCoat);
          #else
            float pile = 0.011;
            #ifdef ARM
              pile *= 0.80;
            #endif
            #ifdef LIMB_CAP
              pile /= max(0.001, length(modelMatrix[0].xyz));
            #endif
          #endif
          #ifdef FUR_FIN
            float h = 0.68 * fiberUv.y;
            vFiberUv = fiberUv;
          #else
            float h = furDepth;
            vDepth = h;
          #endif
          #if defined(CAT_BODY) && !defined(FUR_FIN)
            vFiberUv = vNormalMapUv * vec2(1.5, 0.88);
          #elif !defined(FUR_FIN)
            vFiberUv = uv * vec2(3.0, 2.0);
            #if defined(TAIL) && !defined(LIMB_CAP)
              // Shift the outer slice toward the tip, along increasing tube V.
              vFiberUv = uv * vec2(2.0, 3.0) - vec2(0.0, h * tailCoat * 0.035);
            #elif defined(ARM) && !defined(LIMB_CAP)
              vFiberUv = uv * vec2(1.6, 1.8) - vec2(0.0, h * armCoat * 0.026);
            #elif defined(PAW)
              vFiberUv = uv * vec2(1.8, 1.4);
            #endif
            vFiberUv.y -= h * 0.012;
          #endif
          n = normalize(n);
          vec3 down = vec3(0, -1, 0);
          #ifdef CAT_BODY
            // The forehead fans toward both cheeks and the crown lies toward the nape.
            down = mix(down, vec3(1.4 * rest.x, -0.30, -1.0), smoothstep(1.43, 1.88, rest.y));
          #elif defined(EAR)
            down.y = sign(rest.y);
          #elif defined(PAW)
            down = vec3(0, 0, 1);
          #elif defined(ARM) || defined(TAIL)
            down = vec3(0);
            #if defined(TAIL) && defined(FUR_FIN) && !defined(LIMB_CAP)
              // Fin tangents follow the circumference of the animated tube.
              down = cross(n, tangent.xyz) * tailCoat;
            #elif defined(ARM) && defined(FUR_FIN) && !defined(LIMB_CAP)
              down = cross(n, tangent.xyz) * armCoat;
            #endif
          #endif
          vec3 flow = down - n * dot(n, down);
          vec3 growth = n + flow * 0.85;
          #ifdef CAT_BODY
            growth = mix(growth, 0.50 * n + flow * 2.6, crown);
            vec3 unused = position;
            deformFur(unused, growth);
          #endif
          transformed += pile * h * growth;
        }
        #include <morphtarget_vertex>
      `);
      shader.fragmentShader = varyings + 'uniform sampler2D uTile;\n' + shader.fragmentShader
        .replace('#include <alphamap_fragment>', `
          float layerFacing = abs(dot(normalize(vFurNormal), normalize(vViewPosition)));
          #ifdef FUR_FIN
            float sampleCoverage = texture2D(uTile, vFiberUv).r;
            float coverage = mix(1.0, sampleCoverage, smoothstep(0.02, 0.32, vFiberUv.y));
            float tipFade = 1.0 - smoothstep(0.40, 1.0, vFiberUv.y);
            #if defined(TAIL) && !defined(LIMB_CAP)
              // Break up the fringe into uneven locks that survive texture minification.
              float phase = 6.2831853 * vFiberUv.x;
              float lock = 0.5 + 0.5 * sin(5.0 * phase + 1.2 * sin(2.0 * phase));
              tipFade = 1.0 - smoothstep(0.30 + 0.35 * lock, 0.65 + 0.35 * lock, vFiberUv.y);
            #endif
            float alpha = coverage * tipFade * (1.0 - smoothstep(0.12, 0.39, layerFacing));
          #else
            float density = texture2D(uTile, vFiberUv).r;
            #ifdef CAT_BODY
              // Cross the lathe pole with a planar patch combed from forehead to nape.
              float crownMask = crownBlend(vRest);
              density = mix(density, texture2D(uTile, crownUv(vRest) + vec2(0.0, 0.024 * vDepth)).r, crownMask);
            #endif
            float cutoff = 0.10 + vDepth * 0.22;
            float alpha = smoothstep(cutoff, cutoff + 0.34, density)
              * mix(0.63, 0.82, 1.0 - layerFacing);
            #ifdef CAT_BODY
              alpha *= max(crownMask, smoothstep(0.05, 0.26, length(vRest.xz)));
            #endif
          #endif
          if (alpha < 0.012) discard;
          diffuseColor.a *= alpha;
        `);
      if (fin) {
        // Both sides of a strip shade with the outward coat normal and tangent.
        shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', `
          #undef DOUBLE_SIDED
          #include <normal_fragment_begin>
          #define DOUBLE_SIDED
        `);
      }
    };
    return mat;
  }
}
