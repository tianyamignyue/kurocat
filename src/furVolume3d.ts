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
  const earHeights: number[] = [];
  const lengths = source.getAttribute('along');
  const first = lathe ? 1 : 0, end = lathe ? rows - 1 : rows;
  const columnStep = lathe && !ear && columns > 20 ? 2 : 1;
  for (let col = 0; col < columns; col += columnStep) {
    for (let row = first; row < end; row++) {
      const src = lathe ? col * rows + row : row * (columns + 1) + col;
      const start = roots.length * 2;
      roots.push(src);
      for (const depth of [0, 1]) {
        uvs.push(row / (rows - 1) * repeats + col * 0.618034, depth);
        if (lengths) along.push(lengths.getX(src));
        if (ear) earHeights.push(uv.getY(src));
      }
      if (row > first) indices.push(start - 2, start - 1, start, start, start - 1, start + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(roots.length * 6), 3);
  const normals = new THREE.BufferAttribute(new Float32Array(roots.length * 6), 3);
  if (!lathe && !sphere) {
    positions.setUsage(THREE.DynamicDrawUsage);
    normals.setUsage(THREE.DynamicDrawUsage);
  }
  geo.setAttribute('position', positions);
  geo.setAttribute('rest', positions);
  geo.setAttribute('normal', normals);
  if (along.length) geo.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
  if (ear) geo.setAttribute('earHeight', new THREE.Float32BufferAttribute(earHeights, 1));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  const p = source.getAttribute('position'), n = source.getAttribute('normal');
  function sync() {
    for (let i = 0; i < roots.length; i++) {
      const j = roots[i], v = i * 2;
      positions.setXYZ(v, p.getX(j), p.getY(j), p.getZ(j));
      normals.setXYZ(v, n.getX(j), n.getY(j), n.getZ(j));
      positions.copyAt(v + 1, positions, v);
      normals.copyAt(v + 1, normals, v);
    }
    positions.needsUpdate = true;
    normals.needsUpdate = true;
  }
  sync();
  return { geo, sync };
}

export class FurDetail {
  private strips: ReturnType<typeof makeFins>;
  private readonly fins: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private shells?: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor(private readonly body: THREE.Mesh, private readonly defines: Record<string, number>,
    private readonly vertexInputs: string, private readonly furPattern: string,
    private readonly palette: Record<string, THREE.IUniform>, private readonly baseFibers: THREE.Texture,
    private readonly tiles: FurDetailTiles, private readonly armRootPush: string) {
    this.strips = this.makeStrips();
    this.fins = new THREE.Mesh(this.strips.geo, this.material(true));
    this.fins.name = 'Fur fins';
    this.fins.renderOrder = body.renderOrder + 0.3;
    this.fins.layers.mask = body.layers.mask;
    this.fins.frustumCulled = false;
    body.add(this.fins);
  }

  private makeStrips() {
    const geometry = this.body.geometry;
    if (this.defines.CAT_BODY) return makeFins(geometry, 8);
    // The side-view hairs lean toward decreasing U. Point them toward the tail tip.
    if (this.defines.TAIL && !(geometry instanceof THREE.SphereGeometry)) return makeFins(geometry, -5);
    if (this.defines.EAR) return makeFins(geometry, -2, true);
    return makeFins(geometry, 1.4);
  }

  setMode(mode: FurDetailMode): void {
    if (!this.fins.visible && mode !== 'base') this.strips.sync();
    this.fins.visible = mode !== 'base';
    if (mode === 'shells' && !this.shells) {
      const mesh = new THREE.InstancedMesh(this.body.geometry, this.material(false), 2);
      // The vertex shader applies instance scale to pile height alone. Draw inner first.
      mesh.setMatrixAt(0, new THREE.Matrix4().makeScale(0.34, 0.34, 0.34));
      mesh.setMatrixAt(1, new THREE.Matrix4().makeScale(0.94, 0.94, 0.94));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.name = 'Fur shells';
      mesh.renderOrder = this.body.renderOrder + 0.1;
      mesh.layers.mask = this.body.layers.mask;
      mesh.frustumCulled = false;
      this.body.add(mesh);
      this.shells = mesh;
    }
    if (this.shells) this.shells.visible = mode === 'shells';
  }

  syncMovingRoots(): void {
    if (this.fins.visible) this.strips.sync();
  }

  updateGeometry(): void {
    this.fins.geometry.dispose();
    this.strips = this.makeStrips();
    this.fins.geometry = this.strips.geo;
    if (this.shells) this.shells.geometry = this.body.geometry;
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

  private material(fin: boolean): THREE.ShaderMaterial {
    const cap = !!(this.defines.TAIL || this.defines.ARM) && this.body.geometry instanceof THREE.SphereGeometry;
    const mat = new THREE.ShaderMaterial({
      defines: { ...this.defines, ...(fin && { FUR_FIN: 1 }), ...(cap && { LIMB_CAP: 1 }) },
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...this.palette,
        uTile: { value: this.tiles.get(fin) }, uBaseFibers: { value: this.baseFibers } },
      lights: true, transparent: true, depthWrite: false,
      side: fin ? THREE.DoubleSide : THREE.FrontSide,
      vertexShader: this.vertexInputs + `
        #if defined(EAR) && defined(FUR_FIN)
          attribute float earHeight;
        #endif
        varying vec2 vFiberUv;
        #if defined(CAT_BODY) && !defined(FUR_FIN)
          varying vec2 vPigmentUv;
        #endif
        #ifndef FUR_FIN
          varying float vDepth;
        #endif
        varying vec3 vEye;
        void main() {
          setFurCoordinates();
          vec3 p = position, n = normal;
          #if defined(CAT_BODY) && !defined(FUR_FIN)
            if (uv.x < 0.0001 || uv.x > 0.9999) n.x = 0.0;
            if (dot(rest.xz, rest.xz) < 0.000001) n = vec3(0, rest.y > 1.0 ? 1.0 : -1.0, 0);
          #endif
          #ifdef CAT_BODY
            float face = smoothstep(1.2, 1.5, p.y) * smoothstep(0.24, 0.45, p.z);
            float crown = smoothstep(1.72, 1.94, p.y);
            float pile = mix(0.026, 0.010, face) * mix(1.0, 0.30, crown);
            // The lower flank rests on the hind paws in the seated and sleeping poses.
            pile *= smoothstep(0.08, 0.29, p.y);
          #elif defined(EAR)
            float pile = mix(0.013, 0.006, smoothstep(0.35, 0.86, normal.z));
            // Taper before the meridians meet; a full pile at the pole splits the ear tip.
            #ifdef FUR_FIN
              pile *= 1.0 - smoothstep(0.78, 0.97, earHeight);
            #else
              pile *= 1.0 - smoothstep(0.78, 0.97, uv.y);
            #endif
          #elif defined(PAW)
            // Paws are unit spheres scaled separately along each axis.
            float top = smoothstep(0.22, 0.84, normal.y);
            float pile = 0.078 * (1.0 - 0.88 * top) * smoothstep(-0.22, 0.12, p.y);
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
            float h = uv.y;
            vFiberUv = uv;
          #else
            float h = instanceMatrix[0][0];
            vDepth = h;
          #endif
          #if defined(CAT_BODY) && !defined(FUR_FIN)
            float angle = 6.2831853 * uv.x;
            vFiberUv = vec2(uv.x * 9.0 + 0.40 * p.y * sin(angle), uv.y * 5.0);
            vPigmentUv = uv * vec2(6.0, 5.0) + vec2(sin(angle) * (0.44 * p.y
              + 0.85 * smoothstep(1.14, 1.55, p.y)) + 0.08 * sin(3.0 * angle + 5.0 * p.y), 1.25 * p.y);
          #elif !defined(FUR_FIN)
            vFiberUv = uv * vec2(3.0, 2.0);
            #if defined(TAIL) && !defined(LIMB_CAP)
              vFiberUv = uv * vec2(2.0, 6.0);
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
          #endif
          vec3 flow = down - n * dot(n, down);
          vec3 growth = n + flow * 0.85;
          #ifdef CAT_BODY
            growth = mix(growth, 0.50 * n + flow * 2.6, crown);
            vec3 unused = position;
            deformFur(unused, growth);
          #endif
          deformFur(p, n);
          p += pile * h * growth;
          vec4 mv = modelViewMatrix * vec4(p, 1);
          #ifdef ARM
            ${this.armRootPush}
          #endif
          vFurNormal = normalize(normalMatrix * n);
          vEye = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: this.furPattern + `
        #include <common>
        #include <lights_pars_begin>
        varying vec2 vFiberUv;
        #if defined(CAT_BODY) && !defined(FUR_FIN)
          varying vec2 vPigmentUv;
          uniform sampler2D uBaseFibers;
        #endif
        varying vec3 vEye;
        uniform sampler2D uTile;
        #ifndef FUR_FIN
          varying float vDepth;
        #endif
        void main() {
          vec3 n = normalize(vFurNormal);
          float facing = abs(dot(n, normalize(vEye)));
          #ifdef FUR_FIN
            float sampleCoverage = texture2D(uTile, vFiberUv).r;
            float coverage = mix(1.0, sampleCoverage, smoothstep(0.02, 0.32, vFiberUv.y));
            float alpha = coverage * (1.0 - smoothstep(0.12, 0.39, facing));
          #else
            float density = texture2D(uTile, vFiberUv).r;
            #ifdef CAT_BODY
              // Cross the lathe pole with a planar patch combed from forehead to nape.
              float crown = smoothstep(1.79, 1.94, vRest.y);
              vec2 crownUv = vRest.xz * vec2(4.2, 3.1);
              crownUv.x += 0.8 * vRest.x * vRest.z;
              crownUv.y += 0.024 * vDepth;
              density = mix(density, texture2D(uTile, crownUv).r, crown);
            #endif
            float cutoff = 0.10 + vDepth * 0.22;
            float alpha = smoothstep(cutoff, cutoff + 0.34, density)
              * mix(0.63, 0.82, 1.0 - facing);
            #ifdef CAT_BODY
              alpha *= max(crown, smoothstep(0.05, 0.26, length(vRest.xz)));
            #endif
          #endif
          if (alpha < 0.012) discard;
          vec3 light = vec3(0.0);
          #if NUM_DIR_LIGHTS > 0
          for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
            light += directionalLights[i].color * max(dot(n, directionalLights[i].direction), 0.0);
          }
          #endif
          vec3 root = vRest;
          #if defined(CAT_BODY) && !defined(FUR_FIN)
            root += (texture2D(uBaseFibers, vPigmentUv).a - 0.5) * vec3(0.024, 0.020, 0.0);
          #endif
          vec3 coat = furBaseColor(root);
          vec3 color = coat * (0.79 + 0.22 * light / (1.0 + light)) + 0.0028 * light;
          #ifndef FUR_FIN
            // Shadow the underfur and let only exposed tips catch the portrait lights.
            color *= mix(0.81, 1.08, vDepth);
            color += 0.014 * vDepth * vDepth * density * light / (1.0 + light);
          #endif
          gl_FragColor = vec4(color, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    mat.forceSinglePass = true;
    return mat;
  }
}
