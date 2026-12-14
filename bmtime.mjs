export function createBMTime(api) {
  const { react, doc, collection, listen, write, update, remove, timestamp, serverTimestamp, createMissing, watchEntries, formatHours, formatDay } = api;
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
      const target = source();
      const subscribe = target.uid && target.team ? (next, error) => watchEntries(target.team, target.uid, next, error) : (next, error) => listen(target, next, error);
      return subscribe(snapshot => set({ scope, value: transform(snapshot) }),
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

  function ProfileTotal({ team, uid }) {
    const entries = useLive(team + '/' + uid,
      () => ({ team, uid }), snapshot => snapshot);
    const reset = useLive(team, () => teamDoc(team, 'settings', 'point-reset'),
      snapshot => snapshot.get('cutoff')?.toMillis() ?? 0);
    const total = (entries.value ?? []).reduce((sum, entry) => sum + (entry.leftAt ?
      Math.max(0, entry.leftAt.toMillis() - Math.max(reset.value ?? 0, entry.enteredAt.toMillis())) : 0), 0);
    return h('div', { className: panel }, h('h3', { className: 'font-bold' }, 'Horas acumuladas'),
      h('p', null, entries.error || reset.error || (entries.value && reset.value !== undefined ? formatHours(total) : 'Calculando…')));
  }

  function BulkPoint({ team, targets, entries, entriesFailed, rosterReady }) {
    const roster = useLive(team, () => collection('teams', team, 'competition_roster'), rows);
    const form = useSave();
    const today = formatDay(new Date());
    const [range, setRange] = useState({ from: today, to: today, start: '07:00', end: '18:00' });
    const [mode, setMode] = useState('all');
    const [weekday, setWeekday] = useState([1, 2, 3, 4, 5]);
    const [selected, setSelected] = useState([]);
    const [result, setResult] = useState('');
    const [preview, setPreview] = useState(null);
    const [resetConfirm, setResetConfirm] = useState(0);
    const reset = useSave();
    const byCategory = new Map((roster.value ?? []).map(row => [row.id, row.category]));
    const recipients = targets.filter(([uid]) => mode === 'all' || (mode === 'custom' ?
      selected.includes(uid) : [mode, 'both'].includes(byCategory.get(uid))));
    const weekdays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const toggle = (items, item, checked) => checked ? [...items, item] : items.filter(value => value !== item);
    function prepare(event) {
      event.preventDefault();
      form.save(async () => {
        setResult('');
        if (!recipients.length || !weekday.length || !range.from || !range.to ||
            range.from > range.to || range.to > today || !range.start || !range.end || range.start >= range.end) {
          throw Error('Selecione pessoas, dias e horários válidos. A saída deve ser depois da entrada.');
        }
        const dates = [];
        const lastDay = new Date(range.to + 'T12:00:00');
        const intervals = new Map();
        for (const entry of entries) {
          const person = intervals.get(entry.uid) ?? [];
          person.push([entry.enteredAt.toMillis(), entry.leftAt?.toMillis() ?? Infinity]);
          intervals.set(entry.uid, person);
        }
        for (let day = new Date(range.from + 'T12:00:00'); day <= lastDay; day.setDate(day.getDate() + 1)) {
          if (!weekday.includes(day.getDay())) continue;
          const date = formatDay(day);
          const start = new Date(date + 'T' + range.start).getTime();
          const end = new Date(date + 'T' + range.end).getTime();
          if (!(start < end) || end > Date.now()) throw Error('Selecione apenas períodos já encerrados.');
          dates.push({ date, start, end });
        }
        if (!dates.length) throw Error('O período não contém os dias da semana selecionados.');
        const pending = [];
        let skipped = 0;
        for (const [uid] of recipients) {
          for (const day of dates) {
            if (intervals.get(uid)?.some(([start, end]) => start < day.end && day.start < end)) skipped++;
            else pending.push({ uid, ...day });
          }
        }
        setPreview({ pending, skipped, people: recipients.length, days: dates.length });
      });
    }
    function savePreview() {
      form.save(async () => {
        let created = 0;
        try {
          for (let index = 0; index < preview.pending.length; index += 8) {
            const writes = await Promise.all(preview.pending.slice(index, index + 8).map(async item => {
              const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(item.uid + '/' + item.date)));
              const id = Array.from(hash.slice(0, 10), byte => byte.toString(16).padStart(2, '0')).join('');
              return [teamDoc(team, 'time_entries', id), { uid: item.uid, enteredAt: timestamp(item.start),
                leftAt: timestamp(item.end), feedback: 'Lançamento em lote pela liderança' }];
            }));
            created += await createMissing(writes);
          }
          setResult(created + ' ponto(s) lançado(s). ' + (preview.skipped + preview.pending.length - created) + ' registro(s) existente(s) preservado(s).');
        } catch (error) {
          setResult(created + ' ponto(s) lançado(s) antes da interrupção. Você pode repetir o lote.');
          throw error;
        } finally {
          setPreview(null);
        }
      });
    }
    function resetTotal() {
      reset.save(async () => {
        await write(teamDoc(team, 'settings', 'point-reset'), { cutoff: serverTimestamp() });
        setResetConfirm(0);
        setResult('Total acumulado dos perfis reiniciado.');
      });
    }
    return h('section', { className: panel },
      h('h2', { className: 'font-bold' }, 'Lançar ponto em lote'),
      h('form', { onSubmit: prepare, className: 'grid gap-3' },
        label('Pessoas', choices(mode, setMode, [['all', 'Todo mundo'], ['ftc', 'Só FTC'], ['frc', 'Só FRC'], ['custom', 'Selecionar pessoas']])),
        mode === 'custom' && h('fieldset', { className: 'flex flex-wrap gap-4' }, h('legend', null, 'Integrantes'),
          targets.map(([uid, name]) => h('label', { key: uid, className: 'flex gap-2' },
            h('input', { type: 'checkbox', checked: selected.includes(uid),
              onChange: event => setSelected(toggle(selected, uid, event.target.checked)) }), name))),
        h('div', { className: 'grid gap-3 sm:grid-cols-2' },
          [['from','Primeiro dia','date'],['to','Último dia','date'],['start','Entrada','time'],['end','Saída','time']]
            .map(([key, title, type]) => h('div', { key }, label(title, input(type, range[key], value =>
              setRange(current => ({ ...current, [key]: value })), { required: true, ...(type === 'date' ? { max: today } : {}) }))))),
        h('fieldset', { className: 'flex flex-wrap gap-4' }, h('legend', null, 'Dias da semana'),
          weekdays.map((day, index) => h('label', { key: day, className: 'flex gap-2' },
            h('input', { type: 'checkbox', checked: weekday.includes(index),
              onChange: event => setWeekday(toggle(weekday, index, event.target.checked)) }), day))),
        !rosterReady && h('p', null, 'Aguardando a lista da equipe.'),
        alert(entriesFailed && 'Não foi possível carregar os pontos existentes.'),
        alert((mode === 'ftc' || mode === 'frc') && roster.error),
        h('button', { className: field, disabled: form.busy || !!preview || !entries || !rosterReady ||
          ((mode === 'ftc' || mode === 'frc') && !roster.value) }, 'Revisar lançamento')),
      preview && h('div', { className: 'rounded border p-3 space-y-2' },
        h('p', null, preview.people + ' pessoa(s), ' + preview.days + ' dia(s), ' + preview.pending.length +
          ' lançamento(s) novo(s) e ' + preview.skipped + ' horário(s) sobreposto(s) preservado(s).'),
        button('Confirmar lançamento', savePreview, form.busy || !preview.pending.length),
        button('Fechar revisão', () => setPreview(null), form.busy)),
      alert(form.error || reset.error), result && h('p', { role: 'status' }, result),
      h('div', { className: 'border-t pt-3 space-y-2' },
        resetConfirm === 0 ? button('Resetar tempo', () => setResetConfirm(1), form.busy) :
        h('div', { role: 'group', 'aria-label': 'Confirmação do reset' },
          h('p', null, resetConfirm === 1 ? 'Reiniciar o total exibido para a equipe? O histórico de ponto será preservado.' :
            'Confirmação final. As horas acumuladas até agora deixarão de contar no perfil de todos.'),
          button(resetConfirm === 1 ? 'Continuar para confirmar' : 'Confirmar reset definitivo',
            resetConfirm === 1 ? () => setResetConfirm(2) : resetTotal, reset.busy),
          button('Cancelar reset', () => setResetConfirm(0), reset.busy))));
  }

  function PointTools({ team, uid, name, leader, entries, entriesFailed, members, rosterReady }) {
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
      leader && h(BulkPoint, { team, targets, entries, entriesFailed, rosterReady }),
      leader && h(Summary, { team, entries, members, uid, name }));
  }

  const types = [['atividade', 'Atividade'], ['torneio', 'Torneio'], ['apresentacao', 'Apresentação'], ['outro', 'Outro']];
  const defaultColors = { atividade: '#2563eb', torneio: '#7c3aed', apresentacao: '#db2777', outro: '#475569' };
  const stages = [['todo', 'A Fazer', '#dc2626'], ['doing', 'Em Andamento', '#ca8a04'], ['done', 'Concluído', '#16a34a']];
  function WeeklyBoard({ team, leader }) {
    const state = useLive(team, () => collection('teams', team, 'bmtime_events'), rows);
    const [today, setToday] = useState(() => formatDay(new Date()));
    const form = useSave();
    useEffect(() => {
      const refresh = () => setToday(formatDay(new Date()));
      const timer = setInterval(refresh, 15000);
      window.addEventListener('focus', refresh);
      return () => { clearInterval(timer); window.removeEventListener('focus', refresh); };
    }, []);
    const from = new Date(today + 'T12:00:00');
    from.setDate(from.getDate() - (from.getDay() + 6) % 7);
    const to = new Date(from); to.setDate(to.getDate() + 6);
    const first = formatDay(from), last = formatDay(to);
    const events = (state.value ?? []).filter(item => item.date >= first && item.date <= last)
      .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
    const localized = date => new Date(date + 'T12:00:00').toLocaleDateString('pt-BR');
    return h('section', { className: panel },
      h('h2', { className: 'font-bold' }, 'BMTime · Semana atual'),
      h('p', null, localized(first) + ' a ' + localized(last)),
      alert(state.error || form.error),
      !state.value && !state.error && h('p', null, 'Carregando eventos…'),
      state.value && h('div', { className: 'grid gap-3 md:grid-cols-3' }, stages.map(([key, title, color]) =>
        h('section', { key, className: 'rounded border p-3 space-y-2', style: { borderTop: '4px solid ' + color } },
          h('h3', { className: 'font-bold' }, title),
          events.filter(item => (item.status ?? 'todo') === key).map(item => h('article', {
            key: item.id, className: 'rounded border-l-4 p-2 space-y-1', style: { borderColor: item.color }
          }, h('strong', null, (item.important ? '★ ' : '') + item.title), h('p', null, localized(item.date)),
          item.details && h('p', null, item.details),
          Object.keys(item.assigned).length > 0 && h('p', null, Object.values(item.assigned).join(', ')),
          leader && label('Status', choices(key, status => form.save(() =>
            update(teamDoc(team, 'bmtime_events', item.id), { status })), stages, { disabled: form.busy }))))))));
  }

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
          h('div', { className: 'min-w-[38rem] overflow-hidden rounded-xl border', style: { background: '#fff', color: '#171717' } },
            h('header', { className: 'flex items-center justify-between px-3 py-2', style: { background: '#e5e5e5', fontWeight: 900, fontSize: 'clamp(1.4rem, 4vw, 2.75rem)' } },
              h('span', null, year),
              h('span', { style: { color: '#b91c1c', textTransform: 'uppercase' } }, first.toLocaleDateString('pt-BR', { month: 'long' })),
              h('span', { 'aria-hidden': true }, year)),
            h('div', { className: 'grid grid-cols-7' },
            ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'].map((day, index) =>
              h('strong', { key: day, className: 'text-center py-1 uppercase text-xs',
                style: { background: index === 0 ? '#b91c1c' : '#171717', color: 'white' } }, day)),
            Array.from({ length: first.getDay() }, (_, index) => h('div', { key: 'empty-' + index, className: 'border' })),
            Array.from({ length: days }, (_, index) => {
              const date = month + '-' + String(index + 1).padStart(2, '0');
              const daily = events.filter(item => item.date === date);
              const important = daily.find(item => item.important);
              const numberStyle = { color: (first.getDay() + index) % 7 === 0 ? '#b91c1c' : '#171717',
                fontSize: 'clamp(1.6rem, 5vw, 3.2rem)', lineHeight: 1, fontWeight: 900 };
              return h('section', { key: date, className: 'min-h-20 border p-1 space-y-1 text-center',
                style: important ? { boxShadow: 'inset 0 3px ' + important.color } : undefined },
                leader ? h('button', { type: 'button', style: numberStyle, 'aria-label': 'Adicionar evento em ' + date,
                  onClick: () => start(date) }, index + 1) : h('span', { style: numberStyle }, index + 1),
                daily.map(item => h('details', { key: item.id, className: 'break-words rounded border-l-4 p-1 text-sm',
                  style: { borderColor: item.color } },
                  h('summary', null, (item.important ? '★ ' : '') + item.title),
                  h('p', null, types.find(([key]) => key === item.type)?.[1]),
                  item.details && h('p', null, item.details),
                  Object.values(item.assigned).length > 0 && h('p', null, Object.values(item.assigned).join(', ')),
                  leader && button('Editar', () => setDraft(item), form.busy))));
            }))))),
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
  return { Competition, PointTools, Calendar, WeeklyBoard, ProfileTotal };
}
