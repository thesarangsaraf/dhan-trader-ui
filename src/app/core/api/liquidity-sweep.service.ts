import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, finalize, of, tap } from 'rxjs';
import {
  CronCheckResult,
  LiquiditySweepDashboardResponse,
  LiquiditySweepSide,
  LiquiditySweepWatch,
  SchedulerJobStatus,
  TradedSweepInstrument,
  WebhookEndpointsInfo,
} from '../models/liquidity-sweep.models';

@Injectable({
  providedIn: 'root',
})
export class LiquiditySweepService {
  private readonly http = inject(HttpClient);
  private readonly snackBar = inject(MatSnackBar);

  readonly activeWatches = signal<LiquiditySweepWatch[]>([]);
  readonly historyWatches = signal<LiquiditySweepWatch[]>([]);
  readonly schedulerStatus = signal<SchedulerJobStatus | null>(null);
  readonly tradedInstruments = signal<TradedSweepInstrument[]>([]);
  readonly webhookEndpoints = signal<WebhookEndpointsInfo | null>(null);

  readonly isLoading = signal<boolean>(false);
  readonly isChecking = signal<boolean>(false);
  readonly isSimulating = signal<boolean>(false);
  readonly isStoppingAll = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly lastCheckSummary = signal<CronCheckResult | null>(null);

  loadStatus(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.http
      .get<LiquiditySweepDashboardResponse>('/api/liquidity-sweep')
      .pipe(
        tap((res) => {
          this.activeWatches.set(res.active || []);
          this.historyWatches.set(res.history || []);
          this.schedulerStatus.set(res.scheduler || null);
          this.tradedInstruments.set(res.tradedInstruments || []);
          this.webhookEndpoints.set(res.webhookEndpoints || null);
        }),
        catchError((err) => {
          const msg =
            err?.error?.message ||
            err?.message ||
            'Failed to load liquidity sweep monitors from backend.';
          this.errorMessage.set(msg);
          return of(null);
        }),
        finalize(() => this.isLoading.set(false)),
      )
      .subscribe();
  }

  checkNow(force = false): void {
    this.isChecking.set(true);
    this.http
      .post<CronCheckResult>('/api/liquidity-sweep/cron-check', { force })
      .pipe(
        tap((res) => {
          this.lastCheckSummary.set(res);
          const msg = res.cutoffTriggered
            ? `3:00 PM IST cutoff reached — expired ${res.expiredIds.length} monitor(s).`
            : res.notifiedIds.length > 0
              ? `Reversal confirmed! Sent ${res.notifiedIds.length} Telegram recommendation(s).`
              : `Checked ${res.evaluatedCount} active watch(es) on Yahoo 5m candles.`;
          this.snackBar.open(msg, 'OK', { duration: 4000 });
          this.loadStatus();
        }),
        catchError((err) => {
          const msg = err?.error?.message || 'Failed to evaluate Yahoo 5m candles.';
          this.snackBar.open(msg, 'Dismiss', { duration: 4000 });
          return of(null);
        }),
        finalize(() => this.isChecking.set(false)),
      )
      .subscribe();
  }

  simulateWebhook(payload: {
    instrument: string;
    side: LiquiditySweepSide;
    level?: number | null;
    ignoreCutoff?: boolean;
  }): void {
    this.isSimulating.set(true);
    this.http
      .post<any>('/api/liquidity-sweep/simulate', {
        instrument: payload.instrument,
        side: payload.side,
        ...(payload.level ? { level: Number(payload.level) } : {}),
        ignoreCutoff: payload.ignoreCutoff !== false,
      })
      .pipe(
        tap((res) => {
          this.snackBar.open(
            res?.message || `Simulated ${payload.instrument} ${payload.side} sweep watch`,
            'OK',
            { duration: 3500 },
          );
          this.loadStatus();
        }),
        catchError((err) => {
          const msg = err?.error?.message || 'Failed to simulate liquidity sweep webhook.';
          this.snackBar.open(msg, 'Dismiss', { duration: 4000 });
          return of(null);
        }),
        finalize(() => this.isSimulating.set(false)),
      )
      .subscribe();
  }

  cancelWatch(id: string): void {
    this.http
      .post<any>(`/api/liquidity-sweep/${encodeURIComponent(id)}/cancel`, {})
      .pipe(
        tap((res) => {
          this.snackBar.open(
            res?.schedulerDeleted
              ? 'Watch cancelled and temporary Cloud Scheduler deleted.'
              : 'Watch cancelled.',
            'OK',
            { duration: 3500 },
          );
          this.loadStatus();
        }),
        catchError((err) => {
          this.snackBar.open(err?.error?.message || 'Failed to cancel watch.', 'Dismiss', {
            duration: 3500,
          });
          return of(null);
        }),
      )
      .subscribe();
  }

  stopAll(): void {
    this.isStoppingAll.set(true);
    this.http
      .post<any>('/api/liquidity-sweep/stop-all', {})
      .pipe(
        tap((res) => {
          this.snackBar.open(
            `Stopped ${res?.cancelledCount ?? 0} active watch(es) and deleted Cloud Scheduler.`,
            'OK',
            { duration: 4000 },
          );
          this.loadStatus();
        }),
        catchError((err) => {
          this.snackBar.open(err?.error?.message || 'Failed to stop active monitors.', 'Dismiss', {
            duration: 4000,
          });
          return of(null);
        }),
        finalize(() => this.isStoppingAll.set(false)),
      )
      .subscribe();
  }

  deleteWatch(id: string): void {
    this.http
      .delete<any>(`/api/liquidity-sweep/${encodeURIComponent(id)}`)
      .pipe(
        tap(() => {
          this.snackBar.open('Watch entry deleted.', 'OK', { duration: 2500 });
          this.loadStatus();
        }),
        catchError((err) => {
          this.snackBar.open(err?.error?.message || 'Failed to delete watch.', 'Dismiss', {
            duration: 3500,
          });
          return of(null);
        }),
      )
      .subscribe();
  }
}
