(function (global) {
  'use strict';

  const MS_PER_DAY = 86400000;
  const GROUPS = ['A', 'B', 'C'];

  const PRESETS = {
    '5x2': { label: '5×2', workDays: 5, restDays: 2, desc: '5 días laborando × 2 descanso' },
    '4x3': { label: '4×3', workDays: 4, restDays: 3, desc: '4 días laborando × 3 descanso' },
    '4x2': { label: '4×2', workDays: 4, restDays: 2, desc: '4 días laborando × 2 descanso' },
    '7x7': { label: '7×7', workDays: 7, restDays: 7, desc: '7 días laborando × 7 descanso' },
    '14x7': { label: '14×7', workDays: 14, restDays: 7, desc: '14 días laborando × 7 descanso' },
    '14x14': { label: '14×14', workDays: 14, restDays: 14, desc: '14 días laborando × 14 descanso' },
    '10x4': { label: '10×4', workDays: 10, restDays: 4, desc: '10 días laborando × 4 descanso' },
    '6x1': { label: '6×1', workDays: 6, restDays: 1, desc: '6 días laborando × 1 descanso' },
    custom: { label: 'Personalizada', workDays: 4, restDays: 3, desc: 'Define los días manualmente' }
  };

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toDateKey(year, monthIndex, day) {
    return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
  }

  function getTodayKey() {
    const now = new Date();
    return toDateKey(now.getFullYear(), now.getMonth(), now.getDate());
  }

  /**
   * Convierte YYYY-MM-DD a número entero de días UTC (inmune a horario de verano).
   */
  function dateKeyToUtcDay(dateKey) {
    const parts = String(dateKey || '').split('-');
    if (parts.length !== 3) return 0;
    const y = Number(parts[0]);
    const m = Number(parts[1]) - 1;
    const d = Number(parts[2]);
    return Math.floor(Date.UTC(y, m, d) / MS_PER_DAY);
  }

  function posMod(n, mod) {
    return ((n % mod) + mod) % mod;
  }

  function buildDefaultCustomSequence(workDays, restDays, group, periodMode) {
    const seq = [];
    const w = Math.max(1, Number(workDays) || 4);
    const r = Math.max(0, Number(restDays) || 3);
    const g = GROUPS.includes(group) ? group : 'A';
    const half = Math.ceil(w / 2);
    for (let i = 0; i < w; i++) {
      let period = 'day';
      if (periodMode === 'night_only') period = 'night';
      else if (periodMode === 'split_cycle') period = i < half ? 'day' : 'night';
      seq.push({ type: 'work', group: g, period });
    }
    for (let i = 0; i < r; i++) {
      seq.push({ type: 'rest', group: null, period: null });
    }
    return seq;
  }

  function createDefaultRoutine(overrides) {
    const base = {
      preset: '4x3',
      workDays: 4,
      restDays: 3,
      startDate: getTodayKey(),
      startOffset: 0,
      groupMode: 'fixed', // 'fixed' | 'rotate_abc'
      assignedGroup: 'A', // 'A' | 'B' | 'C'
      periodMode: 'split_cycle', // 'day_only' | 'night_only' | 'alternate_cycle' | 'split_cycle' | 'custom_sequence'
      startPeriod: 'day', // usado en alternate_cycle
      dayCountInCycle: 2, // usado en split_cycle
      customSequence: buildDefaultCustomSequence(4, 3, 'A', 'split_cycle')
    };
    return Object.assign(base, overrides || {});
  }

  function createDefaultProfile(id, name, routineOverrides) {
    return {
      id: id || 'profile-1',
      name: name || 'Mi Rol Principal',
      unitName: 'Unidad de Trabajo',
      workerName: 'Operador / Técnico',
      routine: createDefaultRoutine(routineOverrides),
      overrides: {},
      notes: {}
    };
  }

  function createInitialState() {
    const today = getTodayKey();
    return {
      version: 1,
      activeProfileId: 'profile-a',
      profiles: [
        createDefaultProfile('profile-a', 'Mi Rol — Turno A (4×3)', {
          preset: '4x3',
          workDays: 4,
          restDays: 3,
          startDate: today,
          assignedGroup: 'A',
          periodMode: 'split_cycle',
          dayCountInCycle: 2
        }),
        createDefaultProfile('profile-b', 'Turno B (4×3)', {
          preset: '4x3',
          workDays: 4,
          restDays: 3,
          startDate: today,
          startOffset: 2,
          assignedGroup: 'B',
          periodMode: 'split_cycle',
          dayCountInCycle: 2
        }),
        createDefaultProfile('profile-c', 'Turno C (4×3)', {
          preset: '4x3',
          workDays: 4,
          restDays: 3,
          startDate: today,
          startOffset: 4,
          assignedGroup: 'C',
          periodMode: 'split_cycle',
          dayCountInCycle: 2
        })
      ],
      settings: {
        weekStartsOn: 1, // 1 = Lunes, 0 = Domingo
        includeCommemorative: true,
        showScheduleHours: true
      }
    };
  }

  function sanitizeRoutine(raw) {
    const r = createDefaultRoutine(raw || {});
    r.workDays = Math.min(31, Math.max(1, Math.round(Number(r.workDays) || 4)));
    r.restDays = Math.min(31, Math.max(0, Math.round(Number(r.restDays) || 0)));
    const cycleLen = r.workDays + r.restDays;
    r.startOffset = posMod(Math.round(Number(r.startOffset) || 0), Math.max(1, cycleLen));
    r.assignedGroup = GROUPS.includes(r.assignedGroup) ? r.assignedGroup : 'A';
    r.groupMode = r.groupMode === 'rotate_abc' ? 'rotate_abc' : 'fixed';
    const validModes = ['day_only', 'night_only', 'alternate_cycle', 'split_cycle', 'custom_sequence'];
    if (!validModes.includes(r.periodMode)) r.periodMode = 'split_cycle';
    r.startPeriod = r.startPeriod === 'night' ? 'night' : 'day';
    r.dayCountInCycle = Math.min(r.workDays, Math.max(0, Math.round(Number(r.dayCountInCycle ?? Math.ceil(r.workDays / 2)))));
    if (!Array.isArray(r.customSequence) || r.customSequence.length === 0) {
      r.customSequence = buildDefaultCustomSequence(r.workDays, r.restDays, r.assignedGroup, r.periodMode);
    }
    return r;
  }

  /**
   * Calcula el estado base de la rutina para una fecha YYYY-MM-DD (sin overrides).
   */
  function computeRoutineDay(routineInput, dateKey) {
    const r = sanitizeRoutine(routineInput);
    const startDay = dateKeyToUtcDay(r.startDate);
    const targetDay = dateKeyToUtcDay(dateKey);
    const diff = targetDay - startDay + r.startOffset;

    if (r.periodMode === 'custom_sequence' && r.customSequence.length > 0) {
      const seqLen = r.customSequence.length;
      const idx = posMod(diff, seqLen);
      const step = r.customSequence[idx] || { type: 'rest', group: null, period: null };
      const isWork = step.type === 'work' || step.type === 'extra';
      return {
        type: step.type || 'rest',
        group: isWork ? (GROUPS.includes(step.group) ? step.group : r.assignedGroup) : null,
        period: isWork ? (step.period === 'night' ? 'night' : 'day') : null,
        hours: isWork ? 12 : 0,
        source: 'routine',
        cycleDayIndex: idx,
        cycleLength: seqLen
      };
    }

    const cycleLen = r.workDays + r.restDays;
    if (cycleLen <= 0) {
      return { type: 'rest', group: null, period: null, hours: 0, source: 'routine', cycleDayIndex: 0, cycleLength: 1 };
    }

    const cycleIndex = Math.floor(diff / cycleLen);
    const dayInCycle = posMod(diff, cycleLen);

    if (dayInCycle >= r.workDays) {
      return {
        type: 'rest',
        group: null,
        period: null,
        hours: 0,
        source: 'routine',
        cycleDayIndex: dayInCycle,
        cycleLength: cycleLen
      };
    }

    // Día laboral
    let group = r.assignedGroup;
    if (r.groupMode === 'rotate_abc') {
      const startGrpIdx = GROUPS.indexOf(r.assignedGroup);
      group = GROUPS[posMod(startGrpIdx + cycleIndex, 3)];
    }

    let period = 'day';
    if (r.periodMode === 'day_only') {
      period = 'day';
    } else if (r.periodMode === 'night_only') {
      period = 'night';
    } else if (r.periodMode === 'alternate_cycle') {
      const flip = posMod(cycleIndex, 2) === 1;
      period = flip ? (r.startPeriod === 'day' ? 'night' : 'day') : r.startPeriod;
    } else if (r.periodMode === 'split_cycle') {
      period = dayInCycle < r.dayCountInCycle ? 'day' : 'night';
    }

    return {
      type: 'work',
      group,
      period,
      hours: 12,
      source: 'routine',
      cycleDayIndex: dayInCycle,
      cycleLength: cycleLen
    };
  }

  /**
   * Obtiene el estado final de un día combinando rutina + override manual + nota.
   */
  function getDayStatus(profile, dateKey) {
    const base = computeRoutineDay(profile.routine, dateKey);
    const ov = profile.overrides && profile.overrides[dateKey];
    const note = (profile.notes && profile.notes[dateKey]) || (ov && ov.note) || '';

    if (!ov) {
      return Object.assign({}, base, { note, isOverride: false });
    }

    const type = ov.type || base.type;
    const isWorked = type === 'work' || type === 'extra';
    return {
      type,
      group: isWorked ? (GROUPS.includes(ov.group) ? ov.group : (base.group || 'A')) : null,
      period: isWorked ? (ov.period === 'night' ? 'night' : 'day') : null,
      hours: isWorked ? 12 : 0,
      source: 'manual',
      isOverride: true,
      note,
      cycleDayIndex: base.cycleDayIndex,
      cycleLength: base.cycleLength
    };
  }

  function formatShiftShort(status) {
    if (!status) return '—';
    if (status.type === 'work') {
      return `${status.group || 'A'} ${status.period === 'night' ? '☾' : '☀'}`;
    }
    if (status.type === 'extra') {
      return `EXT ${status.group || ''}${status.period === 'night' ? '☾' : '☀'}`;
    }
    if (status.type === 'rest') return 'DESC';
    if (status.type === 'vacation') return 'VAC';
    if (status.type === 'permit') return 'PERM';
    return '—';
  }

  function formatScheduleLabel(status) {
    if (!status) return '';
    if (status.type === 'work' || status.type === 'extra') {
      return status.period === 'night' ? '19:00–07:00' : '07:00–19:00';
    }
    if (status.type === 'rest') return 'Descanso';
    if (status.type === 'vacation') return 'Vacaciones';
    if (status.type === 'permit') return 'Permiso';
    return '';
  }

  function formatScheduleCompact(status) {
    if (!status) return '';
    if (status.type === 'work' || status.type === 'extra') {
      return status.period === 'night' ? '7p–7a' : '7a–7p';
    }
    return '';
  }

  function formatRoutineSummary(routine) {
    const r = sanitizeRoutine(routine);
    const presetLabel = r.preset === 'custom' ? `${r.workDays}×${r.restDays}` : (PRESETS[r.preset]?.label || `${r.workDays}×${r.restDays}`);
    if (r.periodMode === 'custom_sequence') {
      return `Secuencia (${r.customSequence.length}d)`;
    }
    const grpText = r.groupMode === 'rotate_abc' ? 'Rotación A→B→C' : `Turno ${r.assignedGroup}`;
    const perMap = {
      day_only: '7a–7p',
      night_only: '7p–7a',
      alternate_cycle: 'Alterna 7a/7p',
      split_cycle: `${r.dayCountInCycle}☀ / ${Math.max(0, r.workDays - r.dayCountInCycle)}☾`
    };
    return `${presetLabel} · ${grpText} · ${perMap[r.periodMode] || ''}`;
  }

  function computeMonthStats(year, monthIndex, profile, includeCommemorative) {
    const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    const holidayMap = global.HolidaysMX
      ? global.HolidaysMX.getHolidayMap(year, includeCommemorative)
      : {};

    const stats = {
      daysInMonth,
      workDays: 0,
      extraDays: 0,
      totalHours: 0,
      dayShifts: 0,
      nightShifts: 0,
      groupA: 0,
      groupB: 0,
      groupC: 0,
      restDays: 0,
      vacations: 0,
      permits: 0,
      officialHolidays: 0,
      workedOfficialHolidays: 0,
      commemorativeHolidays: 0
    };

    for (let d = 1; d <= daysInMonth; d++) {
      const key = toDateKey(year, monthIndex, d);
      const st = getDayStatus(profile, key);
      const hol = holidayMap[key];

      if (hol) {
        if (hol.type === 'official') stats.officialHolidays++;
        else stats.commemorativeHolidays++;
      }

      if (st.type === 'work' || st.type === 'extra') {
        if (st.type === 'work') stats.workDays++;
        else stats.extraDays++;
        stats.totalHours += st.hours;
        if (st.period === 'night') stats.nightShifts++;
        else stats.dayShifts++;
        if (st.group === 'A') stats.groupA++;
        else if (st.group === 'B') stats.groupB++;
        else if (st.group === 'C') stats.groupC++;

        if (hol && hol.type === 'official') {
          stats.workedOfficialHolidays++;
        }
      } else if (st.type === 'rest') {
        stats.restDays++;
      } else if (st.type === 'vacation') {
        stats.vacations++;
      } else if (st.type === 'permit') {
        stats.permits++;
      }
    }

    return stats;
  }

  global.ShiftEngine = {
    GROUPS,
    PRESETS,
    toDateKey,
    getTodayKey,
    dateKeyToUtcDay,
    buildDefaultCustomSequence,
    createDefaultRoutine,
    createDefaultProfile,
    createInitialState,
    sanitizeRoutine,
    computeRoutineDay,
    getDayStatus,
    formatShiftShort,
    formatScheduleLabel,
    formatScheduleCompact,
    formatRoutineSummary,
    computeMonthStats
  };
})(window);
