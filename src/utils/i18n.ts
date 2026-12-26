import {
  AmountInputMode,
  BudgetDomain,
  BudgetMode,
  BusinessSubType,
  LanguageCode,
  PaymentTiming,
  StartupCostCategory,
  TaxTag,
  TransactionStatus,
  TransactionType,
  VatRateCode,
} from '../types/budget';

export const TRANSLATIONS = {
  da: {
    // Top Nav
    navOverview: 'Overblik',
    navWorkspace: 'Budget Workspace',
    saveButton: 'Gem',
    savedAtPrefix: 'Gemt kl.',
    unsavedChanges: 'Ikke gemt',
    currencyDkk: 'kr.',
    currencyEur: 'EUR',

    // Modes
    modePersonal: 'Privat',
    modeSmb: 'Virksomhed',
    modeAll: 'Alle',

    // Overview
    overviewTitle: 'Overblik',
    overviewSubtitle: 'Samlet oversigt på tværs af alle budgetter i dit lokale arbejdsrum',
    newBudget: 'Nyt budget',
    budgetsCount: 'budgetter',
    budgetCountSingle: 'budget',
    kpiTotalIncome: 'Samlet indtægt',
    kpiTotalOutflow: 'Samlede udgifter',
    kpiNetCashflow: 'Netto cashflow',
    kpiVatPosition: 'Momsposition (DK)',
    kpiVatPayable: 'Moms skyldig',
    kpiVatReceivable: 'Moms til gode',
    kpiVatBalanced: 'Udlignet (0 kr.)',
    kpiEstTaxReserve: 'Est. skattereserve',
    kpiActiveVatBudgets: 'momspligtige budgetter',
    kpiNoVatBudgets: 'Ingen aktive momsbudgetter',
    tableBudgetsTitle: 'Budgetter i arbejdsrummet',
    tableBudgetsSubtitle: 'Klik på et budget for at åbne og redigere det direkte',
    colBudgetName: 'Budgetnavn',
    colMode: 'Tilstand',
    colIncome: 'Indtægt',
    colExpenses: 'Udgifter',
    colNetCashflow: 'Netto cashflow',
    colVatStatus: 'Moms til gode / skyldig',
    colUpdated: 'Opdateret',
    colActions: 'Handlinger',
    actionOpen: 'Åbn',
    actionRename: 'Omdøb',
    actionDuplicate: 'Duplikér',
    actionDelete: 'Slet',
    emptyBudgetsTitle: 'Ingen budgetter matcher filteret',
    emptyBudgetsSubtitle: 'Skift filter eller opret et nyt budget for at komme i gang.',
    vatOverviewTitle: 'Moms- og skatteoverblik på tværs af budgetter',
    vatOverviewSubtitle: 'Beregnet ud fra dansk 25% moms, 0% momsfri og EU reverse charge',
    outputVatLabel: 'Salgsmoms (udgående)',
    inputVatLabel: 'Købsmoms (indgående)',
    reverseChargeLabel: 'EU Reverse Charge volumen',
    deductibleOpexLabel: 'Fradragsberettigede driftsudgifter',

    // Budget Workspace Toolbar
    activeBudgetLabel: 'Aktivt budget',
    complexityLabel: 'Tilstand',
    assistantButton: 'Budgetassistent',
    assistantLocalHint: 'Kører lokalt på din enhed — data forlader ikke din browser',
    importCsv: 'Importér CSV',
    dataBackup: 'Data & Backup',
    addModule: 'Budgetmoduler',
    printPdf: 'Eksportér budget',
    resetBudget: 'Nulstil budget',
    confirmResetPrompt: 'Nulstil aktivt budget til 0,00 kr.?',
    confirm: 'Bekræft',
    cancel: 'Annullér',
    dismiss: 'Luk',
    blocksLabel: 'budgetmoduler',
    dragHint: 'Tilføj, flyt eller skjul budgetmoduler for at tilpasse dit budget',
    guidedModeBtn: 'Trinvis guide',
    fullOverviewBtn: 'Fuldt overblik',

    // Create / Rename Budget Modal
    createBudgetTitle: 'Opret nyt budget',
    renameBudgetTitle: 'Omdøb budget',
    budgetNameLabel: 'Budgetnavn',
    budgetNamePlaceholder: `f.eks. Privatbudget ${new Date().getFullYear()}, Husholdning, Konsulent ApS`,
    budgetSubtitleLabel: 'Beskrivelse / CVR (valgfri)',
    budgetSubtitlePlaceholder: 'f.eks. København · Nettoløn eller CVR 41892014 · 25% moms',
    budgetPeriodLabel: 'Periode',
    budgetModeLabel: 'Budgettype',
    budgetModePersonalDesc: 'Husstand og privatøkonomi — helt uden moms-, skatte- eller regnskabsstøj.',
    budgetModeSmbDesc: 'Enkeltmandsvirksomhed, ApS og A/S — med Etableringsbudget, Driftsbudget, 25% dansk moms og skattereserve.',
    createBudgetSubmit: 'Opret budget',
    renameBudgetSubmit: 'Gem navn',
    deleteBudgetConfirm: 'Slet dette budget permanent?',
    cannotDeleteLast: 'Du skal beholde mindst ét budget i arbejdsrummet.',

    // Transactions / Ledger Journal
    txTitle: 'Posteringer & Budgetlinjer',
    txFilterPlaceholder: 'Søg i posteringer, kategorier eller regnskabstag...',
    txAll: 'Alle',
    txIncome: 'Indtægt',
    txExpense: 'Udgift',
    txSavings: 'Opsparing',
    txAddEntry: 'Ny postering',
    txCloseForm: 'Luk',
    txSaveEntry: 'Gem postering',
    txUpdateEntry: 'Opdatér',
    txDate: 'Dato',
    txDescription: 'Beskrivelse / Modpart',
    txCategory: 'Kategori',
    txType: 'Type',
    txStatus: 'Status',
    txAmountInputMode: 'Beløbstilstand',
    txModeNet: 'Ekskl. moms',
    txModeGross: 'Inkl. moms',
    txVatRate: 'Momssats',
    txTaxTag: 'Skat & Regnskab',
    txVatCol: 'Moms',
    txNetCol: 'Netto (ekskl. moms)',
    txGrossCol: 'Brutto (inkl. moms)',
    txAmountCol: 'Beløb',
    txNoMatch: 'Ingen posteringer matcher det valgte filter.',
    txPreviewNet: 'Netto',
    txPreviewVat: 'Moms',
    txPreviewGross: 'Brutto',
    txPreviewReverseNote: 'EU omvendt betalingspligt · 0 kr. netto moms',
    txEdit: 'Redigér',
    txDelete: 'Slet',

    // VAT Reserve Widget
    vatWidgetTitle: 'Moms & Skattereserve',
    vatWidgetSubtitle: '25% dansk moms · Moms til gode / skyldig & skattehensættelse',
    vatPayableHeading: 'Moms skyldig til Skattestyrelsen',
    vatReceivableHeading: 'Moms til gode fra Skattestyrelsen',
    vatBalancedHeading: 'Momsposition udlignet',
    vatFullyFunded: 'Fuldt afdækket',
    vatShortfall: 'Mangler',
    vatCreditReady: 'Til gode ved indberetning',
    vatDuePrefix: 'Frist',
    vatEarmarkedAccount: 'Øremærket momskonto',
    vatOutputRow: 'Udgående moms (Salgsmoms 25%)',
    vatInputRow: 'Indgående moms (Købsmoms 25%)',
    vatReverseRow: 'EU Reverse Charge grundlag',
    vatDeductibleRow: 'Fradragsberettigede driftsudgifter',
    vatTaxTaggedRow: 'Øremærket skatte-/A-skat reserve',
    vatCoverageRow: 'Dækningsgrad på momskonto',

    // Status labels
    statusCleared: 'Bogført',
    statusScheduled: 'Planlagt',
    statusInvoiced: 'Faktureret',
    statusOverdue: 'Forfalden',

    // Footer
    footerRate: 'ECB referencekurs',
    footerAutoSaved: 'Auto-gemt lokalt i browseren',
    footerDisclaimer:
      'Udviklet til læring, planlægning og budgetøvelse — ikke formel regnskabs-, skatte- eller finansiel rådgivning.',

    // Toasts
    toastSaved: 'Alle ændringer er gemt lokalt.',
    toastCreated: 'Oprettede nyt budget:',
    toastRenamed: 'Budget omdøbt til:',
    toastDuplicated: 'Duplikerede budget:',
    toastDeleted: 'Budget slettet.',
    toastBudgetReset: 'Budget nulstillet til 0,00 kr.',

    // Workspace Sub-tabs
    tabAnnualBudget: 'Årsbudget (12 mdr.)',
    tabDashboardBlocks: 'Budgetmoduler',

    // 12-Month Grid & Saldooverførsel Engine
    fullYearCol: 'Hele året',
    rowIncomeHeader: 'Indtægter',
    rowIncomeSubtotal: 'Indtægter i alt',
    rowExpenseHeader: 'Budgetudgifter',
    rowBudgetudgift: 'Budgetudgift',
    rowOverfoersel: 'Fast overførsel til budgetkonto',
    rowOverfoerselSub: 'Fra lønkonto (disponibel konto) · Klik for at rette beløb',
    rowDisposableSalary: 'Tilbage på lønkonto (Disponibel konto)',
    rowSaldoMaaned: 'Saldo måned',
    rowSaldoOverfoert: 'Saldo overført',
    rowSaldoIAlt: 'Saldo i alt',
    rowNetVatSummary: 'Netto moms (25%)',
    colLineItem: 'Postering / Kategori',
    addIncomeBtn: 'Tilføj indtægt',
    addExpenseBtn: 'Tilføj udgift',
    searchAnnualPlaceholder: 'Søg i budgetposter, kategorier eller noter...',
    basisNet: 'Ekskl. moms',
    basisGross: 'Inkl. moms',
    openingBalanceLabel: 'Startsaldo (Primo)',
    targetReserveLabel: 'Målbuffer / Reserve',
    statusBalanced: 'Balancerer',
    statusSurplus: 'Overskud',
    statusBelowTarget: 'Under målbuffer',
    statusDeficit: 'Underskud',
    yearEndBalanceLabel: 'Slutsaldo (Dec)',
    lowestMonthLabel: 'Laveste månedssaldo',
    currentTransferLabel: 'Aktuel overførsel / md.',
    suggestedTransferLabel: 'Foreslået månedlig overførsel',
    applySuggestionBtn: 'Anvend forslag',
    suggestionAppliedBtn: 'Forslag anvendt',
    resetTransfersBtn: 'Nulstil overførsler',
    expenseCoverageRef: 'Ren udgiftsdækning (budgetkonto)',
    spikeHintPrefix: 'Dækker spidsbelastning i',
    alreadyBalancedHint: 'Indtægter dækker allerede alle udgifter og målbuffer.',
    deficitMonthsSuffix: 'mdr. i underskud',
    belowTargetMonthsSuffix: 'mdr. under målbuffer',
    allMonthsBalancedHint: 'Alle 12 måneder holder målbuffer',
    annualToastApplied: 'Fast månedlig overførsel til budgetkonto anvendt på Jan–Dec.',
    annualToastResetTransfers: 'Månedlige overførsler nulstillet til 0 kr.',
    annualToastOpeningApplied: 'Foreslået startsaldo anvendt — hele året er genberegnet.',
    emptyIncomeRows: 'Ingen indtægtsposter — tilføj en indtægt eller finansier via Overførsel.',
    emptyExpenseRows: 'Ingen udgiftsposter endnu — klik "Tilføj udgift" for at opbygge årsbudgettet.',
    editCellHint: 'Klik på et månedsbeløb for at redigere direkte',
    startBalanceSimTitle: 'Foreslå startsaldo & sammenlign scenarier',
    startBalanceSuggestedLabel: 'Foreslået startsaldo',
    applyStartBalanceBtn: 'Anvend startsaldo',
    startBalanceAppliedBtn: 'Startsaldo anvendt',
    scenarioStartBalanceTitle: 'Dæk underskud med startsaldo',
    scenarioMonthlyTransferTitle: 'Dæk underskud med månedlig overførsel',
    floorZeroLabel: 'Hold ≥ 0 kr.',
    floorReserveLabel: 'Inkl. målbuffer',
    eomBalanceSubLabel: 'Akkumuleret slutsaldo (Saldo i alt · Ultimo)',
    intraMonthSubLabel: 'Tjek 1. bankdag, 15. og Ultimo',
    matrixViewSimplified: 'Simplificeret',
    matrixViewFull: 'Fuld 12 mdr.',
    matrixShowAllDetails: 'Vis alle poster & saldodetaljer',
    matrixSwitchSimplified: 'Vis simplificeret overblik',
    rowBudgetudgifterIAlt: 'Budgetudgifter i alt',
    rowTilbageIMaaneden: 'Tilbage i måneden',

    // Manual Entry Modal
    entryModalAddTitle: 'Tilføj budgetpost',
    entryModalEditTitle: 'Redigér budgetpost',
    entryTitleLabel: 'Titel',
    entryTitlePlaceholder: 'f.eks. Husleje, Bilforsikring, Rådgivning, Sommerferie',
    entryCategoryLabel: 'Kategori',
    entryAmountLabel: 'Beløb pr. aktiv måned',
    entryFrequencyLabel: 'Frekvens',
    freqMonthly: 'Månedlig (Jan–Dec)',
    freqOneTime: 'Engangsbeløb',
    freqCustomMonths: 'Valgte måneder',
    selectMonthLabel: 'Vælg måned',
    selectMonthsLabel: 'Vælg aktive måneder',
    presetQuarterly: 'Kvartalsvis (Jan, Apr, Jul, Okt)',
    presetTermin: 'Termin (Mar, Jun, Sep, Dec)',
    presetBiannual: 'Halvårlig (Jan, Jul)',
    presetAllMonths: 'Alle 12 mdr.',
    entryPaymentTimingLabel: 'Betalingstidspunkt',
    paymentFirstBankingDay: '1. bankdag i måneden',
    paymentMidMonth: '15. i måneden',
    paymentLastBankingDay: 'Sidste bankdag / Ultimo (f.eks. 30/12)',
    intraMonthLowestLabel: 'Laveste saldo i måneden',
    liquidityWarningBadge:
      'Likviditetsadvarsel: Udgift forfalder før overførsel / Ultimo termin-spids',
    subTypeOperating: 'Driftsbudget',
    subTypeStartup: 'Etableringsbudget',
    entryNotesLabel: 'Noter (valgfri)',
    entryNotesPlaceholder: 'f.eks. Betales via Betalingsservice, inkl. indeksregulering',
    entrySaveBtn: 'Gem budgetpost',
    entryUpdateBtn: 'Opdatér post',
    annualImpactLabel: 'Årlig effekt',

    // Plain Personal / Beginner Labels & Budgetbygger
    plainOpeningBalanceLabel: 'Startsaldo (konto i dag)',
    plainMonthEndRemainingLabel: 'Tilbage ved månedens slut',
    plainSuggestedMonthlyTransferLabel: 'Foreslået fast overførsel pr. måned',
    plainLeftAfterFixedLabel: 'Tilbage efter faste udgifter',
    builderChoiceTitle: 'Byg dit budget ét budgetmodul ad gangen',
    builderChoiceSubtitle:
      'Start helt enkelt og tilføj flere budgetmoduler, når du har brug for det — eller åbn det fulde overblik med det samme.',
    builderChoiceGuidedTitle: 'Byg trin for trin (Anbefalet til første budget)',
    builderChoiceGuidedDesc:
      'Vi samler dit budget af 3 overskuelige budgetmoduler: indtægter, udgifter og løbende balance gennem hele året.',
    builderChoiceFullTitle: 'Åbn fuldt overblik / Importér CSV',
    builderChoiceFullDesc:
      'Gå direkte til alle budgetmoduler på budgettavlen eller indlæs en CSV-fil fra din bank.',
    builderStep1Short: '1. Indtægtsmodul',
    builderStep2Short: '2. Udgiftsmodul',
    builderStep3Short: '3. Saldo- & Opsparingsmodul',
    builderStep1Title: 'Hvad kommer ind hver måned?',
    builderStep1Subtitle:
      'Start med dit første indtægtsmodul — det beløb, du får udbetalt efter skat. Du kan altid rette eller tilføje flere senere.',
    builderStep2Title: 'Hvad skal betales i løbet af året?',
    builderStep2Subtitle:
      'Læg dine faste og vigtigste udgifter ind én ad gangen — også regninger der kun kommer hvert kvartal eller halvår.',
    builderStep3Title: 'Hænger hele året sammen?',
    builderStep3Subtitle:
      'Se om nogen måneder går i minus, vælg en enkel løsning hvis der opstår et dyk, og tilføj evt. dit første opsparingsmodul.',
    builderNextToExpenses: 'Fortsæt til udgiftsmodul',
    builderNextToBalance: 'Fortsæt til balance & opsparing',
    builderBack: 'Tilbage',
    builderBackToChoices: 'Tilbage til valg',
    builderBackToWorkspace: 'Tilbage til budgettavle',
    builderBackToOverview: 'Tilbage til overblik',
    builderFinishBtn: 'Færdig — vis hele mit budget',
    builderAccountTodayPrompt: 'Hvad står der på kontoen i dag?',
    builderAccountTodayHint:
      'Valgfrit — hvis kontoen starter på 0,00 kr., hjælper vi dig med at undgå minus på næste trin.',
  },
  en: {
    // Top Nav
    navOverview: 'Overview',
    navWorkspace: 'Budget Workspace',
    saveButton: 'Save',
    savedAtPrefix: 'Saved at',
    unsavedChanges: 'Unsaved',
    currencyDkk: 'kr.',
    currencyEur: 'EUR',

    // Modes
    modePersonal: 'Personal',
    modeSmb: 'Business',
    modeAll: 'All',

    // Overview
    overviewTitle: 'Overview',
    overviewSubtitle: 'Consolidated view across all named budgets in your local workspace',
    newBudget: 'New budget',
    budgetsCount: 'budgets',
    budgetCountSingle: 'budget',
    kpiTotalIncome: 'Total Income',
    kpiTotalOutflow: 'Total Outflow',
    kpiNetCashflow: 'Net Cashflow',
    kpiVatPosition: 'VAT Position (DK)',
    kpiVatPayable: 'VAT payable',
    kpiVatReceivable: 'VAT receivable',
    kpiVatBalanced: 'Balanced',
    kpiEstTaxReserve: 'Est. tax reserve',
    kpiActiveVatBudgets: 'VAT-enabled budgets',
    kpiNoVatBudgets: 'No active VAT budgets',
    tableBudgetsTitle: 'Workspace Budgets',
    tableBudgetsSubtitle: 'Select any budget to open and edit it directly',
    colBudgetName: 'Budget Name',
    colMode: 'Mode',
    colIncome: 'Income',
    colExpenses: 'Expenses',
    colNetCashflow: 'Net Cashflow',
    colVatStatus: 'VAT Payable / Receivable',
    colUpdated: 'Updated',
    colActions: 'Actions',
    actionOpen: 'Open',
    actionRename: 'Rename',
    actionDuplicate: 'Duplicate',
    actionDelete: 'Delete',
    emptyBudgetsTitle: 'No budgets match the current filter',
    emptyBudgetsSubtitle: 'Switch the mode filter or create a new named budget.',
    vatOverviewTitle: 'Cross-Budget Danish VAT & Tax Summary',
    vatOverviewSubtitle: 'Calculated from 25% Danish VAT, 0% VAT-exempt, and EU reverse charge entries',
    outputVatLabel: 'Output VAT (Sales)',
    inputVatLabel: 'Input VAT (Purchases)',
    reverseChargeLabel: 'EU Reverse Charge Volume',
    deductibleOpexLabel: 'Deductible Operating Expenses',

    // Budget Workspace Toolbar
    activeBudgetLabel: 'Active budget',
    complexityLabel: 'Mode',
    assistantButton: 'Budget Assistant',
    assistantLocalHint: 'Runs locally on your device — data never leaves your browser',
    importCsv: 'Import CSV',
    dataBackup: 'Data & Backup',
    addModule: 'Budget Modules',
    printPdf: 'Export budget',
    resetBudget: 'Reset budget',
    confirmResetPrompt: 'Reset active budget to 0.00?',
    confirm: 'Confirm',
    cancel: 'Cancel',
    dismiss: 'Dismiss',
    blocksLabel: 'budget modules',
    dragHint: 'Add, reorder, or hide budget modules to customize your budget',
    guidedModeBtn: 'Step-by-step guide',
    fullOverviewBtn: 'Full overview',

    // Create / Rename Budget Modal
    createBudgetTitle: 'Create New Budget',
    renameBudgetTitle: 'Rename Budget',
    budgetNameLabel: 'Budget Name',
    budgetNamePlaceholder: `e.g. Personal Budget ${new Date().getFullYear()}, Household, Consulting ApS`,
    budgetSubtitleLabel: 'Subtitle / CVR (optional)',
    budgetSubtitlePlaceholder: 'e.g. Copenhagen · Net Salary or CVR 41892014 · 25% VAT',
    budgetPeriodLabel: 'Period',
    budgetModeLabel: 'Budget Domain',
    budgetModePersonalDesc: 'Household and personal budget management — zero VAT, tax, or accounting clutter.',
    budgetModeSmbDesc: 'Sole proprietorships, ApS, and A/S — includes Startup Budget, Operating Budget, 25% Danish VAT, and tax reserves.',
    createBudgetSubmit: 'Create budget',
    renameBudgetSubmit: 'Save name',
    deleteBudgetConfirm: 'Delete this budget permanently?',
    cannotDeleteLast: 'At least one budget must remain in the workspace.',

    // Transactions / Budget Journal
    txTitle: 'Budget Entries & Transactions',
    txFilterPlaceholder: 'Filter entries, categories, or accounting tags...',
    txAll: 'All',
    txIncome: 'Income',
    txExpense: 'Expense',
    txSavings: 'Savings',
    txAddEntry: 'Add entry',
    txCloseForm: 'Close',
    txSaveEntry: 'Save entry',
    txUpdateEntry: 'Update',
    txDate: 'Date',
    txDescription: 'Description / Counterparty',
    txCategory: 'Category',
    txType: 'Type',
    txStatus: 'Status',
    txAmountInputMode: 'Amount Mode',
    txModeNet: 'Excl. VAT (Net)',
    txModeGross: 'Incl. VAT (Gross)',
    txVatRate: 'VAT Rate',
    txTaxTag: 'Tax & Accounting',
    txVatCol: 'VAT',
    txNetCol: 'Net (Excl. VAT)',
    txGrossCol: 'Gross (Incl. VAT)',
    txAmountCol: 'Amount',
    txNoMatch: 'No budget entries match the current filter.',
    txPreviewNet: 'Net',
    txPreviewVat: 'VAT',
    txPreviewGross: 'Gross',
    txPreviewReverseNote: 'EU reverse charge · 0 net VAT payable',
    txEdit: 'Edit',
    txDelete: 'Delete',

    // VAT Reserve Widget
    vatWidgetTitle: 'Tax & VAT Reserve',
    vatWidgetSubtitle: '25% Danish VAT · VAT payable / receivable & tax provisions',
    vatPayableHeading: 'Net VAT Payable (SKAT)',
    vatReceivableHeading: 'Net VAT Receivable (SKAT)',
    vatBalancedHeading: 'VAT Position Balanced',
    vatFullyFunded: 'Fully funded',
    vatShortfall: 'Shortfall',
    vatCreditReady: 'Receivable on filing',
    vatDuePrefix: 'Due',
    vatEarmarkedAccount: 'Earmarked VAT Account',
    vatOutputRow: 'Output VAT (Sales 25%)',
    vatInputRow: 'Input VAT (Purchases 25%)',
    vatReverseRow: 'EU Reverse Charge Base',
    vatDeductibleRow: 'Deductible Operating Expenses',
    vatTaxTaggedRow: 'Earmarked Tax / A-skat Reserve',
    vatCoverageRow: 'VAT Account Coverage Ratio',

    // Status labels
    statusCleared: 'Cleared',
    statusScheduled: 'Scheduled',
    statusInvoiced: 'Invoiced',
    statusOverdue: 'Overdue',

    // Footer
    footerRate: 'ECB reference rate',
    footerAutoSaved: 'Auto-saved locally in browser',
    footerDisclaimer:
      'Built for learning, planning, and budgeting practice — not formal accounting, tax, or financial advice.',

    // Toasts
    toastSaved: 'All changes saved locally.',
    toastCreated: 'Created budget:',
    toastRenamed: 'Renamed budget to:',
    toastDuplicated: 'Duplicated budget:',
    toastDeleted: 'Budget deleted.',
    toastBudgetReset: 'Budget reset to 0.00.',

    // Workspace Sub-tabs
    tabAnnualBudget: '12-Month Budget',
    tabDashboardBlocks: 'Budget Modules',

    // 12-Month Grid & Saldooverførsel Engine
    fullYearCol: 'Full Year',
    rowIncomeHeader: 'Income',
    rowIncomeSubtotal: 'Total Income',
    rowExpenseHeader: 'Budgeted Expenses',
    rowBudgetudgift: 'Budgeted Expense',
    rowOverfoersel: 'Fixed transfer to budget account',
    rowOverfoerselSub: 'From salary account (disposable) · Click cell to edit',
    rowDisposableSalary: 'Remaining on salary account (Disposable)',
    rowSaldoMaaned: 'Monthly Balance',
    rowSaldoOverfoert: 'Carried Over',
    rowSaldoIAlt: 'Cumulative Balance',
    rowNetVatSummary: 'Net VAT (25%)',
    colLineItem: 'Line Item / Category',
    addIncomeBtn: 'Add income',
    addExpenseBtn: 'Add expense',
    searchAnnualPlaceholder: 'Filter line items, categories, or notes...',
    basisNet: 'Excl. VAT',
    basisGross: 'Incl. VAT',
    openingBalanceLabel: 'Opening Balance',
    targetReserveLabel: 'Target Reserve',
    statusBalanced: 'Balanced',
    statusSurplus: 'Surplus',
    statusBelowTarget: 'Below reserve',
    statusDeficit: 'Deficit',
    yearEndBalanceLabel: 'Year-End Balance (Dec)',
    lowestMonthLabel: 'Lowest Monthly Balance',
    currentTransferLabel: 'Current Transfer / mo',
    suggestedTransferLabel: 'Suggested Monthly Transfer',
    applySuggestionBtn: 'Apply suggestion',
    suggestionAppliedBtn: 'Suggestion applied',
    resetTransfersBtn: 'Reset transfers',
    expenseCoverageRef: 'Pure expense coverage (budget account)',
    spikeHintPrefix: 'Covers seasonal spike in',
    alreadyBalancedHint: 'Income already covers all expenses and target reserve.',
    deficitMonthsSuffix: 'mo in deficit',
    belowTargetMonthsSuffix: 'mo below reserve',
    allMonthsBalancedHint: 'All 12 months meet target reserve',
    annualToastApplied: 'Fixed monthly transfer to budget account applied across Jan–Dec.',
    annualToastResetTransfers: 'Monthly transfers reset to 0.',
    annualToastOpeningApplied: 'Suggested opening balance applied — all 12 months recalculated.',
    emptyIncomeRows: 'No income lines — add income or fund expenses via Monthly Transfer.',
    emptyExpenseRows: 'No expense lines yet — click "Add expense" to build your annual budget.',
    editCellHint: 'Click any monthly cell to edit inline',
    startBalanceSimTitle: 'Suggest opening balance & compare scenarios',
    startBalanceSuggestedLabel: 'Suggested opening balance',
    applyStartBalanceBtn: 'Apply opening balance',
    startBalanceAppliedBtn: 'Opening balance applied',
    scenarioStartBalanceTitle: 'Cover shortfall with opening balance',
    scenarioMonthlyTransferTitle: 'Cover shortfall with monthly transfer',
    floorZeroLabel: 'Keep ≥ 0',
    floorReserveLabel: 'Incl. target reserve',
    eomBalanceSubLabel: 'Cumulative month-end balance (Ultimo)',
    intraMonthSubLabel: 'Checks 1st banking day, 15th & Ultimo',
    matrixViewSimplified: 'Simplified',
    matrixViewFull: 'Full 12 mo',
    matrixShowAllDetails: 'Show all line items & balance details',
    matrixSwitchSimplified: 'Show simplified overview',
    rowBudgetudgifterIAlt: 'Total Budgeted Expenses',
    rowTilbageIMaaneden: 'Left in month',

    // Manual Entry Modal
    entryModalAddTitle: 'Add Budget Line Item',
    entryModalEditTitle: 'Edit Budget Line Item',
    entryTitleLabel: 'Title',
    entryTitlePlaceholder: 'e.g. Apartment Rent, Car Insurance, Retainer, Summer Travel',
    entryCategoryLabel: 'Category',
    entryAmountLabel: 'Amount per active month',
    entryFrequencyLabel: 'Frequency',
    freqMonthly: 'Monthly recurring (Jan–Dec)',
    freqOneTime: 'One-time',
    freqCustomMonths: 'Specific months',
    selectMonthLabel: 'Select month',
    selectMonthsLabel: 'Select active months',
    presetQuarterly: 'Quarterly (Jan, Apr, Jul, Oct)',
    presetTermin: 'Termin (Mar, Jun, Sep, Dec)',
    presetBiannual: 'Bi-annual (Jan, Jul)',
    presetAllMonths: 'All 12 months',
    entryPaymentTimingLabel: 'Payment Timing',
    paymentFirstBankingDay: '1st banking day of month',
    paymentMidMonth: '15th of month',
    paymentLastBankingDay: 'Last banking day / Month-end (e.g. 30/12)',
    intraMonthLowestLabel: 'Lowest Intra-Month Balance',
    liquidityWarningBadge:
      'Liquidity warning: Expense due before transfer / Month-end termin spike',
    subTypeOperating: 'Operating Budget',
    subTypeStartup: 'Startup Budget',
    entryNotesLabel: 'Notes (optional)',
    entryNotesPlaceholder: 'e.g. Direct debit, seasonal adjustment',
    entrySaveBtn: 'Save line item',
    entryUpdateBtn: 'Update item',
    annualImpactLabel: 'Full-year impact',

    // Plain Personal / Beginner Labels & Budget Builder
    plainOpeningBalanceLabel: 'Starting balance (account today)',
    plainMonthEndRemainingLabel: 'Left at month end',
    plainSuggestedMonthlyTransferLabel: 'Suggested fixed monthly transfer',
    plainLeftAfterFixedLabel: 'Left after fixed expenses',
    builderChoiceTitle: 'Build your budget one module at a time',
    builderChoiceSubtitle:
      'Start simple and add extra budget modules as your needs grow — or open the full workspace right away.',
    builderChoiceGuidedTitle: 'Build step by step (Recommended for first budget)',
    builderChoiceGuidedDesc:
      'Assemble your budget from 3 structured budget modules: income, expenses, and year-round balance.',
    builderChoiceFullTitle: 'Open full overview / Import CSV',
    builderChoiceFullDesc:
      'Go straight to all budget modules on the workspace or import a CSV file from your bank.',
    builderStep1Short: '1. Income module',
    builderStep2Short: '2. Expenses module',
    builderStep3Short: '3. Balance & Savings module',
    builderStep1Title: 'What comes in each month?',
    builderStep1Subtitle:
      'Start with your first income module — what hits your account after tax. You can adjust or add more anytime.',
    builderStep2Title: 'What needs to be paid across the year?',
    builderStep2Subtitle:
      'Add your regular and key expenses one at a time — including quarterly or bi-annual bills.',
    builderStep3Title: 'Does the whole year hold together?',
    builderStep3Subtitle:
      'Check if any month dips into minus, pick a simple way to prevent dips, and optionally add a savings module.',
    builderNextToExpenses: 'Continue to expenses module',
    builderNextToBalance: 'Continue to balance & savings',
    builderBack: 'Back',
    builderBackToChoices: 'Back to options',
    builderBackToWorkspace: 'Back to workspace',
    builderBackToOverview: 'Back to overview',
    builderFinishBtn: 'Done — show my full budget',
    builderAccountTodayPrompt: 'What is in your account today?',
    builderAccountTodayHint:
      'Optional — if your account starts at 0.00, we will help you avoid dips on the next step.',
  },
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS.da;

export function t(lang: LanguageCode, key: TranslationKey): string {
  return TRANSLATIONS[lang][key];
}

export function getModeLabel(mode: BudgetMode, lang: LanguageCode): string {
  if (mode === 'personal') return t(lang, 'modePersonal');
  return t(lang, 'modeSmb');
}

export function getDomainLabel(domain: BudgetDomain, lang: LanguageCode): string {
  return domain === 'private' ? t(lang, 'modePersonal') : t(lang, 'modeSmb');
}

export function getVatRateLabel(code: VatRateCode, lang: LanguageCode): string {
  if (code === '25') return lang === 'da' ? '25% (Dansk moms)' : '25% (Danish VAT)';
  if (code === '0') return lang === 'da' ? '0% / Momsfri' : '0% / VAT-exempt';
  return lang === 'da' ? 'Reverse Charge / EU' : 'Reverse Charge / EU';
}

export function getVatRateShortLabel(code: VatRateCode, lang: LanguageCode): string {
  if (code === '25') return '25%';
  if (code === '0') return lang === 'da' ? '0% fri' : '0% exempt';
  return 'EU RC';
}

export function getAmountModeLabel(mode: AmountInputMode, lang: LanguageCode): string {
  return mode === 'net' ? t(lang, 'txModeNet') : t(lang, 'txModeGross');
}

export function getTaxTagLabel(tag: TaxTag, lang: LanguageCode): string {
  const map: Record<TaxTag, { da: string; en: string }> = {
    private_non_deductible: {
      da: 'Privat / Ikke fradragsberettiget',
      en: 'Private / Non-deductible',
    },
    operating_expense: {
      da: 'Driftsudgift',
      en: 'Operating expense',
    },
    vat_settlement: {
      da: 'Momsafregning',
      en: 'VAT settlement',
    },
    tax_reserve: {
      da: 'Skatte-/A-skat reserve',
      en: 'Tax / A-skat reserve',
    },
    taxable_revenue: {
      da: 'Skattepligtig omsætning',
      en: 'Taxable revenue',
    },
    personal_income: {
      da: 'Løn / Privat indkomst',
      en: 'Salary / Personal income',
    },
  };
  return map[tag][lang];
}

export function getTransactionTypeLabel(type: TransactionType, lang: LanguageCode): string {
  if (type === 'income') return t(lang, 'txIncome');
  if (type === 'savings') return t(lang, 'txSavings');
  return t(lang, 'txExpense');
}

export function getTransactionStatusLabel(status: TransactionStatus, lang: LanguageCode): string {
  if (status === 'cleared') return t(lang, 'statusCleared');
  if (status === 'scheduled') return t(lang, 'statusScheduled');
  if (status === 'invoiced') return t(lang, 'statusInvoiced');
  return t(lang, 'statusOverdue');
}

export const ALL_TAX_TAGS: TaxTag[] = [
  'operating_expense',
  'taxable_revenue',
  'vat_settlement',
  'tax_reserve',
  'private_non_deductible',
  'personal_income',
];

export const ALL_VAT_RATES: VatRateCode[] = ['25', '0', 'reverse_charge'];

export const MONTH_SHORT_DA = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Maj',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Okt',
  'Nov',
  'Dec',
] as const;

