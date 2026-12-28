import { $, icon, request, escape, thumbnail, date, badge, statuses, tones, types, branches, categories, options, notify } from './ui.js';
import { details, equipmentForm, deleteEquipment, maintenanceForm, deleteMaintenance } from './dialogs.js';

const pageSize = 8;
let equipment = [];
let records = [];
let recordsLoaded = false;
let maintenance = false;
let loaded = false;
let page = 1;
let sortKey = '';
let ascending = true;
let refreshId = 0;

const search = $('#query');
const compactSearch = matchMedia('(max-width: 490px)');
const status = $('#status');
const branch = $('#branch');
const category = $('#category');
const type = $('#type');
status.insertAdjacentHTML('beforeend', options(statuses));
branch.insertAdjacentHTML('beforeend', options(branches));
category.insertAdjacentHTML('beforeend', options(categories));
type.insertAdjacentHTML('beforeend', options(types));

function updateSearchLabel() {
  const label = maintenance ? 'Search records' : 'Search equipment';
  search.placeholder = compactSearch.matches ? 'Search…' : label + '…';
  search.setAttribute('aria-label', label);
}
compactSearch.addEventListener('change', updateSearchLabel);

function renderSummary() {
  const total = equipment.length;
  const branchCount = new Set(equipment.map(item => item.branch)).size;
  const label = branchCount === 1 ? 'branch' : 'branches';
  $('#summary').innerHTML = `
    <button class="metric total" data-filter="" aria-label="Show all equipment">
      <span class="metric-label"> <i>${icon('boxes')}</i>Total equipment</span>
      <span class="count">${loaded ? total : '—'}<small>${loaded ? branchCount + ' ' + label : ''}</small></span>
    </button>` + statuses.map((value, index) => {
    const count = equipment.filter(item => item.status === value).length;
    const percent = total ? count / total * 100 : 0;
    const active = status.value === value;
    return `<button class="metric ${tones[index]}" aria-pressed="${active}" data-filter="${value}">
      <span class="metric-label"><i>${icon(['check', 'wrench', 'off'][index])}</i>${value}</span>
      <span class="count">${loaded ? count : '—'}</span>
      <span class="ring">
        <svg viewBox="0 0 44 44" aria-hidden="true">
          <circle cx="22" cy="22" r="19" />
          <circle cx="22" cy="22" r="19" pathLength="100" opacity="${count ? 1 : 0}" stroke-dasharray="${percent} 100" />
        </svg>
        ${loaded ? Number(percent.toFixed(1)) + '%' : ''}
      </span>
    </button>`;
  }).join('');
}

const inventoryColumns = [
  ['name', 'Equipment'], ['branch', 'Branch'], ['location', 'Location'], ['status', 'Status'],
  ['lastServiceDate', 'Last service'], ['nextServiceDate', 'Next service']
];
const logColumns = [['equipmentName', 'Equipment'], ['serviceDate', 'Service date'], ['type', 'Type'], ['notes', 'Work performed']];

function renderHeader() {
  const columns = maintenance ? logColumns : inventoryColumns;
  $('thead').innerHTML = '<tr>' + columns.map(([key, label]) => {
    const active = key === sortKey;
    const sort = active ? (ascending ? 'ascending' : 'descending') : 'none';
    return `<th class="${key}" scope="col" aria-sort="${sort}"><button data-sort="${key}">
      ${label}${active ? icon('down') : icon('sort')}</button></th>`;
  }).join('') + '<th scope="col" class="row-actions">Actions</th></tr>';
}

