import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, finalize, of, tap } from 'rxjs';
import {
  AvailableDatasetsResponse,
  AvailableHistoricalDataset,
  HistoricalSweepBacktestResponse,
  RunHistoricalSweepTestRequest,
} from '../models/liquidity-sweep.models';

@Injectable({
  providedIn: 'root',
})
export class LiquiditySweepService {
  private readonly http = inject(HttpClient);
  private readonly snackBar = inject(MatSnackBar);

  readonly datasets = signal<AvailableHistoricalDataset[]>([]);
  readonly backtestResult = signal<HistoricalSweepBacktestResponse | null>(null);

  readonly isLoadingDatasets = signal<boolean>(false);
  readonly isRunningBacktest = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  loadAvailableDatasets(): void {
    this.isLoadingDatasets.set(true);
    this.errorMessage.set(null);

    this.http
      .get<AvailableDatasetsResponse>('/api/liquidity-sweep/available-data')
      .pipe(
        tap((res) => {
          this.datasets.set(res.datasets || []);
        }),
        catchError((err) => {
          const msg =
            err?.error?.message ||
            err?.message ||
            'Failed to load available historical datasets from backend.';
          this.errorMessage.set(msg);
          return of(null);
        }),
        finalize(() => this.isLoadingDatasets.set(false)),
      )
      .subscribe();
  }

  runBacktest(payload: RunHistoricalSweepTestRequest): void {
    this.isRunningBacktest.set(true);
    this.errorMessage.set(null);

    this.http
      .post<HistoricalSweepBacktestResponse>('/api/liquidity-sweep/backtest', payload)
      .pipe(
        tap((res) => {
          this.backtestResult.set(res);
          const count = res.summary?.totalSweepsTriggered ?? 0;
          const filled = res.summary?.entriesFilled ?? 0;
          this.snackBar.open(
            `Backtest complete: ${filled}/${count} OB retest entries filled across ${res.summary?.totalDaysEvaluated ?? 0} trading day(s).`,
            'OK',
            { duration: 4000 },
          );
        }),
        catchError((err) => {
          const msg =
            err?.error?.message ||
            err?.message ||
            'Failed to run historical liquidity sweep backtest.';
          this.errorMessage.set(msg);
          this.snackBar.open(msg, 'Dismiss', { duration: 4000 });
          return of(null);
        }),
        finalize(() => this.isRunningBacktest.set(false)),
      )
      .subscribe();
  }
}
