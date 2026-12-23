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
import {
  initSheetsAuth,
  signInWithGoogleSheets,
  signOutGoogleSheets,
  getSheetsAccessToken,
  clearSheetsAccessToken,
  extractSpreadsheetId,
  getSpreadsheetUrl,
  fetchSpreadsheetMeta,
  createBackupSpreadsheet,
  writeBackupToSpreadsheet,
  readBackupFromSpreadsheet,
} from "./google-sheets.js";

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
  sheetsMeta: "forest_sheets_backup_meta_v1",
};

const PAGE_SIZE = 50;
const REMARKS_DEBOUNCE_MS = 120;
const REQUEST_TIMEOUT_MS = 15000;
const SUPABASE_FETCH_PAGE_SIZE = 1000;
const BACKUP_BATCH_SIZE = 100;
const MAX_BACKUP_FILE_BYTES = 10 * 1024 * 1024;
const VALID_OPTION_CATEGORIES = ["truck", "forest", "kiln"];
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const FIELD_LIMITS = {
  truck: 120,
  forest: 120,
  kiln: 120,
  remarks: 500,
  option: 120,
};
const NATURAL_COLLATOR = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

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
    truck: new Set(),
    forest: new Set(),
    kiln: new Set(),
    remarks: "",
  },
  openFilterKey: null,
  sort: {
    column: "record_date",
    direction: "desc",
  },
  storageMode: "supabase", // "supabase" | "local"
  isLoading: true,
  isPrinting: false,
  currentPage: 1,
  paidCurrentPage: 1,
  pendingConfirmAction: null,
  lastFilteredCount: 0,
  lastPaidCount: 0,
  loadRequestId: 0,
  lastFocusedElement: null,
  isConfirmRunning: false,
  sheets: {
    user: null,
    isSignedIn: false,
    spreadsheetId: "",
    spreadsheetTitle: "",
    lastSyncedAt: "",
  },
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
  recordsSection: document.getElementById("records-table-section"),
  paidSection: document.getElementById("paid-table-section"),
  recordsTbody: document.getElementById("records-tbody"),
  recordsCountSummary: document.getElementById("records-count-summary"),
  clearFiltersBtn: document.getElementById("clear-filters-btn"),
  inlineClearFiltersBtn: document.getElementById("inline-clear-filters-btn"),
  filterDate: document.getElementById("filter-date"),
  filterDateStart: document.getElementById("filter-date-start"),
  filterDateEnd: document.getElementById("filter-date-end"),
  filterTruckBtn: document.getElementById("filter-truck-btn"),
  filterTruckMenu: document.getElementById("filter-truck-menu"),
  filterForestBtn: document.getElementById("filter-forest-btn"),
  filterForestMenu: document.getElementById("filter-forest-menu"),
  filterKilnBtn: document.getElementById("filter-kiln-btn"),
  filterKilnMenu: document.getElementById("filter-kiln-menu"),
  filterRemarks: document.getElementById("filter-remarks"),

  // Pagination
  tablePagination: document.getElementById("table-pagination"),
  paginationInfo: document.getElementById("pagination-info"),
  paginationPrevBtn: document.getElementById("pagination-prev-btn"),
  paginationPages: document.getElementById("pagination-pages"),
  paginationNextBtn: document.getElementById("pagination-next-btn"),

  // Paid Records Table & Pagination
  paidRecordsTbody: document.getElementById("paid-records-tbody"),
  paidCountSummary: document.getElementById("paid-count-summary"),
  paidTablePagination: document.getElementById("paid-table-pagination"),
  paidPaginationInfo: document.getElementById("paid-pagination-info"),
  paidPaginationPrevBtn: document.getElementById("paid-pagination-prev-btn"),
  paidPaginationPages: document.getElementById("paid-pagination-pages"),
  paidPaginationNextBtn: document.getElementById("paid-pagination-next-btn"),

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

  // Backup & Restore
  backupRestoreHeader: document.getElementById("backup-restore-header"),
  toggleBackupBtn: document.getElementById("toggle-backup-btn"),
  toggleBackupLabel: document.getElementById("toggle-backup-label"),
  backupRestoreBody: document.getElementById("backup-restore-body"),
  backupDownloadBtn: document.getElementById("backup-download-btn"),
  backupRestoreBtn: document.getElementById("backup-restore-btn"),
  backupRestoreInput: document.getElementById("backup-restore-input"),

  // Google Sheets Backup Sync
  gsheetSignedOutPanel: document.getElementById("gsheet-signed-out-panel"),
  gsheetSignedInPanel: document.getElementById("gsheet-signed-in-panel"),
  gsheetSignInBtn: document.getElementById("gsheet-signin-btn"),
  gsheetSignOutBtn: document.getElementById("gsheet-signout-btn"),
  gsheetAccountEmail: document.getElementById("gsheet-account-email"),
  gsheetAuthNotice: document.getElementById("gsheet-auth-notice"),
  gsheetConnectForm: document.getElementById("gsheet-connect-form"),
  gsheetIdInput: document.getElementById("gsheet-id-input"),
  gsheetConnectBtn: document.getElementById("gsheet-connect-btn"),
  gsheetCreateBtn: document.getElementById("gsheet-create-btn"),
  gsheetLinkedMeta: document.getElementById("gsheet-linked-meta"),
  gsheetLinkedTitle: document.getElementById("gsheet-linked-title"),
  gsheetLastSynced: document.getElementById("gsheet-last-synced"),
  gsheetOpenLink: document.getElementById("gsheet-open-link"),
  gsheetSyncBtn: document.getElementById("gsheet-sync-btn"),
  gsheetRestoreBtn: document.getElementById("gsheet-restore-btn"),
  gsheetStatusNotice: document.getElementById("gsheet-status-notice"),

  // Edit Modal
  editModal: document.getElementById("edit-modal"),
  editForm: document.getElementById("edit-record-form"),
  editId: document.getElementById("edit-record-id"),
  editDate: document.getElementById("edit-date"),
  editTruck: document.getElementById("edit-truck"),
  editForest: document.getElementById("edit-forest"),
  editKiln: document.getElementById("edit-kiln"),
  editRemarks: document.getElementById("edit-remarks"),
  editSaveBtn: document.getElementById("edit-record-save"),
  editModalClose: document.getElementById("edit-modal-close"),
  editModalCancel: document.getElementById("edit-modal-cancel"),

  // Confirm Modal
  confirmModal: document.getElementById("confirm-modal"),
  confirmModalTitle: document.getElementById("confirm-modal-title"),
  confirmMessage: document.getElementById("confirm-modal-message"),
  confirmModalClose: document.getElementById("confirm-modal-close"),
  confirmModalCancel: document.getElementById("confirm-modal-cancel"),
  confirmModalProceed: document.getElementById("confirm-modal-proceed"),

  // Cached Sort Controls
  sortButtons: Array.from(document.querySelectorAll(".sort-btn")),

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
  if (dom.filterRemarks) dom.filterRemarks.placeholder = STRINGS.filterRemarksPlaceholder;

  if (dom.inputOptionTruck) dom.inputOptionTruck.placeholder = STRINGS.optionPlaceholderTruck;
  if (dom.inputOptionForest) dom.inputOptionForest.placeholder = STRINGS.optionPlaceholderForest;
  if (dom.inputOptionKiln) dom.inputOptionKiln.placeholder = STRINGS.optionPlaceholderKiln;
  if (dom.gsheetIdInput) dom.gsheetIdInput.placeholder = STRINGS.gsheetPlaceholderInput;
}

function formatDateISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getTodayISO() {
  return formatDateISO(new Date());
}

