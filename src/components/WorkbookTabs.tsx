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
    { id: 'dashboard', label: 'Dashboard & P&L', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
    { id: 'reports', label: 'Reports (D/M/Y)', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    {
      id: 'directory',
      label: 'Linked Profiles',
      icon: <Contact className="w-3.5 h-3.5" />,
      count: counts.profiles,
    },
    {
      id: 'daybook',
      label: 'Day Book (Cash/Bank)',
      icon: <BookOpen className="w-3.5 h-3.5" />,
      count: counts.dayBook,
      matched: matchedCounts?.dayBook,
    },
    {
      id: 'sales',
      label: 'Sales Register',
      icon: <ShoppingCart className="w-3.5 h-3.5" />,
      count: counts.sales,
      matched: matchedCounts?.sales,
    },
    {
      id: 'purchases',
      label: 'Purchases',
      icon: <Package className="w-3.5 h-3.5" />,
      count: counts.purchases,
      matched: matchedCounts?.purchases,
    },
    {
      id: 'salary',
      label: 'Staff Salary',
      icon: <Users className="w-3.5 h-3.5" />,
      count: counts.salary,
      matched: matchedCounts?.salary,
    },
    {
      id: 'staff_loans',
      label: 'Staff Loans',
      icon: <Wallet className="w-3.5 h-3.5" />,
      count: counts.staff_loans,
      matched: matchedCounts?.staff_loans,
    },
    {
      id: 'loans',
      label: 'Loans & EMI',
      icon: <Landmark className="w-3.5 h-3.5" />,
      count: counts.loans,
      matched: matchedCounts?.loans,
    },
    {
      id: 'cheques',
      label: 'Cheques Register',
      icon: <FileCheck2 className="w-3.5 h-3.5" />,
      count: counts.cheques,
      matched: matchedCounts?.cheques,
    },
    {
      id: 'expenses',
      label: 'Daily Expenses',
      icon: <Receipt className="w-3.5 h-3.5" />,
      count: counts.expenses,
      matched: matchedCounts?.expenses,
    },
    {
      id: 'budgeting',
      label: 'Budgeting',
      icon: <Target className="w-3.5 h-3.5" />,
    },
    {
      id: 'history',
      label: 'Activity History',
      icon: <History className="w-3.5 h-3.5" />,
      count: counts.history,
      matched: matchedCounts?.history,
    },
    { id: 'formulas', label: 'Formula Audit', icon: <Calculator className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 px-4 py-1.5 flex items-center overflow-x-auto gap-1 no-scrollbar text-xs no-print">
      <span className="text-slate-400 font-medium px-2 py-1 select-none flex items-center gap-1 whitespace-nowrap shrink-0">
        <span className="w-2 h-2 rounded-xs bg-emerald-500 inline-block"></span>
        Sheets:
      </span>
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        const showMatchFraction = hasGlobalSearch && tab.count !== undefined && tab.matched !== undefined;
        const hasMatches = showMatchFraction && (tab.matched ?? 0) > 0;

        return (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-md font-medium whitespace-nowrap shrink-0 transition-all ${
              isActive
                ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs border border-slate-200 dark:border-slate-700 font-semibold'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-700/50'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={`tabular-nums text-[11px] ${
                  showMatchFraction
                    ? hasMatches
                      ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                      : 'text-slate-400 opacity-60'
                    : isActive
                    ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                    : 'text-slate-400'
                }`}
              >
                {showMatchFraction ? `(${tab.matched}/${tab.count})` : `(${tab.count})`}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
