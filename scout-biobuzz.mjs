const duration = 158;
const rulesUrl = 'https://ftc-resources.firstinspires.org/ftc/game';
const phases = { auto: 'Autônomo', transition: 'Transição', teleop: 'TeleOp', end: 'Encerrada' };
const actions = {
  position: ['Posição do robô'], leave: ['Leave', 'auto'], autoPark: ['Park no AUTO', 'auto'],
  teleopPark: ['Park no TeleOp', 'teleop'], pollenLaunched: ['Pólen lançado'], pollenHit: ['Pólen acertado'],
  nectarLaunched: ['Néctar lançado'], nectarHit: ['Néctar acertado'], hiveTip: ['Hive Tip da aliança'],
  flower: ['Elemento na Flower'], nectarFlower: ['Néctar na Flower'], bottomNectar: ['Néctar no fundo'],
  garden: ['Elemento no Garden'], defense: ['Defesa observada'], failure: ['Falha do robô']
};
const categories = [
  ['leave', 'Leave', 3], ['autoPark', 'Park AUTO', 5], ['teleopPark', 'Park TeleOp', 5],
  ['autoTips', 'Hive Tips no AUTO', 20], ['teleopTips', 'Hive Tips no TeleOp', 20],
  ['cells', 'Elementos em Cells no fim', 2], ['flowers', 'Elementos em Flowers próprias', 2],
  ['bottom', 'Bônus de néctar no fundo', 5], ['garden', 'Elementos no Garden', 1],
  ['minor', 'Faltas menores a favor', 5], ['major', 'Faltas maiores a favor', 20]
];
const ratingFields = [
  ['autoRating', 'Avaliação do autônomo'], ['driver', 'Experiência do piloto'], ['shooting', 'Consistência dos lançamentos'],
  ['defense', 'Qualidade da defesa'], ['reaction', 'Reação sob defesa'], ['overall', 'Avaliação geral']
];
const textFields = [
  ['autoStyle', 'Estilo e rotina de autônomo'], ['mechanical', 'Falhas mecânicas'],
  ['strengths', 'Pontos fortes'], ['difficulties', 'Dificuldades']
];
const pin = (left, top) => ({ left: left + '%', top: top + '%' });
const time = seconds => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
export function matchPhase(seconds) {
  return seconds < 30 ? 'auto' : seconds < 38 ? 'transition' : seconds < duration ? 'teleop' : 'end';
}
export function summarize(events) {
  const active = events.filter(item => !item.excluded);
  const count = key => active.filter(item => item.key === key).length;
  const individual = (count('leave') ? 3 : 0) + (count('autoPark') ? 5 : 0) + (count('teleopPark') ? 5 : 0);
  return { individual, launches: ['pollen', 'nectar'].map(element => {
    const launched = count(element + 'Launched'), hits = count(element + 'Hit');
    return { launched, hits, precision: launched && hits <= launched ? Math.round(hits / launched * 100) : null };
  }) };
}
export function alliancePoints(board) {
  return categories.some(([key]) => board?.[key] != null) ?
    categories.reduce((total, [key, , weight]) => total + (board[key] ?? 0) * weight, 0) : null;
}
function canMark(key, seconds) {
  const phase = matchPhase(seconds), restricted = actions[key]?.[1];
  if (!Object.hasOwn(actions, key) || phase === 'end') return false;
  if (restricted) return phase === restricted;
  return phase !== 'transition' || key === 'position' || key === 'hiveTip';
}
function newRecord(uid) {
  return { id: '', uid, event: '', match: 1, robot: 0, teamName: '', alliance: 'red', position: 1,
    seconds: 0, actions: [], score: null, notes: '', status: 'draft',
    season: 'BIOBUZZ-2026-27-TU13', matchType: 'qualification', review: {}, board: { red: {}, blue: {} } };
}
function hydrate(uid, record) {
  const board = Object.fromEntries(['red', 'blue'].map(side => [side,
    Object.fromEntries([...categories.map(([key]) => key), 'rp'].flatMap(key => {
      const value = record.board?.[side]?.[key];
      return Number.isInteger(value) && value >= 0 && value <= 999 ? [[key, value]] : [];
    }))]));
  const review = Object.fromEntries([...ratingFields, ...textFields, ['defended'], ['receivedDefense']].flatMap(([key]) => {
    const value = record.review?.[key];
    return typeof value === 'string' ? [[key, value.slice(0, 500)]] : [];
  }));
  return { ...newRecord(uid), ...record, review, board, seconds: Math.min(duration, record.seconds ?? 0),
    actions: (record.actions ?? []).filter(item => item && Object.hasOwn(actions, item.key) &&
      Number.isInteger(item.at) && item.at >= 0 && item.at <= duration) };
}