function isValidISODate(value) {
  if (typeof value !== "string" || !ISO_DATE_PATTERN.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function formatTemplate(template, vars) {
  return String(template || "").replace(/\{(\w+)\}/g, (_, key) =>
    vars[key] !== undefined && vars[key] !== null ? String(vars[key]) : ""
  );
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

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      method: options.method || "GET",
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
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
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new Error("Supabase request timed out");
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchAllSupabaseRows(table, queryString) {
  const allRows = [];
  for (let offset = 0; ; offset += SUPABASE_FETCH_PAGE_SIZE) {
    const rangeEnd = offset + SUPABASE_FETCH_PAGE_SIZE - 1;
    const batch = await supabaseRequest(`${table}?${queryString}`, {
      headers: {
        Range: `${offset}-${rangeEnd}`,
        "Range-Unit": "items",
      },
    });
    if (!Array.isArray(batch) || batch.length === 0) break;
    allRows.push(...batch);
    if (batch.length < SUPABASE_FETCH_PAGE_SIZE) break;
  }
  return allRows;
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
  const requestId = ++state.loadRequestId;
  state.isLoading = true;
  state.currentPage = 1;
  state.paidCurrentPage = 1;
  if (dom.retrySyncBtn) dom.retrySyncBtn.disabled = true;
  setStorageMode("connecting");
  renderTable();
  renderPaidTable();

  try {
    const [recordsData, optionsData] = await Promise.all([
      fetchAllSupabaseRows(TABLES.records, "select=*&order=record_date.desc,created_at.desc"),
      fetchAllSupabaseRows(TABLES.options, "select=*&order=created_at.asc"),
    ]);

    if (requestId !== state.loadRequestId) return;

    state.records = recordsData;
    state.options = { truck: [], forest: [], kiln: [] };

    optionsData.forEach((item) => {
      if (item && VALID_OPTION_CATEGORIES.includes(item.category)) {
        state.options[item.category].push({
          id: item.id,
          category: item.category,
          value: item.value,
        });
      }
    });

    setStorageMode("supabase");
    saveToLocalStorage();
  } catch (err) {
    if (requestId !== state.loadRequestId) return;
    console.warn("Falling back to LocalStorage:", err);
    setStorageMode("local");
    loadFromLocalStorage();
  } finally {
    if (requestId === state.loadRequestId) {
      state.isLoading = false;
      if (dom.retrySyncBtn) dom.retrySyncBtn.disabled = false;
      renderAll();
    }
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
      if (!created) {
        throw new Error("Supabase returned no inserted record");
      }
      state.records.unshift(created);
      state.records.sort(compareRecordsByDateDesc);
      saveToLocalStorage();
      return created;
    } catch (err) {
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
  state.records.sort(compareRecordsByDateDesc);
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
      if (!row) {
        throw new Error("Supabase returned no updated record");
      }
      const idx = state.records.findIndex((r) => String(r.id) === String(id));
      if (idx !== -1) {
        state.records[idx] = row;
      }
      state.records.sort(compareRecordsByDateDesc);
      saveToLocalStorage();
      return row;
    } catch (err) {
      showToast(STRINGS.syncErrorSave, "error");
      throw err;
    }
  }

  const idx = state.records.findIndex((r) => String(r.id) === String(id));
  if (idx !== -1) {
    state.records[idx] = { ...state.records[idx], ...payload };
    state.records.sort(compareRecordsByDateDesc);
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
      showToast(STRINGS.syncErrorSave, "error");
      throw err;
    }
  }

  state.records = state.records.filter((r) => String(r.id) !== String(id));
  saveToLocalStorage();
}

async function createOption(category, value) {
  if (!VALID_OPTION_CATEGORIES.includes(category)) {
    throw new Error("Invalid option category");
  }

  if (state.storageMode === "supabase") {
    try {
      const inserted = await supabaseRequest(TABLES.options, {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: { category, value },
      });
      const created = Array.isArray(inserted) ? inserted[0] : inserted;
      if (!created) {
        throw new Error("Supabase returned no inserted option");
      }
      state.options[category].push(created);
      saveToLocalStorage();
      return created;
    } catch (err) {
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
      showToast(STRINGS.syncErrorSave, "error");
      throw err;
    }
  }

  state.options[category] = state.options[category].filter((opt) => String(opt.id) !== String(id));
  saveToLocalStorage();
}

// =============================================================================
// Backup & Restore (JSON Export / Import with Duplicate Skipping)
// =============================================================================

function getRecordContentKey(rec) {
  return [
    (rec?.record_date || "").toString().trim(),
    (rec?.truck_number || "").toString().trim(),
    (rec?.wood_forest || "").toString().trim(),
    (rec?.kiln_number || "").toString().trim(),
    (rec?.remarks || "").toString().trim(),
  ].join("\u0001");
}

function handleDownloadBackup() {
  const payload = {
    app: "forest-record",
    version: 1,
    exported_at: new Date().toISOString(),
    records: state.records,
    options: {
      truck: state.options.truck,
      forest: state.options.forest,
      kiln: state.options.kiln,
    },
  };

  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `forest-record-backup-${getTodayISO()}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(STRINGS.msgBackupDownloaded, "success");
}

async function handleRestoreBackupFile(file) {
  if (!file) return;
  if (file.size > MAX_BACKUP_FILE_BYTES) {
    showToast(STRINGS.msgBackupFileTooLarge, "error");
    return;
  }

  let parsed;
  try {
    const rawText = await file.text();
    parsed = JSON.parse(rawText);
  } catch {
    showToast(STRINGS.msgBackupInvalidFile, "error");
    return;
  }

  await mergeAndPersistBackup(parsed);
}

async function mergeAndPersistBackup(parsed) {
  if (!parsed || typeof parsed !== "object") {
    showToast(STRINGS.msgBackupInvalidFile, "error");
    return false;
  }

  const hasValidRecords = Array.isArray(parsed.records);
  const hasValidOptions = parsed.options && typeof parsed.options === "object";
  if (!hasValidRecords && !hasValidOptions) {
    showToast(STRINGS.msgBackupInvalidFile, "error");
    return false;
  }

  let optionsAdded = 0;
  let recordsAdded = 0;
  let skippedCount = 0;

  // 1. Restore Dropdown Options (skip duplicates by category + case-insensitive value)
  const newOptionsToInsert = [];

  VALID_OPTION_CATEGORIES.forEach((cat) => {
    const incomingList = Array.isArray(parsed.options?.[cat]) ? parsed.options[cat] : [];
    const existingValues = new Set(
      state.options[cat].map((opt) => (opt?.value || "").toString().trim().toLowerCase())
    );

    incomingList.forEach((item) => {
      const val = (typeof item === "string" ? item : item?.value || "").toString().trim();
      if (!val || val.length > FIELD_LIMITS.option) return;
      const key = val.toLowerCase();
      if (existingValues.has(key)) {
        skippedCount += 1;
        return;
      }
      existingValues.add(key);
      newOptionsToInsert.push({ category: cat, value: val });
    });
  });

  // 2. Restore Records (skip duplicates by existing id or exact normalized content)
  const incomingRecords = hasValidRecords ? parsed.records : [];
  const existingRecordIds = new Set(
    state.records.filter((r) => r?.id !== undefined && r?.id !== null).map((r) => String(r.id))
  );
  const existingRecordKeys = new Set(state.records.map(getRecordContentKey));
  const newRecordsToInsert = [];

  incomingRecords.forEach((rec) => {
    if (!rec || typeof rec !== "object") return;
    const record_date = (rec.record_date || "").toString().trim();
    const truck_number = (rec.truck_number || "").toString().trim();
    const wood_forest = (rec.wood_forest || "").toString().trim();
    const kiln_number = (rec.kiln_number || "").toString().trim();
    const remarks = (rec.remarks || "").toString().trim();

    if (
      !isValidISODate(record_date) ||
      !truck_number ||
      !wood_forest ||
      !kiln_number ||
      truck_number.length > FIELD_LIMITS.truck ||
      wood_forest.length > FIELD_LIMITS.forest ||
      kiln_number.length > FIELD_LIMITS.kiln ||
      remarks.length > FIELD_LIMITS.remarks
    ) {
      return;
    }

    const normalized = { record_date, truck_number, wood_forest, kiln_number, remarks };
    const hasIdMatch =
      rec.id !== undefined && rec.id !== null && existingRecordIds.has(String(rec.id));
    const contentKey = getRecordContentKey(normalized);

    if (hasIdMatch || existingRecordKeys.has(contentKey)) {
      skippedCount += 1;
      return;
    }

    if (rec.id !== undefined && rec.id !== null) {
      existingRecordIds.add(String(rec.id));
    }
    existingRecordKeys.add(contentKey);
    newRecordsToInsert.push(normalized);
  });

  // 3. Persist new options and records to Supabase or LocalStorage
  if (state.storageMode === "supabase") {
    try {
      for (let i = 0; i < newOptionsToInsert.length; i += BACKUP_BATCH_SIZE) {
        const chunk = newOptionsToInsert.slice(i, i + BACKUP_BATCH_SIZE);
        const insertedOpts = await supabaseRequest(TABLES.options, {
          method: "POST",
          headers: { Prefer: "return=representation" },
          body: chunk,
        });
        const optRows = Array.isArray(insertedOpts) ? insertedOpts : [];
        optRows.forEach((row) => {
          if (row && VALID_OPTION_CATEGORIES.includes(row.category)) {
            state.options[row.category].push({
              id: row.id,
              category: row.category,
              value: row.value,
            });
            optionsAdded += 1;
          }
        });
        saveToLocalStorage();
      }

      for (let i = 0; i < newRecordsToInsert.length; i += BACKUP_BATCH_SIZE) {
        const chunk = newRecordsToInsert.slice(i, i + BACKUP_BATCH_SIZE);
        const insertedRecs = await supabaseRequest(TABLES.records, {
          method: "POST",
          headers: { Prefer: "return=representation" },
          body: chunk,
        });
        const recRows = Array.isArray(insertedRecs) ? insertedRecs : [];
        recRows.forEach((row) => {
          if (row) {
            state.records.push(row);
            recordsAdded += 1;
          }
        });
        saveToLocalStorage();
      }
    } catch {
      state.records.sort(compareRecordsByDateDesc);
      saveToLocalStorage();
      renderAll();
      showToast(STRINGS.syncErrorSave, "error");
      return false;
    }
  } else {
    const allOptions = [
      ...state.options.truck,
      ...state.options.forest,
      ...state.options.kiln,
    ];
    newOptionsToInsert.forEach((opt) => {
      const localOpt = {
        id: getNextSequentialId(allOptions),
        category: opt.category,
        value: opt.value,
      };
      allOptions.push(localOpt);
      state.options[opt.category].push(localOpt);
      optionsAdded += 1;
    });

    newRecordsToInsert.forEach((rec) => {
      const localRec = {
        id: getNextSequentialId(state.records),
        ...rec,
        created_at: new Date().toISOString(),
      };
      state.records.push(localRec);
      recordsAdded += 1;
    });

    saveToLocalStorage();
  }

  state.records.sort(compareRecordsByDateDesc);
  state.currentPage = 1;
  state.paidCurrentPage = 1;
  renderAll();

  if (recordsAdded === 0 && optionsAdded === 0) {
    showToast(formatTemplate(STRINGS.msgBackupAllDuplicates, { skipped: skippedCount }), "info");
  } else {
    showToast(
      formatTemplate(STRINGS.msgBackupRestored, {
        recordsAdded,
        optionsAdded,
        skipped: skippedCount,
      }),
      "success"
    );
  }
  return true;
}

// =============================================================================
// Google Sheets Backup Sync (Firebase Auth + In-Memory Token)
// =============================================================================

function loadSheetsMeta() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEYS.sheetsMeta);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      const safeId = extractSpreadsheetId(parsed.spreadsheetId);
      state.sheets.spreadsheetId = safeId;
      state.sheets.spreadsheetTitle =
        safeId && typeof parsed.spreadsheetTitle === "string" ? parsed.spreadsheetTitle : "";
      state.sheets.lastSyncedAt =
        safeId && typeof parsed.lastSyncedAt === "string" ? parsed.lastSyncedAt : "";
    }
  } catch {
    // Ignore malformed local metadata
  }
}

function saveSheetsMeta() {
  // Persist ONLY non-sensitive spreadsheet metadata (NEVER access tokens)
  try {
    localStorage.setItem(
      LOCAL_STORAGE_KEYS.sheetsMeta,
      JSON.stringify({
        spreadsheetId: state.sheets.spreadsheetId,
        spreadsheetTitle: state.sheets.spreadsheetTitle,
        lastSyncedAt: state.sheets.lastSyncedAt,
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function setSheetsNotice(el, message, tone = "warning") {
  if (!el) return;
  el.classList.remove("is-error", "is-success");
  if (!message) {
    el.textContent = "";
    el.hidden = true;
    return;
  }
  if (tone === "error") el.classList.add("is-error");
  if (tone === "success") el.classList.add("is-success");
  el.textContent = message;
  el.hidden = false;
}

function formatSyncedTimestamp(isoString) {
  if (!isoString) return STRINGS.gsheetNeverSynced;
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${formatDisplayDate(formatDateISO(date))} ${hh}:${mm}`;
}

function countAllOptions() {
  return (
    state.options.truck.length +
    state.options.forest.length +
    state.options.kiln.length
  );
}

function renderSheetsState() {
  const signedIn = state.sheets.isSignedIn && Boolean(getSheetsAccessToken());
  if (dom.gsheetSignedOutPanel) dom.gsheetSignedOutPanel.hidden = signedIn;
  if (dom.gsheetSignedInPanel) dom.gsheetSignedInPanel.hidden = !signedIn;

  if (dom.gsheetAccountEmail) {
    dom.gsheetAccountEmail.textContent = state.sheets.user?.email || state.sheets.user?.displayName || "";
  }

  const hasSheet = Boolean(state.sheets.spreadsheetId);
  if (dom.gsheetLinkedMeta) dom.gsheetLinkedMeta.hidden = !hasSheet;

  if (hasSheet) {
    if (dom.gsheetLinkedTitle) {
      dom.gsheetLinkedTitle.textContent = state.sheets.spreadsheetTitle || state.sheets.spreadsheetId;
    }
    if (dom.gsheetLastSynced) {
      dom.gsheetLastSynced.textContent = formatSyncedTimestamp(state.sheets.lastSyncedAt);
    }
    if (dom.gsheetOpenLink) {
      dom.gsheetOpenLink.href = getSpreadsheetUrl(state.sheets.spreadsheetId);
    }
  }

  if (dom.gsheetSyncBtn) dom.gsheetSyncBtn.disabled = !signedIn || !hasSheet;
  if (dom.gsheetRestoreBtn) dom.gsheetRestoreBtn.disabled = !signedIn || !hasSheet;
}

function handleSheetsApiError(err) {
  if (err?.status === 401) {
    clearSheetsAccessToken();
    state.sheets.isSignedIn = false;
    state.sheets.user = null;
    renderSheetsState();
    setSheetsNotice(dom.gsheetAuthNotice, STRINGS.gsheetAuthExpired, "warning");
    showToast(STRINGS.gsheetAuthExpired, "error");
    return;
  }
  const msg = formatTemplate(STRINGS.gsheetMsgError, {
    detail: err?.message || "Unknown error",
  });
  setSheetsNotice(dom.gsheetStatusNotice, msg, "error");
  showToast(msg, "error");
}

async function handleSheetsSignIn() {
  if (dom.gsheetSignInBtn) dom.gsheetSignInBtn.disabled = true;
  setSheetsNotice(dom.gsheetAuthNotice, "");
  try {
    const result = await signInWithGoogleSheets();
    if (!result) return;
    state.sheets.user = result.user;
    state.sheets.isSignedIn = true;
    setSheetsNotice(dom.gsheetStatusNotice, "");
    renderSheetsState();
  } catch (err) {
    const code = err?.code || "";
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
      setSheetsNotice(dom.gsheetAuthNotice, STRINGS.gsheetAuthCancelled, "warning");
    } else if (code === "auth/popup-blocked") {
      setSheetsNotice(dom.gsheetAuthNotice, STRINGS.gsheetAuthPopupBlocked, "warning");
    } else if (code === "auth/unauthorized-domain") {
      setSheetsNotice(
        dom.gsheetAuthNotice,
        formatTemplate(STRINGS.gsheetAuthUnauthorizedDomain, {
          domain: window.location.hostname,
        }),
        "error"
      );
    } else {
      const detail = code || err?.message || "Unknown error";
      setSheetsNotice(
        dom.gsheetAuthNotice,
        formatTemplate(STRINGS.gsheetAuthFailed, { detail }),
        "error"
      );
    }
  } finally {
    if (dom.gsheetSignInBtn) dom.gsheetSignInBtn.disabled = false;
  }
}

