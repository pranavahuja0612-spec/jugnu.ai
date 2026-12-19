import { BufferGeometry, Material, Mesh, Points, Sprite, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { LIFE_AREAS } from '../types';
import { buildLandmark, createGlowTexture, createRandom, disposeTree } from './gardenGeometry';

function countVisibleDescendants(landmark: ReturnType<typeof buildLandmark>, bloom: number): number {
  landmark.pose({ bloom, strain: 0, time: 0 });
  landmark.group.updateMatrixWorld(true);
  const scale = new Vector3();
  let visible = 0;
  landmark.group.traverse((item) => {
    if (item === landmark.group) return;
    item.getWorldScale(scale);
    if (Math.min(scale.x, scale.y, scale.z) > 0.01) visible += 1;
  });
  return visible;
}

describe('buildLandmark', () => {
  it.each(LIFE_AREAS)('builds %s with children and poses across bloom 1..3 and strain 0..1', (area) => {
    const landmark = buildLandmark(area, createGlowTexture());
    expect(landmark.group.children.length).toBeGreaterThan(0);

    for (const bloom of [1, 2, 3]) {
      for (const strain of [0, 1]) {
        expect(() => landmark.pose({ bloom, strain, time: 0.5 })).not.toThrow();
      }
    }
  });

  it.each(LIFE_AREAS.filter((area) => area !== 'growth'))(
    'shows more descendants at bloom 3 than bloom 1 for %s',
    (area) => {
      const landmark = buildLandmark(area, createGlowTexture());
      expect(countVisibleDescendants(landmark, 3)).toBeGreaterThan(countVisibleDescendants(landmark, 1));
    },
  );
});

describe('disposeTree', () => {
  it('disposes every geometry and material and empties the group', () => {
    const landmark = buildLandmark('people', createGlowTexture());
    const geometries = new Set<BufferGeometry>();
    const materials = new Set<Material>();

    landmark.group.traverse((item) => {
      if (item instanceof Mesh || item instanceof Points || item instanceof Sprite) {
        geometries.add(item.geometry);
        for (const material of [item.material].flat()) materials.add(material);
      }
    });

    const geoSpies = [...geometries].map((geometry) => vi.spyOn(geometry, 'dispose'));
    const matSpies = [...materials].map((material) => vi.spyOn(material, 'dispose'));

    disposeTree(landmark.group);

    for (const spy of [...geoSpies, ...matSpies]) expect(spy).toHaveBeenCalled();
    expect(landmark.group.children).toHaveLength(0);
  });
});

describe('createRandom', () => {
  it('produces repeatable sequences for the same seed', () => {
    const first = createRandom(42);
    const second = createRandom(42);
    const seq1 = Array.from({ length: 5 }, () => first());
    const seq2 = Array.from({ length: 5 }, () => second());

    expect(seq1).toEqual(seq2);
  });
});
