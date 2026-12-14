import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import * as THREE from 'three';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false },
});
after(() => vite.close());
const { WardrobeMaterials } = await vite.ssrLoadModule('/src/petPartMaterials.ts');
const { CustomParts3DStage } = await vite.ssrLoadModule('/src/wardrobeParts3d.ts');

const skin = { id: 'tuxedo', builtin: true };

function createStage() {
  const engine = {
    bodyMesh: new THREE.Mesh(),
    ears: [-1, 1].map(s => ({ s, mesh: new THREE.Mesh() })),
    wardrobeMaterials: new WardrobeMaterials(),
    furSystem: { uniforms: {} },
  };
  const stage = new CustomParts3DStage(engine);
  // The app creates the wardrobe before applying the user's render mode.
  const coat = new THREE.MeshPhysicalMaterial();
  engine.bodyMesh.material = coat;
  for (const ear of engine.ears) ear.mesh.material = coat;
  return { engine, stage, coat };
}

test('applying an empty wardrobe preserves the active physical coat', async () => {
  const { engine, stage, coat } = createStage();
  await stage.apply(null, skin);
  assert.equal(engine.bodyMesh.material, coat);
  assert.equal(engine.ears[0].mesh.material, coat);
  stage.dispose();
  assert.equal(engine.bodyMesh.material, coat);
});

test('a body texture leaves ears alone and removal restores the latest render mode', async () => {
  const { engine, stage, coat } = createStage();
  stage.texCache.set('body', { url: 'cached', textures: [new THREE.Texture()] });
  await stage.apply({ body: { croppedDataUrl: 'cached' } }, skin);
  const custom = engine.bodyMesh.material;
  assert.notEqual(custom, coat);
  assert.equal(engine.ears[1].mesh.material, coat);
  const classic = new THREE.ShaderMaterial();
  engine.wardrobeMaterials.withBaseMaterials(() => {
    assert.equal(engine.bodyMesh.material, coat);
    engine.bodyMesh.material = classic;
  });
  assert.equal(engine.bodyMesh.material, custom);
  await stage.apply({}, skin);
  assert.equal(engine.bodyMesh.material, classic);
  stage.dispose();
});