async function handleSheetsSignOut() {
  if (dom.gsheetSignOutBtn) dom.gsheetSignOutBtn.disabled = true;
  try {
    await signOutGoogleSheets();
    state.sheets.user = null;
    state.sheets.isSignedIn = false;
    setSheetsNotice(dom.gsheetStatusNotice, "");
    setSheetsNotice(dom.gsheetAuthNotice, "");
    renderSheetsState();
    showToast(STRINGS.gsheetMsgSignedOut, "info");
  } catch {
    showToast(STRINGS.msgUnexpectedError, "error");
  } finally {
    if (dom.gsheetSignOutBtn) dom.gsheetSignOutBtn.disabled = false;
  }
}

async function handleSheetsConnect(e) {
  e.preventDefault();
  const spreadsheetId = extractSpreadsheetId(dom.gsheetIdInput?.value || "");
  if (!spreadsheetId) {
    setSheetsNotice(dom.gsheetStatusNotice, STRINGS.gsheetInvalidSpreadsheetId, "error");
    dom.gsheetIdInput?.focus();
    return;
  }

  if (dom.gsheetConnectBtn) dom.gsheetConnectBtn.disabled = true;
  setSheetsNotice(dom.gsheetStatusNotice, "");
  try {
    const meta = await fetchSpreadsheetMeta(spreadsheetId);
    const isSameSheet = meta.spreadsheetId === state.sheets.spreadsheetId;
    state.sheets.spreadsheetId = meta.spreadsheetId;
    state.sheets.spreadsheetTitle = meta.title;
    if (!isSameSheet) {
      state.sheets.lastSyncedAt = "";
    }
    saveSheetsMeta();
    if (dom.gsheetIdInput) dom.gsheetIdInput.value = "";
    renderSheetsState();
    const msg = STRINGS.gsheetMsgConnected.replace("{title}", meta.title);
    setSheetsNotice(dom.gsheetStatusNotice, msg, "success");
    showToast(msg, "success");
  } catch (err) {
    handleSheetsApiError(err);
  } finally {
    if (dom.gsheetConnectBtn) dom.gsheetConnectBtn.disabled = false;
  }
}

