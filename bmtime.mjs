export function createBMTime(api) {
  const { react, doc, collection, listen, write, update, remove, timestamp, formatHours, formatDay } = api;
  const { createElement: h, useEffect, useState } = react;
  const field = 'rounded-md border bg-background px-3 py-2';
  const panel = 'surface-panel rounded-xl space-y-4 p-4';
  const button = (label, onClick, disabled = false) => h('button', { type: 'button', className: field, onClick, disabled }, label);
  const label = (text, control) => h('label', { className: 'grid gap-1' }, text, control);
  const input = (type, value, change, options = {}) =>
    h('input', { className: field, type, value, onChange: e => change(e.target.value), ...options });
  const alert = error => error && h('p', { role: 'alert', className: 'text-destructive' }, error);
  const choices = (value, change, options, attrs = {}) =>
    h('select', { className: field, value, onChange: e => change(e.target.value), ...attrs },
      options.map(([key, text]) => h('option', { key, value: key }, text)));
  const teamDoc = (team, ...path) => doc('teams', team, ...path);
  const competitionOptions = [['', 'Selecione'], ['ftc', 'FTC'], ['frc', 'FRC'], ['both', 'FTC e FRC']];
  function useLive(scope, source, transform) {
    const [state, set] = useState({});
    useEffect(() => {
      if (!scope) return;
      return listen(source(), snapshot => set({ scope, value: transform(snapshot) }),
        () => set({ scope, error: 'Não foi possível carregar os dados do Firestore.' }));
    }, [scope]);
    return scope && state.scope === scope ? state : {};
  }
  function useSave() {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function save(action) {
      setBusy(true);
      setError('');
      try { await action(); }
      catch (cause) { setError(cause.message || 'Não foi possível salvar.'); }
      finally { setBusy(false); }
    }
    return { busy, error, save };
  }
  const rows = snapshot => snapshot.docs.map(item => ({ ...item.data(), id: item.id }));

  function Competition({ uid, team }) {
    const ref = () => teamDoc(team, 'competition_roster', uid);
    const state = useLive(team && team + '/' + uid, ref, snapshot => snapshot.get('category') || '');
    const form = useSave();
    return h('div', { className: 'grid gap-2' },
      label('Modalidade', choices(state.value ?? '', value => form.save(() => write(ref(), { category: value })),
        competitionOptions, { disabled: state.value === undefined || form.busy })),
      alert(state.error || form.error));
  }
  function Summary({ team, entries, members, uid, name }) {
    const [month, setMonth] = useState(() => formatDay(new Date()).slice(0, 7));
    const roster = useLive(team, () => collection('teams', team, 'competition_roster'), rows);
    const totals = new Map();
    if (month) {
      const [year, number] = month.split('-').map(Number);
      const start = new Date(year, number - 1, 1).getTime();
      const end = new Date(year, number, 1).getTime();
      for (const entry of entries ?? []) {
        if (!entry.leftAt) continue;
        const elapsed = Math.max(0, Math.min(end, entry.leftAt.toMillis()) - Math.max(start, entry.enteredAt.toMillis()));
        if (elapsed) totals.set(entry.uid, (totals.get(entry.uid) || 0) + elapsed);
      }
    }
    const names = new Map([[uid, name], ...members.map(member => [member.uid, member.name])]);
    const categories = new Map((roster.value ?? []).map(item => [item.id, item.category]));
    const order = [...totals].sort((a, b) => b[1] - a[1]);
    const maximum = order[0]?.[1] || 1;
    return h('section', { className: panel },
      h('h2', { className: 'font-bold' }, 'Gráficos de ponto'),
      label('Mês', input('month', month, setMonth)), alert(roster.error),
      h('div', { className: 'grid gap-4 lg:grid-cols-3' },
        [['geral', 'Geral'], ['ftc', 'FTC'], ['frc', 'FRC']].map(([group, heading]) => {
          const shown = order.filter(([id]) => group === 'geral' || [group, 'both'].includes(categories.get(id)));
          return h('section', { key: group, className: 'rounded-lg border p-3 space-y-2' },
            h('h3', { className: 'font-bold' }, heading),
            group !== 'geral' && !roster.value ? h('p', null, roster.error ? 'Modalidades indisponíveis.' : 'Carregando modalidades…') :
            shown.length ? shown.map(([id, elapsed]) => h('div', { key: id, className: 'text-sm' },
              h('div', { className: 'flex justify-between gap-2' }, names.get(id) ?? 'Conta ' + id.slice(0, 8), formatHours(elapsed)),
              h('div', { 'aria-hidden': true, className: 'h-2 rounded bg-primary', style: { width: (100 * elapsed / maximum) + '%' } })))
              : h('p', null, 'Sem horas registradas neste mês.'));
        })));
  }

  function PointTools({ team, uid, name, leader, entries, members }) {
    const settingRef = teamDoc(team, 'settings', 'point-manual');
    const setting = useLive(team, () => settingRef, snapshot => snapshot.get('enabled') === true);
    const form = useSave();
    const settingsForm = useSave();
    const [draft, setDraft] = useState(null);
    const allowed = leader || setting.value === true;
    const targets = [[uid, name], ...members.map(member => [member.uid, member.name])];
    const localTime = millis => {
      const date = new Date(millis);
      date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
      return date.toISOString().slice(0, 19);
    };
    function change(key, value) { setDraft(current => ({ ...current, [key]: value })); }
    function edit(entry) {
      setDraft(entry ? { id: entry.id, uid: entry.uid, start: localTime(entry.enteredAt.toMillis()),
        end: localTime(entry.leftAt.toMillis()) } :
        { uid, start: '', end: '', feedback: '' });
    }
    function submit(event) {
      event.preventDefault();
      form.save(async () => {
        const start = new Date(draft.start).getTime();
        const end = new Date(draft.end).getTime();
        if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end || end > Date.now()) {
          throw new Error('Informe entrada e saída válidas, em ordem e até o horário atual.');
        }
        const times = { enteredAt: timestamp(start), leftAt: timestamp(end) };
        const ref = draft.id ? teamDoc(team, 'time_entries', draft.id) : doc(collection('teams', team, 'time_entries'));
        if (draft.id) await update(ref, times);
        else await write(ref, { ...times, uid: draft.uid, feedback: draft.feedback.trim() });
        setDraft(null);
      });
    }
    return h('div', { className: 'space-y-4' },
      h('section', { className: panel },
        h('h2', { className: 'font-bold' }, 'Ajustes de ponto'),
        leader && label('Liberar lançamentos e ajustes para os membros', h('input', {
          type: 'checkbox', checked: setting.value === true, disabled: setting.value === undefined || settingsForm.busy,
          onChange: event => { const enabled = event.target.checked; settingsForm.save(() => write(settingRef, { enabled })); }
        })),
        alert(setting.error || settingsForm.error), alert(form.error),
        allowed ? h(react.Fragment, null,
          button('Adicionar ponto', () => edit(null), form.busy),
          h('details', null, h('summary', null, 'Editar registros encerrados'),
            h('ul', { className: 'max-h-64 overflow-auto divide-y' },
              (entries ?? []).filter(entry => entry.leftAt).slice().reverse().map(entry =>
                h('li', { key: entry.id, className: 'flex flex-wrap justify-between gap-2 py-2' },
                  (targets.find(([id]) => id === entry.uid)?.[1] ?? 'Conta ' + entry.uid.slice(0, 8)) +
                    ' · ' + new Date(entry.enteredAt.toMillis()).toLocaleString('pt-BR'),
                  button('Editar', () => edit(entry), form.busy))))),
          draft && h('form', { onSubmit: submit, className: 'grid gap-3 border rounded-lg p-3' },
            leader && !draft.id && label('Integrante', choices(draft.uid, value => change('uid', value), targets)),
            label('Entrada', input('datetime-local', draft.start, value => change('start', value), { required: true, step: 1 })),
            label('Saída', input('datetime-local', draft.end, value => change('end', value), { required: true, step: 1 })),
            !draft.id && label('Feedback', input('text', draft.feedback, value => change('feedback', value), { required: true, maxLength: 2000 })),
            h('div', { className: 'flex gap-2' },
              h('button', { className: field, disabled: form.busy }, 'Salvar ponto'),
              button('Cancelar', () => setDraft(null), form.busy))))
          : h('p', null, setting.value === false ? 'Ajustes manuais desativados pela liderança.' : 'Consultando a permissão de ajustes…')),
      leader && h(Summary, { team, entries, members, uid, name }));
  }

  const types = [['atividade', 'Atividade'], ['torneio', 'Torneio'], ['apresentacao', 'Apresentação'], ['outro', 'Outro']];
  const defaultColors = { atividade: '#2563eb', torneio: '#7c3aed', apresentacao: '#db2777', outro: '#475569' };
  function Calendar({ team, leader, members }) {
    const [month, setMonth] = useState(() => formatDay(new Date()).slice(0, 7));
    const [draft, setDraft] = useState(null);
    const state = useLive(team, () => collection('teams', team, 'bmtime_events'), rows);
    const form = useSave();
    const [year, number] = month.split('-').map(Number);
    const first = new Date(year, number - 1, 1);
    const days = new Date(year, number, 0).getDate();
    const events = (state.value ?? []).filter(event => event.date.startsWith(month + '-'));
    const change = (key, value) => setDraft(current => ({ ...current, [key]: value }));
    const start = date => setDraft({ date, title: '', details: '', type: 'atividade', color: defaultColors.atividade, important: false, assigned: {} });
    const navigate = offset => setMonth(formatDay(new Date(year, number - 1 + offset, 1)).slice(0, 7));
    const ref = id => teamDoc(team, 'bmtime_events', id);
    function submit(event) {
      event.preventDefault();
      form.save(async () => {
        const { id, ...data } = draft;
        if (!data.title.trim()) throw new Error('Informe o título.');
        await write(id ? ref(id) : doc(collection('teams', team, 'bmtime_events')),
          { ...data, title: data.title.trim(), details: data.details.trim() });
        setMonth(data.date.slice(0, 7));
        setDraft(null);
      });
    }
    return h('main', { className: 'mx-auto max-w-6xl space-y-4' },
      h('h1', { className: 'text-2xl font-bold' }, 'BMTime'),
      h('section', { className: panel },
        h('div', { className: 'flex flex-wrap items-center gap-2' },
          button('Mês anterior', () => navigate(-1)), button('Próximo mês', () => navigate(1)),
          label('Mês da agenda', input('month', month, value => { if (value) setMonth(value); })),
          leader && button('Novo evento', () => start(month + '-01'), form.busy)),
        alert(state.error || form.error),
        h('div', { className: 'overflow-x-auto' },
          h('div', { className: 'grid grid-cols-7 gap-1 min-w-[38rem]' },
            ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(day => h('strong', { key: day, className: 'text-center' }, day)),
            Array.from({ length: first.getDay() }, (_, index) => h('div', { key: 'empty-' + index })),
            Array.from({ length: days }, (_, index) => {
              const date = month + '-' + String(index + 1).padStart(2, '0');
              const daily = events.filter(item => item.date === date);
              const important = daily.find(item => item.important);
              return h('section', { key: date, className: 'min-h-20 rounded border p-1 space-y-1',
                style: important ? { boxShadow: 'inset 0 3px ' + important.color } : undefined },
                leader ? h('button', { type: 'button', 'aria-label': 'Adicionar evento em ' + date, onClick: () => start(date) }, index + 1) : index + 1,
                daily.map(item => h('details', { key: item.id, className: 'break-words rounded border-l-4 p-1 text-sm',
                  style: { borderColor: item.color } },
                  h('summary', null, (item.important ? '★ ' : '') + item.title),
                  h('p', null, types.find(([key]) => key === item.type)?.[1]),
                  item.details && h('p', null, item.details),
                  Object.values(item.assigned).length > 0 && h('p', null, Object.values(item.assigned).join(', ')),
                  leader && button('Editar', () => setDraft(item), form.busy))));
            })))),
      leader && draft && h('form', { onSubmit: submit, className: panel },
        h('h2', { className: 'font-bold' }, draft.id ? 'Editar evento' : 'Novo evento'),
        label('Título', input('text', draft.title, value => change('title', value), { required: true, maxLength: 120 })),
        label('Data', input('date', draft.date, value => change('date', value), { required: true })),
        label('Descrição', h('textarea', { className: field, value: draft.details, maxLength: 1500, onChange: e => change('details', e.target.value) })),
        label('Categoria', choices(draft.type, type => setDraft(current => ({ ...current, type, color: defaultColors[type] })), types)),
        label('Cor', input('color', draft.color, value => change('color', value))),
        label('Dia importante', h('input', { type: 'checkbox', checked: draft.important, onChange: e => change('important', e.target.checked) })),
        h('fieldset', { className: 'grid gap-2' }, h('legend', null, 'Integrantes responsáveis'),
          members.map(member => h('label', { key: member.uid, className: 'flex gap-2' },
            h('input', { type: 'checkbox', checked: Object.hasOwn(draft.assigned, member.uid), onChange: event => {
              const assigned = { ...draft.assigned };
              if (event.target.checked) assigned[member.uid] = member.name;
              else delete assigned[member.uid];
              change('assigned', assigned);
            } }), member.name))),
        alert(form.error),
        h('div', { className: 'flex flex-wrap gap-2' }, h('button', { className: field, disabled: form.busy }, 'Salvar evento'),
          button('Cancelar', () => setDraft(null), form.busy),
          draft.id && button('Excluir evento', () => {
            if (window.confirm('Excluir este evento?')) form.save(async () => { await remove(ref(draft.id)); setDraft(null); });
          }, form.busy))));
  }
  return { Competition, PointTools, Calendar };
}
