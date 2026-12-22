// Dates are calendar dates in Central time, rather than UTC timestamps.
export function churchToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(now);
  const value = type => parts.find(x => x.type === type).value;
  return `${value('year')}-${value('month')}-${value('day')}`;
}

export function validDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date + 'T12:00:00Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

export function validateHours(entry) {
  if (!validDate(entry.date)) return 'Choose a valid date.';
  const validTime = t => typeof t === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t);
  if (!validTime(entry.start) || !validTime(entry.end)) return 'Choose a starting and ending time.';
  if (entry.end <= entry.start) return 'The ending time must be after the starting time on the same day.';
  if (typeof entry.label !== 'string' || !entry.label.trim() || entry.label.trim().length > 100) return 'Enter a label of up to 100 characters.';
  return '';
}

export function sortHours(entries) {
  return (Array.isArray(entries) ? entries : [])
    .filter(e => e && typeof e.id === 'string' && !validateHours(e))
    .slice().sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
}

export function upcomingHours(entries, today = churchToday()) {
  return sortHours(entries).filter(entry => entry.date >= today);
}

export function formatDate(date) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
  }).format(new Date(date + 'T12:00:00Z'));
}

export function formatTime(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return `${hours % 12 || 12}:${String(minutes).padStart(2,'0')} ${hours < 12 ? 'AM' : 'PM'}`;
}

export function memberRole(member) {
  return member.role === 'owner' ? 'Super Administrator' : member.role === 'admin' ? 'Administrator' : 'Member';
}

export function filterMembers(members, search = '', status = 'all') {
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return members.filter(m => {
    const category = m.status || 'pending';
    if (status === 'all' && category === 'deleted') return false;
    if (status !== 'all' && category !== status) return false;
    const haystack = [m.name, m.firstName, m.lastName, m.email, m.contactEmail, m.phone, m.role, m.careRole, ...(Array.isArray(m.positions)?m.positions:[]),memberRole(m), category, m.status].map(s => String(s || '')).join(' ').toLowerCase();
    return words.every(word => haystack.includes(word));
  }).sort((a,b) => {
    // All approved administrators first; then members, alphabetically by surname.
    const rank = m => m.status === 'approved' && ['owner','admin'].includes(m.role) ? 0 : 1;
    const surname = m => {
      const names=String(m.lastName || m.name || m.email || '').trim().split(/\s+/);
      if(m.lastName && String(m.lastName).trim()) return String(m.lastName).trim();
      if(names.length>1 && /^(jr\.?|sr\.?|ii|iii|iv|v)$/i.test(names.at(-1))) names.pop();
      return names.at(-1) || '';
    };
    const compare = (a,b) => a.localeCompare(b, 'en-US', {sensitivity:'base'});
    return rank(a)-rank(b) || compare(surname(a),surname(b)) || compare(String(a.name || a.email || ''),String(b.name || b.email || ''));
  });
}

export function applyHoursChange(existing, change) {
  const entries=sortHours(existing);
  const {kind,entry}=change;
  const index=entries.findIndex(e=>e.id===entry.id);
  if(kind==='remove') return entries.filter(e=>e.id!==entry.id);
  const error=validateHours(entry);
  if(error) throw new Error(error);
  if(kind==='edit') {
    if(index<0) throw new Error('This event was removed by another administrator. Refresh and try again.');
    entries[index]={...entry};
  } else if(kind==='add') {
    if(index>=0) throw new Error('This event already exists.');
    if(entries.length>=500) throw new Error('Remove old special hours from Archives before adding more.');
    entries.push({...entry});
  } else throw new Error('Unknown schedule change.');
  return sortHours(entries);
}