async function handleSheetsCreateNew() {
  if (dom.gsheetCreateBtn) dom.gsheetCreateBtn.disabled = true;
  setSheetsNotice(dom.gsheetStatusNotice, "");
  try {
    const title = `${STRINGS.gsheetDefaultSheetNamePrefix} (${getTodayISO()})`;
    const meta = await createBackupSpreadsheet(title);
    state.sheets.spreadsheetId = meta.spreadsheetId;
    state.sheets.spreadsheetTitle = meta.title;
    state.sheets.lastSyncedAt = "";
    saveSheetsMeta();
    renderSheetsState();
    const msg = STRINGS.gsheetMsgCreated.replace("{title}", meta.title);
    setSheetsNotice(dom.gsheetStatusNotice, msg, "success");
    showToast(msg, "success");
  } catch (err) {
    handleSheetsApiError(err);
  } finally {
    if (dom.gsheetCreateBtn) dom.gsheetCreateBtn.disabled = false;
  }
}

function handleSheetsSyncRequest() {
  if (!state.sheets.spreadsheetId) return;
  const title = state.sheets.spreadsheetTitle || state.sheets.spreadsheetId;
  const recordsCount = state.records.length;
  const optionsCount = countAllOptions();

  const message = STRINGS.gsheetConfirmSyncMessage
    .replace("{title}", title)
    .replace("{recordsCount}", String(recordsCount))
    .replace("{optionsCount}", String(optionsCount));

  openConfirmModal(
    message,
    async () => {
      if (dom.gsheetSyncBtn) dom.gsheetSyncBtn.disabled = true;
      if (dom.gsheetRestoreBtn) dom.gsheetRestoreBtn.disabled = true;
      setSheetsNotice(dom.gsheetStatusNotice, "");
      try {
        const result = await writeBackupToSpreadsheet(
          state.sheets.spreadsheetId,
          state.records,
          state.options
        );
        state.sheets.spreadsheetTitle = result.title;
        state.sheets.lastSyncedAt = new Date().toISOString();
        saveSheetsMeta();
        renderSheetsState();
        const msg = STRINGS.gsheetMsgSynced
          .replace("{recordsCount}", String(result.recordsCount))
          .replace("{optionsCount}", String(result.optionsCount));
        setSheetsNotice(dom.gsheetStatusNotice, msg, "success");
        showToast(msg, "success");
      } catch (err) {
        handleSheetsApiError(err);
      } finally {
        renderSheetsState();
      }
    },
    {
      title: STRINGS.gsheetConfirmSyncTitle,
      confirmLabel: STRINGS.gsheetConfirmSyncBtn,
      isDanger: false,
    }
  );
}

function handleSheetsRestoreRequest() {
  if (!state.sheets.spreadsheetId) return;
  const title = state.sheets.spreadsheetTitle || state.sheets.spreadsheetId;
  const message = STRINGS.gsheetConfirmRestoreMessage.replace("{title}", title);

  openConfirmModal(
    message,
    async () => {
      if (dom.gsheetSyncBtn) dom.gsheetSyncBtn.disabled = true;
      if (dom.gsheetRestoreBtn) dom.gsheetRestoreBtn.disabled = true;
      setSheetsNotice(dom.gsheetStatusNotice, "");
      try {
        const sheetData = await readBackupFromSpreadsheet(state.sheets.spreadsheetId);
        if (!sheetData.hasTabs) {
          setSheetsNotice(dom.gsheetStatusNotice, STRINGS.gsheetNoTabsFound, "warning");
          showToast(STRINGS.gsheetNoTabsFound, "error");
          return;
        }
        state.sheets.spreadsheetTitle = sheetData.title;
        saveSheetsMeta();
        renderSheetsState();
        await mergeAndPersistBackup({
          records: sheetData.records,
          options: sheetData.options,
        });
      } catch (err) {
        handleSheetsApiError(err);
      } finally {
        renderSheetsState();
      }
    },
    {
      title: STRINGS.gsheetConfirmRestoreTitle,
      confirmLabel: STRINGS.gsheetConfirmRestoreBtn,
      isDanger: false,
    }
  );
}

// =============================================================================
// Filtering & Sorting
// =============================================================================

function compareRecordsByDateDesc(a, b) {
  const dateA = (a.record_date || "").toString();
  const dateB = (b.record_date || "").toString();
  if (dateA !== dateB) {
    return dateB.localeCompare(dateA);
  }
  const timeA = (a.created_at || "").toString();
  const timeB = (b.created_at || "").toString();
  return timeB.localeCompare(timeA);
}

function getFilteredAndSortedRecords() {
  const fDate = state.filters.date;
  const fDateStart = state.filters.dateStart;
  const fDateEnd = state.filters.dateEnd;
  const fTruckSet = state.filters.truck;
  const fForestSet = state.filters.forest;
  const fKilnSet = state.filters.kiln;
  const fRemarks = state.filters.remarks.trim().toLowerCase();

  const filtered = state.records.filter((rec) => {
    const recDate = rec.record_date || "";
    if (fDate && recDate !== fDate) return false;
    if (fDateStart && (!recDate || recDate < fDateStart)) return false;
    if (fDateEnd && (!recDate || recDate > fDateEnd)) return false;
    if (fTruckSet.size > 0 && !fTruckSet.has(rec.truck_number || "")) return false;
    if (fForestSet.size > 0 && !fForestSet.has(rec.wood_forest || "")) return false;
    if (fKilnSet.size > 0 && !fKilnSet.has(rec.kiln_number || "")) return false;
    if (fRemarks && !(rec.remarks || "").toLowerCase().includes(fRemarks)) return false;

    return true;
  });

  const { column, direction } = state.sort;
  const multiplier = direction === "asc" ? 1 : -1;

  if (column === "record_date") {
    return filtered.sort((a, b) => compareRecordsByDateDesc(a, b) * -multiplier);
  }

  return filtered.sort((a, b) => {
    const valA = (a[column] || "").toString();
    const valB = (b[column] || "").toString();
    return NATURAL_COLLATOR.compare(valA, valB) * multiplier;
  });
}

