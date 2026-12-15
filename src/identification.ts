export type IdentificationCandidate = {
  id: string;
  label: string;
  description: string;
  url: string;
  source: string;
  year?: string;
  brand?: string;
  category?: string;
};

const clean = (value: string) => value.replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();

export function suggestSearchText(ocrText: string): string {
  const lines = ocrText.split(/\r?\n/).map(clean).filter(line => line.length >= 3 && line.length <= 90);
  const noise = /^(www\.|https?:|barcode|code.barres|made in|copyright|©|\d{1,3})/i;
  const useful = lines.filter(line => !noise.test(line));
  useful.sort((a, b) => scoreLine(b) - scoreLine(a));
  return useful.slice(0, 3).join(' ').slice(0, 140);
}
function scoreLine(line: string): number {
  const letters = (line.match(/[A-Za-zÀ-ÿ]/g) || []).length;
  const digits = (line.match(/\d/g) || []).length;
  return letters * 2 - digits + (line.length >= 5 && line.length <= 45 ? 12 : 0);
}

async function wikidata(query: string, category: string, signal?: AbortSignal): Promise<IdentificationCandidate[]> {
  const url = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(query)}&language=fr&uselang=fr&format=json&origin=*`;
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Wikidata ne répond pas.');
  const data = await response.json();
  return (data.search || []).slice(0, 6).map((item: any) => ({
    id: `wd-${item.id}`, label: item.label || query, description: item.description || 'Description non renseignée',
    url: `https://www.wikidata.org/wiki/${item.id}`, source: 'Wikidata', category
  }));
}
async function musicBrainz(query: string, signal?: AbortSignal): Promise<IdentificationCandidate[]> {
  const response = await fetch(`https://musicbrainz.org/ws/2/release/?query=${encodeURIComponent(query)}&fmt=json&limit=8`, { signal, headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('MusicBrainz ne répond pas.');
  const data = await response.json();
  return (data.releases || []).map((release: any) => {
    const artist = release['artist-credit']?.map((credit: any) => credit.name || credit.artist?.name).filter(Boolean).join(', ') || '';
    const year = String(release.date || '').slice(0, 4);
    const label = release.title || query;
    return { id: `mb-${release.id}`, label, description: [artist, release['release-group']?.['primary-type'], release.country, year].filter(Boolean).join(' · ') || 'Album / édition', url: `https://musicbrainz.org/release/${release.id}`, source: 'MusicBrainz', year, brand: artist, category: 'Musique & vinyles' };
  });
}
async function openLibrary(query: string, signal?: AbortSignal): Promise<IdentificationCandidate[]> {
  const response = await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=8`, { signal });
  if (!response.ok) throw new Error('Open Library ne répond pas.');
  const data = await response.json();
  return (data.docs || []).slice(0, 8).map((book: any) => ({
    id: `ol-${book.key}`, label: book.title || query,
    description: [book.author_name?.slice(0, 2).join(', '), book.first_publish_year, book.publisher?.[0]].filter(Boolean).join(' · ') || 'Livre / bande dessinée',
    url: `https://openlibrary.org${book.key}`, source: 'Open Library', year: book.first_publish_year ? String(book.first_publish_year) : '', brand: book.author_name?.[0] || '', category: 'BD & comics'
  }));
}

export async function searchIdentification(query: string, category: string, signal?: AbortSignal): Promise<IdentificationCandidate[]> {
  const term = clean(query);
  if (!term) return [];
  let results: IdentificationCandidate[] = [];
  if (category === 'Musique & vinyles') {
    try { results = await musicBrainz(term, signal); } catch { /* fallback below */ }
  } else if (category === 'BD & comics' || category === 'Livres & magazines') {
    try { results = await openLibrary(term, signal); } catch { /* fallback below */ }
  }
  if (results.length < 4) {
    try { results = [...results, ...(await wikidata(term, category, signal))]; } catch { /* keep source results */ }
  }
  const seen = new Set<string>();
  return results.filter(item => { const key = `${item.label.toLocaleLowerCase('fr')}|${item.source}`; if (seen.has(key)) return false; seen.add(key); return true; }).slice(0, 10);
}
