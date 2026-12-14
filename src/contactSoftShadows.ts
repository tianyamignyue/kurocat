import * as THREE from 'three';

// Our directional lights use identical orthographic shadow cameras.
export const shadowHalfWidth = 2;
export const shadowNear = 1;
export const shadowFar = 12;

const packedDepth = Number(THREE.REVISION) <= 162;
const softShadow = `
  #include <shadowmap_pars_fragment>
  #if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_BASIC)
    vec2 studioDiskTap(int i, float count) {
      float angle = float(i) * 2.39996323;
      return sqrt((float(i) + 0.5) / count) * vec2(cos(angle), sin(angle));
    }
    float studioDepth(sampler2D map, vec2 uv) {
      vec4 sampleDepth = texture2D(map, uv);
      float depth = ${packedDepth ? 'unpackRGBAToDepth(sampleDepth)' : 'sampleDepth.r'};
      #ifdef USE_REVERSED_DEPTH_BUFFER
        return 1.0 - depth;
      #else
        return depth;
      #endif
    }
    float studioVisibility(sampler2D map, vec2 mapSize, float bias, vec4 coord) {
      vec3 receiver = coord.xyz / coord.w;
      #ifdef USE_REVERSED_DEPTH_BUFFER
        receiver.z = 1.0 - receiver.z;
      #endif
      receiver.z += bias;
      if (any(lessThan(receiver, vec3(0.0))) || any(greaterThan(receiver, vec3(1.0)))) return 1.0;
      // An extended studio source with a 1.5-degree angular radius.
      float slope = ${(Math.tan(Math.PI / 120) * (shadowFar - shadowNear) / (2 * shadowHalfWidth)).toFixed(8)};
      float searchRadius = min(receiver.z * slope, 0.027);
      // Interleave four disk orientations over a 2x2 pixel cell. A straight silhouette
      // no longer crosses the same taps across a whole row of receiving pixels.
      vec2 parity = mod(floor(gl_FragCoord.xy), 2.0);
      float angle = (2.0 * parity.x + parity.y) * 1.57079633;
      vec2 axis = vec2(cos(angle), sin(angle));
      mat2 filterDisk = mat2(axis, -axis.y, axis.x);
      float blockerSum = 0.0, blockers = 0.0;
      float depth;
      for (int i = 0; i < 16; ++i) {
        vec2 tap = i == 0 ? vec2(0.0) : studioDiskTap(i, 16.0);
        depth = studioDepth(map, receiver.xy + searchRadius * tap);
        if (depth < receiver.z) { blockerSum += depth; blockers += 1.0; }
      }
      if (blockers == 0.0) return 1.0;
      float penumbra = clamp((receiver.z - blockerSum / blockers) * slope, 0.75 / mapSize.x, 0.027);
      float visible = 0.0;
      for (int i = 0; i < 32; ++i) {
        visible += step(receiver.z, studioDepth(map, receiver.xy + penumbra * (filterDisk * studioDiskTap(i, 32.0))));
      }
      float coverage = visible / 32.0;
      // Taper the first and last coverage steps at the two edges of the penumbra.
      return smoothstep(0.0, 1.0, coverage);
    }
    float studioShadow(sampler2D map, vec2 mapSize, ${packedDepth ? '' : 'float intensity,'}
      float bias, float radius, vec4 coord) {
      if (radius <= 0.0) return 1.0;
      float coverage = studioVisibility(map, mapSize, bias, coord);
      return ${packedDepth ? 'coverage' : 'mix(1.0, coverage, intensity)'};
    }
    #define getShadow studioShadow
    #if NUM_POINT_LIGHT_SHADOWS > 0
      float studioPointShadow(${packedDepth ? 'sampler2D' : 'samplerCube'} map, vec2 mapSize,
        ${packedDepth ? '' : 'float intensity,'} float bias, float radius, vec4 coord, float nearClip, float farClip) {
        if (radius <= 0.0) return 1.0;
        float distanceToLight = length(coord.xyz);
        vec3 direction = coord.xyz / max(distanceToLight, 0.00001);
        vec3 up = abs(direction.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
        vec3 tangent = normalize(cross(up, direction));
        vec3 bitangent = cross(direction, tangent);
        // Filter in direction space so taps can cross cube-face boundaries.
        float spread = 2.0 * radius / mapSize.x;
        float visibility = 0.0;
        for (int i = 0; i < 16; ++i) {
          vec2 tap = studioDiskTap(i, 16.0) * spread;
          vec3 ray = normalize(direction + tangent * tap.x + bitangent * tap.y);
          visibility += getPointShadow(map, mapSize, ${packedDepth ? '' : 'intensity,'} bias, radius,
            vec4(ray * distanceToLight, coord.w), nearClip, farClip);
        }
        return visibility / 16.0;
      }
      #define getPointShadow studioPointShadow
    #endif
  #endif
`;

