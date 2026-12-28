import { Role } from '@prisma/client';
import { createActor, createWorkspace, idOf, Workspace } from './support/actors';
import { E2eApp, startE2eApp } from './support/e2e-app';

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// What only a real database can show: requests that run at the same time.
describe('Simultaneous requests (e2e)', () => {
  let e2e: E2eApp;
  let work: Workspace;

  beforeAll(async () => {
    e2e = await startE2eApp();
  });

  beforeEach(async () => {
    await e2e.reset();
    work = await createWorkspace(e2e);
  });

  afterAll(() => e2e?.close());

  describe('WON and LOST for one deal', () => {
    const storedDeal = (id: number) => e2e.prisma.deal.findUniqueOrThrow({ where: { id } });

    it('one wins, the other is a 409 that saves and logs nothing', async () => {
      for (let round = 0; round < 10; round++) {
        const id = idOf(
          await work.anna.post('/deals', { title: 'Race', clientId: work.clientId }).expect(201),
        );

        const [won, lost] = await Promise.all([
          work.anna.patch(`/deals/${id}`, { stage: 'WON', title: 'Winner is WON' }),
          work.anna.patch(`/deals/${id}`, { stage: 'LOST', title: 'Winner is LOST' }),
        ]);

        expect([won.status, lost.status].sort()).toEqual([200, 409]);
        const stage = won.status === 200 ? 'WON' : 'LOST';
        await expect(storedDeal(id)).resolves.toMatchObject({
          stage,
          title: `Winner is ${stage}`,
        });

        const log = await e2e.prisma.activityLog.findMany({
          where: { entity: 'Deal', entityId: id, action: 'CHANGE_STAGE' },
        });
        expect(log.map((entry) => entry.details)).toEqual([{ stage }]);
      }
    });

    // No luck involved: the second request reads the deal while the first change is not committed.
    it('the later one waits for the change in progress and then respects it', async () => {
      const { anna, dealId } = work;
      let later: Promise<{ status: number; body: unknown }> | undefined;

      await e2e.prisma.$transaction(async (tx) => {
        await tx.deal.update({ where: { id: dealId }, data: { stage: 'WON' } });
        later = anna.patch(`/deals/${dealId}`, { stage: 'LOST' }).then((response) => response);
        await pause(500);
      });

      const response = await later;
      expect(response?.status).toBe(409);
      expect(response?.body).toHaveProperty(
        'message',
        'A WON deal cannot move to LOST: WON and LOST are final stages',
      );
      await expect(storedDeal(dealId)).resolves.toHaveProperty('stage', 'WON');
    });
  });

  it('several managers claim one client: one gets it', async () => {
    const managers = await Promise.all(
      ['Clara', 'Dan', 'Eva', 'Fred'].map((name) => createActor(e2e, name, Role.MANAGER)),
    );

    for (let round = 0; round < 5; round++) {
      const id = idOf(await work.admin.post('/clients', { name: 'Wanted' }).expect(201));

      const statuses = await Promise.all(
        managers.map(async (manager) => (await manager.post(`/clients/${id}/claim`)).status),
      );

      expect([...statuses].sort()).toEqual([201, 409, 409, 409]);
      const links = await e2e.prisma.clientManager.findMany({ where: { clientId: id } });
      expect(links.map((link) => link.userId)).toEqual([managers[statuses.indexOf(201)].id]);
    }
  });
});
