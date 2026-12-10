/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  SheetTab,
  CompanyProfile,
  DayBookEntry,
  SalesEntry,
  PurchaseEntry,
  StaffMember,
  StaffSalaryEntry,
  LoanEntry,
  StaffLoanEntry,
  ChequeEntry,
  DailyExpenseEntry,
  ExpenseCategory,
  ExpenseBudgets,
  HistoryLogEntry,
  CustomerMaster,
  SupplierMaster,
  BankMaster,
  PaymentMode,
  ChequePaymentDetails,
} from './types';
import {
  initialCompanyProfile,
  initialDayBookEntries,
  initialSalesEntries,
  initialPurchaseEntries,
  initialStaffList,
  initialStaffSalaryEntries,
  initialLoanEntries,
  initialChequeEntries,
  initialDailyExpenses,
  initialExpenseBudgets,
  initialHistoryEntries,
} from './data/initialData';
import { Header } from './components/Header';
import { WorkbookTabs } from './components/WorkbookTabs';
import { SheetTopSummaryBar } from './components/SheetTopSummaryBar';
import { DashboardView } from './components/DashboardView';
import { ReportsView } from './components/ReportsView';
import { DayBookView } from './components/DayBookView';
import { SalesView } from './components/SalesView';
import { PurchaseView } from './components/PurchaseView';
import { CustomersView } from './components/CustomersView';
import { SuppliersView } from './components/SuppliersView';
import { StaffView } from './components/StaffView';
import { BanksView } from './components/BanksView';
import { SalaryView } from './components/SalaryView';
import { StaffLoansView } from './components/StaffLoansView';
import { LoanView } from './components/LoanView';
import { ChequeView } from './components/ChequeView';
import { ExpenseView } from './components/ExpenseView';
import { BudgetingView } from './components/BudgetingView';
import { HistoryView } from './components/HistoryView';
import { LinkedProfilesView } from './components/LinkedProfilesView';
import { RSSLogo } from './components/RSSLogo';
import { useThemeMode } from './components/ThemeToggle';
import { AddTransactionModal } from './components/AddTransactionModal';
import { CompanySettingsModal } from './components/CompanySettingsModal';
import { PrintVoucherModal } from './components/PrintVoucherModal';
import { ExcelPreviewModal } from './components/ExcelPreviewModal';
import { SheetPrintPreview } from './components/SheetPrintPreview';
import { LoginModal } from './components/LoginModal';
import { LoginPage } from './components/LoginPage';
import { BackupUpdateModal } from './components/BackupUpdateModal';
import { exportCompleteExcelWorkbook } from './utils/excelExporter';
import { PrintableDocument } from './utils/pdfExporter';
import {
  UserAccount,
  getCurrentUser,
  getAuthToken,
  getStoredUsers,
  setCurrentUser as persistCurrentUser,
  logoutCurrentUser,
  rssCoreFetchStaffUsers,
  formatUserAttribution,
} from './utils/authStore';
import {
  backupToGoogleDrive,
  getDriveSyncConfig,
  getGoogleDriveAccessToken,
  setActiveDriveTenant,
  restoreGoogleDriveConnection,
} from './utils/googleDriveBackup';
import {
  createBackupPayload,
  LedgerBackupPayload,
  saveLocalRecoveryPoint,
} from './utils/backupRestore';
import {
  APP_VERSION,
  AppUpdateState,
  checkForAppUpdate,
  applyUpdateInPlace,
  isElectronUpdaterAvailable,
  getAutoCheckPreference,
  setAutoCheckPreference,
  hasRealUpdateAvailable,
  dismissUpdateVersion,
  isUpdateVersionDismissed,
  compareSemver,
} from './utils/appUpdater';
import {
  loadTenantLocalStorage,
  saveTenantLocalStorage,
  fetchRssCoreWorkspace,
  RssCoreWorkspaceResponse,
  initializeRssCoreWorkspaceSnapshot,
  saveRssCoreWorkspaceSnapshot,
  saveRssCoreWorkspaceKey,
  getTenantPendingWorkspaceKeys,
  clearPendingWorkspaceKey,
  syncTenantPendingWorkspaceKeys,
  flushTenantPendingWorkspaceKeys,
  fetchRssCoreUserSheetOrder,
  saveRssCoreUserSheetOrder,
  resetRssCoreWorkspaceData,
  hasUnclaimedLegacyLedgerData,
  consumeLegacyLedgerSnapshot,
} from './utils/companyStorage';
import {
  buildAllLinkedProfiles,
  findLinkedProfile,
  EntityType,
} from './utils/entityLinkUtils';
import {
  buildGlobalSearchResults,
  matchesDayBook,
  matchesSales,
  matchesPurchase,
  matchesSalary,
  matchesLoan,
  matchesCheque,
  matchesExpense,
  matchesHistory,
} from './utils/searchUtils';
import { GlobalDateRange, EMPTY_DATE_RANGE } from './utils/dateRangeUtils';
import { History, CheckCircle, Download, X, Copy, Check, RefreshCw, HardDriveDownload } from 'lucide-react';

const DEFAULT_SHEET_ORDER: SheetTab[] = [
  'dashboard', 'reports', 'directory', 'daybook', 'sales', 'purchases',
  'customers', 'suppliers', 'staff', 'banks', 'salary', 'staff_loans', 'loans', 'cheques', 'expenses', 'budgeting', 'history'
];

