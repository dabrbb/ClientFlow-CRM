import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterContextProvider,
} from '@tanstack/react-router';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { KpiGrid } from '@/features/dashboard/KpiGrid';
import { countByStage } from '@/features/dashboard/compute';
import { filterDeals } from '@/features/deals/deals-query';
import { deal } from '@/test/fixtures';

it('each number opens the list it counts', () => {
  // Links only need some router; the real one would start the session.
  const router = createRouter({
    routeTree: createRootRoute(),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  const out = renderToStaticMarkup(
    <RouterContextProvider router={router as never}>
      <KpiGrid isAdmin refreshKey={0} />
    </RouterContextProvider>,
  );
  const links = [...out.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => [
    m[2],
    m[1],
  ]);
  expect(links).toEqual([
    ['Clients', '/clients'],
    ['Active deals', '/deals?stage=OPEN'],
    ['Won deals', '/deals?stage=WON'],
    ['Lost deals', '/deals?stage=LOST'],
    ['Tasks today', '/tasks'],
    ['Total won value', '/deals?stage=WON'],
  ]);
});

it('the open-deals filter shows the deals of the three open stages', () => {
  const deals = (['NEW', 'QUALIFICATION', 'NEGOTIATION', 'WON', 'LOST'] as const).map((stage, i) =>
    deal({ id: i + 1, stage }),
  );
  const shown = filterDeals(deals, { search: '', stage: 'OPEN', client: undefined });
  expect(shown.map((d) => d.stage)).toEqual(['NEW', 'QUALIFICATION', 'NEGOTIATION']);
  expect(countByStage(deals).reduce((sum, stat) => sum + stat.count, 0)).toBe(5);
});
