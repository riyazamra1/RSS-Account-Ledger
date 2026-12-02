import React from 'react';
import { SheetTab } from '../types';
import {
  LayoutDashboard,
  BarChart3,
  BookOpen,
  ShoppingCart,
  Package,
  Users,
  Wallet,
  Landmark,
  FileCheck2,
  Receipt,
  Target,
  History,
  Calculator,
  Contact,
} from 'lucide-react';

interface TabCounts {
  dayBook: number;
  sales: number;
  purchases: number;
  salary: number;
  staff_loans: number;
  loans: number;
  cheques: number;
  expenses: number;
  history: number;
  profiles?: number;
}

interface WorkbookTabsProps {
  activeTab: SheetTab;
  onTabChange: (tab: SheetTab) => void;
  counts: TabCounts;
  matchedCounts?: TabCounts;
  hasGlobalSearch?: boolean;
}

export const WorkbookTabs: React.FC<WorkbookTabsProps> = ({
  activeTab,
  onTabChange,
  counts,
  matchedCounts,
  hasGlobalSearch = false,
}) => {
  const tabs: {
    id: SheetTab;
    label: string;
    icon: React.ReactNode;
    count?: number;
    matched?: number;
  }[] = [
    { id: 'dashboard', label: 'Dashboard & P&L', icon: <LayoutDashboard className="w-4 h-4 shrink-0" /> },
    { id: 'reports', label: 'Reports (D/M/Y)', icon: <BarChart3 className="w-4 h-4 shrink-0" /> },
    {
      id: 'directory',
      label: 'Linked Profiles',
      icon: <Contact className="w-4 h-4 shrink-0" />,
      count: counts.profiles,
    },
    {
      id: 'daybook',
      label: 'Day Book (Cash/Bank)',
      icon: <BookOpen className="w-4 h-4 shrink-0" />,
      count: counts.dayBook,
      matched: matchedCounts?.dayBook,
    },
    {
      id: 'sales',
      label: 'Sales Register',
      icon: <ShoppingCart className="w-4 h-4 shrink-0" />,
      count: counts.sales,
      matched: matchedCounts?.sales,
    },
    {
      id: 'purchases',
      label: 'Purchases',
      icon: <Package className="w-4 h-4 shrink-0" />,
      count: counts.purchases,
      matched: matchedCounts?.purchases,
    },
    {
      id: 'salary',
      label: 'Staff Salary',
      icon: <Users className="w-4 h-4 shrink-0" />,
      count: counts.salary,
      matched: matchedCounts?.salary,
    },
    {
      id: 'staff_loans',
      label: 'Staff Loans',
      icon: <Wallet className="w-4 h-4 shrink-0" />,
      count: counts.staff_loans,
      matched: matchedCounts?.staff_loans,
    },
    {
      id: 'loans',
      label: 'Loans & EMI',
      icon: <Landmark className="w-4 h-4 shrink-0" />,
      count: counts.loans,
      matched: matchedCounts?.loans,
    },
    {
      id: 'cheques',
      label: 'Cheques Register',
      icon: <FileCheck2 className="w-4 h-4 shrink-0" />,
      count: counts.cheques,
      matched: matchedCounts?.cheques,
    },
    {
      id: 'expenses',
      label: 'Daily Expenses',
      icon: <Receipt className="w-4 h-4 shrink-0" />,
      count: counts.expenses,
      matched: matchedCounts?.expenses,
    },
    {
      id: 'budgeting',
      label: 'Budgeting',
      icon: <Target className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'history',
      label: 'Activity History',
      icon: <History className="w-4 h-4 shrink-0" />,
      count: counts.history,
      matched: matchedCounts?.history,
    },
    { id: 'formulas', label: 'Formula Audit', icon: <Calculator className="w-4 h-4 shrink-0" /> },
  ];

  return (
    <aside className="w-full lg:w-64 bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-3 flex flex-col gap-1 shrink-0 no-print select-none">
      <div className="flex items-center gap-1.5 px-3 py-2 mb-1 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block"></span>
        <span>Workbook Sheets</span>
      </div>

      <div className="flex lg:flex-col overflow-x-auto lg:overflow-x-visible gap-1 no-scrollbar">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const showMatchFraction = hasGlobalSearch && tab.count !== undefined && tab.matched !== undefined;
          const hasMatches = showMatchFraction && (tab.matched ?? 0) > 0;

          return (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id)}
              className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap lg:whitespace-normal transition-all ${
                isActive
                  ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 shadow-xs border border-slate-200 dark:border-slate-700 font-semibold'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {tab.icon}
                <span className="truncate">{tab.label}</span>
              </div>
              {tab.count !== undefined && (
                <span
                  className={`tabular-nums text-[11px] ml-2 shrink-0 ${
                    showMatchFraction
                      ? hasMatches
                        ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                        : 'text-slate-400 opacity-60'
                      : isActive
                      ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                      : 'text-slate-400'
                  }`}
                >
                  {showMatchFraction ? `${tab.matched}/${tab.count}` : tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </aside>
  );
};