function hasActiveFilters() {
  return (
    state.filters.date.trim().length > 0 ||
    state.filters.dateStart.trim().length > 0 ||
    state.filters.dateEnd.trim().length > 0 ||
    state.filters.truck.size > 0 ||
    state.filters.forest.size > 0 ||
    state.filters.kiln.size > 0 ||
    state.filters.remarks.trim().length > 0
  );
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
  renderPaidTable();
}

function sortOptionsAscending(items) {
  return [...items].sort((a, b) =>
    NATURAL_COLLATOR.compare(a?.value || "", b?.value || "")
  );
}

function populateSelectElement(selectEl, items, placeholderText, preserveValue, extraValue = "") {
  if (!selectEl) return;

  const sortedItems = sortOptionsAscending(items);
  const currentValue = preserveValue ? selectEl.value : "";
  const fragment = document.createDocumentFragment();

  const placeholderOpt = document.createElement("option");
  placeholderOpt.value = "";
  placeholderOpt.textContent = placeholderText;
  fragment.appendChild(placeholderOpt);

  const values = new Set(sortedItems.map((item) => item.value));
  if (extraValue && !values.has(extraValue)) {
    const legacyOpt = document.createElement("option");
    legacyOpt.value = extraValue;
    legacyOpt.textContent = extraValue;
    fragment.appendChild(legacyOpt);
  }

  sortedItems.forEach((item) => {
    const opt = document.createElement("option");
    opt.value = item.value;
    opt.textContent = item.value;
    fragment.appendChild(opt);
  });

  selectEl.replaceChildren(fragment);

  if (extraValue) {
    selectEl.value = extraValue;
  } else if (preserveValue && values.has(currentValue)) {
    selectEl.value = currentValue;
  }
}

function renderDropdownSelects() {
  populateSelectElement(dom.addTruck, state.options.truck, STRINGS.placeholderSelectTruck, true);
  populateSelectElement(dom.addForest, state.options.forest, STRINGS.placeholderSelectForest, true);
  populateSelectElement(dom.addKiln, state.options.kiln, STRINGS.placeholderSelectKiln, true);
}

function getMultiFilterConfig(filterKey) {
  const map = {
    truck: { btnEl: dom.filterTruckBtn, menuEl: dom.filterTruckMenu },
    forest: { btnEl: dom.filterForestBtn, menuEl: dom.filterForestMenu },
    kiln: { btnEl: dom.filterKilnBtn, menuEl: dom.filterKilnMenu },
  };
  return map[filterKey] || null;
}

function updateMultiFilterTriggerLabel(filterKey) {
  const cfg = getMultiFilterConfig(filterKey);
  if (!cfg?.btnEl) return;

  const selectedSet = state.filters[filterKey];
  const labelEl = cfg.btnEl.querySelector(".multi-filter-label");
  if (!labelEl) return;

  if (!selectedSet || selectedSet.size === 0) {
    labelEl.textContent = STRINGS.filterAllOption;
    cfg.btnEl.classList.remove("is-filtered");
  } else if (selectedSet.size === 1) {
    labelEl.textContent = Array.from(selectedSet)[0];
    cfg.btnEl.classList.add("is-filtered");
  } else {
    labelEl.textContent = STRINGS.filterSelectedCountTemplate.replace(
      "{count}",
      String(selectedSet.size)
    );
    cfg.btnEl.classList.add("is-filtered");
  }
}

function closeAllMultiFilters() {
  ["truck", "forest", "kiln"].forEach((key) => {
    const cfg = getMultiFilterConfig(key);
    if (cfg?.menuEl) cfg.menuEl.hidden = true;
    if (cfg?.btnEl) cfg.btnEl.setAttribute("aria-expanded", "false");
  });
  state.openFilterKey = null;
}

function positionMultiFilterMenu(btnEl, menuEl) {
  const rect = btnEl.getBoundingClientRect();
  const menuWidth = Math.max(rect.width, 195);
  menuEl.style.width = `${menuWidth}px`;

  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  let left = rect.left;
  if (left + menuWidth > viewportWidth - 8) {
    left = Math.max(8, viewportWidth - menuWidth - 8);
  }
  menuEl.style.left = `${left}px`;

  const spaceBelow = viewportHeight - rect.bottom - 12;
  const menuHeight = Math.min(260, menuEl.scrollHeight || 220);
  if (spaceBelow < 150 && rect.top > spaceBelow) {
    menuEl.style.top = `${Math.max(8, rect.top - menuHeight - 4)}px`;
  } else {
    menuEl.style.top = `${rect.bottom + 4}px`;
  }
}

function toggleMultiFilter(filterKey) {
  const cfg = getMultiFilterConfig(filterKey);
  if (!cfg?.btnEl || !cfg?.menuEl) return;

  const isCurrentlyOpen = !cfg.menuEl.hidden;
  closeAllMultiFilters();
  if (isCurrentlyOpen) return;

  cfg.menuEl.hidden = false;
  cfg.btnEl.setAttribute("aria-expanded", "true");
  state.openFilterKey = filterKey;
  positionMultiFilterMenu(cfg.btnEl, cfg.menuEl);
}

function populateMultiFilter(filterKey, entries) {
  const cfg = getMultiFilterConfig(filterKey);
  if (!cfg?.menuEl) return;

  const selectedSet = state.filters[filterKey];
  const validValues = new Set(entries.map((item) => item.value));
  for (const val of Array.from(selectedSet)) {
    if (!validValues.has(val)) {
      selectedSet.delete(val);
    }
  }

  const fragment = document.createDocumentFragment();

  const allLabel = document.createElement("label");
  allLabel.className = "multi-filter-option is-all";

  const allCheckbox = document.createElement("input");
  allCheckbox.type = "checkbox";
  allCheckbox.checked = selectedSet.size === 0;

  const allText = document.createElement("span");
  allText.textContent = STRINGS.filterAllOption;

  allLabel.appendChild(allCheckbox);
  allLabel.appendChild(allText);
  fragment.appendChild(allLabel);

  const itemCheckboxes = [];

  allCheckbox.addEventListener("change", () => {
    selectedSet.clear();
    allCheckbox.checked = true;
    itemCheckboxes.forEach((cb) => {
      cb.checked = false;
    });
    updateMultiFilterTriggerLabel(filterKey);
    state.currentPage = 1;
    renderTable();
  });

  if (entries.length === 0) {
    const emptyDiv = document.createElement("div");
    emptyDiv.className = "multi-filter-empty";
    emptyDiv.textContent = STRINGS.filterEmptyOptions;
    fragment.appendChild(emptyDiv);
  } else {
    entries.forEach(({ value, label }) => {
      const optLabel = document.createElement("label");
      optLabel.className = "multi-filter-option";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = value;
      checkbox.checked = selectedSet.has(value);

      const textSpan = document.createElement("span");
      textSpan.textContent = label;
      textSpan.title = label;

      checkbox.addEventListener("change", () => {
        if (checkbox.checked) {
          selectedSet.add(value);
        } else {
          selectedSet.delete(value);
        }
        allCheckbox.checked = selectedSet.size === 0;
        updateMultiFilterTriggerLabel(filterKey);
        state.currentPage = 1;
        renderTable();
      });

      itemCheckboxes.push(checkbox);
      optLabel.appendChild(checkbox);
      optLabel.appendChild(textSpan);
      fragment.appendChild(optLabel);
    });
  }

  cfg.menuEl.replaceChildren(fragment);
  updateMultiFilterTriggerLabel(filterKey);
}

