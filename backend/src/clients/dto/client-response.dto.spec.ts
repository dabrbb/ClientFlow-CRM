import { Client, ClientStatus, Prisma } from '@prisma/client';
import { ClientResponseDto } from './client-response.dto';
import { ClientsPageResponseDto } from './clients-response.dto';

const aClient: Client = {
  id: 5,
  name: 'Acme',
  email: 'a@acme.com',
  phone: null,
  status: ClientStatus.LEAD,
  deletedAt: null,
  createdAt: new Date('2026-01-02T03:04:05.000Z'),
  updatedAt: new Date('2026-01-03T03:04:05.000Z'),
  userId: 1,
};

describe('ClientResponseDto', () => {
  it('serializes to exactly the JSON of the raw Client row, key order included', () => {
    expect(JSON.stringify(new ClientResponseDto(aClient))).toBe(JSON.stringify(aClient));
  });

  it('keeps null columns and an archive date', () => {
    const archived: Client = { ...aClient, email: null, deletedAt: new Date(10) };

    expect(JSON.parse(JSON.stringify(new ClientResponseDto(archived)))).toEqual(
      JSON.parse(JSON.stringify(archived)),
    );
  });

  it('exposes every column of the table and nothing else', () => {
    // Fails when a column is added to or removed from the schema: adding it to the API is a
    // deliberate change of the contract, not something that should happen by accident.
    expect(Object.keys(new ClientResponseDto(aClient))).toEqual(
      Object.values(Prisma.ClientScalarFieldEnum),
    );
  });

  it('drops anything that is not a mapped field', () => {
    const dto = new ClientResponseDto({ ...aClient, internalNote: 'x' } as Client);

    expect(dto).not.toHaveProperty('internalNote');
  });
});

describe('ClientsPageResponseDto', () => {
  it('wraps mapped clients with the page meta', () => {
    const page = new ClientsPageResponseDto([aClient], 2, 10, 25);

    expect(page.data[0]).toBeInstanceOf(ClientResponseDto);
    expect(JSON.parse(JSON.stringify(page))).toEqual({
      data: [JSON.parse(JSON.stringify(aClient))],
      meta: { page: 2, limit: 10, total: 25, pages: 3 },
    });
  });

  it('has an empty page for no clients', () => {
    expect(new ClientsPageResponseDto([], 1, 10, 0)).toEqual({
      data: [],
      meta: { page: 1, limit: 10, total: 0, pages: 0 },
    });
  });
});
