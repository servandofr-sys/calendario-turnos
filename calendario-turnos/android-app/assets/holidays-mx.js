(function (global) {
  'use strict';

  const yearCache = new Map();

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatDateKey(year, monthIndex, day) {
    return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
  }

  /**
   * Returns the Nth occurrence (1-based) of targetWeekday (0=Sun..6=Sat) in monthIndex (0..11).
   */
  function nthWeekdayOfMonth(year, monthIndex, targetWeekday, nth) {
    const firstDow = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
    const diff = (targetWeekday - firstDow + 7) % 7;
    const day = 1 + diff + (nth - 1) * 7;
    return formatDateKey(year, monthIndex, day);
  }

  /**
   * Anonymous Gregorian algorithm for Easter Sunday (year >= 1583).
   */
  function getEasterSundayUTC(year) {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31); // 3=March, 4=April
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return Date.UTC(year, month - 1, day);
  }

  function utcMsToKey(ms) {
    const d = new Date(ms);
    return formatDateKey(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  }

  /**
   * Días de descanso obligatorio en México (Ley Federal del Trabajo, Art. 74).
   */
  function getOfficialHolidays(year) {
    const y = Number(year);
    const list = [
      {
        date: `${y}-01-01`,
        name: 'Año Nuevo',
        shortName: 'Año Nuevo',
        icon: '🎆',
        type: 'official',
        legalNote: 'LFT Art. 74 fracc. I — Descanso obligatorio (pago triple si se labora).'
      },
      {
        date: nthWeekdayOfMonth(y, 1, 1, 1), // 1er lunes de febrero
        name: 'Día de la Constitución Mexicana',
        shortName: 'Constitución',
        icon: '📜',
        type: 'official',
        legalNote: 'LFT Art. 74 fracc. II — 1er lunes de feb en conmemoración del 5 de feb.'
      },
      {
        date: nthWeekdayOfMonth(y, 2, 1, 3), // 3er lunes de marzo
        name: 'Natalicio de Benito Juárez',
        shortName: 'B. Juárez',
        icon: '⚖️',
        type: 'official',
        legalNote: 'LFT Art. 74 fracc. III — 3er lunes de mar en conmemoración del 21 de mar.'
      },
      {
        date: `${y}-05-01`,
        name: 'Día del Trabajo',
        shortName: 'Día Trabajo',
        icon: '🛠️',
        type: 'official',
        legalNote: 'LFT Art. 74 fracc. IV — Descanso obligatorio (pago triple si se labora).'
      },
      {
        date: `${y}-09-16`,
        name: 'Día de la Independencia',
        shortName: 'Independencia',
        icon: '🔔',
        type: 'official',
        legalNote: 'LFT Art. 74 fracc. V — Descanso obligatorio (pago triple si se labora).'
      }
    ];

    // Transmisión del Poder Ejecutivo Federal: 1 de octubre cada 6 años a partir de 2024
    if (y >= 2024 && (y - 2024) % 6 === 0) {
      list.push({
        date: `${y}-10-01`,
        name: 'Transmisión del Poder Ejecutivo Federal',
        shortName: 'Cambio Poder',
        icon: '🏛️',
        type: 'official',
        legalNote: 'LFT Art. 74 fracc. VII — Cada 6 años el 1 de octubre.'
      });
    }

    list.push(
      {
        date: nthWeekdayOfMonth(y, 10, 1, 3), // 3er lunes de noviembre
        name: 'Día de la Revolución Mexicana',
        shortName: 'Revolución',
        icon: '🚂',
        type: 'official',
        legalNote: 'LFT Art. 74 fracc. VI — 3er lunes de nov en conmemoración del 20 de nov.'
      },
      {
        date: `${y}-12-25`,
        name: 'Navidad',
        shortName: 'Navidad',
        icon: '🎄',
        type: 'official',
        legalNote: 'LFT Art. 74 fracc. VIII — Descanso obligatorio (pago triple si se labora).'
      }
    );

    return list.sort((a, b) => a.date.localeCompare(b.date));
  }

  /**
   * Días festivos conmemorativos / tradición laboral frecuente en México.
   */
  function getCommemorativeHolidays(year) {
    const y = Number(year);
    const easterMs = getEasterSundayUTC(y);
    const DAY = 86400000;
    const list = [
      {
        date: utcMsToKey(easterMs - 3 * DAY),
        name: 'Jueves Santo',
        shortName: 'Jue. Santo',
        icon: '✝️',
        type: 'commemorative',
        legalNote: 'Día tradicional/conmemorativo (no obligatorio por LFT salvo contrato).'
      },
      {
        date: utcMsToKey(easterMs - 2 * DAY),
        name: 'Viernes Santo',
        shortName: 'Vie. Santo',
        icon: '✝️',
        type: 'commemorative',
        legalNote: 'Día tradicional/conmemorativo (no obligatorio por LFT salvo contrato).'
      },
      {
        date: `${y}-05-05`,
        name: 'Batalla de Puebla',
        shortName: '5 de Mayo',
        icon: '⚔️',
        type: 'commemorative',
        legalNote: 'Fecha cívica conmemorativa.'
      },
      {
        date: `${y}-05-10`,
        name: 'Día de las Madres',
        shortName: 'Día Madres',
        icon: '💐',
        type: 'commemorative',
        legalNote: 'Fecha conmemorativa tradicional en México.'
      },
      {
        date: `${y}-11-02`,
        name: 'Día de Muertos',
        shortName: 'Día Muertos',
        icon: '💀',
        type: 'commemorative',
        legalNote: 'Tradición nacional (no obligatorio por LFT salvo contrato).'
      },
      {
        date: `${y}-12-12`,
        name: 'Día de la Virgen de Guadalupe',
        shortName: '12 de Dic.',
        icon: '🌹',
        type: 'commemorative',
        legalNote: 'Fecha conmemorativa / bancaria.'
      }
    ];
    return list.sort((a, b) => a.date.localeCompare(b.date));
  }

  function getHolidaysForYear(year, includeCommemorative) {
    const y = Number(year);
    const key = `${y}:${includeCommemorative ? 1 : 0}`;
    if (yearCache.has(key)) {
      return yearCache.get(key);
    }
    const official = getOfficialHolidays(y);
    const combined = includeCommemorative
      ? official.concat(getCommemorativeHolidays(y)).sort((a, b) => a.date.localeCompare(b.date))
      : official;

    const map = Object.create(null);
    for (const item of combined) {
      if (!map[item.date]) {
        map[item.date] = item;
      }
    }
    const entry = { list: combined, map };
    yearCache.set(key, entry);
    return entry;
  }

  function getHolidayMap(year, includeCommemorative) {
    return getHolidaysForYear(year, includeCommemorative).map;
  }

  function getHolidayForDate(dateKey, includeCommemorative) {
    if (!dateKey || dateKey.length < 4) return null;
    const year = Number(dateKey.slice(0, 4));
    if (!Number.isFinite(year)) return null;
    const map = getHolidayMap(year, includeCommemorative);
    return map[dateKey] || null;
  }

  global.HolidaysMX = {
    getOfficialHolidays,
    getCommemorativeHolidays,
    getHolidaysForYear,
    getHolidayMap,
    getHolidayForDate
  };
})(window);