function renderFilterSelects() {
  // Truck, Forest, Kiln checkbox multi-filter options (ascending order)
  const buildCategoryEntries = (category, recordKey) => {
    const uniqueValues = new Set();
    state.options[category].forEach((opt) => {
      if (opt.value) uniqueValues.add(opt.value);
    });
    state.records.forEach((rec) => {
      if (rec[recordKey]) uniqueValues.add(rec[recordKey]);
    });
    return Array.from(uniqueValues)
      .sort((a, b) => NATURAL_COLLATOR.compare(a, b))
      .map((val) => ({ value: val, label: val }));
  };

  populateMultiFilter("truck", buildCategoryEntries("truck", "truck_number"));
  populateMultiFilter("forest", buildCategoryEntries("forest", "wood_forest"));
  populateMultiFilter("kiln", buildCategoryEntries("kiln", "kiln_number"));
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

    if (items.length === 0) {
      const emptyLi = document.createElement("li");
      emptyLi.className = "option-empty-item";
      emptyLi.textContent = STRINGS.optionEmptyList;
      listEl.replaceChildren(emptyLi);
      return;
    }

    const fragment = document.createDocumentFragment();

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
      delBtn.dataset.optionAction = "delete";
      delBtn.dataset.optionCategory = category;
      delBtn.dataset.optionId = String(item.id);
      delBtn.setAttribute("aria-label", `${STRINGS.btnDeleteOption} ${item.value}`);

      li.appendChild(span);
      li.appendChild(delBtn);
      fragment.appendChild(li);
    });

    listEl.replaceChildren(fragment);
  });
}

function renderSortIndicators() {
  dom.sortButtons.forEach((btn) => {
    const col = btn.getAttribute("data-sort-col");
    if (col === state.sort.column) {
      btn.setAttribute("data-sort-dir", state.sort.direction);
    } else {
      btn.removeAttribute("data-sort-dir");
    }
  });
}

function createTableStateRow(colSpan, { loading = false, title = "", desc = "" }) {
  const tr = document.createElement("tr");
  const td = document.createElement("td");
  td.colSpan = colSpan;
  td.className = "table-state-cell";

  const box = document.createElement("div");
  box.className = "state-box";

  if (loading) {
    const bar = document.createElement("div");
    bar.className = "skeleton-bar";
    box.appendChild(bar);
  } else if (title) {
    const titleEl = document.createElement("p");
    titleEl.className = "state-title";
    titleEl.textContent = title;
    box.appendChild(titleEl);
  }

  if (desc) {
    const descEl = document.createElement("p");
    descEl.className = "state-desc";
    descEl.textContent = desc;
    box.appendChild(descEl);
  }

  td.appendChild(box);
  tr.appendChild(td);
  return tr;
}

