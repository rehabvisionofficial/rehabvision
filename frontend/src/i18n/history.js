// =============================================================================
// history.js — text of the chart of one session's repetitions
// (components/RepChart.jsx, care/SessionResult.jsx), in all 8 app languages.
// Merged into the app strings by ui.js; `err` holds the server's messages
// (matched in errors.js). Every language must have every key (directory.test.js).
// =============================================================================

export const HISTORY = {
  en: {
    sumTarget: (deg) => `Target ${deg}°`,
    sumTime: 'Time',
    sumChartTitle: 'Every rep',
    sumChartLabel: (good, total, target) => `${good} of ${total} reps reached the ${target}° target`,
    sumRep: (n, deg) => `Rep ${n}: ${deg}°`,
    sumReached: 'Reached the target',
    sumShort: 'Short of the target',
    err: {
    },
  },

  fr: {
    sumTarget: (deg) => `Objectif ${deg}°`,
    sumTime: 'Durée',
    sumChartTitle: 'Chaque répétition',
    sumChartLabel: (good, total, target) => `${good} répétitions sur ${total} ont atteint l’objectif de ${target}°`,
    sumRep: (n, deg) => `Répétition ${n} : ${deg}°`,
    sumReached: 'Objectif atteint',
    sumShort: 'Objectif non atteint',
    err: {
    },
  },

  ar: {
    sumTarget: (deg) => `الهدف ${deg}°`,
    sumTime: 'المدة',
    sumChartTitle: 'كل تكرار',
    sumChartLabel: (good, total, target) => `${good} من ${total} تكرارات وصلت إلى هدف ${target}°`,
    sumRep: (n, deg) => `التكرار ${n}: ${deg}°`,
    sumReached: 'وصل إلى الهدف',
    sumShort: 'لم يصل إلى الهدف',
    err: {
    },
  },

  hyw: {
    sumTarget: (deg) => `Նպատակ ${deg}°`,
    sumTime: 'Տեւողութիւն',
    sumChartTitle: 'Իւրաքանչիւր կրկնութիւն',
    sumChartLabel: (good, total, target) => `${total} կրկնութիւններէն ${good}-ը հասաւ ${target}° նպատակին`,
    sumRep: (n, deg) => `Կրկնութիւն ${n}՝ ${deg}°`,
    sumReached: 'Հասաւ նպատակին',
    sumShort: 'Չհասաւ նպատակին',
    err: {
    },
  },

  es: {
    sumTarget: (deg) => `Objetivo ${deg}°`,
    sumTime: 'Tiempo',
    sumChartTitle: 'Cada repetición',
    sumChartLabel: (good, total, target) => `${good} de ${total} repeticiones alcanzaron el objetivo de ${target}°`,
    sumRep: (n, deg) => `Repetición ${n}: ${deg}°`,
    sumReached: 'Alcanzó el objetivo',
    sumShort: 'No alcanzó el objetivo',
    err: {
    },
  },

  de: {
    sumTarget: (deg) => `Ziel ${deg}°`,
    sumTime: 'Dauer',
    sumChartTitle: 'Jede Wiederholung',
    sumChartLabel: (good, total, target) => `${good} von ${total} Wiederholungen haben das Ziel von ${target}° erreicht`,
    sumRep: (n, deg) => `Wiederholung ${n}: ${deg}°`,
    sumReached: 'Ziel erreicht',
    sumShort: 'Ziel nicht erreicht',
    err: {
    },
  },

  it: {
    sumTarget: (deg) => `Obiettivo ${deg}°`,
    sumTime: 'Durata',
    sumChartTitle: 'Ogni ripetizione',
    sumChartLabel: (good, total, target) => `${good} ripetizioni su ${total} hanno raggiunto l’obiettivo di ${target}°`,
    sumRep: (n, deg) => `Ripetizione ${n}: ${deg}°`,
    sumReached: 'Obiettivo raggiunto',
    sumShort: 'Obiettivo non raggiunto',
    err: {
    },
  },

  tr: {
    sumTarget: (deg) => `Hedef ${deg}°`,
    sumTime: 'Süre',
    sumChartTitle: 'Her tekrar',
    sumChartLabel: (good, total, target) => `${total} tekrarın ${good} tanesi ${target}° hedefine ulaştı`,
    sumRep: (n, deg) => `Tekrar ${n}: ${deg}°`,
    sumReached: 'Hedefe ulaştı',
    sumShort: 'Hedefe ulaşmadı',
    err: {
    },
  },
}
