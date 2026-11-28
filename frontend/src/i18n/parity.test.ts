import { describe, expect, it } from 'vitest';

import en from './en.json';
import ms from './ms.json';

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === 'string' ? [path] : flatten(value, path);
  });
}

function lookup(tree: Tree, path: string): string | undefined {
  return path.split('.').reduce<string | Tree | undefined>((node, part) => {
    return typeof node === 'object' && node !== null ? (node as Tree)[part] : undefined;
  }, tree) as string | undefined;
}

describe('translations', () => {
  it('has the same keys in English and Bahasa Malaysia', () => {
    expect(flatten(ms).sort()).toEqual(flatten(en).sort());
  });

  it('has no empty copy', () => {
    for (const tree of [en, ms] as Tree[]) {
      for (const key of flatten(tree)) {
        expect(lookup(tree, key), key).toBeTruthy();
      }
    }
  });
});
