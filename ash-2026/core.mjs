// Keep integer database keys for existing comments and admin RPCs. The optional
// code carries the official nonnumeric abstract number, never an invented one.
export const isLateBreaking = entry => /^LBA-[1-9][0-9]*$/.test(entry.abstract_code || '');
export const abstractLabel = entry => isLateBreaking(entry) ? entry.abstract_code : '#'+entry.number;
export const priorityOf = entry => entry.priority || 0;
export const defaultSort = 'newest';

export function addedTime(entry) {
  const time = entry.created_at ? Date.parse(entry.created_at) : NaN;
  return Number.isFinite(time) ? time : null;
}

export function compareAbstracts(a, b) {
  const aLate = isLateBreaking(a), bLate = isLateBreaking(b);
  if (aLate !== bLate) return aLate ? 1 : -1;
  if (aLate) return Number(a.abstract_code.slice(4))-Number(b.abstract_code.slice(4)) || a.number-b.number;
  return a.number-b.number;
}

export function compareEntries(a, b, mode = defaultSort) {
  if (mode === 'priority') return priorityOf(b)-priorityOf(a) || compareAbstracts(a,b);
  if (mode === 'newest' || mode === 'oldest') {
    const aTime = addedTime(a), bTime = addedTime(b);
    // Missing dates always sort last, including ascending mode.
    if (aTime === null && bTime !== null) return 1;
    if (bTime === null && aTime !== null) return -1;
    if (aTime !== null && bTime !== null && aTime !== bTime) return mode === 'newest' ? bTime-aTime : aTime-bTime;
  }
  return compareAbstracts(a,b);
}

export function addedLabel(entry) {
  const time = addedTime(entry);
  return time === null ? '' : 'Hinzugefügt am '+new Intl.DateTimeFormat('de-DE', {
    timeZone:'Europe/Berlin', year:'numeric', month:'2-digit', day:'2-digit'
  }).format(time);
}
