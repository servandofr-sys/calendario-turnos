(function (global) {
  'use strict';

  const MS_PER_DAY = 86400000;
  const GROUPS = ['A', 'B', 'C'];

  const PRESETS = {
    '4x2': { label: '4×2', workDays: 4, restDays: 2, desc: '4 días laborando × 2 descanso' },
    '4x3': { label: '4×3', workDays: 4, restDays: 3, desc: '4 días laborando × 3 descanso' },
    '5x2': { label: '5×2', workDays: 5, restDays: 2, desc: '5 días laborando × 2 descanso' },
    '7x7': { label: '7×7', workDays: 7, restDays: 7, desc: '7 días laborando × 7 descanso' },
    '14x7': { label: '14×7', workDays: 14, restDays: 7, desc: '14 días laborando × 7 descanso' },
    custom: { label: 'Otro', workDays: 4, restDays: 2, desc: 'Define los días manualmente' }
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
    const r = Math.max(0, Number(restDays) || 2);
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

  const WEEKDAYS_FULL_ES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const WEEKDAYS_SHORT_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

  /**
   * Roles reales vigentes (Rol 4x2 alternando Día/Nocturno) para Grupos A, B y C.
   * Referencia: Domingo 13 de diciembre de 2026.
   */
  const OFFICIAL_GROUP_ROUTINES = {
    A: {
      preset: '4x2',
      workDays: 4,
      restDays: 2,
      startDate: '2026-12-15', // 13 y 14 dic descanso; 15-18 dic Día; 19-20 desc; 21-24 Noche; 25-26 desc
      startOffset: 0,
      groupMode: 'fixed',
      assignedGroup: 'A',
      periodMode: 'alternate_cycle',
      startPeriod: 'day'
    },
    B: {
      preset: '4x2',
      workDays: 4,
      restDays: 2,
      startDate: '2026-12-13', // 13-16 dic Noche; 17-18 desc; 19-22 Día; 23-24 desc
      startOffset: 0,
      groupMode: 'fixed',
      assignedGroup: 'B',
      periodMode: 'alternate_cycle',
      startPeriod: 'night'
    },
    C: {
      preset: '4x2',
      workDays: 4,
      restDays: 2,
      startDate: '2026-12-11', // 11-14 dic Día (13 dic = 3er día); 15-16 desc; 17-20 Noche; 21-22 desc
      startOffset: 0,
      groupMode: 'fixed',
      assignedGroup: 'C',
      periodMode: 'alternate_cycle',
      startPeriod: 'day'
    }
  };

  function getOfficialGroupRoutine(groupLetter) {
    const g = GROUPS.includes(groupLetter) ? groupLetter : 'A';
    return createDefaultRoutine(OFFICIAL_GROUP_ROUTINES[g]);
  }

  function utcDayToDateKey(utcDay) {
    const dt = new Date(utcDay * MS_PER_DAY);
    return toDateKey(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
  }

  function createDefaultRoutine(overrides) {
    const base = {
      preset: '4x2',
      workDays: 4,
      restDays: 2,
      startDate: '2026-12-15',
      startOffset: 0,
      groupMode: 'fixed',
      assignedGroup: 'A',
      periodMode: 'alternate_cycle',
      startPeriod: 'day',
      dayCountInCycle: 2,
      customSequence: buildDefaultCustomSequence(4, 2, 'A', 'alternate_cycle')
    };
    return Object.assign(base, overrides || {});
  }

  function createDefaultProfile(id, name, routineOverrides) {
    return {
      id: id || 'group-A',
      name: name || 'Grupo A',
      unitName: 'Mi Unidad de Trabajo',
      workerName: name || 'Grupo A',
      routine: createDefaultRoutine(routineOverrides),
      overrides: {},
      notes: {}
    };
  }

  function createInitialState() {
    return {
      version: 3,
      activeProfileId: 'group-A',
      profiles: [
        createDefaultProfile('group-A', 'Grupo A', OFFICIAL_GROUP_ROUTINES.A),
        createDefaultProfile('group-B', 'Grupo B', OFFICIAL_GROUP_ROUTINES.B),
        createDefaultProfile('group-C', 'Grupo C', OFFICIAL_GROUP_ROUTINES.C)
      ],
      settings: {
        weekStartsOn: 1, // 1 = Lunes, 0 = Domingo
        includeCommemorative: true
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
    if (!validModes.includes(r.periodMode)) r.periodMode = 'alternate_cycle';
    r.startPeriod = r.startPeriod === 'night' ? 'night' : 'day';
    r.dayCountInCycle = Math.min(r.workDays, Math.max(0, Math.round(Number(r.dayCountInCycle ?? Math.ceil(r.workDays / 2)))));
    if (!Array.isArray(r.customSequence) || r.customSequence.length === 0) {
      r.customSequence = buildDefaultCustomSequence(r.workDays, r.restDays, r.assignedGroup, r.periodMode);
    }
    return r;
  }

  /**
   * Calcula el estado base del rol para una fecha YYYY-MM-DD (sin overrides).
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
      group: isWorked ? (GROUPS.includes(ov.group) ? ov.group : (base.group || profile.routine.assignedGroup || 'A')) : null,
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
      return status.period === 'night' ? '☾ NOC' : '☀ DÍA';
    }
    if (status.type === 'extra') {
      return status.period === 'night' ? 'EXT ☾' : 'EXT ☀';
    }
    if (status.type === 'rest') return 'DESC';
    if (status.type === 'vacation') return 'VAC';
    if (status.type === 'permit') return 'PERM';
    return '—';
  }

  function formatScheduleLabel(status) {
    if (!status) return '';
    if (status.type === 'work' || status.type === 'extra') {
      return status.period === 'night' ? 'Turno Nocturno (7pm–7am)' : 'Turno de Día (7am–7pm)';
    }
    if (status.type === 'rest') return 'Descanso';
    if (status.type === 'vacation') return 'Vacaciones';
    if (status.type === 'permit') return 'Permiso';
    return '';
  }

  function formatRoutineSummary(routine) {
    const r = sanitizeRoutine(routine);
    const rolLabel = r.preset === 'custom' ? `${r.workDays}×${r.restDays}` : (PRESETS[r.preset]?.label || `${r.workDays}×${r.restDays}`);
    if (r.periodMode === 'custom_sequence') {
      return `Rol ${rolLabel} · Grupo ${r.assignedGroup} · Secuencia`;
    }
    const perMap = {
      day_only: 'Siempre Día',
      night_only: 'Siempre Nocturno',
      alternate_cycle: 'Alterna Día/Noc',
      split_cycle: `${r.dayCountInCycle}☀ / ${Math.max(0, r.workDays - r.dayCountInCycle)}☾`
    };
    return `Rol ${rolLabel} · Grupo ${r.assignedGroup} · ${perMap[r.periodMode] || ''}`;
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

  /**
   * Calcula progreso de días trabajados en el bloque de turno actual y el turno vigente/próximo.
   */
  function getCurrentShiftProgress(profile, refDateKey) {
    const key = refDateKey || getTodayKey();
    const refDay = dateKeyToUtcDay(key);
    const st = getDayStatus(profile, key);
    const isWorking = st.type === 'work' || st.type === 'extra';
    const fallbackTotal = sanitizeRoutine(profile.routine).workDays;

    if (isWorking) {
      let backCount = 0;
      for (let i = 1; i <= 31; i++) {
        const s = getDayStatus(profile, utcDayToDateKey(refDay - i));
        if (s.type === 'work' || s.type === 'extra') backCount++;
        else break;
      }
      let fwdCount = 0;
      for (let i = 1; i <= 31; i++) {
        const s = getDayStatus(profile, utcDayToDateKey(refDay + i));
        if (s.type === 'work' || s.type === 'extra') fwdCount++;
        else break;
      }
      return {
        isWorking: true,
        workedInCurrentBlock: backCount + 1,
        blockTotal: Math.max(1, backCount + 1 + fwdCount),
        currentPeriod: st.period === 'night' ? 'night' : 'day',
        nextPeriod: st.period === 'night' ? 'night' : 'day'
      };
    }

    let nextPeriod = null;
    for (let i = 1; i <= 31; i++) {
      const s = getDayStatus(profile, utcDayToDateKey(refDay + i));
      if (s.type === 'work' || s.type === 'extra') {
        nextPeriod = s.period === 'night' ? 'night' : 'day';
        break;
      }
    }

    return {
      isWorking: false,
      workedInCurrentBlock: 0,
      blockTotal: fallbackTotal,
      currentPeriod: null,
      nextPeriod
    };
  }

  /**
   * Devuelve los próximos `maxDays` días de descanso contiguos (saltando el bloque actual si hoy ya es descanso).
   */
  function getNextRestDays(profile, refDateKey, maxDays) {
    const limit = maxDays || 2;
    const key = refDateKey || getTodayKey();
    const refDay = dateKeyToUtcDay(key);
    let cursor = refDay;

    // Si hoy ya es descanso, avanzar hasta salir del descanso actual para mostrar el PRÓXIMO descanso
    if (getDayStatus(profile, key).type === 'rest') {
      for (let i = 0; i < 31; i++) {
        if (getDayStatus(profile, utcDayToDateKey(cursor)).type === 'rest') {
          cursor++;
        } else {
          break;
        }
      }
    }

    // Buscar el inicio del siguiente descanso
    let foundStart = -1;
    for (let i = 0; i < 45; i++) {
      const checkDay = cursor + i;
      if (getDayStatus(profile, utcDayToDateKey(checkDay)).type === 'rest') {
        foundStart = checkDay;
        break;
      }
    }

    if (foundStart === -1) return [];

    const out = [];
    for (let i = 0; i < limit; i++) {
      const d = foundStart + i;
      const dKey = utcDayToDateKey(d);
      if (getDayStatus(profile, dKey).type !== 'rest') break;
      const dt = new Date(d * MS_PER_DAY);
      const dow = dt.getUTCDay();
      out.push({
        dateKey: dKey,
        dayNum: dt.getUTCDate(),
        weekdayFull: WEEKDAYS_FULL_ES[dow],
        weekdayShort: WEEKDAYS_SHORT_ES[dow]
      });
    }
    return out;
  }

  global.ShiftEngine = {
    GROUPS,
    PRESETS,
    OFFICIAL_GROUP_ROUTINES,
    getOfficialGroupRoutine,
    toDateKey,
    getTodayKey,
    dateKeyToUtcDay,
    utcDayToDateKey,
    buildDefaultCustomSequence,
    createDefaultRoutine,
    createDefaultProfile,
    createInitialState,
    sanitizeRoutine,
    computeRoutineDay,
    getDayStatus,
    formatShiftShort,
    formatScheduleLabel,
    formatRoutineSummary,
    computeMonthStats,
    getCurrentShiftProgress,
    getNextRestDays
  };
})(window);
