import catalog from "./bm-history-catalog.mjs";

const MB = 1024 * 1024;
const LEGACY_IMAGE = /^storage:(robos|torneios)\/([a-z0-9_-]+\.(?:jpe?g|png|webp|avif|gif))$/i;
const IMAGE = /\.(?:jpe?g|png|webp|avif|gif)$/i;
const LINK = /^https?:\/\/[^\s]+$/i;
const groups = [
  {source: 'robos', collection: 'robots', year: 'season_year', label: 'Robôs'},
  {source: 'torneios', collection: 'tournaments', year: 'year', label: 'Torneios'}
];

function exactText(value, name, max = 80000) {
  if (value == null) return null;
  if (typeof value !== 'string' || value.length > max) throw Error('Campo inválido: ' + name + '.');
  return value;
}

function webLink(value, name) {
  const text = exactText(value, name, 3000);
  if (text && !LINK.test(text)) throw Error('Endereço inválido em ' + name + '.');
  return text || null;
}

function photo(value, folder) {
  if (typeof value === 'string' && value.length <= 3000 && LINK.test(value)) return {url: value};
  const match = LEGACY_IMAGE.exec(value);
  if (!match || match[1].toLowerCase() !== folder) throw Error('Referência de foto inválida em ' + folder + '.');
  return {ref: value, basename: match[2]};
}

export function parseHistory(raw) {
  if (!raw || !groups.every(group => Array.isArray(raw[group.source]))) {
    throw Error('O arquivo precisa incluir as listas robos e torneios.');
  }
  const items = [];
  for (const group of groups) {
    const entries = raw[group.source];
    if (entries.length > 250) throw Error('Importe no máximo 250 cadastros de cada tipo por arquivo.');
    const ids = new Set();
    for (const row of entries) {
      if (!row || typeof row.id !== 'string' || !/^[a-zA-Z\d_-]{1,120}$/.test(row.id) || ids.has(row.id)) {
        throw Error('Identificador inválido ou repetido em ' + group.source + '.');
      }
      ids.add(row.id);
      const name = exactText(row.name, 'nome', 12000);
      if (!name?.trim()) throw Error('Um cadastro está sem nome.');
      if (!Number.isInteger(row.year) || row.year < 1900 || row.year > 2200) throw Error('Ano inválido em ' + name + '.');
      const date = new Date(typeof row.created_at === 'string' ? row.created_at.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00') : NaN);
      if (Number.isNaN(date.getTime())) throw Error('Data de cadastro inválida em ' + name + '.');
      const data = {
        name,
        [group.year]: row.year,
        awards_won: exactText(row.awards_won, 'prêmios'),
        created_at: date.toISOString()
      };
      let images;
      if (group.source === 'robos') {
        data.description = exactText(row.description, 'descrição');
        for (const key of ['cad_url', 'video_url', 'tba_url', 'statbotics_url']) data[key] = webLink(row[key], key);
        images = row.photo_url ? [photo(row.photo_url, group.source)] : [];
        data.photo_url = images.find(image => image.url)?.url ?? null;
      } else {
        data.location = exactText(row.location, 'local');
        data.experiences = exactText(row.experiences, 'experiências');
        if (row.photo_urls != null && (!Array.isArray(row.photo_urls) || row.photo_urls.length > 30)) {
          throw Error('Lista de fotos inválida em ' + name + '.');
        }
        images = (row.photo_urls || []).map(value => photo(value, group.source));
        data.photo_urls = images.filter(image => image.url).map(image => image.url);
      }
      items.push({id: row.id, ...group, name, calendarYear: row.year, data, images: images.filter(image => image.ref)});
    }
  }
  if (!items.length) throw Error('O arquivo não contém cadastros.');
  return items.sort((a, b) => b.calendarYear - a.calendarYear || a.name.localeCompare(b.name, 'pt-BR'));
}

function checkedSize(entry, max) {
  if (entry._data?.uncompressedSize > max) throw Error('Arquivo muito grande dentro do ZIP: ' + entry.name);
}
async function readZip(file) {
  if (file.size > 100 * MB) throw Error('O ZIP pode ter até 100 MB. Importe as fotos em partes se necessário.');
  const {default: JSZip} = await import('./jszip.min-DHighnLN.js');
  return JSZip.loadAsync(await file.arrayBuffer());
}

function addFiles(index, files) {
  for (const file of files) {
    const key = file.name.toLowerCase();
    if (!IMAGE.test(key)) continue;
    if (index.has(key)) index.set(key, null);
    else index.set(key, async () => file);
  }
}
function addZip(index, zip) {
  for (const entry of Object.values(zip.files)) {
    if (entry.dir) continue;
    const name = entry.name.split('/').at(-1);
    const key = name.toLowerCase();
    if (!IMAGE.test(key)) continue;
    if (index.has(key)) { index.set(key, null); continue; }
    index.set(key, async () => {
      checkedSize(entry, 10 * MB);
      const bytes = await entry.async('uint8array');
      if (bytes.length > 10 * MB) throw Error('Foto maior que 10 MB: ' + name);
      return new File([bytes], name);
    });
  }
}
export async function openHistory(file) {
  const files = new Map();
  if (!/\.zip$/i.test(file.name)) {
    if (file.size > 3 * MB) throw Error('O JSON pode ter até 3 MB.');
    return {items: parseHistory(JSON.parse(await file.text())), files};
  }
  const zip = await readZip(file);
  const catalog = Object.values(zip.files).filter(entry => !entry.dir && /(^|\/)dados-completos\.json$/i.test(entry.name));
  if (catalog.length !== 1) throw Error('O ZIP precisa conter um único arquivo dados-completos.json.');
  checkedSize(catalog[0], 3 * MB);
  const content = await catalog[0].async('string');
  if (content.length > 3 * MB) throw Error('O catálogo está acima de 3 MB.');
  addZip(files, zip);
  return {items: parseHistory(JSON.parse(content)), files};
}

async function fileFor(item, image, index, tryOld, deps) {
  const key = image.basename.toLowerCase();
  if (index.has(key)) {
    const read = index.get(key);
    if (!read) throw Error('Há mais de um arquivo chamado ' + image.basename + '.');
    return read();
  }
  if (!tryOld) return null;
  let timer;
  try {
    const blob = await Promise.race([
      deps.archivePhoto(image.ref, 10 * MB),
      new Promise(resolve => { timer = setTimeout(() => resolve(null), 4500); })
    ]);
    return blob?.size ? new File([blob], image.basename, {type: blob.type}) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function mediaKey(ref) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ref.toLowerCase())));
  return 'import' + Array.from(bytes.slice(0, 7), b => b.toString(16).padStart(2, '0')).join('');
}

