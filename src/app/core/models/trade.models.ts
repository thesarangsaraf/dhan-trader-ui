export interface FinancialYearOption {
  label: string;
  value: string; // e.g. "2026-2027"
  fromDate: string; // "2026-04-01"
  toDate: string; // "2027-03-31" or capped at today
  isCurrent: boolean;
}

export interface ChargesBreakdown {
  brokerage?: number;
  stt?: number;
  gst?: number;
  exchangeCharges?: number;
  stampDuty?: number;
  sebiTax?: number;
}

export interface HistoricalTradeItem {
  tradeId: string;
  symbol: string; // Human-readable symbol (e.g. "NIFTY 28 NOV 24500 CALL", "RELIANCE")
  customSymbol?: string;
  tradingSymbol?: string;
  securityId: string;
  quantity: number;
  tradeValue?: number | null;
  buyPrice: number | null;
  sellPrice: number | null;
  pnl: number | null;
  pnlPercentage: number | null;
  totalCharges?: number | null;
  chargesBreakdown?: ChargesBreakdown;
  status: 'CLOSED' | 'OPEN_BUY' | 'OPEN_SELL';
  isProfit: boolean | null;
  tradeDate?: string;
  executionTime: string;
  buyTime?: string;
  sellTime?: string;
  holdingDuration?: string | null;
}

export interface TradeSummary {
  totalTrades: number;
  closedTradesCount: number;
  profitableTradesCount: number;
  lossTradesCount: number;
  winRate: number;
  totalRealizedPnL: number;
  totalCharges?: number;
  totalQuantity: number;
}

export interface TradeHistoryResponse {
  financialYear: string;
  fromDate: string;
  toDate: string;
  isCurrent: boolean;
  page: number;
  availableFinancialYears: FinancialYearOption[];
  summary: TradeSummary;
  trades: HistoricalTradeItem[];
}

export interface TradeHistoryQuery {
  financialYear?: string;
  fromDate?: string;
  toDate?: string;
  page?: number;
  fetchAll?: boolean;
}

export type LedgerEntryCategory =
  | 'PAYIN'
  | 'PAYOUT'
  | 'CHARGES_FEES'
  | 'SETTLEMENT_BILL'
  | 'OTHER';

export interface LedgerEntry {
  dhanClientId?: string;
  voucherNumber: string;
  voucherDate: string;
  voucherDesc: string;
  narration: string;
  exchange: string;
  debit: number;
  credit: number;
  runbal: number;
  netAmount: number;
  category: LedgerEntryCategory;
}

export interface LedgerSummary {
  totalEntries: number;
  totalCredits: number;
  totalDebits: number;
  netFlow: number;
  totalPayins: number;
  totalPayouts: number;
  totalSettlementNet: number;
  totalAccountCharges: number;
  openingBalance: number | null;
  closingBalance: number | null;
}

export interface LedgerReportResponse {
  financialYear: string;
  fromDate: string;
  toDate: string;
  isCurrent: boolean;
  availableFinancialYears: FinancialYearOption[];
  summary: LedgerSummary;
  entries: LedgerEntry[];
}

export interface LedgerQuery {
  financialYear?: string;
  fromDate?: string;
  toDate?: string;
}
