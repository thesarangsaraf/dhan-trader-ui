export type LiquiditySweepSide = 'BUY' | 'SELL';

export type HistoricalSweepIndex = 'NIFTY50' | 'BANKNIFTY';

export type SweepReferenceMode = 'PDH_PDL' | 'CUSTOM_LEVEL';

export type SweepDirectionFilter = 'BUY' | 'SELL' | 'BOTH';

export type HistoricalSweepOutcomeStatus =
  | 'STOP_LOSS_HIT'
  | 'EOD_EXIT'
  | 'NO_RETEST'
  | 'EXPIRED_CUTOFF';

export type HistoricalSweepExitReason = 'STOP_LOSS' | 'EOD_CLOSE';

export interface CandleSnapshot {
  epoch: number;
  timeIst: string;
  open: number;
  high: number;
  low: number;
  close: number;
  isGreen: boolean;
  isRed: boolean;
}

export interface AvailableHistoricalDataset {
  index: HistoricalSweepIndex;
  symbol: string;
  storedInFirestore: boolean;
  totalCandles: number;
  firstMonth: string | null;
  lastMonth: string | null;
  months: string[];
  updatedAt: string | null;
}

export interface AvailableDatasetsResponse {
  success: boolean;
  datasets: AvailableHistoricalDataset[];
}

export interface RunHistoricalSweepTestRequest {
  index: HistoricalSweepIndex;
  mode: SweepReferenceMode;
  side: SweepDirectionFilter;
  fromDate?: string;
  toDate?: string;
  fromMonth?: string;
  toMonth?: string;
  customLevel?: number;
  cutoffTimeIst?: string;
  maxRetestDays?: number;
  stopLossPts?: number;
  maxSweepDistancePts?: number;
}

export interface HistoricalSweepSetup {
  id: string;
  dateIst: string;
  index: HistoricalSweepIndex;
  symbol: string;
  side: LiquiditySweepSide;
  referenceMode: SweepReferenceMode;
  referenceDateIst: string | null;
  referenceLevel: number;
  sweepCandle: CandleSnapshot;
  orderBlockCandle: CandleSnapshot | null;
  impulseCandle: CandleSnapshot | null;
  entryCandle: CandleSnapshot | null;
  exitCandle: CandleSnapshot | null;
  status: HistoricalSweepOutcomeStatus;
  exitReason: HistoricalSweepExitReason | null;
  entryPrice: number | null;
  stopLossPrice: number | null;
  exitPrice: number | null;
  entryDateIst: string | null;
  eodClosePrice: number | null;
  pnlPts: number | null;
  maxFavorableMovePts: number | null;
  maxAdverseMovePts: number | null;
  isWin: boolean | null;
}

export interface HistoricalSweepBacktestSummary {
  totalDaysEvaluated: number;
  totalCandlesAnalyzed: number;
  totalSweepsTriggered: number;
  impulsesConfirmed: number;
  entriesFilled: number;
  stopLossHits: number;
  eodExits: number;
  noRetestCount: number;
  expiredAtCutoff: number;
  buySetups: number;
  sellSetups: number;
  winCount: number;
  winRatePct: number;
  totalPnlPts: number;
  avgMaxFavorablePts: number;
  avgMaxAdversePts: number;
}

export interface HistoricalSweepBacktestResponse {
  success: boolean;
  index: HistoricalSweepIndex;
  symbol: string;
  mode: SweepReferenceMode;
  sideFilter: SweepDirectionFilter;
  cutoffTimeIst: string;
  maxRetestDays: number;
  stopLossPts: number;
  maxSweepDistancePts: number;
  fromMonth: string | null;
  toMonth: string | null;
  fromDate: string | null;
  toDate: string | null;
  customLevel: number | null;
  monthsRead: string[];
  summary: HistoricalSweepBacktestSummary;
  setups: HistoricalSweepSetup[];
}
