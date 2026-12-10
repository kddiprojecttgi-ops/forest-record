/**
 * script.js
 * -----------------------------------------------------------------------------
 * Plain JavaScript application logic for Lime Kiln Record.
 * Handles Supabase REST persistence (with automatic localStorage fallback),
 * record CRUD, non-unique truck numbers, independent column filtering/sorting,
 * dropdown options management, modal dialogs, and PDF print preparation.
 * -----------------------------------------------------------------------------
 */

import { STRINGS } from "./strings.js";

// =============================================================================
// Supabase Configuration
// =============================================================================

const SUPABASE_URL = "https://dpieotagixxxxsdwwxud.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_hkLzRA2IBEpTKNNACgU9Zw_lx5i7MPp";

const TABLES = {
  records: "forest_records",
  options: "forest_dropdown_options",
};

const LOCAL_STORAGE_KEYS = {
  records: "forest_records_v1",
  options: "forest_dropdown_options_v1",
};

const PAGE_SIZE = 50;

// =============================================================================
// Application State
// =============================================================================

const state = {
  records: [],
  options: {
    truck: [],
    forest: [],
    kiln: [],
  },
  filters: {
    date: "",
    dateStart: "",
    dateEnd: "",
    truck: "",
    forest: "",
    kiln: "",
    remarks: "",
  },
  sort: {
    column: "record_date",
    direction: "desc",
  },
  storageMode: "supabase", // "supabase" | "local"
  isLoading: true,
  isPrinting: false,
  currentPage: 1,
  pendingConfirmAction: null,
};

// =============================================================================
// DOM References
// =============================================================================

const dom = {
  syncStatusText: document.getElementById("sync-status-text"),
  syncWarningBanner: document.getElementById("sync-warning-banner"),
  retrySyncBtn: document.getElementById("retry-sync-btn"),

  // Add Record Form
  addRecordForm: document.getElementById("add-record-form"),
  addDate: document.getElementById("add-date"),
  addTruck: document.getElementById("add-truck"),
  addForest: document.getElementById("add-forest"),
  addKiln: document.getElementById("add-kiln"),
  addRemarks: document.getElementById("add-remarks"),
  addSubmitBtn: document.getElementById("add-record-submit"),

  // Table & Filters
  recordsTbody: document.getElementById("records-tbody"),
  recordsCountSummary: document.getElementById("records-count-summary"),
  clearFiltersBtn: document.getElementById("clear-filters-btn"),
  inlineClearFiltersBtn: document.getElementById("inline-clear-filters-btn"),
  filterDate: document.getElementById("filter-date"),
  filterDateStart: document.getElementById("filter-date-start"),
  filterDateEnd: document.getElementById("filter-date-end"),
  filterTruck: document.getElementById("filter-truck"),
  filterForest: document.getElementById("filter-forest"),
  filterKiln: document.getElementById("filter-kiln"),
  filterRemarks: document.getElementById("filter-remarks"),

  // Pagination
  tablePagination: document.getElementById("table-pagination"),
  paginationInfo: document.getElementById("pagination-info"),
  paginationPrevBtn: document.getElementById("pagination-prev-btn"),
  paginationPages: document.getElementById("pagination-pages"),
  paginationNextBtn: document.getElementById("pagination-next-btn"),

  // Header Reload & Print Controls
  headerReloadBtn: document.getElementById("header-reload-btn"),
  tablePrintBtn: document.getElementById("table-print-btn"),
  printGeneratedDate: document.getElementById("print-generated-date"),
  printRecordCount: document.getElementById("print-record-count"),
  printActiveFilters: document.getElementById("print-active-filters"),

  // Dropdown Options Management
  manageOptionsHeader: document.getElementById("manage-options-header"),
  toggleOptionsBtn: document.getElementById("toggle-options-btn"),
  toggleOptionsLabel: document.getElementById("toggle-options-label"),
  manageOptionsBody: document.getElementById("manage-options-body"),
  inputOptionTruck: document.getElementById("input-option-truck"),
  inputOptionForest: document.getElementById("input-option-forest"),
  inputOptionKiln: document.getElementById("input-option-kiln"),
  listOptionTruck: document.getElementById("list-option-truck"),
  listOptionForest: document.getElementById("list-option-forest"),
  listOptionKiln: document.getElementById("list-option-kiln"),
  countTruck: document.getElementById("count-truck"),
  countForest: document.getElementById("count-forest"),
  countKiln: document.getElementById("count-kiln"),

  // Edit Modal
  editModal: document.getElementById("edit-modal"),
  editForm: document.getElementById("edit-record-form"),
  editId: document.getElementById("edit-record-id"),
  editDate: document.getElementById("edit-date"),
  editTruck: document.getElementById("edit-truck"),
  editForest: document.getElementById("edit-forest"),
  editKiln: document.getElementById("edit-kiln"),
  editRemarks: document.getElementById("edit-remarks"),
  editModalClose: document.getElementById("edit-modal-close"),
  editModalCancel: document.getElementById("edit-modal-cancel"),

  // Confirm Modal
  confirmModal: document.getElementById("confirm-modal"),
  confirmMessage: document.getElementById("confirm-modal-message"),
  confirmModalClose: document.getElementById("confirm-modal-close"),
  confirmModalCancel: document.getElementById("confirm-modal-cancel"),
  confirmModalProceed: document.getElementById("confirm-modal-proceed"),

  // Toast Container
  toastContainer: document.getElementById("toast-container"),
};

