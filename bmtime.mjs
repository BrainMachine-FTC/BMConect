const hoursModes = [['all', 'Geral'], ['ftc', 'FTC'], ['frc', 'FRC']];

export function matchesModality(filter, category) {
  return filter === 'all' || category === filter ||
    category === 'both' && (filter === 'ftc' || filter === 'frc');
}

export function calculateHours(entries, days, includes = () => true, dayLabel = day => day) {
  const data = days.map(day => ({ day: dayLabel(day.day), ms: 0 }));
  const totals = new Map();
  const sessions = [];
  const seen = new Set();

  for (const entry of entries ?? []) {
    if (!entry.leftAt || !includes(entry.uid)) continue;
    const key = entry.id ? entry.uid + '/' + entry.id : null;
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    const start = entry.enteredAt?.toMillis();
    const stop = entry.leftAt.toMillis();
    if (!Number.isFinite(start) || !Number.isFinite(stop) || stop <= start) continue;
    let worked = 0;
    days.forEach((day, i) => {
      const elapsed = Math.max(0, Math.min(stop, day.end) - Math.max(start, day.start));
      data[i].ms += elapsed;
      worked += elapsed;
    });
    if (!worked) continue;
    totals.set(entry.uid, (totals.get(entry.uid) ?? 0) + worked);
    sessions.push({ id: entry.id, uid: entry.uid, start, stop, worked,
      feedback: entry.feedback, extra: entry.kind === 'extra', emergency: entry.exitKind === 'emergency' });
  }
  return { data, totals, sessions };
}

