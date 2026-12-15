import * as THREE from 'three';
import { daylightPigment, PetPartMaterials } from './petPartMaterials';
import { contactSoftShadows, shadowFar, shadowHalfWidth, shadowNear } from './contactSoftShadows';
import { Body, Equator, Horizon, Illumination, Observer } from 'astronomy-engine';
import { FurBaseColorMap } from './furBaseColorMap';
import { FurDetail, FurDetailTiles, type FiberLighting, type FurDetailMode } from './furVolume3d';
import { resolveEyeCatchlightStyle, type CatEyeCatchlightStyle, type CatSkinConfig, type CatSpot } from './catSkins';

const MAX_CUSTOM_SPOTS = 16;

export interface FurLightSources {
  selfShadow?: boolean;
  sun: boolean;
  moon: boolean;
  environment: boolean;
}
const ALL_LIGHT_SOURCES: FurLightSources = { sun: true, moon: true, environment: true };
export type RenderStyle3D = '3d' | '2d';

const BEIJING = new Observer(39.9042, 116.4074, 0);
export interface PreviewSky {
  fixedEV?: number;
  timestamp: number;
  latitude: number;
  longitude: number;
}

// The scene axes are east (+X), up (+Y), south (+Z).
function setCelestialDirection(light: THREE.DirectionalLight, body: Body, instant: Date, observer: Observer): number {
  const equator = Equator(body, instant, observer, true, true);
  const { azimuth, altitude } = Horizon(instant, observer, equator.ra, equator.dec);
  const az = THREE.MathUtils.degToRad(azimuth);
  const alt = THREE.MathUtils.degToRad(altitude);
  light.position.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt));
  return altitude;
}

// Relative optical air mass (Kasten-Young), with clear-sky extinction.
function atmosphericTransmission(altitude: number): number {
  if (altitude <= 0) return 0;
  const mass = 1 / (Math.sin(THREE.MathUtils.degToRad(altitude)) + 0.50572 * (altitude + 6.07995) ** -1.6364);
  return Math.exp(-0.18 * mass) * THREE.MathUtils.smoothstep(altitude, 0, 0.5);
}

/**
 * Push shoulder vertices slightly away from the camera along view ray
 * so sleek 3D arms emerge seamlessly from the continuous plush torso with zero seam.
 */
export const ARM_ROOT_PUSH_GLSL = `
  float rootK = 1.0 - smoothstep(0.0, 0.22, along);
  float rootPush = 0.07 * rootK * rootK;
  mv.xyz += normalize(mv.xyz) * rootPush;
`;

export function withArmRootPush<T extends THREE.Material>(mat: T): T {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute float along;\n' + s.vertexShader;
    s.vertexShader = s.vertexShader.replace(
      '#include <project_vertex>',
      `vec4 mvPosition = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
      #endif
      mvPosition = modelViewMatrix * mvPosition;
      {
        vec4 mv = mvPosition;
        ${ARM_ROOT_PUSH_GLSL}
        mvPosition = mv;
      }
      gl_Position = projectionMatrix * mvPosition;`,
    );
  };
  return mat;
}

export interface FurPalette3D {
  id: string;
  fur: string;
  light: string;
  dark: string;
  patchA: string;
  patchB: string;
  point: string;
  earOuter: string | null;
  earTip?: string | null;
  tailBase: string | null;
  tailTip?: string | null;
  tailStripes?: number;
  tailGradient?: number;
  armColor?: string | null;
  blush?: string | null;
  inner: string;
  stripes: number;
  muzzle: number;
  bib: number;
  calico: number;
  tuxedo: number;
  points: number;
  eyelinerAmt?: number;
  restCross?: number;
  lowerSquint?: number;
  innerAmt: number;
  shade: number;
  paw: string;
  toe: string;
  pawTuckLine: string | null;
  whisker: string;
  whiskerOpacity: number;
  nose: string | null;
  mouth: string | null;
  eyebrow?: string;
  eyeTop: string;
  eyeBottom: string;
  rightEyeTop?: string;
  rightEyeBottom?: string;
  pupil: string;
  lid: string;
  squintLine: string;
  eyeCatchlight: boolean;
  eyeCatchlightStyle?: CatEyeCatchlightStyle;
  isDarkFur: boolean;
  lightContour: string | null;
  accent: string;
  accentRight: string;
  accentSide: string;
}

function parseRgbOrHexColor(raw: string | undefined | null, fallbackHex: string): { hex: string; opacity?: number } {
  if (!raw) return { hex: fallbackHex };
  const s = raw.trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)) {
    return { hex: s };
  }
  const m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([0-9.]+))?\s*\)$/i);
  if (m) {
    const r = Math.min(255, parseInt(m[1], 10));
    const g = Math.min(255, parseInt(m[2], 10));
    const b = Math.min(255, parseInt(m[3], 10));
    const hex = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
    const opacity = m[4] !== undefined ? Math.max(0.15, Math.min(1, parseFloat(m[4]))) : undefined;
    return { hex, opacity };
  }
  return { hex: fallbackHex };
}

export function resolveFurPalette3D(skin: CatSkinConfig, style: RenderStyle3D): FurPalette3D {
  const is3D = style === '3d';
  const accent = skin.accentColor || '#d4f044';
  const accentSide = skin.accentSideColor || '#92ba12';
  const isWarmAccent = /^#(f[a-f0-9][89a-c]|ff[789a-c]|e[89a-f][789a])/i.test(accent);
  const accentRight = isWarmAccent ? '#58c7ff' : '#ff7b3b';

  // Only untouched built-in skins use hand-tuned presets; customized built-ins (`builtin === false`)
  // fall through to the dynamic custom palette so MCP overrides take effect immediately in 3D!
  if (skin.builtin !== false) switch (skin.id) {
    case 'black':
      return {
        id: 'black',
        // Pure deep velvety obsidian black matching original KuroCat (#141314) & app icon
        fur: '#0d0d0f',
        light: '#0d0d0f',
        dark: '#0d0d0f',
        patchA: '#0d0d0f',
        patchB: '#0d0d0f',
        point: '#0d0d0f',
        earOuter: null,
        tailBase: null,
        inner: '#1a1b22',
        stripes: 0,
        muzzle: 0,
        bib: 0,
        calico: 0,
        tuxedo: 0,
        points: 0,
        // Subtle dark slate inner ear scoop in 3D mode (like kurocat-icon.png), pure black in 2D flat mode
        innerAmt: is3D ? 0.42 : 0,
        shade: is3D ? 1.0 : 0,
        paw: '#0e0e11',
        toe: '#23252d',
        pawTuckLine: null,
        whisker: '#d4d8e0',
        whiskerOpacity: 0.56,
        nose: null,
        mouth: null,
        eyeTop: '#d7f346',
        eyeBottom: '#bde62c',
        pupil: '#0c0d0f',
        lid: '#d4f044',
        squintLine: '#d4f044',
        eyeCatchlight: false,
        isDarkFur: true,
        lightContour: null,
        accent,
        accentRight,
        accentSide,
      };
    case 'ragdoll':
      return {
        id: 'ragdoll',
        fur: '#f6f0e6',
        light: '#f6f0e6',
        dark: '#7e6c5e',
        patchA: '#f6f0e6',
        patchB: '#f6f0e6',
        point: '#9a897d',
        earOuter: null,
        tailBase: null,
        tailGradient: 1,
        inner: '#dec4be',
        stripes: 0,
        muzzle: 1,
        bib: 0,
        calico: 0,
        tuxedo: 1,
        points: 1,
        innerAmt: 0.92,
        shade: is3D ? 0.85 : 0,
        paw: '#f6f0e6',
        toe: '#d4c8bc',
        pawTuckLine: 'rgba(116, 102, 90, 0.28)',
        whisker: '#7e6f64',
        whiskerOpacity: 0.56,
        nose: '#ee8e9e',
        mouth: '#5c524c',
        eyeTop: '#244b8f',
        eyeBottom: '#92d6ff',
        pupil: '#101624',
        lid: '#222736',
        squintLine: '#222736',
        eyeCatchlight: true,
        eyeCatchlightStyle: 'single',
        isDarkFur: false,
        lightContour: '#685b50',
        accent,
        accentRight,
        accentSide,
      };
    case 'orange-tabby':
      return {
        id: 'orange-tabby',
        fur: '#ef9e4b',
        light: '#fff4e0',
        dark: '#b75816',
        patchA: '#ef9e4b',
        patchB: '#ef9e4b',
        point: '#ef9e4b',
        earOuter: null,
        tailBase: null,
        inner: '#f4b8ae',
        stripes: 1,
        muzzle: 1,
        bib: 1,
        calico: 0,
        tuxedo: 0,
        points: 0,
        innerAmt: 0.95,
        shade: is3D ? 0.88 : 0,
        paw: '#fff5e4',
        toe: '#d8ad84',
        pawTuckLine: 'rgba(155, 84, 30, 0.26)',
        whisker: '#fff9ee',
        whiskerOpacity: 0.68,
        nose: '#ee8d98',
        mouth: '#86502d',
        eyeTop: '#b96c14',
        eyeBottom: '#ffd66b',
        pupil: '#15120e',
        lid: '#6b3b15',
        squintLine: '#6b3b15',
        eyeCatchlight: true,
        isDarkFur: false,
        lightContour: '#a65c20',
        accent,
        accentRight,
        accentSide,
      };
    case 'calico':
      return {
        id: 'calico',
        fur: '#fcfaf4',
        light: '#fcfaf4',
        dark: '#35302d',
        patchA: '#ea9445',
        patchB: '#262324',
        point: '#fcfaf4',
        earOuter: null,
        tailBase: null,
        inner: '#f2bcc1',
        stripes: 0,
        muzzle: 0,
        bib: 0,
        calico: 1,
        tuxedo: 0,
        points: 0,
        innerAmt: 0.95,
        shade: is3D ? 0.82 : 0,
        paw: '#fcfaf4',
        toe: '#d8c5be',
        pawTuckLine: 'rgba(110, 98, 90, 0.28)',
        whisker: '#85786f',
        whiskerOpacity: 0.56,
        nose: '#ef95a2',
        mouth: '#6b5e57',
        eyeTop: '#568d3a',
        eyeBottom: '#cbe87a',
        pupil: '#101412',
        lid: '#403632',
        squintLine: '#403632',
        eyeCatchlight: true,
        isDarkFur: false,
        lightContour: '#7c7067',
        accent,
        accentRight,
        accentSide,
      };
    case 'tuxedo': {
      const coat = is3D ? '#241d1c' : '#191a1f';
      return {
        id: 'tuxedo',
        fur: coat,
        light: '#faf9f5',
        dark: coat,
        patchA: coat,
        patchB: coat,
        point: coat,
        earOuter: null,
        tailBase: null,
        inner: '#dfb1b8',
        stripes: 0,
        muzzle: 1,
        bib: 1,
        calico: 0,
        tuxedo: 1,
        points: 0,
        innerAmt: 0.82,
        shade: is3D ? 0.96 : 0,
        paw: '#faf9f5',
        toe: '#c7c5bd',
        pawTuckLine: 'rgba(92, 96, 108, 0.28)',
        whisker: '#e6e9f0',
        whiskerOpacity: 0.64,
        nose: '#ee9aa6',
        mouth: '#6b6f7a',
        eyeTop: '#6ab83d',
        eyeBottom: '#daf66a',
        pupil: '#0d1014',
        lid: '#c8f052',
        squintLine: '#c8f052',
        eyeCatchlight: true,
        isDarkFur: true,
        lightContour: null,
        accent,
        accentRight,
        accentSide,
      };
    }
    case 'siamese':
      return {
        id: 'siamese',
        fur: '#efe3cf',
        light: '#f7efe0',
        dark: '#3b2c23',
        patchA: '#efe3cf',
        patchB: '#efe3cf',
        point: '#3d2c22',
        earOuter: null,
        tailBase: null,
        tailGradient: 1,
        inner: '#7f675b',
        stripes: 0,
        muzzle: 0,
        bib: 0,
        calico: 0,
        tuxedo: 0,
        points: 1,
        innerAmt: 0.62,
        shade: is3D ? 0.86 : 0,
        paw: '#3d2c22',
        toe: '#695244',
        pawTuckLine: 'rgba(180, 158, 140, 0.30)',
        whisker: '#6c5a4f',
        whiskerOpacity: 0.56,
        nose: '#2d201a',
        mouth: '#5b453a',
        eyeTop: '#2462be',
        eyeBottom: '#8ed6ff',
        pupil: '#0c1220',
        lid: '#2c2019',
        squintLine: '#2c2019',
        eyeCatchlight: true,
        isDarkFur: false,
        lightContour: '#6d5848',
        accent,
        accentRight,
        accentSide,
      };
  }
  {
      const pat = skin.pattern || 'solid';
      const furHex = parseRgbOrHexColor(skin.furColor, '#f2a452').hex;
      const c = new THREE.Color(furHex);
      const isDark = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b < 0.16;
      const whiskerParsed = parseRgbOrHexColor(skin.whiskerColor, isDark ? '#d8dce4' : '#7f7268');
      const blushParsed = skin.blushColor ? parseRgbOrHexColor(skin.blushColor, '#f4889e').hex : null;
      const patchAHex = parseRgbOrHexColor(skin.maskColor, '#ea9445').hex;
      const patchBHex = parseRgbOrHexColor(skin.calicoPatchColor, '#2e2927').hex;
      const explicitTailColor = skin.tailColor
        ? parseRgbOrHexColor(skin.tailColor, furHex).hex
        : null;
      const explicitTailTip = skin.tailTipColor
        ? parseRgbOrHexColor(skin.tailTipColor, explicitTailColor || furHex).hex
        : null;
      const isDefaultCalicoTail =
        pat === 'calico' &&
        !skin.tailStripes &&
        !skin.tailGradient &&
        ((!explicitTailColor && !explicitTailTip) ||
          (!!explicitTailColor &&
            explicitTailColor.toLowerCase() === patchBHex.toLowerCase() &&
            (!explicitTailTip || explicitTailTip.toLowerCase() === patchAHex.toLowerCase())) ||
          (!!explicitTailColor &&
            explicitTailColor.toLowerCase() === '#3c3634' &&
            !!explicitTailTip &&
            explicitTailTip.toLowerCase() === '#ea9446'));
      const tailBase =
        !isDefaultCalicoTail &&
        explicitTailColor &&
        (explicitTailColor.toLowerCase() !== furHex.toLowerCase() ||
          pat === 'bicolor' ||
          pat === 'siamese' ||
          pat === 'calico' ||
          pat === 'tuxedo')
          ? explicitTailColor
          : null;
      const tailStripesVal =
        skin.tailStripes !== undefined ? (skin.tailStripes ? 1 : 0) : pat === 'tabby' ? 1 : 0;
      const tailTipRef = tailBase || furHex;
      const tailTip =
        !isDefaultCalicoTail &&
        explicitTailTip &&
        (tailStripesVal > 0.5 || explicitTailTip.toLowerCase() !== tailTipRef.toLowerCase())
          ? explicitTailTip
          : null;
      return {
        id: skin.id || 'custom',
        fur: furHex,
        light: pat === 'bicolor' ? furHex : parseRgbOrHexColor(skin.bellyBibColor, '#faf8f2').hex,
        dark: parseRgbOrHexColor(skin.stripeColor || skin.furSecondaryColor || furHex, '#664422').hex,
        patchA: patchAHex,
        patchB: patchBHex,
        point: parseRgbOrHexColor(skin.maskColor || skin.earOuterColor, '#5a4436').hex,
        earOuter:
          skin.earOuterColor && skin.earOuterColor.toLowerCase() !== furHex.toLowerCase()
            ? parseRgbOrHexColor(skin.earOuterColor, furHex).hex
            : null,
        earTip:
          skin.earTipColor && skin.earTipColor.toLowerCase() !== (skin.earOuterColor || furHex).toLowerCase()
            ? parseRgbOrHexColor(skin.earTipColor, furHex).hex
            : null,
        tailBase,
        tailTip,
        tailStripes: tailStripesVal,
        tailGradient:
          skin.tailGradient !== undefined
            ? skin.tailGradient
              ? 1
              : 0
            : pat === 'bicolor' || pat === 'siamese'
              ? 1
              : 0,
        armColor:
          skin.armColor && skin.armColor.toLowerCase() !== furHex.toLowerCase()
            ? parseRgbOrHexColor(skin.armColor, furHex).hex
            : null,
        blush: blushParsed,
        inner: parseRgbOrHexColor(skin.earInnerColor, '#f0bcc0').hex,
        stripes: pat === 'tabby' ? 1 : 0,
        muzzle: pat === 'tabby' || pat === 'bicolor' || pat === 'tuxedo' ? 1 : 0,
        bib: pat !== 'calico' && pat !== 'bicolor' && (skin.bellyBibColor || pat === 'tabby' || pat === 'tuxedo') ? 1 : 0,
        calico: pat === 'calico' ? 1 : 0,
        tuxedo: pat === 'tuxedo' || pat === 'bicolor' ? 1 : 0,
        points: pat === 'siamese' || pat === 'bicolor' ? 1 : 0,
        innerAmt: skin.earInnerColor ? 0.9 : 0,
        shade: is3D ? 0.86 : 0,
        paw: parseRgbOrHexColor(skin.pawColor || furHex, '#faf8f2').hex,
        toe: '#bdb5aa',
        pawTuckLine: isDark ? 'rgba(182, 188, 198, 0.34)' : 'rgba(110, 98, 90, 0.28)',
        whisker: whiskerParsed.hex,
        whiskerOpacity: whiskerParsed.opacity ?? 0.6,
        nose: skin.noseColor ? parseRgbOrHexColor(skin.noseColor, '#ee8e9e').hex : (isDark ? null : '#ee8e9e'),
        mouth: skin.mouthColor ? parseRgbOrHexColor(skin.mouthColor, '#5e5550').hex : (isDark ? null : '#5e5550'),
        eyebrow: parseRgbOrHexColor(skin.eyebrowColor, isDark ? '#e8e2d4' : (skin.outlineColor || '#4a3d35')).hex,
        eyeTop: parseRgbOrHexColor(skin.eyeColorTop, '#4a88d8').hex,
        eyeBottom: parseRgbOrHexColor(skin.eyeColorBottom || skin.eyeColorTop, '#a3d2f2').hex,
        rightEyeTop: skin.rightEyeColorTop
          ? parseRgbOrHexColor(skin.rightEyeColorTop, '#4a88d8').hex
          : undefined,
        rightEyeBottom: skin.rightEyeColorBottom || skin.rightEyeColorTop
          ? parseRgbOrHexColor(skin.rightEyeColorBottom || skin.rightEyeColorTop, '#a3d2f2').hex
          : undefined,
        pupil: parseRgbOrHexColor(skin.pupilColor, '#10141c').hex,
        lid: parseRgbOrHexColor(skin.squintColor, '#282c36').hex,
        squintLine: parseRgbOrHexColor(skin.squintColor, '#282c36').hex,
        eyeCatchlight: resolveEyeCatchlightStyle(skin, isDark) !== 'none',
        eyeCatchlightStyle: resolveEyeCatchlightStyle(skin, isDark),
        isDarkFur: isDark,
        lightContour: isDark ? null : parseRgbOrHexColor(skin.outlineColor, '#6b5e54').hex,
        accent,
        accentRight,
        accentSide,
      };
  }
}

