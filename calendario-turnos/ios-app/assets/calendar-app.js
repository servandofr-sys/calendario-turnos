(function (global) {
  'use strict';

  const STORAGE_KEY = 'circuitmine_calendario_turnos_v1';
  const MONTHS_ES = [
    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
  ];
  const MONTHS_SHORT_ES = [
    'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
    'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'
  ];
  const WEEKDAYS_MON = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const WEEKDAYS_SUN = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

  const PAINT_TOOLS = [
    { id: 'A-day',   label: 'A ☀', cls: 'A',        payload: { type: 'work', group: 'A', period: 'day' }, desc: 'Turno A Día (7a-7p)' },
    { id: 'A-night', label: 'A ☾', cls: 'A',        payload: { type: 'work', group: 'A', period: 'night' }, desc: 'Turno A Noche (7p-7a)' },
    { id: 'B-day',   label: 'B ☀', cls: 'B',        payload: { type: 'work', group: 'B', period: 'day' }, desc: 'Turno B Día (7a-7p)' },
    { id: 'B-night', label: 'B ☾', cls: 'B',        payload: { type: 'work', group: 'B', period: 'night' }, desc: 'Turno B Noche (7p-7a)' },
    { id: 'C-day',   label: 'C ☀', cls: 'C',        payload: { type: 'work', group: 'C', period: 'day' }, desc: 'Turno C Día (7a-7p)' },
    { id: 'C-night', label: 'C ☾', cls: 'C',        payload: { type: 'work', group: 'C', period: 'night' }, desc: 'Turno C Noche (7p-7a)' },
    { id: 'rest',    label: 'DESC', cls: 'rest',    payload: { type: 'rest', group: null, period: null }, desc: 'Descanso' },
    { id: 'vac',     label: 'VAC',  cls: 'vacation',payload: { type: 'vacation', group: null, period: null }, desc: 'Vacaciones' },
    { id: 'perm',    label: 'PERM', cls: 'permit',  payload: { type: 'permit', group: null, period: null }, desc: 'Permiso' },
    { id: 'ext-a',   label: 'EXT',  cls: 'extra',   payload: { type: 'extra', group: 'A', period: 'day' }, desc: 'Tiempo Extra' },
    { id: 'clear',   label: '↺ Rutina', cls: '',    payload: null, desc: 'Volver a rutina automática' }
  ];

  const SEQ_CYCLE_OPTIONS = [
    { type: 'work', group: 'A', period: 'day', label: 'A ☀' },
    { type: 'work', group: 'A', period: 'night', label: 'A ☾' },
    { type: 'work', group: 'B', period: 'day', label: 'B ☀' },
    { type: 'work', group: 'B', period: 'night', label: 'B ☾' },
    { type: 'work', group: 'C', period: 'day', label: 'C ☀' },
    { type: 'work', group: 'C', period: 'night', label: 'C ☾' },
    { type: 'rest', group: null, period: null, label: 'DESC' }
  ];

  let state = null;
  let viewYear = new Date().getFullYear();
  let viewMonth = new Date().getMonth();
  let holidayYear = new Date().getFullYear();
  let activeTab = 'calendar';
  let quickPaintEnabled = false;
  let activePaintToolId = 'A-day';
  let editingDateKey = null;
  let draftRoutine = null;
  let deferredInstallPrompt = null;
  let toastTimer = null;

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getPlatform() {
    return document.body?.dataset?.platform || 'android';
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
          parsed.profiles.forEach((p) => {
            p.routine = ShiftEngine.sanitizeRoutine(p.routine);
            p.overrides = p.overrides || {};
            p.notes = p.notes || {};
          });
          parsed.settings = Object.assign(
            { weekStartsOn: 1, includeCommemorative: true, showScheduleHours: true },
            parsed.settings || {}
          );
          if (!parsed.profiles.some((p) => p.id === parsed.activeProfileId)) {
            parsed.activeProfileId = parsed.profiles[0].id;
          }
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Error cargando localStorage, usando estado inicial:', e);
    }
    return ShiftEngine.createInitialState();
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('No se pudo guardar en localStorage:', e);
    }
  }

  function getActiveProfile() {
    return state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0];
  }

  function showToast(msg) {
    const el = $('app-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.add('hidden');
    }, 2400);
  }

  function formatFullDateES(dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const days = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
    return `${days[dt.getUTCDay()]} ${d} de ${MONTHS_ES[m - 1]} de ${y}`;
  }

  function renderHeader() {
    const prof = getActiveProfile();
    const unitEl = $('header-unit-name');
    const subEl = $('header-sub-info');
    if (unitEl) unitEl.textContent = prof.unitName || 'Unidad de Trabajo';
    if (subEl) subEl.textContent = `${prof.workerName || prof.name} · ${ShiftEngine.formatRoutineSummary(prof.routine)}`;
  }

  function switchTab(tabName) {
    activeTab = tabName;
    document.querySelectorAll('.view-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.dataset.tab === tabName);
    });
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });

    if (tabName === 'calendar') {
      renderCalendarView();
    } else if (tabName === 'routine') {
      loadDraftFromProfile();
      renderRoutineView();
    } else if (tabName === 'holidays') {
      renderHolidaysView();
    } else if (tabName === 'share') {
      renderShareView();
    }
  }

  /* ==================== TAB 1: CALENDARIO ==================== */

  function renderProfileSelect() {
    const sel = $('cal-profile-select');
    if (!sel) return;
    sel.innerHTML = '';
    state.profiles.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.name;
      if (p.id === state.activeProfileId) opt.selected = true;
      sel.appendChild(opt);
    });
  }

  function renderQuickPaintBar() {
    const bar = $('quick-paint-bar');
    const btnToggle = $('btn-toggle-paint');
    if (!bar || !btnToggle) return;
    bar.classList.toggle('hidden', !quickPaintEnabled);
    btnToggle.classList.toggle('active', quickPaintEnabled);
    btnToggle.setAttribute('aria-pressed', quickPaintEnabled ? 'true' : 'false');

    const container = $('quick-paint-chips');
    if (!container) return;
    container.innerHTML = '';
    PAINT_TOOLS.forEach((tool) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'paint-chip' + (activePaintToolId === tool.id ? ' selected' : '');
      if (tool.cls) {
        btn.innerHTML = `<span class="shift-badge ${tool.cls}" style="padding:1px 6px;border-radius:4px;">${tool.label}</span>`;
      } else {
        btn.textContent = tool.label;
      }
      btn.title = tool.desc;
      btn.addEventListener('click', () => {
        activePaintToolId = tool.id;
        renderQuickPaintBar();
      });
      container.appendChild(btn);
    });
  }

  function getBadgeClass(st) {
    if (st.type === 'work') return st.group || 'A';
    if (st.type === 'rest') return 'rest';
    if (st.type === 'vacation') return 'vacation';
    if (st.type === 'permit') return 'permit';
    if (st.type === 'extra') return 'extra';
    return 'rest';
  }

  function getCellStateClass(st) {
    if (st.type === 'work') return `state-work-${st.group || 'A'}`;
    if (st.type === 'rest') return 'state-rest';
    if (st.type === 'vacation') return 'state-vacation';
    if (st.type === 'permit') return 'state-permit';
    if (st.type === 'extra') return 'state-extra';
    return 'state-rest';
  }

  function renderCalendarView() {
    renderHeader();
    renderProfileSelect();
    renderQuickPaintBar();

    const prof = getActiveProfile();
    const includeComm = !!state.settings.includeCommemorative;
    const weekStartsOn = Number(state.settings.weekStartsOn) === 0 ? 0 : 1;
    const showHours = !!state.settings.showScheduleHours;

    // Título mes/año & resumen rutina
    const titleEl = $('cal-month-title');
    if (titleEl) titleEl.textContent = `${MONTHS_ES[viewMonth]} ${viewYear}`;
    const pillEl = $('cal-routine-pill');
    if (pillEl) pillEl.textContent = ShiftEngine.formatRoutineSummary(prof.routine);

    // Estadísticas del mes
    const stats = ShiftEngine.computeMonthStats(viewYear, viewMonth, prof, includeComm);
    const totalWorked = stats.workDays + stats.extraDays;
    $('kpi-work').textContent = `${totalWorked}d · ${stats.totalHours}h`;
    $('kpi-daynight').textContent = `${stats.dayShifts}☀ / ${stats.nightShifts}☾`;
    $('kpi-rest').textContent = `${stats.restDays}d`;
    $('kpi-mx').textContent = stats.workedOfficialHolidays > 0
      ? `${stats.officialHolidays} (${stats.workedOfficialHolidays} lab.)`
      : `${stats.officialHolidays} ofic.`;

    // Cabecera de días de semana
    const weekdaysEl = $('cal-weekdays');
    const wkLabels = weekStartsOn === 1 ? WEEKDAYS_MON : WEEKDAYS_SUN;
    weekdaysEl.innerHTML = wkLabels.map((lbl) => {
      const isWk = lbl === 'Sáb' || lbl === 'Dom';
      return `<div class="cal-weekday${isWk ? ' weekend' : ''}">${lbl}</div>`;
    }).join('');

    // Grid de días (siempre 35 o 42 celdas)
    const firstUtc = new Date(Date.UTC(viewYear, viewMonth, 1));
    const firstDow = firstUtc.getUTCDay(); // 0=Dom..6=Sáb
    const leadingDays = weekStartsOn === 1 ? (firstDow + 6) % 7 : firstDow;
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    const totalCells = leadingDays + daysInMonth > 35 ? 42 : 35;

    const todayKey = ShiftEngine.getTodayKey();
    const startUtcDay = ShiftEngine.dateKeyToUtcDay(ShiftEngine.toDateKey(viewYear, viewMonth, 1)) - leadingDays;

    const gridEl = $('cal-grid');
    gridEl.innerHTML = '';

    const monthHolidays = [];

    for (let i = 0; i < totalCells; i++) {
      const cellDate = new Date((startUtcDay + i) * 86400000);
      const cy = cellDate.getUTCFullYear();
      const cm = cellDate.getUTCMonth();
      const cd = cellDate.getUTCDate();
      const dateKey = ShiftEngine.toDateKey(cy, cm, cd);
      const isOutside = cm !== viewMonth;
      const isToday = dateKey === todayKey;

      const st = ShiftEngine.getDayStatus(prof, dateKey);
      const hol = HolidaysMX.getHolidayForDate(dateKey, includeComm);

      if (!isOutside && hol) {
        monthHolidays.push({ hol, st, dateKey });
      }

      const cell = document.createElement('button');
      cell.type = 'button';
      const classes = ['cal-cell', getCellStateClass(st)];
      if (isOutside) classes.push('outside');
      if (isToday) classes.push('is-today');
      if (st.type === 'work' || st.type === 'extra') {
        classes.push(st.period === 'night' ? 'period-night' : 'period-day');
      }
      if (hol) {
        classes.push(hol.type === 'official' ? 'has-holiday-official' : 'has-holiday-commem');
      }
      cell.className = classes.join(' ');
      cell.dataset.date = dateKey;
      cell.setAttribute('aria-label', `${dateKey} ${ShiftEngine.formatShiftShort(st)}`);

      const markersHtml = [];
      if (hol) {
        markersHtml.push(
          `<span class="mx-tag${hol.type === 'commemorative' ? ' commem' : ''}" title="${escapeHtml(hol.name)}">${hol.type === 'official' ? 'MX' : '★'}</span>`
        );
      }
      if (st.isOverride) {
        markersHtml.push('<span class="dot-override" title="Editado manualmente"></span>');
      }
      if (st.note) {
        markersHtml.push('<span class="dot-note" title="Tiene nota"></span>');
      }

      const badgeText = ShiftEngine.formatShiftShort(st);
      const badgeCls = getBadgeClass(st);
      const compactHr = showHours ? ShiftEngine.formatScheduleCompact(st) : '';
      const hrCls = st.period === 'night' ? 'night' : 'day';

      cell.innerHTML = `
        <div class="cell-top">
          <span class="cell-day-num">${cd}</span>
          <span class="cell-markers">${markersHtml.join('')}</span>
        </div>
        <div class="cell-badge-wrap">
          <span class="shift-badge ${badgeCls}">${badgeText}</span>
          ${compactHr ? `<span class="cell-hours ${hrCls}">${compactHr}</span>` : ''}
        </div>
      `;

      cell.addEventListener('click', () => onDayClick(dateKey));
      gridEl.appendChild(cell);
    }

    // Festivos MX en este mes
    const holBox = $('month-holidays-list');
    if (holBox) {
      if (monthHolidays.length === 0) {
        holBox.innerHTML = `<div style="font-size:12px;color:var(--text-muted);">No hay días festivos registrados en ${MONTHS_ES[viewMonth]}.</div>`;
      } else {
        holBox.innerHTML = monthHolidays.map(({ hol, st, dateKey }) => {
          const badgeCls = getBadgeClass(st);
          const workedOfficial = hol.type === 'official' && (st.type === 'work' || st.type === 'extra');
          return `
            <div class="holiday-row" data-date="${dateKey}">
              <div class="holiday-row-left">
                <div class="holiday-name">${escapeHtml(hol.name)}</div>
                <div class="holiday-date">${formatFullDateES(dateKey)}${workedOfficial ? ' · ⚠️ Laboras en festivo oficial (pago triple LFT)' : ''}</div>
              </div>
              <div class="holiday-tags">
                <span class="tag-pill ${hol.type === 'official' ? 'official' : 'commem'}">${hol.type === 'official' ? 'OFICIAL' : 'CONMEM.'}</span>
                <span class="shift-badge ${badgeCls}" style="width:auto;padding:3px 7px;">${ShiftEngine.formatShiftShort(st)}</span>
              </div>
            </div>
          `;
        }).join('');

        holBox.querySelectorAll('.holiday-row').forEach((row) => {
          row.addEventListener('click', () => openDaySheet(row.dataset.date));
        });
      }
    }
  }

  function onDayClick(dateKey) {
    if (quickPaintEnabled) {
      const prof = getActiveProfile();
      const tool = PAINT_TOOLS.find((t) => t.id === activePaintToolId);
      if (!tool) return;
      if (!tool.payload) {
        delete prof.overrides[dateKey];
        showToast(`${dateKey}: restaurado a rutina`);
      } else {
        prof.overrides[dateKey] = Object.assign({}, tool.payload);
        showToast(`${dateKey}: ${tool.desc}`);
      }
      saveState();
      renderCalendarView();
    } else {
      openDaySheet(dateKey);
    }
  }

  /* ==================== SHEET EDITOR DE DÍA ==================== */

  function openDaySheet(dateKey) {
    editingDateKey = dateKey;
    const prof = getActiveProfile();
    const st = ShiftEngine.getDayStatus(prof, dateKey);
    const base = ShiftEngine.computeRoutineDay(prof.routine, dateKey);
    const hol = HolidaysMX.getHolidayForDate(dateKey, state.settings.includeCommemorative);

    $('sheet-day-title').textContent = formatFullDateES(dateKey);
    $('sheet-day-sub').textContent = st.isOverride
      ? `Editado manualmente · Rutina base: ${ShiftEngine.formatShiftShort(base)}`
      : `Según rutina automática (${ShiftEngine.formatRoutineSummary(prof.routine)})`;

    const holBox = $('sheet-day-holiday');
    if (hol) {
      holBox.classList.remove('hidden');
      holBox.classList.toggle('commem', hol.type === 'commemorative');
      const extraTriple = hol.type === 'official' && (st.type === 'work' || st.type === 'extra')
        ? '<div style="margin-top:4px;font-weight:700;">⚠️ Tienes turno asignado en festivo oficial (Art. 75 LFT: salario triple).</div>'
        : '';
      holBox.innerHTML = `<strong>🇲🇽 ${escapeHtml(hol.name)}</strong><div style="font-size:11px;margin-top:2px;">${escapeHtml(hol.legalNote)}</div>${extraTriple}`;
    } else {
      holBox.classList.add('hidden');
      holBox.innerHTML = '';
    }

    const optsContainer = $('sheet-shift-options');
    const options = [
      { id: 'A-day',   title: 'Turno A · Día ☀',   sub: '07:00 – 19:00', cls: 'A', payload: { type: 'work', group: 'A', period: 'day' } },
      { id: 'A-night', title: 'Turno A · Noche ☾', sub: '19:00 – 07:00', cls: 'A', payload: { type: 'work', group: 'A', period: 'night' } },
      { id: 'B-day',   title: 'Turno B · Día ☀',   sub: '07:00 – 19:00', cls: 'B', payload: { type: 'work', group: 'B', period: 'day' } },
      { id: 'B-night', title: 'Turno B · Noche ☾', sub: '19:00 – 07:00', cls: 'B', payload: { type: 'work', group: 'B', period: 'night' } },
      { id: 'C-day',   title: 'Turno C · Día ☀',   sub: '07:00 – 19:00', cls: 'C', payload: { type: 'work', group: 'C', period: 'day' } },
      { id: 'C-night', title: 'Turno C · Noche ☾', sub: '19:00 – 07:00', cls: 'C', payload: { type: 'work', group: 'C', period: 'night' } },
      { id: 'rest',    title: 'Descanso',          sub: 'Día libre',     cls: 'rest', payload: { type: 'rest', group: null, period: null } },
      { id: 'vac',     title: 'Vacaciones',        sub: 'Ausencia pagada', cls: 'vacation', payload: { type: 'vacation', group: null, period: null } },
      { id: 'perm',    title: 'Permiso / Falta',   sub: 'Permiso especial', cls: 'permit', payload: { type: 'permit', group: null, period: null } },
      { id: 'ext',     title: 'Tiempo Extra',      sub: 'Turno adicional 12h', cls: 'extra', payload: { type: 'extra', group: st.group || prof.routine.assignedGroup || 'A', period: st.period || 'day' } }
    ];

    optsContainer.innerHTML = '';
    options.forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSelected =
        st.type === opt.payload.type &&
        (opt.payload.group === null || st.group === opt.payload.group) &&
        (opt.payload.period === null || st.period === opt.payload.period);
      btn.className = `sheet-opt-btn${isSelected ? ' selected' : ''}`;
      btn.innerHTML = `
        <div>
          <div>${opt.title}</div>
          <div class="sheet-opt-sub">${opt.sub}</div>
        </div>
        <span class="shift-badge ${opt.cls}" style="width:auto;padding:3px 7px;">${ShiftEngine.formatShiftShort(opt.payload)}</span>
      `;
      btn.addEventListener('click', () => {
        prof.overrides[dateKey] = Object.assign({}, opt.payload);
        saveState();
        openDaySheet(dateKey);
        renderCalendarView();
        showToast(`Guardado: ${opt.title}`);
      });
      optsContainer.appendChild(btn);
    });

    $('sheet-day-note').value = (prof.notes && prof.notes[dateKey]) || '';
    $('btn-sheet-reset').disabled = !st.isOverride;
    $('day-sheet-backdrop').classList.remove('hidden');
  }

  function closeDaySheet() {
    $('day-sheet-backdrop').classList.add('hidden');
    editingDateKey = null;
  }

  /* ==================== TAB 2: RUTINA ==================== */

  function loadDraftFromProfile() {
    const prof = getActiveProfile();
    draftRoutine = JSON.parse(JSON.stringify(ShiftEngine.sanitizeRoutine(prof.routine)));
    $('inp-unit-name').value = prof.unitName || '';
    $('inp-worker-name').value = prof.workerName || '';
    $('inp-profile-name').value = prof.name || '';
  }

  function renderRoutineView() {
    if (!draftRoutine) loadDraftFromProfile();

    // Selector de perfiles
    const sel = $('routine-profile-select');
    if (sel) {
      sel.innerHTML = '';
      state.profiles.forEach((p) => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p.name;
        if (p.id === state.activeProfileId) opt.selected = true;
        sel.appendChild(opt);
      });
    }

    // Presets
    const presetsWrap = $('routine-presets');
    presetsWrap.innerHTML = '';
    Object.keys(ShiftEngine.PRESETS).forEach((key) => {
      const p = ShiftEngine.PRESETS[key];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `preset-chip${draftRoutine.preset === key ? ' active' : ''}`;
      btn.textContent = p.label;
      btn.title = p.desc;
      btn.addEventListener('click', () => {
        draftRoutine.preset = key;
        if (key !== 'custom') {
          draftRoutine.workDays = p.workDays;
          draftRoutine.restDays = p.restDays;
          draftRoutine.dayCountInCycle = Math.ceil(p.workDays / 2);
          draftRoutine.startOffset = 0;
        }
        renderRoutineView();
      });
      presetsWrap.appendChild(btn);
    });

    $('val-work-days').textContent = draftRoutine.workDays;
    $('val-rest-days').textContent = draftRoutine.restDays;
    $('inp-start-date').value = draftRoutine.startDate;

    // Offset select (Día del ciclo en la fecha de inicio)
    const cycleLen = draftRoutine.periodMode === 'custom_sequence'
      ? Math.max(1, draftRoutine.customSequence.length)
      : Math.max(1, draftRoutine.workDays + draftRoutine.restDays);
    const offsetSel = $('sel-start-offset');
    offsetSel.innerHTML = '';
    for (let i = 0; i < cycleLen; i++) {
      const opt = document.createElement('option');
      opt.value = String(i);
      if (draftRoutine.periodMode === 'custom_sequence') {
        const step = draftRoutine.customSequence[i];
        opt.textContent = `Día ${i + 1} (${ShiftEngine.formatShiftShort(step)})`;
      } else {
        opt.textContent = i < draftRoutine.workDays
          ? `Día ${i + 1} del ciclo (Trabajo)`
          : `Día ${i + 1} del ciclo (Descanso)`;
      }
      if (draftRoutine.startOffset === i) opt.selected = true;
      offsetSel.appendChild(opt);
    }

    // Turno A / B / C buttons
    document.querySelectorAll('[data-group-btn]').forEach((btn) => {
      const g = btn.dataset.groupBtn;
      btn.classList.toggle('active', draftRoutine.assignedGroup === g);
    });
    $('sel-group-mode').value = draftRoutine.groupMode;
    $('sel-period-mode').value = draftRoutine.periodMode;

    // Sub-controles dependientes de periodMode
    $('row-split-days').classList.toggle('hidden', draftRoutine.periodMode !== 'split_cycle');
    $('val-split-day-count').textContent = draftRoutine.dayCountInCycle;
    $('row-alt-start').classList.toggle('hidden', draftRoutine.periodMode !== 'alternate_cycle');
    $('sel-start-period').value = draftRoutine.startPeriod;

    const customBox = $('custom-seq-editor');
    customBox.classList.toggle('hidden', draftRoutine.periodMode !== 'custom_sequence');
    if (draftRoutine.periodMode === 'custom_sequence') {
      renderCustomSequenceEditor();
    }

    renderCyclePreview();
  }

  function renderCustomSequenceEditor() {
    const grid = $('custom-seq-grid');
    grid.innerHTML = '';
    draftRoutine.customSequence.forEach((step, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'seq-slot-btn';
      const cls = getBadgeClass(step);
      btn.innerHTML = `
        <span class="preview-day-idx">Día ${idx + 1}</span>
        <span class="shift-badge ${cls}">${ShiftEngine.formatShiftShort(step)}</span>
      `;
      btn.addEventListener('click', () => {
        const curIdx = SEQ_CYCLE_OPTIONS.findIndex(
          (o) => o.type === step.type && o.group === step.group && o.period === step.period
        );
        const next = SEQ_CYCLE_OPTIONS[(curIdx + 1) % SEQ_CYCLE_OPTIONS.length];
        draftRoutine.customSequence[idx] = { type: next.type, group: next.group, period: next.period };
        renderRoutineView();
      });
      grid.appendChild(btn);
    });
  }

  function renderCyclePreview() {
    const strip = $('cycle-preview-strip');
    strip.innerHTML = '';
    const startUtc = ShiftEngine.dateKeyToUtcDay(draftRoutine.startDate);
    const total = Math.max(14, (draftRoutine.workDays + draftRoutine.restDays) * 2);
    const count = Math.min(28, total);

    for (let i = 0; i < count; i++) {
      const dt = new Date((startUtc + i) * 86400000);
      const key = ShiftEngine.toDateKey(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
      const st = ShiftEngine.computeRoutineDay(draftRoutine, key);
      const cls = getBadgeClass(st);
      const card = document.createElement('div');
      card.className = 'preview-day';
      card.innerHTML = `
        <span class="preview-day-idx">${dt.getUTCDate()}/${MONTHS_SHORT_ES[dt.getUTCMonth()]}</span>
        <span class="shift-badge ${cls}">${ShiftEngine.formatShiftShort(st)}</span>
      `;
      strip.appendChild(card);
    }
  }

  function applyDraftToProfile() {
    const prof = getActiveProfile();
    prof.unitName = $('inp-unit-name').value.trim() || 'Unidad de Trabajo';
    prof.workerName = $('inp-worker-name').value.trim() || 'Operador';
    prof.name = $('inp-profile-name').value.trim() || prof.name;
    prof.routine = ShiftEngine.sanitizeRoutine(draftRoutine);

    if ($('chk-clear-overrides').checked) {
      prof.overrides = {};
      $('chk-clear-overrides').checked = false;
    }

    saveState();
    renderHeader();
    showToast('Rutina guardada y aplicada al calendario');
    switchTab('calendar');
  }

  /* ==================== TAB 3: FESTIVOS MX ==================== */

  function renderHolidaysView() {
    $('hol-year-title').textContent = String(holidayYear);
    $('chk-hol-commem').checked = !!state.settings.includeCommemorative;

    const prof = getActiveProfile();
    const { list } = HolidaysMX.getHolidaysForYear(holidayYear, state.settings.includeCommemorative);
    const container = $('holidays-full-list');

    container.innerHTML = list.map((hol) => {
      const st = ShiftEngine.getDayStatus(prof, hol.date);
      const cls = getBadgeClass(st);
      const workedOfficial = hol.type === 'official' && (st.type === 'work' || st.type === 'extra');
      return `
        <div class="holiday-row" data-date="${hol.date}">
          <div class="holiday-row-left">
            <div class="holiday-name">${escapeHtml(hol.name)}</div>
            <div class="holiday-date">${formatFullDateES(hol.date)}</div>
            <div style="font-size:10.5px;color:var(--text-muted);margin-top:2px;">${escapeHtml(hol.legalNote)}${workedOfficial ? ' · <strong style="color:#fca5a5;">Laboras este día</strong>' : ''}</div>
          </div>
          <div class="holiday-tags">
            <span class="tag-pill ${hol.type === 'official' ? 'official' : 'commem'}">${hol.type === 'official' ? 'OFICIAL LFT' : 'CONMEM.'}</span>
            <span class="shift-badge ${cls}" style="width:auto;padding:4px 8px;">${ShiftEngine.formatShiftShort(st)}</span>
          </div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('.holiday-row').forEach((row) => {
      row.addEventListener('click', () => {
        const [y, m] = row.dataset.date.split('-').map(Number);
        viewYear = y;
        viewMonth = m - 1;
        switchTab('calendar');
      });
    });
  }

  /* ==================== TAB 4: COMPARTIR Y AJUSTES ==================== */

  function renderShareView() {
    $('chk-set-commem').checked = !!state.settings.includeCommemorative;
    $('chk-set-hours').checked = !!state.settings.showScheduleHours;
    $('sel-week-start').value = String(state.settings.weekStartsOn);

    const platform = getPlatform();
    const installBox = $('platform-install-guide');
    if (!installBox) return;

    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    if (isStandalone) {
      installBox.innerHTML = `<div style="font-size:12.5px;color:var(--shift-c-text);font-weight:700;">✅ Aplicación instalada en modo pantalla completa (${platform === 'ios' ? 'iOS' : 'Android'}). Funciona 100% sin internet.</div>`;
      return;
    }

    if (platform === 'ios') {
      installBox.innerHTML = `
        <div style="font-size:12.5px;line-height:1.5;">
          <p style="margin-bottom:6px;"><strong>Instalar en iPhone / iPad (iOS):</strong></p>
          <ol style="padding-left:18px;color:var(--text-muted);">
            <li>Abre esta app desde <strong>Safari</strong> (vía HTTPS o red local).</li>
            <li>Toca el botón <strong>Compartir</strong> (cuadro con flecha arriba <code>□↑</code>).</li>
            <li>Selecciona <strong>"Agregar a pantalla de inicio"</strong> y confirma <strong>Agregar</strong>.</li>
          </ol>
        </div>
      `;
    } else {
      const btnDisabled = deferredInstallPrompt ? '' : 'style="margin-top:8px;"';
      installBox.innerHTML = `
        <div style="font-size:12.5px;line-height:1.5;">
          <p style="margin-bottom:6px;"><strong>Instalar en Android:</strong></p>
          <p style="color:var(--text-muted);margin-bottom:8px;">En Chrome toca el menú <strong>⋮ → "Instalar aplicación"</strong> o "Agregar a pantalla principal". Si prefieres un archivo <code>.apk</code>, usa el flujo incluido en <code>native-apk/</code>.</p>
          ${deferredInstallPrompt ? `<button type="button" class="btn-full cyan" id="btn-trigger-pwa-install" ${btnDisabled}>📲 Instalar App en Android ahora</button>` : ''}
        </div>
      `;
      const btnInstall = $('btn-trigger-pwa-install');
      if (btnInstall && deferredInstallPrompt) {
        btnInstall.addEventListener('click', async () => {
          deferredInstallPrompt.prompt();
          await deferredInstallPrompt.userChoice;
          deferredInstallPrompt = null;
          renderShareView();
        });
      }
    }
  }

  function exportMonthPng() {
    const prof = getActiveProfile();
    const includeComm = !!state.settings.includeCommemorative;
    const weekStartsOn = Number(state.settings.weekStartsOn) === 0 ? 0 : 1;
    const stats = ShiftEngine.computeMonthStats(viewYear, viewMonth, prof, includeComm);

    const W = 1080;
    const H = 1480;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Fondo CIRCUITMINE
    ctx.fillStyle = '#1d232c';
    ctx.fillRect(0, 0, W, H);

    // Header
    const grad = ctx.createLinearGradient(0, 0, W, 160);
    grad.addColorStop(0, '#2d3644');
    grad.addColorStop(1, '#1d242e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, 165);
    ctx.fillStyle = '#d98a5f';
    ctx.fillRect(0, 162, W, 4);

    ctx.fillStyle = '#ebb693';
    ctx.font = 'bold 26px Segoe UI, sans-serif';
    ctx.fillText('CIRCUITMINE · CALENDARIO DE TURNOS', 44, 52);

    ctx.fillStyle = '#f1f5f9';
    ctx.font = 'bold 44px Segoe UI, sans-serif';
    ctx.fillText(`${MONTHS_ES[viewMonth].toUpperCase()} ${viewYear}`, 44, 108);

    ctx.fillStyle = '#a4b2c4';
    ctx.font = '600 22px Segoe UI, sans-serif';
    ctx.fillText(`${prof.unitName} · ${prof.workerName} · ${ShiftEngine.formatRoutineSummary(prof.routine)}`, 44, 142);

    // KPI bar
    const kpis = [
      { l: 'TRABAJADOS', v: `${stats.workDays + stats.extraDays} días (${stats.totalHours}h)`, c: '#7dd3fc' },
      { l: 'DÍA 7a–7p / NOCHE 7p–7a', v: `${stats.dayShifts} ☀  /  ${stats.nightShifts} ☾`, c: '#ebb693' },
      { l: 'DESCANSOS', v: `${stats.restDays} días`, c: '#86efac' },
      { l: 'FESTIVOS MX OFIC.', v: `${stats.officialHolidays} (${stats.workedOfficialHolidays} lab.)`, c: '#fca5a5' }
    ];
    const kpiW = (W - 88 - 36) / 4;
    kpis.forEach((k, idx) => {
      const kx = 44 + idx * (kpiW + 12);
      ctx.fillStyle = '#28303c';
      ctx.strokeStyle = '#434f61';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(kx, 188, kpiW, 84, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#a4b2c4';
      ctx.font = 'bold 14px Segoe UI, sans-serif';
      ctx.fillText(k.l, kx + 14, 214);
      ctx.fillStyle = k.c;
      ctx.font = 'bold 23px Segoe UI, sans-serif';
      ctx.fillText(k.v, kx + 14, 250);
    });

    // Días semana
    const wkLabels = weekStartsOn === 1 ? WEEKDAYS_MON : WEEKDAYS_SUN;
    const gridX = 44;
    const gridY = 300;
    const cellGap = 8;
    const cellW = (W - 88 - cellGap * 6) / 7;

    wkLabels.forEach((lbl, idx) => {
      const x = gridX + idx * (cellW + cellGap);
      ctx.fillStyle = idx >= 5 ? '#ebb693' : '#a4b2c4';
      ctx.font = 'bold 18px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(lbl.toUpperCase(), x + cellW / 2, gridY + 20);
    });
    ctx.textAlign = 'left';

    const firstDow = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
    const leadingDays = weekStartsOn === 1 ? (firstDow + 6) % 7 : firstDow;
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    const rows = leadingDays + daysInMonth > 35 ? 6 : 5;
    const cellH = rows === 6 ? 132 : 156;
    const startUtcDay = ShiftEngine.dateKeyToUtcDay(ShiftEngine.toDateKey(viewYear, viewMonth, 1)) - leadingDays;

    const badgeStyles = {
      A: { bg: 'rgba(46, 174, 230, 0.22)', border: '#2eaee6', text: '#7dd3fc' },
      B: { bg: 'rgba(217, 138, 95, 0.24)', border: '#d98a5f', text: '#f3c6a5' },
      C: { bg: 'rgba(34, 197, 94, 0.22)', border: '#22c55e', text: '#86efac' },
      rest: { bg: 'rgba(52, 63, 78, 0.7)', border: '#434f61', text: '#cbd5e1' },
      vacation: { bg: 'rgba(20, 184, 166, 0.22)', border: '#14b8a6', text: '#5eead4' },
      permit: { bg: 'rgba(234, 179, 8, 0.20)', border: '#eab308', text: '#fde047' },
      extra: { bg: 'rgba(168, 85, 247, 0.24)', border: '#a855f7', text: '#e9d5ff' }
    };

    const monthHols = [];
    for (let i = 0; i < rows * 7; i++) {
      const r = Math.floor(i / 7);
      const c = i % 7;
      const x = gridX + c * (cellW + cellGap);
      const y = gridY + 34 + r * (cellH + cellGap);
      const dt = new Date((startUtcDay + i) * 86400000);
      const cy = dt.getUTCFullYear();
      const cm = dt.getUTCMonth();
      const cd = dt.getUTCDate();
      const key = ShiftEngine.toDateKey(cy, cm, cd);
      const outside = cm !== viewMonth;
      const st = ShiftEngine.getDayStatus(prof, key);
      const hol = HolidaysMX.getHolidayForDate(key, includeComm);
      if (!outside && hol) monthHols.push({ hol, st, key });

      ctx.save();
      if (outside) ctx.globalAlpha = 0.35;
      ctx.fillStyle = '#171c24';
      ctx.strokeStyle = hol && hol.type === 'official' ? '#f87171' : '#434f61';
      ctx.lineWidth = hol && hol.type === 'official' ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.roundRect(x, y, cellW, cellH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f1f5f9';
      ctx.font = 'bold 22px Segoe UI, sans-serif';
      ctx.fillText(String(cd), x + 10, y + 28);

      if (hol) {
        ctx.fillStyle = hol.type === 'official' ? '#f87171' : '#fbbf24';
        ctx.font = 'bold 14px Segoe UI, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(hol.type === 'official' ? 'MX' : '★', x + cellW - 10, y + 26);
        ctx.textAlign = 'left';
      }

      const bKey = getBadgeClass(st);
      const bs = badgeStyles[bKey] || badgeStyles.rest;
      ctx.fillStyle = bs.bg;
      ctx.strokeStyle = bs.border;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(x + 8, y + 46, cellW - 16, 40, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = bs.text;
      ctx.font = 'bold 20px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(ShiftEngine.formatShiftShort(st), x + cellW / 2, y + 73);

      const hr = ShiftEngine.formatScheduleLabel(st);
      if (hr) {
        ctx.fillStyle = st.period === 'night' ? '#a5b4fc' : (st.period === 'day' ? '#fcd34d' : '#94a3b8');
        ctx.font = '600 14px Segoe UI, sans-serif';
        ctx.fillText(hr, x + cellW / 2, y + 108);
      }
      ctx.textAlign = 'left';
      ctx.restore();
    }

    // Leyenda y festivos abajo
    const footY = gridY + 34 + rows * (cellH + cellGap) + 18;
    ctx.fillStyle = '#28303c';
    ctx.strokeStyle = '#434f61';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(44, footY, W - 88, H - footY - 36, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ebb693';
    ctx.font = 'bold 19px Segoe UI, sans-serif';
    ctx.fillText('TURNO A (Cian) · TURNO B (Cobre) · TURNO C (Verde)  |  ☀ Día 07:00–19:00 · ☾ Noche 19:00–07:00', 64, footY + 34);

    ctx.fillStyle = '#f1f5f9';
    ctx.font = 'bold 18px Segoe UI, sans-serif';
    ctx.fillText('Días Festivos México en este mes:', 64, footY + 72);

    if (monthHols.length === 0) {
      ctx.fillStyle = '#a4b2c4';
      ctx.font = '17px Segoe UI, sans-serif';
      ctx.fillText('Sin días festivos en este mes.', 64, footY + 104);
    } else {
      monthHols.slice(0, 5).forEach(({ hol, st, key }, idx) => {
        ctx.fillStyle = hol.type === 'official' ? '#fca5a5' : '#fde68a';
        ctx.font = '600 17px Segoe UI, sans-serif';
        ctx.fillText(
          `• ${key}: ${hol.name} (${hol.type === 'official' ? 'Oficial LFT' : 'Conmemorativo'}) — ${ShiftEngine.formatShiftShort(st)}`,
          64,
          footY + 104 + idx * 28
        );
      });
    }

    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const fileName = `Turnos_${MONTHS_ES[viewMonth]}_${viewYear}_${getPlatform()}.png`;
      if (navigator.share && navigator.canShare) {
        const file = new File([blob], fileName, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({
              title: `Calendario de Turnos ${MONTHS_ES[viewMonth]} ${viewYear}`,
              text: `${prof.unitName} · ${ShiftEngine.formatRoutineSummary(prof.routine)}`,
              files: [file]
            });
            return;
          } catch (e) {
            if (e && e.name === 'AbortError') return;
          }
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Imagen PNG del mes descargada');
    }, 'image/png');
  }

  function exportJsonBackup() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Respaldo_CalendarioTurnos_${ShiftEngine.getTodayKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Respaldo JSON exportado');
  }

  function importJsonBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (!parsed || !Array.isArray(parsed.profiles) || parsed.profiles.length === 0) {
          showToast('Archivo JSON inválido');
          return;
        }
        parsed.profiles.forEach((p) => {
          p.routine = ShiftEngine.sanitizeRoutine(p.routine);
          p.overrides = p.overrides || {};
          p.notes = p.notes || {};
        });
        state = parsed;
        saveState();
        renderHeader();
        switchTab('calendar');
        showToast('Respaldo importado correctamente');
      } catch (e) {
        showToast('No se pudo leer el archivo JSON');
      }
    };
    reader.readAsText(file);
  }

  /* ==================== EVENTOS E INICIALIZACIÓN ==================== */

  function openMonthPicker() {
    const grid = $('picker-months-grid');
    $('picker-year-val').textContent = String(viewYear);
    grid.innerHTML = '';
    MONTHS_ES.forEach((m, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `picker-month-btn${idx === viewMonth ? ' active' : ''}`;
      btn.textContent = m;
      btn.addEventListener('click', () => {
        viewMonth = idx;
        $('month-picker-backdrop').classList.add('hidden');
        renderCalendarView();
      });
      grid.appendChild(btn);
    });
    $('month-picker-backdrop').classList.remove('hidden');
  }

  function bindEvents() {
    // Bottom Navigation
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Month Nav
    $('btn-prev-month').addEventListener('click', () => {
      viewMonth--;
      if (viewMonth < 0) { viewMonth = 11; viewYear--; }
      renderCalendarView();
    });
    $('btn-next-month').addEventListener('click', () => {
      viewMonth++;
      if (viewMonth > 11) { viewMonth = 0; viewYear++; }
      renderCalendarView();
    });
    $('btn-today').addEventListener('click', () => {
      const now = new Date();
      viewYear = now.getFullYear();
      viewMonth = now.getMonth();
      renderCalendarView();
    });
    $('cal-month-title').addEventListener('click', openMonthPicker);

    // Picker year
    $('btn-picker-prev-yr').addEventListener('click', () => {
      viewYear--;
      $('picker-year-val').textContent = String(viewYear);
    });
    $('btn-picker-next-yr').addEventListener('click', () => {
      viewYear++;
      $('picker-year-val').textContent = String(viewYear);
    });
    $('btn-picker-close').addEventListener('click', () => $('month-picker-backdrop').classList.add('hidden'));
    $('month-picker-backdrop').addEventListener('click', (e) => {
      if (e.target === $('month-picker-backdrop')) $('month-picker-backdrop').classList.add('hidden');
    });

    // Quick Paint
    $('btn-toggle-paint').addEventListener('click', () => {
      quickPaintEnabled = !quickPaintEnabled;
      renderQuickPaintBar();
    });
    $('btn-close-paint').addEventListener('click', () => {
      quickPaintEnabled = false;
      renderQuickPaintBar();
    });

    // Profile switches
    $('cal-profile-select').addEventListener('change', (e) => {
      state.activeProfileId = e.target.value;
      saveState();
      renderCalendarView();
    });

    // Sheet Day Editor
    $('btn-sheet-close').addEventListener('click', closeDaySheet);
    $('day-sheet-backdrop').addEventListener('click', (e) => {
      if (e.target === $('day-sheet-backdrop')) closeDaySheet();
    });
    $('btn-sheet-save-note').addEventListener('click', () => {
      if (!editingDateKey) return;
      const prof = getActiveProfile();
      const val = $('sheet-day-note').value.trim();
      if (val) prof.notes[editingDateKey] = val;
      else delete prof.notes[editingDateKey];
      saveState();
      renderCalendarView();
      closeDaySheet();
      showToast('Nota guardada');
    });
    $('btn-sheet-reset').addEventListener('click', () => {
      if (!editingDateKey) return;
      const prof = getActiveProfile();
      delete prof.overrides[editingDateKey];
      saveState();
      openDaySheet(editingDateKey);
      renderCalendarView();
      showToast('Restaurado a rutina automática');
    });

    // Tab 2: Rutina
    $('routine-profile-select').addEventListener('change', (e) => {
      state.activeProfileId = e.target.value;
      saveState();
      loadDraftFromProfile();
      renderRoutineView();
    });
    $('btn-new-profile').addEventListener('click', () => {
      if (state.profiles.length >= 8) {
        showToast('Máximo 8 perfiles guardados');
        return;
      }
      const num = state.profiles.length + 1;
      const id = 'profile-' + Date.now();
      const prof = ShiftEngine.createDefaultProfile(id, `Cuadrilla / Perfil ${num}`);
      state.profiles.push(prof);
      state.activeProfileId = id;
      saveState();
      loadDraftFromProfile();
      renderRoutineView();
      showToast('Nuevo perfil creado');
    });
    $('btn-del-profile').addEventListener('click', () => {
      if (state.profiles.length <= 1) {
        showToast('Debe existir al menos un perfil');
        return;
      }
      state.profiles = state.profiles.filter((p) => p.id !== state.activeProfileId);
      state.activeProfileId = state.profiles[0].id;
      saveState();
      loadDraftFromProfile();
      renderRoutineView();
      showToast('Perfil eliminado');
    });

    $('btn-work-minus').addEventListener('click', () => {
      draftRoutine.preset = 'custom';
      draftRoutine.workDays = Math.max(1, draftRoutine.workDays - 1);
      draftRoutine.dayCountInCycle = Math.min(draftRoutine.workDays, draftRoutine.dayCountInCycle);
      renderRoutineView();
    });
    $('btn-work-plus').addEventListener('click', () => {
      draftRoutine.preset = 'custom';
      draftRoutine.workDays = Math.min(31, draftRoutine.workDays + 1);
      renderRoutineView();
    });
    $('btn-rest-minus').addEventListener('click', () => {
      draftRoutine.preset = 'custom';
      draftRoutine.restDays = Math.max(0, draftRoutine.restDays - 1);
      renderRoutineView();
    });
    $('btn-rest-plus').addEventListener('click', () => {
      draftRoutine.preset = 'custom';
      draftRoutine.restDays = Math.min(31, draftRoutine.restDays + 1);
      renderRoutineView();
    });

    $('inp-start-date').addEventListener('change', (e) => {
      if (e.target.value) {
        draftRoutine.startDate = e.target.value;
        renderRoutineView();
      }
    });
    $('sel-start-offset').addEventListener('change', (e) => {
      draftRoutine.startOffset = Number(e.target.value) || 0;
      renderRoutineView();
    });

    document.querySelectorAll('[data-group-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draftRoutine.assignedGroup = btn.dataset.groupBtn;
        renderRoutineView();
      });
    });
    $('sel-group-mode').addEventListener('change', (e) => {
      draftRoutine.groupMode = e.target.value;
      renderRoutineView();
    });
    $('sel-period-mode').addEventListener('change', (e) => {
      const nextMode = e.target.value;
      draftRoutine.periodMode = nextMode;
      if (nextMode === 'custom_sequence' && (!draftRoutine.customSequence || draftRoutine.customSequence.length === 0)) {
        draftRoutine.customSequence = ShiftEngine.buildDefaultCustomSequence(
          draftRoutine.workDays,
          draftRoutine.restDays,
          draftRoutine.assignedGroup,
          'split_cycle'
        );
      }
      renderRoutineView();
    });
    $('btn-split-minus').addEventListener('click', () => {
      draftRoutine.dayCountInCycle = Math.max(0, draftRoutine.dayCountInCycle - 1);
      renderRoutineView();
    });
    $('btn-split-plus').addEventListener('click', () => {
      draftRoutine.dayCountInCycle = Math.min(draftRoutine.workDays, draftRoutine.dayCountInCycle + 1);
      renderRoutineView();
    });
    $('sel-start-period').addEventListener('change', (e) => {
      draftRoutine.startPeriod = e.target.value;
      renderRoutineView();
    });
    $('btn-seq-add').addEventListener('click', () => {
      if (draftRoutine.customSequence.length >= 31) return;
      draftRoutine.customSequence.push({ type: 'rest', group: null, period: null });
      renderRoutineView();
    });
    $('btn-seq-remove').addEventListener('click', () => {
      if (draftRoutine.customSequence.length <= 1) return;
      draftRoutine.customSequence.pop();
      renderRoutineView();
    });
    $('btn-seq-rebuild').addEventListener('click', () => {
      draftRoutine.customSequence = ShiftEngine.buildDefaultCustomSequence(
        draftRoutine.workDays,
        draftRoutine.restDays,
        draftRoutine.assignedGroup,
        'split_cycle'
      );
      renderRoutineView();
    });

    $('btn-save-routine').addEventListener('click', applyDraftToProfile);

    // Tab 3: Festivos
    $('btn-hol-prev-yr').addEventListener('click', () => { holidayYear--; renderHolidaysView(); });
    $('btn-hol-next-yr').addEventListener('click', () => { holidayYear++; renderHolidaysView(); });
    $('chk-hol-commem').addEventListener('change', (e) => {
      state.settings.includeCommemorative = e.target.checked;
      saveState();
      renderHolidaysView();
    });

    // Tab 4: Compartir & Ajustes
    $('btn-export-png').addEventListener('click', exportMonthPng);
    $('btn-header-share')?.addEventListener('click', exportMonthPng);
    $('btn-print-pdf').addEventListener('click', () => window.print());
    $('btn-export-json').addEventListener('click', exportJsonBackup);
    $('btn-import-json').addEventListener('click', () => $('file-import-json').click());
    $('file-import-json').addEventListener('change', (e) => {
      importJsonBackup(e.target.files[0]);
      e.target.value = '';
    });

    $('chk-set-commem').addEventListener('change', (e) => {
      state.settings.includeCommemorative = e.target.checked;
      saveState();
      renderCalendarView();
    });
    $('chk-set-hours').addEventListener('change', (e) => {
      state.settings.showScheduleHours = e.target.checked;
      saveState();
      renderCalendarView();
    });
    $('sel-week-start').addEventListener('change', (e) => {
      state.settings.weekStartsOn = Number(e.target.value);
      saveState();
      renderCalendarView();
    });

    // PWA Install events
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      const banner = $('android-install-banner');
      if (banner) banner.classList.remove('hidden');
      if (activeTab === 'share') renderShareView();
    });

    $('btn-banner-install-android')?.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      $('android-install-banner')?.classList.add('hidden');
    });

    $('btn-dismiss-ios-banner')?.addEventListener('click', () => {
      $('ios-install-banner')?.classList.add('hidden');
      try { sessionStorage.setItem('cm_ios_banner_dismissed', '1'); } catch (e) {}
    });
  }

  function initInstallBanner() {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    if (isStandalone) return;
    if (getPlatform() === 'ios') {
      const dismissed = sessionStorage.getItem('cm_ios_banner_dismissed') === '1';
      if (!dismissed) {
        $('ios-install-banner')?.classList.remove('hidden');
      }
    }
  }

  function initServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
      return;
    }
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('Service Worker no registrado:', err);
    });
  }

  function init() {
    state = loadState();
    bindEvents();
    initInstallBanner();
    initServiceWorker();
    renderCalendarView();
  }

  global.CalendarApp = {
    init,
    switchTab,
    getState: () => state
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