export function createBioBuzzScout({ react, watch, save, newId }) {
  const { createElement: h, useEffect, useState, useRef } = react;
  const surface = 'surface-panel rounded-xl border p-4 space-y-4';
  const field = 'w-full rounded-lg border bg-background p-2';
  const button = (title, action, disabled = false, props = {}) => h('button', {
    type: 'button', className: 'rounded-lg border bg-card px-3 py-2 font-semibold', onClick: action, disabled, ...props
  }, title);
  const label = (name, control) => h('label', { key: name, className: 'grid min-w-0 gap-1 text-sm' }, name, control);
  const input = (value, update, opts = {}) => h('input', { className: field, value, onChange: e => update(e.target.value), ...opts });
  const select = (value, update, options, opts = {}) => h('select', { className: field, value,
    onChange: e => update(e.target.value), ...opts }, options.map(([key, title]) => h('option', { key, value: key }, title)));

  function Arena({ events, mapAction, mark, disabled }) {
    const [flip, setFlip] = useState(false);
    const colors = { red: '#ff9b9b', blue: '#8fc0ff' };
    const pieces = [
      ['Loading V', 4, 25, 8, 16, colors.red], ['Loading A', 96, 75, 8, 16, colors.blue],
      ['Garden V', 8, 98, 16, 4, colors.red], ['Garden A', 92, 2, 16, 4, colors.blue],
      ['Hive V', 41, 50, 15, 33, colors.red], ['Hive A', 59, 50, 15, 33, colors.blue],
      ['F1', 33, 2, 5, 5, '#fcd56e'], ['F2', 98, 34, 5, 5, '#fcd56e'],
      ['F3', 67, 98, 5, 5, '#fcd56e'], ['F4', 2, 67, 5, 5, '#fcd56e']
    ];
    const coord = value => flip ? 100 - value : value;
    function tap(event) {
      const bounds = event.currentTarget.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width * 100;
      const y = (event.clientY - bounds.top) / bounds.height * 100;
      const snap = value => Math.round(Math.max(0, Math.min(100, coord(value))) * 10);
      mark(mapAction, { x: snap(x), y: snap(y) });
    }
    return h('section', { className: surface },
      h('div', { className: 'flex flex-wrap items-center justify-between gap-2' },
        h('h3', { className: 'font-bold' }, 'Minimapa BIOBUZZ'),
        button('Girar campo 180°', () => setFlip(value => !value), false, { 'aria-pressed': flip })),
      h('p', { className: 'text-sm text-muted-foreground' }, disabled ? 'Mapa das ações registradas.' :
        'O toque marca a posição observada do robô para a ação selecionada. Também é possível registrar pelos botões.'),
      h('div', { style: { maxWidth: '32rem', marginInline: 'auto' } },
        h('div', { className: 'flex justify-between pb-1 text-sm font-bold' },
          h('span', { style: { color: colors[flip ? 'blue' : 'red'], background: '#263246', paddingInline: 6 } }, flip ? 'Azul' : 'Vermelha'),
          h('span', { style: { color: colors[flip ? 'red' : 'blue'], background: '#263246', paddingInline: 6 } }, flip ? 'Vermelha' : 'Azul')),
        h(disabled ? 'div' : 'button', {
          type: disabled ? undefined : 'button', onClick: !disabled ? event => {
            if (event.detail !== 0) tap(event);
            else mark(mapAction);
          } : undefined,
          'aria-label': disabled ? 'Mapa das ações' : 'Registrar ' + actions[mapAction][0],
          style: { width: '100%', display: 'block', position: 'relative', aspectRatio: '1', overflow: 'hidden',
            backgroundColor: '#283449', backgroundImage: 'linear-gradient(to right,#50617b 1px,transparent 1px),linear-gradient(to bottom,#50617b 1px,transparent 1px)',
            backgroundSize: '16.6667% 16.6667%', border: '2px solid #7891b5', borderRadius: '10px',
            cursor: disabled ? 'default' : 'crosshair', touchAction: 'manipulation' }
        },
          pieces.map(([name, x, y, width, height, color]) => h('span', { key: name, title: name,
            style: { ...pin(coord(x), coord(y)), position: 'absolute', transform: 'translate(-50%,-50%)',
              width: width + '%', height: height + '%', border: '2px solid ' + color, borderRadius: 4,
              fontSize: 'clamp(8px, 2vw, 12px)', display: 'grid', placeItems: 'center',
              background: '#1c2638', color, fontWeight: 700, pointerEvents: 'none' } }, name.startsWith('Loading') ? 'L' : name)),
          events.map((event, index) => Number.isInteger(event.x) && Number.isInteger(event.y) && !event.excluded ?
            h('span', { key: index, title: actions[event.key][0] + ' · ' + time(event.at),
              style: { ...pin(coord(event.x / 10), coord(event.y / 10)), position: 'absolute',
                translate: '-50% -50%', background: event.at < 38 ? '#ffd469' : '#9ee7ff',
                color: '#17223b', minWidth: 17, height: 17, border: '1px solid #17223b',
                borderRadius: 20, fontSize: 10, fontWeight: 800, pointerEvents: 'none' } }, index + 1) : null))),
      h('p', { className: 'text-xs text-muted-foreground' }, 'Esquema visto da plateia. F1–F4 indicam Flowers e L indica Loading Zone. Marcações amarelas são do AUTO ou da transição. Marcações azuis são do TeleOp.'));
  }

  function Board({ board, update }) {
    return h('div', { className: 'grid gap-3 sm:grid-cols-2' },
      ...[['red', 'Vermelha'], ['blue', 'Azul']].map(([side, name]) => {
        const values = board[side] ?? {}, total = alliancePoints(values);
        return h('section', { key: side, className: surface },
          h('h4', { className: 'font-bold' }, 'Aliança ' + name),
          ...[...categories.map(([key, title, weight]) => [key, title + ' (×' + weight + ')']), ['rp', 'RP oficial informado']].map(([key, title]) =>
            label(title, input(values[key] ?? '', value => update(side, key, value), { type: 'number', min: 0, max: 999, step: 1 }))),
          h('p', { className: 'font-bold' }, total == null ? 'Placar não informado' : 'Total a partir dos campos preenchidos · ' + total + ' pontos'));
      }));
  }

  return function Scout({ team, uid, tournamentNames = [] }) {
    const storage = 'bmconect.biobuzz.draft.' + team + '.' + uid;
    const [record, setRecord] = useState(() => {
      try { const cached = JSON.parse(localStorage.getItem(storage)); if (cached?.uid === uid) return hydrate(uid, cached); } catch {}
      return newRecord(uid);
    });
    const [step, setStep] = useState(0), [anchor, setAnchor] = useState(null);
    const [mapAction, setMapAction] = useState('position'), [list, setList] = useState(undefined);
    const [loadError, setLoadError] = useState(false), [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
    const [query, setQuery] = useState(''), [dirty, setDirty] = useState(false);
    const pendingId = useRef(record.id);
    const editable = record.uid === uid, locked = !editable || busy;
    useEffect(() => watch(team, rows => { setList(rows); setLoadError(false); }, () => setLoadError(true)), [team]);
    useEffect(() => {
      if (!editable || !dirty) return;
      try { localStorage.setItem(storage, JSON.stringify(record)); } catch {}
    }, [record, editable, dirty, storage]);
    useEffect(() => {
      if (anchor == null) return;
      const tick = () => {
        const seconds = Math.min(duration, Math.floor((Date.now() - anchor) / 1000));
        setRecord(previous => previous.seconds === seconds ? previous : { ...previous, seconds });
        if (seconds >= duration) setAnchor(null);
      };
      const timer = setInterval(tick, 200);
      return () => clearInterval(timer);
    }, [anchor]);
    function update(change) { if (!locked) { setRecord(previous => ({ ...previous, ...change })); setDirty(true); } }
    function navigate(next) { setAnchor(null); setStep(next); setMessage(''); }
    function open(next) {
      if (busy || dirty && !window.confirm('Trocar a partida e descartar as alterações que ainda estão no formulário?')) return;
      setRecord(next); pendingId.current = next.id; setDirty(false); setMapAction('position');
      try { localStorage.removeItem(storage); } catch {}
      navigate(next.id ? 2 : 0);
    }
    function mark(key, coordinates = {}) {
      if (locked) return;
      let at = anchor == null ? record.seconds : Math.min(duration, Math.floor((Date.now() - anchor) / 1000));
      if (!canMark(key, at)) { setMessage('Esta ação não está disponível nesta fase.'); return; }
      if (record.actions.length >= 480) { setMessage('Limite de 480 ações nesta partida.'); return; }
      const found = record.actions.filter(item => !item.excluded);
      if (['leave', 'autoPark', 'teleopPark'].includes(key) && found.some(item => item.key === key)) {
        setMessage('Esta ação individual já foi registrada.'); return;
      }
      if (key.endsWith('Hit')) {
        const same = found.filter(item => matchPhase(item.at) === matchPhase(at));
        const launches = same.filter(item => item.key === key.replace('Hit', 'Launched')).length;
        if (same.filter(item => item.key === key).length >= launches) {
          setMessage('Registre um lançamento nesta fase antes de marcar outro acerto.'); return;
        }
      }
      update({ seconds: at, actions: [...record.actions, { key, at, ...coordinates }] });
      setMessage(actions[key][0] + ' · ' + time(at) + (key === 'nectarFlower' && at < 98 ? ' · rever G410' : ''));
    }
    function changeAction(index, change) {
      update({ actions: record.actions.map((item, i) => i === index ? { ...item, ...change } : item) });
    }
    const identified = !!record.event.trim() && Number.isInteger(record.match) && record.match >= 1 && record.match <= 9999 &&
      Number.isInteger(record.robot) && record.robot >= 1 && record.robot <= 999999;
    async function persist(status) {
      if (locked) return;
      if (!identified) { navigate(0); setMessage('Preencha evento, número da partida e número da equipe.'); return; }
      if (record.score != null && (!Number.isInteger(record.score) || record.score < 0 || record.score > 99999)) {
        setMessage('Informe um placar final inteiro entre 0 e 99.999.'); return;
      }
      setAnchor(null);
      const id = pendingId.current || newId(team);
      pendingId.current = id;
      const next = { ...record, id, event: record.event.trim(), teamName: record.teamName.trim(), status };
      setRecord(next); setDirty(true); setBusy(true);
      try {
        try { localStorage.setItem(storage, JSON.stringify(next)); } catch {}
        if (navigator.onLine === false) { setMessage('Sem Wi-Fi. Rascunho guardado neste navegador; salve novamente ao reconectar.'); return; }
        await save(team, next);
        try { localStorage.removeItem(storage); } catch {}
        setDirty(false); setMessage(status === 'completed' ? 'Scouting concluído.' : 'Rascunho salvo na equipe.');
      } catch (error) {
        setMessage('Falha ao salvar na equipe. O rascunho continua disponível: ' + (error.message || 'tente novamente.'));
      } finally { setBusy(false); }
    }
    const phase = matchPhase(record.seconds), stats = summarize(record.actions);
    const shown = (list ?? []).filter(item => [item.event, item.teamName, item.robot, item.match].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
    const setReview = (key, value) => update({ review: { ...record.review, [key]: value } });
    const setBoard = (side, key, value) => {
      if (value !== '' && (!Number.isInteger(Number(value)) || Number(value) < 0 || Number(value) > 999)) return;
      const values = { ...(record.board[side] ?? {}) };
      if (value === '') delete values[key];
      else values[key] = Number(value);
      update({ board: { ...record.board, [side]: values } });
    };
    return h('main', { className: 'mx-auto max-w-6xl space-y-4' },
      h('header', { className: 'flex flex-wrap items-center justify-between gap-2' },
        h('div', null, h('h1', { className: 'text-2xl font-bold' }, 'ScoutFTC · BIOBUZZ'),
          h('a', { href: rulesUrl, target: '_blank', rel: 'noopener noreferrer', className: 'text-sm underline' }, 'Manual FIRST · temporada 2026–2027, TU13')),
        button('Nova partida', () => open(newRecord(uid)), busy)),
      h('nav', { 'aria-label': 'Etapas do scouting', className: 'flex flex-wrap gap-2' },
        ['Identificação', 'Acompanhamento', 'Revisão'].map((name, index) =>
          button(name, () => navigate(index), busy, { key: name, 'aria-current': step === index ? 'step' : undefined }))),
      message && h('p', { role: 'status', className: 'rounded-lg border p-3' }, message),
      !editable && h('p', { className: 'text-sm text-muted-foreground' }, 'Registro de outro integrante disponível para consulta.'),
      step === 0 && h('fieldset', { className: surface, disabled: locked },
        h('legend', { className: 'font-bold' }, 'Dados da partida'),
        h('div', { className: 'grid gap-3 sm:grid-cols-2' },
          label('Evento', h(react.Fragment, null, input(record.event, value => update({ event: value }), { maxLength: 120, list: 'scout-events' }),
            h('datalist', { id: 'scout-events' }, [...new Set([...tournamentNames, ...(list ?? []).map(item => item.event)])]
              .map(name => h('option', { key: name, value: name }))))),
          label('Tipo de partida', select(record.matchType, value => update({ matchType: value }),
            [['practice', 'Treino'], ['qualification', 'Classificatória'], ['playoff', 'Eliminatória']])),
          label('Número da partida', input(record.match || '', value => update({ match: Number(value) }), { type: 'number', min: 1, max: 9999 })),
          label('Número da equipe', input(record.robot || '', value => update({ robot: Number(value) }), { type: 'number', min: 1, max: 999999 })),
          label('Nome da equipe', input(record.teamName, value => update({ teamName: value }), { maxLength: 120 })),
          label('Aliança', select(record.alliance, value => update({ alliance: value }), [['red', 'Vermelha'], ['blue', 'Azul']])),
          label('Posição na aliança', select(record.position, value => update({ position: Number(value) }),
            (record.position === 3 ? [1, 2, 3] : [1, 2]).map(value => [value, 'Robô ' + value])))),
        button('Ir para acompanhamento', () => navigate(1), !identified)),
      step === 1 && h(react.Fragment, null,
        h('section', { className: surface },
          h('div', { className: 'flex flex-wrap items-center justify-between gap-3' },
            h('div', null, h('p', { className: 'font-bold' }, phases[phase]),
              h('p', { className: 'font-mono text-3xl tabular-nums', 'aria-label': 'Tempo decorrido' }, time(record.seconds))),
            h('div', { className: 'flex flex-wrap gap-2' },
              button(anchor == null ? 'Iniciar / continuar' : 'Pausar', () => {
                setDirty(true); setAnchor(anchor == null ? Date.now() - record.seconds * 1000 : null);
              }, locked || phase === 'end'),
              button('Encerrar acompanhamento', () => navigate(2), busy),
              button('Desfazer última ação', () => update({ actions: record.actions.slice(0, -1) }), locked || !record.actions.length))),
          label('Ajustar tempo decorrido em segundos', input(record.seconds, value => {
            if (Number.isInteger(Number(value))) update({ seconds: Math.max(0, Math.min(duration, Number(value))) });
          }, { type: 'number', min: 0, max: duration, disabled: locked || anchor != null }))),
        h('div', { className: 'grid gap-4 lg:grid-cols-2' },
          h('div', { className: 'space-y-2' },
            label('Ação ao tocar no mapa', select(mapAction, setMapAction, Object.entries(actions).map(([key, [name]]) => [key, name]), { disabled: locked })),
            h(Arena, { events: record.actions, mapAction, mark, disabled: locked || phase === 'end' })),
          h('section', { className: surface },
            h('h3', { className: 'font-bold' }, 'Ações rápidas'),
            h('div', { className: 'grid gap-2 sm:grid-cols-2' }, Object.entries(actions).filter(([key]) => key !== 'position')
              .map(([key, [title]]) => button(title, () => mark(key), locked || !canMark(key, record.seconds), { key }))),
            h('p', { className: 'text-sm' }, 'Pontos individuais observados · ' + stats.individual)))),
      step === 2 && h(react.Fragment, null,
        h('section', { className: surface },
          h('h3', { className: 'font-bold' }, 'Resumo do robô'),
          h('p', null, 'Leave e Park · ' + stats.individual + ' pontos individuais observados'),
          h('div', { className: 'grid gap-3 sm:grid-cols-3' },
            [['AUTO','auto'],['TeleOp','teleop'],['Total','all']].map(([title, key]) => {
              const launches = key === 'all' ? stats.launches :
                summarize(record.actions.filter(item => matchPhase(item.at) === key)).launches;
              return h('section', { key, className: 'rounded-lg border p-2' },
                h('h4', { className: 'font-bold' }, title),
                launches.map((item, index) => h('p', { key: index },
                  (index ? 'Néctar' : 'Pólen') + ' · ' + item.hits + '/' + item.launched + ' acertos' +
                  (item.precision == null ? '' : ' · ' + item.precision + '%'))));
            })),
          h('p', { className: 'text-sm text-muted-foreground' }, 'Hive, Cell, Flower e Garden entram no placar da aliança.')),
        h('fieldset', { className: surface, disabled: locked },
          h('legend', { className: 'font-bold' }, 'Placar observado das alianças'),
          h(Board, { board: record.board, update: setBoard }),
          label('Placar final anunciado da aliança observada', input(record.score ?? '', value => update({ score: value === '' ? null : Number(value) }), { type: 'number', min: 0, max: 99999 }))),
        h('fieldset', { className: surface, disabled: locked },
          h('legend', { className: 'font-bold' }, 'Avaliação do robô'),
          h('div', { className: 'grid gap-3 sm:grid-cols-2' },
            ratingFields.map(([key, title]) => label(title, select(record.review[key] ?? '', value => setReview(key, value),
              [['', 'Sem avaliação'], ...[1,2,3,4,5].map(value => [String(value), String(value)])]))),
            [['defended', 'O robô defendeu?'], ['receivedDefense', 'Sofreu defesa?']].map(([key, title]) =>
              label(title, select(record.review[key] ?? '', value => setReview(key, value), [['','Não observado'],['yes','Sim'],['no','Não']])))),
          textFields.map(([key, title]) => label(title, h('textarea', { className: field, rows: 2, maxLength: 500, value: record.review[key] ?? '',
            onChange: event => setReview(key, event.target.value) }))),
          label('Observações finais', h('textarea', { className: field, rows: 3, maxLength: 2000, value: record.notes,
            onChange: event => update({ notes: event.target.value }) })))),
      step !== 0 && h('details', { className: surface, open: step === 2 },
        h('summary', { className: 'cursor-pointer font-bold' }, 'Linha do tempo (' + record.actions.length + ')'),
        h('ol', { className: 'max-h-72 divide-y overflow-auto' }, record.actions.map((event, index) =>
          h('li', { key: index, className: 'flex flex-wrap items-center justify-between gap-2 py-2', style: event.excluded ? { opacity: .55 } : undefined },
            h('span', null, (index + 1) + '. ' + time(event.at) + ' · ' + phases[matchPhase(event.at)] + ' · ' + actions[event.key][0] +
              (event.key === 'nectarFlower' && event.at < 98 ? ' · Rever G410' : '')),
            editable && button(event.excluded ? 'Restaurar' : 'Desconsiderar', () => changeAction(index, { excluded: !event.excluded }), busy))))),
      editable && h('div', { className: 'flex flex-wrap gap-2' },
        button('Salvar rascunho', () => persist('draft'), busy),
        step === 2 && button('Concluir scouting', () => persist('completed'), busy)),
      h('section', { className: surface },
        h('h2', { className: 'font-bold' }, 'Partidas salvas'),
        label('Buscar por evento, partida ou equipe', input(query, setQuery, { type: 'search' })),
        loadError ? h('p', { role: 'alert' }, 'Não foi possível carregar as partidas.') :
          !list ? h('p', { role: 'status' }, 'Carregando partidas…') :
          !shown.length ? h('p', null, 'Nenhuma partida para esta busca.') :
          h('ul', { className: 'divide-y' }, shown.map(item => h('li', { key: item.id, className: 'py-2' },
            button(item.event + ' · Partida ' + item.match + ' · Equipe ' + item.robot + ' · ' +
              (item.status === 'completed' ? 'Concluído' : 'Rascunho'), () => open(hydrate(uid, item)), busy))))));
  };
}