export function contactSoftShadows(fragment: string): string {
  return fragment.replace('#include <shadowmap_pars_fragment>', softShadow);
}

// Shadow geometry controls opacity. The light reaching the desktop supplies the tint.
export function createDesktopShadowMaterial(skyLight: THREE.IUniform<THREE.Color>,
  shadowWeights: THREE.IUniform<THREE.Vector2>): THREE.ShadowMaterial {
  const material = new THREE.ShadowMaterial({ depthWrite: false, opacity: 0.5, toneMapped: false });
  material.onBeforeCompile = shader => {
    shader.uniforms.desktopSkyLight = skyLight;
    shader.uniforms.desktopShadowWeights = shadowWeights;
    shader.vertexShader = 'varying vec3 desktopNormal, desktopViewPosition;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', '#include <project_vertex>\n desktopNormal = normalMatrix * normal; desktopViewPosition = mvPosition.xyz;');
    shader.fragmentShader = contactSoftShadows(shader.fragmentShader)
      .replace('#include <shadowmask_pars_fragment>', `
        uniform vec3 desktopSkyLight;
        uniform vec2 desktopShadowWeights;
        varying vec3 desktopNormal, desktopViewPosition;
      `)
      .replace('gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );', `
        vec3 incident = desktopSkyLight;
        vec3 blocked = vec3(0.0);
        float alpha = 0.0;
        vec3 n = normalize(desktopNormal);
        #pragma unroll_loop_start
        for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
          {
            vec3 light = directionalLights[ i ].color * max(dot(n, directionalLights[ i ].direction), 0.0);
            incident += light;
            #if defined(USE_SHADOWMAP) && UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS
              DirectionalLightShadow s = directionalLightShadows[ i ];
              float visibility = desktopShadowWeights[ UNROLLED_LOOP_INDEX ] > 0.0
                ? studioVisibility(directionalShadowMap[ i ], s.shadowMapSize, s.shadowBias, vDirectionalShadowCoord[ i ])
                : 1.0;
              float occlusion = (1.0 - visibility) * desktopShadowWeights[ UNROLLED_LOOP_INDEX ];
              alpha = max(alpha, occlusion);
              blocked += light * occlusion;
            #endif
          }
        }
        #pragma unroll_loop_end
        #pragma unroll_loop_start
        for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
          {
            IncidentLight bulb;
            getPointLightInfo(pointLights[ i ], desktopViewPosition, bulb);
            vec3 light = bulb.color * max(dot(n, bulb.direction), 0.0);
            incident += light;
            #if defined(USE_SHADOWMAP) && UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS
              PointLightShadow s = pointLightShadows[ i ];
              float occlusion = 1.0 - getPointShadow(pointShadowMap[ i ], s.shadowMapSize,
                ${packedDepth ? '' : 's.shadowIntensity,'} s.shadowBias, s.shadowRadius, vPointShadowCoord[ i ],
                s.shadowCameraNear, s.shadowCameraFar);
              alpha = max(alpha, occlusion);
              blocked += light * occlusion;
            #endif
          }
        }
        #pragma unroll_loop_end
        vec3 remaining = max(incident - blocked, vec3(0.0));
        // Keep the desktop shadow near black. Only the hue follows the remaining light.
        float peak = max(remaining.r, max(remaining.g, remaining.b));
        vec3 tint = vec3(0.003) + 0.008 * remaining / max(peak, 0.01);
        gl_FragColor = vec4(tint, opacity * alpha);
      `);
  };
  return material;
}
