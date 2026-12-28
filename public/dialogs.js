import { $, icon, escape, request, notify, date, thumbnail, badge, branches, categories, statuses, types, options } from './ui.js';

const dialog = $('#dialog');
const close = () => dialog.close();
dialog.addEventListener('click', event => {
  if (dialog.querySelector('[aria-busy="true"]')) return;
  if (event.target === dialog || event.target.closest('[data-close]')) close();
});
dialog.addEventListener('cancel', event => {
  if (dialog.querySelector('[aria-busy="true"]')) event.preventDefault();
});

function show(title, content) {
  $('#toast').hidden = true;
  dialog.innerHTML = `<div class="sheet">
    <header><h2 id="dialog-title">${title}</h2>
      <button type="button" class="quiet" data-close aria-label="Close">${icon('close')}</button>
    </header>
    ${content}</div>`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

export async function details(id) {
  show('Equipment details', '<p class="loading" role="status">Loading details…</p>');
  const loading = dialog.querySelector('.loading');
  try {
    const [item, records] = await Promise.all([
      request('equipment/' + id), request('maintenance?equipmentId=' + id)
    ]);
    if (!dialog.open || !loading.isConnected) return;
    show('Equipment details', `
      <div class="detail-body">
        <div class="detail-item">${thumbnail(item)}
          <div><h3>${escape(item.name)}</h3><span>${escape(item.assetTag)}</span></div>
        </div>
        <dl>
          <div><dt>Status</dt><dd>${badge(item.status)}</dd></div>
          <div><dt>Service branch</dt><dd>${escape(item.branch)}</dd></div>
          <div><dt>Category</dt><dd>${escape(item.category)}</dd></div>
          <div><dt>Location</dt><dd>${escape(item.location)}</dd></div>
          <div><dt>Last service</dt><dd>${date(item.lastServiceDate)}</dd></div>
          <div><dt>Next service</dt><dd>${date(item.nextServiceDate)}</dd></div>
        </dl>
        <h3>Maintenance history</h3>
        <div class="history">${records.map(record => `
          <article><strong>${escape(record.type)}</strong><time>${date(record.serviceDate)}</time>
            <p>${escape(record.notes)}</p>
          </article>`).join('') || '<p>No maintenance recorded yet.</p>'}</div>
      </div>
      <div class="sheet-actions">
        <button class="button" id="log">${icon('wrench')}Log maintenance</button>
        <button class="button primary" id="edit">${icon('edit')}Edit equipment</button>
      </div>`);
    $('#log').onclick = () => maintenanceForm([item]);
    $('#edit').onclick = () => equipmentForm(item);
    $('#dialog [data-close]').focus();
  } catch (error) {
    if (dialog.open && loading.isConnected) loading.textContent = error.message;
  }
}

function formDialog(title, fields, action, save, { danger = false, created = false } = {}) {
  show(title, `
    <form>
      <div class="fields">${fields}<div id="form-error" class="error wide" role="alert" hidden></div></div>
      <div class="sheet-actions">
        <button type="button" class="button" data-close>Cancel</button>
        <button class="button ${danger ? 'danger' : 'primary'}" type="submit">${action}</button>
      </div>
    </form>`);
  const form = $('#dialog form');
  const submit = form.querySelector('[type=submit]');
  form.onsubmit = async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    const errorBox = $('#form-error');
    errorBox.hidden = true;
    form.setAttribute('aria-busy', 'true');
    dialog.querySelectorAll('button').forEach(button => { button.disabled = true; });
    submit.textContent = danger ? 'Deleting…' : 'Saving…';
    try {
      const message = await save(data);
      close();
      notify(message);
      document.dispatchEvent(new CustomEvent('saved', { detail: { created } }));
    } catch (error) {
      errorBox.textContent = error.message;
      errorBox.hidden = false;
      form.removeAttribute('aria-busy');
      dialog.querySelectorAll('button').forEach(button => { button.disabled = false; });
      submit.textContent = action;
    }
  };
  if (!danger) form.elements[0].focus();
  return form;
}

