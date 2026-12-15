import type { Item, Universe } from './db';

type ZipEntry = { name: string; data: Uint8Array };
const encoder = new TextEncoder();
function crc32(data: Uint8Array): number {
  let crc = -1;
  for (const byte of data) { crc ^= byte; for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
  return (crc ^ -1) >>> 0;
}
function u16(view: DataView, offset: number, value: number) { view.setUint16(offset, value, true); }
function u32(view: DataView, offset: number, value: number) { view.setUint32(offset, value, true); }
function makeZip(entries: ZipEntry[]): Blob {
  const local: Uint8Array[] = [], central: Uint8Array[] = []; let offset = 0;
  for (const entry of entries) {
    const name = encoder.encode(entry.name), crc = crc32(entry.data);
    const head = new Uint8Array(30 + name.length), hv = new DataView(head.buffer);
    u32(hv,0,0x04034b50); u16(hv,4,20); u16(hv,6,0x0800); u16(hv,8,0); u32(hv,14,crc); u32(hv,18,entry.data.length); u32(hv,22,entry.data.length); u16(hv,26,name.length); u16(hv,28,0); head.set(name,30);
    local.push(head,entry.data);
    const dir = new Uint8Array(46 + name.length), dv = new DataView(dir.buffer);
    u32(dv,0,0x02014b50); u16(dv,4,20); u16(dv,6,20); u16(dv,8,0x0800); u16(dv,10,0); u32(dv,16,crc); u32(dv,20,entry.data.length); u32(dv,24,entry.data.length); u16(dv,28,name.length); u16(dv,30,0); u16(dv,32,0); u16(dv,34,0); u16(dv,36,0); u32(dv,38,0); u32(dv,42,offset); dir.set(name,46); central.push(dir); offset += head.length + entry.data.length;
  }
  const centralSize = central.reduce((n,x)=>n+x.length,0), end = new Uint8Array(22), ev = new DataView(end.buffer);
  u32(ev,0,0x06054b50); u16(ev,8,entries.length); u16(ev,10,entries.length); u32(ev,12,centralSize); u32(ev,16,offset); u16(ev,20,0);
  // BlobPart attend un ArrayBuffer (et non un ArrayBufferLike pouvant être partagé).
  // On assemble donc les blocs dans un buffer neuf avant de créer le Blob.
  const parts = [...local, ...central, end];
  const size = parts.reduce((total, part) => total + part.byteLength, 0);
  const merged = new Uint8Array(size);
  let cursor = 0;
  for (const part of parts) { merged.set(part, cursor); cursor += part.byteLength; }
  return new Blob([merged.buffer as ArrayBuffer], { type: 'application/zip' });
}
function safeName(value: string) { return (value || 'sans-nom').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-|-$/g,'').slice(0,70) || 'sans-nom'; }
function extension(mime: string) { return mime.includes('png')?'png':mime.includes('webp')?'webp':mime.includes('gif')?'gif':mime.includes('svg')?'svg':mime.includes('jpeg')||mime.includes('jpg')?'jpg':'bin'; }
async function imageBytes(src: string): Promise<{data:Uint8Array;ext:string}> {
  if (src.startsWith('data:')) { const match=src.match(/^data:([^;,]+)?(;base64)?,(.*)$/s); if(!match) throw new Error('Image intégrée illisible'); const mime=match[1]||'application/octet-stream'; const raw=match[2]?atob(match[3]):decodeURIComponent(match[3]); const bytes=new Uint8Array(raw.length); for(let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i); return {data:bytes,ext:extension(mime)}; }
  const response=await fetch(src); if(!response.ok) throw new Error(`Image inaccessible (${response.status})`); const blob=await response.blob(); return {data:new Uint8Array(await blob.arrayBuffer()),ext:extension(blob.type)};
}
function download(blob: Blob, filename: string) { const url=URL.createObjectURL(blob), a=document.createElement('a'); a.href=url; a.download=filename; a.click(); window.setTimeout(()=>URL.revokeObjectURL(url),1500); }
export async function exportPhotosZip(items: Item[], universes: Universe[], includeBackup: boolean, progress: (message:string)=>void) {
  const entries: ZipEntry[]=[]; let done=0, failed=0;
  const total = items.reduce((n,x)=>n+(x.photos?.length||0)+((x.music?.coverUrl && !x.photos?.includes(x.music.coverUrl))?1:0),0) + universes.reduce((n,x)=>n+(x.poster?1:0)+(x.gallery?.length||0),0);
  for (const item of items) for (let i=0;i<(item.photos||[]).length;i++) {
    const src=item.photos[i]; if(!src) continue;
    try { const image=await imageBytes(src); const folder=item.kind==='ambiance'?'Photos-ambiance':item.category==='Musique & vinyles'?'Music-Room':`Collection/${safeName(item.category||'Divers')}`; entries.push({name:`${folder}/${safeName(item.name)}-${safeName(item.id).slice(0,8)}-${String(i+1).padStart(2,'0')}.${image.ext}`,data:image.data}); }
    catch { failed++; }
    done++; progress(`Préparation des photos : ${done}/${total}`);
  }
  for (const item of items) {
    const cover=item.music?.coverUrl;
    if(cover && !(item.photos||[]).includes(cover)) { try { const image=await imageBytes(cover); entries.push({name:`Music-Room/${safeName(item.name)}-${safeName(item.id).slice(0,8)}-pochette-source.${image.ext}`,data:image.data}); } catch { failed++; } done++; progress(`Préparation des photos : ${done}/${total}`); }
  }
  for (const universe of universes) {
    const refs=[...(universe.poster?[{src:universe.poster,label:'affiche'}]:[]),...(universe.gallery||[]).map((src,i)=>({src,label:`galerie-${i+1}`}))];
    for (const ref of refs) { try { const image=await imageBytes(ref.src); entries.push({name:`Encyclopedie/${safeName(universe.name)}/${ref.label}.${image.ext}`,data:image.data}); } catch { failed++; } done++; progress(`Préparation des photos : ${done}/${total}`); }
  }
  if(includeBackup) { const backup={app:'Geekothèque',format:'backup-complet-v1',exported:new Date().toISOString(),items,universes}; entries.push({name:'sauvegarde-geekotheque.json',data:encoder.encode(JSON.stringify(backup,null,2))}); }
  if(!entries.length) throw new Error('Aucune photo exportable trouvée.');
  progress('Création de l’archive ZIP…'); download(makeZip(entries),includeBackup?'geekotheque-sauvegarde-complete.zip':'geekotheque-toutes-les-photos.zip');
  return {photos:entries.length-(includeBackup?1:0),failed};
}
