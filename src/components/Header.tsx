import React, { useState, useRef, useEffect } from 'react';
import { SheetTab, CompanyProfile } from '../types';
import { UserAccount } from '../utils/authStore';
import { GlobalSearchResult } from '../utils/searchUtils';
import {
  GlobalDateRange,
  EMPTY_DATE_RANGE,
  isDateRangeActive,
  formatDateRangeLabel,
  buildDatePresets,
} from '../utils/dateRangeUtils';
import { formatCurrency } from '../utils/formatters';
import {
  Download,
  FileSpreadsheet,
  PlusCircle,
  Search,
  X,
  ArrowUpRight,
  Calendar,
  ChevronDown,
  HardDriveDownload,
  LogOut,
  Printer,
} from 'lucide-react';
import { RSSLogo } from './RSSLogo';
import { ThemeMode, ThemeToggle } from './ThemeToggle';

interface HeaderProps {
  company: CompanyProfile;
  activeTab: SheetTab;
  onTabChange: (tab: SheetTab) => void;
  onExportExcel: () => void;
  onOpenPreviewSheet: () => void;
  onOpenSheetPrintPreview: () => void;
  onOpenAddModal: () => void;
  onOpenCompanySettings: () => void;
  canEditCompany?: boolean;
  currency: string;
  onCurrencyChange: (c: string) => void;
  globalSearch: string;
  onGlobalSearchChange: (value: string) => void;
  searchResults: GlobalSearchResult[];
  dateRange: GlobalDateRange;
  onDateRangeChange: (range: GlobalDateRange) => void;
  currentUser: UserAccount | null;
  onOpenLogin: () => void;
  onLogout: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenBackupUpdate: (tab?: 'backup' | 'update') => void;
  hasUpdateAvailable?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  company,
  onTabChange,
  onExportExcel,
  onOpenPreviewSheet,
  onOpenSheetPrintPreview,
  onOpenAddModal,
  onOpenCompanySettings,
  canEditCompany = true,
  currency,
  onCurrencyChange,
  globalSearch,
  onGlobalSearchChange,
  searchResults,
  dateRange,
  onDateRangeChange,
  currentUser,
  onOpenLogin,
  onLogout,
  theme,
  onToggleTheme,
  onOpenBackupUpdate,
  hasUpdateAvailable = false,
}) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isDatePopoverOpen, setIsDatePopoverOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const dateContainerRef = useRef<HTMLDivElement>(null);

  // Close quick-jump search & date range popovers when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
      if (
        dateContainerRef.current &&
        !dateContainerRef.current.contains(event.target as Node)
      ) {
        setIsDatePopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Keyboard shortcut: '/' or Cmd/Ctrl + K focuses global search; Escape closes popovers
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTypingField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
        setIsDropdownOpen(true);
        setIsDatePopoverOpen(false);
      } else if (event.key === '/' && !isTypingField) {
        event.preventDefault();
        searchInputRef.current?.focus();
        setIsDropdownOpen(true);
        setIsDatePopoverOpen(false);
      } else if (event.key === 'Escape') {
        if (isDatePopoverOpen) {
          setIsDatePopoverOpen(false);
        }
        if (document.activeElement === searchInputRef.current) {
          setIsDropdownOpen(false);
          searchInputRef.current?.blur();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDatePopoverOpen]);

  const hasQuery = globalSearch.trim().length > 0;
  const hasDateRange = isDateRangeActive(dateRange);
  const dateRangeLabel = formatDateRangeLabel(dateRange);
  const presets = buildDatePresets();

  return (
    <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 z-30 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        {/* Zone 1: Brand logo & title, single line */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            disabled={!canEditCompany}
            onClick={canEditCompany ? onOpenCompanySettings : undefined}
            className="flex items-center gap-2.5 text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg"
            title={canEditCompany ? "Click to edit company details & opening balances" : "Only Admin can edit company details"}
          >
            <RSSLogo size={36} customLogoUrl={company.logoDataUrl} />
            <span className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap block group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors">
              {company.name}
            </span>
          </button>
        </div>

        {/* Zone 2: Global Search + Global Date Range Picker */}
        <div className="flex items-center gap-2 flex-1 max-w-2xl min-w-0">
          {/* Global Cross-Tab Search Input */}
          <div ref={searchContainerRef} className="relative flex-1 min-w-[130px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={globalSearch}
              onFocus={() => {
                setIsDropdownOpen(true);
                setIsDatePopoverOpen(false);
              }}
              onChange={(e) => {
                onGlobalSearchChange(e.target.value);
                setIsDropdownOpen(true);
              }}
              placeholder="Search party, invoice #, voucher..."
              aria-label="Global transaction search across all sheets"
              className="w-full pl-9 pr-20 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
            />

            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              {hasQuery ? (
                <>
                  <span className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold select-none">
                    {searchResults.length} found
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onGlobalSearchChange('');
                      setIsDropdownOpen(false);
                      searchInputRef.current?.focus();
                    }}
                    className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded transition-colors"
                    aria-label="Clear global search"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono text-slate-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded select-none">
                  /
                </kbd>
              )}
            </div>

            {/* Instant Cross-Tab Quick Results Dropdown */}
            {isDropdownOpen && hasQuery && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl overflow-hidden z-50">
                <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    Cross-sheet matches for <strong className="text-slate-800 dark:text-slate-200">&ldquo;{globalSearch.trim()}&rdquo;</strong>
                  </span>
                  <span className="font-mono tabular-nums">
                    {searchResults.length} {searchResults.length === 1 ? 'record' : 'records'}
                  </span>
                </div>

                {searchResults.length > 0 ? (
                  <ul className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {searchResults.slice(0, 12).map((res) => (
                      <li key={`${res.tab}-${res.id}`}>
                        <button
                          type="button"
                          onClick={() => {
                            onTabChange(res.tab);
                            setIsDropdownOpen(false);
                          }}
                          className="w-full text-left px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 text-xs">
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                                {res.tabLabel}
                              </span>
                              <span className="text-slate-300 dark:text-slate-600">·</span>
                              <span className="font-mono font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                                {res.referenceNo}
                              </span>
                              <span className="text-slate-300 dark:text-slate-600">·</span>
                              <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                                {res.party}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {res.description}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {res.amount !== undefined && res.amount > 0 && (
                              <span className="font-mono tabular-nums text-xs font-semibold text-slate-800 dark:text-slate-200">
                                {formatCurrency(res.amount, currency)}
                              </span>
                            )}
                            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    No transactions found matching &ldquo;{globalSearch.trim()}&rdquo; across any sheet.
                  </div>
                )}

                {searchResults.length > 12 && (
                  <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 text-[11px] text-slate-500 text-center">
                    Showing top 12 of {searchResults.length} matches. All sheet tabs below are filtered live.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Global Date Range Picker */}
          <div ref={dateContainerRef} className="relative shrink-0">
            <div
              className={`inline-flex items-center rounded-lg border transition-colors ${
                hasDateRange
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/80'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setIsDatePopoverOpen((prev) => !prev);
                  setIsDropdownOpen(false);
                }}
                aria-expanded={isDatePopoverOpen}
                aria-label="Filter visible sheet data by date range"
                title="Filter active sheet by From / To date range"
                className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-l-lg"
              >
                <Calendar
                  className={`w-3.5 h-3.5 shrink-0 ${
                    hasDateRange
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-400'
                  }`}
                />
                <span className="font-mono tabular-nums max-w-[165px] truncate">
                  {dateRangeLabel}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                    isDatePopoverOpen ? 'rotate-180' : ''
                  } ${hasDateRange ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}
                />
              </button>

              {hasDateRange && (
                <button
                  type="button"
                  onClick={() => onDateRangeChange(EMPTY_DATE_RANGE)}
                  className="pr-2 pl-1 py-2 text-emerald-600 dark:text-emerald-400 hover:text-emerald-900 dark:hover:text-white transition-colors"
                  aria-label="Clear date range filter"
                  title="Clear date filter"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Date Range Popover Panel */}
            {isDatePopoverOpen && (
              <div
                className="absolute right-0 mt-1.5 w-[320px] sm:w-[340px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl z-50 overflow-hidden"
                role="dialog"
                aria-label="Global date range picker"
              >
                <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Filter by Date Range
                  </span>
                  {hasDateRange && (
                    <button
                      type="button"
                      onClick={() => onDateRangeChange(EMPTY_DATE_RANGE)}
                      className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      Reset to All
                    </button>
                  )}
                </div>

                <div className="p-3.5 space-y-3.5">
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
                        From Date
                      </span>
                      <input
                        type="date"
                        value={dateRange.from}
                        max={dateRange.to || undefined}
                        onChange={(e) =>
                          onDateRangeChange({ ...dateRange, from: e.target.value })
                        }
                        aria-label="From date"
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
                        To Date
                      </span>
                      <input
                        type="date"
                        value={dateRange.to}
                        min={dateRange.from || undefined}
                        onChange={(e) =>
                          onDateRangeChange({ ...dateRange, to: e.target.value })
                        }
                        aria-label="To date"
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </label>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                      Quick Presets
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {presets.map((preset) => {
                        const isSelected =
                          dateRange.from === preset.range.from &&
                          dateRange.to === preset.range.to;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => onDateRangeChange(preset.range)}
                            className={`px-2 py-1.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                              isSelected
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    Applies to current sheet &amp; reports
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsDatePopoverOpen(false)}
                    className="px-3 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Zone 3: Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Quick Currency Selector */}
          <div className="hidden 2xl:flex items-center border border-slate-200 dark:border-slate-700 rounded-md overflow-hidden text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800">
            <span className="px-2 py-1 text-slate-400">Cur:</span>
            {['Rs.', '₹', '$', '€', '£'].map((sym) => (
              <button
                key={sym}
                disabled={!canEditCompany}
                onClick={() => canEditCompany && onCurrencyChange(sym)}
                className={`px-2 py-1 transition-colors whitespace-nowrap ${
                  currency === sym
                    ? 'bg-emerald-600 text-white font-semibold'
                    : 'hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {sym}
              </button>
            ))}
          </div>

          <ThemeToggle theme={theme} onToggle={onToggleTheme} compact />

          <div className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0">
            <button
              onClick={onOpenLogin}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
              title="Team Users, Staff Accounts, Profile & Recovery"
            >
              <img
                src={currentUser?.profileImageUrl || `${import.meta.env.BASE_URL}assets/rss_account_ledger_logo_only.png`}
                alt={currentUser?.fullName || 'User'}
                className="w-7 h-7 rounded-full object-contain bg-white border border-slate-200 dark:border-slate-600 shrink-0 p-0.5"
              />
              <span className="hidden sm:inline max-w-[100px] truncate">
                {currentUser?.fullName || 'Users'}
              </span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="px-2 py-1.5 text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 border-l border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
              title="Sign Out / Lock Ledger"
              aria-label="Sign out and lock ledger"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={() => onOpenBackupUpdate(hasUpdateAvailable ? 'update' : 'backup')}
            className="relative inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            title="Backup, Google Drive Sync, Restore & Updates"
          >
            <HardDriveDownload className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span className="hidden xl:inline">Backup &amp; Drive</span>
            {hasUpdateAvailable && (
              <span
                className="w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900"
                title="New version update available"
              />
            )}
          </button>

          <button
            onClick={onOpenSheetPrintPreview}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
            title="Print the currently selected workbook sheet"
          >
            <Printer className="w-4 h-4" />
            <span className="hidden lg:inline">Print Preview</span>
          </button>

          <button
            onClick={onOpenPreviewSheet}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            title="Preview full multi-sheet Excel workbook"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span className="hidden lg:inline">Preview</span>
          </button>

          <button
            onClick={onOpenAddModal}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <PlusCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span className="hidden sm:inline">New Entry</span>
          </button>

          {/* Primary Action Button */}
          <button
            onClick={onExportExcel}
            className="inline-flex items-center gap-2 px-3 sm:px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1"
          >
            <Download className="w-4 h-4" />
            <span className="hidden sm:inline">Export .xlsx</span>
          </button>
        </div>
      </div>
    </header>
  );
};
