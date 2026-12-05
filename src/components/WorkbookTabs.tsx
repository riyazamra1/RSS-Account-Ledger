import React, { useState } from 'react';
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
  Truck,
  ChevronUp,
  ChevronDown,
  GripVertical,
} from 'lucide-react';

interface TabCounts {
  dayBook: number;
  sales: number;
  purchases: number;
  customers?: number;
  suppliers?: number;
  staff?: number;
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
  sheetOrder: SheetTab[];
  allowedTabs?: SheetTab[];
  onReorderSheets: (newOrder: SheetTab[]) => void;
}

const ALL_TABS_META: Record<SheetTab, { label: string; icon: React.ReactNode }> = {
  dashboard: { label: 'Dashboard & P&L', icon: <LayoutDashboard className="w-4 h-4 shrink-0" /> },
  reports: { label: 'Reports (D/M/Y)', icon: <BarChart3 className="w-4 h-4 shrink-0" /> },
  directory: { label: 'Linked Profiles', icon: <Contact className="w-4 h-4 shrink-0" /> },
  daybook: { label: 'Day Book (Cash/Bank)', icon: <BookOpen className="w-4 h-4 shrink-0" /> },
  sales: { label: 'Sales Register', icon: <ShoppingCart className="w-4 h-4 shrink-0" /> },
  purchases: { label: 'Purchases', icon: <Package className="w-4 h-4 shrink-0" /> },
  customers: { label: 'Customers Master', icon: <Users className="w-4 h-4 shrink-0" /> },
  suppliers: { label: 'Suppliers Master', icon: <Truck className="w-4 h-4 shrink-0" /> },
  staff: { label: 'Staff Directory', icon: <Contact className="w-4 h-4 shrink-0" /> },
  banks: { label: 'Bank Accounts (Sri Lanka)', icon: <Landmark className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" /> },
  salary: { label: 'Staff Salary', icon: <Users className="w-4 h-4 shrink-0" /> },
  staff_loans: { label: 'Staff Loans', icon: <Wallet className="w-4 h-4 shrink-0" /> },
  loans: { label: 'Loans & EMI', icon: <Landmark className="w-4 h-4 shrink-0" /> },
  cheques: { label: 'Cheques Register', icon: <FileCheck2 className="w-4 h-4 shrink-0" /> },
  expenses: { label: 'Daily Expenses', icon: <Receipt className="w-4 h-4 shrink-0" /> },
  budgeting: { label: 'Budgeting', icon: <Target className="w-4 h-4 shrink-0" /> },
  history: { label: 'Activity History', icon: <History className="w-4 h-4 shrink-0" /> },
  formulas: { label: 'Formula Audit', icon: <Calculator className="w-4 h-4 shrink-0" /> },
};

export const WorkbookTabs: React.FC<WorkbookTabsProps> = ({
  activeTab,
  onTabChange,
  counts,
  matchedCounts,
  hasGlobalSearch = false,
  sheetOrder,
  allowedTabs,
  onReorderSheets,
}) => {
  const [draggedTab, setDraggedTab] = useState<SheetTab | null>(null);

  const getTabCount = (id: SheetTab): { count?: number; matched?: number } => {
    switch (id) {
      case 'daybook':
        return { count: counts.dayBook, matched: matchedCounts?.dayBook };
      case 'sales':
        return { count: counts.sales, matched: matchedCounts?.sales };
      case 'purchases':
        return { count: counts.purchases, matched: matchedCounts?.purchases };
      case 'salary':
        return { count: counts.salary, matched: matchedCounts?.salary };
      case 'staff_loans':
        return { count: counts.staff_loans, matched: matchedCounts?.staff_loans };
      case 'loans':
        return { count: counts.loans, matched: matchedCounts?.loans };
      case 'cheques':
        return { count: counts.cheques, matched: matchedCounts?.cheques };
      case 'expenses':
        return { count: counts.expenses, matched: matchedCounts?.expenses };
      case 'history':
        return { count: counts.history, matched: matchedCounts?.history };
      case 'directory':
        return { count: counts.profiles };
      default:
        return {};
    }
  };

  const handleMove = (index: number, direction: 'up' | 'down') => {
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= sheetOrder.length) return;
    const updated = [...sheetOrder];
    const [moved] = updated.splice(index, 1);
    updated.splice(newIndex, 0, moved);
    onReorderSheets(updated);
  };

  const handleDragStart = (e: React.DragEvent, id: SheetTab) => {
    setDraggedTab(id);
    e.dataTransfer.setData('text/plain', id);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent, targetId: SheetTab) => {
    e.preventDefault();
    if (!draggedTab || draggedTab === targetId) return;
    const fromIndex = sheetOrder.indexOf(draggedTab);
    const toIndex = sheetOrder.indexOf(targetId);
    if (fromIndex === -1 || toIndex === -1) return;

    const updated = [...sheetOrder];
    updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, draggedTab);
    setDraggedTab(null);
    onReorderSheets(updated);
  };

  return (
    <aside className="w-full lg:w-64 bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-3 flex flex-col gap-1 shrink-0 no-print select-none">
      <div className="flex items-center justify-between px-3 py-2 mb-1 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block"></span>
          <span>Workbook Sheets</span>
        </div>
        <span className="text-[10px] text-slate-400 font-normal lowercase">Drag or arrows to reorder</span>
      </div>

      <div className="flex lg:flex-col overflow-x-auto lg:overflow-x-visible gap-1 no-scrollbar">
        {sheetOrder.filter((id) => id !== 'formulas' && (!allowedTabs || allowedTabs.includes(id))).map((id, index) => {
          const meta = ALL_TABS_META[id];
          if (!meta) return null;
          const isActive = activeTab === id;
          const { count, matched } = getTabCount(id);
          const showMatchFraction = hasGlobalSearch && count !== undefined && matched !== undefined;
          const hasMatches = showMatchFraction && (matched ?? 0) > 0;

          return (
            <div
              key={id}
              draggable
              onDragStart={(e) => handleDragStart(e, id)}
              onDragOver={handleDragOver}
              onDrop={(e) => handleDrop(e, id)}
              className={`group flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap lg:whitespace-normal transition-all cursor-grab active:cursor-grabbing ${
                isActive
                  ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 shadow-xs border border-slate-200 dark:border-slate-700 font-semibold'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
              }`}
            >
              <button
                type="button"
                onClick={() => onTabChange(id)}
                className="flex items-center gap-2 min-w-0 flex-1 text-left"
              >
                <GripVertical className="w-3.5 h-3.5 text-slate-400 opacity-40 group-hover:opacity-100 transition-opacity shrink-0" />
                {meta.icon}
                <span className="truncate">{meta.label}</span>
              </button>

              <div className="flex items-center gap-1.5 ml-2 shrink-0">
                {count !== undefined && (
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
                    {showMatchFraction ? `${matched}/${count}` : count}
                  </span>
                )}

                <div className="hidden lg:flex items-center opacity-0 group-hover:opacity-100 transition-opacity gap-0.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMove(index, 'up');
                    }}
                    disabled={index === 0}
                    className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-20"
                    title="Move Sheet Up"
                  >
                    <ChevronUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMove(index, 'down');
                    }}
                    disabled={index === sheetOrder.length - 1}
                    className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-20"
                    title="Move Sheet Down"
                  >
                    <ChevronDown className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
};