// =============================================================================
// Initialization & String Hydration
// =============================================================================

function applyStrings() {
  document.title = STRINGS.appTitle;

  document.querySelectorAll("[data-str]").forEach((el) => {
    const key = el.getAttribute("data-str");
    if (key && typeof STRINGS[key] === "string") {
      el.textContent = STRINGS[key];
    }
  });

  if (dom.addRemarks) dom.addRemarks.placeholder = STRINGS.placeholderRemarks;
  if (dom.editRemarks) dom.editRemarks.placeholder = STRINGS.placeholderRemarks;

  if (dom.inputOptionTruck) dom.inputOptionTruck.placeholder = STRINGS.optionPlaceholderTruck;
  if (dom.inputOptionForest) dom.inputOptionForest.placeholder = STRINGS.optionPlaceholderForest;
  if (dom.inputOptionKiln) dom.inputOptionKiln.placeholder = STRINGS.optionPlaceholderKiln;
}

function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Formats an ISO date string (YYYY-MM-DD) to DD-MMM-YYYY (e.g., 20-Jan-2026).
 * Uses direct string parsing to prevent local timezone day shifts.
 */
function formatDisplayDate(isoDate) {
  if (!isoDate || typeof isoDate !== "string") return "";
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;

  const year = match[1];
  const monthIdx = parseInt(match[2], 10) - 1;
  const day = match[3];
  const monthName = STRINGS.monthNamesShort[monthIdx] || match[2];

  return `${day}-${monthName}-${year}`;
}

function getNextSequentialId(items) {
  let maxId = 0;
  for (const item of items) {
    const num = Number(item?.id);
    if (Number.isInteger(num) && num > maxId) {
      maxId = num;
    }
  }
  return maxId + 1;
}

// =============================================================================
// Supabase REST Client & LocalStorage Fallback
// =============================================================================

async function supabaseRequest(path, options = {}) {
  const headers = {
    apikey: SUPABASE_PUBLISHABLE_KEY,
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method: options.method || "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`Supabase HTTP ${response.status}: ${errText}`);
  }

  if (response.status === 204) {
    return null;
  }

  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

function loadFromLocalStorage() {
  try {
    const rawRecords = localStorage.getItem(LOCAL_STORAGE_KEYS.records);
    const rawOptions = localStorage.getItem(LOCAL_STORAGE_KEYS.options);

    const parsedRecords = rawRecords ? JSON.parse(rawRecords) : [];
    const parsedOptions = rawOptions
      ? JSON.parse(rawOptions)
      : { truck: [], forest: [], kiln: [] };

    state.records = Array.isArray(parsedRecords) ? parsedRecords : [];
    state.options = {
      truck: Array.isArray(parsedOptions?.truck) ? parsedOptions.truck : [],
      forest: Array.isArray(parsedOptions?.forest) ? parsedOptions.forest : [],
      kiln: Array.isArray(parsedOptions?.kiln) ? parsedOptions.kiln : [],
    };
  } catch {
    state.records = [];
    state.options = { truck: [], forest: [], kiln: [] };
  }
}

function saveToLocalStorage() {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEYS.records, JSON.stringify(state.records));
    localStorage.setItem(LOCAL_STORAGE_KEYS.options, JSON.stringify(state.options));
  } catch {
    // Ignore storage quota issues
  }
}

function setStorageMode(mode) {
  state.storageMode = mode;

  if (mode === "connecting") {
    if (dom.syncWarningBanner) dom.syncWarningBanner.hidden = true;
    if (dom.syncStatusText) {
      dom.syncStatusText.textContent = STRINGS.syncConnectingStatus;
      dom.syncStatusText.classList.remove("is-connected", "is-local");
      dom.syncStatusText.classList.add("is-connecting");
    }
  } else if (mode === "supabase") {
    if (dom.syncWarningBanner) dom.syncWarningBanner.hidden = true;
    if (dom.syncStatusText) {
      dom.syncStatusText.textContent = STRINGS.syncConnectedStatus;
      dom.syncStatusText.classList.remove("is-connecting", "is-local");
      dom.syncStatusText.classList.add("is-connected");
    }
  } else {
    if (dom.syncWarningBanner) dom.syncWarningBanner.hidden = false;
    if (dom.syncStatusText) {
      dom.syncStatusText.textContent = STRINGS.syncLocalStatus;
      dom.syncStatusText.classList.remove("is-connecting", "is-connected");
      dom.syncStatusText.classList.add("is-local");
    }
  }
}

async function loadInitialData() {
  state.isLoading = true;
  state.currentPage = 1;
  setStorageMode("connecting");
  renderTable();

  try {
    const [recordsData, optionsData] = await Promise.all([
      supabaseRequest(`${TABLES.records}?select=*&order=record_date.desc,created_at.desc`),
      supabaseRequest(`${TABLES.options}?select=*&order=created_at.asc`),
    ]);

    state.records = Array.isArray(recordsData) ? recordsData : [];
    state.options = { truck: [], forest: [], kiln: [] };

    if (Array.isArray(optionsData)) {
      optionsData.forEach((item) => {
        if (item && state.options[item.category]) {
          state.options[item.category].push({
            id: item.id,
            category: item.category,
            value: item.value,
          });
        }
      });
    }

    setStorageMode("supabase");
    // Mirror latest snapshot to localStorage for resilience
    saveToLocalStorage();
  } catch (err) {
    console.warn("Falling back to LocalStorage:", err);
    setStorageMode("local");
    loadFromLocalStorage();
  } finally {
    state.isLoading = false;
    renderAll();
  }
}