export type FurPart = 'CAT_BODY' | 'QUADRUPED' | 'EAR' | 'TAIL' | 'ARM' | 'PAW';

// Linear, normalized sky radiance. The sun disk is supplied by the direct light.
function makeSkyMap(sun: THREE.Vector3, diffuseSky: THREE.Color, bulbColor?: THREE.Color): THREE.DataTexture {
  const width = 128, height = 64;
  const pixels = new Uint8Array(width * height * 4);
  const dusk = 1 - THREE.MathUtils.smoothstep(Math.abs(sun.y), 0.04, 0.5);
  const illuminated = THREE.MathUtils.smoothstep(sun.y, -0.31, -0.04);
  const goldenHour = dusk * illuminated;
  // Mix lamp bounce into the sky chromaticity while retaining the sky's luminance.
  const luma = new THREE.Vector3(0.2126, 0.7152, 0.0722);
  const bounce = bulbColor?.clone().multiplyScalar(1 /
    (bulbColor.r * luma.x + bulbColor.g * luma.y + bulbColor.b * luma.z));
  let weightSum = 0;
  diffuseSky.setRGB(0, 0, 0);
  for (let y = 0; y < height; y++) {
    const lat = Math.PI * ((y + 0.5) / height - 0.5);
    const up = Math.sin(lat);
    const horizon = Math.exp(-5 * Math.abs(up));
    // Warm ground bounce and a broad apricot horizon, with cooler sky overhead.
    const warmth = goldenHour * (up < 0 ? 1 : 1 - 0.45 * up);
    // Cosine-weight the upper hemisphere for diffuse light falling on the desktop.
    const weight = Math.max(0, up) * Math.cos(lat);
    weightSum += width * weight;
    for (let x = 0; x < width; x++) {
      const lon = 2 * Math.PI * ((x + 0.5) / width - 0.5);
      const towardSun = Math.max(0, Math.cos(lat) * (Math.cos(lon) * sun.x + Math.sin(lon) * sun.z) + up * sun.y);
      const glow = illuminated * towardSun ** 4 * horizon;
      const sky = up < 0 ? 0.08 + 0.18 * horizon : 0.50 + 0.24 * horizon;
      const i = 4 * (y * width + x);
      const r = Math.min(1, sky * (0.52 + 0.95 * warmth) + glow * (0.22 + dusk * 0.65));
      const g = Math.min(1, sky * (0.72 - 0.06 * warmth) + glow * 0.24);
      const b = Math.min(1, sky * (1 - 0.72 * warmth) + glow * 0.08);
      const brightness = r * luma.x + g * luma.y + b * luma.z;
      pixels[i] = 255 * (bounce ? Math.min(1, THREE.MathUtils.lerp(r, brightness * bounce.r, 0.65)) : r);
      pixels[i + 1] = 255 * (bounce ? Math.min(1, THREE.MathUtils.lerp(g, brightness * bounce.g, 0.65)) : g);
      pixels[i + 2] = 255 * (bounce ? Math.min(1, THREE.MathUtils.lerp(b, brightness * bounce.b, 0.65)) : b);
      pixels[i + 3] = 255;
      diffuseSky.r += pixels[i] * weight;
      diffuseSky.g += pixels[i + 1] * weight;
      diffuseSky.b += pixels[i + 2] * weight;
    }
  }
  diffuseSky.multiplyScalar(1 / (255 * weightSum));
  const texture = new THREE.DataTexture(pixels, width, height);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

// Sparse Gabor splats: the Gaussian envelope groups the fibers, while a
// random-phase carrier varies across the grain. Wrap splats across tile edges.
function makeShortFurMaps() {
  const size = 512;
  const height = new Float32Array(size * size);
  let seed = 7301;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const index = (x: number, y: number) => (y & (size - 1)) * size + (x & (size - 1));
  function addBand(count: number, width: number, length: number, period: number, strength: number) {
    for (let i = 0; i < count; i++) {
      const cx = random() * size, cy = random() * size;
      const phase = random() * 2 * Math.PI;
      const lean = 0.38 * Math.sin(2 * Math.PI * cx / size) + 0.68 * (random() - 0.5);
      const radiusY = Math.ceil(3 * length);
      for (let y = Math.ceil(cy - radiusY); y <= cy + radiusY; y++) {
        const dy = y - cy;
        const axialDistance = (dy / length) ** 2;
        const center = cx + lean * dy;
        const span = width * Math.sqrt(Math.max(0, 9 - axialDistance));
        for (let x = Math.ceil(center - span); x <= center + span; x++) {
          const across = x - center;
          const distance = (across / width) ** 2 + axialDistance;
          height[index(x, y)] += strength * Math.exp(-0.5 * distance)
            * Math.cos(2 * Math.PI * across / period + phase);
        }
      }
    }
  }
  // Keep the undercoat and pigment boundaries at their original scale in UV space.
  addBand(240, 10.4, 18.4, 36.0, 0.34);
  addBand(720, 5.6, 12.0, 16.4, 0.26);
  // Paint short, tapered hairs over the undercoat. Wrap every stroke across tile edges.
  const strands = new Float32Array(size * size);
  for (let i = 0; i < 4200; i++) {
    const x0 = random() * size, y0 = random() * size;
    const growth = random();
    const length = 18 + growth * 58, lean = (random() - 0.5) * 0.46;
    const bend = (random() - 0.5) * 6, brightness = 0.45 + 0.55 * random();
    const rootWidth = 1.3 + 1.8 * growth, tipWidth = 0.65 + 0.75 * growth;
    for (let y = Math.ceil(y0); y < y0 + length; y++) {
      const t = (y - y0) / length;
      const cx = x0 + lean * length * t + bend * t * t;
      const width = rootWidth + (tipWidth - rootWidth) * t;
      const weight = brightness * Math.sin(Math.PI * t);
      for (let x = Math.floor(cx - width); x <= cx + width; x++) {
        const k = index(x, y);
        strands[k] = Math.max(strands[k], weight * (1 - Math.abs(x - cx) / width));
      }
    }
  }
  const normal = new Uint8Array(size * size * 4);
  const orm = new Uint8Array(normal.length);
  const n = new THREE.Vector3();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      n.set(strands[index(x - 1, y)] - strands[index(x + 1, y)],
        strands[index(x, y - 1)] - strands[index(x, y + 1)], 1.2).normalize();
      const k = index(x, y), i = k * 4;
      const strand = strands[k];
      const clump = Math.tanh(1.2 * height[k]);
      normal[i] = Math.round((n.x + 1) * 127.5);
      normal[i + 1] = Math.round((n.y + 1) * 127.5);
      normal[i + 2] = Math.round((n.z + 1) * 127.5);
      normal[i + 3] = 127.5 + 127.5 * clump; // Extra channel for feathering pigment boundaries.
      // Nearby raised hairs occlude the root; exposed strands have a smoother sheen.
      const neighbors = (strands[index(x - 3, y)] + strands[index(x + 3, y)]
        + strands[index(x, y - 3)] + strands[index(x, y + 3)]) * 0.25;
      const cavity = Math.max(0, neighbors - strand);
      orm[i] = Math.round(255 * (1 - 0.24 * cavity));
      const tip = THREE.MathUtils.smoothstep(strand, 0.08, 0.70);
      orm[i + 1] = Math.round(255 * (0.70 - 0.38 * tip + 0.014 * clump));
      orm[i + 2] = 0;
      orm[i + 3] = Math.round(255 * strand); // Fur tip coverage, independent of metalness.
    }
  }
  function tile(name: string, data: Uint8Array) {
    const texture = new THREE.DataTexture(data, size, size);
    texture.name = name;
    texture.colorSpace = THREE.NoColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(6, 5);
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.anisotropy = 4;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    return texture;
  }
  return {
    normal: tile('Short fur tangent normal', normal),
    orm: tile('Short fur occlusion roughness metallic', orm),
  };
}

export interface PlushFurConfig {
  /** 0..1 overall plush long-hair / British Shorthair velvet fur shading & shell intensity (0 = disabled). */
  amount: number;
  /** World-space thickness of outer volumetric fluff shells (default ~0.044). */
  fluffRadius?: number;
  /** 0..1 silver-tipped blue-grey velvet rim sheen strength (default 0.85). */
  silverSheen?: number;
  /** 0..1 subtle ghost tabby rings on forearms & tail (default 0.55). */
  ghostStripes?: number;
  /** 0..1 soft fluffy silver-grey frosting across belly tufts & chubby muzzle cheeks (default 0.65). */
  bellyFrost?: number;
  /** Optional custom paw toe/pad tint (e.g. British Shorthair mauve-charcoal). */
  toeColor?: string;
}

/**
 * Unified rest-space GLSL fur shader crafted specifically for KuroCat's
 * continuous one-piece mochi-pear silhouette & soft designer-vinyl studio lighting (NO KeyCat white sticker rim!).
 */