function row(record) {
  const item = maintenance ? equipment.find(i => i.id === record.equipmentId) : record;
  const name = item?.name ?? record.equipmentName;
  const id = item?.id ?? record.equipmentId;
  const insignia = { Army: 'army', Navy: 'navy', 'Air Force': 'air' }[item?.branch];
  const cells = maintenance ? `
    <td class="serviceDate">${date(record.serviceDate)}</td>
    <td class="type">${escape(record.type)}</td>
    <td class="notes">${escape(record.notes)}</td>` : `
    <td class="branch"><span class="${insignia}">${icon(insignia)}${escape(item.branch)}</span></td>
    <td class="location"><span>${icon('pin')}${escape(item.location)}</span></td>
    <td class="status">${badge(item.status)}</td>
    <td class="lastServiceDate">${date(item.lastServiceDate)}</td>
    <td class="nextServiceDate">${date(item.nextServiceDate)}</td>`;
  const target = maintenance ? 'maintenance record' : 'equipment';
  const label = maintenance ? 'record for ' + name + ' on ' + date(record.serviceDate) : name;
  return `<tr data-id="${id}" data-record="${record.id}">
    <td class="name"><button class="item" title="View details">
      ${item ? thumbnail(item) : ''}
      <span>${escape(name)}<small>${escape(record.assetTag)}
        <span class="item-category">· ${escape(item?.category)}</span>
        <span class="item-branch">· ${escape(item?.branch)}</span></small></span>
    </button></td>${cells}
    <td class="row-actions">
      <button class="quiet edit" title="Edit ${target}" aria-label="Edit ${escape(label)}">${icon('edit')}</button>
      <button class="quiet delete" title="Delete ${target}" aria-label="Delete ${escape(label)}">${icon('trash')}</button>
    </td></tr>`;
}

function filteredRows() {
  const query = search.value.trim().toLowerCase();
  const rows = maintenance ? records : equipment;
  const matches = rows.filter(item => {
    const service = maintenance ? equipment.find(i => i.id === item.equipmentId)?.branch : item.branch;
    if (branch.value && service !== branch.value) return false;
    if (maintenance) {
      if (type.value && item.type !== type.value) return false;
    } else {
      if (category.value && item.category !== category.value) return false;
      if (status.value && item.status !== status.value) return false;
    }
    return [item.name, item.equipmentName, item.assetTag, service, item.category, item.location, item.type, item.notes]
      .some(value => value?.toLowerCase().includes(query));
  });
  if (sortKey) matches.sort((a, b) => {
    const result = (a[sortKey] ?? '').localeCompare(b[sortKey] ?? '');
    return ascending ? result : -result;
  });
  return matches;
}

function renderList() {
  renderHeader();
  const rows = filteredRows();
  const pages = Math.ceil(rows.length / pageSize);
  page = Math.min(page, pages || 1);
  const start = (page - 1) * pageSize;
  $('tbody').innerHTML = rows.slice(start, start + pageSize).map(row).join('');
  $('#paging').hidden = !rows.length;
  $('#empty').hidden = !!rows.length;
  if (!rows.length) {
    const filtered = search.value || branch.value || status.value || category.value || type.value;
    let message = maintenance ? 'No maintenance records yet.' : 'No equipment yet. Add equipment to get started.';
    if (filtered) message = 'No matches found. <button class="text-button" id="clear">Clear filters</button>';
    if (!loaded || (maintenance && !recordsLoaded)) message = $('#error').hidden ? 'Loading data…' : 'Data unavailable';
    $('#empty').innerHTML = message;
    return;
  }
  $('#range').textContent = `Showing ${start + 1}–${Math.min(start + pageSize, rows.length)} of ${rows.length}`;
  let buttons = `<button data-page="${page - 1}" aria-label="Previous page" ${page === 1 ? 'disabled' : ''}>${icon('left')}</button>`;
  for (let n = Math.max(1, page - 2); n <= Math.min(pages, page + 2); n++) {
    buttons += `<button data-page="${n}" ${page === n ? 'aria-current="page"' : ''}>${n}</button>`;
  }
  $('#pages').innerHTML = buttons + `<button data-page="${page + 1}" aria-label="Next page" ${page === pages ? 'disabled' : ''}>${icon('right')}</button>`;
}

function resetFilters() {
  search.value = branch.value = category.value = status.value = type.value = sortKey = '';
  page = 1;
}