export function createBMTime(api) {
  const { react, doc, collection, listen, write, update, remove, timestamp, serverTimestamp, createMissing, watchEntries, formatHours, formatDay, daysInRange, dayLabel, HoursChart } = api;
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
      const subscribe = target.type === "point-entries" ? (next, error) => watchEntries(target.team, target.uid, next, error) : (next, error) => listen(target, next, error);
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

  const competitionLabels = { ftc: 'FTC', frc: 'FRC', both: 'FTC e FRC', '': 'Sem modalidade' };
  const profileCategories = { FTC: 'ftc', FRC: 'frc', 'FTC e FRC': 'both' };
  function useCompetitions(team, profiles) {
    const roster = useLive(team, () => collection('teams', team, 'competition_roster'), rows);
    const saved = new Map((roster.value ?? []).map(item => [item.id, item.category]));
    const original = new Map((profiles ?? []).filter(profile => profile.account_uid)
      .map(profile => [profile.account_uid, profileCategories[profile.competition] ?? '']));
    return { roster, category: (uid, profile) => saved.get(uid) || original.get(uid) || profileCategories[profile?.competition] || '' };
  }

  function useHoursFilter(team, profiles, title = 'Modalidade') {
    const [filter, setFilter] = useState('all');
    const { roster, category } = useCompetitions(team, profiles);
    const ready = filter === 'all' || Boolean(roster.value);
    return {
      filter, ready,
      matches: (uid, profile) => ready && matchesModality(filter, category(uid, profile)),
      control: team && h('div', { className: 'space-y-1' },
        label(title, choices(filter, setFilter, hoursModes, { disabled: !roster.value })),
        alert(roster.error))
    };
  }

  function useAssignedFilter(team, profiles) {
    const { filter, matches, control } = useHoursFilter(team, profiles, 'Mostrar responsáveis');
    const matchesEvent = item => filter === 'all' ||
      Object.keys(item.assigned ?? {}).some(uid => matches(uid));
    const matchesTask = task => {
      if (filter === 'all') return true;
      const profile = task.assignee_id ? profiles?.find(person => person.id === task.assignee_id
        || person.account_uid === task.assignee_id) : profiles?.filter(person => person.name === task.assignee);
      if (Array.isArray(profile)) return profile.length === 1 && matches(profile[0].account_uid, profile[0]);
      return matches(profile?.account_uid ?? task.assignee_id, profile);
    };
    return { matchesEvent, matchesTask, control };
  }

  function TeamHours({ team, profiles, members }) {
    const entries = useLive(team + '/hours', () => ({ team, uid: null, type: 'point-entries' }), snapshot => snapshot);
    return h('div', { className: 'mt-6' },
      alert(entries.error),
      entries.value ? h(Summary, { team, entries: entries.value, members: members ?? [], profiles, dashboard: true }) :
        !entries.error && h('p', { role: 'status' }, 'Carregando horas trabalhadas…'));
  }

  function Competition({ uid, team, profiles }) {
    const ref = () => teamDoc(team, 'competition_roster', uid);
    const state = useLive(team && team + '/' + uid, ref, snapshot => snapshot.get('category') || '');
    const form = useSave();
    const original = profileCategories[profiles?.find(profile => profile.account_uid === uid)?.competition] ?? '';
    return h('div', { className: 'grid gap-2' },
      label('Modalidade', choices(state.value || original, value => form.save(() => write(ref(), { category: value })),
        competitionOptions, { disabled: state.value === undefined || form.busy })),
      alert(state.error || form.error));
  }
  function Summary({ team, entries, members, uid, name, profiles, dashboard = false }) {
    const now = new Date();
    const [from, setFrom] = useState(() => formatDay(new Date(now.getFullYear(), now.getMonth(), 1)));
    const [to, setTo] = useState(() => formatDay(now));
    const filter = useHoursFilter(team, profiles);
    const days = daysInRange(from, to);
    const {data, totals} = calculateHours(entries, days, filter.matches, dayLabel);
    const names = new Map((members ?? []).map(member => [member.uid, member.name]));
    for (const member of profiles ?? []) {
      if (member.account_uid && !names.has(member.account_uid)) names.set(member.account_uid, member.name);
    }
    if (uid && name) names.set(uid, name);
    const total = [...totals.values()].reduce((sum, hours) => sum + hours, 0);
    const ranking = [...totals].sort((a, b) => b[1] - a[1]);
    return h('section', { className: panel },
      h('h2', { className: 'font-bold' }, dashboard ? 'Horas trabalhadas' : 'Gráficos de ponto'),
      h('div', { className: 'grid gap-3 sm:grid-cols-3' },
        label('De', input('date', from, setFrom)),
        label('Até', input('date', to, setTo)), filter.control),
      !days.length ? h('p', { role: 'status' }, 'Escolha um período válido de até 366 dias.') :
        !filter.ready ? h('p', { role: 'status' }, 'As modalidades estão indisponíveis.') :
        entries == null ? h('p', { role: 'status' }, 'Aguardando os registros de ponto…') :
        !total ? h('p', { role: 'status' }, 'Sem horas encerradas neste período para a modalidade escolhida.') :
        h(react.Fragment, null,
          h('p', { className: 'text-xl font-bold', 'aria-label': 'Total do período' }, formatHours(total)),
          h(HoursChart, { data }),
          h('details', null, h('summary', { className: 'cursor-pointer font-semibold' }, 'Total por integrante'),
            h('ul', { className: 'divide-y divide-border text-sm' },
              ranking.map(([id, elapsed]) => h('li', { key: id, className: 'flex justify-between gap-3 py-2' },
                h('span', null, names.get(id) ?? 'Conta ' + id.slice(0, 8)),
                h('span', { className: 'whitespace-nowrap' }, formatHours(elapsed))))))));
  }

  function ProfileTotal({ team, uid }) {
    const entries = useLive(team + '/' + uid,
      () => ({ team, uid, type: "point-entries" }), snapshot => snapshot);
    const reset = useLive(team, () => teamDoc(team, 'settings', 'point-reset'),
      snapshot => snapshot.get('cutoff')?.toMillis() ?? 0);
    const sumHours = (cutoff = 0) => (entries.value ?? []).reduce((sum, entry) => sum + (entry.leftAt ?
      Math.max(0, entry.leftAt.toMillis() - Math.max(cutoff, entry.enteredAt.toMillis())) : 0), 0);
    return h('div', { className: panel }, h('h3', { className: 'font-bold' }, 'Horas trabalhadas'),
      h('p', { className: 'font-bold' }, entries.error || (entries.value ? formatHours(sumHours()) : 'Calculando…')),
      entries.value && reset.value > 0 && h('p', { className: 'text-sm text-muted-foreground' },
        'Desde o último reset · ' + formatHours(sumHours(reset.value))));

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
        setResult('Contador desde o último reset reiniciado.');
      });
    }
    return h('section', { className: panel },
      h('h2', { className: 'font-bold' }, 'Lançar ponto em lote'),
      h('form', { onSubmit: prepare, className: 'grid gap-3' },
        label('Pessoas', choices(mode, setMode, [['all', 'Todo mundo'], ['ftc', 'Só FTC'], ['frc', 'Só FRC'], ['custom', 'Selecionar pessoas']])),
        button('Selecionar todo mundo', () => { setMode('all'); setSelected(targets.map(([uid]) => uid)); }, form.busy || !rosterReady),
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
          h('p', null, resetConfirm === 1 ? 'Reiniciar o contador de horas da equipe? O total trabalhado será preservado.' :
            'Confirmação final. O contador desde o último reset vai zerar para todos. O total trabalhado vai continuar no perfil.'),
          button(resetConfirm === 1 ? 'Continuar para confirmar' : 'Confirmar reset definitivo',
            resetConfirm === 1 ? () => setResetConfirm(2) : resetTotal, reset.busy),
          button('Cancelar reset', () => setResetConfirm(0), reset.busy))));
  }

  function PointTools({ team, uid, name, leader, entries, entriesFailed, members, rosterReady, profiles }) {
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
      leader && h(Summary, { team, entries, members, uid, name, profiles }));
  }

  const types = [['atividade', 'Atividade'], ['torneio', 'Torneio'], ['apresentacao', 'Apresentação'], ['outro', 'Outro']];
  const defaultColors = { atividade: '#2563eb', torneio: '#7c3aed', apresentacao: '#db2777', outro: '#475569' };
  const stages = [['todo', 'A Fazer', '#dc2626'], ['doing', 'Em Andamento', '#ca8a04'], ['done', 'Concluído', '#16a34a']];
  function WeeklyBoard({ team, leader, matchesEvent }) {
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
    const events = (state.value ?? []).filter(item => item.date >= first && item.date <= last && matchesEvent(item))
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

  function Calendar({ team, leader, members, profiles, calendarOnly = false }) {
    const today = formatDay(new Date());
    const [month, setMonth] = useState(() => today.slice(0, 7));
    const [selected, setSelected] = useState(() => today);
    const [draft, setDraft] = useState(null);
    const state = useLive(team, () => collection('teams', team, 'bmtime_events'), rows);
    const form = useSave();
    const [year, number] = month.split('-').map(Number);
    const first = new Date(year, number - 1, 1);
    const days = new Date(year, number, 0).getDate();
    const { control, matchesEvent } = useAssignedFilter(team, profiles);
    const events = (state.value ?? []).filter(event => event.date.startsWith(month + '-') && matchesEvent(event));
    const change = (key, value) => setDraft(current => ({ ...current, [key]: value }));
    const start = date => setDraft({ date, title: '', details: '', type: 'atividade', color: defaultColors.atividade, important: false, assigned: {} });
    function showMonth(value) {
      if (!value) return;
      setMonth(value);
      setSelected(value === today.slice(0, 7) ? today : value + '-01');
    }
    const navigate = offset => showMonth(formatDay(new Date(year, number - 1 + offset, 1)).slice(0, 7));
    const selectedEvents = events.filter(item => item.date === selected)
      .sort((a, b) => Number(b.important) - Number(a.important) || a.title.localeCompare(b.title, 'pt-BR'));
    const weekdayNames = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
    const dayLabel = date => new Date(date + 'T12:00:00').toLocaleDateString('pt-BR',
      { weekday: 'long', day: 'numeric', month: 'long' });
    const themedButton = { background: 'var(--primary)', color: 'var(--primary-foreground)' };
    const ref = id => teamDoc(team, 'bmtime_events', id);
    function submit(event) {
      event.preventDefault();
      form.save(async () => {
        const { id, ...data } = draft;
        if (!data.title.trim()) throw new Error('Informe o título.');
        await write(id ? ref(id) : doc(collection('teams', team, 'bmtime_events')),
          { ...data, title: data.title.trim(), details: data.details.trim() });
        setMonth(data.date.slice(0, 7));
        setSelected(data.date);
        setDraft(null);
      });
    }
    return h(calendarOnly ? 'div' : 'main', { className: calendarOnly ? undefined : 'mx-auto max-w-6xl space-y-4' },
      !calendarOnly && h('h1', { className: 'text-2xl font-bold' }, 'BMTime'),
      h('section', { className: panel },
        h('header', { className: 'flex flex-wrap items-center justify-between gap-3' },
          h('h2', { className: 'text-xl font-bold capitalize', style: { color: 'var(--foreground)' } },
            first.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })),
          h('div', { className: 'flex flex-wrap items-center gap-2' },
            h('button', { type: 'button', className: field, onClick: () => navigate(-1), 'aria-label': 'Mês anterior' }, '‹'),
            button('Hoje', () => showMonth(today.slice(0, 7))),
            h('button', { type: 'button', className: field, onClick: () => navigate(1), 'aria-label': 'Próximo mês' }, '›'),
            input('month', month, showMonth, { 'aria-label': 'Ir para mês' }))),
        control, alert(state.error),
        h('div', { className: 'overflow-hidden rounded-xl border', style: {
          display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
          gap: 1, background: 'var(--border)', color: 'var(--foreground)'
        } },
          weekdayNames.map(day => h('div', { key: day, title: day, className: 'text-center py-2 text-xs font-bold',
            style: { background: 'var(--muted)', color: 'var(--muted-foreground)' } }, day.slice(0, 3))),
          Array.from({ length: Math.ceil((first.getDay() + days) / 7) * 7 }, (_, index) => {
            const number = index - first.getDay() + 1;
            if (number < 1 || number > days) {
              return h('div', { key: 'empty-' + index, 'aria-hidden': true, style: { background: 'var(--muted)' } });
            }
            const date = month + '-' + String(number).padStart(2, '0');
            const daily = events.filter(item => item.date === date);
            const isSelected = date === selected;
            return h(calendarOnly ? 'div' : 'button', { key: date, className: 'text-left p-1 sm:p-2',
              ...(!calendarOnly && { type: 'button', onClick: () => setSelected(date), 'aria-pressed': isSelected }),
              'aria-label': dayLabel(date) + ', ' + daily.length + ' evento(s)',
              'aria-current': date === today ? 'date' : undefined,
              style: { minWidth: 0, minHeight: 'clamp(3rem, 8vw, 6rem)', alignContent: 'start', display: 'grid', gap: 4,
                color: 'var(--foreground)', background: isSelected ? 'var(--accent)' : 'var(--card)',
                boxShadow: isSelected ? 'inset 0 0 0 2px var(--primary)' : undefined } },
              h('span', { className: 'inline-flex items-center justify-center rounded-full text-sm font-bold',
                style: { width: 24, height: 24, ...(date === today ? themedButton : {}) } }, number),
              daily.slice(0, 2).map(item => h('span', { key: item.id, className: 'truncate rounded text-xs',
                style: { borderInlineStart: '3px solid ' + item.color, background: 'var(--muted)', paddingInline: 3 } },
                (item.important ? '★ ' : '') + item.title)),
              daily.length > 2 && h('span', { className: 'text-xs', style: { color: 'var(--muted-foreground)' } },
                '+' + (daily.length - 2)));
          }))),
      !calendarOnly && h('section', { className: panel, 'aria-labelledby': 'bmtime-selected-day' },
        h('header', { className: 'flex flex-wrap items-center justify-between gap-2' },
          h('h2', { id: 'bmtime-selected-day', className: 'text-lg font-bold capitalize' }, dayLabel(selected)),
          leader && h('button', { type: 'button', className: field, style: themedButton,
            onClick: () => start(selected), disabled: form.busy }, 'Novo evento')),
        state.value && selectedEvents.length === 0 && h('p', { style: { color: 'var(--muted-foreground)' } }, 'Nenhum evento neste dia.'),
        !state.value && !state.error && h('p', null, 'Carregando agenda…'),
        selectedEvents.map(item => h('article', { key: item.id, className: 'rounded-lg border p-3 space-y-1',
          style: { borderInlineStart: '4px solid ' + item.color, background: 'var(--card)' } },
          h('div', { className: 'flex flex-wrap items-center justify-between gap-2' },
            h('h3', { className: 'font-bold' }, (item.important ? '★ ' : '') + item.title),
            leader && button('Editar', () => setDraft(item), form.busy)),
          h('p', { className: 'text-sm', style: { color: 'var(--muted-foreground)' } },
            types.find(([key]) => key === item.type)?.[1]),
          item.details && h('p', { className: 'whitespace-pre-wrap break-words' }, item.details),
          Object.keys(item.assigned).length > 0 && h('p', { className: 'text-sm' }, 'Responsáveis · ' + Object.values(item.assigned).join(', '))))),
      !calendarOnly && leader && draft && h('form', { onSubmit: submit, className: panel },
        h('h2', { className: 'font-bold' }, draft.id ? 'Editar evento' : 'Novo evento'),
        label('Título', input('text', draft.title, value => change('title', value), { required: true, maxLength: 120 })),
        label('Data', input('date', draft.date, value => change('date', value), { required: true })),
        label('Descrição', h('textarea', { className: field, value: draft.details, maxLength: 1500, onChange: e => change('details', e.target.value) })),
        label('Categoria', choices(draft.type, type => setDraft(current => ({ ...current, type, color: defaultColors[type] })), types)),
        label('Cor', input('color', draft.color, value => change('color', value))),
        label('Dia importante', h('input', { type: 'checkbox', checked: draft.important, onChange: e => change('important', e.target.checked) })),
        h('fieldset', { className: 'grid gap-2' }, h('legend', null, 'Integrantes responsáveis'),
          button('Selecionar todo mundo', () => change('assigned', { ...draft.assigned,
            ...Object.fromEntries(members.map(member => [member.uid, member.name])) }), form.busy || !members.length),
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
  function CompleteTraining({ members, courses, catalogError, saveChunk, refresh, teamStatus, statusError }) {
    const form = useSave();
    const [people, setPeople] = useState([]);
    const [items, setItems] = useState([]);
    const [result, setResult] = useState('');
    const [filter, setFilter] = useState('');
    const clean = text => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    const matching = courses?.filter(course => clean(course.title).includes(clean(filter))) ?? [];
    const selectedMembers = (members ?? []).filter(member => people.includes(member.uid));
    const selectedCourses = (courses ?? []).filter(course => items.includes(course.key));
    function picker(title, data, ids, set, idOf, titleOf, all = data) {
      return h('fieldset', { className: 'min-w-0 space-y-2' }, h('legend', { className: 'font-bold' }, title),
        button('Selecionar todos', () => set(all.map(idOf)), form.busy || !all.length),
        button('Limpar seleção', () => set([]), form.busy || !ids.length),
        h('div', { className: 'max-h-64 overflow-auto rounded border p-2 space-y-1' }, data.map(item => {
          const id = idOf(item);
          return h('label', { key: id, className: 'flex items-start gap-2' }, h('input', {
            type: 'checkbox', checked: ids.includes(id), disabled: form.busy, onChange: event =>
              set(current => event.target.checked ? [...current, id] : current.filter(other => other !== id))
          }), titleOf(item));
        })));
    }
    function courseLabel(item) {
      const count = teamStatus?.get(item.key) ?? 0;
      const done = !!members?.length && count === members.length;
      return h('span', { style: done ? { color: 'light-dark(#166534, #86efac)', fontWeight: 700 } : undefined },
        item.title, done && ' · ✓ Todos concluíram');
    }
    function submit(event) {
      event.preventDefault();
      if (!selectedMembers.length || !selectedCourses.length ||
          !window.confirm('Marcar ' + selectedCourses.length + ' treinamento(s) como concluído(s) para ' +
            selectedMembers.length + ' membro(s)?')) return;
      form.save(async () => {
        setResult('');
        const pairs = selectedMembers.flatMap(member => selectedCourses.map(course => ({ uid: member.uid, course })));
        let completed = 0, processed = 0;
        try {
          for (let index = 0; index < pairs.length; index += 6) {
            const chunk = pairs.slice(index, index + 6);
            completed += await saveChunk(chunk);
            processed += chunk.length;
            setResult(processed + ' de ' + pairs.length + ' conclusões verificadas.');
          }
          setResult(completed + ' nova(s) conclusão(ões). ' + (pairs.length - completed) + ' já estavam concluídas.');
        } catch (error) {
          setResult(processed + ' de ' + pairs.length + ' conclusões verificadas. Você pode repetir a seleção.');
          throw error;
        } finally {
          await refresh();
        }
      });
    }
    return h('details', { className: panel }, h('summary', { className: 'font-bold cursor-pointer' }, 'Concluir treinamentos em lote'),
      alert(catalogError || form.error || (statusError && 'Não foi possível calcular o progresso da equipe.')),
      (!members || !courses) && !catalogError && h('p', { role: 'status' }, 'Carregando membros e treinamentos…'),
      h('form', { onSubmit: submit, className: 'space-y-3' },
        h('div', { className: 'grid gap-4 md:grid-cols-2' },
          picker('Membros', members ?? [], people, setPeople, item => item.uid, item => item.name),
          h('div', { className: 'space-y-2' }, label('Buscar treinamento', input('search', filter, setFilter)),
            picker('Treinamentos', matching, items, setItems, item => item.key, courseLabel, courses ?? []))),
        h('p', { role: 'status' }, selectedMembers.length + ' membro(s) · ' + selectedCourses.length + ' treinamento(s)'),
        h('button', { className: field, disabled: form.busy || !selectedMembers.length || !selectedCourses.length },
          form.busy ? 'Registrando…' : 'Marcar como concluídos'),
        result && h('p', { role: 'status' }, result)));
  }

  return { Competition, PointTools, Calendar, WeeklyBoard, ProfileTotal, CompleteTraining, TeamHours, useAssignedFilter, useHoursFilter };
}
