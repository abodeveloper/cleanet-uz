export const queryKeys = {
  auth: {
    profile: ['auth', 'profile'] as const,
    company: ['auth', 'company'] as const,
    telegramLink: ['auth', 'telegram-link'] as const,
  },
  platform: {
    settings: ['platform', 'settings'] as const,
    telegramStatus: ['platform', 'telegram-status'] as const,
    dashboard: (period?: string) =>
      ['platform', 'dashboard', period ?? '30'] as const,
  },
  aiAssistant: {
    logs: ['ai-assistant', 'logs'] as const,
    stats: ['ai-assistant', 'stats'] as const,
    usage: ['ai-assistant', 'usage'] as const,
  },
  insights: {
    all: ['insights'] as const,
    findings: ['insights', 'findings'] as const,
    kpi: ['insights', 'kpi'] as const,
    areas: ['insights', 'areas'] as const,
    rules: ['insights', 'rules'] as const,
    forecast: ['insights', 'forecast'] as const,
    workshop: (washLine: string, locale: string) =>
      ['insights', 'workshop', washLine, locale] as const,
  },
  telephony: {
    settings: ['telephony', 'settings'] as const,
    /** Filtrdan qat'i nazar barcha qo'ng'iroq ro'yxatlari — bekor qilish uchun. */
    callsAll: ['telephony', 'calls'] as const,
    calls: (params?: Record<string, unknown>) =>
      ['telephony', 'calls', params] as const,
  },
  customers: {
    all: ['customers'] as const,
    detail: (id: string) => ['customers', 'detail', id] as const,
    locationHistory: (id: string) =>
      ['customers', 'location-history', id] as const,
    debtDueHistory: (id: string) =>
      ['customers', 'debt-due-history', id] as const,
    phoneCheck: (phoneNumber: string, excludeId?: string) =>
      ['customers', 'phone-check', phoneNumber, excludeId ?? ''] as const,
    list: (page: number, params?: Record<string, unknown>) =>
      ['customers', 'list', page, params] as const,
  },
  users: {
    all: ['users'] as const,
    detail: (id: string) => ['users', 'detail', id] as const,
    list: (page: number, params?: Record<string, unknown>) =>
      ['users', 'list', page, params] as const,
    drivers: ['users', 'drivers'] as const,
  },
  /** Korxonaning ishga tayyorlik ro'yxati (faqat rahbar). */
  readiness: ['readiness'] as const,
  rules: {
    /** Xodim ko'radigan ro'yxat. */
    all: ['rules'] as const,
    /** Tahrir ko'rinishi (yashirilganlari bilan). */
    manage: ['rules', 'manage'] as const,
  },
  sessions: {
    all: ['sessions'] as const,
    mine: ['sessions', 'mine'] as const,
    user: (userId: string) => ['sessions', 'user', userId] as const,
  },
  losses: {
    all: ['losses'] as const,
    list: (params?: Record<string, unknown>) =>
      ['losses', 'list', params] as const,
    /** Bo'lim sonlari — filtrlardan mustaqil, shuning uchun alohida kalit. */
    counts: ['losses', 'counts'] as const,
    detail: (id: string) => ['losses', 'detail', id] as const,
  },
  services: {
    all: ['services'] as const,
    detail: (id: string) => ['services', 'detail', id] as const,
    list: (page: number, params?: Record<string, unknown>) =>
      ['services', 'list', page, params] as const,
  },
  orders: {
    all: ['orders'] as const,
    tasksSummary: ['orders', 'tasks-summary'] as const,
    myTasks: (params?: Record<string, unknown>) =>
      ['orders', 'my-tasks', params] as const,
    workQueue: (params?: Record<string, unknown>) =>
      ['orders', 'work-queue', params] as const,
    byCustomer: (customerId: string) => ['orders', 'customer', customerId] as const,
    list: (page: number, params?: Record<string, unknown>) =>
      ['orders', 'list', page, params] as const,
    detail: (id: string) => ['orders', 'detail', id] as const,
    formData: ['orders', 'form-data'] as const,
    packagingRacks: ['orders', 'packaging-racks'] as const,
    dryingLocations: ['orders', 'drying-locations'] as const,
    intakeLocations: ['orders', 'intake-locations'] as const,
    warehouseLocations: ['orders', 'warehouse-locations'] as const,
    workshopLocations: (params?: Record<string, unknown>) =>
      ['orders', 'workshop-locations', params] as const,
    workshopLocationCounts: ['orders', 'workshop-location-counts'] as const,
  },
  payments: {
    pendingHandover: ['payments', 'pending-handover'] as const,
    myPendingHandover: ['payments', 'my-pending-handover'] as const,
    waiverRequests: ['payments', 'waiver-requests'] as const,
    waiverRequestsCount: ['payments', 'waiver-requests', 'count'] as const,
    waiverRequestHistory: ['payments', 'waiver-requests', 'history'] as const,
    myLiabilities: ['payments', 'my-liabilities'] as const,
    myLiabilitiesSummary: ['payments', 'my-liabilities', 'summary'] as const,
    myWaiversPending: ['payments', 'my-waivers', 'pending'] as const,
    myWaiversHistory: ['payments', 'my-waivers', 'history'] as const,
    myWaiversPendingCount: ['payments', 'my-waivers', 'pending-count'] as const,
    staffLiabilities: ['payments', 'staff-liabilities'] as const,
    staffLiabilitiesSummary: ['payments', 'staff-liabilities', 'summary'] as const,
    staffLiabilityWorkers: ['payments', 'staff-liabilities', 'workers'] as const,
  },
  subscription: {
    status: ['subscription', 'status'] as const,
    myInvoices: ['subscription', 'my-invoices'] as const,
    company: (companyId: string) =>
      ['subscription', 'company', companyId] as const,
  },
  companies: {
    all: ['companies'] as const,
    list: (page: number, params?: Record<string, unknown>) =>
      ['companies', 'list', page, params] as const,
    overview: (id: string) => ['companies', 'overview', id] as const,
    recent: ['companies', 'recent'] as const,
  },
  reports: {
    dashboard: ['reports', 'dashboard'] as const,
    financeSummary: ['reports', 'finance', 'summary'] as const,
    waivers: ['reports', 'finance', 'waivers'] as const,
  },
  expenses: {
    all: ['expenses'] as const,
    summary: ['expenses', 'summary'] as const,
    pendingCount: ['expenses', 'pending-count'] as const,
    payers: ['expenses', 'payers'] as const,
  },
  notifications: {
    all: ['notifications'] as const,
    list: ['notifications', 'list'] as const,
    unreadCount: ['notifications', 'unread-count'] as const,
    settings: ['notifications', 'settings'] as const,
    customerSms: ['notifications', 'settings', 'sms'] as const,
    myPreferences: ['notifications', 'my-preferences'] as const,
  },
  followUps: {
    all: ['follow-ups'] as const,
    counts: ['follow-ups', 'counts'] as const,
    historyTotal: ['follow-ups', 'history-total'] as const,
    historyCounts: ['follow-ups', 'history-counts'] as const,
    queue: (filter?: string) => ['follow-ups', 'queue', filter ?? 'all'] as const,
    qualityQueue: (filter?: string) =>
      ['follow-ups', 'quality-queue', filter ?? 'all'] as const,
    qualityHistory: (params?: Record<string, unknown>) =>
      ['follow-ups', 'quality-history', params] as const,
    qualityStats: ['follow-ups', 'quality-stats'] as const,
    history: ['follow-ups', 'history'] as const,
    logs: (params?: Record<string, unknown>) => ['follow-ups', 'logs', params] as const,
    logsCounts: ['follow-ups', 'logs-counts'] as const,
    customerLogs: (customerId: string, params?: Record<string, unknown>) =>
      ['follow-ups', 'customer-logs', customerId, params] as const,
    pendingSales: (customerId: string) =>
      ['follow-ups', 'pending-sales', customerId] as const,
  },
} as const;
