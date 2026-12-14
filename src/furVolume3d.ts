import * as THREE from 'three';

export type FurDetailMode = 'base' | 'fins' | 'shells';
export type FiberLighting = 'off' | 'fins' | 'outer';

const shellDepths = [0.125, 0.375, 0.625, 0.875];
const undercoatHeight = 0.55;

function fiberTexture(pixels: Uint8Array, width: number, height: number, fin: boolean): THREE.DataTexture {
  const tex = new THREE.DataTexture(pixels, width, height);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = fin ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// Bake perpendicular views of the same tileable patch of tapered 3D strands.
// Shells sample horizontal slices in RGBA. The fin projects a narrow slab into R.
function bakeFiberPatch(): { fin: THREE.DataTexture; shell: THREE.DataTexture } {
  const shellSize = 128;
  const finWidth = 512, finHeight = 128;
  const shellPixels = new Uint8Array(shellSize * shellSize * 4);
  const finPixels = new Uint8Array(finWidth * finHeight * 4);
  let seed = 43117;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const addCoverage = (pixels: Uint8Array, index: number, alpha: number) => {
    pixels[index] = Math.round(pixels[index] + (255 - pixels[index]) * alpha);
  };

  for (let i = 0; i < 6200; i++) {
    const u = random(), v = random();
    // Neighboring clumps share a growth direction, but their long tips should
    // not line up in rows through the entire side-view projection slab.
    const across = 2 * Math.PI * u, along = 2 * Math.PI * v;
    const tuft = 0.5 + 0.30 * Math.sin(7 * across + 4 * along + 1.7 * Math.sin(3 * along))
      + 0.20 * Math.sin(11 * across - 5 * along + Math.sin(2 * across));
    const guard = random() < 0.20 * tuft;
    const length = guard ? 0.67 + 0.32 * random() : 0.15 + (0.34 + 0.50 * tuft) * random() ** 1.5;
    const leanU = -0.07 - 0.22 * random();
    const leanV = (random() - 0.5) * 0.17;
    const strength = 0.60 + 0.36 * random();
    const radius = 1.3 + 0.9 * random();
    const uAt = (height: number) => u + leanU * height * (0.7 + 0.3 * height / length);
    const vAt = (height: number) => v + leanV * height;

    if (Math.abs(v - 0.5) < 0.27) {
      for (let row = 0; row < length * (finHeight - 1); row++) {
        const height = row / (finHeight - 1);
        const t = height / length;
        const center = uAt(height) * finWidth;
        const width = radius * (1 - 0.72 * t);
        const slab = 1 - THREE.MathUtils.smoothstep(Math.abs(vAt(height) - 0.5), 0.12, 0.19);
        const opacity = strength * slab * (1 - t ** 4);
        for (let x = Math.ceil(center - width); x <= center + width; x++) {
          const index = 4 * (row * finWidth + (x + finWidth) % finWidth);
          addCoverage(finPixels, index, opacity * (1 - Math.abs(x - center) / width));
        }
      }
    }

    for (const [layer, depth] of shellDepths.entries()) {
      // Sample a thin vertical neighborhood to represent hair between the slices.
      for (let offset = -1; offset <= 1; offset++) {
        const height = undercoatHeight * depth + 0.045 * offset;
        if (height > length) continue;
        const t = height / length;
        const cx = uAt(height) * shellSize, cy = vAt(height) * shellSize;
        const width = (0.80 + radius * 0.28) * (1 - 0.45 * t);
        const opacity = strength * (1 - t ** 4) * (offset === 0 ? 0.84 : 0.48);
        for (let y = Math.ceil(cy - width); y <= cy + width; y++) {
          for (let x = Math.ceil(cx - width); x <= cx + width; x++) {
            const distance = Math.hypot(x - cx, y - cy);
            if (distance >= width) continue;
            const index = 4 * (((y + shellSize) % shellSize) * shellSize + (x + shellSize) % shellSize) + layer;
            addCoverage(shellPixels, index, opacity * (1 - distance / width));
          }
        }
      }
    }
  }

  return {
    fin: fiberTexture(finPixels, finWidth, finHeight, true),
    shell: fiberTexture(shellPixels, shellSize, shellSize, false),
  };
}

export class FurDetailTiles {
  private patch?: ReturnType<typeof bakeFiberPatch>;

  get(fin: boolean): THREE.DataTexture {
    const patch = this.patch ??= bakeFiberPatch();
    return fin ? patch.fin : patch.shell;
  }

  dispose(): void {
    this.patch?.fin.dispose();
    this.patch?.shell.dispose();
    this.patch = undefined;
  }
}

// Lathed ears/body store one meridian at a time. Spheres and animated tubes
// store one ring at a time. Root indices stay fixed as tube vertices move.
function makeFins(source: THREE.BufferGeometry, repeats: number) {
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
  const p = source.getAttribute('position'), n = source.getAttribute('normal');
  const edgeLengths = new Float32Array(rows);
  const point = new THREE.Vector3(), previous = new THREE.Vector3();
  for (let col = 0; col < columns; col++) {
    for (let row = 0; row < rows; row++) {
      point.fromBufferAttribute(p, lathe ? col * rows + row : row * (columns + 1) + col);
      edgeLengths[row] = row ? edgeLengths[row - 1] + point.distanceTo(previous) : 0;
      previous.copy(point);
    }
    const uvScale = repeats / Math.max(edgeLengths[rows - 1], 1e-6);
    for (let row = first; row < end; row++) {
      const src = lathe ? col * rows + row : row * (columns + 1) + col;
      const start = roots.length * 2;
      roots.push(src);
      for (const depth of [0, 1]) {
        uvs.push(uv.getX(src), uv.getY(src));
        fiberUvs.push(edgeLengths[row] * uvScale + col * 0.618034, depth);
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
    this.fins.renderOrder = body.renderOrder + 0.1;
    this.fins.layers.mask = body.layers.mask;
    this.fins.frustumCulled = false;
    body.add(this.fins);
  }

  private makeStrips() {
    const geometry = this.body.geometry;
    if (this.coat.defines?.CAT_BODY) return makeFins(geometry, 8);
    // The side-view hairs lean toward decreasing U. Point them toward the tail tip.
    if (this.coat.defines?.TAIL && !(geometry instanceof THREE.SphereGeometry)) return makeFins(geometry, -2.8);
    if (this.coat.defines?.ARM && !(geometry instanceof THREE.SphereGeometry)) return makeFins(geometry, -2.8);
    if (this.coat.defines?.EAR) return makeFins(geometry, -2);
    if (this.coat.defines?.PAW) return makeFins(geometry, 2.2);
    return makeFins(geometry, 1.4);
  }

  setMode(mode: FurDetailMode, lighting: FiberLighting): void {
    if (!this.fins.visible && mode !== 'base') this.strips.sync();
    this.fins.visible = mode !== 'base';
    if (mode === 'shells' && !this.shells) {
      const geometry = this.shellGeometry();
      const mesh = new THREE.InstancedMesh(geometry, this.material(false), geometry.getAttribute('furDepth').count);
      mesh.name = 'Fur shells';
      mesh.receiveShadow = true;
      mesh.renderOrder = this.body.renderOrder + 0.2;
      mesh.layers.mask = this.body.layers.mask;
      mesh.frustumCulled = false;
      this.body.add(mesh);
      this.shells = mesh;
    }
    if (this.shells) this.shells.visible = mode === 'shells';
    this.setFiberHighlight(this.fins.material, lighting !== 'off');
    if (this.shells) this.setFiberHighlight(this.shells.material, lighting === 'outer');
  }

  private setFiberHighlight(material: THREE.MeshPhysicalMaterial, enabled: boolean): void {
    const defines = material.defines ??= {};
    if (!!defines.FIBER_HIGHLIGHT === enabled) return;
    if (enabled) defines.FIBER_HIGHLIGHT = 1;
    else delete defines.FIBER_HIGHLIGHT;
    material.needsUpdate = true;
  }

  private shellGeometry(): THREE.BufferGeometry {
    const geometry = this.body.geometry;
    if (!geometry.hasAttribute('furDepth')) {
      geometry.setAttribute('furDepth', new THREE.InstancedBufferAttribute(new Float32Array(shellDepths), 1));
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
    mat.depthWrite = !fin;
    mat.side = fin ? THREE.DoubleSide : THREE.FrontSide;
    mat.forceSinglePass = true;
    mat.onBeforeCompile = (shader, renderer) => {
      this.coat.onBeforeCompile(shader, renderer);
      shader.uniforms.uTile = { value: this.tiles.get(fin) };
      const varyings = `
        varying vec2 vFiberUv;
        #if defined(CAT_BODY) && defined(FUR_FIN)
          varying vec3 vFinNormal;
        #endif
        #if defined(FIBER_HIGHLIGHT) && defined(FUR_FIN)
          varying vec3 vFiberGrowth;
        #endif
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
            float pile = mix(0.038, 0.010, face) * mix(1.0, 0.30, crown);
            // The lower flank rests on the hind paws in the seated and sleeping poses.
            pile *= smoothstep(0.08, 0.29, p.y);
          #elif defined(EAR)
            float pile = mix(0.017, 0.006, smoothstep(0.35, 0.86, normal.z));
            // Taper before the meridians meet; a full pile at the pole splits the ear tip.
            pile *= 1.0 - smoothstep(0.78, 0.97, uv.y);
          #elif defined(PAW)
            // Paws are unit spheres scaled separately along each axis.
            float top = smoothstep(0.22, 0.84, normal.y);
            float pawScale = max(0.001, length(vec3(
              length(modelMatrix[0].xyz),
              length(modelMatrix[1].xyz),
              length(modelMatrix[2].xyz)
            )) * 0.57735);
            float pile = mix(0.032, 0.024, top) * smoothstep(-0.24, 0.08, p.y) / pawScale;
          #elif defined(ARM) && !defined(LIMB_CAP)
            float shoulderPlush = 1.0 - smoothstep(0.0, 0.55, along);
            float armCoat = mix(0.75, 1.0, smoothstep(0.0, 0.22, along)) * (1.0 - smoothstep(0.80, 1.0, along));
            float pile = mix(0.036, 0.068, shoulderPlush) * mix(0.50, 1.0, 1.0 - smoothstep(0.78, 1.0, along));
          #elif defined(TAIL) && !defined(LIMB_CAP)
            // Keep the coat flush at the root and plush through the rounded tip.
            float tailCoat = smoothstep(0.04, 0.35, along) * mix(1.0, 0.85, smoothstep(0.82, 1.0, along));
            float pile = mix(0.011, 0.034, tailCoat);
          #else
            float pile = 0.011;
            #ifdef ARM
              pile = mix(0.068, 0.012, step(0.5, along));
            #elif defined(TAIL)
              pile = 0.042;
            #endif
            #ifdef LIMB_CAP
              pile /= max(0.001, length(modelMatrix[0].xyz));
            #endif
          #endif
          // Express both projections in the same local strand-height units.
          #ifdef CAT_BODY
            pile *= 2.10 + 0.52 * sin(dot(rest, vec3(39.0, 27.0, 13.0)))
              * sin(dot(rest, vec3(-18.0, 43.0, 24.0)));
          #elif defined(ARM) && !defined(LIMB_CAP)
            float armAngle = 6.2831853 * uv.x;
            pile *= 1.0 + 0.22 * sin(armAngle * 3.0 + along * 18.0) * sin(armAngle * 5.0 - along * 11.0);
          #elif defined(TAIL) && !defined(LIMB_CAP)
            pile *= mix(1.0, 1.65, tailCoat);
          #endif
          #ifdef FUR_FIN
            float h = fiberUv.y;
            vFiberUv = fiberUv;
          #else
            // Undercoat slices sit below the guard hairs. Keep their density coordinates.
            float h = ${undercoatHeight} * furDepth;
            vDepth = furDepth;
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
              vFiberUv = uv * vec2(2.2, 1.8);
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
            #ifdef ARM
              down = vec3(0, -0.75, 0);
            #endif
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
            // Flatten the belly pile under a tucked forearm before it intersects
            // the sleeve of fur on the arm. Contact is tracked in body space.
            if (p.y < 0.85 && p.z > 0.0) {
              vec4 contact = p.x < 0.0 ? uContactLeft : uContactRight;
              vec3 wrist = p.x < 0.0 ? uWristLeft : uWristRight;
              vec3 axis = wrist - contact.xyz;
              float t = clamp(dot(transformed - contact.xyz, axis) / max(dot(axis, axis), 0.0001), 0.0, 1.0);
              float gap = length(transformed - (contact.xyz + t * axis));
              pile *= mix(1.0, smoothstep(0.085, 0.17, gap), contact.w);
            }
            // Comb the cheek pile down the surface. Radial tufts project as a
            // stack of horizontal strokes against the afternoon shadow.
            float cheek = smoothstep(1.22, 1.48, rest.y) * (1.0 - crown)
              * smoothstep(0.45, 0.85, abs(n.x));
            vec3 cheekFlow = normalize(vec3(0.0, -1.0, -0.2));
            cheekFlow -= n * dot(cheekFlow, n);
            growth = mix(growth, 0.72 * n + 1.35 * cheekFlow, cheek);
            vec3 unused = position;
            #ifdef FUR_FIN
              // The two triangles share the strip's smooth root frame.
              vec3 planeNormal = cross(cross(n, tangent.xyz), growth);
              vec3 planeRoot = position;
              deformFur(planeRoot, planeNormal);
              vFinNormal = normalMatrix * planeNormal;
            #endif
            deformFur(unused, growth);
          #endif
          transformed += 0.68 * pile * h * growth;
          #if defined(FIBER_HIGHLIGHT) && defined(FUR_FIN)
            vFiberGrowth = mat3(modelViewMatrix) * growth;
          #endif
        }
        #include <morphtarget_vertex>
      `);
      shader.fragmentShader = varyings + 'uniform sampler2D uTile;\n' + shader.fragmentShader
        .replace('#include <alphamap_fragment>', `
          #ifdef FUR_FIN
            float sampleCoverage = texture2D(uTile, vFiberUv).r;
            #ifdef CAT_BODY
              vec3 plane = vFinNormal;
            #else
              vec3 plane = cross(dFdx(vViewPosition), dFdy(vViewPosition));
            #endif
            vec3 viewDir = normalize(vViewPosition);
            float cardFacing = abs(dot(plane, viewDir))
              * inversesqrt(max(dot(plane, plane), 1e-20));
            float alpha = sampleCoverage * max(0.0, 2.0 * cardFacing - 1.0);
            #ifdef CAT_BODY
              // Buried roots hand off to the surface sooner than the exposed tips.
              float skinFacing = abs(dot(normalize(vFurNormal), viewDir));
              float reach = mix(0.22, 0.52, smoothstep(0.08, 0.78, vFiberUv.y));
              alpha *= 1.0 - smoothstep(0.02, reach, skinFacing);
            #endif
          #else
            vec4 slices = texture2D(uTile, vFiberUv.yx);
            #ifdef CAT_BODY
              // Cross the lathe pole with a planar patch combed from forehead to nape.
              float crownMask = crownBlend(vRest);
              slices = mix(slices, texture2D(uTile, crownUv(vRest).yx), crownMask);
            #endif
            float density = dot(slices, 1.0 - step(vec4(0.12),
              abs(vec4(vDepth) - vec4(${shellDepths.join(', ')}))));
            float alpha = density * 0.76;
          #endif
          if (alpha < 0.012) discard;
          diffuseColor.a *= alpha;
        `);
      if (mat.defines?.FIBER_HIGHLIGHT) {
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <lights_physical_pars_fragment>', `
            #include <lights_physical_pars_fragment>
            vec3 fiberDirection;
            float fiberWeight;
            void fiberDirect(IncidentLight light, vec3 pos, vec3 n, vec3 viewDir,
              vec3 coatNormal, PhysicalMaterial surface, inout ReflectedLight reflected) {
              vec3 before = reflected.directSpecular;
              RE_Direct_Physical(light, pos, n, viewDir, coatNormal, surface, reflected);
              if (fiberWeight > 0.0) {
                vec3 h = light.direction + viewDir;
                float th = dot(fiberDirection, h) * inversesqrt(max(dot(h, h), 1e-6));
                // Single broad Kajiya–Kay lobe: sin(T,H)^24.
                float lobe = pow(max(0.0, 1.0 - th * th), 12.0);
                vec3 fiber = light.color * max(dot(n, light.direction), 0.0) * surface.specularColor * lobe;
                reflected.directSpecular = mix(reflected.directSpecular, before + fiber, fiberWeight);
              }
            }
            #undef RE_Direct
            #define RE_Direct fiberDirect
          `)
          .replace('#include <lights_fragment_begin>', `
            #ifdef FUR_FIN
              fiberDirection = normalize(vFiberGrowth);
              fiberWeight = 0.45 * sampleCoverage * smoothstep(0.05, 0.45, vFiberUv.y);
            #else
              // Shell fibers follow the groomed texture V axis. Only the outer slice gleams.
              fiberDirection = tbn[1];
              fiberWeight = 0.32 * step(0.8, vDepth) * smoothstep(0.25, 0.85, density);
            #endif
            #include <lights_fragment_begin>
          `);
      }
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
