export type LiquiditySweepSide = 'BUY' | 'SELL';

export type LiquiditySweepStatus = 'MONITORING' | 'NOTIFIED' | 'EXPIRED_3PM' | 'CANCELLED';

export interface CandleSnapshot {
  time: number;
  timeIst: string;
  open: number;
  high: number;
  low: number;
  close: number;
  isGreen: boolean;
  isRed: boolean;
}

export interface LiquiditySweepWatch {
  id: string;
  dateIst: string;
  instrument: string;
  displayName: string;
  yahooSymbol: string;
  securityId: string;
  side: LiquiditySweepSide;
  sideSource: 'URL' | 'PAYLOAD' | 'AUTO_YAHOO_DAY_EXTREME';
  sweptLevel: number | null;
  spotPriceAtTrigger: number | null;
  dayHighAtTrigger: number | null;
  dayLowAtTrigger: number | null;
  status: LiquiditySweepStatus;
  triggeredAt: string;
  triggeredAtIst: string;
  triggeredAtEpoch: number;
  triggerCandleStartEpoch: number;
  lastCheckedAt?: string | null;
  lastEvaluatedCandle?: CandleSnapshot | null;
  reversalCandle?: CandleSnapshot | null;
  notifiedAt?: string | null;
  expiredAt?: string | null;
  cancelledAt?: string | null;
  checksCount: number;
  schedulerJobName: string;
  source: 'DHAN_WEBHOOK' | 'SIMULATION';
}

export interface SchedulerJobStatus {
  jobId: string;
  jobName: string;
  exists: boolean;
  state: 'ENABLED' | 'PAUSED' | 'DISABLED' | 'NOT_FOUND' | 'UNAVAILABLE';
  schedule: string;
  timeZone: string;
  targetUrl: string;
  lastError?: string | null;
  checkedAt: string;
}

export interface TradedSweepInstrument {
  symbolName: string;
  displayName: string;
  securityId: string;
  yahooSymbol: string | null;
}

export interface WebhookEndpointsInfo {
  generic: string;
  perInstrument: Array<{
    instrument: string;
    displayName: string;
    buyUrl: string;
    sellUrl: string;
  }>;
}

export interface LiquiditySweepDashboardResponse {
  success: boolean;
  active: LiquiditySweepWatch[];
  history: LiquiditySweepWatch[];
  scheduler: SchedulerJobStatus;
  tradedInstruments: TradedSweepInstrument[];
  webhookEndpoints: WebhookEndpointsInfo;
}

export interface CronCheckResult {
  success: boolean;
  checkedAt: string;
  checkedAtIst: string;
  cutoffTriggered: boolean;
  evaluatedCount: number;
  notifiedIds: string[];
  expiredIds: string[];
  remainingActiveCount: number;
  schedulerDeleted: boolean;
}
