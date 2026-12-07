import React, { useState, useMemo, useEffect } from 'react';
import { LoanEntry, BankMaster, ChequeEntry, PaymentMode, ChequePaymentDetails, SRI_LANKA_BANKS } from '../types';
import { formatCurrency, formatDate } from '../utils/formatters';
import { matchesLoan } from '../utils/searchUtils';
import {
  Plus,
  Landmark,
  Trash2,
  CheckCircle,
  Clock,
  Calculator,
  ArrowRight,
  Edit2,
} from 'lucide-react';

interface LoanViewProps {
  loans: LoanEntry[];
  onAddLoan: () => void;
  onEditLoan?: (entry: LoanEntry) => void;
  onDeleteLoan: (id: string) => void;
  onRecordEMIPayment: (loanId: string, emiAmount: number, details: { paymentMode: PaymentMode; bankAccountId?: string; chequeDetails?: ChequePaymentDetails; paymentDate: string }) => void;
  banks?: BankMaster[];
  cheques?: ChequeEntry[];
  currency: string;
  globalSearch?: string;
}

export const LoanView: React.FC<LoanViewProps> = ({
  loans,
  onAddLoan,
  onEditLoan,
  onDeleteLoan,
  onRecordEMIPayment,
  banks = [],
  cheques = [],
  currency,
  globalSearch = '',
}) => {
  // Built-in Loan / EMI calculator tool state
  const [calcPrincipal, setCalcPrincipal] = useState(250000);
  const [calcRate, setCalcRate] = useState(9.5);
  const [calcTenure, setCalcTenure] = useState(36);
  const [paymentLoan, setPaymentLoan] = useState<LoanEntry | null>(null);
  const [emiPaymentMode, setEmiPaymentMode] = useState<PaymentMode>('Cash');
  const [emiBankAccountId, setEmiBankAccountId] = useState(banks[0]?.id || '');
  const [emiChequeNo, setEmiChequeNo] = useState('');
  const [emiChequeBank, setEmiChequeBank] = useState<string>(SRI_LANKA_BANKS[0]);
  const [emiChequeBranch, setEmiChequeBranch] = useState('');
  const [emiChequeDate, setEmiChequeDate] = useState(new Date().toISOString().slice(0, 10));
  const [emiChequePartyType, setEmiChequePartyType] = useState<'Party' | 'Own Account'>('Party');
  const [emiPartyChequeId, setEmiPartyChequeId] = useState('');
  const availablePartyCheques = useMemo(() => cheques.filter((cheque) => cheque.type === 'Received' && cheque.status === 'Pending' && cheque.partyType !== 'Own Account' && !cheque.usedForPayment), [cheques]);
  const selectedPartyCheque = availablePartyCheques.find((cheque) => cheque.id === emiPartyChequeId);

  useEffect(() => {
    if (banks.length > 0 && !banks.some((bank) => bank.id === emiBankAccountId)) {
      setEmiBankAccountId(banks[0].id);
    }
  }, [banks, emiBankAccountId]);

  // EMI Formula: E = P * r * (1 + r)^n / ((1 + r)^n - 1)
  const monthlyRate = calcRate / (12 * 100);
  const calculatedEMI =
    monthlyRate > 0
      ? (calcPrincipal * monthlyRate * Math.pow(1 + monthlyRate, calcTenure)) /
        (Math.pow(1 + monthlyRate, calcTenure) - 1)
      : calcPrincipal / calcTenure;

  const totalRepayment = calculatedEMI * calcTenure;
  const totalInterest = totalRepayment - calcPrincipal;

  const filteredLoans = useMemo(
    () => loans.filter((l) => matchesLoan(l, globalSearch)),
    [loans, globalSearch]
  );

  const totalSanctioned = filteredLoans.reduce((acc, l) => acc + l.principalAmount, 0);
  const totalPaid = filteredLoans.reduce((acc, l) => acc + l.totalPaid, 0);
  const totalOutstanding = filteredLoans.reduce((acc, l) => acc + l.remainingPrincipal, 0);
  const totalMonthlyEMI = filteredLoans.reduce((acc, l) => acc + l.monthlyEMI, 0);

  return (
    <div className="space-y-6">
      {/* Top Action & Stat Cards */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Loans, Bank Facilities & EMI Liability Register
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track business term loans, delivery vehicle finance, and working capital credit lines with automated amortization tracking.
          </p>
        </div>

        <button
          onClick={onAddLoan}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors shadow-2xs whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add New Loan Facility</span>
        </button>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 text-xs">
        <div>
          <span className="text-slate-400 block text-[11px]">Total Principal Borrowed</span>
          <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 text-sm">
            {formatCurrency(totalSanctioned, currency)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block text-[11px]">Total Principal & Interest Repaid</span>
          <span className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400 text-sm">
            {formatCurrency(totalPaid, currency)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block text-[11px]">Current Outstanding Liabilities</span>
          <span className="font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400 text-sm">
            {formatCurrency(totalOutstanding, currency)}
          </span>
        </div>
        <div>
          <span className="text-slate-400 block text-[11px]">Total Monthly EMI Outflow</span>
          <span className="font-mono tabular-nums font-bold text-blue-600 dark:text-blue-400 text-sm">
            {formatCurrency(totalMonthlyEMI, currency)}/mo
          </span>
        </div>
      </div>

      {/* Loan register */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="uppercase w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-800/90 text-slate-400 font-mono text-[10px] border-b border-slate-200 dark:border-slate-700 text-center select-none">
                <th className="w-10 py-1 border-r border-slate-200 dark:border-slate-700">#</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Loan #</th>
                <th className="py-1 px-4 border-r border-slate-200 dark:border-slate-700 text-left">Lender / Bank</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Facility Type</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right">Principal Sanctioned</th>
                <th className="py-1 px-2 border-r border-slate-200 dark:border-slate-700 text-right">Rate %</th>
                <th className="py-1 px-2 border-r border-slate-200 dark:border-slate-700 text-right">Tenure (Mo)</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right bg-blue-50/40 dark:bg-blue-950/20 font-bold">Monthly EMI</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right">Total Paid</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-right bg-rose-50/40 dark:bg-rose-950/20 font-bold">Remaining Balance</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-left">Next Due</th>
                <th className="py-1 px-3 border-r border-slate-200 dark:border-slate-700 text-center">Status</th>
                <th className="py-1 px-2 text-center no-print">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredLoans.map((l, idx) => (
                <tr
                  key={l.id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group"
                >
                  <td className="py-2.5 text-center font-mono text-[11px] text-slate-400 bg-slate-50/50 dark:bg-slate-800/30 border-r border-slate-200 dark:border-slate-700">
                    {idx + 3}
                  </td>
                  <td className="py-2.5 px-3 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {l.loanNo}
                  </td>
                  <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {l.lenderName}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {l.loanType}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {formatCurrency(l.principalAmount, currency)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600">
                    {l.interestRateAnnual}%
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600">
                    {l.tenureMonths}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-blue-600 dark:text-blue-400">
                    {formatCurrency(l.monthlyEMI, currency)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(l.totalPaid, currency)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400">
                    {formatCurrency(l.remainingPrincipal, currency)}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {formatDate(l.nextDueDate)}
                  </td>
                  <td className="py-2.5 px-3 text-center whitespace-nowrap">
                    <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      {l.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-2 text-center whitespace-nowrap no-print">
                    <div className="flex items-center justify-center gap-1">
                      <button
                        onClick={() => { setPaymentLoan(l); setEmiPaymentMode('Cash'); setEmiBankAccountId(banks[0]?.id || ''); setEmiChequeNo(''); setEmiChequeBranch(''); setEmiChequePartyType('Party'); setEmiPartyChequeId(''); }}
                        className="px-1.5 py-0.5 text-[10px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 rounded hover:bg-emerald-100"
                        title="Record 1 Monthly EMI payment"
                      >
                        Pay EMI
                      </button>
                      {onEditLoan && (
                        <button
                          onClick={() => onEditLoan(l)}
                          className="p-1 text-slate-400 hover:text-blue-600 rounded transition-colors"
                          title="Edit loan record"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => onDeleteLoan(l.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                        title="Delete loan record"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredLoans.length === 0 && (
                <tr>
                  <td colSpan={13} className="py-8 text-center text-slate-400">
                    No loan facilities match your search criteria.
                  </td>
                </tr>
              )}
            </tbody>

            <tfoot>
              <tr className="bg-slate-100 dark:bg-slate-800 font-bold border-t-2 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100">
                <td className="py-2.5 text-center font-mono text-[11px] text-slate-400">∑</td>
                <td colSpan={3} className="py-2.5 px-3">
                  TOTALS
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                  {formatCurrency(totalSanctioned, currency)}
                </td>
                <td colSpan={2}>-</td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-blue-600">
                  {formatCurrency(totalMonthlyEMI, currency)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600">
                  {formatCurrency(totalPaid, currency)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-600 bg-rose-50/50 dark:bg-rose-950/30">
                  {formatCurrency(totalOutstanding, currency)}
                </td>
                <td colSpan={3} className="py-2.5 px-3 text-slate-400 font-normal italic">
                  
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {paymentLoan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={(event) => {
            event.preventDefault();
            const selectedBank = banks.find((bank) => bank.id === emiBankAccountId);
            if ((emiPaymentMode === 'Bank Transfer' || emiPaymentMode === 'UPI / Online' || (emiPaymentMode === 'Cheque' && emiChequePartyType === 'Own Account')) && !selectedBank) { window.alert('Select a saved company bank account before recording this payment.'); return; }
            if (emiPaymentMode === 'Cheque' && emiChequePartyType === 'Party' && (!selectedPartyCheque || Math.abs(Number(selectedPartyCheque.amount) - paymentLoan.monthlyEMI) > 0.005)) { window.alert('Select an available party cheque matching the EMI amount.'); return; }
            if (emiPaymentMode === 'Cheque' && emiChequePartyType === 'Own Account' && (!emiChequeNo.trim() || !emiChequeBranch.trim())) { window.alert('Enter own cheque number and branch.'); return; }
            const chequeDetails = emiPaymentMode === 'Cheque' ? (emiChequePartyType === 'Party' && selectedPartyCheque ? { chequeNo: selectedPartyCheque.chequeNo, bankName: selectedPartyCheque.bankName, branch: selectedPartyCheque.branch || '', chequeDate: selectedPartyCheque.dueDate || selectedPartyCheque.issueDate, partyName: selectedPartyCheque.partyName, partyType: 'Party' as const, amount: paymentLoan.monthlyEMI, sourceChequeId: selectedPartyCheque.id, usedForParty: paymentLoan.lenderName, ...(selectedPartyCheque.bankAccountId ? { bankAccountId: selectedPartyCheque.bankAccountId } : {}) } : { chequeNo: emiChequeNo.trim(), bankName: emiChequeBank, branch: emiChequeBranch.trim(), chequeDate: emiChequeDate, partyName: 'Own Account', partyType: 'Own Account' as const, amount: paymentLoan.monthlyEMI, ...(selectedBank ? { bankAccountId: selectedBank.id } : {}) }) : undefined;
            onRecordEMIPayment(paymentLoan.id, paymentLoan.monthlyEMI, { paymentMode: emiPaymentMode, paymentDate: new Date().toISOString().slice(0, 10), ...(selectedBank && (emiPaymentMode !== 'Cheque' || emiChequePartyType === 'Own Account') ? { bankAccountId: selectedBank.id } : {}), ...(chequeDetails ? { chequeDetails } : {}) });
            setPaymentLoan(null);
          }} className="w-full max-w-lg space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3"><div><h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Record EMI Payment</h3><p className="text-xs text-slate-500">{paymentLoan.lenderName} · {paymentLoan.loanNo} · {formatCurrency(paymentLoan.monthlyEMI, currency)}</p></div><button type="button" onClick={() => setPaymentLoan(null)} className="rounded px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">Close</button></div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">Payment Mode<select value={emiPaymentMode} onChange={(event) => setEmiPaymentMode(event.target.value as PaymentMode)} className="mt-1 w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"><option value="Cash">Cash</option><option value="Bank Transfer">Bank Transfer</option><option value="UPI / Online">UPI / Online</option><option value="Cheque">Cheque</option></select></label>
            {(emiPaymentMode === 'Bank Transfer' || emiPaymentMode === 'UPI / Online' || (emiPaymentMode === 'Cheque' && emiChequePartyType === 'Own Account')) && <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">Company Bank Account<select required value={emiBankAccountId} onChange={(event) => setEmiBankAccountId(event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"><option value="">-- Select Bank Account --</option>{banks.map((bank) => <option key={bank.id} value={bank.id}>{bank.bankName} — {bank.accountName} ({bank.accountNumber})</option>)}</select></label>}
            {emiPaymentMode === 'Cheque' && <div className="space-y-2 rounded-lg border p-3 dark:border-slate-700">
              <div className="grid grid-cols-2 gap-2">{(['Party','Own Account'] as const).map((option)=><button key={option} type="button" onClick={()=>{setEmiChequePartyType(option);setEmiPartyChequeId('');}} className={`rounded-md px-3 py-2 text-xs font-semibold ${emiChequePartyType===option?'bg-emerald-600 text-white':'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}>{option}</button>)}</div>
              {emiChequePartyType === 'Party' ? <label className="block text-xs">Available Received Party Cheques<select required value={emiPartyChequeId} onChange={(event)=>setEmiPartyChequeId(event.target.value)} className="mt-1 w-full rounded-md border bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"><option value="">Select a party cheque</option>{availablePartyCheques.map((cheque)=><option key={cheque.id} value={cheque.id}>{cheque.chequeNo} · {cheque.partyName} · {formatCurrency(cheque.amount,currency)}</option>)}</select></label> : <div className="grid grid-cols-1 gap-2 sm:grid-cols-2"><label className="text-xs">Cheque Number<input required value={emiChequeNo} onChange={(event) => setEmiChequeNo(event.target.value)} className="mt-1 w-full rounded-md border bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800" /></label><label className="text-xs">Cheque Bank<select value={emiChequeBank} onChange={(event) => setEmiChequeBank(event.target.value)} className="mt-1 w-full rounded-md border bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800">{SRI_LANKA_BANKS.map((bank) => <option key={bank} value={bank}>{bank}</option>)}</select></label><label className="text-xs">Branch<input required value={emiChequeBranch} onChange={(event) => setEmiChequeBranch(event.target.value)} className="mt-1 w-full rounded-md border bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800" /></label><label className="text-xs">Cheque Date<input type="date" required value={emiChequeDate} onChange={(event) => setEmiChequeDate(event.target.value)} className="mt-1 w-full rounded-md border bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800" /></label></div>}
            </div>}
            <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setPaymentLoan(null)} className="rounded-md border px-3 py-2 text-xs font-semibold dark:border-slate-700">Cancel</button><button type="submit" className="rounded-md bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700">Confirm EMI Payment</button></div>
          </form>
        </div>
      )}

      {/* Loan EMI calculator */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="flex items-center gap-2 mb-3">
          <Calculator className="w-4 h-4 text-emerald-600" />
          <h3 className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
            Loan EMI Calculator
          </h3>
        </div>
        <p className="text-xs text-slate-500 mb-4">
          Estimate monthly installments, total interest cost, and repayment schedule for new vehicle purchases or working capital credit lines.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Loan Amount (Principal)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-xs">
                {currency}
              </span>
              <input
                type="number"
                value={calcPrincipal === 0 ? '' : calcPrincipal}
                onChange={(e) => setCalcPrincipal(e.target.value === '' ? 0 : Number(e.target.value))}
                onFocus={(e) => e.target.select()}
                className="w-full pl-8 pr-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Annual Interest Rate (% p.a.)
            </label>
            <input
              type="number"
              step="0.1"
              value={calcRate === 0 ? '' : calcRate}
              onChange={(e) => setCalcRate(e.target.value === '' ? 0 : Number(e.target.value))}
              onFocus={(e) => e.target.select()}
              className="w-full px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Tenure (Months)
            </label>
            <input
              type="number"
              value={calcTenure === 0 ? '' : calcTenure}
              onChange={(e) => setCalcTenure(e.target.value === '' ? 0 : Number(e.target.value))}
              onFocus={(e) => e.target.select()}
              className="w-full px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-md border border-slate-200 dark:border-slate-700/60 text-xs">
          <div>
            <span className="text-slate-400 block text-[11px]">Calculated Monthly EMI</span>
            <span className="font-mono tabular-nums font-bold text-base text-emerald-600 dark:text-emerald-400">
              {formatCurrency(calculatedEMI, currency)}
            </span>
          </div>
          <div>
            <span className="text-slate-400 block text-[11px]">Total Interest Over Tenure</span>
            <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
              {formatCurrency(totalInterest, currency)}
            </span>
          </div>
          <div>
            <span className="text-slate-400 block text-[11px]">Total Repayment (Principal + Interest)</span>
            <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
              {formatCurrency(totalRepayment, currency)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
