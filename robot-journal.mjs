export function createRobotJournal(api) {
  const { react, subscribe, saveEntry, upload, download, day } = api;
  const { createElement: h, useEffect, useRef, useState } = react;
  const field = 'rounded-lg border bg-background px-3 py-2';
  const panel = 'surface-panel rounded-xl p-4 space-y-4';
  const kinds = ['Construção', 'Programação', 'Teste', 'Manutenção', 'Reunião', 'Outro'];
  const states = ['Em andamento', 'Concluído', 'Arquivado'];
  const attachments = [['photo', 'Foto', 'image/jpeg,image/png,image/webp,image/heic,image/heif'], ['video', 'Vídeo', 'video/mp4,video/webm,video/quicktime'], ['audio', 'Áudio', 'audio/webm,audio/mp4,audio/mpeg,audio/ogg,audio/wav,audio/x-wav']];
  const limits = { photo: 8, video: 50, audio: 15 };
  const button = (label, onClick, disabled = false) => h('button', { type: 'button', className: field, onClick, disabled }, label);
  const label = (name, control, key = name) => h('label', { key, className: 'grid min-w-0 gap-1' }, name, control);
  const select = (value, onChange, options) => h('select', { className: field, value, onChange: e => onChange(e.target.value) },
    options.map(([key, name]) => h('option', { key, value: key }, name)));
  const alert = text => text && h('p', { role: 'alert', className: 'text-destructive' }, text);

  function Attachment({ path, title, kind }) {
    const [state, set] = useState({});
    useEffect(() => {
      if (state.request !== path) return;
      let active = true, url;
      download(path).then(blob => {
        if (active) {
          url = URL.createObjectURL(blob);
          set({ request: path, url });
        }
      }).catch(() => { if (active) set({ request: path, error: 'Não foi possível carregar o anexo.' }); });
      return () => { active = false; if (url) URL.revokeObjectURL(url); };
    }, [path, state.request]);
    if (state.request !== path) return button('Abrir ' + title.toLowerCase(), () => set({ request: path }));
    if (state.error) return h('div', null, alert(state.error), button('Tentar novamente', () => set({})));
    if (!state.url) return h('p', { role: 'status' }, 'Carregando ' + title.toLowerCase() + '…');
    if (kind === 'photo') return h('img', { src: state.url, alt: 'Foto do registro', style: { maxHeight: '24rem', maxWidth: '100%' } });
    return h(kind === 'video' ? 'video' : 'audio', { src: state.url, controls: true, preload: 'metadata', style: { maxWidth: '100%' } });
  }

  function Editor({ team, uid, robots, entry, close }) {
    const [draft, setDraft] = useState(() => entry ?? { title: '', date: day(new Date()), robotId: '', category: kinds[0],
      status: states[0], notes: '', next: '', tags: '', transcript: '', photo: '', video: '', audio: '' });
    const [files, setFiles] = useState({});
    const [busy, setBusy] = useState(false);
    const [capture, setCapture] = useState('');
    const [error, setError] = useState('');
    const [speech, setSpeech] = useState('');
    const [transcribe, setTranscribe] = useState(true);
    const active = useRef(null), alive = useRef(false), preview = useRef(null);
    const Recognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
    useEffect(() => {
      alive.current = true;
      return () => {
        alive.current = false;
        const session = active.current;
        if (!session) return;
        if (session.recorder && session.recorder.state !== 'inactive') session.recorder.stop();
        session.recognition?.abort();
        clearTimeout(session.timer);
        session.stream.getTracks().forEach(track => track.stop());
      };
    }, []);
    const change = (key, value) => setDraft(current => ({ ...current, [key]: value }));
    function keep(kind, file) {
      if (!file) return;
      setError('');
      if (file.size > limits[kind] * 1048576) {
        setError('O limite para ' + kindName(kind).toLowerCase() + ' é de ' + limits[kind] + ' MB.');
        return;
      }
      setFiles(current => ({ ...current, [kind]: file }));
    }
    const kindName = kind => attachments.find(item => item[0] === kind)?.[1] ?? kind;
    function stop() {
      const session = active.current;
      if (session?.recorder?.state === 'recording') session.recorder.stop();
    }
    function closeCamera() {
      active.current?.stream.getTracks().forEach(track => track.stop());
      active.current = null;
      if (preview.current) preview.current.srcObject = null;
      setCapture('');
    }
    function takePhoto() {
      const video = preview.current;
      if (!video?.videoWidth) { setError('A câmera ainda está iniciando.'); return; }
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 1600 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(blob => {
        if (!alive.current) return;
        if (blob) keep('photo', new File([blob], 'foto.jpg', { type: 'image/jpeg' }));
        else setError('Não foi possível tirar a foto.');
        closeCamera();
      }, 'image/jpeg', .85);
    }
    async function openCamera() {
      if (!navigator.mediaDevices?.getUserMedia) { setError('A câmera não está disponível. Você pode anexar uma foto.'); return; }
      setError('');
      setCapture('connecting');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
        if (!alive.current) { stream.getTracks().forEach(track => track.stop()); return; }
        active.current = { stream };
        preview.current.srcObject = stream;
        setCapture('photo');
      } catch { setCapture(''); setError('Não foi possível abrir a câmera. Confira as permissões.'); }
    }
    async function record(kind) {
      if (!navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder) {
        setError('A gravação não está disponível neste navegador. Use o campo de anexos.');
        return;
      }
      let stream;
      setError('');
      setCapture('connecting');
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: kind === 'video' });
        if (!alive.current) { stream.getTracks().forEach(track => track.stop()); return; }
        const recorder = new MediaRecorder(stream, kind === 'video' ? { videoBitsPerSecond: 1000000 } : {});
        const session = { stream, recorder };
        active.current = session;
        const chunks = [];
        recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
        recorder.onerror = () => { if (alive.current) setError('A gravação foi interrompida.'); };
        recorder.onstop = () => {
          clearTimeout(session.timer);
          session.recognition?.stop();
          stream.getTracks().forEach(track => track.stop());
          active.current = null;
          if (!alive.current) return;
          const type = (recorder.mimeType || chunks[0]?.type || kind + '/webm').split(';')[0];
          const extension = type.endsWith('mp4') ? 'mp4' : type.endsWith('ogg') ? 'ogg' : 'webm';
          if (chunks.length) keep(kind, new File(chunks, 'gravacao.' + extension, { type }));
          setCapture('');
        };
        recorder.start(500);
        session.timer = setTimeout(stop, kind === 'video' ? 120000 : 300000);
        setCapture(kind);
        if (preview.current) preview.current.srcObject = kind === 'video' ? stream : null;
        if (Recognition && transcribe) {
          try {
            const recognition = new Recognition();
            recognition.lang = 'pt-BR';
            recognition.continuous = true;
            recognition.onresult = event => {
              const parts = [];
              for (let i = event.resultIndex; i < event.results.length; i++) {
                if (event.results[i].isFinal) parts.push(event.results[i][0].transcript.trim());
              }
              if (parts.length && alive.current) setDraft(current =>
                ({ ...current, transcript: (current.transcript + ' ' + parts.join(' ')).trim().slice(0, 16000) }));
            };
            recognition.onerror = event => {
              if (alive.current && event.error !== 'aborted') setSpeech('O reconhecimento de fala foi interrompido. Você pode completar o texto manualmente.');
            };
            recognition.onend = () => { if (alive.current && recorder.state === 'recording') setSpeech('O reconhecimento de fala terminou. Revise o texto antes de salvar.'); };
            recognition.start();
            session.recognition = recognition;
            setSpeech('Transcrevendo a fala em português.');
          } catch { setSpeech('O navegador não conseguiu iniciar a transcrição. Você pode preencher o texto manualmente.'); }
        }
      } catch {
        stream?.getTracks().forEach(track => track.stop());
        setCapture('');
        setError('Não foi possível iniciar a gravação. Confira as permissões da câmera e do microfone.');
      }
    }
    async function submit(event) {
      event.preventDefault();
      if (capture || busy || !draft.title.trim()) return;
      setBusy(true);
      setError('');
      try {
        const data = Object.fromEntries(['title','date','robotId','category','status','notes','next','tags','transcript','photo','video','audio']
          .map(key => [key, draft[key].trim()]));
        for (const [kind] of attachments) {
          if (!files[kind]) continue;
          data[kind] = await upload(team, uid, files[kind]);
          change(kind, data[kind]);
          setFiles(current => ({ ...current, [kind]: null }));
        }
        await saveEntry(team, uid, entry?.id, data);
        close();
      } catch (cause) {
        setError(cause.message || 'Não foi possível salvar o registro.');
      } finally { setBusy(false); }
    }
    const text = (key, title, maxLength, multiline = false) => label(title, h(multiline ? 'textarea' : 'input', {
      className: field, value: draft[key], onChange: e => change(key, e.target.value), maxLength, required: key === 'title',
      ...(multiline ? { rows: 3 } : { type: 'text' })
    }));
    return h('form', { className: panel, onSubmit: submit },
      h('h3', { className: 'font-bold' }, entry ? 'Editar registro' : 'Criar registro'),
      text('title', 'Título', 120),
      h('div', { className: 'grid gap-3 sm:grid-cols-2' },
        label('Data', h('input', { className: field, type: 'date', required: true, value: draft.date, onChange: e => change('date', e.target.value) })),
        label('Robô', select(draft.robotId, value => change('robotId', value), [['','Geral'], ...robots.map(robot => [robot.id,robot.name])])),
        label('Categoria', select(draft.category, value => change('category', value), kinds.map(value => [value,value]))),
        label('Status', select(draft.status, value => change('status', value), states.map(value => [value,value])))),
      text('notes', 'O que foi feito', 8000, true), text('next', 'Próximos passos', 3000, true), text('tags', 'Etiquetas separadas por vírgula', 240),
      h('fieldset', { className: 'grid gap-3' }, h('legend', { className: 'font-bold' }, 'Fotos, vídeos e áudio'),
        attachments.map(([kind, name, accept]) => h('div', { key: kind, className: 'space-y-1' },
          label(name + ' · até ' + limits[kind] + ' MB', h('input', { type: 'file', accept, disabled: !!capture || busy,
            ...(kind === 'photo' ? { capture: 'environment' } : {}),
            onChange: e => { keep(kind, e.target.files[0]); e.target.value = ''; } })),
          (files[kind] || draft[kind]) && h('p', null, files[kind]?.name ?? 'Anexo salvo',
            ' ', button('Remover ' + name.toLowerCase(), () => {
              setFiles(current => ({ ...current, [kind]: null })); change(kind, '');
            }, busy || !!capture)))),
        h('label', { className: 'flex gap-2' }, h('input', { type: 'checkbox', checked: transcribe,
          disabled: !!capture || busy || !Recognition, onChange: e => setTranscribe(e.target.checked) }), 'Transcrever durante a gravação'),
        !Recognition && h('p', null, 'Transcrição ao vivo indisponível neste navegador.'),
        capture === 'photo' ? h('div', { className: 'flex gap-2' }, button('Capturar foto', takePhoto), button('Fechar câmera', closeCamera)) :
          capture === 'audio' || capture === 'video' ? button('Parar gravação', stop) :
          h('div', { className: 'flex flex-wrap gap-2' }, button('Tirar foto', openCamera, !!capture || busy), button('Gravar áudio', () => record('audio'), !!capture || busy),
            button('Gravar vídeo', () => record('video'), !!capture || busy)),
        h('video', { ref: preview, muted: true, autoPlay: true, playsInline: true, hidden: capture !== 'video' && capture !== 'photo', style: { maxHeight: '18rem' } }),
        speech && h('p', { role: 'status' }, speech)),
      text('transcript', 'Transcrição', 16000, true), alert(error),
      h('div', { className: 'flex gap-2' }, h('button', { className: field, disabled: busy || !!capture }, busy ? 'Salvando…' : 'Salvar registro'),
        button('Cancelar', close, busy || !!capture)));
  }

  return function RobotJournal({ team, uid, leader, robots }) {
    const [feed, setFeed] = useState({});
    const [editor, setEditor] = useState(null);
    const [filter, setFilter] = useState({ query: '', robot: 'all', category: 'all', status: 'active' });
    useEffect(() => subscribe(team, items => setFeed({ items }), () => setFeed({ error: 'Não foi possível carregar o caderno de bordo.' })), [team]);
    const updateFilter = (key, value) => setFilter(current => ({ ...current, [key]: value }));
    const robotNames = new Map(robots.map(robot => [robot.id, robot.name]));
    const normalized = text => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    const query = normalized(filter.query.trim());
    const shown = (feed.items ?? []).filter(item => (filter.robot === 'all' || item.robotId === filter.robot) &&
      (filter.category === 'all' || item.category === filter.category) &&
      (filter.status === 'all' || (filter.status === 'active' ? item.status !== 'Arquivado' : item.status === filter.status)) &&
      (!query || normalized([item.title,item.notes,item.transcript,item.tags,item.next,robotNames.get(item.robotId)].join(' ')).includes(query)))
      .sort((a,b) => b.date.localeCompare(a.date) || (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
    return h('details', { className: panel + ' mb-6' },
      h('summary', { className: 'font-bold cursor-pointer' }, 'Caderno de bordo'),
      !editor && button('Criar registro', () => setEditor({})),
      editor && h(Editor, { key: editor.id ?? 'new', team, uid, robots, entry: editor.id ? editor : null, close: () => setEditor(null) }),
      h('div', { className: 'grid gap-3 sm:grid-cols-2' },
        label('Buscar registro', h('input', { type: 'search', className: field, value: filter.query, onChange: e => updateFilter('query', e.target.value) })),
        label('Robô', select(filter.robot, value => updateFilter('robot', value), [['all','Todos'],['','Geral'],...robotNames])),
        label('Categoria', select(filter.category, value => updateFilter('category', value), [['all','Todas'],...kinds.map(value => [value,value])])),
        label('Status', select(filter.status, value => updateFilter('status', value), [['active','Ativos'],['all','Todos'],...states.map(value => [value,value])]))),
      alert(feed.error), !feed.items && !feed.error && h('p', { role: 'status' }, 'Carregando registros…'),
      feed.items && h('p', { role: 'status' }, shown.length ? shown.length + ' registro(s)' : 'Nenhum registro encontrado.'),
      shown.map(item => h('details', { key: item.id, className: 'rounded-xl border p-3 space-y-3' },
        h('summary', { className: 'font-bold cursor-pointer' }, item.title, ' · ', item.date.split('-').reverse().join('/')),
        h('p', null, [robotNames.get(item.robotId) ?? 'Geral',item.category,item.status].join(' · ')),
        item.tags && h('p', null, item.tags),
        [['O que foi feito',item.notes],['Próximos passos',item.next],['Transcrição',item.transcript]].map(([title, value]) =>
          value && h('div', { key: title }, h('h4', { className: 'font-bold' }, title), h('p', { className: 'whitespace-pre-wrap break-words' }, value))),
        attachments.map(([kind, title]) => item[kind] && h(Attachment, { key: kind, kind, title, path: item[kind] })),
        (leader || item.authorUid === uid) && button('Editar registro', () => {
          setEditor(item);
          requestAnimationFrame(() => document.querySelector('[data-robot-journal] form')?.scrollIntoView({ block: 'start' }));
        }))));
  };
}