export const MONTH_SHORT_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export const MONTH_FULL_DA = [
  'Januar',
  'Februar',
  'Marts',
  'April',
  'Maj',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'December',
] as const;

export const MONTH_FULL_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export function getMonthShortNames(lang: LanguageCode): readonly string[] {
  return lang === 'da' ? MONTH_SHORT_DA : MONTH_SHORT_EN;
}

export function getMonthFullNames(lang: LanguageCode): readonly string[] {
  return lang === 'da' ? MONTH_FULL_DA : MONTH_FULL_EN;
}

export const ALL_PAYMENT_TIMINGS: PaymentTiming[] = [
  'first_banking_day',
  'mid_month',
  'last_banking_day',
];

export function getPaymentTimingLabel(
  timing: PaymentTiming,
  lang: LanguageCode
): string {
  if (timing === 'first_banking_day') return t(lang, 'paymentFirstBankingDay');
  if (timing === 'mid_month') return t(lang, 'paymentMidMonth');
  return t(lang, 'paymentLastBankingDay');
}

export function getPaymentTimingShortLabel(
  timing: PaymentTiming,
  lang: LanguageCode
): string {
  if (timing === 'first_banking_day') {
    return lang === 'da' ? '1. bankdag' : '1st b.day';
  }
  if (timing === 'mid_month') {
    return lang === 'da' ? '15. i md.' : '15th';
  }
  return lang === 'da' ? 'Ultimo' : 'Month-end';
}