export class FurShaderSystem {
  private readonly highSun = { value: 0 };
  private readonly partMaterials = new PetPartMaterials(this.highSun);

  public setPartRendering(root: THREE.Object3D, enabled = this.physicalEnabled): void {
    this.partMaterials.setRendering(root, enabled, this.skyMap, this.reflectionIntensity);
  }
  public readonly uniforms: Record<string, THREE.IUniform>;
  private readonly variants = new Map<THREE.ShaderMaterial, {
    create: (env: THREE.Texture, baseColor: THREE.Texture) => THREE.MeshPhysicalMaterial;
    createBaseColor: (normal: THREE.Texture) => FurBaseColorMap;
    baseColor?: FurBaseColorMap;
    source?: THREE.Mesh;
    physical?: THREE.MeshPhysicalMaterial;
    depth?: THREE.MeshDepthMaterial;
    distance?: THREE.MeshDistanceMaterial;
  }>();
  private skyMap?: THREE.DataTexture;
  private readonly diffuseSky = new THREE.Color();
  public readonly desktopSkyLight = { value: new THREE.Color(0) };
  public readonly desktopShadowWeights = { value: new THREE.Vector2() };
  private readonly mappedSun = new THREE.Vector3();
  private sunLux = 0;
  private moonLux = 0;
  private skyLux = 0;
  private exposureEV = NaN;
  private targetEV = 15;
  private lastExposureTime = 0;
  private appliedGain = -1;
  private fiberMaps?: ReturnType<typeof makeShortFurMaps>;
  private baseColorsDirty = true;
  private paletteKey = '';
  private readonly sunLight = new THREE.DirectionalLight();
  private readonly moonLight = new THREE.DirectionalLight(0xe3eafa);
  private readonly celestialRig = new THREE.Group();
  private readonly bulb = new THREE.PointLight(0xffad64, 1, 0, 2);
  private readonly eyePosition = new THREE.Vector3();
  private readonly eyeRay = new THREE.Vector3();
  private readonly eyeRotation = new THREE.Quaternion();
  private readonly eyeLights = [this.sunLight, this.moonLight, this.bulb] as const;

  public sampleEyeLighting(eye: THREE.Mesh): number {
    eye.getWorldQuaternion(this.eyeRotation).invert();
    this.eyePosition.copy(eye.geometry.boundingSphere!.center).applyMatrix4(eye.matrixWorld);
    let illuminance = this.skyLux / this.bulbReferenceGain;
    for (const light of this.eyeLights) {
      const ray = this.eyeRay;
      let strength = light.intensity;
      if (light === this.bulb) {
        light.getWorldPosition(ray).sub(this.eyePosition);
        strength /= Math.max(0.01, ray.lengthSq());
        ray.normalize();
      } else {
        ray.copy(light.position);
      }
      ray.applyQuaternion(this.eyeRotation);
      const facing = THREE.MathUtils.smoothstep(ray.z, -0.45, 0.35);
      const incident = strength * facing;
      // Pupil size responds to incident light before camera exposure.
      illuminance += incident / Math.max(1e-9, this.appliedGain * this.bulbReferenceGain);
    }
    return THREE.MathUtils.lerp(1.55, 0.48, illuminance / (1 + illuminance));
  }
  private bulbReferenceGain = 1;

  private bulbEnabled = false;
  private shadowsEnabled = true;
  private readonly skyVariants = new Map<boolean, { map: THREE.DataTexture; diffuse: THREE.Color }>();

  public get isNight(): boolean {
    return this.sunLight.position.y <= 0;
  }

  public setBulbEnabled(enabled: boolean): void {
    enabled = enabled && this.physicalEnabled && this.isNight;
    if (this.bulbEnabled === enabled) return;
    this.bulbEnabled = enabled;
    this.updateBulb();
    if (this.skyMap) this.refreshSkyMap();
  }

  private updateBulb(): void {
    this.bulb.intensity = this.bulbEnabled ? 108 * this.bulbReferenceGain * this.appliedGain : 0;
    this.bulb.shadow.autoUpdate = this.bulbEnabled && this.shadowsEnabled;
    this.bulb.shadow.radius = this.bulb.shadow.autoUpdate ? 2.5 : 0;
  }

  private refreshSkyMap(): void {
    if (this.mappedSun.distanceToSquared(this.sunLight.position) > 0.0003 || !this.skyVariants.size) {
      for (const variant of this.skyVariants.values()) variant.map.dispose();
      this.skyVariants.clear();
      this.mappedSun.copy(this.sunLight.position);
    }
    let sky = this.skyVariants.get(this.bulbEnabled);
    if (!sky) {
      const diffuse = new THREE.Color();
      const map = makeSkyMap(this.mappedSun, diffuse, this.bulbEnabled ? this.bulb.color : undefined);
      sky = { map, diffuse };
      this.skyVariants.set(this.bulbEnabled, sky);
    }
    this.diffuseSky.copy(sky.diffuse);
    const map = sky.map;
    this.skyMap = map;
    for (const pair of this.variants.values()) if (pair.physical) pair.physical.envMap = map;
    for (const detail of this.details.values()) detail.setEnvironmentMap(map);
    this.partMaterials.setEnvironment(map, this.reflectionIntensity);
    this.desktopSkyLight.value.copy(this.diffuseSky).multiplyScalar(this.reflectionIntensity);
  }

  public followShadowCenter(root: THREE.Vector3): void {
    this.celestialRig.position.copy(root);
    this.celestialRig.position.y += 1;
  }
  private reflectionIntensity = 1.55;
  private physicalEnabled = false;
  private readonly detailTiles = new FurDetailTiles();
  private readonly details = new Map<THREE.Mesh, FurDetail>();
  private detailMode: FurDetailMode = 'base';
  private fiberLighting: FiberLighting = 'fins';

  public setDetail(scene: THREE.Scene, mode: FurDetailMode, lighting: FiberLighting): boolean {
    if (mode === this.detailMode && lighting === this.fiberLighting) return false;
    if (this.physicalEnabled && !this.details.size && mode !== 'base') {
      const coats = new Set<THREE.Material>();
      for (const pair of this.variants.values()) {
        if (pair.physical && !pair.physical.defines?.QUADRUPED) coats.add(pair.physical);
      }
      const meshes: THREE.Mesh[] = [];
      scene.traverse(obj => { if (obj instanceof THREE.Mesh) meshes.push(obj); });
      for (const mesh of meshes) {
        if (mesh.material instanceof THREE.MeshPhysicalMaterial && coats.has(mesh.material)) {
          this.details.set(mesh, new FurDetail(mesh, mesh.material, this.detailTiles));
        }
      }
    }
    for (const detail of this.details.values()) detail.setMode(mode, lighting);
    this.uniforms.uLayeredCoat.value = mode === 'base' ? 0 : 1;
    this.detailMode = mode;
    this.fiberLighting = lighting;
    return true;
  }

  public updateDetailGeometry(mesh: THREE.Mesh): void {
    this.baseColorsDirty = true;
    this.details.get(mesh)?.updateGeometry();
  }

  public syncMovingFins(mesh: THREE.Mesh): void {
    if (this.detailMode !== 'base') this.details.get(mesh)?.syncMovingRoots();
  }

