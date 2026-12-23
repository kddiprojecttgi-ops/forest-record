/**
 * strings.js
 * -----------------------------------------------------------------------------
 * Centralized UI text strings for the Lime Kiln Record application.
 * Edit any value below to customize labels, headings, placeholders,
 * buttons, or notification messages without modifying application logic.
 * -----------------------------------------------------------------------------
 */

export const STRINGS = {
  // Page & Brand Header
  appTitle: "ထင်းကားမှတ်တမ်းစာရင်း",
  brandName: "ထင်းကားမှတ်တမ်း",

  // Top Navigation Links
  navAddRecord: "မှတ်တမ်းထည့်ရန်",
  navRecordsTable: "ထင်းကားမှတ်တမ်း",
  navPaidTable: "ငွေရှင်းပြီးမှတ်တမ်း",
  navManageOptions: "စာရင်းစီမံရန်",
  bottomAddRecord: "မှတ်တမ်းအသစ် ထည့်သွင်းရန်",
  btnReloadPage: "ပြန်လည်စတင်မည်",
  btnPrintPdf: "PDF ထုတ်ရန်",

  // Month abbreviations used for Date format: DD-MMM-YYYY (e.g. 20-Jan-2026)
  monthNamesShort: [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ],

  // Add New Record Form (Above Table)
  addRecordSectionTitle: "မှတ်တမ်းအသစ် ထည့်သွင်းရန်",
  addRecordSectionDesc: "နေ့စဉ်ထင်းတင်ကားနှင့် ဖိုအချက်အလက်များကို ဖြည့်သွင်းပါ",
  labelFormDate: "ရက်စွဲ",
  labelFormTruck: "ကားနံပါတ်",
  labelFormForest: "ထင်းတော",
  labelFormKiln: "ဖိုနံပါတ်",
  labelFormRemarks: "မှတ်ချက်",
  labelOptionalTag: "(မထည့်လည်းရ)",
  placeholderSelectTruck: "ကားနံပါတ် ရွေးချယ်ပါ",
  placeholderSelectForest: "ထင်းတော ရွေးချယ်ပါ",
  placeholderSelectKiln: "ဖိုနံပါတ် ရွေးချယ်ပါ",
  placeholderRemarks: "မှတ်ချက် ရေးသားရန် (လိုအပ်ပါက)",
  btnAddRecord: "သိမ်းဆည်းမည်",

  // Table Section & Column Headers
  tableSectionTitle: "ထင်းကား မှတ်တမ်းဇယား",
  paidTableSectionTitle: "ငွေရှင်းမှတ်တမ်း",
  tableCountTemplate: "စုစုပေါင်း {total} ခုမှ {filtered} ခု ပြသထားသည်",
  paginationPrev: "ယခင်စာမျက်နှာ",
  paginationNext: "နောက်စာမျက်နှာ",
  paginationInfoTemplate: "စာမျက်နှာ {page} / {totalPages} ({start}–{end} / {total} ခု)",
  btnClearFilters: "စစ်ထုတ်မှု ရှင်းမည်",

  // Exact Table Column Titles
  colNo: "No",
  colDate: "နေ့စွဲ",
  colTruck: "ကားနံပါတ်",
  colForest: "ထင်းတော",
  colKiln: "ဖိုနံပါတ်",
  colRemarks: "မှတ်ချက်",
  colActions: "လုပ်ဆောင်ချက်",

  // Column Filter Dropdown Labels
  filterAllOption: "အားလုံး",
  filterSelectedCountTemplate: "{count} ခု ရွေးထား",
  filterEmptyOptions: "စာရင်းမရှိပါ",
  filterRemarksPlaceholder: "မှတ်ချက် ရှာရန်...",
  filterStartDateLabel: "မှ",
  filterEndDateLabel: "ထိ",

  // Row Actions
  btnEdit: "ပြင်ဆင်ရန်",
  btnDelete: "ဖျက်ရန်",
  emptyRemarksFallback: "—",

  // Empty & Loading States
  loadingRecordsText: "မှတ်တမ်းများ ခေါ်ယူနေပါသည်...",
  emptyStateTitle: "မှတ်တမ်း မရှိသေးပါ",
  emptyStateDesc: "အထက်ပါ ဖောင်မှတစ်ဆင့် ထင်းကားမှတ်တမ်းအသစ် ထည့်သွင်းနိုင်ပါသည်။",
  paidEmptyStateDesc: "ငွေရှင်းပြီး (ရှင်းပြီး / ရှင်ပြီး) မှတ်တမ်း မရှိသေးပါ။",
  filteredEmptyTitle: "ရှာဖွေမှုနှင့် ကိုက်ညီသော မှတ်တမ်း မတွေ့ပါ",
  filteredEmptyDesc: "စစ်ထုတ်ထားသော စာသားများကို ပြန်လည်ရှင်းလင်းပြီး ထပ်မံကြည့်ရှုပါ။",

  // Dropdown Options Management Form (Under Table)
  optionsSectionTitle: "ရွေးချယ်မှုစာရင်းများ စီမံခန့်ခွဲရန်",
  optionsSectionDesc: "အထက်ပါ ဇယားဖောင်တွင် ရွေးချယ်အသုံးပြုမည့် ကားနံပါတ်၊ ထင်းတောနှင့် ဖိုနံပါတ်များကို ထည့်သွင်း/ဖျက်သိမ်းနိုင်ပါသည်",

  optionTitleTruck: "ကားနံပါတ်",
  optionPlaceholderTruck: "ကားနံပါတ်အသစ် (ဥပမာ 5K-1234)",
  optionTitleForest: "ထင်းတော",
  optionPlaceholderForest: "ထင်းတောအမည်အသစ်",
  optionTitleKiln: "ဖိုနံပါတ်",
  optionPlaceholderKiln: "ဖိုနံပါတ်အသစ် (ဥပမာ ဖို-၁)",

  btnAddOption: "ထည့်မည်",
  btnDeleteOption: "ဖျက်",
  btnExpandOptions: "ဖွင့်ရန်",
  btnCollapseOptions: "ပိတ်ရန်",
  optionEmptyList: "စာရင်းမရှိသေးပါ",
  optionCountSuffix: "ခု",

  // Backup & Restore Section
  backupSectionTitle: "Backup နှင့် Restore",
  backupSectionDesc: "မှတ်တမ်းများနှင့် ရွေးချယ်မှုစာရင်းများကို Google Sheets သို့မဟုတ် JSON ဖိုင်ဖြင့် သိမ်းဆည်းခြင်းနှင့် ပြန်လည်ထည့်သွင်းခြင်း",
  backupDownloadDesc: "ထင်းကားမှတ်တမ်းများနှင့် ရွေးချယ်မှုစာရင်းများ (ကားနံပါတ်၊ ထင်းတော၊ ဖိုနံပါတ်) အားလုံးကို Portable JSON ဖိုင်တစ်ခုတည်းအဖြစ် ဒေါင်းလုဒ်ဆွဲ သိမ်းဆည်းနိုင်ပါသည်။",
  btnDownloadBackup: "Backup ဖိုင် အပြည့်အစုံ ဒေါင်းလုဒ်ဆွဲမည်",
  backupRestoreDesc: "ယခင်ထုတ်ယူသိမ်းဆည်းထားသော JSON backup ဖိုင်ကို ရွေးချယ်ပါ။ ထပ်နေသော မှတ်တမ်းများကို အလိုအလျောက် ကျော်သွားပါမည်။",
  btnRestoreBackup: "Backup ဖိုင်မှ ပြန်လည်ထည့်သွင်းမည်",
  backupSupabaseNote: "PostgreSQL အတွက် အလိုအလျောက် Backup စနစ်များနှင့် point-in-time recovery ကို Supabase project dashboard တွင် သီးခြားစီမံခန့်ခွဲနိုင်ပါသည်။",

  // Google Sheets Backup Sync
  gsheetSectionTitle: "Google Sheets Backup Sync",
  gsheetSignedOutDesc: "Google အကောင့်ဖြင့် ချိတ်ဆက်ပြီး မှတ်တမ်းများနှင့် ရွေးချယ်မှုစာရင်းများကို Google Sheets သို့ Backup သိမ်းဆည်းခြင်း၊ ပြန်လည်ရယူခြင်း ပြုလုပ်နိုင်ပါသည်။",
  gsheetSignOutBtn: "အကောင့်ထွက်မည်",
  gsheetConnectedAccountLabel: "ချိတ်ဆက်ထားသော အကောင့်",
  gsheetPlaceholderInput: "Google Sheet URL သို့မဟုတ် Spreadsheet ID ထည့်ပါ",
  gsheetBtnConnect: "ချိတ်ဆက်မည်",
  gsheetBtnCreateNew: "Sheet အသစ် ဖန်တီးမည်",
  gsheetBtnOpenSheet: "Sheet ဖွင့်ကြည့်ရန်",
  gsheetLinkedSheetLabel: "ချိတ်ဆက်ထားသော Sheet",
  gsheetLastSyncedLabel: "နောက်ဆုံး Backup လုပ်ချိန်",
  gsheetNeverSynced: "မလုပ်ရသေးပါ",
  gsheetBtnSyncNow: "Google Sheets သို့ Backup လုပ်မည်",
  gsheetBtnRestoreFromSheet: "Google Sheets မှ ပြန်ယူမည်",
  gsheetDefaultSheetNamePrefix: "ထင်းကားမှတ်တမ်း Backup",
  gsheetAuthCancelled: "Google အကောင့်ဝင်ရောက်သည့် ဝင်းဒိုးကို ပိတ်လိုက်ပါသည်။ ပြန်လည်ချိတ်ဆက်လိုပါက Sign in with Google ကို ထပ်နှိပ်ပါ။",
  gsheetAuthPopupBlocked: "Browser မှ pop-up ဝင်းဒိုးကို ပိတ်ထားပါသည်။ Pop-up ခွင့်ပြုပြီး ထပ်မံကြိုးစားပါ။",
  gsheetAuthUnauthorizedDomain: "ဤ domain ({domain}) ကို Firebase Authentication Authorized domains စာရင်းထဲတွင် မထည့်ရသေးပါ။",
  gsheetAuthFailed: "Google အကောင့်ဝင်ရောက်မှု မအောင်မြင်ပါ - {detail}",
  gsheetAuthExpired: "Google Sheets ချိတ်ဆက်ခွင့် သက်တမ်းကုန်ဆုံးသွားပါသည်။ ကျေးဇူးပြု၍ Google အကောင့်ဖြင့် ပြန်လည်ဝင်ရောက်ပါ။",
  gsheetInvalidSpreadsheetId: "မှန်ကန်သော Google Sheet URL သို့မဟုတ် Spreadsheet ID ကို ထည့်သွင်းပါ။",
  gsheetNoTabsFound: "ရွေးချယ်ထားသော Sheet တွင် Records သို့မဟုတ် Options tab မတွေ့ပါ။",
  gsheetConfirmSyncTitle: "Google Sheets သို့ Backup အတည်ပြုပါ",
  gsheetConfirmSyncMessage: "\"{title}\" Sheet ထဲရှိ Records ({recordsCount} ခု) နှင့် Options ({optionsCount} ခု) အချက်အလက်ဟောင်းများကို လက်ရှိမှတ်တမ်းများဖြင့် အစားထိုး သိမ်းဆည်းရန် သေချာပါသလား?",
  gsheetConfirmSyncBtn: "Backup လုပ်မည်",
  gsheetConfirmRestoreTitle: "Google Sheets မှ ပြန်ယူရန် အတည်ပြုပါ",
  gsheetConfirmRestoreMessage: "\"{title}\" Sheet မှ မှတ်တမ်းနှင့် ရွေးချယ်မှုစာရင်းများကို ထည့်သွင်းရန် သေချာပါသလား? ထပ်နေသော မှတ်တမ်းများကို အလိုအလျောက် ကျော်သွားပါမည်။",
  gsheetConfirmRestoreBtn: "ပြန်ယူမည်",
  gsheetMsgConnected: "\"{title}\" Google Sheet ကို ချိတ်ဆက်ပြီးပါပြီ။",
  gsheetMsgCreated: "\"{title}\" Google Sheet အသစ်ကို ဖန်တီးချိတ်ဆက်ပြီးပါပြီ။",
  gsheetMsgSynced: "Google Sheets သို့ Backup သိမ်းဆည်းပြီးပါပြီ (မှတ်တမ်း {recordsCount} ခု၊ စာရင်း {optionsCount} ခု)။",
  gsheetMsgSignedOut: "Google အကောင့်မှ ထွက်ပြီးပါပြီ။",
  gsheetMsgError: "Google Sheets လုပ်ဆောင်မှု မအောင်မြင်ပါ - {detail}",

  // Edit Record Modal
  editModalTitle: "မှတ်တမ်း ပြင်ဆင်ရန်",
  btnSaveChanges: "ပြင်ဆင်ချက် သိမ်းမည်",
  btnCancel: "မလုပ်တော့ပါ",

  // Delete Confirmation Modal
  confirmModalTitle: "ဖျက်သိမ်းရန် အတည်ပြုပါ",
  confirmDeleteRecordText: "ဤမှတ်တမ်းကို ဖျက်သိမ်းရန် သေချာပါသလား? ဖျက်ပြီးပါက ပြန်လည်ရယူနိုင်မည် မဟုတ်ပါ။",
  confirmDeleteOptionText: "စာရင်းမှ \"{value}\" ကို ဖျက်သိမ်းရန် သေချာပါသလား? (ရှိပြီးသား မှတ်တမ်းဟောင်းများ ပျက်သွားမည် မဟုတ်ပါ)",
  btnConfirmDelete: "ဖျက်သိမ်းမည်",

  // Print / PDF Report Labels
  printReportTitle: "ထင်းကားမှတ်တမ်းစာရင်း အစီရင်ခံစာ",
  printDateLabel: "ထုတ်ယူသည့်နေ့စွဲ -",
  printTotalLabel: "စုစုပေါင်းမှတ်တမ်း -",
  printActiveFiltersLabel: "စစ်ထုတ်မှု -",
  printNoFiltersText: "အားလုံး (စစ်ထုတ်မှုမရှိ)",

  // Validation & Feedback Messages
  msgRecordAdded: "မှတ်တမ်းအသစ်ကို အောင်မြင်စွာ သိမ်းဆည်းပြီးပါပြီ။",
  msgRecordUpdated: "မှတ်တမ်းကို အောင်မြင်စွာ ပြင်ဆင်ပြီးပါပြီ။",
  msgRecordDeleted: "မှတ်တမ်းကို ဖျက်သိမ်းပြီးပါပြီ။",
  msgOptionAdded: "\"{value}\" ကို စာရင်းသို့ ထည့်သွင်းပြီးပါပြီ။",
  msgOptionDeleted: "\"{value}\" ကို စာရင်းမှ ဖျက်သိမ်းပြီးပါပြီ။",
  msgFillRequiredFields: "ကျေးဇူးပြု၍ ရက်စွဲ၊ ကားနံပါတ်၊ ထင်းတောနှင့် ဖိုနံပါတ်တို့ကို ပြည့်စုံစွာ ရွေးချယ်ပါ။",
  msgEnterOptionValue: "ကျေးဇူးပြု၍ ထည့်သွင်းလိုသော စာသားကို ရိုက်ထည့်ပါ။",
  msgDuplicateOption: "\"{value}\" သည် စာရင်းထဲတွင် ရှိပြီးသား ဖြစ်ပါသည်။",
  msgBackupDownloaded: "Backup ဖိုင်ကို အောင်မြင်စွာ ဒေါင်းလုဒ်ဆွဲပြီးပါပြီ။",
  msgBackupRestored: "ပြန်လည်ထည့်သွင်းပြီးပါပြီ (မှတ်တမ်း {recordsAdded} ခု၊ စာရင်း {optionsAdded} ခု ထည့်သွင်းပြီး၊ ထပ်နေသော {skipped} ခု ကျော်ခဲ့သည်)။",
  msgBackupAllDuplicates: "Backup ဖိုင်ထဲမှ အချက်အလက်အားလုံး ရှိပြီးသားဖြစ်၍ ထပ်မံထည့်သွင်းစရာ မလိုပါ ({skipped} ခု ကျော်ခဲ့သည်)။",
  msgBackupInvalidFile: "ရွေးချယ်ထားသော JSON backup ဖိုင် ပုံစံ မမှန်ကန်ပါ။",
  msgBackupFileTooLarge: "ရွေးချယ်ထားသော backup ဖိုင် အရွယ်အစား ကြီးလွန်းပါသည်။ (အများဆုံး 10 MB)",
  msgUnexpectedError: "လုပ်ဆောင်မှု မအောင်မြင်ပါ။ ထပ်မံကြိုးစားပါ။",

  // Supabase Connection / Sync Notices
  syncLocalFallbackNotice: "Supabase ဇယားများ (forest_records, forest_dropdown_options) မတွေ့ရသေးပါ သို့မဟုတ် ချိတ်ဆက်ခွင့် မရှိသေးပါ။ လက်ရှိတွင် Browser Local Storage ဖြင့် ယာယီသိမ်းဆည်းထားပါသည်။",
  syncBtnRetry: "Supabase ပြန်ချိတ်မည်",
  syncConnectingStatus: "အင်တာနက်ချိတ်ဆက်နေသည် (ချိတ်မရလျှင် VPN သုံးပါ)",
  syncConnectedStatus: "အင်တာနက်ချိတ်ဆက်ပြီးပြီ",
  syncLocalStatus: "Local Storage (ယာယီ)",
  syncErrorSave: "Supabase သို့ သိမ်းဆည်းရာတွင် အမှားအယွင်း ရှိနေပါသည်။",
};