function renderTable() {
  if (!dom.recordsTbody) return;

  const filtersActive = hasActiveFilters();
  if (dom.clearFiltersBtn) dom.clearFiltersBtn.hidden = !filtersActive;
  if (dom.inlineClearFiltersBtn) dom.inlineClearFiltersBtn.hidden = !filtersActive;

  if (state.isLoading) {
    state.lastFilteredCount = 0;
    dom.recordsTbody.replaceChildren(
      createTableStateRow(7, { loading: true, desc: STRINGS.loadingRecordsText })
    );
    if (dom.recordsCountSummary) dom.recordsCountSummary.textContent = "";
    if (dom.tablePagination) dom.tablePagination.hidden = true;
    return;
  }

  const visibleRecords = getFilteredAndSortedRecords();
  state.lastFilteredCount = visibleRecords.length;

  if (dom.recordsCountSummary) {
    dom.recordsCountSummary.textContent = formatTemplate(STRINGS.tableCountTemplate, {
      total: state.records.length,
      filtered: visibleRecords.length,
    });
  }

  if (visibleRecords.length === 0) {
    if (dom.tablePagination) dom.tablePagination.hidden = true;
    dom.recordsTbody.replaceChildren(
      createTableStateRow(7, {
        title: state.records.length === 0 ? STRINGS.emptyStateTitle : STRINGS.filteredEmptyTitle,
        desc: state.records.length === 0 ? STRINGS.emptyStateDesc : STRINGS.filteredEmptyDesc,
      })
    );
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
    editBtn.dataset.recordAction = "edit";
    editBtn.dataset.recordId = String(record.id);

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "btn btn-danger-outline btn-xs";
    deleteBtn.textContent = STRINGS.btnDelete;
    deleteBtn.dataset.recordAction = "delete";
    deleteBtn.dataset.recordId = String(record.id);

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

  dom.recordsTbody.replaceChildren(fragment);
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

function renderPaginationBar({
  containerEl,
  infoEl,
  prevBtn,
  nextBtn,
  pagesEl,
  currentPage,
  totalVisible,
  totalPages,
  startIndex,
  endIndex,
  hideWhenPrinting = false,
  onSelectPage,
}) {
  if (!containerEl) return;

  if ((hideWhenPrinting && state.isPrinting) || totalVisible <= PAGE_SIZE) {
    containerEl.hidden = true;
    return;
  }

  containerEl.hidden = false;

  if (infoEl) {
    infoEl.textContent = STRINGS.paginationInfoTemplate
      .replace("{page}", String(currentPage))
      .replace("{totalPages}", String(totalPages))
      .replace("{start}", String(startIndex + 1))
      .replace("{end}", String(endIndex))
      .replace("{total}", String(totalVisible));
  }

  if (prevBtn) prevBtn.disabled = currentPage <= 1;
  if (nextBtn) nextBtn.disabled = currentPage >= totalPages;

  if (!pagesEl) return;
  const fragment = document.createDocumentFragment();
  const pageItems = getPaginationPageNumbers(currentPage, totalPages);

  pageItems.forEach((item) => {
    if (item === "...") {
      const span = document.createElement("span");
      span.className = "pagination-ellipsis";
      span.textContent = "…";
      fragment.appendChild(span);
      return;
    }

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `btn btn-secondary btn-sm pagination-page-btn${
      item === currentPage ? " is-active" : ""
    }`;
    btn.textContent = String(item);
    if (item === currentPage) {
      btn.setAttribute("aria-current", "page");
    }
    btn.addEventListener("click", () => {
      if (currentPage === item) return;
      onSelectPage(item);
    });
    fragment.appendChild(btn);
  });

  pagesEl.replaceChildren(fragment);
}

function renderPagination(totalVisible, totalPages, startIndex, endIndex) {
  renderPaginationBar({
    containerEl: dom.tablePagination,
    infoEl: dom.paginationInfo,
    prevBtn: dom.paginationPrevBtn,
    nextBtn: dom.paginationNextBtn,
    pagesEl: dom.paginationPages,
    currentPage: state.currentPage,
    totalVisible,
    totalPages,
    startIndex,
    endIndex,
    hideWhenPrinting: true,
    onSelectPage: (page) => {
      state.currentPage = page;
      renderTable();
      dom.recordsSection?.scrollIntoView({ behavior: "smooth", block: "start" });
    },
  });
}

function getPaidRecords() {
  return state.records
    .filter((rec) => {
      const rem = (rec.remarks || "").trim();
      return rem.startsWith("ရှင်းပြီး") || rem.includes("ရှင်ပြီး");
    })
    .sort(compareRecordsByDateDesc);
}

function renderPaidTable() {
  if (!dom.paidRecordsTbody) return;

  if (state.isLoading) {
    state.lastPaidCount = 0;
    dom.paidRecordsTbody.replaceChildren(
      createTableStateRow(4, { loading: true, desc: STRINGS.loadingRecordsText })
    );
    if (dom.paidCountSummary) dom.paidCountSummary.textContent = "";
    if (dom.paidTablePagination) dom.paidTablePagination.hidden = true;
    return;
  }

  const paidRecords = getPaidRecords();
  state.lastPaidCount = paidRecords.length;

  if (dom.paidCountSummary) {
    dom.paidCountSummary.textContent = formatTemplate(STRINGS.tableCountTemplate, {
      total: state.records.length,
      filtered: paidRecords.length,
    });
  }

  if (paidRecords.length === 0) {
    if (dom.paidTablePagination) dom.paidTablePagination.hidden = true;
    dom.paidRecordsTbody.replaceChildren(
      createTableStateRow(4, {
        title: STRINGS.emptyStateTitle,
        desc: STRINGS.paidEmptyStateDesc,
      })
    );
    return;
  }

  const totalVisible = paidRecords.length;
  const totalPages = Math.max(1, Math.ceil(totalVisible / PAGE_SIZE));
  if (state.paidCurrentPage > totalPages) {
    state.paidCurrentPage = totalPages;
  } else if (state.paidCurrentPage < 1) {
    state.paidCurrentPage = 1;
  }

  const startIndex = (state.paidCurrentPage - 1) * PAGE_SIZE;
  const endIndex = Math.min(startIndex + PAGE_SIZE, totalVisible);
  const pageRecords = paidRecords.slice(startIndex, endIndex);

  renderPaidPagination(totalVisible, totalPages, startIndex, endIndex);

  const fragment = document.createDocumentFragment();

  pageRecords.forEach((record, index) => {
    const tr = document.createElement("tr");

    const tdNo = document.createElement("td");
    tdNo.className = "tabular-cell col-no";
    tdNo.setAttribute("data-label", STRINGS.colNo);
    tdNo.textContent = String(startIndex + index + 1);

    const tdDate = document.createElement("td");
    tdDate.className = "tabular-cell col-date";
    tdDate.setAttribute("data-label", STRINGS.colDate);
    tdDate.textContent = formatDisplayDate(record.record_date);

    const tdForest = document.createElement("td");
    tdForest.className = "col-forest";
    tdForest.setAttribute("data-label", STRINGS.colForest);
    tdForest.textContent = record.wood_forest || "";

    const tdRemarks = document.createElement("td");
    tdRemarks.className = "col-remarks remarks-text";
    tdRemarks.setAttribute("data-label", STRINGS.colRemarks);
    tdRemarks.textContent = record.remarks || "";

    tr.appendChild(tdNo);
    tr.appendChild(tdDate);
    tr.appendChild(tdForest);
    tr.appendChild(tdRemarks);

    fragment.appendChild(tr);
  });

  dom.paidRecordsTbody.replaceChildren(fragment);
}

function renderPaidPagination(totalVisible, totalPages, startIndex, endIndex) {
  renderPaginationBar({
    containerEl: dom.paidTablePagination,
    infoEl: dom.paidPaginationInfo,
    prevBtn: dom.paidPaginationPrevBtn,
    nextBtn: dom.paidPaginationNextBtn,
    pagesEl: dom.paidPaginationPages,
    currentPage: state.paidCurrentPage,
    totalVisible,
    totalPages,
    startIndex,
    endIndex,
    onSelectPage: (page) => {
      state.paidCurrentPage = page;
      renderPaidTable();
      dom.paidSection?.scrollIntoView({ behavior: "smooth", block: "start" });
    },
  });
}

// =============================================================================
// Modals (Edit & Delete Confirmation)
// =============================================================================

function restoreModalFocus() {
  const el = state.lastFocusedElement;
  state.lastFocusedElement = null;
  if (el && typeof el.focus === "function" && document.contains(el)) {
    el.focus();
  }
}

function openEditModal(record) {
  if (!dom.editModal) return;

  state.lastFocusedElement = document.activeElement;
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
  restoreModalFocus();
}

function openConfirmModal(message, onConfirm, options = {}) {
  if (!dom.confirmModal) return;
  const {
    title = STRINGS.confirmModalTitle,
    confirmLabel = STRINGS.btnConfirmDelete,
    isDanger = true,
  } = options;

  state.lastFocusedElement = document.activeElement;
  if (dom.confirmModalTitle) dom.confirmModalTitle.textContent = title;
  dom.confirmMessage.textContent = message;
  dom.confirmModalProceed.textContent = confirmLabel;
  dom.confirmModalProceed.classList.toggle("btn-danger", isDanger);
  dom.confirmModalProceed.classList.toggle("btn-primary", !isDanger);

  state.pendingConfirmAction = onConfirm;
  dom.confirmModal.hidden = false;
  dom.confirmModalProceed.focus();
}

function closeConfirmModal() {
  if (dom.confirmModal) {
    dom.confirmModal.hidden = true;
  }
  state.pendingConfirmAction = null;
  restoreModalFocus();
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
    if (state.filters.truck.size > 0) {
      activeParts.push(`${STRINGS.colTruck}: ${Array.from(state.filters.truck).join(", ")}`);
    }
    if (state.filters.forest.size > 0) {
      activeParts.push(`${STRINGS.colForest}: ${Array.from(state.filters.forest).join(", ")}`);
    }
    if (state.filters.kiln.size > 0) {
      activeParts.push(`${STRINGS.colKiln}: ${Array.from(state.filters.kiln).join(", ")}`);
    }
    if (state.filters.remarks.trim()) {
      activeParts.push(`${STRINGS.colRemarks}: ${state.filters.remarks.trim()}`);
    }

    dom.printActiveFilters.textContent =
      activeParts.length > 0 ? activeParts.join(" | ") : STRINGS.printNoFiltersText;
  }
}

function handlePrintPdf() {
  window.print();
}

// =============================================================================
// Helpers & Notifications
// =============================================================================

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

    if (!isValidISODate(record_date) || !truck_number || !wood_forest || !kiln_number) {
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
      state.paidCurrentPage = 1;

      renderFilterSelects();
      renderTable();
      renderPaidTable();
      showToast(STRINGS.msgRecordAdded, "success");
    } catch {
      // Error toast already displayed by createRecord
    } finally {
      dom.addSubmitBtn.disabled = false;
    }
  });

  // Exact Date Filter
  dom.filterDate?.addEventListener("change", () => {
    const val = dom.filterDate.value || "";
    state.filters.date = val;
    if (val) {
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

  // Checkbox Multi-Select Column Dropdown Filters (Truck, Forest, Kiln)
  dom.filterTruckBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleMultiFilter("truck");
  });
  dom.filterForestBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleMultiFilter("forest");
  });
  dom.filterKilnBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleMultiFilter("kiln");
  });

  document.addEventListener("click", (e) => {
    if (!state.openFilterKey) return;
    if (!e.target.closest(".multi-filter")) {
      closeAllMultiFilters();
    }
  });

  window.addEventListener("resize", () => {
    if (!state.openFilterKey) return;
    const cfg = getMultiFilterConfig(state.openFilterKey);
    if (cfg?.btnEl && cfg?.menuEl && !cfg.menuEl.hidden) {
      positionMultiFilterMenu(cfg.btnEl, cfg.menuEl);
    }
  });

  window.addEventListener(
    "scroll",
    (e) => {
      if (!state.openFilterKey) return;
      if (e.target instanceof Element && e.target.closest(".multi-filter-menu")) return;
      closeAllMultiFilters();
    },
    true
  );

  // Remarks Column Textbox Search Filter (debounced for faster typing response)
  let remarksDebounceTimer = null;
  dom.filterRemarks?.addEventListener("input", () => {
    clearTimeout(remarksDebounceTimer);
    remarksDebounceTimer = setTimeout(() => {
      state.filters.remarks = dom.filterRemarks.value || "";
      state.currentPage = 1;
      renderTable();
    }, REMARKS_DEBOUNCE_MS);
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
    clearTimeout(remarksDebounceTimer);
    state.filters = {
      date: "",
      dateStart: "",
      dateEnd: "",
      truck: new Set(),
      forest: new Set(),
      kiln: new Set(),
      remarks: "",
    };
    if (dom.filterDate) dom.filterDate.value = "";
    if (dom.filterRemarks) dom.filterRemarks.value = "";
    if (dom.filterDateStart) {
      dom.filterDateStart.value = "";
      dom.filterDateStart.removeAttribute("max");
    }
    if (dom.filterDateEnd) {
      dom.filterDateEnd.value = "";
      dom.filterDateEnd.removeAttribute("min");
    }
    closeAllMultiFilters();
    renderFilterSelects();
    state.currentPage = 1;
    renderTable();
  };

  dom.clearFiltersBtn?.addEventListener("click", clearAllFilters);
  dom.inlineClearFiltersBtn?.addEventListener("click", clearAllFilters);

  // Delegated Row Actions (Edit / Delete) on Records Table
  dom.recordsTbody?.addEventListener("click", (e) => {
    const btn = e.target instanceof Element ? e.target.closest("button[data-record-action]") : null;
    if (!btn) return;
    const action = btn.dataset.recordAction;
    const id = btn.dataset.recordId;
    const record = state.records.find((r) => String(r.id) === id);
    if (!record) return;

    if (action === "edit") {
      openEditModal(record);
    } else if (action === "delete") {
      openConfirmModal(STRINGS.confirmDeleteRecordText, async () => {
        await deleteRecord(record.id);
        renderFilterSelects();
        renderTable();
        renderPaidTable();
        showToast(STRINGS.msgRecordDeleted, "success");
      });
    }
  });

  // Delegated Delete Actions on Option Management Lists
  [dom.listOptionTruck, dom.listOptionForest, dom.listOptionKiln].forEach((listEl) => {
    listEl?.addEventListener("click", (e) => {
      const btn = e.target instanceof Element ? e.target.closest("button[data-option-action='delete']") : null;
      if (!btn) return;
      const category = btn.dataset.optionCategory;
      const id = btn.dataset.optionId;
      if (!category || !VALID_OPTION_CATEGORIES.includes(category)) return;
      const item = state.options[category].find((opt) => String(opt.id) === id);
      if (!item) return;

      openConfirmModal(
        formatTemplate(STRINGS.confirmDeleteOptionText, { value: item.value }),
        async () => {
          await deleteOption(category, item.id);
          renderAll();
          showToast(formatTemplate(STRINGS.msgOptionDeleted, { value: item.value }), "success");
        }
      );
    });
  });

  // Pagination Previous / Next Controls
  dom.paginationPrevBtn?.addEventListener("click", () => {
    if (state.currentPage <= 1) return;
    state.currentPage -= 1;
    renderTable();
    dom.recordsSection?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  dom.paginationNextBtn?.addEventListener("click", () => {
    const totalPages = Math.max(1, Math.ceil(state.lastFilteredCount / PAGE_SIZE));
    if (state.currentPage >= totalPages) return;
    state.currentPage += 1;
    renderTable();
    dom.recordsSection?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  // Paid Table Pagination Previous / Next Controls
  dom.paidPaginationPrevBtn?.addEventListener("click", () => {
    if (state.paidCurrentPage <= 1) return;
    state.paidCurrentPage -= 1;
    renderPaidTable();
    dom.paidSection?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  dom.paidPaginationNextBtn?.addEventListener("click", () => {
    const totalPages = Math.max(1, Math.ceil(state.lastPaidCount / PAGE_SIZE));
    if (state.paidCurrentPage >= totalPages) return;
    state.paidCurrentPage += 1;
    renderPaidTable();
    dom.paidSection?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  // Column Sorting
  dom.sortButtons.forEach((btn) => {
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

  // Collapsible Panels (Collapsed by Default)
  const bindCollapsiblePanel = (headerEl, btnEl, labelEl, bodyEl) => {
    headerEl?.addEventListener("click", () => {
      if (!bodyEl || !btnEl) return;
      const willExpand = bodyEl.hidden;
      bodyEl.hidden = !willExpand;
      btnEl.setAttribute("aria-expanded", String(willExpand));
      if (labelEl) {
        labelEl.textContent = willExpand
          ? STRINGS.btnCollapseOptions
          : STRINGS.btnExpandOptions;
      }
    });
  };

  bindCollapsiblePanel(
    dom.manageOptionsHeader,
    dom.toggleOptionsBtn,
    dom.toggleOptionsLabel,
    dom.manageOptionsBody
  );
  bindCollapsiblePanel(
    dom.backupRestoreHeader,
    dom.toggleBackupBtn,
    dom.toggleBackupLabel,
    dom.backupRestoreBody
  );

  // Backup & Restore Actions
  dom.backupDownloadBtn?.addEventListener("click", handleDownloadBackup);
  dom.backupRestoreBtn?.addEventListener("click", () => {
    dom.backupRestoreInput?.click();
  });
  dom.backupRestoreInput?.addEventListener("change", async (e) => {
    const input = e.target;
    const file = input?.files?.[0];
    if (!file) return;

    if (dom.backupRestoreBtn) dom.backupRestoreBtn.disabled = true;
    try {
      await handleRestoreBackupFile(file);
    } finally {
      if (dom.backupRestoreBtn) dom.backupRestoreBtn.disabled = false;
      input.value = "";
    }
  });

  // Google Sheets Backup Sync Actions
  dom.gsheetSignInBtn?.addEventListener("click", handleSheetsSignIn);
  dom.gsheetSignOutBtn?.addEventListener("click", handleSheetsSignOut);
  dom.gsheetConnectForm?.addEventListener("submit", handleSheetsConnect);
  dom.gsheetCreateBtn?.addEventListener("click", handleSheetsCreateNew);
  dom.gsheetSyncBtn?.addEventListener("click", handleSheetsSyncRequest);
  dom.gsheetRestoreBtn?.addEventListener("click", handleSheetsRestoreRequest);

  // Dropdown Options Management Forms (Under Table)
  document.querySelectorAll(".option-add-form").forEach((form) => {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();

      const category = form.getAttribute("data-category");
      const input = form.querySelector("input");
      const submitBtn = form.querySelector('button[type="submit"]');
      if (!category || !VALID_OPTION_CATEGORIES.includes(category) || !input) return;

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
        showToast(formatTemplate(STRINGS.msgDuplicateOption, { value }), "error");
        input.focus();
        return;
      }

      if (submitBtn) submitBtn.disabled = true;
      try {
        await createOption(category, value);
        input.value = "";
        renderAll();
        showToast(formatTemplate(STRINGS.msgOptionAdded, { value }), "success");
      } catch {
        // Error toast already displayed by createOption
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

    if (!id || !isValidISODate(record_date) || !truck_number || !wood_forest || !kiln_number) {
      showToast(STRINGS.msgFillRequiredFields, "error");
      return;
    }

    if (dom.editSaveBtn) dom.editSaveBtn.disabled = true;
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
      renderPaidTable();
      showToast(STRINGS.msgRecordUpdated, "success");
    } catch {
      // Error toast already displayed by updateRecord
    } finally {
      if (dom.editSaveBtn) dom.editSaveBtn.disabled = false;
    }
  });

  dom.editModalClose?.addEventListener("click", closeEditModal);
  dom.editModalCancel?.addEventListener("click", closeEditModal);
  dom.editModal?.addEventListener("click", (e) => {
    if (e.target === dom.editModal) closeEditModal();
  });

  // Confirm Modal Events
  dom.confirmModalProceed?.addEventListener("click", async () => {
    if (state.isConfirmRunning || typeof state.pendingConfirmAction !== "function") return;
    state.isConfirmRunning = true;
    dom.confirmModalProceed.disabled = true;
    try {
      await state.pendingConfirmAction();
      closeConfirmModal();
    } catch {
      // Mutation helpers already show error toast; close dialog to avoid stale state
      closeConfirmModal();
    } finally {
      state.isConfirmRunning = false;
      dom.confirmModalProceed.disabled = false;
    }
  });

  dom.confirmModalClose?.addEventListener("click", closeConfirmModal);
  dom.confirmModalCancel?.addEventListener("click", closeConfirmModal);
  dom.confirmModal?.addEventListener("click", (e) => {
    if (e.target === dom.confirmModal) closeConfirmModal();
  });

  // Close Modals & Open Filter Menus on Escape Key
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (state.openFilterKey) closeAllMultiFilters();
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
    if (state.isPrinting) return;
    closeAllMultiFilters();
    state.isPrinting = true;
    preparePrintReport();
    renderTable();
  });
  window.addEventListener("afterprint", () => {
    if (!state.isPrinting) return;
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
  loadSheetsMeta();
  renderSheetsState();
  initSheetsAuth(
    (user) => {
      state.sheets.user = user;
      state.sheets.isSignedIn = true;
      renderSheetsState();
    },
    () => {
      state.sheets.user = null;
      state.sheets.isSignedIn = false;
      renderSheetsState();
    }
  );
  bindEvents();
  loadInitialData();

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }
}

init();
