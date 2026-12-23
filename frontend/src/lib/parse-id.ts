// The id in a URL such as /clients/:id or /deals/:id comes straight from the address bar, so anyone
// can type anything. Only plain positive whole numbers become an id; everything else ("abc", "0",
// "007", "1.5", "1e3", "-1", " 5") is "no such record" and never reaches the API. `max` is the
// largest id the page may ask for (a number beyond it cannot exist in the database either).
export function parseId(raw: unknown, max: number = Number.MAX_SAFE_INTEGER): number | null {
  if (typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id <= max ? id : null;
}
