import { describe, expect, it } from 'vitest';
import { CURATED_SITES } from './curatedSites';
import {
  WORKSPACE_TEMPLATES,
  getWorkspaceTemplate,
  type WorkspaceTemplateId,
} from './workspaceTemplates';
import { DEFAULT_ITEM_SIZES } from '../store/migrations';
import { fitsInGrid, overlaps } from '../layout/placement';

describe('workspaceTemplates', () => {
  it('defines the four required Simplified Chinese starter templates', () => {
    expect(WORKSPACE_TEMPLATES.map((t) => t.id)).toEqual(['blank', 'ai', 'dev', 'study']);
    expect(WORKSPACE_TEMPLATES.map((t) => t.name)).toEqual([
      '空白页',
      'AI 灵感',
      '研发工作台',
      '专注学习',
    ]);
  });

  it('reuses CURATED_SITES entries and DEFAULT_ITEM_SIZES with non-overlapping grid positions', () => {
    const curatedByUrl = new Map(CURATED_SITES.map((site) => [site.url, site]));

    for (const template of WORKSPACE_TEMPLATES) {
      expect(getWorkspaceTemplate(template.id)).toBe(template);

      if (template.id === 'blank') {
        expect(template.pageMeta).toEqual({ name: '' });
        expect(template.items).toHaveLength(0);
        continue;
      }

      expect(template.pageMeta.name).toBe(template.name);
      expect(template.pageMeta.icon).toBeTruthy();
      expect(template.items.length).toBeGreaterThan(0);

      const rects = template.items.map((spec) => ({
        x: spec.desiredPosition.x,
        y: spec.desiredPosition.y,
        w: spec.w,
        h: spec.h,
      }));

      for (let i = 0; i < template.items.length; i += 1) {
        const spec = template.items[i];
        const defaultSize = DEFAULT_ITEM_SIZES[spec.type];
        expect(defaultSize).toBeDefined();
        expect(spec.w).toBe(defaultSize.w);
        expect(spec.h).toBe(defaultSize.h);
        expect(fitsInGrid(rects[i])).toBe(true);

        if (spec.type === 'shortcut') {
          const site = curatedByUrl.get(String(spec.data?.url));
          expect(site).toBeDefined();
          expect(spec.data?.title).toBe(site?.title);
        }

        for (let j = i + 1; j < rects.length; j += 1) {
          expect(overlaps(rects[i], rects[j])).toBe(false);
        }
      }
    }
  });

  it('returns undefined for an unknown template id', () => {
    expect(getWorkspaceTemplate('unknown' as WorkspaceTemplateId)).toBeUndefined();
  });
});
