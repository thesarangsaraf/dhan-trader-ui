import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LiquiditySweepService } from '../../core/api/liquidity-sweep.service';
import {
  HistoricalSweepIndex,
  HistoricalSweepSetup,
  SweepDirectionFilter,
  SweepReferenceMode,
} from '../../core/models/liquidity-sweep.models';
import { SectionErrorComponent } from '../../shared/components/section-error/section-error.component';
import { SweepTradeChartComponent } from './components/sweep-trade-chart/sweep-trade-chart.component';

@Component({
  selector: 'app-liquidity-sweep',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    SectionErrorComponent,
    SweepTradeChartComponent,
  ],
  template: `
    <div class="sweep-page-root">
      <div class="sweep-page-container">
        <!-- Page Header -->
        <header class="page-header">
          <div class="header-left">
            <div class="header-icon-box">
              <span class="material-symbols-rounded">waves</span>
            </div>
            <div>
              <h1 class="page-title">Liquidity Sweep — Historic Data Test</h1>
              <p class="page-subtitle">
                Backtest 5-minute PDH/PDL &amp; custom level sweeps against stored Firestore historical candles
              </p>
            </div>
          </div>

          <div class="header-actions">
            <button
              mat-stroked-button
              class="action-btn refresh-btn"
              (click)="sweepService.loadAvailableDatasets()"
              [disabled]="sweepService.isLoadingDatasets()"
              matTooltip="Refresh available historical datasets"
            >
              <span class="material-symbols-rounded" [class.spinning]="sweepService.isLoadingDatasets()">refresh</span>
              <span>Refresh Datasets</span>
            </button>
          </div>
        </header>

        <!-- Section Error -->
        <app-section-error
          *ngIf="sweepService.errorMessage() as errMsg"
          [message]="errMsg"
          (retry)="sweepService.loadAvailableDatasets()"
        ></app-section-error>

        <!-- Dataset Coverage Strip -->
        <section class="panel-card">
          <div class="panel-header">
            <div class="panel-title-wrap">
              <span class="material-symbols-rounded panel-icon">database</span>
              <h2>Stored 5-Minute Historical Datasets</h2>
            </div>
            <span class="cutoff-badge mono-val">Source: Firestore historical_candles</span>
          </div>

          <div *ngIf="sweepService.datasets().length === 0 && !sweepService.isLoadingDatasets()" class="empty-state compact">
            <p class="empty-desc">No historical 5-minute datasets loaded. Sync NIFTY 50 or BANK NIFTY historical candles in Settings first.</p>
          </div>

          <div *ngIf="sweepService.datasets().length > 0" class="datasets-grid">
            <article
              *ngFor="let ds of sweepService.datasets()"
              class="dataset-card"
              [class.selected]="selectedIndex() === ds.index"
              (click)="selectDataset(ds.index)"
            >
              <div class="ds-top">
                <span class="ds-symbol">{{ ds.symbol }}</span>
                <span class="ds-pill" [class.ready]="ds.storedInFirestore">
                  {{ ds.storedInFirestore ? 'Ready' : 'Not Synced' }}
                </span>
              </div>
              <div class="ds-meta mono-val">
                <span>{{ ds.totalCandles | number }} candles (5m)</span>
                <span *ngIf="ds.firstMonth && ds.lastMonth">{{ ds.firstMonth }} &rarr; {{ ds.lastMonth }}</span>
              </div>
            </article>
          </div>
        </section>

        <!-- Backtest Parameters Form -->
        <section class="panel-card">
          <div class="panel-header">
            <div class="panel-title-wrap">
              <span class="material-symbols-rounded panel-icon">science</span>
              <h2>Backtest Configuration</h2>
            </div>
            <span *ngIf="selectedDataset() as ds" class="mono-val muted-range">
              Coverage: {{ ds.firstMonth || '--' }} to {{ ds.lastMonth || '--' }}
            </span>
          </div>

          <div class="form-grid">
            <div class="field-group">
              <label class="field-label">Index</label>
              <select class="field-input" [ngModel]="selectedIndex()" (ngModelChange)="selectDataset($event)">
                <option value="NIFTY50">NIFTY 50 (NIFTY50)</option>
                <option value="BANKNIFTY">BANK NIFTY (BANKNIFTY)</option>
              </select>
            </div>

            <div class="field-group">
              <label class="field-label">Liquidity Reference Mode</label>
              <select class="field-input" [ngModel]="mode()" (ngModelChange)="mode.set($event)">
                <option value="PDH_PDL">Previous 2 Days High / Low (D-1 &amp; D-2)</option>
                <option value="CUSTOM_LEVEL">Custom Price Level</option>
              </select>
            </div>

            <div class="field-group">
              <label class="field-label">Direction Filter</label>
              <select class="field-input" [ngModel]="side()" (ngModelChange)="side.set($event)">
                <option value="BOTH">BOTH (BUY + SELL)</option>
                <option value="BUY">BUY Only (Sweep Low &rarr; Green 5m)</option>
                <option value="SELL">SELL Only (Sweep High &rarr; Red 5m)</option>
              </select>
            </div>

            <div class="field-group" *ngIf="mode() === 'CUSTOM_LEVEL'">
              <label class="field-label">Custom Liquidity Level</label>
              <input
                type="number"
                class="field-input mono-val"
                placeholder="e.g. 25000"
                [(ngModel)]="customLevel"
              />
            </div>

            <div class="field-group">
              <label class="field-label">From Date (IST)</label>
              <input type="date" class="field-input mono-val" [(ngModel)]="fromDate" />
            </div>

            <div class="field-group">
              <label class="field-label">To Date (IST)</label>
              <input type="date" class="field-input mono-val" [(ngModel)]="toDate" />
            </div>

            <div class="field-group">
              <label class="field-label">Intraday Cutoff (IST)</label>
              <input type="text" class="field-input mono-val" placeholder="15:00" [(ngModel)]="cutoffTimeIst" />
            </div>

            <div class="field-group">
              <label class="field-label">Max Retest Wait (Days)</label>
              <input
                type="number"
                min="0"
                max="30"
                class="field-input mono-val"
                [(ngModel)]="maxRetestDays"
              />
            </div>

            <div class="field-group">
              <label class="field-label">Stop Loss (Pts)</label>
              <input
                type="number"
                min="0"
                max="500"
                step="0.5"
                class="field-input mono-val"
                [(ngModel)]="stopLossPts"
              />
            </div>

            <div class="field-group">
              <label class="field-label">Max Sweep Depth (Pts)</label>
              <input
                type="number"
                min="0"
                max="2000"
                step="1"
                class="field-input mono-val"
                [(ngModel)]="maxSweepDistancePts"
                matTooltip="Max points beyond PDH/PDL before reversal confirms (0 = unlimited; default 40 NIFTY50 / 100 BANKNIFTY)"
              />
            </div>
          </div>

          <div class="form-actions">
            <button
              mat-flat-button
              class="run-btn"
              (click)="runTest()"
              [disabled]="sweepService.isRunningBacktest()"
            >
              <span class="material-symbols-rounded" [class.spinning]="sweepService.isRunningBacktest()">
                {{ sweepService.isRunningBacktest() ? 'autorenew' : 'play_arrow' }}
              </span>
              <span>{{ sweepService.isRunningBacktest() ? 'Running Backtest...' : 'Run Historic Sweep Test' }}</span>
            </button>
          </div>
        </section>

        <!-- Backtest Summary & Results -->
        <section class="panel-card" *ngIf="sweepService.backtestResult() as res">
          <div class="panel-header">
            <div class="panel-title-wrap">
              <span class="material-symbols-rounded panel-icon">analytics</span>
              <h2>Backtest Results — {{ res.symbol }}</h2>
              <span class="count-badge">{{ res.summary.totalSweepsTriggered }} setups</span>
              <span class="cutoff-badge mono-val">SL: {{ res.stopLossPts }} pts</span>
              <span class="cutoff-badge mono-val">Max Sweep: {{ res.maxSweepDistancePts || 'Unlimited' }}{{ res.maxSweepDistancePts ? ' pts' : '' }}</span>
            </div>
            <div class="panel-header-right">
              <span class="mono-val muted-range">
                Months read: {{ res.monthsRead.join(', ') || '--' }}
              </span>
              <button
                *ngIf="res.setups.length > 0"
                type="button"
                mat-stroked-button
                class="overall-chart-btn"
                (click)="openAllChart()"
                matTooltip="View entire instrument 5m chart with all entry & exit suggestions"
              >
                <span class="material-symbols-rounded">candlestick_chart</span>
                <span>Overall Chart ({{ res.setups.length }})</span>
              </button>
            </div>
          </div>

          <!-- KPI Summary Cards -->
          <div class="kpi-grid">
            <div class="kpi-card">
              <span class="kpi-label">Days Evaluated</span>
              <span class="kpi-value mono-val">{{ res.summary.totalDaysEvaluated }}</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Filled / SL Hits / EOD</span>
              <span class="kpi-value mono-val">
                {{ res.summary.entriesFilled }} / {{ res.summary.stopLossHits }} / {{ res.summary.eodExits }}
              </span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Win Rate (P&amp;L &gt; 0)</span>
              <span class="kpi-value mono-val">{{ res.summary.winRatePct | number : '1.0-2' }}%</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Total Net P&amp;L (Pts)</span>
              <span
                class="kpi-value mono-val"
                [class.pos]="res.summary.totalPnlPts > 0"
                [class.neg]="res.summary.totalPnlPts < 0"
              >
                {{ res.summary.totalPnlPts > 0 ? '+' : '' }}{{ res.summary.totalPnlPts | number : '1.2-2' }}
              </span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Avg Max Fav / Adv</span>
              <span class="kpi-value mono-val">
                +{{ res.summary.avgMaxFavorablePts | number : '1.1-1' }} / -{{ res.summary.avgMaxAdversePts | number : '1.1-1' }}
              </span>
            </div>
          </div>

          <div *ngIf="res.setups.length === 0" class="empty-state compact">
            <p class="empty-desc">No liquidity sweep setups matched the selected date range and rules.</p>
          </div>

          <!-- Desktop Setups Table -->
          <div *ngIf="res.setups.length > 0" class="history-table-wrap">
            <table class="history-table">
              <thead>
                <tr>
                  <th>Date (IST)</th>
                  <th>Side</th>
                  <th>Ref Level</th>
                  <th>Sweep</th>
                  <th>Order Block (OB)</th>
                  <th>Impulse</th>
                  <th>Entry / SL</th>
                  <th>Max Fav / Adv</th>
                  <th>P&amp;L (Pts)</th>
                  <th>Status</th>
                  <th>Chart</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let s of res.setups" class="clickable-row" (click)="openChart(s)">
                  <td class="mono-val">{{ s.dateIst }}</td>
                  <td>
                    <span class="side-pill" [class.buy]="s.side === 'BUY'" [class.sell]="s.side === 'SELL'">
                      {{ s.side }}
                    </span>
                  </td>
                  <td class="mono-val">
                    {{ s.referenceLevel | number : '1.2-2' }}
                    <div class="td-sub" *ngIf="s.referenceDateIst">from {{ s.referenceDateIst }}</div>
                  </td>
                  <td class="mono-val">{{ s.sweepCandle.timeIst.slice(11) }}</td>
                  <td class="mono-val">
                    <span *ngIf="s.orderBlockCandle as ob; else noOb">
                      {{ ob.timeIst.slice(11) }}
                      <div class="td-sub">
                        {{ s.side === 'BUY' ? 'H ' + (ob.high | number : '1.2-2') : 'L ' + (ob.low | number : '1.2-2') }}
                      </div>
                    </span>
                    <ng-template #noOb><span class="muted">--</span></ng-template>
                  </td>
                  <td class="mono-val">
                    <span *ngIf="s.impulseCandle as imp; else noImp" [class.pos]="imp.isGreen" [class.neg]="imp.isRed">
                      {{ imp.timeIst.slice(11) }} (C {{ imp.close | number : '1.2-2' }})
                    </span>
                    <ng-template #noImp><span class="muted">--</span></ng-template>
                  </td>
                  <td class="mono-val">
                    <span *ngIf="s.entryPrice !== null; else noEntry">
                      {{ s.entryPrice | number : '1.2-2' }}
                      <span class="neg" *ngIf="s.stopLossPrice !== null"> / SL {{ s.stopLossPrice | number : '1.2-2' }}</span>
                      <div class="td-sub" *ngIf="s.entryCandle as ec">{{ ec.timeIst }}</div>
                    </span>
                    <ng-template #noEntry><span class="muted">--</span></ng-template>
                  </td>
                  <td class="mono-val">
                    <span *ngIf="s.maxFavorableMovePts !== null; else noMove">
                      +{{ s.maxFavorableMovePts | number : '1.1-1' }} / -{{ s.maxAdverseMovePts | number : '1.1-1' }}
                    </span>
                    <ng-template #noMove><span class="muted">--</span></ng-template>
                  </td>
                  <td
                    class="mono-val"
                    [class.pos]="(s.pnlPts ?? 0) > 0"
                    [class.neg]="(s.pnlPts ?? 0) < 0"
                  >
                    {{ s.pnlPts !== null ? ((s.pnlPts > 0 ? '+' : '') + (s.pnlPts | number : '1.2-2')) : '--' }}
                    <div class="td-sub muted" *ngIf="s.exitCandle as exc">
                      {{ s.exitReason === 'STOP_LOSS' ? 'SL' : 'EOD' }} {{ exc.timeIst.slice(11) }}
                    </div>
                  </td>
                  <td>
                    <span
                      class="status-pill"
                      [class.confirmed]="s.status === 'EOD_EXIT' && (s.pnlPts ?? 0) > 0"
                      [class.sl-hit]="s.status === 'STOP_LOSS_HIT' || (s.status === 'EOD_EXIT' && (s.pnlPts ?? 0) <= 0)"
                      [class.retest]="s.status === 'NO_RETEST'"
                      [class.expired]="s.status === 'EXPIRED_CUTOFF'"
                    >
                      {{ formatStatus(s.status) }}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      mat-stroked-button
                      class="row-chart-btn"
                      (click)="$event.stopPropagation(); openChart(s)"
                      matTooltip="View 5m chart (2 days, + retest day if later) with sweep, OB & entry markings"
                    >
                      <span class="material-symbols-rounded">candlestick_chart</span>
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <app-sweep-trade-chart
          *ngIf="isChartOpen() && sweepService.backtestResult() as res"
          [setup]="selectedSetup()"
          [setups]="res.setups"
          [mode]="chartMode()"
          [backtestResult]="res"
          (closed)="closeChart()"
        ></app-sweep-trade-chart>
      </div>
    </div>
  `,
  styles: [
    `
      .sweep-page-root {
        min-height: 100%;
        width: 100%;
        padding: 16px 20px 32px;
        background: var(--bg-body);
        display: flex;
        flex-direction: column;
        align-items: center;
        box-sizing: border-box;
      }

      .sweep-page-container {
        width: 100%;
        max-width: 1200px;
        display: flex;
        flex-direction: column;
        gap: 16px;
        min-width: 0;
      }

      .page-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        background: var(--bg-card);
        border: 1px solid var(--border-subtle);
        border-radius: 12px;
        padding: 14px 18px;
        gap: 12px;
      }

      .header-left {
        display: flex;
        align-items: center;
        gap: 12px;
      }

      .header-icon-box {
        width: 44px;
        height: 44px;
        border-radius: 10px;
        background: rgba(0, 210, 196, 0.12);
        color: var(--dhan-cyan);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }

      .header-icon-box span {
        font-size: 26px;
      }

      .page-title {
        margin: 0;
        font-size: 1.125rem;
        font-weight: 700;
        color: var(--text-primary);
      }

      .page-subtitle {
        margin: 2px 0 0;
        font-size: 0.8125rem;
        color: var(--text-muted);
      }

      .action-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 36px;
        border-color: var(--border-medium) !important;
        color: var(--text-primary) !important;
        border-radius: 8px !important;
        font-size: 0.8125rem !important;
      }

      .panel-card {
        background: var(--bg-card);
        border: 1px solid var(--border-subtle);
        border-radius: 12px;
        padding: 16px 18px;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }

      .panel-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
      }

      .panel-title-wrap {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .panel-title-wrap h2 {
        margin: 0;
        font-size: 0.95rem;
        font-weight: 700;
        color: var(--text-primary);
      }

      .panel-icon {
        font-size: 20px;
        color: var(--dhan-cyan);
      }

      .count-badge {
        background: rgba(0, 210, 196, 0.14);
        color: var(--dhan-cyan);
        font-size: 0.75rem;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 999px;
      }

      .cutoff-badge {
        font-size: 0.75rem;
        color: #f59e0b;
        background: rgba(245, 158, 11, 0.12);
        border: 1px solid rgba(245, 158, 11, 0.25);
        padding: 4px 10px;
        border-radius: 999px;
      }

      .muted-range {
        font-size: 0.78rem;
        color: var(--text-muted);
      }

      .datasets-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
        gap: 12px;
      }

      .dataset-card {
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        border-radius: 10px;
        padding: 12px 14px;
        cursor: pointer;
        transition: border-color 0.15s ease;
      }

      .dataset-card.selected {
        border-color: var(--dhan-cyan);
      }

      .ds-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 6px;
      }

      .ds-symbol {
        font-weight: 700;
        color: var(--text-primary);
      }

      .ds-pill {
        font-size: 0.7rem;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 999px;
        background: rgba(148, 163, 184, 0.14);
        color: var(--text-muted);
      }

      .ds-pill.ready {
        background: rgba(16, 185, 129, 0.14);
        color: #10b981;
      }

      .ds-meta {
        display: flex;
        justify-content: space-between;
        font-size: 0.75rem;
        color: var(--text-muted);
      }

      .form-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 12px;
      }

      .field-group {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }

      .field-label {
        font-size: 0.75rem;
        font-weight: 600;
        color: var(--text-secondary);
      }

      .field-input {
        height: 38px;
        padding: 0 10px;
        border-radius: 8px;
        border: 1px solid var(--border-medium);
        background: var(--bg-surface);
        color: var(--text-primary);
        font-size: 0.85rem;
      }

      .form-actions {
        display: flex;
        justify-content: flex-end;
      }

      .run-btn {
        background: var(--dhan-cyan) !important;
        color: #062124 !important;
        font-weight: 700 !important;
        border-radius: 8px !important;
        height: 38px;
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }

      .kpi-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
        gap: 10px;
      }

      .kpi-card {
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        border-radius: 10px;
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }

      .kpi-label {
        font-size: 0.72rem;
        color: var(--text-muted);
      }

      .kpi-value {
        font-size: 1.05rem;
        font-weight: 700;
        color: var(--text-primary);
      }

      .history-table-wrap {
        overflow-x: auto;
      }

      .history-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.82rem;
      }

      .history-table th,
      .history-table td {
        text-align: left;
        padding: 10px 8px;
        border-bottom: 1px solid var(--border-subtle);
        white-space: nowrap;
      }

      .history-table th {
        color: var(--text-muted);
        font-weight: 600;
        font-size: 0.74rem;
      }

      .td-sub {
        font-size: 0.7rem;
        color: var(--text-muted);
      }

      .side-pill {
        display: inline-block;
        padding: 2px 8px;
        border-radius: 999px;
        font-size: 0.72rem;
        font-weight: 700;
      }

      .side-pill.buy {
        background: rgba(16, 185, 129, 0.14);
        color: #10b981;
      }

      .side-pill.sell {
        background: rgba(244, 63, 94, 0.14);
        color: #f43f5e;
      }

      .status-pill {
        display: inline-block;
        padding: 2px 8px;
        border-radius: 999px;
        font-size: 0.72rem;
        font-weight: 700;
      }

      .status-pill.confirmed {
        background: rgba(16, 185, 129, 0.14);
        color: #10b981;
      }

      .status-pill.sl-hit {
        background: rgba(244, 63, 94, 0.14);
        color: #f43f5e;
      }

      .status-pill.retest {
        background: rgba(59, 130, 246, 0.14);
        color: #60a5fa;
      }

      .status-pill.expired {
        background: rgba(245, 158, 11, 0.14);
        color: #f59e0b;
      }

      .pos {
        color: #10b981;
      }

      .neg {
        color: #f43f5e;
      }

      .muted {
        color: var(--text-muted);
      }

      .empty-state.compact {
        text-align: center;
        padding: 18px 12px;
        border: 1px dashed var(--border-subtle);
        border-radius: 10px;
      }

      .empty-desc {
        margin: 0;
        font-size: 0.8125rem;
        color: var(--text-muted);
      }

      .mono-val {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      }

      .clickable-row {
        cursor: pointer;
        transition: background 0.12s ease;
      }

      .clickable-row:hover {
        background: rgba(0, 210, 196, 0.05);
      }

      .row-chart-btn {
        min-width: 34px !important;
        height: 30px !important;
        padding: 0 8px !important;
        border-color: rgba(0, 210, 196, 0.35) !important;
        color: var(--dhan-cyan) !important;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }

      .row-chart-btn span {
        font-size: 18px;
      }

      .panel-header-right {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }

      .overall-chart-btn {
        height: 34px !important;
        border-color: rgba(0, 210, 196, 0.45) !important;
        color: var(--dhan-cyan) !important;
        background: rgba(0, 210, 196, 0.08) !important;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.8rem !important;
        font-weight: 600 !important;
        border-radius: 8px !important;
      }

      .overall-chart-btn span.material-symbols-rounded {
        font-size: 18px;
      }

      .spinning {
        animation: spin 1s linear infinite;
      }

      @keyframes spin {
        100% {
          transform: rotate(360deg);
        }
      }
    `,
  ],
})
export class LiquiditySweepComponent implements OnInit {
  readonly sweepService = inject(LiquiditySweepService);

