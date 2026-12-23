/**
 * google-sheets.js
 * -----------------------------------------------------------------------------
 * Firebase Auth + Google Sheets API v4 backup sync helper.
 * Access tokens are cached STRICTLY in memory and cleared on sign-out or 401.
 * Only non-sensitive spreadsheet metadata is persisted by the caller.
 * -----------------------------------------------------------------------------
 */

import { initializeApp } from "firebase/app";
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
} from "firebase/auth";
import firebaseConfig from "./firebase-applet-config.json";

const SCOPES = ["https://www.googleapis.com/auth/spreadsheets"];

const SHEETS_API_BASE = "https://sheets.googleapis.com/v4/spreadsheets";
const RECORDS_TAB = "Records";
const OPTIONS_TAB = "Options";
const RECORDS_HEADERS = ["id", "record_date", "truck_number", "wood_forest", "kiln_number", "remarks"];
const OPTIONS_HEADERS = ["id", "category", "value"];
const SPREADSHEET_ID_PATTERN = /^[a-zA-Z0-9_-]{10,}$/;
const SHEETS_TIMEOUT_MS = 20000;

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({ prompt: "select_account" });

// Strict in-memory token cache (never persisted to localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken = null;

function createApiError(message, status = 0) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export function initSheetsAuth(onAuthSuccess, onAuthFailure) {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure(user);
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure(null);
    }
  });
}

export async function signInWithGoogleSheets() {
  if (isSigningIn) return null;
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw createApiError("Missing Google Sheets access token", 401);
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function signOutGoogleSheets() {
  cachedAccessToken = null;
  await auth.signOut();
}

export function getSheetsAccessToken() {
  return cachedAccessToken;
}

export function clearSheetsAccessToken() {
  cachedAccessToken = null;
}

/**
 * Extracts a spreadsheet ID from either a full Google Sheets URL or a raw ID.
 * Returns empty string if the input is not a valid spreadsheet reference.
 */
export function extractSpreadsheetId(rawInput) {
  const trimmed = (rawInput || "").toString().trim();
  if (!trimmed) return "";

  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,})/);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1];
  }

  if (SPREADSHEET_ID_PATTERN.test(trimmed)) {
    return trimmed;
  }

  return "";
}

function assertValidSpreadsheetId(rawId) {
  const cleanId = extractSpreadsheetId(rawId);
  if (!cleanId) {
    throw createApiError("Invalid spreadsheet ID", 400);
  }
  return cleanId;
}

export function getSpreadsheetUrl(spreadsheetId) {
  const cleanId = extractSpreadsheetId(spreadsheetId);
  if (!cleanId) return "#";
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(cleanId)}/edit`;
}

async function sheetsFetch(url, options = {}) {
  const token = cachedAccessToken;
  if (!token) {
    throw createApiError("Not signed in to Google Sheets", 401);
  }

  const headers = {
    Authorization: `Bearer ${token}`,
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(options.headers || {}),
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), SHEETS_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: options.method || "GET",
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    if (!response.ok) {
      const errBody = await response.json().catch(() => null);
      const errMsg = errBody?.error?.message || `Google Sheets HTTP ${response.status}`;
      throw createApiError(errMsg, response.status);
    }

    if (response.status === 204) {
      return null;
    }

    return response.json();
  } catch (err) {
    if (err?.name === "AbortError") {
      throw createApiError("Google Sheets request timed out", 408);
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function fetchSpreadsheetMeta(spreadsheetId) {
  const cleanId = assertValidSpreadsheetId(spreadsheetId);
  const fields = "spreadsheetId,properties.title,sheets.properties(sheetId,title,gridProperties.rowCount)";
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(cleanId)}?fields=${encodeURIComponent(fields)}`;
  const data = await sheetsFetch(url);
  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || cleanId,
    sheets: Array.isArray(data.sheets) ? data.sheets.map((s) => s.properties).filter(Boolean) : [],
  };
}

