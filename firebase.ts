import type { Item, Universe } from './db';

const API_KEY = import.meta.env.VITE_FIREBASE_API_KEY || '';
const PROJECT_ID = import.meta.env.VITE_FIREBASE_PROJECT_ID || '';
const SESSION_KEY = 'geekotheque-firebase-session-v1';
const TOMBSTONES_KEY = 'geekotheque-sync-tombstones-v1';
const PHOTO_LIMIT = 700_000;
const OWNER_EMAIL = 'do060976@gmail.com';

export type Session = { idToken: string; refreshToken: string; expiresAt: number; user: { id: string; email: string } };
type Tombstone = { id: string; kind: 'item' | 'universe'; updated: number };
type FirestoreDocument = { name: string; fields?: Record<string, Value> };
type RemoteRecord = { id: string; data: Record<string, any>; updated: number; deleted: boolean };
type Value = Record<string, any>;

export const isFirebaseConfigured = () => Boolean(API_KEY && PROJECT_ID);
export function getSession(): Session | null {
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null') as Session | null;
    return session?.user?.email?.toLowerCase() === OWNER_EMAIL ? session : null;
  } catch { return null; }
}
function saveSession(session: Session | null) {
  if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else localStorage.removeItem(SESSION_KEY);
}
function sessionFrom(data: any): Session {
  return { idToken: data.idToken, refreshToken: data.refreshToken, expiresAt: Date.now() + Number(data.expiresIn) * 1000, user: { id: data.localId, email: data.email } };
}
async function jsonRequest(url: string, init: RequestInit = {}) {
  const response = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', ...(init.headers || {}) } });
  let data: any;
  try { data = await response.json(); } catch { data = null; }
  if (!response.ok) {
    const code = data?.error?.message || `HTTP_${response.status}`;
    const messages: Record<string, string> = {
      'EMAIL_EXISTS': 'Cette adresse a déjà un compte Firebase. Connecte-toi avec ce compte.',
      'OPERATION_NOT_ALLOWED': 'Active la connexion par e-mail et mot de passe dans Firebase Authentication.',
      'INVALID_PASSWORD': 'Adresse e-mail ou mot de passe incorrect.',
      'EMAIL_NOT_FOUND': 'Aucun compte Firebase trouvé. Crée d’abord le compte avec cette adresse.',
      'INVALID_LOGIN_CREDENTIALS': 'Adresse e-mail ou mot de passe incorrect.',
      'USER_DISABLED': 'Ce compte Firebase est désactivé.',
      'INVALID_API_KEY': 'La clé Firebase configurée est invalide.',
      'PERMISSION_DENIED': 'Firestore a refusé l’accès. Vérifie que les règles publiées autorisent ton compte sur les collections objets, univers et photos.',
    };
    throw new Error(messages[code] || (String(code).includes('PERMISSION_DENIED') ? messages.PERMISSION_DENIED : '') || data?.error?.message || `Erreur Firebase (${response.status}).`);
  }
  return data;
}
function requireOwner(email: string) {
  if (email.trim().toLowerCase() !== OWNER_EMAIL) throw new Error(`Utilise le compte Firebase ${OWNER_EMAIL}, autorisé par les règles privées.`);
}
async function sendVerification(idToken: string) {
  await jsonRequest(`https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(API_KEY)}`, {
    method: 'POST', body: JSON.stringify({ requestType: 'VERIFY_EMAIL', idToken }),
  });
}
async function isEmailVerified(idToken: string) {
  const data = await jsonRequest(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(API_KEY)}`, {
    method: 'POST', body: JSON.stringify({ idToken }),
  });
  return Boolean(data.users?.[0]?.emailVerified);
}
export async function signIn(email: string, password: string): Promise<Session> {
  requireOwner(email);
  const data = await jsonRequest(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(API_KEY)}`, { method: 'POST', body: JSON.stringify({ email, password, returnSecureToken: true }) });
  const session = sessionFrom(data);
  if (!await isEmailVerified(session.idToken)) {
    await sendVerification(session.idToken);
    throw new Error('Cette adresse n’est pas encore vérifiée. Firebase vient de renvoyer un lien ; confirme-le puis reconnecte-toi.');
  }
  saveSession(session); return session;
}
export async function signUp(email: string, password: string): Promise<null> {
  requireOwner(email);
  const data = await jsonRequest(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(API_KEY)}`, { method: 'POST', body: JSON.stringify({ email, password, returnSecureToken: true }) });
  const session = sessionFrom(data);
  await sendVerification(session.idToken);
  saveSession(null);
  return null;
}
export function signOut() { saveSession(null); }

function tombstones(): Tombstone[] { try { return JSON.parse(localStorage.getItem(TOMBSTONES_KEY) || '[]'); } catch { return []; } }
export function recordDeletion(id: string, kind: Tombstone['kind']) {
  const all = tombstones().filter(t => !(t.id === id && t.kind === kind));
  all.push({ id, kind, updated: Date.now() }); localStorage.setItem(TOMBSTONES_KEY, JSON.stringify(all));
}
function clearTombstone(id: string, kind: Tombstone['kind']) {
  localStorage.setItem(TOMBSTONES_KEY, JSON.stringify(tombstones().filter(t => !(t.id === id && t.kind === kind))));
}
function firestoreBase() { return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(PROJECT_ID)}/databases/(default)/documents`; }
async function authorizedRequest(url: string, init: RequestInit = {}, retry = true): Promise<any> {
  let session = getSession();
  if (!session) throw new Error('Connecte-toi au compte Firebase avant de synchroniser.');
  if (session.expiresAt < Date.now() + 60_000) {
    const refreshed = await jsonRequest(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(API_KEY)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: session.refreshToken }),
    });
    session = { idToken: refreshed.id_token, refreshToken: refreshed.refresh_token, expiresAt: Date.now() + Number(refreshed.expires_in) * 1000, user: { id: refreshed.user_id, email: session.user.email } };
    saveSession(session);
  }
  try { return await jsonRequest(url, { ...init, headers: { Authorization: `Bearer ${session.idToken}`, ...(init.headers || {}) } }); }
  catch (error) {
    if (retry && error instanceof Error && /UNAUTHENTICATED|401/i.test(error.message)) { session.expiresAt = 0; saveSession(session); return authorizedRequest(url, init, false); }
    throw error;
  }
}
function encodeValue(value: any): Value {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encodeValue) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encodeValue(v)])) } };
}
function decodeValue(value: Value): any {
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('nullValue' in value) return null;
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(decodeValue);
  if ('mapValue' in value) return decodeFields(value.mapValue.fields || {});
  return null;
}
function decodeFields(fields: Record<string, Value> = {}) { return Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, decodeValue(v)])); }
function encodeFields(fields: Record<string, any>) { return Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, encodeValue(v)])); }
async function listDocuments(collectionName: string): Promise<FirestoreDocument[]> {
  const documents: FirestoreDocument[] = []; let token = '';
  do {
    const query = new URLSearchParams({ pageSize: '1000' }); if (token) query.set('pageToken', token);
    const data = await authorizedRequest(`${firestoreBase()}/${collectionName}?${query}`);
    documents.push(...(data.documents || [])); token = data.nextPageToken || '';
  } while (token);
  return documents;
}
async function listPublicDocuments(collectionName: string): Promise<FirestoreDocument[]> {
  const documents: FirestoreDocument[] = []; let token = '';
  do {
    const query = new URLSearchParams({ pageSize: '1000' }); if (token) query.set('pageToken', token);
    const data = await jsonRequest(`${firestoreBase()}/${collectionName}?${query}`);
    documents.push(...(data.documents || [])); token = data.nextPageToken || '';
  } while (token);
  return documents;
}
export async function fetchPublicCollection(): Promise<{ items: Item[]; universes: Universe[] }> {
  if (!isFirebaseConfigured()) throw new Error('La configuration Firebase du site est absente.');
  const [itemDocuments, universeDocuments, photoDocuments] = await Promise.all([
    listPublicDocuments('objets'), listPublicDocuments('univers'), listPublicDocuments('photos'),
  ]);
  const photoRows = photoDocuments.map(document => decodeFields(document.fields));
  const photosByItem = new Map<string, Array<{ index: number; dataUrl: string }>>();
  for (const photo of photoRows) {
    if (photo.kind !== 'item' || typeof photo.entityId !== 'string' || typeof photo.dataUrl !== 'string') continue;
    const list = photosByItem.get(photo.entityId) || [];
    list.push({ index: Number(photo.index) || 0, dataUrl: photo.dataUrl }); photosByItem.set(photo.entityId, list);
  }
  const items = itemDocuments.map(document => {
    const remote = decodeFields(document.fields);
    return { ...remote.data, id: documentId(document), updated: Number(remote.updated) || 0, deleted: Boolean(remote.deleted), photos: (photosByItem.get(documentId(document)) || []).sort((a, b) => a.index - b.index).map(photo => photo.dataUrl) } as Item & { deleted?: boolean };
  }).filter(item => !item.deleted);
  const universes = universeDocuments.map(document => {
    const remote = decodeFields(document.fields);
    return { ...remote.data, id: documentId(document), updated: Number(remote.updated) || 0, deleted: Boolean(remote.deleted) } as Universe & { deleted?: boolean };
  }).filter(universe => !universe.deleted);
  return { items, universes };
}
function documentId(document: FirestoreDocument) { return decodeURIComponent(document.name.split('/').pop() || ''); }
async function writeDocument(collectionName: string, id: string, fields: Record<string, any>) {
  const url = `${firestoreBase()}/${collectionName}/${encodeURIComponent(id)}`;
  await authorizedRequest(url, { method: 'PATCH', body: JSON.stringify({ fields: encodeFields(fields) }) });
}
async function deleteDocument(collectionName: string, id: string) {
  await authorizedRequest(`${firestoreBase()}/${collectionName}/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
async function compressPhoto(photo: string): Promise<string> {
  if (!photo.startsWith('data:image/')) return photo;
  const image = new Image();
  await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error('Une photo locale ne peut pas être lue pour la synchronisation.')); image.src = photo; });
  const scale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d'); if (!context) throw new Error('Compression photo indisponible sur cet appareil.');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.78, 0.66, 0.54, 0.42]) { const compressed = canvas.toDataURL('image/jpeg', quality); if (compressed.length <= PHOTO_LIMIT) return compressed; }
  throw new Error('Une photo reste trop volumineuse après compression (limite de synchronisation : environ 700 Ko par photo). L’original reste sur cet appareil.');
}
const photosFor = (kind: 'item' | 'universe', id: string, docs: FirestoreDocument[]) => docs
  .map(d => ({ id: documentId(d), data: decodeFields(d.fields) }))
  .filter(d => d.data.kind === kind && d.data.entityId === id && typeof d.data.dataUrl === 'string')
  .sort((a, b) => a.data.index - b.data.index).map(d => d.data.dataUrl as string);
async function savePhotoSet(kind: 'item' | 'universe', id: string, photos: string[], allPhotoDocs: FirestoreDocument[]) {
  const docs = allPhotoDocs.filter(d => { const data = decodeFields(d.fields); return data.kind === kind && data.entityId === id; });
  const compressed = await Promise.all(photos.map(compressPhoto));
  for (let index = 0; index < compressed.length; index++) {
    const photoId = `${kind}_${id}_${index}`;
    await writeDocument('photos', photoId, { kind, entityId: id, index, dataUrl: compressed[index] });
  }
  const keep = new Set(compressed.map((_, index) => `${kind}_${id}_${index}`));
  for (const doc of docs) if (!keep.has(documentId(doc))) await deleteDocument('photos', documentId(doc));
}
async function deletePhotoSet(kind: 'item' | 'universe', id: string, allPhotoDocs: FirestoreDocument[]) {
  for (const photo of allPhotoDocs) {
    const data = decodeFields(photo.fields);
    if (data.kind === kind && data.entityId === id) await deleteDocument('photos', documentId(photo));
  }
}
function parentCollection(kind: Tombstone['kind']) { return kind === 'item' ? 'objets' : 'univers'; }
function localByKind(items: Item[], universes: Universe[], kind: Tombstone['kind']) { return kind === 'item' ? items : universes; }

export async function synchronize(items: Item[], universes: Universe[]) {
  const session = getSession(); if (!session) throw new Error('Connecte-toi à ton compte avant de synchroniser.');
  const dead = tombstones(); const allPhotoDocs = await listDocuments('photos');
  for (const kind of ['item', 'universe'] as const) {
    const collectionName = parentCollection(kind); const local = localByKind(items, universes, kind) as Array<Item | Universe>;
    const remote: RemoteRecord[] = (await listDocuments(collectionName)).map(document => ({ id: documentId(document), ...decodeFields(document.fields) } as RemoteRecord));
    const remoteById = new Map(remote.map(record => [record.id, record]));
    const localById = new Map(local.map(record => [record.id, record]));
    for (const record of local) {
      const remoteRecord = remoteById.get(record.id); const tombstone = dead.find(t => t.id === record.id && t.kind === kind);
      if (tombstone && (!remoteRecord || tombstone.updated >= Number(remoteRecord.updated))) continue;
      if (!remoteRecord || record.updated > Number(remoteRecord.updated)) {
        const { photos = [], ...data } = record as Item;
        await writeDocument(collectionName, record.id, { data, updated: record.updated, deleted: false });
        await savePhotoSet(kind, record.id, photos, allPhotoDocs);
      }
    }
    for (const tombstone of dead.filter(t => t.kind === kind)) {
      const localRecord = localById.get(tombstone.id);
      if (localRecord && localRecord.updated > tombstone.updated) { clearTombstone(tombstone.id, kind); continue; }
      const remoteRecord = remoteById.get(tombstone.id);
      if (!remoteRecord || tombstone.updated >= Number(remoteRecord.updated)) {
        await writeDocument(collectionName, tombstone.id, { data: {}, updated: tombstone.updated, deleted: true });
        await deletePhotoSet(kind, tombstone.id, allPhotoDocs);
      }
    }
    const refreshed: RemoteRecord[] = (await listDocuments(collectionName)).map(document => ({ id: documentId(document), ...decodeFields(document.fields) } as RemoteRecord));
    for (const record of refreshed) {
      const localRecord = localById.get(record.id); const tombstone = tombstones().find(t => t.id === record.id && t.kind === kind);
      if (record.deleted) {
        if (!localRecord || Number(record.updated) >= localRecord.updated) {
          if (kind === 'item') { const { deleteItemLocal } = await import('./db'); await deleteItemLocal(record.id); }
          else { const { deleteUniverseLocal } = await import('./db'); await deleteUniverseLocal(record.id); }
          recordDeletion(record.id, kind);
        }
      } else if ((!tombstone || Number(record.updated) > tombstone.updated) && (!localRecord || Number(record.updated) > localRecord.updated)) {
        if (kind === 'item') {
          const { saveItem } = await import('./db');
          await saveItem({ ...record.data, id: record.id, updated: Number(record.updated), photos: photosFor(kind, record.id, allPhotoDocs) } as Item);
        } else {
          const { saveUniverseLocal } = await import('./db');
          await saveUniverseLocal({ ...record.data, id: record.id, updated: Number(record.updated) } as Universe);
        }
        clearTombstone(record.id, kind);
      }
    }
  }
}