export function equipmentForm(item) {
  const title = item ? 'Edit equipment' : 'Add equipment';
  const form = formDialog(title, `
    <label class="wide">Equipment name<input name="name" required maxlength="100" placeholder="e.g. Comet Utility Vehicle"></label>
    <label>Asset tag<input name="assetTag" required maxlength="30" placeholder="e.g. EQ-2001"></label>
    <label>Category<select name="category" required><option value="">Select category</option>${options(categories)}</select></label>
    <label>Service branch<select name="branch" required><option value="">Select branch</option>${options(branches)}</select></label>
    <label>Location<input name="location" required maxlength="100" placeholder="e.g. Depot Beta"></label>
    <label>Status<select name="status">${options(statuses)}</select></label>
    <label>Next service (optional)<input name="nextServiceDate" type="date"></label>`,
  item ? 'Save changes' : title, async data => {
    if (!data.nextServiceDate) data.nextServiceDate = null;
    if (item) {
      const changes = Object.fromEntries(Object.entries(data).filter(([key, value]) => item[key] !== value));
      if (!Object.keys(changes).length) return 'No changes made';
      await request('equipment/' + item.id, 'PATCH', changes);
      return 'Equipment updated';
    }
    await request('equipment', 'POST', data);
    return 'Equipment added';
  }, { created: !item });
  if (item) {
    for (const field of form.elements) {
      if (field.name) field.value = item[field.name] ?? '';
    }
  }
}

export function deleteEquipment(item) {
  formDialog('Delete equipment?', `
    <p class="wide">This will permanently delete <strong>${escape(item.name)} (${escape(item.assetTag)})</strong>
    and all its maintenance records. This action cannot be undone.</p>`,
  'Delete equipment', async () => {
    await request('equipment/' + item.id, 'DELETE');
    return 'Equipment deleted';
  }, { danger: true });
}

export function maintenanceForm(items, record) {
  const today = new Date().toLocaleDateString('sv-SE');
  const form = formDialog(record ? 'Edit maintenance' : 'Log maintenance', `
    <label class="wide">Equipment
      <select name="equipmentId" required ${record ? 'disabled' : ''}>
        <option value="">Select equipment</option>
        ${items.map(i => `<option value="${i.id}">${escape(i.assetTag)} · ${escape(i.name)}</option>`).join('')}
      </select>
    </label>
    <label>Service date<input name="serviceDate" type="date" required value="${today}" max="${today}"></label>
    <label>Type<select name="type">${options(types)}</select></label>
    <label class="wide">Work performed<textarea name="notes" rows="4" required maxlength="500" placeholder="Describe the completed work"></textarea></label>
    <small class="wide">To change the equipment status or next service date, edit the equipment separately.</small>`,
  record ? 'Save changes' : 'Log maintenance', async data => {
    if (record) {
      await request('maintenance/' + record.id, 'PATCH', data);
      return 'Maintenance updated';
    }
    data.equipmentId = Number(data.equipmentId);
    await request('maintenance', 'POST', data);
    return 'Maintenance logged';
  }, { created: !record });
  if (record) {
    for (const field of form.elements) {
      if (field.name) field.value = record[field.name];
    }
    form.elements.serviceDate.focus();
  } else if (items.length === 1) {
    form.elements.equipmentId.value = items[0].id;
  }
}

export function deleteMaintenance(record) {
  formDialog('Delete maintenance record?', `
    <p class="wide">Permanently remove the ${escape(record.type.toLowerCase())} record for
    <strong>${escape(record.equipmentName)}</strong> dated ${date(record.serviceDate)}?</p>`,
  'Delete record', async () => {
    await request('maintenance/' + record.id, 'DELETE');
    return 'Maintenance record deleted';
  }, { danger: true });
}