export async function importHistory({team, items, files, tryOld = false, deps, progress = () => {}}) {
  await deps.authorize(team);
  const result = {created: 0, existing: 0, photos: 0, pending: [], failed: []};
  const registered = [];
  for (let offset = 0; offset < items.length; offset += 100) {
    const chunk = items.slice(offset, offset + 100);
    progress(offset, items.length, chunk[0].name, 'cadastros');
    const planned = chunk.map(item => ({item, ref: deps.ref(team, item.collection, item.id)}));
    try {
      const saved = await deps.transaction(async tx => {
        const snapshots = await Promise.all(planned.map(({ref}) => tx.get(ref)));
        let count = 0;
        planned.forEach(({item, ref}, i) => {
          if (snapshots[i].exists()) return;
          tx.set(ref, item.data);
          count++;
        });
        return {
          count,
          current: snapshots.map((snap, i) => snap.exists() ? snap.data() : planned[i].item.data)
        };
      });
      result.created += saved.count;
      result.existing += chunk.length - saved.count;
      registered.push(...planned.map((entry, i) => ({...entry, current: saved.current[i]})));
    } catch (error) {
      result.failed.push(...chunk.map(item => ({name: item.name, error: error.message})));
      break;
    }
  }
  for (const [i, {item, ref, current}] of registered.entries()) {
    progress(i + 1, registered.length, item.name, 'fotos');
    try {
      for (const image of item.images) {
        try {
          const id = await mediaKey(image.ref);
          const existing = item.source === 'robos' ? [current.photo_url] : current.photo_urls || [];
          if (existing.some(url => url && url.includes('/' + id + '.')) || item.source === 'robos' && current.photo_url) continue;
          const file = await fileFor(item, image, files, tryOld, deps);
          if (!file) {
            result.pending.push({name: item.name, file: image.basename});
            continue;
          }
          if (file.size === 0 || file.size > 10 * MB) throw Error('Foto fora do limite de 10 MB.');
          await deps.authorize(team);
          const {url, writes} = await deps.stage(team, item.source, file, id);
          const attached = await deps.transaction(async tx => {
            const latest = (await tx.get(ref)).data();
            if (!latest) throw Error('Cadastro removido durante a importação.');
            if (item.source === 'robos' && latest.photo_url) return false;
            const previous = latest.photo_urls || [];
            if (previous.some(value => value && value.includes('/' + id + '.'))) return false;
            if (item.source === 'torneios' && previous.length >= 30) throw Error('O torneio já tem 30 fotos.');
            for (const [fileRef, data] of writes) tx.set(fileRef, data);
            tx.update(ref, item.source === 'robos' ? {photo_url: url} : {photo_urls: [...previous, url]});
            return true;
          });
          if (attached) result.photos++;
        } catch (error) {
          result.pending.push({name: item.name, file: image.basename, error: error.message});
        }
      }
    } catch (error) {
      result.failed.push({name: item.name, error: error.message});
    }
  }
  return result;
}

