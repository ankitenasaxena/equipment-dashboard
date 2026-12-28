export const $ = selector => document.querySelector(selector);
export const icon = name => `<svg aria-hidden="true"><use href="/icons.svg#${name}"/></svg>`;
export const statuses = ['Available', 'In maintenance', 'Out of service'];
export const types = ['Inspection', 'Preventive', 'Repair'];
export const branches = ['Army', 'Navy', 'Air Force'];
export const categories = ['Vehicles', 'Vessels', 'Aircraft', 'Communications', 'Power', 'Optics', 'Medical', 'Support'];
export const options = values => values.map(value => `<option>${value}</option>`).join('');
export const tones = ['green', 'amber', 'red'];

export function escape(value) {
  const el = document.createElement('span');
  el.textContent = value;
  return el.innerHTML.replaceAll('"', '&quot;');
}

export async function request(path, method = 'GET', data) {
  let response;
  try {
    response = await fetch('/api/' + path, {
      method,
      headers: data ? { 'Content-Type': 'application/json' } : {},
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(8000)
    });
  } catch {
    throw new Error('Cannot reach the dashboard server. Please check the connection.');
  }
  if (response.status === 204) return;
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'The request failed. Please try again.');
  return result;
}

const formatter = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
export function date(value) {
  return value ? formatter.format(new Date(value + 'T00:00:00')) : '—';
}

export function badge(status) {
  return `<span class="badge ${tones[statuses.indexOf(status)]}">${escape(status)}</span>`;
}

const illustrations = {
  Vehicles: 'utility', Communications: 'radio', Power: 'generator',
  Optics: 'optics', Medical: 'medical', Support: 'tent', Aircraft: 'aircraft', Vessels: 'vessel'
};

export function thumbnail(item) {
  let illustration = illustrations[item.category];
  if (item.category === 'Vehicles' && /truck/i.test(item.name)) illustration = 'truck';
  if (item.category === 'Aircraft' && /helicopter/i.test(item.name)) illustration = 'helicopter';
  if (item.category === 'Vessels' && /boat/i.test(item.name)) illustration = 'boat';
  if (item.category === 'Communications' && /satellite/i.test(item.name)) illustration = 'satellite';
  return `<img class="thumbnail" src="/equipment/${illustration}.svg" alt="">`;
}

let timer;
export function notify(message) {
  const toast = $('#toast');
  clearTimeout(timer);
  toast.innerHTML = icon('check') + escape(message);
  toast.hidden = false;
  timer = setTimeout(() => { toast.hidden = true; }, 3600);
}
