// The id in /clients/:id comes straight from the URL, so anyone can type anything. Only plain
// positive whole numbers become an id; everything else ("abc", "0", "007", "1.5", "1e3", "-1",
// " 5", a number beyond 2^53) is "no such client" and never reaches the API.
export function parseClientId(raw: unknown): number | null {
  if (typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : null;
}