  readonly selectedIndex = signal<HistoricalSweepIndex>('NIFTY50');
  readonly mode = signal<SweepReferenceMode>('PDH_PDL');
  readonly side = signal<SweepDirectionFilter>('BOTH');
  readonly selectedSetup = signal<HistoricalSweepSetup | null>(null);
  readonly chartMode = signal<'single' | 'all'>('single');
  readonly isChartOpen = signal<boolean>(false);

  fromDate = '';
  toDate = '';
  customLevel: number | null = null;
  cutoffTimeIst = '15:00';
  maxRetestDays = 5;
  stopLossPts = 12;
  maxSweepDistancePts = 40;

  readonly selectedDataset = computed(() =>
    this.sweepService.datasets().find((d) => d.index === this.selectedIndex()) || null,
  );

  ngOnInit(): void {
    this.sweepService.loadAvailableDatasets();
  }

  selectDataset(index: HistoricalSweepIndex): void {
    this.selectedIndex.set(index);
    this.maxSweepDistancePts = index === 'BANKNIFTY' ? 100 : 40;
  }

  openChart(setup: HistoricalSweepSetup): void {
    this.selectedSetup.set(setup);
    this.chartMode.set('single');
    this.isChartOpen.set(true);
  }

  openAllChart(): void {
    const res = this.sweepService.backtestResult();
    if (!res || res.setups.length === 0) return;
    this.selectedSetup.set(res.setups[0]);
    this.chartMode.set('all');
    this.isChartOpen.set(true);
  }

  closeChart(): void {
    this.isChartOpen.set(false);
    this.selectedSetup.set(null);
  }

  formatStatus(status: string): string {
    if (status === 'STOP_LOSS_HIT') return 'SL Hit';
    if (status === 'EOD_EXIT') return 'EOD Exit';
    if (status === 'NO_RETEST') return 'No Retest';
    return 'Expired Cutoff';
  }

  runTest(): void {
    this.sweepService.runBacktest({
      index: this.selectedIndex(),
      mode: this.mode(),
      side: this.side(),
      ...(this.fromDate ? { fromDate: this.fromDate } : {}),
      ...(this.toDate ? { toDate: this.toDate } : {}),
      ...(this.mode() === 'CUSTOM_LEVEL' && this.customLevel ? { customLevel: Number(this.customLevel) } : {}),
      ...(this.cutoffTimeIst ? { cutoffTimeIst: this.cutoffTimeIst.trim() } : {}),
      maxRetestDays: Number(this.maxRetestDays ?? 5),
      stopLossPts: Number(this.stopLossPts ?? 12),
      maxSweepDistancePts: Number(this.maxSweepDistancePts ?? (this.selectedIndex() === 'BANKNIFTY' ? 100 : 40)),
    });
  }
}