// =============================================================================
// Data Mutations (Records & Dropdown Options)
// =============================================================================

async function createRecord(payload) {
  if (state.storageMode === "supabase") {
    try {
      const inserted = await supabaseRequest(TABLES.records, {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: payload,
      });
      const created = Array.isArray(inserted) ? inserted[0] : inserted;
      if (created) {
        state.records.unshift(created);
        saveToLocalStorage();
        return created;
      }
    } catch (err) {
      console.error("Supabase createRecord failed:", err);
      showToast(STRINGS.syncErrorSave, "error");
      throw err;
    }
  }

  const localRecord = {
    id: getNextSequentialId(state.records),
    ...payload,
    created_at: new Date().toISOString(),
  };
  state.records.unshift(localRecord);
  saveToLocalStorage();
  return localRecord;
}

async function updateRecord(id, payload) {
  if (state.storageMode === "supabase") {
    try {
      const updated = await supabaseRequest(`${TABLES.records}?id=eq.${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: payload,
      });
      const row = Array.isArray(updated) ? updated[0] : updated;
      const idx = state.records.findIndex((r) => String(r.id) === String(id));
      if (idx !== -1 && row) {
        state.records[idx] = row;
      }
      saveToLocalStorage();
      return row;
    } catch (err) {
      console.error("Supabase updateRecord failed:", err);
      showToast(STRINGS.syncErrorSave, "error");
      throw err;
    }
  }

  const idx = state.records.findIndex((r) => String(r.id) === String(id));
  if (idx !== -1) {
    state.records[idx] = { ...state.records[idx], ...payload };
    saveToLocalStorage();
    return state.records[idx];
  }
  return null;
}

async function deleteRecord(id) {
  if (state.storageMode === "supabase") {
    try {
      await supabaseRequest(`${TABLES.records}?id=eq.${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
    } catch (err) {
      console.error("Supabase deleteRecord failed:", err);
      showToast(STRINGS.syncErrorSave, "error");
      throw err;
    }
  }

  state.records = state.records.filter((r) => String(r.id) !== String(id));
  saveToLocalStorage();
}

async function createOption(category, value) {
  if (state.storageMode === "supabase") {
    try {
      const inserted = await supabaseRequest(TABLES.options, {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: { category, value },
      });
      const created = Array.isArray(inserted) ? inserted[0] : inserted;
      if (created) {
        state.options[category].push(created);
        saveToLocalStorage();
        return created;
      }
    } catch (err) {
      console.error("Supabase createOption failed:", err);
      showToast(STRINGS.syncErrorSave, "error");
      throw err;
    }
  }

  const allOptions = [
    ...state.options.truck,
    ...state.options.forest,
    ...state.options.kiln,
  ];
  const localOpt = {
    id: getNextSequentialId(allOptions),
    category,
    value,
  };
  state.options[category].push(localOpt);
  saveToLocalStorage();
  return localOpt;
}

async function deleteOption(category, id) {
  if (state.storageMode === "supabase") {
    try {
      await supabaseRequest(`${TABLES.options}?id=eq.${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
    } catch (err) {
      console.error("Supabase deleteOption failed:", err);
      showToast(STRINGS.syncErrorSave, "error");
      throw err;
    }
  }

  state.options[category] = state.options[category].filter((opt) => String(opt.id) !== String(id));
  saveToLocalStorage();
}

// =============================================================================
// Filtering & Sorting
// =============================================================================

function getFilteredAndSortedRecords() {
  const fDate = state.filters.date;
  const fDateStart = state.filters.dateStart;
  const fDateEnd = state.filters.dateEnd;
  const fTruck = state.filters.truck;
  const fForest = state.filters.forest;
  const fKiln = state.filters.kiln;
  const fRemarks = state.filters.remarks;

  const filtered = state.records.filter((rec) => {
    const recDate = rec.record_date || "";
    if (fDate && recDate !== fDate) return false;
    if (fDateStart && (!recDate || recDate < fDateStart)) return false;
    if (fDateEnd && (!recDate || recDate > fDateEnd)) return false;
    if (fTruck && (rec.truck_number || "") !== fTruck) return false;
    if (fForest && (rec.wood_forest || "") !== fForest) return false;
    if (fKiln && (rec.kiln_number || "") !== fKiln) return false;
    if (fRemarks && (rec.remarks || "").trim() !== fRemarks) return false;

    return true;
  });

  const { column, direction } = state.sort;
  const multiplier = direction === "asc" ? 1 : -1;

  return filtered.sort((a, b) => {
    const valA = (a[column] || "").toString();
    const valB = (b[column] || "").toString();

    if (column === "record_date") {
      if (valA !== valB) {
        return valA.localeCompare(valB) * multiplier;
      }
      // Secondary sort by created_at when dates match
      const timeA = (a.created_at || "").toString();
      const timeB = (b.created_at || "").toString();
      return timeA.localeCompare(timeB) * multiplier;
    }

    return valA.localeCompare(valB, undefined, { numeric: true, sensitivity: "base" }) * multiplier;
  });
}

function hasActiveFilters() {
  return Object.values(state.filters).some((v) => v.trim().length > 0);
}

// =============================================================================
// Rendering Functions
// =============================================================================

function renderAll() {
  renderDropdownSelects();
  renderFilterSelects();
  renderOptionManagers();
  renderSortIndicators();
  renderTable();
}

function sortOptionsAscending(items) {
  return [...items].sort((a, b) =>
    (a?.value || "").localeCompare(b?.value || "", undefined, {
      numeric: true,
      sensitivity: "base",
    })
  );
}

function populateSelectElement(selectEl, items, placeholderText, preserveValue, extraValue = "") {
  if (!selectEl) return;

  const sortedItems = sortOptionsAscending(items);
  const currentValue = preserveValue ? selectEl.value : "";
  selectEl.innerHTML = "";

  const placeholderOpt = document.createElement("option");
  placeholderOpt.value = "";
  placeholderOpt.textContent = placeholderText;
  selectEl.appendChild(placeholderOpt);

  const values = sortedItems.map((item) => item.value);
  if (extraValue && !values.includes(extraValue)) {
    const legacyOpt = document.createElement("option");
    legacyOpt.value = extraValue;
    legacyOpt.textContent = extraValue;
    selectEl.appendChild(legacyOpt);
  }

  sortedItems.forEach((item) => {
    const opt = document.createElement("option");
    opt.value = item.value;
    opt.textContent = item.value;
    selectEl.appendChild(opt);
  });

  if (extraValue) {
    selectEl.value = extraValue;
  } else if (preserveValue && values.includes(currentValue)) {
    selectEl.value = currentValue;
  }
}

function renderDropdownSelects() {
  populateSelectElement(dom.addTruck, state.options.truck, STRINGS.placeholderSelectTruck, true);
  populateSelectElement(dom.addForest, state.options.forest, STRINGS.placeholderSelectForest, true);
  populateSelectElement(dom.addKiln, state.options.kiln, STRINGS.placeholderSelectKiln, true);
}

function populateFilterSelect(selectEl, entries, filterKey) {
  if (!selectEl) return;

  const currentFilterVal = state.filters[filterKey] || "";
  selectEl.innerHTML = "";

  const allOpt = document.createElement("option");
  allOpt.value = "";
  allOpt.textContent = STRINGS.filterAllOption;
  selectEl.appendChild(allOpt);

  const validValues = new Set();
  entries.forEach(({ value, label }) => {
    validValues.add(value);
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    selectEl.appendChild(option);
  });

  if (currentFilterVal && validValues.has(currentFilterVal)) {
    selectEl.value = currentFilterVal;
  } else {
    state.filters[filterKey] = "";
    selectEl.value = "";
  }
}

function renderFilterSelects() {
  // Truck, Forest, Kiln filter options (ascending order)
  const buildCategoryEntries = (category, recordKey) => {
    const uniqueValues = new Set();
    state.options[category].forEach((opt) => {
      if (opt.value) uniqueValues.add(opt.value);
    });
    state.records.forEach((rec) => {
      if (rec[recordKey]) uniqueValues.add(rec[recordKey]);
    });
    return Array.from(uniqueValues)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))
      .map((val) => ({ value: val, label: val }));
  };

  populateFilterSelect(dom.filterTruck, buildCategoryEntries("truck", "truck_number"), "truck");
  populateFilterSelect(dom.filterForest, buildCategoryEntries("forest", "wood_forest"), "forest");
  populateFilterSelect(dom.filterKiln, buildCategoryEntries("kiln", "kiln_number"), "kiln");

  // 3. Remarks filter options (unique non-empty remarks in ascending order)
  const uniqueRemarks = new Set();
  state.records.forEach((rec) => {
    const trimmed = (rec.remarks || "").trim();
    if (trimmed) uniqueRemarks.add(trimmed);
  });
  const remarksEntries = Array.from(uniqueRemarks)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))
    .map((val) => ({ value: val, label: val }));
  populateFilterSelect(dom.filterRemarks, remarksEntries, "remarks");
}

function renderOptionManagers() {
  const configs = [
    { category: "truck", listEl: dom.listOptionTruck, countEl: dom.countTruck },
    { category: "forest", listEl: dom.listOptionForest, countEl: dom.countForest },
    { category: "kiln", listEl: dom.listOptionKiln, countEl: dom.countKiln },
  ];

  configs.forEach(({ category, listEl, countEl }) => {
    if (!listEl) return;
    const items = sortOptionsAscending(state.options[category]);

    if (countEl) {
      countEl.textContent = `${items.length} ${STRINGS.optionCountSuffix}`;
    }

    listEl.innerHTML = "";

    if (items.length === 0) {
      const emptyLi = document.createElement("li");
      emptyLi.className = "option-empty-item";
      emptyLi.textContent = STRINGS.optionEmptyList;
      listEl.appendChild(emptyLi);
      return;
    }

    items.forEach((item) => {
      const li = document.createElement("li");
      li.className = "option-list-item";

      const span = document.createElement("span");
      span.className = "option-item-value";
      span.textContent = item.value;
      span.title = item.value;

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-danger-outline btn-xs";
      delBtn.textContent = STRINGS.btnDeleteOption;
      delBtn.setAttribute("aria-label", `${STRINGS.btnDeleteOption} ${item.value}`);
      delBtn.addEventListener("click", () => {
        openConfirmModal(
          STRINGS.confirmDeleteOptionText.replace("{value}", item.value),
          async () => {
            await deleteOption(category, item.id);
            renderAll();
            showToast(STRINGS.msgOptionDeleted.replace("{value}", item.value), "success");
          }
        );
      });

      li.appendChild(span);
      li.appendChild(delBtn);
      listEl.appendChild(li);
    });
  });
}

function renderSortIndicators() {
  document.querySelectorAll(".sort-btn").forEach((btn) => {
    const col = btn.getAttribute("data-sort-col");
    if (col === state.sort.column) {
      btn.setAttribute("data-sort-dir", state.sort.direction);
    } else {
      btn.removeAttribute("data-sort-dir");
    }
  });
}

function renderTable() {
  if (!dom.recordsTbody) return;

  const filtersActive = hasActiveFilters();
  if (dom.clearFiltersBtn) dom.clearFiltersBtn.hidden = !filtersActive;
  if (dom.inlineClearFiltersBtn) dom.inlineClearFiltersBtn.hidden = !filtersActive;

  if (state.isLoading) {
    dom.recordsTbody.innerHTML = `
      <tr>
        <td colspan="7" class="table-state-cell">
          <div class="state-box">
            <div class="skeleton-bar" style="margin-bottom: 10px;"></div>
            <p class="state-desc">${escapeHtml(STRINGS.loadingRecordsText)}</p>
          </div>
        </td>
      </tr>
    `;
    if (dom.recordsCountSummary) dom.recordsCountSummary.textContent = "";
    if (dom.tablePagination) dom.tablePagination.hidden = true;
    return;
  }

  const visibleRecords = getFilteredAndSortedRecords();

  if (dom.recordsCountSummary) {
    dom.recordsCountSummary.textContent = STRINGS.tableCountTemplate
      .replace("{total}", String(state.records.length))
      .replace("{filtered}", String(visibleRecords.length));
  }

  dom.recordsTbody.innerHTML = "";

  if (visibleRecords.length === 0) {
    if (dom.tablePagination) dom.tablePagination.hidden = true;
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 7;
    td.className = "table-state-cell";

    const box = document.createElement("div");
    box.className = "state-box";

    const title = document.createElement("p");
    title.className = "state-title";
    title.textContent =
      state.records.length === 0 ? STRINGS.emptyStateTitle : STRINGS.filteredEmptyTitle;

    const desc = document.createElement("p");
    desc.className = "state-desc";
    desc.textContent =
      state.records.length === 0 ? STRINGS.emptyStateDesc : STRINGS.filteredEmptyDesc;

    box.appendChild(title);
    box.appendChild(desc);
    td.appendChild(box);
    tr.appendChild(td);
    dom.recordsTbody.appendChild(tr);
    return;
  }

  const totalVisible = visibleRecords.length;
  const totalPages = Math.max(1, Math.ceil(totalVisible / PAGE_SIZE));
  if (state.currentPage > totalPages) {
    state.currentPage = totalPages;
  } else if (state.currentPage < 1) {
    state.currentPage = 1;
  }

  const startIndex = state.isPrinting ? 0 : (state.currentPage - 1) * PAGE_SIZE;
  const endIndex = state.isPrinting
    ? totalVisible
    : Math.min(startIndex + PAGE_SIZE, totalVisible);
  const pageRecords = visibleRecords.slice(startIndex, endIndex);

  renderPagination(totalVisible, totalPages, startIndex, endIndex);

  const fragment = document.createDocumentFragment();

  pageRecords.forEach((record, index) => {
    const tr = document.createElement("tr");

    // 0. Sequential No Column (1, 2, 3, ...)
    const tdNo = document.createElement("td");
    tdNo.className = "tabular-cell col-no";
    tdNo.setAttribute("data-label", STRINGS.colNo);
    tdNo.textContent = String(startIndex + index + 1);

    // 1. Date Column (DD-MMM-YYYY)
    const tdDate = document.createElement("td");
    tdDate.className = "tabular-cell col-date";
    tdDate.setAttribute("data-label", STRINGS.colDate);
    tdDate.textContent = formatDisplayDate(record.record_date);

    // 2. Truck Number Column
    const tdTruck = document.createElement("td");
    tdTruck.className = "col-truck";
    tdTruck.setAttribute("data-label", STRINGS.colTruck);
    tdTruck.textContent = record.truck_number || "";

    // 3. Wood Forest Column
    const tdForest = document.createElement("td");
    tdForest.className = "col-forest";
    tdForest.setAttribute("data-label", STRINGS.colForest);
    tdForest.textContent = record.wood_forest || "";

    // 4. Kiln Number Column
    const tdKiln = document.createElement("td");
    tdKiln.className = "col-kiln";
    tdKiln.setAttribute("data-label", STRINGS.colKiln);
    tdKiln.textContent = record.kiln_number || "";

    // 5. Remarks Column
    const tdRemarks = document.createElement("td");
    tdRemarks.className = "col-remarks remarks-text";
    tdRemarks.setAttribute("data-label", STRINGS.colRemarks);
    tdRemarks.textContent =
      record.remarks && record.remarks.trim() !== ""
        ? record.remarks
        : STRINGS.emptyRemarksFallback;

    // 6. Actions Column (Hidden in Print)
    const tdActions = document.createElement("td");
    tdActions.className = "col-actions row-actions-cell no-print";
    tdActions.setAttribute("data-label", STRINGS.colActions);

    const actionsWrap = document.createElement("div");
    actionsWrap.className = "row-actions-group";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn btn-secondary btn-xs";
    editBtn.textContent = STRINGS.btnEdit;
    editBtn.addEventListener("click", () => openEditModal(record));

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "btn btn-danger-outline btn-xs";
    deleteBtn.textContent = STRINGS.btnDelete;
    deleteBtn.addEventListener("click", () => {
      openConfirmModal(STRINGS.confirmDeleteRecordText, async () => {
        await deleteRecord(record.id);
        renderFilterSelects();
        renderTable();
        showToast(STRINGS.msgRecordDeleted, "success");
      });
    });

    actionsWrap.appendChild(editBtn);
    actionsWrap.appendChild(deleteBtn);
    tdActions.appendChild(actionsWrap);

    tr.appendChild(tdNo);
    tr.appendChild(tdDate);
    tr.appendChild(tdTruck);
    tr.appendChild(tdForest);
    tr.appendChild(tdKiln);
    tr.appendChild(tdRemarks);
    tr.appendChild(tdActions);

    fragment.appendChild(tr);
  });

  dom.recordsTbody.appendChild(fragment);
}

function getPaginationPageNumbers(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const pages = [1];
  const left = Math.max(2, currentPage - 1);
  const right = Math.min(totalPages - 1, currentPage + 1);

  if (left > 2) pages.push("...");
  for (let p = left; p <= right; p += 1) {
    pages.push(p);
  }
  if (right < totalPages - 1) pages.push("...");
  pages.push(totalPages);

  return pages;
}

function renderPagination(totalVisible, totalPages, startIndex, endIndex) {
  if (!dom.tablePagination) return;

  if (state.isPrinting || totalVisible <= PAGE_SIZE) {
    dom.tablePagination.hidden = true;
    return;
  }

  dom.tablePagination.hidden = false;

  if (dom.paginationInfo) {
    dom.paginationInfo.textContent = STRINGS.paginationInfoTemplate
      .replace("{page}", String(state.currentPage))
      .replace("{totalPages}", String(totalPages))
      .replace("{start}", String(startIndex + 1))
      .replace("{end}", String(endIndex))
      .replace("{total}", String(totalVisible));
  }

  if (dom.paginationPrevBtn) {
    dom.paginationPrevBtn.disabled = state.currentPage <= 1;
  }

  if (dom.paginationNextBtn) {
    dom.paginationNextBtn.disabled = state.currentPage >= totalPages;
  }

  if (dom.paginationPages) {
    dom.paginationPages.innerHTML = "";
    const pageItems = getPaginationPageNumbers(state.currentPage, totalPages);

    pageItems.forEach((item) => {
      if (item === "...") {
        const span = document.createElement("span");
        span.className = "pagination-ellipsis";
        span.textContent = "…";
        dom.paginationPages.appendChild(span);
        return;
      }

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `btn btn-secondary btn-sm pagination-page-btn${
        item === state.currentPage ? " is-active" : ""
      }`;
      btn.textContent = String(item);
      if (item === state.currentPage) {
        btn.setAttribute("aria-current", "page");
      }
      btn.addEventListener("click", () => {
        if (state.currentPage === item) return;
        state.currentPage = item;
        renderTable();
        document.getElementById("records-table-section")?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
      dom.paginationPages.appendChild(btn);
    });
  }
}

// =============================================================================
// Modals (Edit & Delete Confirmation)
// =============================================================================

function openEditModal(record) {
  if (!dom.editModal) return;

  dom.editId.value = record.id;
  dom.editDate.value = record.record_date || getTodayISO();
  dom.editRemarks.value = record.remarks || "";

  populateSelectElement(
    dom.editTruck,
    state.options.truck,
    STRINGS.placeholderSelectTruck,
    false,
    record.truck_number
  );
  populateSelectElement(
    dom.editForest,
    state.options.forest,
    STRINGS.placeholderSelectForest,
    false,
    record.wood_forest
  );
  populateSelectElement(
    dom.editKiln,
    state.options.kiln,
    STRINGS.placeholderSelectKiln,
    false,
    record.kiln_number
  );

  dom.editModal.hidden = false;
  dom.editDate.focus();
}

function closeEditModal() {
  if (dom.editModal) {
    dom.editModal.hidden = true;
  }
}

function openConfirmModal(message, onConfirm) {
  if (!dom.confirmModal) return;
  dom.confirmMessage.textContent = message;
  state.pendingConfirmAction = onConfirm;
  dom.confirmModal.hidden = false;
  dom.confirmModalProceed.focus();
}

function closeConfirmModal() {
  if (dom.confirmModal) {
    dom.confirmModal.hidden = true;
  }
  state.pendingConfirmAction = null;
}

// =============================================================================
// Print / PDF Preparation
// =============================================================================

function preparePrintReport() {
  const visibleRecords = getFilteredAndSortedRecords();

  if (dom.printGeneratedDate) {
    dom.printGeneratedDate.textContent = formatDisplayDate(getTodayISO());
  }

  if (dom.printRecordCount) {
    dom.printRecordCount.textContent = String(visibleRecords.length);
  }

  if (dom.printActiveFilters) {
    const activeParts = [];
    if (state.filters.date.trim()) {
      activeParts.push(`${STRINGS.colDate}: ${formatDisplayDate(state.filters.date.trim())}`);
    } else if (state.filters.dateStart || state.filters.dateEnd) {
      const startText = state.filters.dateStart
        ? formatDisplayDate(state.filters.dateStart)
        : "—";
      const endText = state.filters.dateEnd
        ? formatDisplayDate(state.filters.dateEnd)
        : "—";
      activeParts.push(`${STRINGS.colDate}: ${startText} ~ ${endText}`);
    }
    if (state.filters.truck.trim()) activeParts.push(`${STRINGS.colTruck}: ${state.filters.truck.trim()}`);
    if (state.filters.forest.trim()) activeParts.push(`${STRINGS.colForest}: ${state.filters.forest.trim()}`);
    if (state.filters.kiln.trim()) activeParts.push(`${STRINGS.colKiln}: ${state.filters.kiln.trim()}`);
    if (state.filters.remarks.trim()) activeParts.push(`${STRINGS.colRemarks}: ${state.filters.remarks.trim()}`);

    dom.printActiveFilters.textContent =
      activeParts.length > 0 ? activeParts.join(" | ") : STRINGS.printNoFiltersText;
  }
}

function handlePrintPdf() {
  state.isPrinting = true;
  preparePrintReport();
  renderTable();
  window.print();
  state.isPrinting = false;
  renderTable();
}

// =============================================================================
// Helpers & Notifications
// =============================================================================

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function showToast(message, type = "info") {
  if (!dom.toastContainer) return;

  const toast = document.createElement("div");
  toast.className = `toast ${type === "success" ? "toast-success" : type === "error" ? "toast-error" : ""}`;
  toast.textContent = message;

  dom.toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 3400);
}

// =============================================================================
// Event Listeners
// =============================================================================

function bindEvents() {
  // Add Record Form Submit
  dom.addRecordForm?.addEventListener("submit", async (e) => {
    e.preventDefault();

    const record_date = dom.addDate.value.trim();
    const truck_number = dom.addTruck.value.trim();
    const wood_forest = dom.addForest.value.trim();
    const kiln_number = dom.addKiln.value.trim();
    const remarks = dom.addRemarks.value.trim();

    if (!record_date || !truck_number || !wood_forest || !kiln_number) {
      showToast(STRINGS.msgFillRequiredFields, "error");
      return;
    }

    dom.addSubmitBtn.disabled = true;
    try {
      await createRecord({
        record_date,
        truck_number,
        wood_forest,
        kiln_number,
        remarks,
      });

      dom.addRemarks.value = "";
      dom.addDate.value = record_date;
      state.currentPage = 1;

      renderFilterSelects();
      renderTable();
      showToast(STRINGS.msgRecordAdded, "success");
    } finally {
      dom.addSubmitBtn.disabled = false;
    }
  });

  // Independent Column Dropdown Filters
  const filterBindings = [
    [dom.filterDate, "date"],
    [dom.filterTruck, "truck"],
    [dom.filterForest, "forest"],
    [dom.filterKiln, "kiln"],
    [dom.filterRemarks, "remarks"],
  ];

  filterBindings.forEach(([selectEl, filterKey]) => {
    selectEl?.addEventListener("change", () => {
      state.filters[filterKey] = selectEl.value;
      if (filterKey === "date" && selectEl.value) {
        state.filters.dateStart = "";
        state.filters.dateEnd = "";
        if (dom.filterDateStart) {
          dom.filterDateStart.value = "";
          dom.filterDateStart.removeAttribute("max");
        }
        if (dom.filterDateEnd) {
          dom.filterDateEnd.value = "";
          dom.filterDateEnd.removeAttribute("min");
        }
      }
      state.currentPage = 1;
      renderTable();
    });
  });

  // Date Range Filters (Start Date & End Date)
  const handleDateRangeChange = () => {
    const startVal = dom.filterDateStart?.value || "";
    const endVal = dom.filterDateEnd?.value || "";

    state.filters.dateStart = startVal;
    state.filters.dateEnd = endVal;

    if (dom.filterDateEnd) {
      if (startVal) dom.filterDateEnd.min = startVal;
      else dom.filterDateEnd.removeAttribute("min");
    }
    if (dom.filterDateStart) {
      if (endVal) dom.filterDateStart.max = endVal;
      else dom.filterDateStart.removeAttribute("max");
    }

    if ((startVal || endVal) && dom.filterDate) {
      state.filters.date = "";
      dom.filterDate.value = "";
    }

    state.currentPage = 1;
    renderTable();
  };

  dom.filterDateStart?.addEventListener("change", handleDateRangeChange);
  dom.filterDateEnd?.addEventListener("change", handleDateRangeChange);

  const clearAllFilters = () => {
    state.filters = {
      date: "",
      dateStart: "",
      dateEnd: "",
      truck: "",
      forest: "",
      kiln: "",
      remarks: "",
    };
    filterBindings.forEach(([selectEl]) => {
      if (selectEl) selectEl.value = "";
    });
    if (dom.filterDateStart) {
      dom.filterDateStart.value = "";
      dom.filterDateStart.removeAttribute("max");
    }
    if (dom.filterDateEnd) {
      dom.filterDateEnd.value = "";
      dom.filterDateEnd.removeAttribute("min");
    }
    state.currentPage = 1;
    renderTable();
  };

  dom.clearFiltersBtn?.addEventListener("click", clearAllFilters);
  dom.inlineClearFiltersBtn?.addEventListener("click", clearAllFilters);

  // Pagination Previous / Next Controls
  dom.paginationPrevBtn?.addEventListener("click", () => {
    if (state.currentPage <= 1) return;
    state.currentPage -= 1;
    renderTable();
    document.getElementById("records-table-section")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  });

  dom.paginationNextBtn?.addEventListener("click", () => {
    const totalPages = Math.max(1, Math.ceil(getFilteredAndSortedRecords().length / PAGE_SIZE));
    if (state.currentPage >= totalPages) return;
    state.currentPage += 1;
    renderTable();
    document.getElementById("records-table-section")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  });

  // Column Sorting
  document.querySelectorAll(".sort-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const col = btn.getAttribute("data-sort-col");
      if (!col) return;

      if (state.sort.column === col) {
        state.sort.direction = state.sort.direction === "asc" ? "desc" : "asc";
      } else {
        state.sort.column = col;
        state.sort.direction = col === "record_date" ? "desc" : "asc";
      }

      state.currentPage = 1;
      renderSortIndicators();
      renderTable();
    });
  });

  // Dropdown Options Collapsible Panel Toggle (Collapsed by Default)
  const toggleOptionsPanel = () => {
    if (!dom.manageOptionsBody || !dom.toggleOptionsBtn) return;
    const willExpand = dom.manageOptionsBody.hidden;
    dom.manageOptionsBody.hidden = !willExpand;
    dom.toggleOptionsBtn.setAttribute("aria-expanded", String(willExpand));
    if (dom.toggleOptionsLabel) {
      dom.toggleOptionsLabel.textContent = willExpand
        ? STRINGS.btnCollapseOptions
        : STRINGS.btnExpandOptions;
    }
  };

  dom.manageOptionsHeader?.addEventListener("click", toggleOptionsPanel);

  // Dropdown Options Management Forms (Under Table)
  document.querySelectorAll(".option-add-form").forEach((form) => {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();

      const category = form.getAttribute("data-category");
      const input = form.querySelector("input");
      const submitBtn = form.querySelector('button[type="submit"]');
      if (!category || !input) return;

      const value = input.value.trim();
      if (!value) {
        showToast(STRINGS.msgEnterOptionValue, "error");
        input.focus();
        return;
      }

      const exists = state.options[category].some(
        (opt) => opt.value.toLowerCase() === value.toLowerCase()
      );
      if (exists) {
        showToast(STRINGS.msgDuplicateOption.replace("{value}", value), "error");
        input.focus();
        return;
      }

      if (submitBtn) submitBtn.disabled = true;
      try {
        await createOption(category, value);
        input.value = "";
        renderAll();
        showToast(STRINGS.msgOptionAdded.replace("{value}", value), "success");
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  });

  // Edit Record Modal Events
  dom.editForm?.addEventListener("submit", async (e) => {
    e.preventDefault();

    const id = dom.editId.value;
    const record_date = dom.editDate.value.trim();
    const truck_number = dom.editTruck.value.trim();
    const wood_forest = dom.editForest.value.trim();
    const kiln_number = dom.editKiln.value.trim();
    const remarks = dom.editRemarks.value.trim();

    if (!id || !record_date || !truck_number || !wood_forest || !kiln_number) {
      showToast(STRINGS.msgFillRequiredFields, "error");
      return;
    }

    const saveBtn = document.getElementById("edit-record-save");
    if (saveBtn) saveBtn.disabled = true;
    try {
      await updateRecord(id, {
        record_date,
        truck_number,
        wood_forest,
        kiln_number,
        remarks,
      });
      closeEditModal();
      renderFilterSelects();
      renderTable();
      showToast(STRINGS.msgRecordUpdated, "success");
    } finally {
      if (saveBtn) saveBtn.disabled = false;
    }
  });

  dom.editModalClose?.addEventListener("click", closeEditModal);
  dom.editModalCancel?.addEventListener("click", closeEditModal);
  dom.editModal?.addEventListener("click", (e) => {
    if (e.target === dom.editModal) closeEditModal();
  });

  // Confirm Delete Modal Events
  dom.confirmModalProceed?.addEventListener("click", async () => {
    if (typeof state.pendingConfirmAction !== "function") return;
    dom.confirmModalProceed.disabled = true;
    try {
      await state.pendingConfirmAction();
      closeConfirmModal();
    } finally {
      dom.confirmModalProceed.disabled = false;
    }
  });

  dom.confirmModalClose?.addEventListener("click", closeConfirmModal);
  dom.confirmModalCancel?.addEventListener("click", closeConfirmModal);
  dom.confirmModal?.addEventListener("click", (e) => {
    if (e.target === dom.confirmModal) closeConfirmModal();
  });

  // Close Modals on Escape Key
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (dom.editModal && !dom.editModal.hidden) closeEditModal();
      if (dom.confirmModal && !dom.confirmModal.hidden) closeConfirmModal();
    }
  });

  // Header Page Reload & Table Print as PDF Buttons
  dom.headerReloadBtn?.addEventListener("click", () => {
    window.location.reload();
  });
  dom.tablePrintBtn?.addEventListener("click", handlePrintPdf);
  window.addEventListener("beforeprint", () => {
    state.isPrinting = true;
    preparePrintReport();
    renderTable();
  });
  window.addEventListener("afterprint", () => {
    state.isPrinting = false;
    renderTable();
  });

  // Retry Supabase Connection
  dom.retrySyncBtn?.addEventListener("click", () => {
    loadInitialData();
  });
}

// =============================================================================
// Bootstrap
// =============================================================================

function init() {
  applyStrings();
  if (dom.addDate) {
    dom.addDate.value = getTodayISO();
  }
  bindEvents();
  loadInitialData();

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }
}

init();