export function getBusinessSubTypeLabel(
  subType: BusinessSubType,
  lang: LanguageCode
): string {
  return subType === 'startup'
    ? t(lang, 'subTypeStartup')
    : t(lang, 'subTypeOperating');
}

export const FIXED_ASSET_STARTUP_CATEGORIES: StartupCostCategory[] = [
  'deposit',
  'interior',
  'it',
  'equipment',
];

export const CURRENT_ASSET_STARTUP_CATEGORIES: StartupCostCategory[] = [
  'inventory',
  'marketing',
  'legal',
  'reserve',
  'other',
];

export const ALL_STARTUP_CATEGORIES: StartupCostCategory[] = [
  ...FIXED_ASSET_STARTUP_CATEGORIES,
  ...CURRENT_ASSET_STARTUP_CATEGORIES,
];

export function getStartupCategoryGroup(
  cat: StartupCostCategory
): 'fixed_assets' | 'current_assets' {
  if (
    cat === 'deposit' ||
    cat === 'interior' ||
    cat === 'it' ||
    cat === 'equipment'
  ) {
    return 'fixed_assets';
  }
  return 'current_assets';
}

export function getStartupDebitGroupLabel(
  group: 'fixed_assets' | 'current_assets',
  lang: LanguageCode
): string {
  if (group === 'fixed_assets') {
    return lang === 'da'
      ? 'Anlægsaktiver & indretning'
      : 'Fixed Assets & Fit-out';
  }
  return lang === 'da'
    ? 'Omsætningsaktiver & opstart'
    : 'Current Assets & Launch';
}

export function getStartupCategoryLabel(
  cat: StartupCostCategory,
  lang: LanguageCode
): string {
  const map: Record<StartupCostCategory, { da: string; en: string }> = {
    deposit: { da: 'Depositum & lokaler', en: 'Deposit & premises' },
    interior: { da: 'Indretning & ombygning', en: 'Interior & fit-out' },
    it: { da: 'IT, udstyr & software', en: 'IT, hardware & software' },
    equipment: { da: 'Inventar & maskiner', en: 'Fixtures & equipment' },
    inventory: { da: 'Varelager (startlager)', en: 'Initial inventory' },
    marketing: { da: 'Markedsføring & lancering', en: 'Marketing & launch' },
    legal: { da: 'Rådgivning, jura & stiftelse', en: 'Advisory, legal & setup' },
    reserve: { da: 'Likviditetsreserve', en: 'Liquidity reserve' },
    other: { da: 'Øvrig opstart', en: 'Other startup costs' },
  };
  return map[cat][lang];
}
