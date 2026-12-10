import * as THREE from 'three';

// Our directional lights use identical orthographic shadow cameras.
export const shadowHalfWidth = 2;
export const shadowNear = 1;
export const shadowFar = 12;

// Deterministic disk taps keep the penumbra stable when the pet or camera moves.
function diskTap(i: number, count: number): string {
  const angle = i * 2.39996323;
  const radius = Math.sqrt((i + 0.5) / count);
  return `vec2(${(radius * Math.cos(angle)).toFixed(6)}, ${(radius * Math.sin(angle)).toFixed(6)})`;
}

const packedDepth = Number(THREE.REVISION) <= 162;
const softShadow = `
  #include <shadowmap_pars_fragment>
  #if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_BASIC)
    float studioDepth(sampler2D map, vec2 uv) {
      vec4 sampleDepth = texture2D(map, uv);
      float depth = ${packedDepth ? 'unpackRGBAToDepth(sampleDepth)' : 'sampleDepth.r'};
      #ifdef USE_REVERSED_DEPTH_BUFFER
        return 1.0 - depth;
      #else
        return depth;
      #endif
    }
    float studioShadow(sampler2D map, vec2 mapSize, ${packedDepth ? '' : 'float intensity,'}
      float bias, float radius, vec4 coord) {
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
      ${Array.from({ length: 16 }, (_, i) => `
        depth = studioDepth(map, receiver.xy + searchRadius * ${i === 0 ? 'vec2(0.0)' : diskTap(i, 16)});
        if (depth < receiver.z) { blockerSum += depth; blockers += 1.0; }`).join('')}
      if (blockers == 0.0) return 1.0;
      float penumbra = clamp((receiver.z - blockerSum / blockers) * slope, 0.75 / mapSize.x, 0.027);
      float visible = 0.0;
      ${Array.from({ length: 32 }, (_, i) =>
        `visible += step(receiver.z, studioDepth(map, receiver.xy + penumbra * (filterDisk * ${diskTap(i, 32)})));`).join('\n')}
      float coverage = visible / 32.0;
      // Taper the first and last coverage steps at the two edges of the penumbra.
      coverage = smoothstep(0.0, 1.0, coverage);
      return ${packedDepth ? 'coverage' : 'mix(1.0, coverage, intensity)'};
    }
    #define getShadow studioShadow
  #endif
`;

export function contactSoftShadows(fragment: string): string {
  return fragment.replace('#include <shadowmap_pars_fragment>', softShadow);
}
