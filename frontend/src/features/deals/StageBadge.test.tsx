import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { dealStageValues } from '@/api/schema';
import { StageBadge } from '@/features/deals/StageBadge';
import type { DealStage } from '@/lib/api/endpoints/deals';
import { STAGE_LABELS } from '@/lib/labels';

describe('StageBadge', () => {
  it('shows the label of every stage', () => {
    expect(dealStageValues).toEqual(['NEW', 'QUALIFICATION', 'NEGOTIATION', 'WON', 'LOST']);
    for (const stage of dealStageValues) {
      expect(renderToStaticMarkup(<StageBadge stage={stage} />)).toContain(
        `>${STAGE_LABELS[stage]}</span>`,
      );
    }
  });

  it('gives every stage its own colour', () => {
    const colours = dealStageValues.map(
      (stage) => /bg-[a-z]+-50/.exec(renderToStaticMarkup(<StageBadge stage={stage} />))?.[0],
    );
    expect(colours.every(Boolean)).toBe(true);
    expect(new Set(colours).size).toBe(dealStageValues.length);
  });

  it('shows a stage it does not know as it came, in a neutral colour', () => {
    const out = renderToStaticMarkup(<StageBadge stage={'ARCHIVED' as DealStage} />);
    expect(out).toContain('>ARCHIVED</span>');
    expect(out).toContain('bg-slate-100');
  });
});