  public setPhysical(scene: THREE.Scene, enabled: boolean): boolean {
    if (this.physicalEnabled === enabled) return false;
    if (enabled) {
      scene.add(this.celestialRig);
    } else {
      this.setBulbEnabled(false);
      this.celestialRig.removeFromParent();
    }
    const replacements = new Map<THREE.Material, THREE.Material>();
    for (const [classic, pair] of this.variants) {
      if (enabled) {
        if (!this.skyMap) {
          this.refreshSkyMap();
        }
        this.fiberMaps ??= makeShortFurMaps();
        pair.baseColor ??= pair.createBaseColor(this.fiberMaps.normal);
        pair.physical ??= pair.create(this.skyMap!, pair.baseColor.target.texture);
        replacements.set(classic, pair.physical);
      } else if (pair.physical) {
        replacements.set(pair.physical, classic);
      }
    }
    scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        // Merged cheek tufts and neck ruffs have no UV grid for fiber normals or fins.
        if (enabled && !object.geometry.hasAttribute('uv')) return;
        const pair = this.variants.get(object.material);
        if (enabled && pair) pair.source = object;
        const replacement = replacements.get(object.material);
        if (replacement) {
          object.material = replacement;
          object.castShadow = object.receiveShadow = enabled;
          object.customDepthMaterial = enabled ? pair?.depth : undefined;
          object.customDistanceMaterial = enabled ? pair?.distance : undefined;
        }
      }
    });
    this.physicalEnabled = enabled;
    return true;
  }

  public invalidateBaseColors(): void {
    this.baseColorsDirty = true;
  }

  public bakeBaseColors(renderer: THREE.WebGLRenderer): void {
    if (!this.physicalEnabled || !this.baseColorsDirty) return;
    const target = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
    try {
      for (const pair of this.variants.values()) {
        if (pair.source) pair.baseColor?.render(renderer, pair.source.geometry);
      }
      this.baseColorsDirty = false;
    } finally {
      renderer.setRenderTarget(target, face, mip);
    }
  }

  public dispose(scene: THREE.Scene): void {
    this.partMaterials.dispose();
    for (const detail of this.details.values()) detail.dispose();
    this.details.clear();
    this.detailTiles.dispose();
    this.setPhysical(scene, false);
    for (const pair of this.variants.values()) {
      pair.physical?.dispose();
      pair.depth?.dispose();
      pair.distance?.dispose();
      pair.baseColor?.dispose();
    }
    this.variants.clear();
    for (const sky of this.skyVariants.values()) sky.map.dispose();
    this.skyVariants.clear();
    this.sunLight.shadow.dispose();
    this.moonLight.shadow.dispose();
    this.bulb.shadow.dispose();
    if (this.fiberMaps) Object.values(this.fiberMaps).forEach(texture => texture.dispose());
  }

  constructor() {
    this.sunLight.name = 'Portrait sun';
    this.moonLight.name = 'Portrait moon';
    this.celestialRig.scale.setScalar(6);
    this.bulb.name = 'Portrait bulb';
    // Keep light and sampler counts stable. Inactive shadows skip both drawing and sampling.
    this.bulb.castShadow = this.sunLight.castShadow = this.moonLight.castShadow = true;
    this.updateBulb();
    // Rig units are six world units. Place the bulb above, right and in front of the pet.
    this.bulb.position.set(0.504, 0.528, 0.576);
    this.bulb.shadow.mapSize.set(1024, 1024);
    this.bulb.shadow.camera.near = 0.25;
    this.bulb.shadow.camera.far = 18;
    this.bulb.shadow.camera.updateProjectionMatrix();
    this.bulb.shadow.camera.layers.enableAll();
    this.bulb.shadow.bias = -0.00025;
    this.bulb.shadow.normalBias = 0.008;
    this.celestialRig.add(this.bulb);
    for (const light of [this.sunLight, this.moonLight]) {
      this.celestialRig.add(light, light.target);
      const shadow = light.shadow;
      shadow.mapSize.set(1024, 1024);
      Object.assign(shadow.camera, { left: -shadowHalfWidth, right: shadowHalfWidth,
        top: shadowHalfWidth, bottom: -shadowHalfWidth, near: shadowNear, far: shadowFar });
      shadow.camera.updateProjectionMatrix();
      shadow.camera.layers.enableAll();
      shadow.normalBias = 0.008;
      shadow.bias = -0.0002;
    }
    this.uniforms = {
      uLayeredCoat: { value: 0 },
      uHighSun: this.highSun,
      uFur: { value: new THREE.Color('#141315') },
      uLight: { value: new THREE.Color('#f7f5ee') },
      uDark: { value: new THREE.Color('#141315') },
      uPatchA: { value: new THREE.Color('#141315') },
      uPatchB: { value: new THREE.Color('#141315') },
      uPoint: { value: new THREE.Color('#141315') },
      uInner: { value: new THREE.Color('#272931') },
      uStripes: { value: 0 },
      uMuzzle: { value: 0 },
      uBib: { value: 0 },
      uCalico: { value: 0 },
      uTuxedo: { value: 0 },
      uPoints: { value: 0 },
      uInnerAmt: { value: 0.5 },
      uShade: { value: 1.0 },
      uIsDarkFur: { value: 1.0 },
      uPawColor: { value: new THREE.Color('#151417') },
      uEarOuter: { value: new THREE.Color('#141315') },
      uEarOuterAmt: { value: 0 },
      uEarTip: { value: new THREE.Color('#141315') },
      uEarTipAmt: { value: 0 },
      uEarInnerStyle: { value: 0 },
      uArmColor: { value: new THREE.Color('#141315') },
      uArmColorAmt: { value: 0 },
      uTailBase: { value: new THREE.Color('#141315') },
      uTailBaseAmt: { value: 0 },
      uTailTip: { value: new THREE.Color('#141315') },
      uTailTipAmt: { value: 0 },
      uTailStripes: { value: 0 },
      uTailGradient: { value: 0 },
      uSpotCount: { value: 0 },
      uSpotPos: { value: Array.from({ length: MAX_CUSTOM_SPOTS }, () => new THREE.Vector4()) },
      uSpotCol: { value: Array.from({ length: MAX_CUSTOM_SPOTS }, () => new THREE.Vector4()) },
      uSpotMeta: { value: Array.from({ length: MAX_CUSTOM_SPOTS }, () => new THREE.Vector4()) },
      // GPU body+head deformation uniforms (eliminates 4,745-vert CPU deformation + computeVertexNormals + PCIe upload every frame!)
      uBend: { value: new THREE.Vector4(0, 0, 0, 0) }, // (x, z, squash, bellySwell)
      uHeadRot: { value: new THREE.Vector3(-0.04, 0, 0) }, // (pitch, yaw, roll) Euler YXZ
      uContactLeft: { value: new THREE.Vector4(0, 0, 0, 0) },
      uContactRight: { value: new THREE.Vector4(0, 0, 0, 0) },
      uWristLeft: { value: new THREE.Vector3() },
      uWristRight: { value: new THREE.Vector3() },
      // Optional procedural plush velvet-fur enhancement (0 = completely bypassed, zero cost for default skins)
      uPlushAmt: { value: 0 },
      uPlushSilver: { value: 0.85 },
      uPlushGhost: { value: 0.55 },
      uPlushBelly: { value: 0.65 },
      uPlushShellThickness: { value: 0.044 },
      // 1.0 in Piano Mode -> 100% solid opaque arms with zero alpha fade / X-ray over piano keys
      uArmOpaque: { value: 0 },
    };
  }

  public setPlushFur(cfg: PlushFurConfig | null): void {
    const amt = cfg ? Math.max(0, Math.min(1, cfg.amount)) : 0;
    this.uniforms.uPlushAmt.value = amt;
    this.uniforms.uPlushSilver.value = cfg?.silverSheen ?? 0.85;
    this.uniforms.uPlushGhost.value = cfg?.ghostStripes ?? 0.55;
    this.uniforms.uPlushBelly.value = cfg?.bellyFrost ?? 0.65;
    this.uniforms.uPlushShellThickness.value = Math.max(0.0, Math.min(0.075, cfg?.fluffRadius ?? 0.044));
  }

  public setBodyDeform(
    bx: number,
    bz: number,
    squash: number,
    bellySwell: number,
    pitch: number,
    yaw: number,
    roll: number,
  ): void {
    (this.uniforms.uBend.value as THREE.Vector4).set(bx, bz, squash, bellySwell);
    (this.uniforms.uHeadRot.value as THREE.Vector3).set(pitch, yaw, roll);
  }

  public setBellyContact(side: number, mid: THREE.Vector3, wrist: THREE.Vector3, weight: number): void {
    const contact = side < 0 ? this.uniforms.uContactLeft : this.uniforms.uContactRight;
    const end = side < 0 ? this.uniforms.uWristLeft : this.uniforms.uWristRight;
    contact.value.set(mid.x, mid.y, mid.z, weight);
    end.value.copy(wrist);
  }

  public createMaterial(part: FurPart, side = 0): THREE.ShaderMaterial {
    const defines: Record<string, number> = { [part]: 1 };
    if (side < 0) defines.LEFT = 1;

    const vertexInputs = `
      attribute vec3 rest;
      attribute float along;
      uniform float uArmOpaque;
      #ifdef QUADRUPED
        attribute vec4 quadPart;
        varying vec4 vQuadPart;
      #endif
      #ifdef CAT_BODY
        uniform vec4 uBend;
        uniform vec3 uHeadRot;
        uniform vec4 uContactLeft, uContactRight;
        uniform vec3 uWristLeft, uWristRight;

        void pressBelly(inout vec3 p, inout vec3 n) {
          if (position.y > 0.85 || p.z <= 0.0) return;
          vec4 mid = position.x < 0.0 ? uContactLeft : uContactRight;
          if (mid.w < 0.001) return;
          vec3 end = position.x < 0.0 ? uWristLeft : uWristRight;
          vec3 axis = end - mid.xyz;
          vec2 along = axis.xy / max(dot(axis.xy, axis.xy), 0.0001);
          float axial = dot(p.xy - mid.xy, along);
          float t = clamp(axial, 0.0, 1.0);
          vec3 nearest = mid.xyz + t * axis;
          vec2 offset = p.xy - nearest.xy;
          const float radius = 0.18;
          float edge = 1.0 - dot(offset, offset) / (radius * radius);
          // Keep part of the forearm nested in the coat at full contact.
          float penetration = p.z - nearest.z - 0.015;
          if (edge <= 0.0 || penetration <= 0.0) return;
          // Fade into the shoulder and approach the depth limit without a hard lighting seam.
          const float depthLimit = 0.14;
          float remaining = exp(-penetration / depthLimit);
          float depth = depthLimit * (1.0 - remaining);
          float shoulder = clamp(axial + 0.5, 0.0, 1.0);
          float pressure = mid.w * 0.72 * smoothstep(0.0, 1.0, shoulder);
          float falloff = pressure * edge * edge;
          p.z -= falloff * depth;

          // Inverse-transpose of the local indentation, for the coat lighting.
          vec2 slope = -4.0 * pressure * edge * depth * offset / (radius * radius);
          slope += along * (mid.w * 0.72 * 6.0 * shoulder * (1.0 - shoulder) * edge * edge * depth);
          float depthSlope = remaining * falloff;
          if (t > 0.0 && t < 1.0) slope -= depthSlope * axis.z * along;
          n.xy = (1.0 - depthSlope) * n.xy + n.z * slope;
        }
      #endif
      varying vec3 vRest;
      varying vec3 vFurNormal;
      varying float vAlong;
      void setFurCoordinates() {
        #if defined(CAT_BODY) || defined(QUADRUPED) || defined(EAR)
          vRest = rest;
        #else
          vRest = position;
        #endif
        vAlong = along;
        #ifdef QUADRUPED
          vQuadPart = quadPart;
        #endif

      }
      void deformFur(inout vec3 localPos, inout vec3 localNrm) {
        #ifdef CAT_BODY
          const float HEAD_CY = 1.56;
          const float BODY_H = 1.98;
          const float W_HEAD = 0.9446710; // pow(smoothstep(0.14, 1.75, 1.56), 1.45) — exact match to catEngine3d.spineWeight(HEAD_CY)
          const float S_HEAD = 0.8620741; // smoothstep(0.18, 1.98, 1.56) — exact match to catEngine3d.sinkWeight(HEAD_CY)

          float x0 = position.x;
          float y0 = position.y;
          float z0 = position.z;

          float headW = smoothstep(1.14, 1.44, y0);
          float sSpine = smoothstep(0.14, 1.75, y0);
          float wTorso = pow(max(0.0, sSpine), 1.45);
          float w = mix(wTorso, W_HEAD, headW);
          float sw = smoothstep(0.18, BODY_H, y0);
          float headSinkY = HEAD_CY * (1.0 - uBend.z * S_HEAD);
          float swell = 1.0 + uBend.w * (1.0 - smoothstep(0.65, 1.30, y0)) * smoothstep(0.0, 0.25, y0);

          vec3 pDef = vec3(x0 * swell, y0, z0 * swell);

          if (headW > 0.001) {
            float ax = uHeadRot.x * headW;
            float ay = uHeadRot.y * headW;
            float az = uHeadRot.z * headW;
            float cx = cos(ax), sx = sin(ax);
            float cy = cos(ay), sy = sin(ay);
            float cz = cos(az), sz = sin(az);
            // Exact column-major R = Ry(ay) * Rx(ax) * Rz(az) matching THREE.Euler(..., 'YXZ')
            mat3 rot = mat3(
              cy * cz + sy * sx * sz,   cx * sz,   -sy * cz + cy * sx * sz,
              -cy * sz + sy * sx * cz,  cx * cz,    sy * sz + cy * sx * cz,
              sy * cx,                 -sx,         cy * cx
            );
            vec3 rel = vec3(pDef.x, pDef.y - HEAD_CY, pDef.z);
            rel = rot * rel;
            pDef = vec3(rel.x, rel.y + HEAD_CY, rel.z);
            localNrm = rot * localNrm;
          }

          // Subtle analytical normal tilt for torso spine shear + squash
          float torsoFactor = 1.0 - headW;
          if (torsoFactor > 0.001) {
            float dwApprox = 0.68 * torsoFactor;
            localNrm.y -= (uBend.x * localNrm.x + uBend.y * localNrm.z) * dwApprox;
            localNrm.y /= max(0.75, 1.0 - uBend.z * sw * torsoFactor);
          }

          float torsoY = pDef.y * (1.0 - uBend.z * sw);
          float headRigidY = pDef.y - HEAD_CY + headSinkY;
          localPos = vec3(pDef.x + uBend.x * w, mix(torsoY, headRigidY, headW), pDef.z + uBend.y * w);
          pressBelly(localPos, localNrm);
        #endif

      }
    `;

    const vertexShader = `
      #include <morphtarget_pars_vertex>
      #include <skinning_pars_vertex>
      ${vertexInputs}
      varying vec3 vViewDir;
      void main() {
        setFurCoordinates();
        vec3 transformed = position;
        vec3 objectNormal = normal;
        #include <morphnormal_vertex>
        #include <morphtarget_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <skinning_vertex>
        vec3 localPos = transformed;
        vec3 localNrm = objectNormal;
        deformFur(localPos, localNrm);
        vFurNormal = normalize(normalMatrix * localNrm);
        vec4 mv = modelViewMatrix * vec4(localPos, 1.0);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `;

    const furPattern = `
      #ifdef FUR_COLOR_BAKE
        varying vec2 vBakeUv;
      #endif
      uniform vec3 uFur, uLight, uDark, uPatchA, uPatchB, uPoint, uInner, uPawColor, uEarOuter, uEarTip, uArmColor, uTailBase, uTailTip;
      uniform float uStripes, uMuzzle, uBib, uCalico, uTuxedo, uPoints, uInnerAmt, uShade, uIsDarkFur, uEarOuterAmt, uEarTipAmt, uEarInnerStyle, uArmColorAmt, uTailBaseAmt, uTailTipAmt, uTailStripes, uTailGradient;
      uniform float uPlushAmt, uPlushSilver, uPlushGhost, uPlushBelly;
      uniform float uArmOpaque;
      uniform int uSpotCount;
      uniform vec4 uSpotPos[${MAX_CUSTOM_SPOTS}];
      uniform vec4 uSpotCol[${MAX_CUSTOM_SPOTS}];
      uniform vec4 uSpotMeta[${MAX_CUSTOM_SPOTS}];
      varying vec3 vRest;
      varying vec3 vFurNormal;
      varying float vAlong;
      #ifdef QUADRUPED
        varying vec4 vQuadPart;
      #endif

      float hash31(vec3 p) {
        p = fract(p * vec3(443.897, 441.423, 437.195));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }
      float vnoise3(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float n000 = hash31(i);
        float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
        float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
        float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
        float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
        float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
        float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
        float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
        float nx00 = mix(n000, n100, f.x);
        float nx10 = mix(n010, n110, f.x);
        float nx01 = mix(n001, n101, f.x);
        float nx11 = mix(n011, n111, f.x);
        return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
      }

      float blob(vec2 p, vec2 c, vec2 r) {
        return 1.0 - smoothstep(0.92, 1.0, length((p - c) / r));
      }
      float blob3(vec3 p, vec3 c, float r) {
        return 1.0 - smoothstep(r * 0.92, r, length(p - c));
      }
      float stroke(vec2 p, vec2 a, vec2 b, float w, float taper) {
        vec2 ab = b - a;
        float h = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0);
        float r = w * mix(1.0, taper, h);
        return 1.0 - smoothstep(r * 0.84, r, length(p - a - ab * h));
      }
      float rings(float x, float n, float fill) {
        float f = fract(x * n);
        float d = abs(f - 0.5);
        return 1.0 - smoothstep(fill * 0.5 - 0.03, fill * 0.5, d);
      }

      float coatFrontZ() {
        #ifdef FUR_COLOR_BAKE
          return vBakeUv.x * 2.0 - 1.0;
        #else
          return normalize(vFurNormal).z;
        #endif
      }
      vec3 furBaseColor(vec3 p) {
        vec3 col = uFur;
        float light = 0.0, dark = 0.0, inner = 0.0, point = 0.0;
        float pa = 0.0, pb = 0.0;

        #if defined(CAT_BODY) || defined(QUADRUPED)
          // Unified one-piece KuroCat body+head rest coordinates (y: 0.0 desk -> 1.98 crown, head center at y=1.56)
          vec3 hp = vec3(p.x / 0.62, (p.y - 1.56) / 0.44, p.z / 0.50);
          float headZone = smoothstep(1.22, 1.42, p.y);
          float torsoZone = 1.0 - smoothstep(1.18, 1.42, p.y);

          // Uniform-coherent early skips: solid Black Cat skips 100% of procedural pattern ALU ops!
          float hasHeadMark = uPoints + uMuzzle + uTuxedo + uStripes;
          if (hasHeadMark > 0.01 && hp.z > -0.10) {
            vec2 q = hp.xy;
            if (uPoints > 0.01) {
              // Colourpoint face mask (Siamese & Ragdoll upper cap/temples)
              float maskDist = length((q - vec2(0.0, 0.08)) / vec2(0.95, 0.86));
              float facePoint = (1.0 - smoothstep(0.62, 1.04, maskDist)) * smoothstep(-0.35, 0.05, q.y) * smoothstep(-0.08, 0.25, hp.z);
              point = max(point, facePoint * headZone);
            }

            if (uMuzzle > 0.01 || uTuxedo > 0.01) {
              if (uStripes > 0.5 && uTuxedo < 0.5) {
                // Plump peanut/double-cheek tabby muzzle pad with gentle top dip at nose & soft feathering
                float dL = length((q - vec2(-0.21, -0.28)) / vec2(0.31, 0.26));
                float dR = length((q - vec2( 0.21, -0.28)) / vec2(0.31, 0.26));
                float dC = length((q - vec2( 0.0,  -0.39)) / vec2(0.29, 0.17));
                float hLR = clamp(0.5 + 0.5 * (dR - dL) / 0.10, 0.0, 1.0);
                float dCheek = mix(dR, dL, hLR) - 0.10 * hLR * (1.0 - hLR);
                float hCC = clamp(0.5 + 0.5 * (dC - dCheek) / 0.08, 0.0, 1.0);
                float dMuz = mix(dC, dCheek, hCC) - 0.08 * hCC * (1.0 - hCC);
                float mFade = clamp(1.0 - smoothstep(0.66, 1.0, dMuz), 0.0, 1.0);
                float mTabby = mFade * (0.72 + 0.28 * mFade) * smoothstep(1.18, 1.28, p.y) * smoothstep(0.05, 0.30, hp.z);
                light = max(light, mTabby * uMuzzle);
              } else if (uTuxedo > 0.5 && uPoints < 0.5) {
                // Crisp, gently-curved inverted-V tuxedo face blaze with clean chin contour (no hanging chin bump)
                float halfW = max(0.0, (0.30 - q.y) * 0.74);
                float botY = -0.52 + 0.24 * q.x * q.x;
                float dSide = max(0.0, abs(q.x) - halfW) / 0.10;
                float dBot = max(0.0, botY - q.y) / 0.08;
                float dTop = max(0.0, q.y - 0.26) / 0.08;
                float tuxFaceD = length(vec3(dSide, dBot, dTop));
                float tuxFade = clamp(1.0 - smoothstep(0.25, 1.0, tuxFaceD), 0.0, 1.0);
                float tuxCurve = mix(tuxFade, tuxFade * tuxFade, uIsDarkFur);
                light = max(light, tuxCurve * smoothstep(1.18, 1.26, p.y) * smoothstep(0.08, 0.32, hp.z) * uTuxedo);
              } else {
                // Soft pale cat muzzle pads & chin
                float m = max(
                  max(blob(q, vec2(-0.18, -0.34), vec2(0.28, 0.24)), blob(q, vec2(0.18, -0.34), vec2(0.28, 0.24))),
                  blob(q, vec2(0.0, -0.54), vec2(0.32, 0.24))
                );
                light = max(light, m * uMuzzle * headZone);

                if (uTuxedo > 0.01) {
                  // Wide fluffy inverted-V Ragdoll / Tuxedo white blaze flowing smoothly down into the chest bib!
                  float blazePeak = (1.0 - smoothstep(0.0, 0.14, abs(q.x) - max(0.0, (0.34 - q.y) * 0.72)))
                                  * smoothstep(-0.75, -0.25, q.y)
                                  * (1.0 - smoothstep(0.26, 0.42, q.y))
                                  * smoothstep(0.12, 0.36, hp.z);
                  light = max(light, max(m, blazePeak) * uTuxedo * headZone);
                }
              }
            }

            if (uStripes > 0.01) {
              // Tabby forehead "M" & cheek whiskers-line streaks
              float mk = stroke(q, vec2(0.0, 0.36), vec2(0.0, 0.82), 0.072, 0.52);
              mk = max(mk, stroke(vec2(abs(q.x), q.y), vec2(0.16, 0.34), vec2(0.30, 0.80), 0.062, 0.44));
              mk = max(mk, stroke(vec2(abs(q.x), q.y), vec2(0.66, 0.04), vec2(0.96, 0.14), 0.058, 0.42));
              mk = max(mk, stroke(vec2(abs(q.x), q.y), vec2(0.68, -0.18), vec2(0.96, -0.12), 0.052, 0.42));
              dark = max(dark, mk * uStripes * headZone * smoothstep(0.05, 0.30, hp.z));
            }
          }

          // 2) Seamless chest bib & lower torso markings (skip atan() entirely on solid breeds!)
          float bib = 0.0;
          if (uBib > 0.01 || (uTuxedo > 0.01 && uPoints < 0.5) || uStripes > 0.01) {
            float ang = abs(atan(p.x, p.z));
            if (uBib > 0.01 || (uTuxedo > 0.01 && uPoints < 0.5)) {
              if (uStripes > 0.5 && uTuxedo < 0.5) {
                // Tall arched belly dome for tabby/orange-tabby cleanly separated from the muzzle pad
                float wAng = mix(0.48, 0.54, smoothstep(0.08, 0.50, p.y));
                float dy = max(0.0, p.y - 0.68) / 0.52;
                float dx = ang / wAng;
                float bellyD = length(vec2(dx, dy));
                float bellyFade = clamp(1.0 - smoothstep(0.58, 1.0, bellyD), 0.0, 1.0);
                bib = bellyFade * (0.72 + 0.28 * bellyFade) * smoothstep(0.05, 0.35, p.z);
                light = max(light, bib * uBib);
              } else if (uTuxedo > 0.5 && uPoints < 0.5) {
                // Tuxedo arched belly dome matching tabby silhouette, one full ring larger all around
                float wAng = mix(0.58, 0.66, smoothstep(0.08, 0.50, p.y));
                float dy = max(0.0, p.y - 0.72) / 0.56;
                float dx = ang / wAng;
                float bellyD = length(vec2(dx, dy));
                float bellyFade = clamp(1.0 - smoothstep(0.58, 1.0, bellyD), 0.0, 1.0);
                float bellyCurve = mix(bellyFade * (0.72 + 0.28 * bellyFade), bellyFade * bellyFade, uIsDarkFur);
                bib = bellyCurve * smoothstep(0.05, 0.35, p.z);
                light = max(light, bib * max(uBib, uTuxedo));
              } else if (uPoints < 0.5) {
                float bibW = mix(0.46, 0.74, smoothstep(0.45, 1.35, p.y));
                bib = (1.0 - smoothstep(bibW * 0.88, bibW, ang)) * (1.0 - smoothstep(1.30, 1.48, p.y));
                light = max(light, bib * max(uBib, uTuxedo));
              }
            }

            if (uStripes > 0.01) {
              // Tabby continuous flank & back rings
              float wave = p.y * 0.88 + 0.05 * sin(ang * 3.0);
              float reach = smoothstep(0.55, 1.05, ang);
              float band = rings(wave, 5.2, 0.36 * reach) * step(0.18, p.y) * torsoZone;
              dark = max(dark, band * uStripes);
            }
          }

          if (uCalico > 0.01) {
            // Calico organic head + crisp, flowing asymmetrical side flank patches
            vec3 qA = vec3(p.x + 0.70 + (p.y - 0.62) * 0.12, p.y - 0.72, p.z - 0.20) / vec3(0.56, 0.58, 0.88);
            float flankA = 1.0 - smoothstep(0.93, 1.0, length(qA));
            float byB = (p.y - 0.54) - (p.x - 0.64) * 0.48;
            vec3 qB = vec3((p.x - 0.68) / 0.56, byB / 0.42, (p.z - 0.18) / 0.88);
            float flankB = 1.0 - smoothstep(0.93, 1.0, length(qB));
            pa = max(blob3(p, vec3(-0.38, 1.82, 0.14), 0.44), flankA);
            pb = max(blob3(p, vec3(0.44, 1.76, 0.06), 0.40), flankB);
          }
        #endif

        #ifdef EAR
          float earAbsY = abs(p.y);
          point = smoothstep(0.02, 0.18, earAbsY);
          if (uEarInnerStyle > 1.5) {
            // Folded ear: outer ear fur faces forward cleanly along the folded flap
            inner = 0.0;
          } else if (uEarInnerStyle > 0.5) {
            // Round bear / tiger ear: concentric semicircle parallel to the outer semicircular rim
            vec2 bp = vec2(p.x / 0.132, (p.y - 0.052) / 0.132);
            inner = (1.0 - smoothstep(0.90, 1.02, length(bp)))
                  * smoothstep(0.025, 0.058, p.y)
                  * smoothstep(-0.02, 0.04, p.z);
          } else {
            float rMax = mix(0.24, 0.0, clamp((earAbsY + 0.05) / 0.36, 0.0, 1.0));
            inner = (1.0 - smoothstep(0.46, 0.58, abs(p.x) / max(rMax, 0.001)))
                  * smoothstep(0.04, 0.08, p.y)
                  * (1.0 - smoothstep(0.22, 0.25, p.y))
                  * smoothstep(-0.02, 0.04, p.z);
          }
          #ifdef LEFT
            pa = 1.0; pb = 0.0;
          #else
            pa = 0.0; pb = 1.0;
          #endif
        #endif

        #ifdef TAIL
          float tStrip = uTailStripes;
          dark = max(dark, rings(vAlong, 5.0, 0.40) * step(0.16, vAlong) * tStrip);
          dark = max(dark, smoothstep(0.88, 0.91, vAlong) * tStrip);
          pa = rings(vAlong + 0.14, 1.0, 0.32);
          pb = 1.0 - pa;
          point = max(point, smoothstep(0.0, 0.34, vAlong) * uPoints);
          light = max(light, smoothstep(0.85, 0.90, vAlong) * uTuxedo * (1.0 - uPoints));
        #endif

        #ifdef ARM
          dark = max(dark, rings(vAlong, 3.0, 0.34) * smoothstep(0.26, 0.36, vAlong) * uStripes);
          vec3 armN = normalize(vFurNormal);
          // Calico: asymmetrical arm patches — long rounded orange sleeve on viewer-left arm,
          // compact upper-outer black patch on viewer-right arm, keeping paws & lower right arm snow-white!
          #ifdef LEFT
            float lCut = 0.78 - max(0.0, armN.x) * 0.08;
            pa = 1.0 - smoothstep(lCut - 0.05, lCut, vAlong);
          #else
            float rEx = min(0.0, (armN.x - 0.64) + (vAlong - 0.28) * 0.95) / 0.64;
            float rEy = (vAlong - 0.28) / 0.30;
            pb = 1.0 - smoothstep(0.90, 1.0, length(vec2(rEx, rEy)));
          #endif
          // Siamese (uPoints && !uTuxedo): upper seated leg stays warm cream blending seamlessly into chest,
          // transitioning smoothly into rich chocolate lower stockings above the cute white paws;
          // Ragdoll (uPoints && uTuxedo): snow-white mitten arms + signature warm taupe oval spot on viewer's RIGHT forearm!
          if (uPoints > 0.5 && uTuxedo < 0.5) {
            point = smoothstep(0.36, 0.86, vAlong);
          } else if (uPoints > 0.5 && uTuxedo > 0.5) {
            // Strict 2-color Ragdoll/bicolor: keep base arm color + signature oval spot on viewer's RIGHT forearm
            #ifndef LEFT
              float spotBand = 1.0 - smoothstep(0.05, 0.14, abs(vAlong - 0.62));
              float frontFace = smoothstep(-0.15, 0.45, coatFrontZ());
              point = spotBand * frontFace * 0.82;
            #endif
          }
        #endif

        #ifdef QUADRUPED
          // Smooth unified quadruped zone blending (legM = x, pawM = y, tailM = z, partAlong = w)
          float qLeg = vQuadPart.x;
          float qPaw = vQuadPart.y;
          float qTail = vQuadPart.z;
          float qAlong = vQuadPart.w;
          if (qLeg > 0.005) {
            float legStripe = rings(qAlong, 3.0, 0.34) * step(0.24, qAlong) * uStripes;
            dark = mix(dark, legStripe, qLeg);
            pa *= 1.0 - qLeg;
            pb *= 1.0 - qLeg;
            if (uPoints > 0.5 && uTuxedo < 0.5) {
              // Siamese chocolate stockings
              point = mix(point, smoothstep(0.18, 0.72, qAlong), qLeg);
            } else if (uPoints > 0.5 && uTuxedo > 0.5) {
              // Strict 2-color Ragdoll/bicolor legs follow main coat color
              point *= (1.0 - qLeg * smoothstep(0.04, 0.30, qAlong));
            }
          }
          if (qTail > 0.005) {
            float tStrip = uTailStripes;
            float tDark = max(rings(qAlong, 5.0, 0.40) * step(0.16, qAlong) * tStrip, smoothstep(0.88, 0.91, qAlong) * tStrip);
            dark = mix(dark, tDark, qTail);
            float qTailCustomMask = 1.0 - uTailBaseAmt;
            pa = mix(pa, rings(qAlong + 0.14, 1.0, 0.32) * qTailCustomMask, qTail);
            pb = mix(pb, (1.0 - rings(qAlong + 0.14, 1.0, 0.32)) * qTailCustomMask, qTail);
            point = mix(point, smoothstep(0.0, 0.34, qAlong) * qTailCustomMask, qTail);
            light = mix(light, smoothstep(0.85, 0.90, qAlong) * uTuxedo * (1.0 - uPoints) * qTailCustomMask, qTail);
          }
        #endif

        #ifdef PAW
          col = uPawColor;
        #else
          #ifdef EAR
            col = mix(col, uEarOuter, uEarOuterAmt * smoothstep(0.01, 0.18, abs(p.y)));
            col = mix(col, uEarTip, uEarTipAmt * smoothstep(0.16, 0.38, abs(p.y)));
          #endif
          #ifdef ARM
            col = mix(col, uArmColor, uArmColorAmt * smoothstep(0.16, 0.44, vAlong));
          #endif
          #ifdef TAIL
            if (uTailBaseAmt > 0.5) {
              float tRootEnd = mix(0.12, mix(0.36, 0.10, uTailTipAmt), uTailGradient);
              col = mix(col, uTailBase, smoothstep(0.0, tRootEnd, vAlong));
            } else {
              col = mix(col, uPatchA, pa * uCalico);
              col = mix(col, uPatchB, pb * uCalico);
              col = mix(col, uPoint, point * uPoints);
            }
            vec3 tailStripeCol = mix(uDark, uTailTip, uTailTipAmt);
            col = mix(col, tailStripeCol, dark);
            if (uTailBaseAmt < 0.5) {
              col = mix(col, uLight, light);
            }
          #else
            #ifdef QUADRUPED
              col = mix(col, uArmColor, uArmColorAmt * vQuadPart.x * smoothstep(0.04, 0.28, vQuadPart.w));
              float qRootEnd = mix(0.12, mix(0.36, 0.10, uTailTipAmt), uTailGradient);
              col = mix(col, uTailBase, uTailBaseAmt * vQuadPart.z * smoothstep(0.0, qRootEnd, vQuadPart.w));
            #endif
            col = mix(col, uPatchA, pa * uCalico);
            col = mix(col, uPatchB, pb * uCalico);
            col = mix(col, uPoint, point * uPoints);
            #ifdef QUADRUPED
              vec3 qDarkCol = mix(uDark, mix(uDark, uTailTip, uTailTipAmt), vQuadPart.z * uTailStripes);
              col = mix(col, qDarkCol, dark);
            #else
              col = mix(col, uDark, dark);
            #endif
            col = mix(col, uLight, light);
            col = mix(col, uInner, inner * uInnerAmt);
            #ifdef QUADRUPED
              float qTipStart = mix(0.70, 0.18, uTailGradient);
              float qTipEnd = mix(0.90, 0.88, uTailGradient);
              col = mix(col, uTailTip, smoothstep(qTipStart, qTipEnd, vQuadPart.w) * uTailTipAmt * (1.0 - uTailStripes) * vQuadPart.z);
              col = mix(col, uPawColor, vQuadPart.y);
            #endif
          #endif

          // Full MCP custom spots/birthmarks support on head, body, leftArm, and rightArm!
          if (uSpotCount > 0) {
            for (int si = 0; si < ${MAX_CUSTOM_SPOTS}; si++) {
              if (si >= uSpotCount) break;
              vec4 spPos = uSpotPos[si];
              vec4 spCol = uSpotCol[si];
              vec4 spMeta = uSpotMeta[si];
              float partCode = spMeta.x;
              float rot = spMeta.y;
              float smask = 0.0;

              #if defined(CAT_BODY) || defined(QUADRUPED)
                if (partCode < 0.5) {
                  // Head spot (matches 2D head spot coordinates: +x right, -y up in 3D)
                  vec2 d = vec2(hp.x - spPos.x, hp.y - spPos.y);
                  float ca = cos(rot), sa = sin(rot);
                  vec2 rd = vec2(d.x * ca - d.y * sa, d.x * sa + d.y * ca);
                  float dist = length(rd / max(spPos.zw, vec2(0.04)));
                  smask = (1.0 - smoothstep(0.84, 1.0, dist)) * headZone * smoothstep(-0.05, 0.25, hp.z);
                } else if (partCode < 1.5) {
                  // Body spot (front torso)
                  vec2 bp = vec2(p.x / 0.68, (p.y - 0.66) / 0.56);
                  vec2 d = vec2(bp.x - spPos.x, bp.y - spPos.y);
                  float ca = cos(rot), sa = sin(rot);
                  vec2 rd = vec2(d.x * ca - d.y * sa, d.x * sa + d.y * ca);
                  float dist = length(rd / max(spPos.zw, vec2(0.04)));
                  smask = (1.0 - smoothstep(0.84, 1.0, dist)) * torsoZone * smoothstep(-0.05, 0.22, p.z);
                }
              #endif

              #ifdef ARM
                #ifdef LEFT
                  if (partCode > 1.5 && partCode < 2.5) {
                    float dAlong = abs(vAlong - spPos.x) / max(spPos.z, 0.05);
                    float fFace = smoothstep(-0.20, 0.35, coatFrontZ());
                    smask = (1.0 - smoothstep(0.75, 1.0, dAlong)) * fFace;
                  }
                #else
                  if (partCode > 2.5) {
                    float dAlong = abs(vAlong - spPos.x) / max(spPos.z, 0.05);
                    float fFace = smoothstep(-0.20, 0.35, coatFrontZ());
                    smask = (1.0 - smoothstep(0.75, 1.0, dAlong)) * fFace;
                  }
                #endif
              #endif

              if (smask > 0.001) {
                col = mix(col, spCol.rgb, clamp(smask * spCol.a, 0.0, 1.0));
              }
            }
          }
        #endif

        #ifdef TAIL
          // Smooth Ragdoll root-to-tip gradient or crisp tail tip (tabby stripes use uTailTip for rings)
          float tTipStart = mix(0.70, 0.18, uTailGradient);
          float tTipEnd = mix(0.90, 0.88, uTailGradient);
          col = mix(col, uTailTip, smoothstep(tTipStart, tTipEnd, vAlong) * uTailTipAmt * (1.0 - uTailStripes));
        #endif

        return col;
      }
    `;

    const fragmentShader = `
      ${furPattern}
      varying vec3 vViewDir;
      void main() {
        vec3 col = furBaseColor(vRest);
        vec3 p = vRest;
        // Designer-vinyl / soft matte-velvet 3D studio lighting
        vec3 n = normalize(vFurNormal);
        vec3 v = normalize(vViewDir);
        float ndv = clamp(dot(n, v), 0.0, 1.0);
        float keyLit = dot(n, vec3(-0.2785, 0.7361, 0.6167));
        float fillLit = dot(n, vec3(0.7510, 0.3108, 0.5827));

        // Keep crown-to-ear join seamlessly unified in value
        #if defined(CAT_BODY) || defined(QUADRUPED)
          float earJoin = smoothstep(1.66, 1.94, p.y);
          keyLit = mix(keyLit, max(keyLit, 0.56), earJoin * 0.55);
          // Subtle cozy contact AO right at desk base
          float baseAO = mix(0.84, 1.0, smoothstep(0.0, 0.24, p.y));
        #else
          float baseAO = 1.0;
        #endif
        #ifdef EAR
          keyLit = mix(keyLit, 0.56, 0.48);
        #endif
        #ifdef ARM
          float armRootAlpha = mix(smoothstep(0.02, 0.24, vAlong), 1.0, uArmOpaque);
          if (armRootAlpha < 0.01) discard;
          float armRootBlend = 1.0 - smoothstep(0.04, 0.38, vAlong);
          keyLit = mix(keyLit, max(keyLit, 0.50), armRootBlend * 0.65);
        #else
          float armRootAlpha = 1.0;
          float armRootBlend = 0.0;
        #endif

        if (uIsDarkFur > 0.5) {
          // True deep velvety jet-black in linear space (gamma-correct subtle sheen + crisp dark-velvet silhouette rim!)
          float velvetKey = pow(max(0.0, keyLit), 1.65);
          float velvetFill = max(0.0, fillLit) * 0.16;
          vec3 sheen = vec3(0.0115, 0.0125, 0.0165) * (velvetKey + velvetFill);
          vec3 rimGlow = vec3(0.022, 0.025, 0.034) * pow(1.0 - ndv, 2.7) * (1.0 - armRootBlend);
          col += (sheen + rimGlow) * uShade;
          col *= mix(1.0, baseAO, uShade);
        } else {
          // Soft sculptural plush illumination for Ragdoll, Orange Tabby, Calico & Siamese
          float wrap = keyLit * 0.5 + 0.5;
          float shadeMul = mix(0.84, 1.08, smoothstep(0.12, 0.92, wrap));
          col *= mix(1.0, shadeMul * baseAO, uShade);
          col += vec3(0.036, 0.032, 0.028) * max(0.0, keyLit) * uShade * 0.45;
          // Gentle warm-cool grazing edge softness (melts to 0 at shoulder join; eased when silver-tipped plush velvet rim is active)
          #ifdef ARM
            float rimStrength = mix(0.17, 0.0, armRootBlend);
          #else
            float rimStrength = mix(0.14, 0.03, uPlushAmt);
          #endif
          col *= 1.0 - uShade * rimStrength * pow(1.0 - ndv, 2.2);
        }

        // Optional British Shorthair / Long-Haired Plush Velvet Fur Layer (bypassed at 0 cost when uPlushAmt == 0)
        if (uPlushAmt > 0.005 && uShade > 0.05) {
          float pAmt = uPlushAmt * uShade;
          vec3 fp = p;
          #if defined(CAT_BODY) || defined(QUADRUPED)
            vec3 hpP = vec3(p.x / 0.62, (p.y - 1.56) / 0.44, p.z / 0.50);
            float hZone = smoothstep(1.20, 1.44, p.y);
            float tZone = 1.0 - hZone;
            // Combed hair flow: vertical shaggy belly tufts on torso, radiating plush cheek fur on face
            vec3 torsoCoord = vec3(p.x * 14.5, p.y * 5.0, p.z * 14.5);
            vec3 tuftCoord = vec3(p.x * 7.6 + sin(p.y * 4.8) * 0.42, p.y * 4.2, p.z * 7.6);
            vec3 faceCoord = vec3(hpP.x * 12.5, hpP.y * 14.0, hpP.z * 12.5);
            float nFine = vnoise3(mix(torsoCoord, faceCoord, hZone));
            float nTuft = vnoise3(mix(tuftCoord, faceCoord * 0.58, hZone));
            float nMicro = vnoise3(p * 36.0);
            float furGrain = (nTuft - 0.5) * 0.62 + (nFine - 0.5) * 0.38 + (nMicro - 0.5) * 0.16;

            // Keep eye/nose center slightly smoother so facial features stay super crisp & photogenic
            float faceCenterCalm = hZone * (1.0 - smoothstep(0.28, 0.72, length(hpP.xy - vec2(0.0, 0.04)))) * smoothstep(0.15, 0.55, hpP.z);
            float grainAmp = mix(0.38, 0.11, faceCenterCalm) * pAmt;
            col *= (1.0 + furGrain * grainAmp);

            // Chubby British Shorthair muzzle pads ("发腮+肉肉胡须垫") & soft plush chest/belly silver frosting
            float muzzleL = blob(hpP.xy, vec2(-0.20, -0.31), vec2(0.27, 0.21));
            float muzzleR = blob(hpP.xy, vec2(0.20, -0.31), vec2(0.27, 0.21));
            float chinPad = blob(hpP.xy, vec2(0.0, -0.52), vec2(0.24, 0.17));
            float cheekPlump = (blob(hpP.xy, vec2(-0.62, -0.22), vec2(0.38, 0.34)) + blob(hpP.xy, vec2(0.62, -0.22), vec2(0.38, 0.34))) * 0.62;
            float muzzleFrost = clamp(max(max(muzzleL, muzzleR), chinPad) * 0.72 + cheekPlump * 0.48, 0.0, 1.0) * hZone * smoothstep(0.08, 0.48, hpP.z);

            // Soft shaggy belly fluff tufts on front torso (recreating Photo 1's fluffy layered belly coat!)
            float bellyFront = smoothstep(0.06, 0.62, p.z / max(0.25, length(p.xz))) * tZone * smoothstep(0.06, 0.36, p.y) * (1.0 - smoothstep(0.95, 1.32, p.y));
            float bellyTuftHi = bellyFront * smoothstep(0.28, 0.76, nTuft * 0.7 + nFine * 0.3);
            float bellyTuftDeep = bellyFront * (1.0 - smoothstep(0.22, 0.58, nTuft));
            col *= (1.0 - bellyTuftDeep * 0.14 * pAmt);
            float frostAmt = (muzzleFrost * 0.52 + bellyTuftHi * 0.70) * uPlushBelly * pAmt;
            vec3 silverTipCol = mix(col * 1.28 + vec3(0.024, 0.028, 0.036), vec3(0.45, 0.49, 0.56), 0.26);
            col = mix(col, silverTipCol, clamp(frostAmt * 0.48, 0.0, 0.44));

            // Subtle under-chin & neck plush fold shadow so round head pops warmly above chest
            float neckCrease = exp(-pow((p.y - 1.24) / 0.10, 2.0)) * smoothstep(0.0, 0.55, p.z / max(0.2, length(p.xz)));
            col *= (1.0 - neckCrease * 0.14 * pAmt);

            // Subtle ghost tabby flank texture (very soft, authentic British Blue coat variation)
            if (uPlushGhost > 0.01) {
              float gAng = abs(atan(p.x, p.z));
              float gWave = p.y * 0.95 + 0.06 * sin(gAng * 3.0) + (nTuft - 0.5) * 0.14;
              float gBand = rings(gWave, 5.4, 0.34) * smoothstep(0.55, 1.15, gAng) * tZone * smoothstep(0.16, 0.36, p.y);
              col *= (1.0 - gBand * 0.11 * uPlushGhost * pAmt);
            }
          #else
            // Arms, tail, ears & paws: combed velvet grain + subtle authentic blue-cat ghost tabby rings
            float fGrain = (vnoise3(vec3(fp.x * 16.0, fp.y * 16.0, fp.z * 16.0)) - 0.5) * 0.48
                         + (vnoise3(fp * 32.0) - 0.5) * 0.24;
            #ifdef ARM
              col *= (1.0 + fGrain * 0.20 * pAmt);
              if (uPlushGhost > 0.01) {
                float armRing = rings(vAlong + fGrain * 0.04, 4.2, 0.36) * smoothstep(0.18, 0.40, vAlong) * (1.0 - smoothstep(0.84, 0.98, vAlong));
                col *= (1.0 - armRing * 0.14 * uPlushGhost * pAmt);
              }
            #elif defined(TAIL)
              col *= (1.0 + fGrain * 0.24 * pAmt);
              if (uPlushGhost > 0.01) {
                float tailRing = rings(vAlong + fGrain * 0.035, 5.5, 0.36) * smoothstep(0.14, 0.30, vAlong);
                col *= (1.0 - tailRing * 0.16 * uPlushGhost * pAmt);
              }
            #elif defined(EAR)
              col *= (1.0 + fGrain * 0.18 * pAmt);
              // Soft silvery ear-base fluff tuft peeking near inner rim
              float earTuft = (1.0 - smoothstep(0.02, 0.15, p.y)) * smoothstep(-0.02, 0.08, p.z) * (1.0 - smoothstep(0.06, 0.16, abs(p.x)));
              col = mix(col, col * 1.28 + vec3(0.025, 0.028, 0.034), earTuft * 0.42 * pAmt);
            #else
              col *= (1.0 + fGrain * 0.14 * pAmt);
            #endif
          #endif

          // Signature British Shorthair silver-blue velvet grazing sheen ("高级银蓝绒毛光晕")
          float rimVelvet = pow(1.0 - ndv, 2.15);
          float rimFluff = 0.72 + 0.28 * vnoise3(p * 20.0);
          vec3 silverGlow = vec3(0.085, 0.098, 0.118) * rimVelvet * rimFluff * uPlushSilver * pAmt;
          col += silverGlow * (0.55 + 0.45 * max(0.0, keyLit * 0.5 + 0.5));
        }

        gl_FragColor = vec4(col, armRootAlpha);
        #include <colorspace_fragment>
      }
    `;

    const classic = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader,
      defines,
      transparent: part === 'ARM',
      depthWrite: true,
    });
    // Reuse the visible coat's bend, head rotation and paw indentation in its depth pass.
    const depth = part === 'CAT_BODY' ? new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }) : undefined;
    const distance = depth ? new THREE.MeshDistanceMaterial() : undefined;
    if (depth && distance) {
      depth.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, this.uniforms);
        shader.vertexShader = '#define CAT_BODY 1\n' + vertexInputs + shader.vertexShader.replace(
          '#include <begin_vertex>', 'vec3 transformed = position; vec3 furNormal = normal; deformFur(transformed, furNormal);');
      };
      distance.onBeforeCompile = depth.onBeforeCompile;
    }
    this.variants.set(classic, {
      depth,
      distance,
      createBaseColor: normal => new FurBaseColorMap(part, defines, furPattern, this.uniforms, normal),
      create: (envMap, baseColor) => {
        const maps = this.fiberMaps!;
        const material = new THREE.MeshPhysicalMaterial({
          transparent: true,
          // Use the light-facing coat surface so grazing light cannot slip under overlapping limbs.
          shadowSide: THREE.FrontSide,
          map: baseColor, normalMap: maps.normal,
          aoMap: maps.orm, roughnessMap: maps.orm, metalnessMap: maps.orm,
          metalness: 1, roughness: 1, specularIntensity: 0.82,
          sheen: 0.25, sheenRoughness: 0.50, sheenColor: 0xbac0ca,
          envMap, envMapIntensity: this.reflectionIntensity,
        });
        material.anisotropy = 0.76;
        material.anisotropyRotation = Math.PI / 2;
        material.normalScale.setScalar(0.48);
        material.defines = { ...material.defines, ...defines };
        material.onBeforeCompile = (shader) => {
          shader.fragmentShader = contactSoftShadows(shader.fragmentShader);
          Object.assign(shader.uniforms, this.uniforms);
          const layeredCoat = 'uniform float uLayeredCoat;\n';
          const bodyGroom = `
            #ifdef CAT_BODY
              varying vec3 vCoatAcross;
              float crownBlend(vec3 root) {
                return smoothstep(1.85, 1.94, root.y) * (1.0 - smoothstep(0.12, 0.35, length(root.xz)));
              }
              vec2 crownUv(vec3 root) { return root.xz * vec2(3.4, -2.5); }
            #endif
          `;
          shader.vertexShader = layeredCoat + bodyGroom + vertexInputs + shader.vertexShader
            .replace('#include <uv_vertex>', `
              #include <uv_vertex>
              #ifdef CAT_BODY
                // Bend lines of constant U out over the cheeks and shoulders.
                // Keep their gradient for the normal map and anisotropic reflection.
                float angle = 6.2831853 * uv.x;
                float s = sin(angle), c = cos(angle);
                float fan = 0.5 * s * (1.0 + c);
                vec2 zones = clamp((rest.y - vec2(0.38, 1.19)) / vec2(0.67, 0.53), 0.0, 1.0);
                vec2 weights = vec2(0.48, 0.86);
                float spread = dot(weights, zones * zones * (3.0 - 2.0 * zones));
                float slope = dot(weights, 6.0 * zones * (1.0 - zones) / vec2(0.67, 0.53));
                vNormalMapUv.x += normalMapTransform[0][0] * fan * spread / 6.2831853;
                vNormalMapUv.y += 1.25 * rest.y;
                float angularSlope = 1.0 + 0.5 * (c + c*c - s*s) * spread;
                vec3 coatAcross = vec3(c * angularSlope, length(rest.xz) * fan * slope, -s * angularSlope);
                coatAcross = mix(coatAcross, vec3(1, 0, 0), crownBlend(rest));
                vec3 groomRoot = position;
                deformFur(groomRoot, coatAcross);
                vCoatAcross = normalMatrix * coatAcross;
              #elif defined(TAIL)
                vNormalMapUv = uv * vec2(1.0, 3.5);
              #elif defined(ARM)
                vNormalMapUv = uv * vec2(1.0, 1.7);
              #elif defined(EAR) || defined(PAW)
                vNormalMapUv = uv * vec2(2.0, 1.5);
              #endif
            `)
            .replace('#include <beginnormal_vertex>', `
              #include <beginnormal_vertex>
              #ifdef CAT_BODY
                // Lathe duplicates its front meridian for UV wrapping. The
                // recomputed one-sided normals otherwise split the chest highlight.
                if (uv.x < 0.0001 || uv.x > 0.9999) objectNormal.x = 0.0;
                if (dot(rest.xz, rest.xz) < 0.000001) objectNormal = vec3(0, rest.y > 1.0 ? 1.0 : -1.0, 0);
              #endif
              setFurCoordinates();
              vec3 furPosition = position;
              deformFur(furPosition, objectNormal);
              #ifdef CAT_BODY
                vec3 toEye = normalize(-(modelViewMatrix * vec4(furPosition, 1.0)).xyz);
                float facing = dot(normalize(normalMatrix * objectNormal), toEye);
                furPosition += normalize(objectNormal) * (0.009 * (1.0 - uLayeredCoat) * (1.0 - smoothstep(0.0, 0.32, facing)));
              #endif
            `)
            .replace('#include <normal_vertex>', `
              #include <normal_vertex>
              vFurNormal = normalize(transformedNormal);
            `)
            .replace('#include <begin_vertex>', 'vec3 transformed = furPosition;');
          const sampleFurTile = `
            vec4 sampleFurTile(sampler2D tile, vec2 groomUv, float crown) {
              vec4 texel = texture2D(tile, groomUv);
              #ifdef CAT_BODY
                texel = mix(texel, texture2D(tile, crownUv(vRest)), crown);
              #endif
              return texel;
            }
          `;
          shader.fragmentShader = layeredCoat + bodyGroom + 'varying vec3 vRest, vFurNormal;\nvarying float vAlong;\n'
            + 'uniform float uHighSun;\n' + sampleFurTile + shader.fragmentShader
            .replace('#include <map_fragment>', `
              vec2 groomUv = vNormalMapUv;
              float crown = 0.0;
              #ifdef CAT_BODY
                groomUv *= vec2(1.5, 0.88);
                // Switch to a planar groom where the lathe's longitude pinches at the crown.
                crown = crownBlend(vRest);
              #endif
              vec3 fiberNormal = sampleFurTile(normalMap, groomUv, crown).rgb * 2.0 - 1.0;
              vec4 furOrm = sampleFurTile(roughnessMap, groomUv, crown);
              float tipsAtEdge = furOrm.a;
              #ifdef CAT_BODY
                // A side projection keeps individual tips visible where the surface UVs foreshorten.
                vec2 fringeUv = vec2(dot(vRest, vec3(0.34, 0.76, 0.27)), 0.42 * length(vRest.xz));
                tipsAtEdge = mix(texture2D(roughnessMap, fringeUv).a, tipsAtEdge, mix(0.2, 1.0, crown));
              #endif
              vec2 colorUv = vMapUv;
              #if defined(ARM) || defined(TAIL)
                // Tube and end caps share a color map parameterized by facing and length.
                colorUv = vec2(normalize(vFurNormal).z * 0.5 + 0.5, vAlong);
              #endif
              diffuseColor.rgb *= texture2D(map, colorUv).rgb * (0.90 + 0.09 * furOrm.a);
              float facing = dot(normalize(vFurNormal), normalize(vViewPosition));
              float tipDepth = mix(0.15, 0.025, smoothstep(0.025, 0.60, tipsAtEdge));
              #if !defined(FUR_FIN) && !defined(FUR_SHELL)
                // The layered renderer starts from opaque skin and its depth.
                diffuseColor.a = mix(smoothstep(tipDepth - 0.12, tipDepth + 0.07, facing), 1.0, uLayeredCoat);
              #endif
              if (diffuseColor.a < 0.005) discard;
            `)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * furOrm.g;')
            .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * furOrm.b;')
            .replace('#include <aomap_fragment>', THREE.ShaderChunk.aomap_fragment
              .replace('texture2D( aoMap, vAoMapUv ).r', 'furOrm.r'))
            .replace('#include <normal_fragment_maps>', `
              #ifdef CAT_BODY
                vec3 groomAcross = vCoatAcross - normal * dot(vCoatAcross, normal);
                if (dot(groomAcross, groomAcross) > 0.000001) {
                  tbn[0] = normalize(groomAcross);
                  tbn[1] = cross(normal, tbn[0]);
                }
              #endif
              normal = normalize(tbn * vec3(fiberNormal.xy * normalScale, fiberNormal.z));
            `)
            .replace('#include <lights_physical_fragment>', `
              // The derivative frame retains UV stretch for normal mapping. GGX expects
              // unit, perpendicular axes; a collapsed longitude otherwise flashes per triangle.
              vec3 across = tbn[0] - normal * dot(tbn[0], normal);
              if (dot(across, across) < 0.000001) {
                vec3 axis = abs(normal.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0);
                across = cross(axis, normal);
              }
              tbn[0] = normalize(across);
              tbn[1] = normalize(cross(normal, tbn[0]));
              #include <lights_physical_fragment>
              // Keep the reflected light concentrated on the exposed fiber tips.
              #ifdef USE_SHEEN
                float tips = smoothstep(0.05, 0.62, furOrm.a);
                material.sheenColor *= mix(0.22, 1.0, tips);
              #endif
            `)
            .replace('#include <opaque_fragment>', `
              // Compress exposed highlights before sRGB output, preserving the coat hue.
              float peak = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
              if (peak > 0.65) {
                float excess = peak - 0.65;
                outgoingLight *= (0.65 + 0.35 * excess / (0.35 + excess)) / peak;
              }
              #include <opaque_fragment>
            `)
            .replace('#include <tonemapping_fragment>', `
              #include <tonemapping_fragment>
              float coatLuma = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
              gl_FragColor.rgb = max(vec3(0.0), mix(vec3(coatLuma), gl_FragColor.rgb, 1.0 + 0.20 * uHighSun));
              ${daylightPigment}
            `);
        };
        return material;
      },
    });
    return classic;
  }

  /**
   * Volumetric multi-shell fluffy fur halo sharing the exact GPU CAT_BODY / EAR deformation uniforms.
   * Keeps facial features (eyes/nose/mouth) completely crisp while giving chubby cheeks, ears,
   * belly & thighs a tangible plush fuzzy British Shorthair silhouette from every 360-degree orbit angle.
   */
  public createPlushShellMaterial(part: 'CAT_BODY' | 'EAR', shellFraction: number): THREE.ShaderMaterial {
    const defines: Record<string, number> = { [part]: 1 };
    const uniforms: Record<string, THREE.IUniform> = {
      ...this.uniforms,
      uShellFrac: { value: shellFraction },
    };

    const vertexShader = `
      attribute vec3 rest;
      #ifdef CAT_BODY
        uniform vec4 uBend;
        uniform vec3 uHeadRot;
      #endif
      uniform float uPlushAmt;
      uniform float uPlushShellThickness;
      uniform float uShellFrac;
      varying vec3 vRest;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying float vFluffMask;

      void main() {
        vRest = rest;
        vec3 localPos = position;
        vec3 localNrm = normalize(normal);

        float fluffMask = 1.0;
        #ifdef CAT_BODY
          vec3 hp0 = vec3(rest.x / 0.62, (rest.y - 1.56) / 0.44, rest.z / 0.50);
          float hZone = smoothstep(1.22, 1.44, rest.y);
          // Clear central eyes/nose/mouth patch so facial features stay razor sharp!
          float eyeClear = 1.0 - smoothstep(0.36, 0.78, length((hp0.xy - vec2(0.0, 0.06)) / vec2(0.88, 0.74)));
          float frontFace = smoothstep(0.08, 0.52, hp0.z);
          float cheekBoost = (1.0 - smoothstep(0.15, 0.65, abs(hp0.y + 0.24))) * smoothstep(0.55, 0.92, abs(hp0.x)) * hZone;
          float bellyBoost = (1.0 - hZone) * smoothstep(0.04, 0.22, rest.y) * 1.18;
          fluffMask = mix(1.0 + bellyBoost * 0.25, 0.92 + cheekBoost * 0.42, hZone);
          fluffMask *= (1.0 - eyeClear * frontFace * hZone * 0.94);
          // Keep desk base clean
          fluffMask *= smoothstep(0.01, 0.09, rest.y);
        #else
          // Ear shell: fluffy outer edge & base, clear inner ear scoop
          float earInnerClear = (1.0 - smoothstep(0.05, 0.14, abs(rest.x))) * smoothstep(0.04, 0.10, rest.y) * smoothstep(0.0, 0.05, rest.z);
          fluffMask = 0.65 * (1.0 - earInnerClear * 0.85) * smoothstep(-0.04, 0.06, rest.y);
        #endif

        vFluffMask = fluffMask;
        float push = uPlushShellThickness * uShellFrac * fluffMask * uPlushAmt;
        localPos += localNrm * push;

        #ifdef CAT_BODY
          const float HEAD_CY = 1.56;
          const float BODY_H = 1.98;
          const float W_HEAD = 0.9446710;
          const float S_HEAD = 0.8620741;

          float x0 = localPos.x;
          float y0 = localPos.y;
          float z0 = localPos.z;

          float headW = smoothstep(1.14, 1.44, y0);
          float sSpine = smoothstep(0.14, 1.75, y0);
          float wTorso = pow(max(0.0, sSpine), 1.45);
          float w = mix(wTorso, W_HEAD, headW);
          float sw = smoothstep(0.18, BODY_H, y0);
          float headSinkY = HEAD_CY * (1.0 - uBend.z * S_HEAD);
          float swell = 1.0 + uBend.w * (1.0 - smoothstep(0.65, 1.30, y0)) * smoothstep(0.0, 0.25, y0);

          vec3 pDef = vec3(x0 * swell, y0, z0 * swell);

          if (headW > 0.001) {
            float ax = uHeadRot.x * headW;
            float ay = uHeadRot.y * headW;
            float az = uHeadRot.z * headW;
            float cx = cos(ax), sx = sin(ax);
            float cy = cos(ay), sy = sin(ay);
            float cz = cos(az), sz = sin(az);
            mat3 rot = mat3(
              cy * cz + sy * sx * sz,   cx * sz,   -sy * cz + cy * sx * sz,
              -cy * sz + sy * sx * cz,  cx * cz,    sy * sz + cy * sx * cz,
              sy * cx,                 -sx,         cy * cx
            );
            vec3 rel = vec3(pDef.x, pDef.y - HEAD_CY, pDef.z);
            rel = rot * rel;
            pDef = vec3(rel.x, rel.y + HEAD_CY, rel.z);
            localNrm = rot * localNrm;
          }

          float torsoY = pDef.y * (1.0 - uBend.z * sw);
          float headRigidY = pDef.y - HEAD_CY + headSinkY;
          localPos = vec3(pDef.x + uBend.x * w, mix(torsoY, headRigidY, headW), pDef.z + uBend.y * w);
        #endif

        vNormal = normalize(normalMatrix * localNrm);
        vec4 mv = modelViewMatrix * vec4(localPos, 1.0);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `;

    const fragmentShader = `
      uniform vec3 uFur, uEarOuter, uEarTip;
      uniform float uEarOuterAmt, uEarTipAmt, uShade, uPlushAmt, uPlushSilver, uShellFrac;
      varying vec3 vRest;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying float vFluffMask;

      float hash31(vec3 p) {
        p = fract(p * vec3(443.897, 441.423, 437.195));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }
      float vnoise3(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float n000 = hash31(i);
        float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
        float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
        float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
        float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
        float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
        float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
        float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
        float nx00 = mix(n000, n100, f.x);
        float nx10 = mix(n010, n110, f.x);
        float nx01 = mix(n001, n101, f.x);
        float nx11 = mix(n011, n111, f.x);
        return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
      }

      void main() {
        if (uPlushAmt < 0.01 || vFluffMask < 0.04) discard;
        vec3 p = vRest;
        vec3 n = normalize(vNormal);
        vec3 v = normalize(vViewDir);
        float ndv = clamp(dot(n, v), 0.0, 1.0);

        // Layered shaggy British Shorthair fur strands (drooping slightly downward on outer shells!)
        vec3 sampleP = p + vec3(0.0, uShellFrac * 0.022, 0.0);
        float clump = vnoise3(vec3(sampleP.x * 16.0, sampleP.y * 8.5, sampleP.z * 16.0));
        float strand = vnoise3(vec3(sampleP.x * 34.0, sampleP.y * 22.0, sampleP.z * 34.0));
        float density = clump * 0.58 + strand * 0.42;

        // Higher outer shells narrow into fine soft fur tips
        float cutoff = mix(0.28, 0.64, uShellFrac);
        float alpha = smoothstep(cutoff - 0.14, cutoff + 0.16, density);
        alpha *= mix(0.56, 0.24, uShellFrac) * clamp(vFluffMask, 0.0, 1.0) * uPlushAmt;
        // Emphasize silhouette fuzz & soft shaggy tufts without washing out inner volume
        float rimBoost = mix(0.62, 1.32, pow(1.0 - ndv, 1.15));
        alpha = clamp(alpha * rimBoost, 0.0, 0.78);
        if (alpha < 0.02) discard;

        vec3 col = uFur;
        #ifdef EAR
          col = mix(col, uEarOuter, uEarOuterAmt * smoothstep(0.0, 0.12, abs(p.y)));
          col = mix(col, uEarTip, uEarTipAmt * smoothstep(0.16, 0.38, abs(p.y)));
        #endif

        float keyLit = dot(n, vec3(-0.2785, 0.7361, 0.6167));
        float wrap = keyLit * 0.5 + 0.5;
        float shadeMul = mix(0.84, 1.10, smoothstep(0.12, 0.92, wrap));
        col *= mix(1.0, shadeMul, uShade);

        // Darker roots -> soft silver-blue luminous fur tips!
        float tipLift = mix(0.92, 1.24, uShellFrac);
        col *= tipLift;
        col += vec3(0.068, 0.078, 0.096) * uShellFrac * (0.45 + 0.55 * (1.0 - ndv)) * uPlushSilver * uPlushAmt;

        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }
    `;

    return new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      defines,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.FrontSide,
    });
  }

  public setDaylight(instant: Date, sources = ALL_LIGHT_SOURCES, sky?: PreviewSky): void {
    const observer = sky ? new Observer(sky.latitude, sky.longitude, 0) : BEIJING;
    const sunAltitude = setCelestialDirection(this.sunLight, Body.Sun, instant, observer);
    if (!this.isNight && this.bulbEnabled) this.setBulbEnabled(false);
    const moonAltitude = setCelestialDirection(this.moonLight, Body.Moon, instant, observer);
    const sun = 127000 * atmosphericTransmission(sunAltitude);
    // Apparent V magnitude includes the lunar phase law and Earth-Moon distance.
    const moon = moonAltitude > 0 ? 10 ** (-0.4 * (Illumination(Body.Moon, instant).mag + 14.18))
      * atmosphericTransmission(moonAltitude) : 0;
    const scatteredSun = 400 * Math.exp(Math.min(0, sunAltitude) / 1.5)
      + 16000 * Math.max(0, this.sunLight.position.y) ** 0.7;
    const skyHorizontal = 0.002 + scatteredSun + 0.12 * moon * Math.max(0, this.moonLight.position.y);
    const meterLux = skyHorizontal + sun * Math.max(0, this.sunLight.position.y)
      + moon * Math.max(0, this.moonLight.position.y);
    // As direct sunlight builds, anchor exposure near EV 14 so automatic
    // compensation preserves brightness differences between low sun and noon.
    const daylightLux = sun + scatteredSun;
    const daylightWeight = daylightLux / (daylightLux + 4000);
    const adaptedLux = THREE.MathUtils.lerp(meterLux, 40960, daylightWeight);
    const autoEV = THREE.MathUtils.clamp(Math.log2(adaptedLux / 2.5), -5, 16);
    const highSun = THREE.MathUtils.smoothstep(sunAltitude, 8, 28);
    this.targetEV = sky?.fixedEV ?? (autoEV + 0.40 * highSun);
    // Reference the portrait lamp to the adapted scene so it remains usable at night.
    this.bulbReferenceGain = 2 ** autoEV;
    this.shadowsEnabled = sources.selfShadow !== false;
    this.highSun.value = highSun;
    // Entering fur mode and scrubbing the preview both need the correct exposure on the first frame.
    if (!this.physicalEnabled || sky || !Number.isFinite(this.exposureEV)) this.exposureEV = this.targetEV;
    this.sunLux = sources.sun ? sun : 0;
    this.moonLux = sources.moon ? moon : 0;
    // Shadow cost tracks the direct-light contribution. Keep the dominant light at night too.
    const strongest = Math.max(this.sunLux, this.moonLux);
    for (const [light, lux] of [[this.sunLight, this.sunLux], [this.moonLight, this.moonLux]] as const) {
      const threshold = light.shadow.autoUpdate ? 0.005 : 0.01;
      light.shadow.autoUpdate = this.shadowsEnabled && lux > 0 && lux >= strongest * threshold;
      light.shadow.radius = light.shadow.autoUpdate ? 1 : 0;
    }
    // A grazing sun casts an extremely long silhouette. Ease it in over the
    // first six degrees. Moon shadows also need enough light to stand out in twilight.
    const { smoothstep } = THREE.MathUtils;
    const sunWeight = this.sunLight.shadow.autoUpdate ? smoothstep(sunAltitude, 0, 6)
      * smoothstep(this.sunLux / strongest, 0.01, 0.1) : 0;
    const moonWeight = this.moonLight.shadow.autoUpdate ? smoothstep(moonAltitude, 0, 6)
      * smoothstep(this.moonLux, 0.005, 0.025)
      * smoothstep(this.moonLux / Math.max(strongest, scatteredSun), 0.01, 0.1) : 0;
    this.desktopShadowWeights.value.set(sunWeight, moonWeight);
    // Keep markings readable through twilight as the daylight meter adapts.
    // Express the sky fill in lux so fixed exposures still respond normally.
    const twilight = smoothstep(sunAltitude, -24, -10) * (1 - smoothstep(sunAltitude, 0, 12));
    const diffuseLux = Math.max(0.20 * skyHorizontal, 0.16 * adaptedLux * twilight);
    // A moonless night retains readable fur markings at automatic exposure.
    // Convert the minimum fill to lux so manual exposure still scales it.
    const minimumSkyLux = 0.24 * 2 ** autoEV;
    this.skyLux = sources.environment ? Math.max(minimumSkyLux, diffuseLux + 0.28 * sun + 0.22 * moon) : 0;
    this.sunLight.color.setRGB(1, 0.52 + 0.46 * THREE.MathUtils.smoothstep(sunAltitude, 0, 30),
      0.26 + 0.68 * THREE.MathUtils.smoothstep(sunAltitude, 0, 30));
    if (this.skyMap && this.mappedSun.distanceToSquared(this.sunLight.position) > 0.0003) {
      this.refreshSkyMap();
    }
    this.appliedGain = -1;
    this.updateExposure();
  }

  public updateExposure(): void {
    const now = performance.now();
    const blend = 1 - Math.exp(-(now - this.lastExposureTime) / 750);
    this.lastExposureTime = now;
    this.exposureEV = THREE.MathUtils.lerp(this.exposureEV, this.targetEV, blend);
    if (Math.abs(this.exposureEV - this.targetEV) < 0.001) this.exposureEV = this.targetEV;
    // Pre-expose the linear fur lighting, keeping the transparent desktop composition independent.
    const gain = 2 ** -this.exposureEV;
    if (gain === this.appliedGain) return;
    this.appliedGain = gain;
    this.sunLight.intensity = this.sunLux * gain;
    this.updateBulb();
    this.moonLight.intensity = this.moonLux * gain;
    this.reflectionIntensity = this.skyLux * gain;
    if (this.skyMap) this.partMaterials.setEnvironment(this.skyMap, this.reflectionIntensity);
    this.desktopSkyLight.value.copy(this.diffuseSky).multiplyScalar(this.reflectionIntensity);
    for (const detail of this.details.values()) detail.setEnvironmentIntensity(this.reflectionIntensity);
    for (const pair of this.variants.values()) {
      if (pair.physical) pair.physical.envMapIntensity = this.reflectionIntensity;
    }
  }

  public applyPalette(p: FurPalette3D, spots: CatSpot[] = []): void {
    const key = JSON.stringify([p, spots]);
    if (key !== this.paletteKey) {
      this.paletteKey = key;
      this.baseColorsDirty = true;
    }
    const setColor = (key: string, hex: string) => {
      (this.uniforms[key].value as THREE.Color).set(hex);
    };
    setColor('uFur', p.fur);
    setColor('uLight', p.light);
    setColor('uDark', p.dark);
    setColor('uPatchA', p.patchA);
    setColor('uPatchB', p.patchB);
    setColor('uPoint', p.point);
    setColor('uInner', p.inner);
    setColor('uPawColor', p.paw);
    this.uniforms.uStripes.value = p.stripes;
    this.uniforms.uMuzzle.value = p.muzzle;
    this.uniforms.uBib.value = p.bib;
    this.uniforms.uCalico.value = p.calico;
    this.uniforms.uTuxedo.value = p.tuxedo;
    this.uniforms.uPoints.value = p.points;
    this.uniforms.uInnerAmt.value = p.innerAmt;
    this.uniforms.uShade.value = p.shade;
    this.uniforms.uIsDarkFur.value = p.isDarkFur ? 1.0 : 0.0;
    if (p.earOuter) {
      setColor('uEarOuter', p.earOuter);
      this.uniforms.uEarOuterAmt.value = 1.0;
    } else {
      this.uniforms.uEarOuterAmt.value = 0.0;
    }
    if (p.earTip) {
      setColor('uEarTip', p.earTip);
      this.uniforms.uEarTipAmt.value = 1.0;
    } else {
      this.uniforms.uEarTipAmt.value = 0.0;
    }
    if (p.armColor) {
      setColor('uArmColor', p.armColor);
      this.uniforms.uArmColorAmt.value = 1.0;
    } else {
      this.uniforms.uArmColorAmt.value = 0.0;
    }
    if (p.tailBase) {
      setColor('uTailBase', p.tailBase);
      this.uniforms.uTailBaseAmt.value = 1.0;
    } else {
      this.uniforms.uTailBaseAmt.value = 0.0;
    }
    if (p.tailTip) {
      setColor('uTailTip', p.tailTip);
      this.uniforms.uTailTipAmt.value = 1.0;
    } else {
      this.uniforms.uTailTipAmt.value = 0.0;
    }
    this.uniforms.uTailStripes.value = p.tailStripes ?? p.stripes;
    this.uniforms.uTailGradient.value = p.tailGradient ?? 0;

    const list = Array.isArray(spots) ? spots.slice(0, MAX_CUSTOM_SPOTS) : [];
    const posArr = this.uniforms.uSpotPos.value as THREE.Vector4[];
    const colArr = this.uniforms.uSpotCol.value as THREE.Vector4[];
    const metaArr = this.uniforms.uSpotMeta.value as THREE.Vector4[];
    const tmpCol = new THREE.Color();
    this.uniforms.uSpotCount.value = list.length;

    for (let i = 0; i < list.length; i++) {
      const sp = list[i];
      const partCode =
        sp.part === 'head' ? 0 : sp.part === 'body' ? 1 : sp.part === 'leftArm' ? 2 : 3;
      if (partCode === 0) {
        posArr[i].set(sp.x, -sp.y, Math.max(0.06, sp.rx / 55), Math.max(0.06, sp.ry / 45));
      } else if (partCode === 1) {
        posArr[i].set(sp.x, -sp.y, Math.max(0.06, sp.rx / 65), Math.max(0.06, sp.ry / 65));
      } else {
        posArr[i].set(
          Math.max(0.08, Math.min(0.92, sp.x)),
          sp.y || 0,
          Math.max(0.06, sp.rx / 95),
          Math.max(0.06, sp.ry / 30),
        );
      }
      const rawSpotCol = sp.color || '#3c3634';
      const parsedSpot = parseRgbOrHexColor(rawSpotCol, '');
      try {
        tmpCol.set(parsedSpot.hex || rawSpotCol);
      } catch {
        tmpCol.set('#3c3634');
      }
      colArr[i].set(tmpCol.r, tmpCol.g, tmpCol.b, sp.opacity ?? parsedSpot.opacity ?? 0.85);
      metaArr[i].set(partCode, -(sp.rotation || 0), 0, 0);
    }
  }
}