export function createHistorySettings({react, Dialog, Trigger, Content, Header, Title, Description, Button, icon, deps}) {
  const h = react.createElement;
  const builtIn = {items: parseHistory(catalog), files: new Map()};
  return function HistorySettings({team, mobile = false, refresh}) {
    const [open, setOpen] = react.useState(false);
    const [archive, setArchive] = react.useState(builtIn);
    const [extras, setExtras] = react.useState(new Map());
    const [tryOld, setTryOld] = react.useState(false);
    const [busy, setBusy] = react.useState(false);
    const [message, setMessage] = react.useState('');
    const [result, setResult] = react.useState(null);
    const running = react.useRef(false);
    if (team.role !== 'leader') return null;
    const files = new Map(archive?.files);
    for (const [key, entry] of extras) files.set(key, entry);
    const media = archive?.items.flatMap(item => item.images) || [];
    const videos = archive?.items.filter(item => item.data.video_url).length || 0;
    const groupsByYear = new Map();
    for (const item of archive?.items || []) {
      if (!groupsByYear.has(item.calendarYear)) groupsByYear.set(item.calendarYear, []);
      groupsByYear.get(item.calendarYear).push(item);
    }

    async function prepare(event, photosOnly) {
      const selections = Array.from(event.target.files || []);
      event.target.value = '';
      if (!selections.length || running.current) return;
      running.current = true;
      setBusy(true);
      setResult(null);
      setMessage('');
      try {
        if (!photosOnly) {
          setArchive(await openHistory(selections[0]));
        } else {
          const next = new Map();
          addFiles(next, selections);
          for (const selection of selections) if (/\.zip$/i.test(selection.name)) addZip(next, await readZip(selection));
          setExtras(next);
          setMessage(next.size + ' nomes de fotos reconhecidos.');
        }
      } catch (error) { setMessage(error.message || 'Não foi possível abrir o arquivo.'); }
      finally { running.current = false; setBusy(false); }
    }

    async function execute() {
      if (!archive || running.current) return;
      running.current = true;
      setBusy(true);
      setResult(null);
      try {
        const summary = await importHistory({
          team, items: archive.items, files, tryOld: archive !== builtIn && tryOld, deps,
          progress: (current, total, name, phase) => setMessage((phase === 'cadastros' ? 'Gravando os cadastros' : 'Conferindo as fotos') + ' · ' + current + '/' + total + ' · ' + name)
        });
        setResult(summary);
        setMessage(summary.failed.length ? 'O Firebase não confirmou a gravação de todos os cadastros. Veja o erro abaixo.' : 'Cadastros confirmados pelo Firebase.');
        await refresh?.();
      } catch (error) { setMessage(error.message || 'Não foi possível importar.'); }
      finally { running.current = false; setBusy(false); }
    }

    const input = (label, accept, multiple, photosOnly) => h('label', {className: 'grid gap-1.5 text-sm font-medium'},
      label, h('input', {className: 'w-full rounded-lg border border-border p-2', type: 'file', accept,
        multiple, disabled: busy, onChange: event => void prepare(event, photosOnly)}));

    return h(Dialog, {open, onOpenChange: value => { if (!running.current) setOpen(value); }},
      h(Trigger, {asChild: true}, h('button', {type: 'button', className: mobile ? 'inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm' : 'dock-link',
        title: 'Configurações', 'aria-label': 'Configurações · Importar antigo'},
        h('span', {className: 'dock-icon'}, h(icon, {size: 19, 'aria-hidden': 'true'})),
        h('span', {className: mobile ? undefined : 'dock-label'}, 'Configurações'))),
      h(Content, {className: 'max-h-[90dvh] overflow-y-auto sm:max-w-2xl'},
        h(Header, null, h(Title, null, 'Importar antigo'), h(Description, null,
          'O histórico da BrainMachine já está pronto. Confira a equipe ' + team.name + ' e confirme a importação. Cadastros existentes mantêm seus textos.')),
        h('details', {className: 'rounded-lg border border-border p-3'},
          h('summary', {className: 'cursor-pointer text-sm'}, 'Usar outro pacote (opcional)'),
          input('Pacote do BrainConnect', '.zip,.json,application/zip,application/json', false, false),
          h(Button, {type: 'button', variant: 'outline', disabled: busy || archive === builtIn,
            onClick: () => {setArchive(builtIn);setResult(null);setMessage('Histórico da BrainMachine selecionado.');}},
            'Voltar ao histórico da BrainMachine')),
        input('Fotos do armazenamento antigo (opcional)', '.zip,image/jpeg,image/png,image/webp,image/avif,image/gif', true, true),
        h('p', {className: 'text-sm text-muted-foreground'},
          'Escolha as imagens originais ou um ZIP de fotos. O nome original permite associar cada foto ao cadastro correto.'),
        archive !== builtIn && h('label', {className: 'flex items-start gap-2 text-sm'}, h('input', {type: 'checkbox', checked: tryOld,
          disabled: busy, onChange: event => setTryOld(event.target.checked)}), 'Tentar localizar fotos no armazenamento antigo da conta'),
        archive === builtIn && h('p', {className: 'text-sm text-muted-foreground'},
          'As referências das fotos são do Supabase antigo. Os cadastros e vídeos podem ser gravados agora. Fotos sem o arquivo original ficam pendentes.'),
        archive && h('section', {className: 'space-y-2 rounded-xl border border-border p-3', 'aria-label': 'Prévia da importação'},
          h('p', {className: 'text-sm font-semibold'},
            archive.items.filter(item => item.source === 'robos').length + ' robôs · ' +
            archive.items.filter(item => item.source === 'torneios').length + ' torneios · ' + videos + ' vídeos · ' +
            media.filter(image => files.get(image.basename.toLowerCase())).length + '/' + media.length + ' arquivos de foto localizados'),
          ...[...groupsByYear].map(([year, items]) => h('details', {key: year},
            h('summary', {className: 'cursor-pointer text-sm font-medium'}, year + ' · ' + items.length + ' cadastros'),
            h('ul', {className: 'mt-1 list-disc space-y-1 pl-5 text-sm'},
              ...items.map(item => h('li', {key: item.source + item.id}, item.label + ' · ' + item.name)))))),
        h('p', {role: 'status', className: 'text-sm text-muted-foreground'}, message),
        result && h('section', {className: 'space-y-2 rounded-xl border border-border p-3', 'aria-label': 'Resultado da importação'},
          h('p', {className: 'text-sm font-semibold'}, result.created + ' novos · ' + result.existing + ' existentes · ' +
            result.photos + ' fotos anexadas · ' + result.pending.length + ' fotos pendentes · ' + result.failed.length + ' cadastros com erro'),
          result.pending.length > 0 && h('details', null,
            h('summary', {className: 'cursor-pointer text-sm'}, 'Ver nomes das fotos pendentes'),
            h('ul', {className: 'list-disc pl-5 text-sm'}, ...result.pending.map((item, i) =>
              h('li', {key: i}, item.name + ' · ' + item.file + (item.error ? ' · ' + item.error : ''))))),
          result.failed.length > 0 && h('ul', {className: 'list-disc pl-5 text-sm'}, ...result.failed.map((item, i) =>
            h('li', {key: i}, item.name + ' · ' + item.error)))),
        h(Button, {type: 'button', disabled: busy || !archive, onClick: () => void execute()},
          busy ? 'Processando…' : 'Importar antigo para ' + team.name)));
  };
}
