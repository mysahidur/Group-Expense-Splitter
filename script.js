(() => {
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const form = $('#expense-form');
  const nameInput = $('#name');
  const amountInput = $('#amount');
  const descInput = $('#desc');
  const entriesBody = $('#entries-body');
  const totalAmountEl = $('#total-amount');
  const summaryBody = $('#summary-body');
  const settlementList = $('#settlement-list');
  const settlementEmpty = $('#settlement-empty');
  const shareNote = $('#share-note');
  const clearAllBtn = $('#clear-all');
  const sampleBtn = $('#sample');
  const namesDatalist = $('#names');

  const LS_KEY = 'spendingSplit_entries_v1';

  /** @typedef {{id:string,name:string,amountCents:number,desc?:string}} Entry */
  /** @type {Entry[]} */
  let entries = [];

  function uuid() {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  function toCents(val) {
    if (typeof val === 'number') return Math.round(val * 100);
    const n = Number(String(val).replace(/[^0-9.\-]/g, ''));
    if (!isFinite(n)) return 0;
    return Math.round(n * 100);
  }

  function fmt(cents) {
    const s = (cents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return s;
  }

  function load() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) entries = JSON.parse(raw);
    } catch {}
  }

  function save() {
    localStorage.setItem(LS_KEY, JSON.stringify(entries));
  }

  function addEntry(name, amountCents, desc) {
    // allow zero to add participants who didn't spend anything
    if (!name || amountCents < 0) return;
    entries.push({ id: uuid(), name: name.trim(), amountCents, desc: desc?.trim() || '' });
    save();
    render();
  }

  function deleteEntry(id) {
    entries = entries.filter(e => e.id !== id);
    save();
    render();
  }

  function clearAll() {
    if (!entries.length) return;
    if (!confirm('Delete all entries?')) return;
    entries = [];
    save();
    render();
  }

  function sampleData() {
    if (entries.length && !confirm('Add sample data on top of existing?')) return;
    const seed = [
      ['Alice', 52.30, 'Groceries'],
      ['Bob', 18.50, 'Snacks'],
      ['Charlie', 120.00, 'Hotel'],
      ['Diana', 36.70, 'Gas'],
      ['Evan', 22.00, 'Tickets'],
    ];
    seed.forEach(([n, a, d]) => entries.push({ id: uuid(), name: n, amountCents: toCents(a), desc: d }));
    save();
    render();
  }

  function uniqueNames() {
    const set = new Set(entries.map(e => e.name.trim()).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }

  function computeSummary(entries) {
    // spent per person
    const spent = new Map();
    let total = 0;
    for (const e of entries) {
      const n = e.name.trim();
      if (!n) continue;
      spent.set(n, (spent.get(n) || 0) + e.amountCents);
      total += e.amountCents;
    }
    const people = Array.from(spent.keys());
    const count = people.length;
    const perHead = count > 0 ? Math.round(total / count) : 0; // integer cents
    // net per person (positive => should receive, negative => should give)
    const summary = people.map(name => {
      const s = spent.get(name) || 0;
      const net = s - perHead;
      return { name, spent: s, share: perHead, net };
    }).sort((a, b) => a.name.localeCompare(b.name));

    return { total, perHead, summary };
  }

  function computeSettlement(summary) {
    const debtors = [];
    const creditors = [];
    for (const row of summary) {
      if (row.net < 0) debtors.push({ name: row.name, amt: -row.net });
      else if (row.net > 0) creditors.push({ name: row.name, amt: row.net });
    }
    // Greedy: largest debtor vs largest creditor
    debtors.sort((a, b) => b.amt - a.amt);
    creditors.sort((a, b) => b.amt - a.amt);

    const transfers = [];
    let i = 0, j = 0;
    while (i < debtors.length && j < creditors.length) {
      const d = debtors[i];
      const c = creditors[j];
      const pay = Math.min(d.amt, c.amt);
      if (pay > 0) transfers.push({ from: d.name, to: c.name, amountCents: pay });
      d.amt -= pay;
      c.amt -= pay;
      if (d.amt === 0) i++;
      if (c.amt === 0) j++;
    }
    return transfers;
  }

  function renderEntries() {
    entriesBody.innerHTML = '';
    let total = 0;
    for (const e of entries) total += e.amountCents;
    totalAmountEl.textContent = fmt(total);

    if (!entries.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 4;
      td.className = 'muted';
      td.textContent = 'No entries yet. Add your first expense above.';
      tr.appendChild(td);
      entriesBody.appendChild(tr);
      return;
    }

    for (const e of entries) {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${escapeHtml(e.name)}</td>
        <td class="num">${fmt(e.amountCents)}</td>
        <td>${escapeHtml(e.desc || '')}</td>
        <td class="num">
          <button title="Delete" aria-label="Delete entry" data-id="${e.id}" class="danger">Delete</button>
        </td>`;
      tr.querySelector('button')?.addEventListener('click', () => deleteEntry(e.id));
      entriesBody.appendChild(tr);
    }
  }

  function renderSummaryAndSettlement() {
    const { total, perHead, summary } = computeSummary(entries);
    shareNote.textContent = summary.length ? `Equal share for ${summary.length} people = ${fmt(perHead)} each` : '';

    summaryBody.innerHTML = '';
    if (!summary.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 4;
      td.className = 'muted';
      td.textContent = 'Add at least one entry to see the summary.';
      tr.appendChild(td);
      summaryBody.appendChild(tr);
      settlementList.innerHTML = '';
      settlementEmpty.hidden = false;
      return;
    }

    for (const row of summary) {
      const tr = document.createElement('tr');
      const tag = row.net > 0 ? '<span class="tag get">receive</span>' : (row.net < 0 ? '<span class="tag give">give</span>' : '');
      tr.innerHTML = `
        <td>${escapeHtml(row.name)}</td>
        <td class="num">${fmt(row.spent)}</td>
        <td class="num">${fmt(row.share)}</td>
        <td class="num">${fmt(row.net)} ${tag}</td>`;
      summaryBody.appendChild(tr);
    }

    const transfers = computeSettlement(summary);
    settlementList.innerHTML = '';
    if (!transfers.length) {
      settlementEmpty.hidden = false;
    } else {
      settlementEmpty.hidden = true;
      for (const t of transfers) {
        const li = document.createElement('li');
        li.textContent = `${t.from} → ${t.to}: ${fmt(t.amountCents)}`;
        settlementList.appendChild(li);
      }
    }
  }

  function updateNamesDatalist() {
    const names = uniqueNames();
    namesDatalist.innerHTML = names.map(n => `<option value="${escapeHtml(n)}"></option>`).join('');
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[s]));
  }

  function render() {
    renderEntries();
    renderSummaryAndSettlement();
    updateNamesDatalist();
  }

  // Event wiring
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = nameInput.value.trim();
    const amountCents = toCents(amountInput.value);
    const desc = descInput.value;
    if (!name) {
      nameInput.focus();
      return;
    }
    // allow zero amount entries
    if (amountCents < 0) {
      amountInput.focus();
      return;
    }
    addEntry(name, amountCents, desc);
    form.reset();
    nameInput.focus();
  });

  clearAllBtn.addEventListener('click', clearAll);
  sampleBtn.addEventListener('click', sampleData);

  // Init
  load();
  render();
})();