export async function createBackupSpreadsheet(title) {
  const safeTitle = String(title || "").trim() || "Backup";
  const data = await sheetsFetch(SHEETS_API_BASE, {
    method: "POST",
    body: {
      properties: { title: safeTitle },
      sheets: [
        { properties: { title: RECORDS_TAB, gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: OPTIONS_TAB, gridProperties: { frozenRowCount: 1 } } },
      ],
    },
  });

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || safeTitle,
    sheets: Array.isArray(data.sheets) ? data.sheets.map((s) => s.properties).filter(Boolean) : [],
  };
}

async function ensureBackupTabs(spreadsheetId, existingSheets) {
  const existingTitles = new Set((existingSheets || []).map((s) => s.title));
  const requests = [];

  if (!existingTitles.has(RECORDS_TAB)) {
    requests.push({
      addSheet: {
        properties: { title: RECORDS_TAB, gridProperties: { frozenRowCount: 1 } },
      },
    });
  }

  if (!existingTitles.has(OPTIONS_TAB)) {
    requests.push({
      addSheet: {
        properties: { title: OPTIONS_TAB, gridProperties: { frozenRowCount: 1 } },
      },
    });
  }

  if (requests.length > 0) {
    await sheetsFetch(`${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, {
      method: "POST",
      body: { requests },
    });
  }
}

export async function writeBackupToSpreadsheet(spreadsheetId, records, options) {
  const cleanId = assertValidSpreadsheetId(spreadsheetId);
  const meta = await fetchSpreadsheetMeta(cleanId);
  await ensureBackupTabs(cleanId, meta.sheets);

  const recordRows = [RECORDS_HEADERS];
  for (const rec of records || []) {
    recordRows.push([
      rec?.id !== undefined && rec?.id !== null ? String(rec.id) : "",
      (rec?.record_date || "").toString(),
      (rec?.truck_number || "").toString(),
      (rec?.wood_forest || "").toString(),
      (rec?.kiln_number || "").toString(),
      (rec?.remarks || "").toString(),
    ]);
  }

  const optionRows = [OPTIONS_HEADERS];
  const categories = ["truck", "forest", "kiln"];
  for (const cat of categories) {
    const list = Array.isArray(options?.[cat]) ? options[cat] : [];
    for (const opt of list) {
      optionRows.push([
        opt?.id !== undefined && opt?.id !== null ? String(opt.id) : "",
        cat,
        (opt?.value || "").toString(),
      ]);
    }
  }

  // Write fresh snapshot FIRST with RAW so a mid-sync failure never wipes prior backup data
  // and formula-like strings stay literal text rather than executing as formulas.
  await sheetsFetch(`${SHEETS_API_BASE}/${encodeURIComponent(cleanId)}/values:batchUpdate`, {
    method: "POST",
    body: {
      valueInputOption: "RAW",
      data: [
        { range: `'${RECORDS_TAB}'!A1`, values: recordRows },
        { range: `'${OPTIONS_TAB}'!A1`, values: optionRows },
      ],
    },
  });

  // Clear only trailing stale rows beyond the newly written snapshot
  const sheetRowCounts = new Map(
    meta.sheets.map((s) => [s.title, Number(s.gridProperties?.rowCount) || 0])
  );
  const trailingRanges = [];
  const recordsGridRows = sheetRowCounts.get(RECORDS_TAB) || 0;
  const optionsGridRows = sheetRowCounts.get(OPTIONS_TAB) || 0;
  if (recordsGridRows > recordRows.length) {
    trailingRanges.push(`'${RECORDS_TAB}'!A${recordRows.length + 1}:F${recordsGridRows}`);
  }
  if (optionsGridRows > optionRows.length) {
    trailingRanges.push(`'${OPTIONS_TAB}'!A${optionRows.length + 1}:C${optionsGridRows}`);
  }

  if (trailingRanges.length > 0) {
    await sheetsFetch(`${SHEETS_API_BASE}/${encodeURIComponent(cleanId)}/values:batchClear`, {
      method: "POST",
      body: { ranges: trailingRanges },
    });
  }

  return {
    spreadsheetId: meta.spreadsheetId,
    title: meta.title,
    recordsCount: recordRows.length - 1,
    optionsCount: optionRows.length - 1,
  };
}

export async function readBackupFromSpreadsheet(spreadsheetId) {
  const cleanId = assertValidSpreadsheetId(spreadsheetId);
  const meta = await fetchSpreadsheetMeta(cleanId);
  const existingTitles = new Set(meta.sheets.map((s) => s.title));
  const ranges = [];

  if (existingTitles.has(RECORDS_TAB)) {
    ranges.push(`'${RECORDS_TAB}'!A:F`);
  }
  if (existingTitles.has(OPTIONS_TAB)) {
    ranges.push(`'${OPTIONS_TAB}'!A:C`);
  }

  if (ranges.length === 0) {
    return {
      title: meta.title,
      records: [],
      options: { truck: [], forest: [], kiln: [] },
      hasTabs: false,
    };
  }

  const query = ranges.map((r) => `ranges=${encodeURIComponent(r)}`).join("&");
  const data = await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(cleanId)}/values:batchGet?${query}&valueRenderOption=FORMATTED_VALUE`
  );

  const valueRanges = Array.isArray(data.valueRanges) ? data.valueRanges : [];
  const records = [];
  const options = { truck: [], forest: [], kiln: [] };

  const getColIndex = (header, name, fallback) => {
    const idx = header.indexOf(name);
    return idx >= 0 ? idx : fallback;
  };

  for (const vr of valueRanges) {
    const rawTab = (vr.range || "").split("!")[0];
    const tabName = rawTab.replace(/^'|'$/g, "").replace(/''/g, "'");
    const rows = Array.isArray(vr.values) ? vr.values : [];
    if (rows.length <= 1) continue; // header only or empty

    const header = rows[0].map((h) => String(h || "").trim().toLowerCase());

    if (tabName === RECORDS_TAB) {
      const iId = getColIndex(header, "id", 0);
      const iDate = getColIndex(header, "record_date", 1);
      const iTruck = getColIndex(header, "truck_number", 2);
      const iForest = getColIndex(header, "wood_forest", 3);
      const iKiln = getColIndex(header, "kiln_number", 4);
      const iRemarks = getColIndex(header, "remarks", 5);

      for (let r = 1; r < rows.length; r += 1) {
        const row = rows[r];
        if (!Array.isArray(row) || row.length === 0) continue;
        const record_date = String(row[iDate] ?? "").trim();
        const truck_number = String(row[iTruck] ?? "").trim();
        const wood_forest = String(row[iForest] ?? "").trim();
        const kiln_number = String(row[iKiln] ?? "").trim();
        const remarks = String(row[iRemarks] ?? "").trim();
        if (!record_date || !truck_number || !wood_forest || !kiln_number) continue;

        const idRaw = String(row[iId] ?? "").trim();
        records.push({
          ...(idRaw ? { id: idRaw } : {}),
          record_date,
          truck_number,
          wood_forest,
          kiln_number,
          remarks,
        });
      }
    } else if (tabName === OPTIONS_TAB) {
      const iCat = getColIndex(header, "category", 1);
      const iVal = getColIndex(header, "value", 2);

      for (let r = 1; r < rows.length; r += 1) {
        const row = rows[r];
        if (!Array.isArray(row) || row.length === 0) continue;
        const cat = String(row[iCat] ?? "").trim().toLowerCase();
        const val = String(row[iVal] ?? "").trim();
        if (!val || !options[cat]) continue;
        options[cat].push({ value: val });
      }
    }
  }

  return {
    title: meta.title,
    records,
    options,
    hasTabs: true,
  };
}