export default function App() {
  const { theme, toggleTheme } = useThemeMode();
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => getCurrentUser());
  const currentUserRef = useRef<UserAccount | null>(currentUser);
  const hydratedTenantRef = useRef<string | null>(null);
  const lastServerUpdatedAtRef = useRef<string | null>(null);
  const workspacePollInFlightRef = useRef(false);
  const staffDirectoryPollInFlightRef = useRef(false);
  const lastWorkspaceDataSnapshotRef = useRef<string | null>(null);
  const pendingSyncInFlightRef = useRef(false);
  const [workspaceHydratedTenant, setWorkspaceHydratedTenant] = useState<string | null>(null);
  const [tenantUsers, setTenantUsers] = useState<UserAccount[]>(() => getStoredUsers());
  const [legacyImportAvailable, setLegacyImportAvailable] = useState(false);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  // Isolated customer workspace state (hydrated per tenantId after RSS Core login)
  const [company, setCompany] = useState<CompanyProfile>(initialCompanyProfile);
  const [dayBook, setDayBook] = useState<DayBookEntry[]>(initialDayBookEntries);
  const [sales, setSales] = useState<SalesEntry[]>(initialSalesEntries);
  const [purchases, setPurchases] = useState<PurchaseEntry[]>(initialPurchaseEntries);
  const [customers, setCustomers] = useState<CustomerMaster[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierMaster[]>([]);
  const [salary, setSalary] = useState<StaffSalaryEntry[]>(initialStaffSalaryEntries);
  const [loans, setLoans] = useState<LoanEntry[]>(initialLoanEntries);
  const [cheques, setCheques] = useState<ChequeEntry[]>(initialChequeEntries);
  const [expenses, setExpenses] = useState<DailyExpenseEntry[]>(initialDailyExpenses);
  const [staffList, setStaffList] = useState<StaffMember[]>(initialStaffList);
  const [history, setHistory] = useState<HistoryLogEntry[]>(initialHistoryEntries);
  const [expenseBudgets, setExpenseBudgets] = useState<ExpenseBudgets>(initialExpenseBudgets);
  const [staffLoans, setStaffLoans] = useState<StaffLoanEntry[]>([]);
  const [banks, setBanks] = useState<BankMaster[]>([]);

  const [sheetOrder, setSheetOrder] = useState<SheetTab[]>(DEFAULT_SHEET_ORDER);

  const handleReorderSheets = (newOrder: SheetTab[]) => {
    setSheetOrder(newOrder);
    const user = currentUserRef.current;
    if (!user?.tenantId || !user.id || hydratedTenantRef.current !== user.tenantId) return;
    void saveRssCoreUserSheetOrder(user.tenantId, user.id, newOrder).catch((error) => {
      console.error('User sheet order save failed:', error);
      showToast(error instanceof Error ? error.message : 'Your sheet order could not be saved to your account.');
    });
  };

  const [dateRange, setDateRange] = useState<GlobalDateRange>(EMPTY_DATE_RANGE);

  // UI state
  const [activeTab, setActiveTab] = useState<SheetTab>('dashboard');
  const [currency, setCurrency] = useState<string>('Rs.');
  const isAdminUser = Boolean(currentUser && (currentUser.isWorkspaceOwner || currentUser.role === 'Admin'));
  const allowedRoleTabs = useMemo<SheetTab[]>(
    () => !currentUser || isAdminUser || currentUser.role === 'Manager'
      ? DEFAULT_SHEET_ORDER
      : ['dashboard', 'reports', 'daybook', 'sales', 'purchases', 'customers', 'suppliers', 'banks', 'cheques', 'expenses', 'history'],
    [currentUser?.role, currentUser?.isWorkspaceOwner]
  );
  useEffect(() => {
    if (!allowedRoleTabs.includes(activeTab)) setActiveTab('dashboard');
  }, [activeTab, allowedRoleTabs]);

  const hydrateWorkspaceData = useCallback(
    (data: Record<string, unknown>, fallbackBusinessName?: string, fallbackEmail?: string) => {
      const rawCompany =
        data.company && typeof data.company === 'object'
          ? (data.company as Partial<CompanyProfile>)
          : {};
      setCompany({
        ...initialCompanyProfile,
        name: fallbackBusinessName || initialCompanyProfile.name,
        email: fallbackEmail || initialCompanyProfile.email,
        ...rawCompany,
      });
      setDayBook(Array.isArray(data.daybook) ? (data.daybook as DayBookEntry[]) : []);
      setSales(Array.isArray(data.sales) ? (data.sales as SalesEntry[]) : []);
      setPurchases(Array.isArray(data.purchases) ? (data.purchases as PurchaseEntry[]) : []);
      setCustomers(Array.isArray(data.customers) ? (data.customers as CustomerMaster[]) : []);
      setSuppliers(Array.isArray(data.suppliers) ? (data.suppliers as SupplierMaster[]) : []);
      setBanks(Array.isArray(data.banks) ? (data.banks as BankMaster[]) : []);
      setSalary(Array.isArray(data.salary) ? (data.salary as StaffSalaryEntry[]) : []);
      setStaffLoans(Array.isArray(data.staff_loans) ? (data.staff_loans as StaffLoanEntry[]) : []);
      setLoans(Array.isArray(data.loans) ? (data.loans as LoanEntry[]) : []);
      setCheques(Array.isArray(data.cheques) ? (data.cheques as ChequeEntry[]) : []);
      setExpenses(Array.isArray(data.expenses) ? (data.expenses as DailyExpenseEntry[]) : []);
      setStaffList(Array.isArray(data.staffList) ? (data.staffList as StaffMember[]) : []);
      setHistory(Array.isArray(data.history) ? (data.history as HistoryLogEntry[]) : []);
      const rawBudgets =
        data.budgets && typeof data.budgets === 'object'
          ? (data.budgets as Partial<ExpenseBudgets>)
          : {};
      setExpenseBudgets({ ...initialExpenseBudgets, ...rawBudgets });
      setCurrency(
        typeof data.currency_v2 === 'string' && data.currency_v2
          ? data.currency_v2
          : rawCompany.currencySymbol || 'Rs.'
      );
    },
    []
  );

  // Periodic background Google Drive auto-sync timer (5m, 10m, 30m, 1h, etc.) scoped to active tenant
  useEffect(() => {
    const tid = currentUser?.tenantId;
    if (!tid) return;

    const timer = setInterval(async () => {
      try {
        const config = getDriveSyncConfig(tid);
        if (!config.enabled) return;
        const token = getGoogleDriveAccessToken();
        if (!token) {
          void restoreGoogleDriveConnection(tid);
          return;
        }
        const freq = config.frequency;
        if (freq === 'every_change' || freq === 'manual') return;

        const lastSynced = config.lastSyncedAt ? new Date(config.lastSyncedAt).getTime() : 0;
        const diffMs = Date.now() - lastSynced;

        let intervalMs = 0;
        if (freq === '5min') intervalMs = 5 * 60 * 1000;
        else if (freq === '10min') intervalMs = 10 * 60 * 1000;
        else if (freq === '30min') intervalMs = 30 * 60 * 1000;
        else if (freq === '1h') intervalMs = 60 * 60 * 1000;
        else if (freq === '12h') intervalMs = 12 * 60 * 60 * 1000;
        else if (freq === 'daily') intervalMs = 24 * 60 * 60 * 1000;

        if (intervalMs > 0 && diffMs >= intervalMs) {
          const payload = createBackupPayload({
            data: {
              company,
              dayBook,
              sales,
              purchases,
              customers,
              suppliers,
              banks,
              staffList,
              salary,
              staffLoans,
              loans,
              cheques,
              expenses,
              expenseBudgets,
              history,
              currency,
            },
            appVersion: APP_VERSION,
            createdBy: formatUserAttribution(currentUserRef.current),
            includeUsers: false,
          });
          await backupToGoogleDrive(
            {
              company,
              dayBook,
              sales,
              purchases,
              salary,
              staffList,
              staffLoans,
              loans,
              cheques,
              expenses,
              history,
              currency,
            },
            {
              accessToken: token,
              tenantId: tid,
              backupPayload: payload,
              mode: 'auto',
            }
          );
        }
      } catch {}
    }, 30000);

    return () => clearInterval(timer);
  }, [
    currentUser?.tenantId,
    company,
    dayBook,
    sales,
    purchases,
    customers,
    suppliers,
    banks,
    salary,
    staffList,
    staffLoans,
    loans,
    cheques,
    expenses,
    expenseBudgets,
    history,
    currency,
  ]);

  // Automatic Google Drive Sync on Every Update / Change (debounced 2.5s, scoped per customer tenantId)
  useEffect(() => {
    const tid = currentUser?.tenantId;
    if (!tid || hydratedTenantRef.current !== tid) return;
    const config = getDriveSyncConfig(tid);
    const token = getGoogleDriveAccessToken();
    if (!config.enabled || !token || config.frequency !== 'every_change') return;

    const timeout = setTimeout(async () => {
      try {
        const latestToken = getGoogleDriveAccessToken();
        if (!latestToken) return;
        const payload = createBackupPayload({
          data: {
            company,
            dayBook,
            sales,
            purchases,
            customers,
            suppliers,
            banks,
            staffList,
            salary,
            staffLoans,
            loans,
            cheques,
            expenses,
            expenseBudgets,
            history,
            currency,
          },
          appVersion: APP_VERSION,
          createdBy: formatUserAttribution(currentUserRef.current),
          includeUsers: false,
        });
        await backupToGoogleDrive(
          {
            company,
            dayBook,
            sales,
            purchases,
            salary,
            staffList,
            staffLoans,
            loans,
            cheques,
            expenses,
            history,
            currency,
          },
          {
            accessToken: latestToken,
            tenantId: tid,
            backupPayload: payload,
            mode: 'auto',
          }
        );
      } catch {}
    }, 2500);
    return () => clearTimeout(timeout);
  }, [
    currentUser?.tenantId,
    company,
    dayBook,
    sales,
    purchases,
    customers,
    suppliers,
    banks,
    salary,
    staffList,
    staffLoans,
    loans,
    cheques,
    expenses,
    expenseBudgets,
    history,
    currency,
  ]);

  const [globalSearch, setGlobalSearch] = useState<string>('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addModalTab, setAddModalTab] = useState<SheetTab>('daybook');
  const [editingRecord, setEditingRecord] = useState<{
    type: 'daybook' | 'sales' | 'purchases' | 'salary' | 'loans' | 'cheques' | 'expenses';
    data: any;
  } | null>(null);
  const [preselectedStaffId, setPreselectedStaffId] = useState<string | undefined>(undefined);
  const [preselectedExpenseCategory, setPreselectedExpenseCategory] = useState<
    ExpenseCategory | undefined
  >(undefined);
  const [isExcelPreviewOpen, setIsExcelPreviewOpen] = useState(false);
  const [isSheetPrintPreviewOpen, setIsSheetPrintPreviewOpen] = useState(false);
  const [isCompanySettingsOpen, setIsCompanySettingsOpen] = useState(false);

  const [selectedProfileKey, setSelectedProfileKey] = useState<string | null>(null);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isBackupUpdateOpen, setIsBackupUpdateOpen] = useState(false);
  const [backupModalTab, setBackupModalTab] = useState<'backup' | 'update'>('backup');
  const [dismissedUpdateBanner, setDismissedUpdateBanner] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [isExitConfirmOpen, setIsExitConfirmOpen] = useState(false);
  const [exitIntent, setExitIntent] = useState<'logout' | 'close'>('logout');
  const [isSavingExit, setIsSavingExit] = useState(false);
  const [exitSaveError, setExitSaveError] = useState<string | null>(null);

  const [updateState, setUpdateState] = useState<AppUpdateState>(() => ({
    status: 'up-to-date',
    currentVersion: APP_VERSION,
    latestVersion: APP_VERSION,
    message: `RSS Account Ledger v${APP_VERSION} is up to date.`,
    lastCheckedAt: null,
    mode: isElectronUpdaterAvailable() ? 'desktop-electron' : 'web-server',
    autoCheckEnabled: getAutoCheckPreference(),
  }));

  // One-time cleanup of legacy demo localStorage keys so fresh installs stay clean
  useEffect(() => {
    try {
      const legacyPrefix = 'ij_distributors_';
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(legacyPrefix)) {
          toRemove.push(k);
        }
      }
      toRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore storage access issues
    }
  }, []);

  const handleGoogleDriveBackup = async (accessToken?: string, password?: string) => {
    const tid = currentUser?.tenantId;
    const activeToken = accessToken || getGoogleDriveAccessToken();
    if (!activeToken) {
      const msg = 'Google Drive authorization is missing. Please reconnect Google Drive and retry.';
      showToast(msg);
      return { success: false, needsReauth: true, message: msg };
    }
    showToast('Uploading encrypted .rssbackup to your Google Drive...');
    const payload = buildCurrentBackup(false);
    const result = await backupToGoogleDrive(
      {
        company,
        dayBook,
        sales,
        purchases,
        salary,
        staffList,
        staffLoans,
        loans,
        cheques,
        expenses,
        history,
        currency,
      },
      {
        accessToken: activeToken,
        tenantId: tid,
        backupPayload: payload,
        password,
        mode: 'manual',
      }
    );
    if (result.success) {
      logActivity('EXPORT', 'Settings', result.message, company.name);
      showToast(result.message);
    } else {
      showToast(result.message);
    }
    return result;
  };

  // Build complete portable backup payload
  const buildCurrentBackup = useCallback(
    (includeUsers: boolean): LedgerBackupPayload => {
      return createBackupPayload({
        data: {
          company,
          dayBook,
          sales,
          purchases,
          customers,
          suppliers,
          banks,
          staffList,
          salary,
          staffLoans,
          loans,
          cheques,
          expenses,
          expenseBudgets,
          history,
          currency,
        },
        appVersion: updateState.currentVersion,
        createdBy: formatUserAttribution(currentUserRef.current),
        includeUsers,
        users: includeUsers ? getStoredUsers() : undefined,
        // Portable workspace ownership context; restore never changes the active signed-in tenant.
        workspace: currentUserRef.current
          ? {
              tenantId: currentUserRef.current.tenantId,
              userId: currentUserRef.current.id,
              username: currentUserRef.current.username,
              role: currentUserRef.current.role,
            }
          : undefined,
      });
    },
    [
      company,
      dayBook,
      sales,
      purchases,
      customers,
      suppliers,
      banks,
      staffList,
      salary,
      staffLoans,
      loans,
      cheques,
      expenses,
      expenseBudgets,
      history,
      currency,
      updateState.currentVersion,
    ]
  );

  // Seamless auto-update checks (Electron IPC + Web/Server polling)
  const runUpdateCheck = useCallback(
    async (silent = false) => {
      setUpdateState((prev) => ({
        ...prev,
        status: 'checking',
        message: 'Checking for new RSS Account Ledger release...',
      }));
      const result = await checkForAppUpdate(updateState.currentVersion);
      setUpdateState((prev) => ({
        ...prev,
        ...result,
      }));
      if (
        !silent &&
        (result.status === 'downloaded' || result.status === 'available') &&
        result.latestVersion &&
        compareSemver(result.latestVersion, updateState.currentVersion) > 0 &&
        !isUpdateVersionDismissed(result.latestVersion)
      ) {
        setDismissedUpdateBanner(false);
      }
    },
    [updateState.currentVersion]
  );

  useEffect(() => {
    let cleanupElectron: (() => void) | undefined;
    if (isElectronUpdaterAvailable() && window.rssUpdater) {
      window.rssUpdater
        .getVersion()
        .then((ver) => {
          if (ver) {
            setUpdateState((prev) => ({ ...prev, currentVersion: ver }));
          }
        })
        .catch(() => {});

      cleanupElectron = window.rssUpdater.onUpdateStatus((payload) => {
        setUpdateState((prev) => {
          const nextLatest = payload.version || prev.latestVersion;
          const isRealNewer =
            nextLatest && compareSemver(nextLatest, prev.currentVersion) > 0;
          const normalizedStatus =
            (payload.status === 'available' || payload.status === 'downloaded') && !isRealNewer
              ? 'up-to-date'
              : payload.status;
          if (
            (normalizedStatus === 'available' || normalizedStatus === 'downloaded') &&
            nextLatest &&
            !isUpdateVersionDismissed(nextLatest)
          ) {
            setDismissedUpdateBanner(false);
          }
          return {
            ...prev,
            status: normalizedStatus,
            latestVersion: nextLatest,
            releaseNotes: payload.releaseNotes || prev.releaseNotes,
            progressPercent:
              typeof payload.percent === 'number' ? payload.percent : prev.progressPercent,
            message: payload.message || prev.message,
            lastCheckedAt: new Date().toISOString(),
          };
        });
      });
    }

    if (getAutoCheckPreference()) {
      const startupTimer = setTimeout(() => {
        runUpdateCheck(true);
      }, 2500);
      const periodicTimer = setInterval(() => {
        if (getAutoCheckPreference()) {
          runUpdateCheck(true);
        }
      }, 30 * 60 * 1000);
      return () => {
        clearTimeout(startupTimer);
        clearInterval(periodicTimer);
        cleanupElectron?.();
      };
    }

    return () => {
      cleanupElectron?.();
    };
  }, []);

  const handleDownloadUpdate = async () => {
    if (isElectronUpdaterAvailable() && window.rssUpdater) {
      setUpdateState((prev) => ({
        ...prev,
        status: 'downloading',
        message: 'Downloading update package in background...',
      }));
      await window.rssUpdater.downloadUpdate();
    } else {
      await runUpdateCheck(false);
    }
  };

  const handleInstallUpdateNow = async () => {
    // Auto-save a Pre-Update Safety Snapshot so data is 100% protected before in-place upgrade
    try {
      const safetyBackup = buildCurrentBackup(true);
      saveLocalRecoveryPoint(
        `Pre-Update Snapshot (v${updateState.currentVersion})`,
        safetyBackup
      );
      logActivity(
        'UPDATE',
        'Settings',
        `Applied in-place update from v${updateState.currentVersion} to v${
          updateState.latestVersion || updateState.currentVersion
        } (all ledger data preserved)`,
        company.name
      );
    } catch {
      // continue update even if storage is tight
    }
    await applyUpdateInPlace(
      updateState.latestVersion || undefined,
      updateState.currentVersion
    );
  };

  const handleToggleAutoCheck = (enabled: boolean) => {
    setAutoCheckPreference(enabled);
    setUpdateState((prev) => ({ ...prev, autoCheckEnabled: enabled }));
    showToast(
      enabled
        ? 'Automatic background update checks enabled.'
        : 'Automatic background update checks paused.'
    );
  };
  const [exportDownloadLink, setExportDownloadLink] = useState<{
    url: string;
    fileName: string;
    isServerUrl?: boolean;
  } | null>(null);
  const [copiedDownloadUrl, setCopiedDownloadUrl] = useState(false);

  // Print & Save as PDF document state
  const [printDocument, setPrintDocument] = useState<PrintableDocument | null>(null);

  // Persist changes strictly to the authenticated customer's isolated RSS Core workspace
  useEffect(() => {
    if (!currentUser || hydratedTenantRef.current !== currentUser.tenantId) return;
    // Company profile is Admin-only. Non-admin hydration can create a fallback
    // profile object, so never submit it as a company edit or leave a forbidden
    // company key queued (that pending marker would block incoming workspace sync).
    if (!currentUser.isWorkspaceOwner && currentUser.role !== 'Admin') {
      clearPendingWorkspaceKey(currentUser.tenantId, 'company');
      return;
    }
    void saveRssCoreWorkspaceKey(currentUser.tenantId, 'company', company);
  }, [currentUser, company]);
  useEffect(() => {
    if (!currentUser || hydratedTenantRef.current !== currentUser.tenantId) return;
    void saveRssCoreWorkspaceKey(currentUser.tenantId, 'daybook', dayBook);
  }, [currentUser, dayBook]);
  useEffect(() => {
    if (!currentUser || hydratedTenantRef.current !== currentUser.tenantId) return;
    void saveRssCoreWorkspaceKey(currentUser.tenantId, 'sales', sales);
  }, [currentUser, sales]);
  useEffect(() => {
    if (!currentUser || hydratedTenantRef.current !== currentUser.tenantId) return;
    void saveRssCoreWorkspaceKey(currentUser.tenantId, 'purchases', purchases);
  }, [currentUser, purchases]);
  useEffect(() => {
    if (!currentUser || hydratedTenantRef.current !== currentUser.tenantId) return;
    void saveRssCoreWorkspaceKey(currentUser.tenantId, 'customers', customers);
  }, [currentUser, customers]);
  useEffect(() => {
    if (!currentUser || hydratedTenantRef.current !== currentUser.tenantId) return;
    void saveRssCoreWorkspaceKey(currentUser.tenantId, 'suppliers', suppliers);
  }, [currentUser, suppliers]);
  useEffect(() => {
    if (!currentUser || hydratedTenantRef.current !== currentUser.tenantId) return;
    void saveRssCoreWorkspaceKey(currentUser.tenantId, 'banks', banks);
  }, [currentUser, banks]);
  useEffect(() => {
    if (!currentUser || hydratedTenantRef.current !== currentUser.tenantId) return;
    void saveRssCoreWorkspaceKey(currentUser.tenantId, 'salary', salary);
  }, [currentUser, salary]);
  useEffect(() => {
    if (!currentUser || hydratedTenantRef.current !== currentUser.tenantId) return;
    void saveRssCoreWorkspaceKey(currentUser.tenantId, 'loans', loans);
  }, [currentUser, loans]);
  useEffect(() => {
    if (!currentUser || hydratedTenantRef.current !== currentUser.tenantId) return;
    void saveRssCoreWorkspaceKey(currentUser.tenantId, 'cheques', cheques);
  }, [currentUser, cheques]);
  useEffect(() => {
    if (!currentUser || hydratedTenantRef.current !== currentUser.tenantId) return;
    void saveRssCoreWorkspaceKey(currentUser.tenantId, 'expenses', expenses);
  }, [currentUser, expenses]);
  useEffect(() => {
    if (!currentUser || hydratedTenantRef.current !== currentUser.tenantId) return;
    void saveRssCoreWorkspaceKey(currentUser.tenantId, 'staffList', staffList);
  }, [currentUser, staffList]);
  useEffect(() => {
    if (!currentUser || hydratedTenantRef.current !== currentUser.tenantId) return;
    void saveRssCoreWorkspaceKey(currentUser.tenantId, 'history', history);
  }, [currentUser, history]);
  useEffect(() => {
    if (!currentUser || hydratedTenantRef.current !== currentUser.tenantId) return;
    void saveRssCoreWorkspaceKey(currentUser.tenantId, 'budgets', expenseBudgets);
  }, [currentUser, expenseBudgets]);
  useEffect(() => {
    if (!currentUser || hydratedTenantRef.current !== currentUser.tenantId) return;
    void saveRssCoreWorkspaceKey(currentUser.tenantId, 'staff_loans', staffLoans);
  }, [currentUser, staffLoans]);
  useEffect(() => {
    if (!currentUser || hydratedTenantRef.current !== currentUser.tenantId) return;
    void saveRssCoreWorkspaceKey(currentUser.tenantId, 'currency_v2', currency);
  }, [currentUser, currency]);
  // Retry locally queued cloud writes while this tenant is authenticated. A failed
  // save must not remain stranded on one browser until the next logout/login.
  useEffect(() => {
    const tid = currentUser?.tenantId;
    if (!tid || workspaceHydratedTenant !== tid) return;
    let cancelled = false;
    const retryPendingWrites = async () => {
      if (cancelled || !navigator.onLine || pendingSyncInFlightRef.current) return;
      if (getTenantPendingWorkspaceKeys(tid).length === 0) return;
      pendingSyncInFlightRef.current = true;
      try {
        await flushTenantPendingWorkspaceKeys(tid);
      } catch (error) {
        console.warn('Queued cloud workspace writes are still pending:', error);
      } finally {
        pendingSyncInFlightRef.current = false;
      }
    };
    void retryPendingWrites();
    const interval = window.setInterval(() => { void retryPendingWrites(); }, 5000);
    window.addEventListener('online', retryPendingWrites);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener('online', retryPendingWrites);
    };
  }, [currentUser?.tenantId, workspaceHydratedTenant]);

  // Shared company workspace sync: poll Neon every second while the tab is active.
  // Keep polling even while an entry/settings dialog is open, but defer applying a
  // remote snapshot until the dialog closes so an in-progress form is not disrupted.
  // The in-flight guard ensures slow requests can never overlap.
  useEffect(() => {
    const tid = currentUser?.tenantId;
    if (!tid) return;
    const pollWorkspace = async () => {
      if (workspaceHydratedTenant !== tid || document.visibilityState !== 'visible' || workspacePollInFlightRef.current) return;
      workspacePollInFlightRef.current = true;
      try {
        const latest = await fetchRssCoreWorkspace(tid);
        if (latest && latest.tenantId === tid && currentUserRef.current?.tenantId === tid && latest.data) {
          const snapshot = JSON.stringify(latest.data);
          // A changed server timestamp alone is not a data change. Another workspace
          // key may have been saved while the record lists are still unchanged.
          const dataChanged =
            lastWorkspaceDataSnapshotRef.current !== null &&
            snapshot !== lastWorkspaceDataSnapshotRef.current;
          const hasPendingLocalWrites = getTenantPendingWorkspaceKeys(tid).length > 0;

          // Never replace the local workspace while any local cloud write is pending.
          // Keep the old snapshot baseline in that case so the next poll can apply
          // remote changes after the queued write is confirmed by Neon.
          // The same deferral applies while a transaction/settings modal is open.
          if (
            dataChanged &&
            !hasPendingLocalWrites &&
            !isAddModalOpen &&
            !isCompanySettingsOpen
          ) {
            hydrateWorkspaceData(
              latest.data,
              currentUserRef.current.businessName || currentUserRef.current.fullName,
              currentUserRef.current.email
            );
            lastWorkspaceDataSnapshotRef.current = snapshot;
            if (latest.updatedAt) lastServerUpdatedAtRef.current = latest.updatedAt;
          } else if (
            !dataChanged &&
            !isAddModalOpen &&
            !isCompanySettingsOpen
          ) {
            // Timestamp-only changes update the checkpoint but never hydrate arrays.
            lastWorkspaceDataSnapshotRef.current = snapshot;
            if (latest.updatedAt) lastServerUpdatedAtRef.current = latest.updatedAt;
          }

          // Staff login accounts are loaded from a dedicated endpoint, not the
          // workspace users placeholder. Refresh them on the same one-second cycle.
        }
      } catch {
        // Keep the loop alive through transient network failures.
      } finally {
        workspacePollInFlightRef.current = false;
      }
    };
    // Durable Object SSE pushes a tenant-scoped event immediately after Neon confirms a write.
    // The one-second poll remains as a recovery path if the realtime stream disconnects.
    const realtimeController = new AbortController();
    const connectRealtime = async () => {
      while (!realtimeController.signal.aborted) {
        try {
          const token = getAuthToken();
          if (!token) break;
          const response = await fetch('/accounts/ledger/api/rss-core/workspace/events', {
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: 'text/event-stream',
              'Cache-Control': 'no-cache',
            },
            cache: 'no-store',
            signal: realtimeController.signal,
          });
          if (!response.ok || !response.body) {
            throw new Error(`Realtime workspace stream unavailable (HTTP ${response.status}).`);
          }
          void pollWorkspace();
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          while (!realtimeController.signal.aborted) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            let boundary = buffer.indexOf('\n\n');
            while (boundary >= 0) {
              const event = buffer.slice(0, boundary);
              buffer = buffer.slice(boundary + 2);
              if (event.includes('event: workspace-updated')) void pollWorkspace();
              boundary = buffer.indexOf('\n\n');
            }
          }
        } catch (error) {
          if (!realtimeController.signal.aborted) {
            console.warn('Realtime workspace stream disconnected; retrying:', error);
          }
        }
        if (!realtimeController.signal.aborted) {
          await new Promise((resolve) => window.setTimeout(resolve, 1500));
        }
      }
    };
    void connectRealtime();

    const interval = setInterval(() => { void pollWorkspace(); }, 1000);
    const refreshOnFocus = () => { void pollWorkspace(); };
    window.addEventListener('focus', refreshOnFocus);
    document.addEventListener('visibilitychange', refreshOnFocus);
    return () => {
      realtimeController.abort();
      clearInterval(interval);
      window.removeEventListener('focus', refreshOnFocus);
      document.removeEventListener('visibilitychange', refreshOnFocus);
    };
  }, [currentUser?.tenantId, workspaceHydratedTenant, isAddModalOpen, isCompanySettingsOpen, hydrateWorkspaceData]);

  // Staff login directory has its own endpoint; keep it on the same one-second
  // cadence and protect it from overlapping requests as well.
  useEffect(() => {
    const tid = currentUser?.tenantId;
    if (!tid) return;
    let cancelled = false;
    const refreshStaffDirectory = async () => {
      if (cancelled || document.visibilityState !== 'visible' || staffDirectoryPollInFlightRef.current) return;
      staffDirectoryPollInFlightRef.current = true;
      try {
        const latestStaffUsers = await rssCoreFetchStaffUsers();
        if (!cancelled && currentUserRef.current?.tenantId === tid && latestStaffUsers.length > 0) {
          setTenantUsers(latestStaffUsers);
        }
      } catch {
        // Staff refresh is best-effort; the workspace poll remains independent.
      } finally {
        staffDirectoryPollInFlightRef.current = false;
      }
    };
    void refreshStaffDirectory();
    const interval = setInterval(() => { void refreshStaffDirectory(); }, 1000);
    const refreshOnFocus = () => { void refreshStaffDirectory(); };
    window.addEventListener('focus', refreshOnFocus);
    document.addEventListener('visibilitychange', refreshOnFocus);
    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener('focus', refreshOnFocus);
      document.removeEventListener('visibilitychange', refreshOnFocus);
    };
  }, [currentUser?.tenantId]);

  const currentCashBalance = useMemo(() => {
    let c = company.openingCash;
    dayBook.forEach((row) => {
      c = c + row.cashIn - row.cashOut;
    });
    return c;
  }, [company.openingCash, dayBook]);

  const currentBankBalance = useMemo(() => {
    let b = company.openingBank;
    dayBook.forEach((row) => {
      b = b + row.bankIn - row.bankOut;
    });
    return b;
  }, [company.openingBank, dayBook]);

  const totalExpensesAmount = useMemo(() => {
    return expenses.reduce((sum, e) => sum + e.amount, 0);
  }, [expenses]);

  // Global search results & matched counts across all sheets
  const searchResults = useMemo(
    () =>
      buildGlobalSearchResults(
        {
          dayBook,
          sales,
          purchases,
          salary,
          staff_loans: staffLoans,
          loans,
          cheques,
          expenses,
          history,
        },
        globalSearch
      ),
    [dayBook, sales, purchases, salary, staffLoans, loans, cheques, expenses, history, globalSearch]
  );

  const hasGlobalSearch = globalSearch.trim().length > 0;

  const matchedCounts = useMemo(() => {
    if (!hasGlobalSearch) return undefined;
    return {
      dayBook: dayBook.filter((item) => matchesDayBook(item, globalSearch)).length,
      sales: sales.filter((item) => matchesSales(item, globalSearch)).length,
      purchases: purchases.filter((item) => matchesPurchase(item, globalSearch)).length,
      salary: salary.filter((item) => matchesSalary(item, globalSearch)).length,
      staff_loans: staffLoans.filter(
        (item) =>
          item.employeeName.toLowerCase().includes(globalSearch.toLowerCase()) ||
          item.loanId.toLowerCase().includes(globalSearch.toLowerCase()) ||
          item.notes.toLowerCase().includes(globalSearch.toLowerCase())
      ).length,
      loans: loans.filter((item) => matchesLoan(item, globalSearch)).length,
      cheques: cheques.filter((item) => matchesCheque(item, globalSearch)).length,
      expenses: expenses.filter((item) => matchesExpense(item, globalSearch)).length,
      history: history.filter((item) => matchesHistory(item, globalSearch)).length,
    };
  }, [hasGlobalSearch, dayBook, sales, purchases, salary, staffLoans, loans, cheques, expenses, history, globalSearch]);

  // Complete Auto-Linked Entity Profiles (Staff, Customers, Suppliers, Lenders, Parties)
  const linkedProfiles = useMemo(
    () =>
      buildAllLinkedProfiles({
        dayBook,
        sales,
        purchases,
        customers,
        suppliers,
        staffList,
        salary,
        staffLoans,
        loans,
        cheques,
        expenses,
        history,
      }),
    [dayBook, sales, purchases, customers, suppliers, staffList, salary, staffLoans, loans, cheques, expenses, history]
  );

  const handleOpenEntityProfile = useCallback(
    (nameOrId: string, preferredType?: EntityType) => {
      const match = findLinkedProfile(linkedProfiles, nameOrId, preferredType);
      if (match) {
        setSelectedProfileKey(match.key);
      } else {
        setSelectedProfileKey(null);
      }
      setActiveTab('directory');
    },
    [linkedProfiles]
  );

  const activeExcelSheetName = useMemo(() => {
    const map: Record<SheetTab, string> = {
      dashboard: 'Dashboard',
      reports: 'Reports',
      directory: 'Dashboard',
      daybook: 'Day Book',
      sales: 'Sales Register',
      purchases: 'Purchase Register',
      customers: 'Customers',
      suppliers: 'Suppliers',
      staff: 'Staff Details',
      banks: 'Bank Accounts',
      salary: 'Staff Salary',
      staff_loans: 'Staff Loans',
      loans: 'Loans & EMI',
      cheques: 'Cheques Register',
      expenses: 'Daily Expenses',
      budgeting: 'Daily Expenses',
      history: 'Activity History',
      formulas: 'Dashboard',
    };
    return map[activeTab] || 'Day Book';
  }, [activeTab]);

  // Flash toast notification
  const showToast = (msg: string) => {
    setNotification(msg);
    setTimeout(() => {
      setNotification((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  // Surface failed Neon writes instead of silently leaving data only in browser storage.
  useEffect(() => {
    const onCloudSaveError = (event: Event) => {
      const detail = (event as CustomEvent<{ key?: string; message?: string }>).detail;
      console.error('Ledger cloud save failed:', detail);
      showToast('Neon save failed' + (detail?.key ? ' for ' + detail.key : '') + ': ' + String(detail?.message || 'Database write was not confirmed.').slice(0, 140) + '. Local recovery is queued.');
    };
    window.addEventListener('rss-ledger-cloud-save-error', onCloudSaveError);
    return () => window.removeEventListener('rss-ledger-cloud-save-error', onCloudSaveError);
  }, []);

  // Activity Logger Helper — Always records WHO did it & exact WHEN, persisted immediately
  const logActivity = useCallback(
    (
      action: HistoryLogEntry['action'],
      module: HistoryLogEntry['module'],
      details: string,
      partyOrSubject: string,
      referenceNo?: string,
      amount?: number,
      actorOverride?: string
    ) => {
      const now = new Date();
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const pad = (n: number) => n.toString().padStart(2, '0');
      const hours24 = now.getHours();
      const ampm = hours24 >= 12 ? 'PM' : 'AM';
      const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
      const timestamp = `${pad(now.getDate())}-${months[now.getMonth()]}-${now.getFullYear()}, ${pad(
        hours12
      )}:${pad(now.getMinutes())}:${pad(now.getSeconds())} ${ampm}`;

      const actor = actorOverride || formatUserAttribution(currentUserRef.current);

      const newEntry: HistoryLogEntry = {
        id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        timestamp,
        action,
        module,
        referenceNo,
        partyOrSubject,
        details,
        amount,
        user: actor,
      };

      setHistory((prev) => {
        const next = [newEntry, ...prev];
        const activeTenant = currentUserRef.current?.tenantId;
        if (activeTenant && hydratedTenantRef.current === activeTenant) {
          void saveRssCoreWorkspaceKey(activeTenant, 'history', next);
        }
        return next;
      });
    },
    []
  );

  // Handlers for Add Operations
  const registerPaymentCheque = (details: any, type: 'Received' | 'Issued', amount: number, sourceReference: string) => {
    if (!details || amount <= 0) return;
    if (details.sourceChequeId) {
      setCheques((prev) => prev.map((item) => item.id === details.sourceChequeId ? { ...item, usedForPayment: true, usedForParty: details.usedForParty || '', usedForReference: sourceReference } : item));
      return;
    }
    const cheque: ChequeEntry = {
      id: `chq-auto-${sourceReference}`, chequeNo: String(details.chequeNo), bankName: String(details.bankName),
      branch: String(details.branch || ''), bankAccountId: details.bankAccountId, sourceReference,
      partyName: String(details.partyName), type, issueDate: String(details.chequeDate), dueDate: String(details.chequeDate),
      amount, status: 'Pending', notes: `Auto-registered from ${sourceReference}`,
    };
    setCheques((prev) => prev.some((item) => item.chequeNo === cheque.chequeNo) ? prev : [...prev, cheque]);
  };

  const handleAddDayBook = (entry: DayBookEntry) => {
    if (entry.paymentMode === 'Cheque' && entry.chequeDetails) {
      const received = entry.accountType === 'Sales' || entry.accountType === 'Customer Receipt' || entry.accountType === 'Capital/Misc';
      registerPaymentCheque(entry.chequeDetails, received ? 'Received' : 'Issued', entry.chequeDetails.amount || 0, entry.voucherNo);
      entry.cashIn = 0; entry.cashOut = 0; entry.bankIn = 0; entry.bankOut = 0;
    }
    setDayBook((prev) => [...prev, entry]);
    const amount = entry.cashIn || entry.cashOut || entry.bankIn || entry.bankOut;
    logActivity('ADD', 'Day Book', entry.particulars, entry.partyName, entry.voucherNo, amount);
    showToast(`Day Book entry ${entry.voucherNo} recorded successfully.`);
  };

  const handleAddSales = (entry: SalesEntry) => {
    setSales((prev) => [...prev, entry]);
    // Also post into Day Book if payment received immediately
    if (entry.amountPaid > 0) {
      const dbEntry: DayBookEntry = {
        id: `db-auto-${Date.now()}`,
        date: entry.date,
        voucherNo: `REC-${entry.invoiceNo.replace('INV-', '')}`,
        particulars: `Sales Collection against ${entry.invoiceNo}`,
        partyName: entry.customerName,
        accountType: 'Customer Receipt',
        cashIn: entry.paymentMode === 'Cash' || !entry.paymentMode ? entry.amountPaid : 0,
        cashOut: 0,
        bankIn: entry.paymentMode === 'Bank Transfer' || entry.paymentMode === 'UPI / Online' ? entry.amountPaid : 0,
        bankOut: 0,
        ...(entry.bankAccountId ? { bankAccountId: entry.bankAccountId } : {}),
        remarks: `Auto-posted from Sales billing`,
      };
      setDayBook((prev) => [...prev, dbEntry]);
    }
    if (entry.paymentMode === 'Cheque') registerPaymentCheque(entry.chequeDetails, 'Received', entry.amountPaid, entry.invoiceNo);
    logActivity('ADD', 'Sales', `Generated invoice for ${entry.itemsDescription}`, entry.customerName, entry.invoiceNo, entry.totalAmount);
    showToast(`Sales invoice ${entry.invoiceNo} saved.`);
  };

  const handleAddPurchase = (entry: PurchaseEntry) => {
    setPurchases((prev) => [...prev, entry]);
    // Post to Day Book if payment was made
    if (entry.amountPaid > 0) {
      const dbEntry: DayBookEntry = {
        id: `db-auto-${Date.now()}`,
        date: entry.date,
        voucherNo: `PMT-${entry.billNo.replace('PO-', '')}`,
        particulars: `Supplier payment against ${entry.billNo}`,
        partyName: entry.supplierName,
        accountType: 'Vendor Payment',
        cashIn: 0,
        cashOut: entry.paymentMode === 'Cash' ? entry.amountPaid : 0,
        bankIn: 0,
        bankOut: entry.paymentMode === 'Bank Transfer' || entry.paymentMode === 'UPI / Online' ? entry.amountPaid : 0,
        ...(entry.bankAccountId ? { bankAccountId: entry.bankAccountId } : {}),
        remarks: `Payment via ${entry.paymentMode}`,
        transactionDetails: `Supplier Payment · Bill ${entry.billNo}`,
      };
      setDayBook((prev) => [...prev, dbEntry]);
    }
    if (entry.paymentMode === 'Cheque') registerPaymentCheque(entry.chequeDetails, 'Issued', entry.amountPaid, entry.billNo);
    logActivity('ADD', 'Purchases', `Recorded purchase bill for ${entry.itemsDescription}`, entry.supplierName, entry.billNo, entry.totalAmount);
    showToast(`Purchase bill ${entry.billNo} recorded.`);
  };

  const handleAddStaffMember = (member: StaffMember) => {
    setStaffList((prev) => {
      if (prev.some((s) => s.employeeId.toLowerCase() === member.employeeId.toLowerCase())) {
        return prev;
      }
      const next = [...prev, member];
      if (currentUserRef.current?.tenantId && hydratedTenantRef.current === currentUserRef.current.tenantId) {
        saveTenantLocalStorage(currentUserRef.current.tenantId, 'staffList', next);
      }
      return next;
    });
    logActivity(
      'ADD',
      'Staff Salary',
      `Added ${member.employeeName} (${member.designation}) to Staff List @ ${member.dailyRate}/day`,
      member.employeeName,
      member.employeeId,
      member.dailyRate
    );
    showToast(`Staff member ${member.employeeName} added.`);
  };

  const handleAddSalary = (entry: StaffSalaryEntry) => {
    setSalary((prev) => [...prev, entry]);
    const entryDate = entry.paymentDate || new Date().toISOString().slice(0, 10);
    const loanDed = Math.max(0, Number(entry.loanDeductions) || 0);
    const newDayBookEntries: DayBookEntry[] = [];

    if (entry.paymentStatus === 'Paid') {
      // Gross salary payout before loan recovery so that adding the Loan Recovery Credit
      // yields exact net cash/bank outflow = entry.netPayable while showing both entries clearly.
      const grossSalaryOut = Math.max(0, entry.netPayable + loanDed);
      if (grossSalaryOut > 0) {
        newDayBookEntries.push({
          id: `db-sal-auto-${Date.now()}`,
          date: entryDate,
          voucherNo: `SAL-${entry.employeeId}`,
          particulars:
            loanDed > 0
              ? `Daily Salary for ${entry.employeeName} (${entry.attendanceDays}d @ ${entry.dailyRate}/day · Net ${currency}${entry.netPayable} after ${currency}${loanDed} loan ded)`
              : `Daily Salary Paid for ${entry.employeeName} (${entry.attendanceDays}d @ ${entry.dailyRate}/day)`,
          partyName: entry.employeeName,
          accountType: 'Salary',
          cashIn: 0,
          cashOut: entry.paymentMode === 'Cash' ? grossSalaryOut : 0,
          bankIn: 0,
          bankOut: entry.paymentMode === 'Bank Transfer' || entry.paymentMode === 'UPI / Online' ? grossSalaryOut : 0,
          ...(entry.bankAccountId ? { bankAccountId: entry.bankAccountId } : {}),
          remarks: `Paid via ${entry.paymentMode}`,
          transactionDetails: `Staff Salary · ${entry.employeeName} · ${entry.monthYear}`,
        });
      }
    }

    if (loanDed > 0) {
      // 1. Reduce active staff loan balance (FIFO across open loans for this staff member)
      let remainingToDeduct = loanDed;
      setStaffLoans((prev) =>
        prev.map((l) => {
          const matchesStaff =
            l.employeeId.trim().toLowerCase() === entry.employeeId.trim().toLowerCase() ||
            l.employeeName.trim().toLowerCase() === entry.employeeName.trim().toLowerCase();
          if (matchesStaff && l.balanceRemaining > 0 && remainingToDeduct > 0) {
            const applied = Math.min(l.balanceRemaining, remainingToDeduct);
            remainingToDeduct -= applied;
            const repaid = l.totalRepaid + applied;
            const balance = Math.max(0, l.loanAmount - repaid);
            return {
              ...l,
              totalRepaid: repaid,
              balanceRemaining: balance,
              status: balance === 0 ? 'Settled' : 'Active',
            };
          }
          return l;
        })
      );

      // 2. Post Loan Deduction into Day Book as a CREDITED entry (Cash In / Bank In)
      newDayBookEntries.push({
        id: `db-slr-auto-${Date.now() + 1}`,
        date: entryDate,
        voucherNo: `SLR-${entry.employeeId}`,
        particulars: `Staff Loan Deduction Credited (from Salary) — ${entry.employeeName}`,
        partyName: entry.employeeName,
        accountType: 'Loan',
        cashIn: entry.paymentMode === 'Cash' ? loanDed : 0,
        cashOut: 0,
        bankIn: entry.paymentMode === 'Bank Transfer' || entry.paymentMode === 'UPI / Online' ? loanDed : 0,
        ...(entry.bankAccountId ? { bankAccountId: entry.bankAccountId } : {}),
        bankOut: 0,
        remarks: `Auto-credited from salary (${entry.monthYear})`,
        transactionDetails: `Staff Loan Repayment · ${entry.employeeName}`,
      });

      logActivity(
        'UPDATE',
        'Staff Loans',
        `Deducted ${currency}${loanDed.toLocaleString()} from ${entry.employeeName}'s salary and credited Day Book`,
        entry.employeeName,
        `SLR-${entry.employeeId}`,
        loanDed
      );
    }

    if (entry.paymentStatus === 'Paid' && entry.paymentMode === 'Cheque') registerPaymentCheque(entry.chequeDetails, 'Issued', entry.netPayable, entry.id);

    if (newDayBookEntries.length > 0) {
      setDayBook((prev) => [...prev, ...newDayBookEntries]);
    }

    logActivity(
      'ADD',
      'Staff Salary',
      loanDed > 0
        ? `Daily salary logged (${entry.attendanceDays}d @ ${entry.dailyRate}/day, Loan Deducted: ${currency}${loanDed.toLocaleString()}, Net: ${currency}${entry.netPayable.toLocaleString()})`
        : `Daily salary logged (${entry.attendanceDays} day${entry.attendanceDays === 1 ? '' : 's'} @ ${entry.dailyRate}/day, ${entry.monthYear})`,
      entry.employeeName,
      entry.employeeId,
      entry.netPayable
    );
    showToast(
      loanDed > 0
        ? `Salary saved for ${entry.employeeName}. ${currency}${loanDed.toLocaleString()} deducted from loan & credited to Day Book.`
        : `Daily salary for ${entry.employeeName} saved.`
    );
  };

  const handleAddLoan = (entry: LoanEntry) => {
    setLoans((prev) => [...prev, entry]);
    if (entry.totalPaid > 0) {
      const dbEntry: DayBookEntry = {
        id: `db-loan-auto-${Date.now()}`,
        date: entry.startDate || new Date().toISOString().slice(0, 10),
        voucherNo: `EMI-${entry.loanNo}`,
        particulars: `Loan Repayment (${entry.loanType}) - ${entry.lenderName}`,
        partyName: entry.lenderName,
        accountType: 'Loan',
        cashIn: 0,
        cashOut: 0,
        bankIn: 0,
        bankOut: entry.totalPaid,
        remarks: `Auto-posted from Loans & EMI`,
        transactionDetails: `Loan Repayment · ${entry.loanType}`,
      };
      setDayBook((prev) => [...prev, dbEntry]);
    }
    logActivity('ADD', 'Loans', `Added new loan facility (${entry.loanType})`, entry.lenderName, entry.loanNo, entry.principalAmount);
    showToast(`Loan facility ${entry.loanNo} logged.`);
  };

  const handleAddCheque = (entry: ChequeEntry) => {
    setCheques((prev) => [...prev, entry]);
    if (entry.status === 'Cleared' && entry.amount > 0) {
      const dbEntry: DayBookEntry = {
        id: `db-chq-auto-${Date.now()}`,
        date: entry.clearingDate || entry.dueDate || entry.issueDate,
        voucherNo: entry.chequeNo,
        particulars: `Cheque cleared (${entry.type}): ${entry.bankName} - ${entry.notes || entry.partyName}`,
        partyName: entry.partyName,
        accountType: entry.type === 'Received' ? 'Customer Receipt' : 'Vendor Payment',
        ...(entry.bankAccountId ? { bankAccountId: entry.bankAccountId } : {}),
        cashIn: 0,
        cashOut: 0,
        bankIn: entry.type === 'Received' ? entry.amount : 0,
        bankOut: entry.type === 'Issued' ? entry.amount : 0,
        remarks: `Auto-posted from Cheques Register`,
        transactionDetails: `Cheque ${entry.type} · ${entry.chequeNo}`,
      };
      setDayBook((prev) => [...prev, dbEntry]);
    }
    logActivity('ADD', 'Cheques', `${entry.type} Cheque recorded from/to party`, entry.partyName, entry.chequeNo, entry.amount);
    showToast(`Cheque ${entry.chequeNo} registered.`);
  };

  const handleAddExpense = (entry: DailyExpenseEntry) => {
    setExpenses((prev) => [...prev, entry]);
    // Auto-reflect in Day Book as cash/bank out
    const dbEntry: DayBookEntry = {
      id: `db-exp-${Date.now()}`,
      date: entry.date,
      voucherNo: entry.voucherNo,
      particulars: `Expense: ${entry.category} - ${entry.description}`,
      partyName: entry.paidTo,
      accountType: 'Expense',
      cashIn: 0,
      cashOut: entry.paymentMode === 'Cash' ? entry.amount : 0,
      bankIn: 0,
      bankOut: entry.paymentMode === 'Bank Transfer' || entry.paymentMode === 'UPI / Online' ? entry.amount : 0,
      ...(entry.bankAccountId ? { bankAccountId: entry.bankAccountId } : {}),
      remarks: `Approved by ${entry.approvedBy}`,
      transactionDetails: `Expenses · ${entry.category} · ${entry.description}`,
    };
    if (entry.paymentMode === 'Cheque') { registerPaymentCheque(entry.chequeDetails, 'Issued', entry.amount, entry.voucherNo); dbEntry.cashOut = 0; dbEntry.bankOut = 0; }
    setDayBook((prev) => [...prev, dbEntry]);
    logActivity('ADD', 'Daily Expenses', entry.description, entry.paidTo, entry.voucherNo, entry.amount);
    showToast(`Daily expense ${entry.voucherNo} logged.`);
  };

  const handleUpdateBudget = (category: ExpenseCategory, limit: number) => {
    const cleanLimit = Math.max(0, Number(limit) || 0);
    setExpenseBudgets((prev) => ({
      ...prev,
      [category]: cleanLimit,
    }));
    logActivity(
      'UPDATE',
      'Budgeting',
      `Updated monthly spending limit for ${category} to ${currency}${cleanLimit.toLocaleString()}`,
      category,
      undefined,
      cleanLimit
    );
    showToast(`Monthly budget for ${category} updated.`);
  };

  const handleResetBudgets = () => {
    setExpenseBudgets(initialExpenseBudgets);
    logActivity(
      'RESET',
      'Budgeting',
      'Reset all monthly expense category budgets to default limits',
      company.name
    );
    showToast('Monthly category budgets reset to default limits.');
  };

  const handleAddCustomer = (c: CustomerMaster) => {
    setCustomers((prev) => [...prev, c]);
    logActivity('ADD', 'Customers', `Added customer ${c.name}`, c.name, c.customerId);
    showToast(`Customer ${c.name} added successfully.`);
  };

  const handleUpdateCustomer = (c: CustomerMaster) => {
    setCustomers((prev) => prev.map((item) => (item.id === c.id ? c : item)));
    logActivity('UPDATE', 'Customers', `Updated customer ${c.name}`, c.name, c.customerId);
    showToast(`Customer ${c.name} updated.`);
  };

  const handleDeleteCustomer = (id: string) => {
    const item = customers.find((c) => c.id === id);
    setCustomers((prev) => prev.filter((c) => c.id !== id));
    if (item) {
      logActivity('DELETE', 'Customers', `Deleted customer ${item.name}`, item.name, item.customerId);
      showToast(`Customer ${item.name} deleted.`);
    }
  };

  const handleAddSupplier = (s: SupplierMaster) => {
    setSuppliers((prev) => [...prev, s]);
    logActivity('ADD', 'Suppliers', `Added supplier ${s.name}`, s.name, s.supplierId);
    showToast(`Supplier ${s.name} added successfully.`);
  };

  const handleUpdateSupplier = (s: SupplierMaster) => {
    setSuppliers((prev) => prev.map((item) => (item.id === s.id ? s : item)));
    logActivity('UPDATE', 'Suppliers', `Updated supplier ${s.name}`, s.name, s.supplierId);
    showToast(`Supplier ${s.name} updated.`);
  };

  const handleDeleteSupplier = (id: string) => {
    const item = suppliers.find((s) => s.id === id);
    setSuppliers((prev) => prev.filter((s) => s.id !== id));
    if (item) {
      logActivity('DELETE', 'Suppliers', `Deleted supplier ${item.name}`, item.name, item.supplierId);
      showToast(`Supplier ${item.name} deleted.`);
    }
  };

  const handleAddBank = (b: Omit<BankMaster, 'id'>) => {
    const newBank: BankMaster = {
      ...b,
      id: 'bank_' + Math.random().toString(36).substring(2, 9),
    };
    setBanks((prev) => [...prev, newBank]);
    logActivity('ADD', 'Settings', `Added bank account ${newBank.accountName} (${newBank.bankName})`, newBank.bankName);
    showToast(`Bank account ${newBank.accountName} added successfully.`);
  };

  const handleUpdateBank = (b: BankMaster) => {
    setBanks((prev) => prev.map((item) => (item.id === b.id ? b : item)));
    logActivity('UPDATE', 'Settings', `Updated bank account ${b.accountName} (${b.bankName})`, b.bankName);
    showToast(`Bank account ${b.accountName} updated.`);
  };

  const handleDeleteBank = (id: string) => {
    const item = banks.find((b) => b.id === id);
    setBanks((prev) => prev.filter((b) => b.id !== id));
    if (item) {
      logActivity('DELETE', 'Settings', `Deleted bank account ${item.accountName} (${item.bankName})`, item.bankName);
      showToast(`Bank account ${item.accountName} deleted.`);
    }
  };

  const handleUpdateStaffMember = (s: StaffMember) => {
    setStaffList((prev) => prev.map((item) => (item.id === s.id ? s : item)));
    logActivity('UPDATE', 'Staff', `Updated staff member ${s.employeeName}`, s.employeeName, s.employeeId);
    showToast(`Staff member ${s.employeeName} updated.`);
  };

  const handleDeleteStaffMember = (id: string) => {
    const item = staffList.find((s) => s.id === id);
    setStaffList((prev) => prev.filter((s) => s.id !== id));
    if (item) {
      logActivity('DELETE', 'Staff', `Removed staff member ${item.employeeName}`, item.employeeName, item.employeeId);
      showToast(`Staff member ${item.employeeName} removed.`);
    }
  };

  // Status & Payment Updates
  const handleUpdateSalesPayment = (id: string, newPaid: number) => {
    const item = sales.find((s) => s.id === id);
    if (!item) return;

    setSales((prev) =>
      prev.map((s) => {
        if (s.id === id) {
          const balance = s.totalAmount - newPaid;
          return {
            ...s,
            amountPaid: newPaid,
            balanceDue: balance,
            paymentStatus: balance <= 0 ? 'Paid' : newPaid > 0 ? 'Partial' : 'Unpaid',
          };
        }
        return s;
      })
    );

    // Log Day Book receipt
    const diff = newPaid - item.amountPaid;
    if (diff > 0) {
      const dbEntry: DayBookEntry = {
        id: `db-rec-${Date.now()}`,
        date: new Date().toISOString().slice(0, 10),
        voucherNo: `REC-${item.invoiceNo}`,
        particulars: `Customer payment received against ${item.invoiceNo}`,
        partyName: item.customerName,
        accountType: 'Customer Receipt',
        cashIn: diff,
        cashOut: 0,
        bankIn: 0,
        bankOut: 0,
        remarks: 'Direct receipt settlement',
        transactionDetails: `Customer Payment · Invoice ${item.invoiceNo}`,
      };
      setDayBook((prev) => [...prev, dbEntry]);
    }

    logActivity('UPDATE', 'Sales', `Settled payment on invoice (Total Paid: ${newPaid})`, item.customerName, item.invoiceNo, diff);
    showToast(`Invoice ${item.invoiceNo} marked as Paid.`);
  };

  const handleUpdatePurchasePayment = (id: string, newPaid: number) => {
    const item = purchases.find((p) => p.id === id);
    if (!item) return;

    setPurchases((prev) =>
      prev.map((p) => {
        if (p.id === id) {
          const balance = p.totalAmount - newPaid;
          return {
            ...p,
            amountPaid: newPaid,
            balanceDue: balance,
            paymentStatus: balance <= 0 ? 'Paid' : newPaid > 0 ? 'Partial' : 'Unpaid',
          };
        }
        return p;
      })
    );
    const diff = newPaid - item.amountPaid;
    if (diff > 0) {
      const dbEntry: DayBookEntry = {
        id: `db-pmt-${Date.now()}`,
        date: new Date().toISOString().slice(0, 10),
        voucherNo: `PMT-${item.billNo.replace('PO-', '')}`,
        particulars: `Supplier payment settled against ${item.billNo}`,
        partyName: item.supplierName,
        accountType: 'Vendor Payment',
        cashIn: 0,
        cashOut: item.paymentMode === 'Cash' ? diff : 0,
        bankIn: 0,
        bankOut: item.paymentMode !== 'Cash' ? diff : 0,
        remarks: `Auto-posted from Purchases (${item.paymentMode})`,
        transactionDetails: `Supplier Payment · Bill ${item.billNo}`,
      };
      setDayBook((prev) => [...prev, dbEntry]);
    }
    logActivity('UPDATE', 'Purchases', `Released payment to supplier`, item.supplierName, item.billNo, newPaid);
    showToast(`Supplier bill ${item.billNo} updated.`);
  };

  const handleMarkSalaryPaid = (id: string) => {
    const item = salary.find((s) => s.id === id);
    if (!item) return;

    const todayStr = new Date().toISOString().slice(0, 10);
    setSalary((prev) =>
      prev.map((s) =>
        s.id === id ? { ...s, paymentStatus: 'Paid', paymentDate: todayStr } : s
      )
    );

    const loanDed = Math.max(0, Number(item.loanDeductions) || 0);
    const grossOut = Math.max(0, item.netPayable + loanDed);

    // Post to Day Book
    const dbEntry: DayBookEntry = {
      id: `db-sal-${Date.now()}`,
      date: todayStr,
      voucherNo: `SAL-${item.employeeId}`,
      particulars:
        loanDed > 0
          ? `Salary Disbursed for ${item.employeeName} (${item.monthYear} · Net ${currency}${item.netPayable} after ${currency}${loanDed} loan ded)`
          : `Salary Disbursed for ${item.employeeName} (${item.monthYear})`,
      partyName: item.employeeName,
      accountType: 'Salary',
      cashIn: 0,
      cashOut: item.paymentMode === 'Cash' ? grossOut : 0,
      bankIn: 0,
      bankOut: item.paymentMode !== 'Cash' ? grossOut : 0,
      remarks: `Paid via ${item.paymentMode}`,
    };
    setDayBook((prev) => [...prev, dbEntry]);

    logActivity('STATUS_CHANGE', 'Staff Salary', `Disbursed salary payout`, item.employeeName, item.employeeId, item.netPayable);
    showToast(`Salary disbursed to ${item.employeeName}.`);
  };

  const handleRecordEMIPayment = (loanId: string, emiAmount: number, details: { paymentMode: PaymentMode; bankAccountId?: string; chequeDetails?: ChequePaymentDetails; paymentDate: string }) => {
    const item = loans.find((loan) => loan.id === loanId);
    if (!item || emiAmount <= 0) return;
    if ((details.paymentMode === 'Bank Transfer' || details.paymentMode === 'UPI / Online') && !details.bankAccountId) { showToast('Select a saved company bank account before recording this EMI.'); return; }
    setLoans((prev) => prev.map((loan) => loan.id === loanId ? { ...loan, totalPaid: loan.totalPaid + emiAmount, remainingPrincipal: Math.max(0, loan.remainingPrincipal - emiAmount * 0.7) } : loan));
    const bankPayment = details.paymentMode === 'Bank Transfer' || details.paymentMode === 'UPI / Online';
    const voucherNo = `EMI-${item.loanNo}-${Date.now().toString().slice(-5)}`;
    const dbEntry: DayBookEntry = {
      id: `db-emi-${loanId}-${Date.now()}`, date: details.paymentDate, voucherNo,
      particulars: `Monthly EMI Installment for ${item.lenderName}`, partyName: item.lenderName,
      accountType: 'Loan', cashIn: 0, cashOut: details.paymentMode === 'Cash' ? emiAmount : 0,
      bankIn: 0, bankOut: bankPayment ? emiAmount : 0,
      ...(details.bankAccountId ? { bankAccountId: details.bankAccountId } : {}),
      paymentMode: details.paymentMode, ...(details.chequeDetails ? { chequeDetails: details.chequeDetails } : {}),
      remarks: `EMI payment via ${details.paymentMode}`,
    };
    if (details.paymentMode === 'Cheque') registerPaymentCheque(details.chequeDetails, 'Issued', emiAmount, voucherNo);
    setDayBook((prev) => [...prev, dbEntry]);
    logActivity('ADD', 'Loans', `Paid monthly EMI installment via ${details.paymentMode}`, item.lenderName, item.loanNo, emiAmount);
    showToast(`EMI payment of ${emiAmount} recorded for ${item.lenderName} via ${details.paymentMode}.`);
  };

  const handleUpdateChequeStatus = (id: string, status: 'Cleared' | 'Bounced' | 'Pending', details?: { bounceReasonCategory?: string; bounceReason?: string; resolved?: boolean }) => {
    const item = cheques.find((c) => c.id === id);
    if (!item) return;

    const todayStr = new Date().toISOString().slice(0, 10);
    setCheques((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        if (details?.resolved) return { ...c, status: 'Bounced', bounceResolutionStatus: 'Resolved', resolvedDate: todayStr };
        if (status === 'Bounced') return { ...c, status, bouncedDate: todayStr, bounceReasonCategory: details?.bounceReasonCategory || c.bounceReasonCategory, bounceReason: details?.bounceReason || '', bounceResolutionStatus: 'Bounced', resolvedDate: undefined, clearingDate: undefined };
        return { ...c, status, clearingDate: status === 'Cleared' ? todayStr : undefined };
      })
    );

    // If cheque cleared, post into Day Book
    if (status === 'Cleared' && item.status !== 'Cleared' && !dayBook.some((entry) => entry.id === `db-chq-${item.id}`)) {
      const dbEntry: DayBookEntry = {
        id: `db-chq-${item.id}`,
        date: todayStr,
        voucherNo: item.chequeNo,
        particulars: `Cheque clearance: ${item.bankName} - ${item.notes || item.partyName}`,
        partyName: item.usedForPayment ? (item.usedForParty || item.partyName) : item.partyName,
        accountType: item.type === 'Received' && !item.usedForPayment ? 'Customer Receipt' : 'Vendor Payment',
        cashIn: 0,
        cashOut: 0,
        bankIn: item.type === 'Received' && !item.usedForPayment ? item.amount : 0,
        bankOut: item.type === 'Issued' || item.usedForPayment ? item.amount : 0,
        ...(item.bankAccountId ? { bankAccountId: item.bankAccountId } : {}),
        remarks: `Cleared on ${todayStr}`,
      };
      setDayBook((prev) => [...prev, dbEntry]);
    }

    logActivity('STATUS_CHANGE', 'Cheques', `Cheque status updated to ${status}`, item.partyName, item.chequeNo, item.amount);
    showToast(`Cheque ${item.chequeNo} marked as ${status}.`);
  };

  // Deletions with Audit Log
  const handleDeleteDayBook = (id: string) => {
    const item = dayBook.find((d) => d.id === id);
    if (item && window.confirm(`Delete Day Book entry ${item.voucherNo}?`)) {
      setDayBook((prev) => prev.filter((d) => d.id !== id));
      logActivity('DELETE', 'Day Book', `Deleted voucher ${item.particulars}`, item.partyName, item.voucherNo);
      showToast(`Entry deleted.`);
    }
  };

  const handleDeleteSales = (id: string) => {
    const item = sales.find((s) => s.id === id);
    if (item && window.confirm(`Delete Sales Invoice ${item.invoiceNo}?`)) {
      setSales((prev) => prev.filter((s) => s.id !== id));
      logActivity('DELETE', 'Sales', `Deleted sales invoice`, item.customerName, item.invoiceNo, item.totalAmount);
      showToast(`Invoice deleted.`);
    }
  };

  const handleDeletePurchase = (id: string) => {
    const item = purchases.find((p) => p.id === id);
    if (item && window.confirm(`Delete Purchase Bill ${item.billNo}?`)) {
      setPurchases((prev) => prev.filter((p) => p.id !== id));
      logActivity('DELETE', 'Purchases', `Deleted purchase bill`, item.supplierName, item.billNo);
      showToast(`Bill deleted.`);
    }
  };

  const handleDeleteSalary = (id: string) => {
    const item = salary.find((s) => s.id === id);
    if (item && window.confirm(`Delete salary record for ${item.employeeName}?`)) {
      setSalary((prev) => prev.filter((s) => s.id !== id));
      logActivity('DELETE', 'Staff Salary', `Deleted salary record`, item.employeeName, item.employeeId);
      showToast(`Salary record deleted.`);
    }
  };

  const handleDeleteLoan = (id: string) => {
    const item = loans.find((l) => l.id === id);
    if (item && window.confirm(`Delete loan record ${item.loanNo}?`)) {
      setLoans((prev) => prev.filter((l) => l.id !== id));
      logActivity('DELETE', 'Loans', `Deleted loan facility`, item.lenderName, item.loanNo);
      showToast(`Loan record deleted.`);
    }
  };

  const handleDeleteCheque = (id: string) => {
    const item = cheques.find((c) => c.id === id);
    if (item && window.confirm(`Delete cheque ${item.chequeNo}?`)) {
      setCheques((prev) => prev.filter((c) => c.id !== id));
      logActivity('DELETE', 'Cheques', `Deleted cheque`, item.partyName, item.chequeNo);
      showToast(`Cheque deleted.`);
    }
  };

  const handleDeleteExpense = (id: string) => {
    const item = expenses.find((e) => e.id === id);
    if (item && window.confirm(`Delete expense voucher ${item.voucherNo}?`)) {
      setExpenses((prev) => prev.filter((e) => e.id !== id));
      logActivity('DELETE', 'Daily Expenses', `Deleted expense voucher`, item.paidTo, item.voucherNo);
      showToast(`Expense voucher deleted.`);
    }
  };

  const handleAddStaffLoan = (entry: StaffLoanEntry) => {
    setStaffLoans((prev) => [entry, ...prev]);
    const dbEntry: DayBookEntry = {
      id: `db-slo-${Date.now()}`,
      date: entry.date || new Date().toISOString().slice(0, 10),
      voucherNo: entry.loanId,
      particulars: `Staff Advance Loan: ${entry.employeeName} - ${entry.notes}`,
      partyName: entry.employeeName,
      accountType: 'Loan',
      cashIn: 0,
      cashOut: entry.loanAmount,
      bankIn: 0,
      bankOut: 0,
      remarks: `Staff loan advance`,
    };
    setDayBook((prev) => [...prev, dbEntry]);
    logActivity(
      'ADD',
      'Staff Loans',
      `Issued staff loan ${entry.loanId} to ${entry.employeeName} (${entry.notes})`,
      entry.employeeName,
      entry.loanId,
      entry.loanAmount
    );
    showToast(`Staff loan ${entry.loanId} recorded & linked to ${entry.employeeName}'s salary sheet.`);
  };

  const handleSettleStaffLoan = (id: string, amount: number) => {
    const item = staffLoans.find((l) => l.id === id);
    if (!item) return;
    const applied = Math.min(item.balanceRemaining, Math.max(0, amount));
    if (applied <= 0) return;

    setStaffLoans((prev) =>
      prev.map((l) => {
        if (l.id === id) {
          const repaid = l.totalRepaid + applied;
          const balance = Math.max(0, l.loanAmount - repaid);
          return {
            ...l,
            totalRepaid: repaid,
            balanceRemaining: balance,
            status: balance === 0 ? 'Settled' : 'Active',
          };
        }
        return l;
      })
    );

    // Post repayment as a CREDITED entry (Cash In) in Day Book
    const dbEntry: DayBookEntry = {
      id: `db-slr-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      voucherNo: `SLR-${item.loanId}`,
      particulars: `Staff Loan Repayment Credited — ${item.employeeName} (${item.loanId})`,
      partyName: item.employeeName,
      accountType: 'Loan',
      cashIn: applied,
      cashOut: 0,
      bankIn: 0,
      bankOut: 0,
      remarks: `Direct loan repayment credited`,
    };
    setDayBook((prev) => [...prev, dbEntry]);

    logActivity(
      'UPDATE',
      'Staff Loans',
      `Recorded staff loan repayment of ${currency}${applied.toLocaleString()} & credited Day Book`,
      item.employeeName,
      item.loanId,
      applied
    );
    showToast(`Repayment of ${currency}${applied.toLocaleString()} recorded & credited in Day Book.`);
  };

  const handleDeleteStaffLoan = (id: string) => {
    const item = staffLoans.find((l) => l.id === id);
    if (item && window.confirm(`Delete staff loan entry ${item.loanId}?`)) {
      setStaffLoans((prev) => prev.filter((l) => l.id !== id));
      logActivity(
        'DELETE',
        'Staff Loans',
        `Deleted staff loan entry ${item.loanId}`,
        item.employeeName,
        item.loanId,
        item.loanAmount
      );
      showToast('Staff loan entry deleted');
    }
  };

  // Export to Formatted Excel Workbook (ExcelJS with Tables, Styles & Live Formulas)
  const handleExportExcel = async () => {
    try {
      const result = await exportCompleteExcelWorkbook({
        company,
        dayBook,
        sales,
        purchases,
        salary,
        staffList,
        staffLoans,
        loans,
        cheques,
        expenses,
        history,
        currency,
      });
      setExportDownloadLink(result);
      logActivity(
        'EXPORT',
        'Settings',
        'Generated formatted multi-sheet Excel Workbook (.xlsx) with structured tables & live formulas',
        company.name
      );
      showToast('Formatted Excel workbook (.xlsx) ready to download!');
    } catch (err) {
      console.error('Excel export error:', err);
      showToast('Failed to generate Excel workbook. Please try again.');
    }
  };

  // Clear All Data & Start Fresh inside current customer workspace only (preserves users & audit trail)
  const handleResetData = () => {
    const cleanCompany: CompanyProfile = {
      ...initialCompanyProfile,
      name: currentUser?.businessName || currentUser?.fullName || initialCompanyProfile.name,
      email: currentUser?.email || '',
    };
    setCompany(cleanCompany);
    setDayBook([]);
    setSales([]);
    setPurchases([]);
    setCustomers([]);
    setSuppliers([]);
    setBanks([]);
    setStaffList([]);
    setSalary([]);
    setStaffLoans([]);
    setLoans([]);
    setCheques([]);
    setExpenses([]);
    setExpenseBudgets(initialExpenseBudgets);
    setCurrency('Rs.');
    setGlobalSearch('');
    setDateRange(EMPTY_DATE_RANGE);
    setSelectedProfileKey(null);
    if (currentUser?.tenantId) {
      void resetRssCoreWorkspaceData(currentUser.tenantId);
    }

    logActivity(
      'RESET',
      'Settings',
      'Cleared all ledger data to start fresh (users & audit trail preserved)',
      cleanCompany.name
    );
    showToast('Workspace ledger cleared. Ready for fresh entries.');
  };

  // Restore full ledger snapshot from a validated encrypted .rssbackup file, Google Drive, or local recovery point
  const handleRestoreBackup = async (
    payload: LedgerBackupPayload,
    options: { restoreUsers: boolean; sourceLabel: string }
  ) => {
    const d = payload.data;
    const nextCompany = d.company || initialCompanyProfile;
    const nextDayBook = d.dayBook || [];
    const nextSales = d.sales || [];
    const nextPurchases = d.purchases || [];
    const nextCustomers = Array.isArray(d.customers) ? d.customers : customers;
    const nextSuppliers = Array.isArray(d.suppliers) ? d.suppliers : suppliers;
    const nextBanks = Array.isArray(d.banks) ? d.banks : banks;
    const nextStaffList = d.staffList || [];
    const nextSalary = d.salary || [];
    const nextStaffLoans = d.staffLoans || [];
    const nextLoans = d.loans || [];
    const nextCheques = d.cheques || [];
    const nextExpenses = d.expenses || [];
    const nextBudgets = { ...initialExpenseBudgets, ...(d.expenseBudgets || {}) };
    const nextCurrency = d.currency || nextCompany.currencySymbol || 'Rs.';
    const nextHistory = Array.isArray(d.history) ? d.history : history;

    setCompany(nextCompany);
    setDayBook(nextDayBook);
    setSales(nextSales);
    setPurchases(nextPurchases);
    setCustomers(nextCustomers);
    setSuppliers(nextSuppliers);
    setBanks(nextBanks);
    setStaffList(nextStaffList);
    setSalary(nextSalary);
    setStaffLoans(nextStaffLoans);
    setLoans(nextLoans);
    setCheques(nextCheques);
    setExpenses(nextExpenses);
    setExpenseBudgets(nextBudgets);
    setCurrency(nextCurrency);
    setHistory(nextHistory);

    if (currentUser?.tenantId) {
      await saveRssCoreWorkspaceSnapshot(currentUser.tenantId, {
        company: nextCompany,
        daybook: nextDayBook,
        sales: nextSales,
        purchases: nextPurchases,
        customers: nextCustomers,
        suppliers: nextSuppliers,
        banks: nextBanks,
        staffList: nextStaffList,
        salary: nextSalary,
        staff_loans: nextStaffLoans,
        loans: nextLoans,
        cheques: nextCheques,
        expenses: nextExpenses,
        budgets: nextBudgets,
        currency_v2: nextCurrency,
        history: nextHistory,
      });
    }

    setGlobalSearch('');
    setDateRange(EMPTY_DATE_RANGE);
    setSelectedProfileKey(null);

    logActivity(
      'IMPORT',
      'Settings',
      `Restored full ledger backup from "${options.sourceLabel}" (${nextDayBook.length} Day Book, ${nextSales.length} Sales, ${nextPurchases.length} Purchases, ${nextStaffLoans.length} Staff Loans)`,
      nextCompany.name
    );
    showToast(`Backup restored and saved to Neon from ${options.sourceLabel}.`);
  };

  // Auth Lifecycle: Login / Register -> Hydrate isolated RSS Core customer workspace
  const handleAuthSuccess = async (user: UserAccount) => {
    hydratedTenantRef.current = null;
    setWorkspaceHydratedTenant(null);
    lastServerUpdatedAtRef.current = null;
    lastWorkspaceDataSnapshotRef.current = null;
    setActiveDriveTenant(user.tenantId);
    void restoreGoogleDriveConnection(user.tenantId);
    persistCurrentUser(user);
    setCurrentUser(user);
    currentUserRef.current = user;
    setActiveTab('dashboard');
    setGlobalSearch('');
    setDateRange(EMPTY_DATE_RANGE);
    setSelectedProfileKey(null);

    // 1. Load fast tenant cache immediately so offline or desktop start is instant
    const cachedSnapshot: Record<string, unknown> = {
      company: loadTenantLocalStorage(user.tenantId, 'company', {
        ...initialCompanyProfile,
        name: user.businessName || user.fullName || initialCompanyProfile.name,
        email: user.email,
      }),
      daybook: loadTenantLocalStorage(user.tenantId, 'daybook', []),
      sales: loadTenantLocalStorage(user.tenantId, 'sales', []),
      purchases: loadTenantLocalStorage(user.tenantId, 'purchases', []),
      customers: loadTenantLocalStorage(user.tenantId, 'customers', []),
      suppliers: loadTenantLocalStorage(user.tenantId, 'suppliers', []),
      banks: loadTenantLocalStorage(user.tenantId, 'banks', []),
      salary: loadTenantLocalStorage(user.tenantId, 'salary', []),
      staff_loans: loadTenantLocalStorage(user.tenantId, 'staff_loans', []),
      loans: loadTenantLocalStorage(user.tenantId, 'loans', []),
      cheques: loadTenantLocalStorage(user.tenantId, 'cheques', []),
      expenses: loadTenantLocalStorage(user.tenantId, 'expenses', []),
      staffList: loadTenantLocalStorage(user.tenantId, 'staffList', []),
      history: loadTenantLocalStorage(user.tenantId, 'history', []),
      budgets: loadTenantLocalStorage(user.tenantId, 'budgets', initialExpenseBudgets),
      currency_v2: loadTenantLocalStorage(user.tenantId, 'currency_v2', 'Rs.'),
    };
    hydrateWorkspaceData(cachedSnapshot, user.businessName || user.fullName, user.email);

    // 2. Fetch the authoritative Neon workspace. A failed read must never be
    // treated as an empty workspace, otherwise default state could overwrite real data.
    let remote: RssCoreWorkspaceResponse;
    try {
      remote = await fetchRssCoreWorkspace(user.tenantId);
    } catch (error) {
      console.error('Neon workspace load blocked:', error);
      showToast('Cloud data could not be loaded. Your saved records are protected; please sign in again when the connection is restored.');
      logoutCurrentUser();
      persistCurrentUser(null);
      setCurrentUser(null);
      currentUserRef.current = null;
      hydratedTenantRef.current = null;
      return;
    }
    if (remote && remote.tenantId === user.tenantId && remote.data) {
      lastServerUpdatedAtRef.current = remote.updatedAt;
      // Company profile edits are Admin-only. Drop a stale queued company key for
      // non-admin users before replaying local recovery data; otherwise the retry
      // loop resubmits that forbidden key and keeps raising the Neon permission toast.
      const isAdminForWorkspace = Boolean(user.isWorkspaceOwner || user.role === 'Admin');
      if (!isAdminForWorkspace) clearPendingWorkspaceKey(user.tenantId, 'company');
      const pendingLocalKeys = getTenantPendingWorkspaceKeys(user.tenantId).filter(
        (key) => isAdminForWorkspace || key !== 'company'
      );
      if (pendingLocalKeys.length > 0) {
        // Replay only locally marked, unconfirmed writes over an older cloud snapshot.
        const recoveredData = { ...remote.data };
        for (const key of pendingLocalKeys) {
          if (Object.prototype.hasOwnProperty.call(cachedSnapshot, key)) recoveredData[key] = cachedSnapshot[key];
        }
        hydrateWorkspaceData(recoveredData, user.businessName || user.fullName, user.email);
        try {
          await syncTenantPendingWorkspaceKeys(user.tenantId, cachedSnapshot);
          lastServerUpdatedAtRef.current = new Date().toISOString();
          showToast('Recovered and synchronized changes that were pending before the previous refresh.');
        } catch (error) {
          console.error('Pending workspace changes could not be synchronized:', error);
          showToast('Some changes are still waiting to sync. Keep this page open and check your connection.');
        }
      } else {
      const remoteHasLedgerRecords =
        (Array.isArray(remote.data.daybook) && remote.data.daybook.length > 0) ||
        (Array.isArray(remote.data.sales) && remote.data.sales.length > 0) ||
        (Array.isArray(remote.data.purchases) && remote.data.purchases.length > 0) ||
        (Array.isArray(remote.data.customers) && remote.data.customers.length > 0) ||
        (Array.isArray(remote.data.suppliers) && remote.data.suppliers.length > 0);
      const cachedHasLedgerRecords =
        (Array.isArray(cachedSnapshot.daybook) && cachedSnapshot.daybook.length > 0) ||
        (Array.isArray(cachedSnapshot.sales) && cachedSnapshot.sales.length > 0) ||
        (Array.isArray(cachedSnapshot.purchases) && cachedSnapshot.purchases.length > 0) ||
        (Array.isArray(cachedSnapshot.customers) && cachedSnapshot.customers.length > 0) ||
        (Array.isArray(cachedSnapshot.suppliers) && cachedSnapshot.suppliers.length > 0);
      if (!remoteHasLedgerRecords && cachedHasLedgerRecords) {
        // Protect against an accidentally empty cloud snapshot on refresh. Restore the
        // locally cached records to the cloud instead of replacing the UI with blank data.
        hydrateWorkspaceData(cachedSnapshot, user.businessName || user.fullName, user.email);
        await saveRssCoreWorkspaceSnapshot(user.tenantId, cachedSnapshot);
        lastServerUpdatedAtRef.current = new Date().toISOString();
        showToast('Recovered your saved ledger records from this device and synchronized them to the cloud.');
      } else {
        hydrateWorkspaceData(remote.data, user.businessName || user.fullName, user.email);
      }
      if (Array.isArray(remote.users)) {
        setTenantUsers(remote.users);
      }
      const isEmptyWorkspace =
        (!Array.isArray(remote.data.daybook) || remote.data.daybook.length === 0) &&
        (!Array.isArray(remote.data.sales) || remote.data.sales.length === 0) &&
        (!Array.isArray(remote.data.purchases) || remote.data.purchases.length === 0);
      setLegacyImportAvailable(isEmptyWorkspace && hasUnclaimedLegacyLedgerData());
      }
    } else {
      // First login after Neon activation: migrate this browser's existing cached ledger
      // only when the account has no cloud workspace yet. The server uses INSERT ... DO NOTHING.
      if (remote && remote.tenantId === user.tenantId && remote.data === null) {
        try {
          // If this account has no Neon workspace yet, automatically migrate any
          // unclaimed records from the older shared/v2 browser storage namespaces.
          // This is the transition that previously left old local records stranded.
          const initializationSnapshot: Record<string, unknown> = { ...cachedSnapshot };
          const legacySnapshot = hasUnclaimedLegacyLedgerData()
            ? consumeLegacyLedgerSnapshot()
            : null;
          if (legacySnapshot) {
            for (const [key, legacyValue] of Object.entries(legacySnapshot)) {
              const currentValue = initializationSnapshot[key];
              if (Array.isArray(legacyValue)) {
                if (!Array.isArray(currentValue) || currentValue.length === 0) {
                  if (legacyValue.length > 0) initializationSnapshot[key] = legacyValue;
                }
              } else if (key === 'company' || key === 'budgets') {
                if (!currentValue || typeof currentValue !== 'object' || Object.keys(currentValue as object).length === 0) {
                  initializationSnapshot[key] = legacyValue;
                }
              } else if (currentValue === undefined || currentValue === null || currentValue === '') {
                initializationSnapshot[key] = legacyValue;
              }
            }
          }

          // Legacy storage is marked claimed during extraction, so immediately
          // duplicate the migrated payload into tenant-scoped recovery storage.
          // This protects the data if Neon initialization fails or races another login.
          Object.assign(cachedSnapshot, initializationSnapshot);
          for (const [key, value] of Object.entries(initializationSnapshot)) {
            saveTenantLocalStorage(user.tenantId, key, value);
          }

          // The API uses INSERT ... DO NOTHING, so another session's initialized
          // workspace cannot be overwritten by this migration attempt.
          await initializeRssCoreWorkspaceSnapshot(user.tenantId, initializationSnapshot);
          const initialized = await fetchRssCoreWorkspace(user.tenantId);
          if (initialized?.data) {
            lastServerUpdatedAtRef.current = initialized.updatedAt;
            hydrateWorkspaceData(initialized.data, user.businessName || user.fullName, user.email);
            if (legacySnapshot) {
              for (const [key, value] of Object.entries(initialized.data)) {
                saveTenantLocalStorage(user.tenantId, key, value);
              }
              showToast('Migrated your previous browser ledger records into the cloud database.');
            }
          }
        } catch (error) {
          console.error('Neon workspace initialization failed:', error);
          showToast('Cloud database is not ready. Your current browser data is still available.');
        }
      }
      const staff = await rssCoreFetchStaffUsers();
      setTenantUsers(staff.length > 0 ? staff : [user]);
      setLegacyImportAvailable(false);
    }

    // Load navigation order from the authenticated user's private preference record.
    // A tenant-local fallback is used only when the preference endpoint is unavailable.
    const localUserSheetOrder = loadTenantLocalStorage<SheetTab[]>(
      user.tenantId,
      `user_sheet_order_${user.id}`,
      DEFAULT_SHEET_ORDER
    );
    try {
      const savedUserSheetOrder = await fetchRssCoreUserSheetOrder(user.tenantId, user.id);
      setSheetOrder(savedUserSheetOrder && savedUserSheetOrder.length > 0
        ? savedUserSheetOrder as SheetTab[]
        : localUserSheetOrder);
    } catch (error) {
      console.error('User sheet order load failed:', error);
      setSheetOrder(localUserSheetOrder);
    }

    // Establish the polling comparison baseline from the latest authoritative Neon
    // snapshot before realtime polling starts. Without this, the first poll after
    // login can treat a remote update as a baseline (rather than a change) and
    // leave this client stale until another write occurs.
    try {
      const baseline = await fetchRssCoreWorkspace(user.tenantId);
      if (baseline?.tenantId === user.tenantId && baseline.data) {
        lastWorkspaceDataSnapshotRef.current = JSON.stringify(baseline.data);
        if (baseline.updatedAt) lastServerUpdatedAtRef.current = baseline.updatedAt;
      }
    } catch (error) {
      // The poll loop can establish a baseline on its first successful fetch.
      console.warn('Realtime workspace baseline could not be initialized during login:', error);
    }

    hydratedTenantRef.current = user.tenantId;
    setWorkspaceHydratedTenant(user.tenantId);
    logActivity(
      'LOGIN',
      'Users',
      `Signed into isolated RSS Core workspace (${user.businessName || user.fullName})`,
      user.fullName,
      user.username,
      undefined,
      formatUserAttribution(user)
    );
    showToast(`Signed in as ${user.fullName} (${user.role})`);
  };

  const handleImportLegacyData = async () => {
    if (!currentUser) return;
    const snapshot = consumeLegacyLedgerSnapshot();
    setLegacyImportAvailable(false);
    if (!snapshot) return;
    hydrateWorkspaceData(snapshot, currentUser.businessName || currentUser.fullName, currentUser.email);
    await saveRssCoreWorkspaceSnapshot(currentUser.tenantId, snapshot);
    logActivity(
      'IMPORT',
      'Settings',
      'Imported previous browser ledger snapshot into isolated workspace',
      currentUser.businessName || currentUser.fullName
    );
    showToast('Previous browser ledger imported into your isolated workspace.');
  };

  const handleLogout = async (alreadySaved = false) => {
    const active = currentUserRef.current;
    if (!alreadySaved && active?.tenantId) {
      try {
        await flushTenantPendingWorkspaceKeys(active.tenantId);
      } catch (error) {
        console.error('Ledger logout blocked because cloud changes are not confirmed:', error);
        showToast('Your latest changes are not confirmed in Neon yet. Please wait for synchronization before logging out.');
        return;
      }
    }
    if (active) {
      logActivity(
        'LOGOUT',
        'Users',
        `Signed out & locked workspace (${active.fullName})`,
        active.fullName,
        active.username,
        undefined,
        formatUserAttribution(active)
      );
    }
    hydratedTenantRef.current = null;
    setWorkspaceHydratedTenant(null);
    lastServerUpdatedAtRef.current = null;
    lastWorkspaceDataSnapshotRef.current = null;
    logoutCurrentUser();
    setActiveDriveTenant(null);
    setTenantUsers([]);
    setLegacyImportAvailable(false);
    setCurrentUser(null);
    currentUserRef.current = null;
    setIsLoginModalOpen(false);
    setIsBackupUpdateOpen(false);
    setIsAddModalOpen(false);
    setIsCompanySettingsOpen(false);
    setCompany(initialCompanyProfile);
    setDayBook([]);
    setSales([]);
    setPurchases([]);
    setCustomers([]);
    setSuppliers([]);
    setBanks([]);
    setStaffList([]);
    setSalary([]);
    setStaffLoans([]);
    setLoans([]);
    setCheques([]);
    setExpenses([]);
    setHistory([]);
    setExpenseBudgets(initialExpenseBudgets);
  };

  const requestSaveAndExit = (intent: 'logout' | 'close') => {
    setExitIntent(intent);
    setExitSaveError(null);
    setIsExitConfirmOpen(true);
  };

  const handleConfirmSaveAndExit = async () => {
    if (isSavingExit) return;
    setIsSavingExit(true);
    setExitSaveError(null);
    const active = currentUserRef.current;
    try {
      if (active?.tenantId) {
        await flushTenantPendingWorkspaceKeys(active.tenantId);
        const remaining = getTenantPendingWorkspaceKeys(active.tenantId);
        if (remaining.length > 0) throw new Error('Some changes are still waiting to be confirmed by Neon. Please stay in the ledger and retry.');
      }
      setIsExitConfirmOpen(false);
      if (exitIntent === 'logout') {
        await handleLogout(true);
      } else {
        const desktop = (window as Window & { rssDesktop?: { confirmClose?: () => void } }).rssDesktop;
        if (desktop?.confirmClose) desktop.confirmClose();
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Neon could not confirm all pending changes.';
      setExitSaveError(message);
      showToast('Save failed. RSS Account Ledger will remain open.');
    } finally {
      setIsSavingExit(false);
    }
  };

  // Electron window-close requests open the same Save & Exit confirmation as the website.
  useEffect(() => {
    const desktop = (window as Window & { rssDesktop?: { onCloseRequested?: (callback: () => void) => (() => void) } }).rssDesktop;
    return desktop?.onCloseRequested?.(() => requestSaveAndExit('close'));
  }, []);

  // Browsers only permit their built-in confirmation text. Warn on every full-page exit/reload while signed in.
  useEffect(() => {
    if (!currentUser?.tenantId) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [currentUser?.tenantId]);

  // Restore the persisted login after refresh; an explicit logout clears this session.
  useEffect(() => {
    const restoredUser = getCurrentUser();
    if (restoredUser && getAuthToken()) {
      void handleAuthSuccess(restoredUser);
    }
  }, []);

  // Open Unified Add Transaction Modal (always synced to current sheet unless overridden)
  const openAddModal = (
    sheet?: SheetTab,
    staffId?: string,
    expenseCategory?: ExpenseCategory
  ) => {
    setEditingRecord(null);
    setAddModalTab(sheet || activeTab);
    setPreselectedStaffId(staffId);
    setPreselectedExpenseCategory(expenseCategory);
    setIsAddModalOpen(true);
  };

  const openEditModal = (
    type: 'daybook' | 'sales' | 'purchases' | 'salary' | 'loans' | 'cheques' | 'expenses',
    data: any
  ) => {
    setEditingRecord({ type, data });
    setAddModalTab(type);
    setIsAddModalOpen(true);
  };

  // Update Handlers for Editable Entries
  const handleUpdateDayBook = (updated: DayBookEntry) => {
    setDayBook((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    const amount = updated.cashIn || updated.cashOut || updated.bankIn || updated.bankOut;
    logActivity('UPDATE', 'Day Book', `Updated voucher: ${updated.particulars}`, updated.partyName, updated.voucherNo, amount);
    showToast(`Day Book entry ${updated.voucherNo} updated.`);
  };

  const handleUpdateSales = (updated: SalesEntry) => {
    const previous = sales.find((s) => s.id === updated.id);
    const receivedDelta = Math.max(0, updated.amountPaid - (previous?.amountPaid || 0));
    setSales((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    if (receivedDelta > 0) {
      if (updated.paymentMode === 'Cheque') registerPaymentCheque(updated.chequeDetails, 'Received', receivedDelta, updated.invoiceNo);
      else setDayBook((prev) => [...prev, {
        id: `db-rec-edit-${updated.id}-${updated.amountPaid}`, date: new Date().toISOString().slice(0,10),
        voucherNo: `REC-${updated.invoiceNo}`, particulars: `Customer payment received against ${updated.invoiceNo}`,
        partyName: updated.customerName, accountType: 'Customer Receipt',
        cashIn: updated.paymentMode === 'Cash' || !updated.paymentMode ? receivedDelta : 0, cashOut: 0,
        bankIn: updated.paymentMode === 'Bank Transfer' || updated.paymentMode === 'UPI / Online' ? receivedDelta : 0, bankOut: 0,
        ...(updated.bankAccountId ? { bankAccountId: updated.bankAccountId } : {}),
        remarks: `Invoice settlement via ${updated.paymentMode || 'Cash'}`, transactionDetails: `Customer Payment · Invoice ${updated.invoiceNo}`,
      }]);
    }
    logActivity('UPDATE', 'Sales', `Updated sales invoice for ${updated.itemsDescription}`, updated.customerName, updated.invoiceNo, updated.totalAmount);
    showToast(`Sales invoice ${updated.invoiceNo} updated.`);
  };

  const handleUpdatePurchase = (updated: PurchaseEntry) => {
    const previous = purchases.find((p) => p.id === updated.id);
    const paidDelta = Math.max(0, updated.amountPaid - (previous?.amountPaid || 0));
    setPurchases((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    if (paidDelta > 0) {
      if (updated.paymentMode === 'Cheque') registerPaymentCheque(updated.chequeDetails, 'Issued', paidDelta, updated.billNo);
      else setDayBook((prev) => [...prev, {
        id: `db-pur-edit-${updated.id}-${updated.amountPaid}`, date: new Date().toISOString().slice(0,10),
        voucherNo: `PMT-${updated.billNo}`, particulars: `Supplier payment against ${updated.billNo}`,
        partyName: updated.supplierName, accountType: 'Vendor Payment',
        cashIn: 0, cashOut: updated.paymentMode === 'Cash' ? paidDelta : 0,
        bankIn: 0, bankOut: updated.paymentMode === 'Bank Transfer' || updated.paymentMode === 'UPI / Online' ? paidDelta : 0,
        ...(updated.bankAccountId ? { bankAccountId: updated.bankAccountId } : {}),
        remarks: `Bill settlement via ${updated.paymentMode}`, transactionDetails: `Supplier Payment · Bill ${updated.billNo}`,
      }]);
    }
    logActivity('UPDATE', 'Purchases', `Updated purchase bill for ${updated.itemsDescription}`, updated.supplierName, updated.billNo, updated.totalAmount);
    showToast(`Purchase bill ${updated.billNo} updated.`);
  };

  const handleUpdateSalary = (updated: StaffSalaryEntry) => {
    setSalary((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    logActivity('UPDATE', 'Staff Salary', `Updated salary record (${updated.attendanceDays}d @ ${updated.dailyRate}/day)`, updated.employeeName, updated.employeeId, updated.netPayable);
    showToast(`Salary record for ${updated.employeeName} updated.`);
  };

  const handleUpdateLoan = (updated: LoanEntry) => {
    setLoans((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    logActivity('UPDATE', 'Loans', `Updated loan facility (${updated.loanType})`, updated.lenderName, updated.loanNo, updated.principalAmount);
    showToast(`Loan facility ${updated.loanNo} updated.`);
  };

  const handleUpdateCheque = (updated: ChequeEntry) => {
    setCheques((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    logActivity('UPDATE', 'Cheques', `Updated cheque (${updated.bankName})`, updated.partyName, updated.chequeNo, updated.amount);
    showToast(`Cheque ${updated.chequeNo} updated.`);
  };

  const handleUpdateExpense = (updated: DailyExpenseEntry) => {
    setExpenses((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
    logActivity('UPDATE', 'Daily Expenses', `Updated expense: ${updated.description}`, updated.paidTo, updated.voucherNo, updated.amount);
    showToast(`Daily expense ${updated.voucherNo} updated.`);
  };

  if (!currentUser) {
    return (
      <LoginPage
        onLoginSuccess={(user) => {
          void handleAuthSuccess(user);
        }}
        theme={theme}
        onToggleTheme={toggleTheme}
        currency={currency}
      />
    );
  }

  const showUpdateBanner =
    !dismissedUpdateBanner &&
    hasRealUpdateAvailable(updateState) &&
    !isUpdateVersionDismissed(updateState.latestVersion);

  return (
    <div
      className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col"
      onKeyDownCapture={(event) => {
        const target = event.target;
        if (target instanceof HTMLInputElement && target.type === 'number' && ['e', 'E', '+', '-'].includes(event.key)) event.preventDefault();
      }}
    >
      {/* 1. Header (Adhering to Top Bar Contract) */}
      <Header
        company={company}
        activeTab={activeTab}
        onTabChange={(tab) => { if (allowedRoleTabs.includes(tab)) setActiveTab(tab); }}
        onExportExcel={handleExportExcel}
        onOpenPreviewSheet={() => setIsExcelPreviewOpen(true)}
        onOpenSheetPrintPreview={() => setIsSheetPrintPreviewOpen(true)}
        onOpenAddModal={() => openAddModal(activeTab)}
        onOpenCompanySettings={() => { if (isAdminUser) setIsCompanySettingsOpen(true); }}
        canEditCompany={isAdminUser}
        currency={currency}
        onCurrencyChange={(sym) => {
          if (!isAdminUser) return;
          setCurrency(sym);
          setCompany((prev) => ({ ...prev, currencySymbol: sym }));
          logActivity('UPDATE', 'Settings', `Changed display currency to ${sym}`, company.name);
        }}
        globalSearch={globalSearch}
        onGlobalSearchChange={setGlobalSearch}
        searchResults={searchResults}
        dateRange={dateRange}
        onDateRangeChange={setDateRange}
        currentUser={currentUser}
        onOpenLogin={() => setIsLoginModalOpen(true)}
        onLogout={() => requestSaveAndExit('logout')}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenBackupUpdate={(tab = 'backup') => {
          setBackupModalTab(tab);
          setIsBackupUpdateOpen(true);
        }}
        hasUpdateAvailable={
          hasRealUpdateAvailable(updateState) || updateState.status === 'downloading'
        }
      />

      {/* Optional one-time legacy data import prompt for empty new workspaces */}
      {legacyImportAvailable && (
        <div className="no-print bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800 px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-3">
          <span className="text-amber-900 dark:text-amber-200 font-medium">
            Previous browser ledger data was found on this device. Would you like to import it into this isolated customer workspace?
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleImportLegacyData()}
              className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-md transition-colors"
            >
              Import Previous Data
            </button>
            <button
              type="button"
              onClick={() => {
                consumeLegacyLedgerSnapshot();
                setLegacyImportAvailable(false);
              }}
              className="px-2.5 py-1 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40 rounded-md"
            >
              Start Clean
            </button>
          </div>
        </div>
      )}

      {/* Seamless In-Place Auto-Update Banner (appears ONLY when a genuinely newer installable version is available) */}
      {showUpdateBanner && (
          <div className="no-print bg-emerald-700 text-white px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
              <span className="font-semibold">
                RSS Account Ledger v{updateState.latestVersion} is ready — update in-place with zero reinstall &amp; all data preserved.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={
                  updateState.status === 'downloaded'
                    ? handleInstallUpdateNow
                    : handleDownloadUpdate
                }
                className="px-3 py-1 bg-white text-emerald-800 hover:bg-emerald-50 font-bold rounded-md transition-colors whitespace-nowrap"
              >
                {updateState.status === 'downloaded'
                  ? 'Update & Restart Now'
                  : 'Download Update'}
              </button>
              <button
                type="button"
                onClick={() => {
                  dismissUpdateVersion(updateState.latestVersion);
                  setDismissedUpdateBanner(true);
                }}
                className="p-1 text-emerald-100 hover:text-white rounded"
                aria-label="Dismiss update banner"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

      {/* 2. Workbook Sidebar & Main Viewport Layout */}
      <div className="flex flex-col lg:flex-row flex-1 w-full">
        <WorkbookTabs
          activeTab={activeTab}
          onTabChange={(tab) => { if (allowedRoleTabs.includes(tab)) setActiveTab(tab); }}
          allowedTabs={allowedRoleTabs}
          counts={{
            dayBook: dayBook.length,
            sales: sales.length,
            purchases: purchases.length,
            salary: salary.length,
            staff_loans: staffLoans.length,
            loans: loans.length,
            cheques: cheques.length,
            expenses: expenses.length,
            history: history.length,
            profiles: linkedProfiles.length,
          }}
          matchedCounts={matchedCounts}
          hasGlobalSearch={hasGlobalSearch}
          sheetOrder={sheetOrder}
          onReorderSheets={handleReorderSheets}
        />

        <div className="flex-1 flex flex-col min-w-0">
      {/* Direct Clickable Excel Download Banner */}
      {exportDownloadLink && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white text-xs px-4 py-3 rounded-lg shadow-xl border border-slate-700 flex flex-wrap items-center gap-3 max-w-lg">
          <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-white truncate">
              {exportDownloadLink.fileName}
            </div>
            <div className="text-[11px] text-slate-300">
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href={exportDownloadLink.url}
              download={exportDownloadLink.fileName}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-md transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </a>
            {exportDownloadLink.isServerUrl && (
              <button
                onClick={async () => {
                  try {
                    const fullUrl = `${window.location.origin}${exportDownloadLink.url}`;
                    await navigator.clipboard.writeText(fullUrl);
                    setCopiedDownloadUrl(true);
                    setTimeout(() => setCopiedDownloadUrl(false), 2000);
                  } catch {
                    showToast('Use the Download button to save the file.');
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium rounded-md border border-slate-700 transition-colors whitespace-nowrap"
                title="Copy direct download URL"
              >
                {copiedDownloadUrl ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            )}
            <button
              onClick={() => setExportDownloadLink(null)}
              className="p-1 text-slate-400 hover:text-white rounded transition-colors"
              aria-label="Dismiss download banner"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {isExitConfirmOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true" aria-labelledby="save-exit-title">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="rounded-full bg-emerald-100 dark:bg-emerald-900/40 p-2 text-emerald-700 dark:text-emerald-300"><HardDriveDownload className="h-5 w-5" /></div>
              <div className="min-w-0">
                <h2 id="save-exit-title" className="text-lg font-bold text-slate-900 dark:text-white">Save and Exit?</h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Save your latest ledger changes to Neon and verify them before {exitIntent === 'logout' ? 'signing out' : 'closing the app'}.</p>
              </div>
            </div>
            {exitSaveError && <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">{exitSaveError}</p>}
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" disabled={isSavingExit} onClick={() => { setIsExitConfirmOpen(false); setExitSaveError(null); }} className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50">Cancel</button>
              <button type="button" disabled={isSavingExit} onClick={() => void handleConfirmSaveAndExit()} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">{isSavingExit ? 'Saving and verifying…' : 'Save and Exit'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {notification && !exportDownloadLink && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl border border-slate-700 flex items-center gap-2 animate-fade-in">
          <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{notification}</span>
        </div>
      )}

      {/* 4. Main Spreadsheet Viewport Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        <SheetTopSummaryBar
          cashBalance={currentCashBalance}
          bankBalance={currentBankBalance}
          totalExpenses={totalExpensesAmount}
          expenseCount={expenses.length}
          currency={currency}
          dateRange={dateRange}
          onClearDateRange={() => setDateRange(EMPTY_DATE_RANGE)}
          onNavigateTab={setActiveTab}
        />
        {activeTab === 'dashboard' && (
          <DashboardView
            company={company}
            dayBook={dayBook}
            sales={sales}
            customers={customers}
            staffList={staffList}
            cheques={cheques}
            purchases={purchases}
            salary={salary}
            loans={loans}
            cheques={cheques}
            banks={banks}
            expenses={expenses}
            onNavigateTab={setActiveTab}
            onOpenAddModal={openAddModal}
            onPrintSummary={(report) =>
              setPrintDocument({ type: 'executiveReport', data: report })
            }
            currency={currency}
            globalSearch={globalSearch}
          />
        )}

        {activeTab === 'reports' && (
          <ReportsView
            company={company}
            dayBook={dayBook}
            sales={sales}
            purchases={purchases}
            salary={salary}
            expenses={expenses}
            currency={currency}
            globalSearch={globalSearch}
            globalDateRange={dateRange}
            onSetDateRange={(r) => setDateRange(r)}
            onNavigateTab={setActiveTab}
            onExportExcel={handleExportExcel}
            onPrintReport={(report) =>
              setPrintDocument({ type: 'monthlyReport', data: report })
            }
          />
        )}

        {activeTab === 'directory' && (
          <LinkedProfilesView
            profiles={linkedProfiles}
            selectedProfileKey={selectedProfileKey}
            onSelectProfileKey={setSelectedProfileKey}
            currency={currency}
            globalSearch={globalSearch}
            onQuickAddSalary={(staffId) => openAddModal('salary', staffId)}
            onQuickNavigate={setActiveTab}
            onOpenAddModal={(tab) => openAddModal(tab)}
            onPrintEntityStatement={(payload) =>
              setPrintDocument({ type: 'entityStatement', data: payload })
            }
          />
        )}

        {activeTab === 'daybook' && (
          <DayBookView
            company={company}
            dayBook={dayBook}
            staffList={staffList}
            customers={customers}
            suppliers={suppliers}
            banks={banks}
            onAddEntry={() => openAddModal('daybook')}
            onEditEntry={(entry) => openEditModal('daybook', entry)}
            onQuickAddEntry={handleAddDayBook}
            onDeleteEntry={handleDeleteDayBook}
            onPrintVoucher={(entry) =>
              setPrintDocument({ type: 'voucher', data: entry })
            }
            onPrintReport={(report) =>
              setPrintDocument({ type: 'dayBookReport', data: report })
            }
            currency={currency}
            globalSearch={globalSearch}
            globalDateRange={dateRange}
            onSelectEntity={handleOpenEntityProfile}
          />
        )}

        {activeTab === 'sales' && (
          <SalesView
            sales={sales}
            onAddSales={() => openAddModal('sales')}
            onEditSales={(entry) => openEditModal('sales', entry)}
            onDeleteSales={handleDeleteSales}
            onUpdatePayment={handleUpdateSalesPayment}
            onPrintInvoice={(invoice) =>
              setPrintDocument({ type: 'invoice', data: invoice })
            }
            currency={currency}
            globalSearch={globalSearch}
            onSelectEntity={handleOpenEntityProfile}
          />
        )}

        {activeTab === 'purchases' && (
          <PurchaseView
            purchases={purchases}
            onAddPurchase={() => openAddModal('purchases')}
            onEditPurchase={(entry) => openEditModal('purchases', entry)}
            onDeletePurchase={handleDeletePurchase}
            onUpdatePayment={handleUpdatePurchasePayment}
            onPrintPurchaseBill={(bill) =>
              setPrintDocument({ type: 'purchaseBill', data: bill })
            }
            currency={currency}
            globalSearch={globalSearch}
            onSelectEntity={handleOpenEntityProfile}
          />
        )}

        {activeTab === 'customers' && (
          <CustomersView
            customers={customers}
            staffList={staffList}
            cheques={cheques}
            onAddCustomer={handleAddCustomer}
            onUpdateCustomer={handleUpdateCustomer}
            onDeleteCustomer={handleDeleteCustomer}
            onUpdateChequeStatus={handleUpdateChequeStatus}
            onSelectEntity={handleOpenEntityProfile}
            onEditCheque={(entry) => openEditModal('cheques', entry)}
            onAddCheque={() => openAddModal('cheques')}
            currencySymbol={currency}
          />
        )}

        {activeTab === 'suppliers' && (
          <SuppliersView
            suppliers={suppliers}
            onAddSupplier={handleAddSupplier}
            onUpdateSupplier={handleUpdateSupplier}
            onDeleteSupplier={handleDeleteSupplier}
            currencySymbol={currency}
            companyCategory={company.category || 'General Trading'}
            onSelectEntity={handleOpenEntityProfile}
          />
        )}

        {activeTab === 'staff' && (
          <StaffView
            staffList={staffList}
            staffLoans={staffLoans}
            onAddStaff={handleAddStaffMember}
            onUpdateStaff={handleUpdateStaffMember}
            onDeleteStaff={handleDeleteStaffMember}
            currencySymbol={currency}
            onSelectEntity={handleOpenEntityProfile}
          />
        )}

        {activeTab === 'banks' && (
          <BanksView
            banks={banks}
            dayBook={dayBook}
            onAddBank={handleAddBank}
            onUpdateBank={handleUpdateBank}
            onDeleteBank={handleDeleteBank}
            currency={currency}
            canEditOpeningBalance={isAdminUser || currentUser?.role === 'Accountant'}
          />
        )}

        {activeTab === 'salary' && (
          <SalaryView
            salary={salary}
            staffList={staffList}
            onAddSalary={(staffId) => openAddModal('salary', staffId)}
            onEditSalary={(entry) => openEditModal('salary', entry)}
            onDeleteSalary={handleDeleteSalary}
            onMarkPaid={handleMarkSalaryPaid}
            onPrintPaySlip={(staff) =>
              setPrintDocument({ type: 'salarySlip', data: staff })
            }
            currency={currency}
            globalSearch={globalSearch}
            staffLoans={staffLoans}
            onSelectEntity={handleOpenEntityProfile}
          />
        )}

        {activeTab === 'staff_loans' && (
          <StaffLoansView
            staffLoans={staffLoans}
            staffList={staffList}
            onAddStaffLoan={handleAddStaffLoan}
            onAddStaffMember={handleAddStaffMember}
            onSettleStaffLoan={handleSettleStaffLoan}
            onDeleteStaffLoan={handleDeleteStaffLoan}
            currency={currency}
            globalSearch={globalSearch}
            linkedProfiles={linkedProfiles}
            onSelectEntity={handleOpenEntityProfile}
          />
        )}

        {activeTab === 'loans' && (
          <LoanView
            loans={loans}
            onAddLoan={() => openAddModal('loans')}
            onEditLoan={(entry) => openEditModal('loans', entry)}
            onDeleteLoan={handleDeleteLoan}
            onRecordEMIPayment={handleRecordEMIPayment}
            banks={banks}
            cheques={cheques}
            currency={currency}
            globalSearch={globalSearch}
          />
        )}

        {activeTab === 'cheques' && (
          <ChequeView
            cheques={cheques}
            banks={banks}
            customers={customers}
            suppliers={suppliers}
            sales={sales}
            purchases={purchases}
            onAddCheque={() => openAddModal('cheques')}
            onQuickAddCheque={handleAddCheque}
            onEditCheque={(entry) => openEditModal('cheques', entry)}
            onDeleteCheque={handleDeleteCheque}
            onUpdateStatus={handleUpdateChequeStatus}
            onSelectEntity={handleOpenEntityProfile}
            currency={currency}
            chequeNumberPrefix={'CHQ-'}
            globalSearch={globalSearch}
          />
        )}

        {activeTab === 'expenses' && (
          <ExpenseView
            expenses={expenses}
            onAddExpense={() => openAddModal('expenses')}
            onEditExpense={(entry) => openEditModal('expenses', entry)}
            onDeleteExpense={handleDeleteExpense}
            onPrintExpenseVoucher={(expense) =>
              setPrintDocument({ type: 'expenseVoucher', data: expense })
            }
            currency={currency}
            globalSearch={globalSearch}
          />
        )}

        {activeTab === 'budgeting' && (
          <BudgetingView
            expenses={expenses}
            budgets={expenseBudgets}
            onUpdateBudget={handleUpdateBudget}
            onResetBudgets={handleResetBudgets}
            onAddExpense={(category) => openAddModal('expenses', undefined, category)}
            onPrintReport={(report) =>
              setPrintDocument({ type: 'budgetReport', data: report })
            }
            currency={currency}
            globalSearch={globalSearch}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            history={history}
            currency={currency}
            globalSearch={globalSearch}
            onPrintHistory={(payload) =>
              setPrintDocument({ type: 'historyReport', data: payload })
            }
          />
        )}

        {activeTab === 'formulas' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Automated Excel Formula Master Sheet
                </h2>
                <p className="text-xs text-slate-500">
                  Exact mathematical definitions and cell mapping exported directly into Microsoft Excel (.xlsx)
                </p>
              </div>
              <button
                onClick={handleExportExcel}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md"
              >
                Download Real Excel (.xlsx)
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700">
                <span className="font-bold text-slate-900 dark:text-slate-100 block mb-1">
                  1. Day Book Running Balances
                </span>
                <code className="block p-2 bg-white dark:bg-slate-900 rounded font-mono font-semibold text-emerald-600 mb-2">
                  =PREV_BALANCE + INFLOW - OUTFLOW
                </code>
                <p className="text-slate-600 dark:text-slate-400">
                  Computes cash in hand and bank balance row by row. Balances roll forward automatically whenever a voucher is added or edited.
                </p>
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700">
                <span className="font-bold text-slate-900 dark:text-slate-100 block mb-1">
                  2. Sales Receivables & Balances Due
                </span>
                <code className="block p-2 bg-white dark:bg-slate-900 rounded font-mono font-semibold text-emerald-600 mb-2">
                  BalanceDue = (Qty * Rate + Tax) - AmountPaid
                </code>
                <p className="text-slate-600 dark:text-slate-400">
                  Computes line item subtotal, applies tax %, and tracks remaining customer balance with dynamic status (Paid, Partial, Unpaid).
                </p>
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700">
                <span className="font-bold text-slate-900 dark:text-slate-100 block mb-1">
                  3. Staff Daily Salary &amp; Loan Recovery Net Payout
                </span>
                <code className="block p-2 bg-white dark:bg-slate-900 rounded font-mono font-semibold text-emerald-600 mb-2">
                  NetPayable = (DailyRate * DaysWorked) + Bonus - Advances - LoanDeductions
                </code>
                <p className="text-slate-600 dark:text-slate-400">
                  Computes earned daily wages, applies overtime/bonus and loan deductions, reduces staff loan balance automatically, and credits the loan recovery into Day Book.
                </p>
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700">
                <span className="font-bold text-slate-900 dark:text-slate-100 block mb-1">
                  4. Net Trading Operating Profit
                </span>
                <code className="block p-2 bg-white dark:bg-slate-900 rounded font-mono font-semibold text-emerald-600 mb-2">
                  NetProfit = SalesRevenue - PurchasesCOGS - Expenses - Salaries
                </code>
                <p className="text-slate-600 dark:text-slate-400">
                  Gives {company.name} management an instant bird&apos;s eye view of actual profit margins and operating burn rate.
                </p>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* 5. Modals */}
      <AddTransactionModal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditingRecord(null);
          setPreselectedStaffId(undefined);
          setPreselectedExpenseCategory(undefined);
        }}
        defaultTab={addModalTab}
        staffList={staffList}
        customers={customers}
        suppliers={suppliers}
        banks={banks}
        cheques={cheques}
        staffLoans={staffLoans}
        salary={salary}
        linkedProfiles={linkedProfiles}
        currentUserName={currentUser?.fullName}
        chequeNumberPrefix={'CHQ-'}
        companyCategory={company.category || 'General Trading'}
        preselectedStaffId={preselectedStaffId}
        preselectedExpenseCategory={preselectedExpenseCategory}
        editingRecord={editingRecord}
        onAddStaffMember={handleAddStaffMember}
        onAddDayBook={handleAddDayBook}
        onAddSales={handleAddSales}
        onAddPurchase={handleAddPurchase}
        onAddSalary={handleAddSalary}
        onAddLoan={handleAddLoan}
        onAddCheque={handleAddCheque}
        onAddExpense={handleAddExpense}
        onUpdateDayBook={handleUpdateDayBook}
        onUpdateSales={handleUpdateSales}
        onUpdatePurchase={handleUpdatePurchase}
        onUpdateSalary={handleUpdateSalary}
        onUpdateLoan={handleUpdateLoan}
        onUpdateCheque={handleUpdateCheque}
        onUpdateExpense={handleUpdateExpense}
        currency={currency}
      />

      {isSheetPrintPreviewOpen && (
        <SheetPrintPreview
          activeTab={activeTab}
          company={company}
          currency={currency}
          data={{
            dayBook: dayBook as unknown as Array<Record<string, unknown>>,
            sales: sales as unknown as Array<Record<string, unknown>>,
            purchases: purchases as unknown as Array<Record<string, unknown>>,
            customers: customers as unknown as Array<Record<string, unknown>>,
            suppliers: suppliers as unknown as Array<Record<string, unknown>>,
            staff: staffList as unknown as Array<Record<string, unknown>>,
            banks: banks as unknown as Array<Record<string, unknown>>,
            salary: salary as unknown as Array<Record<string, unknown>>,
            staffLoans: staffLoans as unknown as Array<Record<string, unknown>>,
            loans: loans as unknown as Array<Record<string, unknown>>,
            cheques: cheques as unknown as Array<Record<string, unknown>>,
            expenses: expenses as unknown as Array<Record<string, unknown>>,
            history: history as unknown as Array<Record<string, unknown>>,
            expenseBudgets,
            globalSearch,
          }}
          onClose={() => setIsSheetPrintPreviewOpen(false)}
        />
      )}

      <ExcelPreviewModal
        isOpen={isExcelPreviewOpen}
        onClose={() => setIsExcelPreviewOpen(false)}
        workbookData={{
          company,
          customers,
          suppliers,
          dayBook,
          sales,
          purchases,
          salary,
          staffList,
          staffLoans,
          loans,
          cheques,
          expenses,
          history,
          currency,
        }}
        initialSheetName={activeExcelSheetName}
        onExportExcel={handleExportExcel}
      />

      <LoginModal
        isOpen={isLoginModalOpen}
        currentUser={currentUser}
        users={tenantUsers}
        onLogin={(user) => {
          persistCurrentUser(user);
          setCurrentUser(user);
          currentUserRef.current = user;
          logActivity(
            'LOGIN',
            'Users',
            `Switched active operator to ${user.fullName} (@${user.username})`,
            user.fullName,
            user.username,
            undefined,
            formatUserAttribution(user)
          );
          showToast(`Logged in as ${user.fullName} (${user.role})`);
        }}
        onUserCreated={(user) => {
          setTenantUsers((prev) => [...prev.filter((u) => u.id !== user.id), user]);
          logActivity(
            'USER_CREATED',
            'Users',
            `Created staff account ${user.fullName} (@${user.username} · ${user.role}) in RSS Core`,
            user.fullName,
            user.username
          );
        }}
        onPasswordUpdated={(user) => {
          setTenantUsers((prev) => prev.map((u) => (u.id === user.id ? user : u)));
          if (currentUser?.id === user.id) {
            setCurrentUser(user);
            persistCurrentUser(user);
          }
          logActivity(
            'UPDATE',
            'Users',
            `Updated password for ${user.fullName} (@${user.username})`,
            user.fullName,
            user.username
          );
          showToast(`Password updated for ${user.fullName}.`);
        }}
        onProfileUpdated={(user) => {
          setTenantUsers((prev) => prev.map((u) => (u.id === user.id ? user : u)));
          if (currentUser?.id === user.id) {
            setCurrentUser(user);
            persistCurrentUser(user);
            currentUserRef.current = user;
          }
          showToast(`Profile updated for ${user.fullName}.`);
        }}
        onUserDeleted={(deletedUser) => {
          setTenantUsers((prev) => prev.filter((u) => u.id !== deletedUser.id));
          logActivity(
            'DELETE',
            'Users',
            `Removed staff user ${deletedUser.fullName} (@${deletedUser.username})`,
            deletedUser.fullName,
            deletedUser.username
          );
        }}
        onLogout={handleLogout}
        onClose={() => setIsLoginModalOpen(false)}
        currency={currency}
      />

      <BackupUpdateModal
        isOpen={isBackupUpdateOpen}
        tenantId={currentUser.tenantId}
        companyName={company.name}
        initialTab={backupModalTab}
        onClose={() => setIsBackupUpdateOpen(false)}
        buildCurrentBackup={buildCurrentBackup}
        onRestoreBackup={handleRestoreBackup}
        onGoogleDriveBackup={handleGoogleDriveBackup}
        updateState={updateState}
        onCheckForUpdates={() => runUpdateCheck(false)}
        onDownloadUpdate={handleDownloadUpdate}
        onInstallUpdateNow={handleInstallUpdateNow}
        onToggleAutoCheck={handleToggleAutoCheck}
        onBackupDownloaded={(fileName) => {
          logActivity(
            'EXPORT',
            'Settings',
            `Downloaded complete ledger backup snapshot (${fileName})`,
            company.name
          );
          showToast(`Backup saved as ${fileName}`);
        }}
      />

      <CompanySettingsModal
        isOpen={isCompanySettingsOpen && isAdminUser}
        onClose={() => setIsCompanySettingsOpen(false)}
        company={company}
        banks={banks}
        onSave={(updated, updatedBanks) => {
          if (!isAdminUser) return;
          setCompany(updated);
          setBanks(updatedBanks);
          logActivity('UPDATE', 'Settings', 'Updated company profile, bank accounts & account-wise opening balances', updated.name);
          showToast('Company profile updated.');
        }}
        onResetData={handleResetData}
        currency={currency}
      />

      <PrintVoucherModal
        isOpen={Boolean(printDocument)}
        onClose={() => setPrintDocument(null)}
        documentData={printDocument}
        company={company}
        currency={currency}
        onPdfGenerated={(fileName, docTitle) => {
          logActivity(
            'EXPORT',
            'Settings',
            `Saved PDF document: ${docTitle} (${fileName})`,
            company.name
          );
          showToast(`Saved ${fileName}`);
        }}
        onPrinted={(docTitle) => {
          logActivity('PRINT', 'Settings', `Printed A4 document: ${docTitle}`, company.name);
        }}
      />

        </div>
      </div>

      {/* 6. Subtle Footer */}
      <footer className="no-print border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-4 px-6 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2 mt-auto">
        <div className="flex items-center gap-2">
          <RSSLogo size={20} customLogoUrl={company.logoDataUrl} className="shrink-0" />
          <span className="font-semibold text-slate-700 dark:text-slate-300">
            {company.name}
          </span>
          <span>·</span>
          <span>Razeen Smart Solution · RSS Core Ledger Suite</span>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <button
            onClick={() => {
              setBackupModalTab('backup');
              setIsBackupUpdateOpen(true);
            }}
            className="hover:text-emerald-600 transition-colors flex items-center gap-1 font-medium"
          >
            <HardDriveDownload className="w-3.5 h-3.5" />
            <span>Backup &amp; Restore</span>
          </button>
          <button
            onClick={() => {
              setBackupModalTab('update');
              setIsBackupUpdateOpen(true);
            }}
            className="hover:text-emerald-600 transition-colors flex items-center gap-1 font-mono"
            title="Check for seamless in-place updates"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>v{updateState.currentVersion}</span>
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className="hover:text-emerald-600 transition-colors flex items-center gap-1 font-medium"
          >
            <History className="w-3.5 h-3.5" />
            <span>Activity History ({history.length})</span>
          </button>
          <button
            onClick={() => setIsExcelPreviewOpen(true)}
            className="hover:text-emerald-600 transition-colors font-medium"
          >
            Preview Sheet
          </button>
          <button
            onClick={handleExportExcel}
            className="text-emerald-600 font-semibold hover:underline"
          >
            Export Live .xlsx
          </button>
        </div>
      </footer>
    </div>
  );
}