function updateView() {
  maintenance = location.hash === '#maintenance';
  resetFilters();
  if ($('#dialog').open) $('#dialog').close();
  for (const link of document.querySelectorAll('nav a')) {
    link.setAttribute('aria-current', link.hash === (maintenance ? '#maintenance' : '#dashboard') ? 'page' : 'false');
  }
  document.title = (maintenance ? 'Maintenance log' : 'Equipment dashboard') + ' · Sentinel';
  $('h1').textContent = maintenance ? 'Maintenance log' : 'Equipment overview';
  $('#table-title').textContent = maintenance ? 'Service records' : 'Equipment inventory';
  $('#add span').textContent = maintenance ? 'Log maintenance' : 'Add equipment';
  updateSearchLabel();
  category.hidden = status.hidden = $('#summary').hidden = maintenance;
  type.hidden = !maintenance;
  $('table').classList.toggle('log', maintenance);
  renderSummary();
  renderList();
  refresh();
}

async function refresh(manual = false) {
  const id = ++refreshId;
  const connection = $('#connection');
  $('#refresh').disabled = true;
  $('main').setAttribute('aria-busy', 'true');
  try {
    const [items, log] = await Promise.all([
      request('equipment'), maintenance ? request('maintenance') : null
    ]);
    if (id !== refreshId) return;
    equipment = items;
    if (log) {
      records = log;
      recordsLoaded = true;
    }
    loaded = true;
    $('#updated').textContent = 'Last updated ' + new Date().toLocaleTimeString('en-GB');
    $('#error').hidden = true;
    connection.className = 'online';
    connection.textContent = 'API connected';
    if (manual) notify('Data refreshed');
  } catch (error) {
    if (id !== refreshId) return;
    connection.className = 'offline';
    connection.textContent = 'API offline';
    const stale = maintenance ? recordsLoaded : loaded;
    $('#error span').textContent = error.message + (stale ? ' Showing last known data.' : '');
    $('#error').hidden = false;
  } finally {
    if (id === refreshId) {
      $('#add').disabled = !$('#error').hidden || (maintenance && !equipment.length);
      $('#refresh').disabled = false;
      $('main').setAttribute('aria-busy', 'false');
      renderSummary();
      renderList();
    }
  }
}

$('#add').onclick = () => maintenance ? maintenanceForm(equipment) : equipmentForm();
$('#refresh').onclick = $('#error button').onclick = () => refresh(true);
$('#summary').onclick = event => {
  const card = event.target.closest('button');
  if (!card) return;
  const filter = status.value === card.dataset.filter ? '' : card.dataset.filter;
  resetFilters();
  status.value = filter;
  renderSummary();
  renderList();
};
$('.filters').oninput = () => {
  page = 1;
  renderSummary();
  renderList();
};
$('#empty').onclick = event => {
  if (event.target.id === 'clear') {
    resetFilters();
    renderList();
    renderSummary();
  }
};
$('thead').onclick = event => {
  const key = event.target.closest('[data-sort]')?.dataset.sort;
  if (!key) return;
  ascending = sortKey !== key || !ascending;
  sortKey = key;
  page = 1;
  renderList();
};
$('tbody').onclick = event => {
  const row = event.target.closest('tr');
  if (!row) return;
  const id = Number(row.dataset.id);
  const item = equipment.find(i => i.id === id);
  const record = maintenance && records.find(r => r.id === Number(row.dataset.record));
  if (event.target.closest('.edit')) return maintenance ? maintenanceForm(equipment, record) : equipmentForm(item);
  if (event.target.closest('.delete')) return maintenance ? deleteMaintenance(record) : deleteEquipment(item);
  if (id) details(id);
};
$('#pages').onclick = event => {
  const next = Number(event.target.closest('button')?.dataset.page);
  if (!next) return;
  page = next;
  renderList();
  if ($('.panel').getBoundingClientRect().top < 0) $('.panel').scrollIntoView();
};
document.addEventListener('saved', event => {
  if (event.detail?.created) resetFilters();
  refresh();
});
window.addEventListener('hashchange', updateView);
window.addEventListener('focus', () => {
  if (!$('#dialog').open) refresh();
});
updateView();
