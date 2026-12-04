import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subscription } from 'rxjs';
import {
  CandlestickSeries,
  IChartApi,
  ISeriesApi,
  LineStyle,
  createChart,
  createSeriesMarkers,
} from 'lightweight-charts';
import { HistoricalDataService } from '../../../../core/api/historical-data.service';
import { HistoricalCandle } from '../../../../core/models/historical-data.models';
import {
  HistoricalSweepBacktestResponse,
  HistoricalSweepSetup,
} from '../../../../core/models/liquidity-sweep.models';
import {
  OrderBlockRectanglePrimitive,
  ReferenceRayPrimitive,
} from './order-block-rectangle.primitive';

function istDateBoundaryEpoch(dateIst: string, endOfDay = false): number {
  const timePart = endOfDay ? '23:59:59' : '00:00:00';
  return Math.floor(new Date(`${dateIst}T${timePart}+05:30`).getTime() / 1000);
}

/**
 * Select 2 trading days of 5-minute candles by default (reference day + sweep/OB day).
 * Adds the retest day (`entryDateIst`) only when retest occurs on a later day beyond those 2 days.
 */
export function selectTradeCandles(
  candles: HistoricalCandle[],
  setup: HistoricalSweepSetup,
): { dates: string[]; candles: HistoricalCandle[] } {
  const sorted = [...candles].sort((a, b) => a.epoch - b.epoch);
  const byDate = new Map<string, HistoricalCandle[]>();

  for (const c of sorted) {
    const d = c.timestampIST.slice(0, 10);
    const list = byDate.get(d);
    if (list) {
      list.push(c);
    } else {
      byDate.set(d, [c]);
    }
  }

  const allDates = Array.from(byDate.keys()).sort();
  if (allDates.length === 0) {
    return { dates: [], candles: [] };
  }

  const picked = new Set<string>();
  const sweepDate = setup.dateIst;
  const sweepIdx = allDates.indexOf(sweepDate);

  if (setup.referenceDateIst && byDate.has(setup.referenceDateIst)) {
    picked.add(setup.referenceDateIst);
  } else if (sweepIdx > 0) {
    picked.add(allDates[sweepIdx - 1]);
  }

  if (sweepIdx !== -1) {
    picked.add(sweepDate);
  }

  if (setup.entryDateIst && byDate.has(setup.entryDateIst)) {
    picked.add(setup.entryDateIst);
  }

  if (picked.size === 0) {
    allDates.slice(-2).forEach((d) => picked.add(d));
  }

  const selectedDates = Array.from(picked).sort();
  const filtered: HistoricalCandle[] = [];
  for (const d of selectedDates) {
    const dayBars = byDate.get(d);
    if (dayBars) {
      filtered.push(...dayBars);
    }
  }

  return { dates: selectedDates, candles: filtered };
}

/**
 * Find the PDH/PDL candle on `setup.referenceDateIst` whose extreme established the swept reference level.
 */
export function findReferenceExtremeBar(
  candles: HistoricalCandle[],
  setup: HistoricalSweepSetup,
): HistoricalCandle | null {
  if (setup.referenceMode !== 'PDH_PDL' || !setup.referenceDateIst) {
    return null;
  }
  const refBars = candles.filter((c) => c.timestampIST.startsWith(setup.referenceDateIst!));
  if (refBars.length === 0) {
    return null;
  }
  const isBuy = setup.side === 'BUY';
  let extremeBar = refBars[0];
  for (const b of refBars) {
    if (isBuy ? b.low < extremeBar.low : b.high > extremeBar.high) {
      extremeBar = b;
    }
  }
  return extremeBar;
}

/**
 * Build detailed markers for a single trade setup (PDL/PDH, Sweep, OB, Impulse, Entry, SL Hit).
 */
export function buildSweepChartMarkers(
  candles: HistoricalCandle[],
  setup: HistoricalSweepSetup,
): any[] {
  const markers: any[] = [];
  const isBuy = setup.side === 'BUY';

  const extremeBar = findReferenceExtremeBar(candles, setup);
  if (extremeBar) {
    markers.push({
      time: extremeBar.epoch as any,
      position: isBuy ? 'belowBar' : 'aboveBar',
      color: '#F59E0B',
      shape: 'circle',
      text: `${isBuy ? 'PDL' : 'PDH'} ${setup.referenceLevel.toFixed(2)}`,
    });
  }

  markers.push({
    time: setup.sweepCandle.epoch as any,
    position: isBuy ? 'belowBar' : 'aboveBar',
    color: '#FB923C',
    shape: isBuy ? 'arrowUp' : 'arrowDown',
    text: 'SWEEP',
  });

  if (setup.orderBlockCandle) {
    const obVal = isBuy ? setup.orderBlockCandle.high : setup.orderBlockCandle.low;
    markers.push({
      time: setup.orderBlockCandle.epoch as any,
      position: isBuy ? 'aboveBar' : 'belowBar',
      color: '#A78BFA',
      shape: 'square',
      text: `OB ${isBuy ? 'H' : 'L'} ${obVal.toFixed(2)}`,
    });
  }

  if (setup.impulseCandle) {
    markers.push({
      time: setup.impulseCandle.epoch as any,
      position: isBuy ? 'aboveBar' : 'belowBar',
      color: '#38BDF8',
      shape: isBuy ? 'arrowUp' : 'arrowDown',
      text: 'IMPULSE',
    });
  }

  if (setup.entryCandle && setup.entryPrice !== null) {
    markers.push({
      time: setup.entryCandle.epoch as any,
      position: isBuy ? 'belowBar' : 'aboveBar',
      color: '#00D2C4',
      shape: isBuy ? 'arrowUp' : 'arrowDown',
      text: `ENTRY ${setup.entryPrice.toFixed(2)}`,
    });
  }

  if (setup.exitReason === 'STOP_LOSS' && setup.exitCandle && setup.exitPrice !== null) {
    markers.push({
      time: setup.exitCandle.epoch as any,
      position: isBuy ? 'belowBar' : 'aboveBar',
      color: '#F43F5E',
      shape: isBuy ? 'arrowDown' : 'arrowUp',
      text: `SL HIT ${setup.exitPrice.toFixed(2)}`,
    });
  } else if (setup.exitReason === 'EOD_CLOSE' && setup.exitCandle && setup.exitPrice !== null) {
    const pnl = setup.pnlPts ?? 0;
    markers.push({
      time: setup.exitCandle.epoch as any,
      position: isBuy ? 'aboveBar' : 'belowBar',
      color: pnl >= 0 ? '#10B981' : '#F43F5E',
      shape: isBuy ? 'arrowDown' : 'arrowUp',
      text: `EOD ${setup.exitPrice.toFixed(2)}`,
    });
  }

  return markers.sort((a, b) => Number(a.time) - Number(b.time));
}

/**
 * Build concise entry & exit markers across all liquidity sweep setups on the full instrument chart.
 */
export function buildAllSetupsMarkers(
  candles: HistoricalCandle[],
  setups: HistoricalSweepSetup[],
): any[] {
  if (candles.length === 0 || setups.length === 0) return [];
  const minEpoch = candles[0].epoch;
  const maxEpoch = candles[candles.length - 1].epoch;
  const markers: any[] = [];

  setups.forEach((setup, idx) => {
    const tag = `#${idx + 1}`;
    const isBuy = setup.side === 'BUY';

    if (setup.entryCandle && setup.entryPrice !== null) {
      if (setup.entryCandle.epoch >= minEpoch && setup.entryCandle.epoch <= maxEpoch) {
        markers.push({
          time: setup.entryCandle.epoch as any,
          position: isBuy ? 'belowBar' : 'aboveBar',
          color: isBuy ? '#00D2C4' : '#F59E0B',
          shape: isBuy ? 'arrowUp' : 'arrowDown',
          text: `${tag} ${setup.side} ${setup.entryPrice.toFixed(0)}`,
        });
      }

      if (setup.exitCandle && setup.exitPrice !== null && setup.exitCandle.epoch >= minEpoch && setup.exitCandle.epoch <= maxEpoch) {
        const pnl = setup.pnlPts ?? 0;
        const exitTag = setup.exitReason === 'STOP_LOSS' ? 'SL' : 'EOD';
        markers.push({
          time: setup.exitCandle.epoch as any,
          position: isBuy ? 'aboveBar' : 'belowBar',
          color: pnl >= 0 ? '#10B981' : '#F43F5E',
          shape: setup.exitReason === 'STOP_LOSS' ? 'circle' : isBuy ? 'arrowDown' : 'arrowUp',
          text: `${tag} ${exitTag} ${pnl >= 0 ? '+' : ''}${pnl.toFixed(0)}`,
        });
      }
      return;
    }

    if (setup.sweepCandle.epoch >= minEpoch && setup.sweepCandle.epoch <= maxEpoch) {
      markers.push({
        time: setup.sweepCandle.epoch as any,
        position: isBuy ? 'belowBar' : 'aboveBar',
        color: setup.status === 'NO_RETEST' ? '#A78BFA' : '#94A3B8',
        shape: 'square',
        text: `${tag} ${setup.status === 'NO_RETEST' ? 'NO RETEST' : 'EXP'}`,
      });
    }
  });

  return markers.sort((a, b) => Number(a.time) - Number(b.time));
}

@Component({
  selector: 'app-sweep-trade-chart',
  standalone: true,
  imports: [CommonModule, MatButtonModule, MatTooltipModule],
  template: `
    <div
      class="chart-modal-backdrop"
      [class.fullscreen-backdrop]="isFullscreen()"
      (click)="onBackdropClick($event)"
    >
      <div
        class="chart-modal-dialog"
        [class.fullscreen]="isFullscreen()"
        (click)="$event.stopPropagation()"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="headerSymbol() + ' Liquidity Sweep Chart'"
      >
        <!-- Header -->
        <div class="viewer-header">
          <div class="header-left">
            <div class="symbol-badge">
              <span class="symbol-name">{{ headerSymbol() }}</span>
              <span
                class="side-pill"
                *ngIf="!isAllMode() && activeSetup() as s"
                [class.buy]="s.side === 'BUY'"
                [class.sell]="s.side === 'SELL'"
              >
                {{ s.side }}
              </span>
              <span class="timeframe-tag">
                {{
                  isAllMode()
                    ? '5m · All Suggestions (' + (loadedRangeLabel() || '--') + ')'
                    : '5m · ' + (loadedRangeLabel() || '2 Days')
                }}
              </span>
              <span class="bars-count-pill" *ngIf="loadedCandleCount() > 0">{{ loadedCandleCount() | number }} bars</span>
            </div>

            <!-- Single Trade Metrics -->
            <div *ngIf="!isAllMode() && activeSetup() as s" class="trade-metrics-row">
              <span class="metric-chip ref-chip mono-val">
                {{ s.referenceMode === 'PDH_PDL' ? (s.side === 'BUY' ? 'PDL' : 'PDH') : 'Level' }}:
                {{ s.referenceLevel | number : '1.2-2' }}
              </span>
              <span class="metric-chip entry-chip mono-val" *ngIf="s.entryPrice !== null">
                Entry (OB {{ s.side === 'BUY' ? 'H' : 'L' }}): {{ s.entryPrice | number : '1.2-2' }}
              </span>
              <span class="metric-chip sl-chip mono-val" *ngIf="s.stopLossPrice !== null">
                SL: {{ s.stopLossPrice | number : '1.2-2' }}
              </span>
              <span
                class="metric-chip pnl-chip mono-val"
                *ngIf="s.pnlPts !== null"
                [class.profit]="s.pnlPts > 0"
                [class.loss]="s.pnlPts < 0"
              >
                {{ s.exitReason === 'STOP_LOSS' ? 'SL Hit' : 'EOD P&L' }}:
                {{ s.pnlPts > 0 ? '+' : '' }}{{ s.pnlPts | number : '1.2-2' }} pts
              </span>
            </div>

            <!-- All Suggestions Aggregate + Focused Setup Metrics -->
            <div *ngIf="isAllMode()" class="trade-metrics-row">
              <span class="metric-chip mono-val">
                Setups: {{ sortedSetups().length }} ({{ aggregateStats().filled }} filled · {{ aggregateStats().slHits }} SL · {{ aggregateStats().eodExits }} EOD)
              </span>
              <span
                class="metric-chip pnl-chip mono-val"
                [class.profit]="aggregateStats().totalPnl > 0"
                [class.loss]="aggregateStats().totalPnl < 0"
              >
                Total P&amp;L: {{ aggregateStats().totalPnl > 0 ? '+' : '' }}{{ aggregateStats().totalPnl | number : '1.2-2' }} pts
              </span>
              <span class="metric-chip entry-chip mono-val" *ngIf="activeSetup() as fs">
                #{{ focusedSetupIndex() + 1 }} · {{ fs.dateIst }} {{ fs.side }}
                <ng-container *ngIf="fs.entryPrice !== null"> @ {{ fs.entryPrice | number : '1.2-2' }}</ng-container>
                <ng-container *ngIf="fs.pnlPts !== null">
                  ({{ fs.pnlPts > 0 ? '+' : '' }}{{ fs.pnlPts | number : '1.2-2' }})
                </ng-container>
              </span>
            </div>
          </div>

          <div class="header-actions">
            <!-- Mode Switch -->
            <div class="mode-switch-group" *ngIf="sortedSetups().length > 0">
              <button
                *ngIf="activeSetup()"
                type="button"
                class="mode-btn"
                [class.active]="!isAllMode()"
                (click)="switchMode('single')"
                matTooltip="View detailed trade chart for this setup"
              >
                <span>This Trade</span>
              </button>
              <button
                type="button"
                class="mode-btn"
                [class.active]="isAllMode()"
                (click)="switchMode('all')"
                matTooltip="View entire instrument chart with all suggested entries & exits"
              >
                <span>All Suggestions ({{ sortedSetups().length }})</span>
              </button>
            </div>

            <div class="nav-switch-group" *ngIf="sortedSetups().length > 1">
              <button
                mat-stroked-button
                class="hdr-btn nav-btn"
                (click)="stepFocusedSetup(-1)"
                matTooltip="Previous trade (Left arrow)"
                aria-label="Previous trade"
              >
                <span class="material-symbols-rounded">chevron_left</span>
              </button>
              <span class="nav-counter mono-val">{{ focusedSetupIndex() + 1 }} / {{ sortedSetups().length }}</span>
              <button
                mat-stroked-button
                class="hdr-btn nav-btn"
                (click)="stepFocusedSetup(1)"
                matTooltip="Next trade (Right arrow)"
                aria-label="Next trade"
              >
                <span class="material-symbols-rounded">chevron_right</span>
              </button>
            </div>

            <button
              *ngIf="isAllMode() && sortedSetups().length > 0"
              mat-stroked-button
              class="hdr-btn"
              (click)="focusActiveSetup()"
              matTooltip="Zoom into focused suggestion"
            >
              <span class="material-symbols-rounded">center_focus_strong</span>
              <span>Focus</span>
            </button>

            <button
              type="button"
              class="mode-btn auto-btn"
              [class.active]="isAutoScale()"
              (click)="toggleAutoScale()"
              matTooltip="Toggle auto-fit price scale (unlock to drag/scroll price freely; double-click axis to reset)"
            >
              <span>Auto</span>
            </button>

            <button
              mat-stroked-button
              class="hdr-btn"
              (click)="resetZoom()"
              [matTooltip]="isAllMode() ? 'Fit entire instrument history into view' : 'Fit loaded trade candles into view'"
            >
              <span class="material-symbols-rounded">fit_screen</span>
              <span>{{ isAllMode() ? 'Fit All' : 'Fit' }}</span>
            </button>
            <button
              mat-stroked-button
              class="hdr-btn"
              (click)="toggleFullscreen()"
              [matTooltip]="isFullscreen() ? 'Exit fullscreen' : 'Fullscreen chart'"
            >
              <span class="material-symbols-rounded">{{ isFullscreen() ? 'fullscreen_exit' : 'fullscreen' }}</span>
            </button>
            <button
              mat-stroked-button
              class="hdr-btn close-btn"
              (click)="closed.emit()"
              matTooltip="Close chart (Esc)"
            >
              <span class="material-symbols-rounded">close</span>
            </button>
          </div>
        </div>

        <!-- Legend Bar -->
        <div class="legend-strip" *ngIf="activeSetup() as s">
          <div class="legend-items" *ngIf="!isAllMode()">
            <span class="legend-item"><span class="swatch pdl"></span> {{ s.referenceMode === 'PDH_PDL' ? (s.side === 'BUY' ? 'Swept PDL' : 'Swept PDH') : 'Custom Level' }}</span>
            <span class="legend-item"><span class="swatch sweep"></span> Sweep ({{ s.sweepCandle.timeIst.slice(11, 16) }})</span>
            <span class="legend-item" *ngIf="s.orderBlockCandle as ob"><span class="swatch ob"></span> OB Zone ({{ ob.timeIst.slice(11, 16) }} · {{ ob.low | number : '1.2-2' }}–{{ ob.high | number : '1.2-2' }})</span>
            <span class="legend-item" *ngIf="s.impulseCandle as imp"><span class="swatch impulse"></span> Impulse ({{ imp.timeIst.slice(11, 16) }})</span>
            <span class="legend-item" *ngIf="s.entryCandle as ec"><span class="swatch entry"></span> Entry Retest ({{ ec.timeIst.slice(0, 16) }})</span>
            <span class="legend-item" *ngIf="s.stopLossPrice !== null"><span class="swatch sl"></span> Stop Loss ({{ s.stopLossPrice | number : '1.2-2' }})</span>
          </div>
          <div class="legend-items" *ngIf="isAllMode()">
            <span class="legend-item"><span class="swatch entry"></span> BUY Entry</span>
            <span class="legend-item"><span class="swatch pdl"></span> SELL Entry</span>
            <span class="legend-item"><span class="swatch win"></span> EOD Profit Exit</span>
            <span class="legend-item"><span class="swatch sl"></span> SL / Loss Exit</span>
            <span class="legend-item"><span class="swatch ob"></span> No Retest / Expired</span>
          </div>
          <div class="ohlc-hover mono-val" *ngIf="hoveredBar() as hb">
            <span>{{ hb.timeIst }}</span>
            <span>O {{ hb.open | number : '1.2-2' }}</span>
            <span>H {{ hb.high | number : '1.2-2' }}</span>
            <span>L {{ hb.low | number : '1.2-2' }}</span>
            <span>C {{ hb.close | number : '1.2-2' }}</span>
          </div>
        </div>

        <!-- Body -->
        <div class="chart-body">
          <div *ngIf="isLoading()" class="chart-overlay">
            <span>Loading {{ isAllMode() ? 'full instrument' : 'trade' }} 5m candles from Firestore...</span>
          </div>
          <div *ngIf="errorMessage() as err" class="chart-overlay error">
            <span>{{ err }}</span>
          </div>
          <div #chartContainer class="chart-canvas"></div>
        </div>
      </div>
    </div>
  `,
  styles: [
    `
      .chart-modal-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(2, 6, 23, 0.78);
        backdrop-filter: blur(4px);
        z-index: 1100;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
      }

      .chart-modal-backdrop.fullscreen-backdrop {
        padding: 0;
      }

      .chart-modal-dialog {
        width: 100%;
        max-width: 1240px;
        height: min(780px, 90vh);
        background: #0b0f19;
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 14px;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
      }

      .chart-modal-dialog.fullscreen {
        max-width: none;
        width: 100vw;
        height: 100vh;
        height: 100dvh;
        border-radius: 0;
        border: none;
      }

      .viewer-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 12px 16px;
        background: #111827;
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
        flex-wrap: wrap;
      }

      .header-left {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }

      .symbol-badge {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }

      .symbol-name {
        font-weight: 700;
        font-size: 1rem;
        color: #f8fafc;
      }

      .side-pill {
        padding: 2px 8px;
        border-radius: 999px;
        font-size: 0.72rem;
        font-weight: 700;
      }

      .side-pill.buy {
        background: rgba(16, 185, 129, 0.16);
        color: #10b981;
      }

      .side-pill.sell {
        background: rgba(244, 63, 94, 0.16);
        color: #f43f5e;
      }

      .timeframe-tag,
      .bars-count-pill {
        font-size: 0.75rem;
        color: #94a3b8;
        background: rgba(148, 163, 184, 0.12);
        padding: 2px 8px;
        border-radius: 999px;
      }

      .trade-metrics-row {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }

      .metric-chip {
        font-size: 0.76rem;
        padding: 2px 8px;
        border-radius: 6px;
        background: rgba(255, 255, 255, 0.06);
        color: #e2e8f0;
      }

      .ref-chip {
        color: #f59e0b;
      }

      .entry-chip {
        color: #00d2c4;
      }

      .sl-chip {
        color: #f43f5e;
      }

      .pnl-chip.profit {
        color: #10b981;
        background: rgba(16, 185, 129, 0.14);
      }

      .pnl-chip.loss {
        color: #f43f5e;
        background: rgba(244, 63, 94, 0.14);
      }

      .header-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }

      .mode-switch-group {
        display: inline-flex;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 8px;
        overflow: hidden;
      }

      .mode-btn {
        background: transparent;
        border: none;
        color: #94a3b8;
        font-size: 0.76rem;
        font-weight: 600;
        padding: 6px 10px;
        cursor: pointer;
      }

      .mode-btn.active {
        background: rgba(0, 210, 196, 0.16);
        color: #00d2c4;
      }

      .hdr-btn {
        height: 34px;
        min-width: 34px !important;
        padding: 0 10px !important;
        border-color: rgba(255, 255, 255, 0.14) !important;
        color: #e2e8f0 !important;
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }

      .hdr-btn.nav-btn {
        padding: 0 6px !important;
      }

      .nav-switch-group {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }

      .nav-counter {
        font-size: 0.75rem;
        color: #cbd5e1;
        padding: 0 4px;
        white-space: nowrap;
      }

      .auto-btn {
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 8px;
        height: 34px;
        padding: 0 10px;
      }

      .legend-strip {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 8px 16px;
        background: #0f1624;
        border-bottom: 1px solid rgba(255, 255, 255, 0.06);
        flex-wrap: wrap;
        font-size: 0.75rem;
        color: #cbd5e1;
      }

      .legend-items {
        display: flex;
        align-items: center;
        gap: 14px;
        flex-wrap: wrap;
      }

      .legend-item {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }

      .swatch {
        width: 10px;
        height: 10px;
        border-radius: 3px;
        display: inline-block;
      }

      .swatch.pdl {
        background: #f59e0b;
      }

      .swatch.sweep {
        background: #fb923c;
      }

      .swatch.ob {
        background: rgba(167, 139, 250, 0.3);
        border: 1.5px solid #a78bfa;
      }

      .swatch.impulse {
        background: #38bdf8;
      }

      .swatch.entry {
        background: #00d2c4;
      }

      .swatch.sl {
        background: #f43f5e;
      }

      .swatch.win {
        background: #10b981;
      }

      .ohlc-hover {
        display: flex;
        gap: 10px;
        color: #94a3b8;
      }

      .chart-body {
        position: relative;
        flex: 1;
        min-height: 0;
      }

      .chart-canvas {
        width: 100%;
        height: 100%;
      }

      .chart-overlay {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #94a3b8;
        font-size: 0.9rem;
        background: rgba(11, 15, 25, 0.85);
        z-index: 2;
      }

      .chart-overlay.error {
        color: #f43f5e;
      }

      .mono-val {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      }

      @media (max-width: 768px) {
        .viewer-header {
          padding: 8px 12px;
          gap: 8px;
        }

        .legend-strip {
          padding: 6px 12px;
          gap: 8px;
        }

        .hdr-btn,
        .auto-btn,
        .mode-btn {
          min-height: 36px;
        }
      }
    `,
  ],
})
export class SweepTradeChartComponent implements OnChanges, OnDestroy {
  private readonly historicalDataService = inject(HistoricalDataService);

  @Input() setup: HistoricalSweepSetup | null = null;
  @Input() setups: HistoricalSweepSetup[] = [];
  @Input() mode: 'single' | 'all' = 'single';
  @Input() backtestResult: HistoricalSweepBacktestResponse | null = null;
  @Output() closed = new EventEmitter<void>();

  @ViewChild('chartContainer', { static: false }) chartContainerRef?: ElementRef<HTMLDivElement>;

  readonly activeMode = signal<'single' | 'all'>('single');
  readonly selectedSetupSignal = signal<HistoricalSweepSetup | null>(null);
  readonly allSetupsSignal = signal<HistoricalSweepSetup[]>([]);
  readonly backtestSignal = signal<HistoricalSweepBacktestResponse | null>(null);
  readonly focusedSetupIndex = signal<number>(0);

  readonly isLoading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly loadedCandleCount = signal<number>(0);
  readonly loadedRangeLabel = signal<string>('');
  readonly isFullscreen = signal<boolean>(true);
  readonly isAutoScale = signal<boolean>(true);
  readonly hoveredBar = signal<{
    timeIst: string;
    open: number;
    high: number;
    low: number;
    close: number;
  } | null>(null);

  readonly isAllMode = computed(() => this.activeMode() === 'all');

  readonly sortedSetups = computed(() => {
    const list = this.allSetupsSignal();
    if (list.length > 0) {
      return [...list].sort((a, b) => a.sweepCandle.epoch - b.sweepCandle.epoch);
    }
    const single = this.selectedSetupSignal();
    return single ? [single] : [];
  });

  readonly activeSetup = computed<HistoricalSweepSetup | null>(() => {
    if (this.isAllMode()) {
      const sorted = this.sortedSetups();
      if (sorted.length === 0) return null;
      const idx = Math.min(Math.max(0, this.focusedSetupIndex()), sorted.length - 1);
      return sorted[idx];
    }
    return this.selectedSetupSignal() || this.sortedSetups()[0] || null;
  });

  readonly headerSymbol = computed(
    () => this.backtestSignal()?.symbol || this.activeSetup()?.symbol || 'NIFTY 50',
  );

  readonly aggregateStats = computed(() => {
    const list = this.sortedSetups();
    let filled = 0;
    let slHits = 0;
    let eodExits = 0;
    let totalPnl = 0;
    for (const s of list) {
      if (s.status === 'STOP_LOSS_HIT') {
        filled += 1;
        slHits += 1;
        totalPnl += s.pnlPts ?? 0;
      } else if (s.status === 'EOD_EXIT') {
        filled += 1;
        eodExits += 1;
        totalPnl += s.pnlPts ?? 0;
      }
    }
    return {
      filled,
      slHits,
      eodExits,
      totalPnl: Math.round(totalPnl * 100) / 100,
    };
  });

  private chart: IChartApi | null = null;
  private candlestickSeries: ISeriesApi<'Candlestick'> | null = null;
  private obPrimitive: OrderBlockRectanglePrimitive | null = null;
  private refRayPrimitive: ReferenceRayPrimitive | null = null;
  private loadedCandles: HistoricalCandle[] = [];
  private resizeObserver: ResizeObserver | null = null;
  private detachInteractionListeners: (() => void) | null = null;
  private activeLoadSub: Subscription | null = null;

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closed.emit();
  }

  @HostListener('document:keydown.arrowleft', ['$event'])
  onArrowLeft(event: Event): void {
    if (this.isEditableTarget(event.target) || this.sortedSetups().length <= 1) return;
    event.preventDefault();
    this.stepFocusedSetup(-1);
  }

  @HostListener('document:keydown.arrowright', ['$event'])
  onArrowRight(event: Event): void {
    if (this.isEditableTarget(event.target) || this.sortedSetups().length <= 1) return;
    event.preventDefault();
    this.stepFocusedSetup(1);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['setup']) {
      this.selectedSetupSignal.set(this.setup);
    }
    if (changes['setups']) {
      this.allSetupsSignal.set(this.setups || []);
    }
    if (changes['backtestResult']) {
      this.backtestSignal.set(this.backtestResult || null);
    }
    if (changes['mode']) {
      this.activeMode.set(this.mode || 'single');
    }

    if (changes['setup'] || changes['setups'] || changes['mode'] || changes['backtestResult']) {
      const sorted = this.sortedSetups();
      if (this.setup && sorted.length > 0) {
        const matchIdx = sorted.findIndex((s) => s.id === this.setup!.id);
        this.focusedSetupIndex.set(matchIdx >= 0 ? matchIdx : 0);
      } else {
        this.focusedSetupIndex.set(0);
      }
      this.loadAndRenderChart();
    }
  }

  ngOnDestroy(): void {
    this.activeLoadSub?.unsubscribe();
    this.activeLoadSub = null;
    this.cleanupChart();
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closed.emit();
    }
  }

  switchMode(targetMode: 'single' | 'all'): void {
    if (this.activeMode() === targetMode) return;
    if (targetMode === 'single') {
      const focused = this.activeSetup();
      if (focused) {
        this.selectedSetupSignal.set(focused);
      }
    }
    this.activeMode.set(targetMode);
    this.loadAndRenderChart();
  }

  stepFocusedSetup(delta: number): void {
    const sorted = this.sortedSetups();
    if (sorted.length === 0) return;
    const next = (this.focusedSetupIndex() + delta + sorted.length) % sorted.length;
    this.focusedSetupIndex.set(next);
    const focused = sorted[next];
    if (this.isAllMode()) {
      this.renderSetupOverlays(focused);
      this.zoomToSetup(focused);
    } else {
      this.selectedSetupSignal.set(focused);
      this.loadAndRenderChart();
    }
  }

  focusActiveSetup(): void {
    const focused = this.activeSetup();
    if (focused) {
      this.zoomToSetup(focused);
    }
  }

  toggleAutoScale(): void {
    if (!this.chart) return;
    const next = !this.isAutoScale();
    this.chart.priceScale('right').applyOptions({ autoScale: next });
    this.isAutoScale.set(next);
  }

  toggleFullscreen(): void {
    this.isFullscreen.update((v) => !v);
    setTimeout(() => this.resizeChartToContainer(), 50);
  }

  resetZoom(): void {
    if (!this.chart) return;
    this.chart.priceScale('right').applyOptions({ autoScale: true });
    this.isAutoScale.set(true);
    this.chart.timeScale().fitContent();
  }

  private loadAndRenderChart(): void {
    this.activeLoadSub?.unsubscribe();
    this.activeLoadSub = null;
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.loadedCandleCount.set(0);
    this.loadedRangeLabel.set('');

    if (this.isAllMode()) {
      this.loadAllSuggestionsChart();
      return;
    }

    const setup = this.activeSetup();
    if (!setup) {
      this.isLoading.set(false);
      this.errorMessage.set('No trade setup selected.');
      return;
    }

    const startAnchor = setup.referenceDateIst || setup.dateIst;
    const endAnchor = setup.entryDateIst || setup.dateIst;
    const fromEpoch = istDateBoundaryEpoch(startAnchor, false) - 5 * 86400;
    const toEpoch = istDateBoundaryEpoch(endAnchor, true) + 5 * 86400;

    const obs$ =
      setup.index === 'BANKNIFTY'
        ? this.historicalDataService.getBankNiftyCandles({ fromEpoch, toEpoch, limit: 1500 })
        : this.historicalDataService.getCandles({ fromEpoch, toEpoch, limit: 1500 });

    this.activeLoadSub = obs$.subscribe({
      next: (res) => {
        this.isLoading.set(false);
        const allCandles = res?.candles || [];
        const sliced = selectTradeCandles(allCandles, setup);
        if (sliced.candles.length === 0) {
          this.errorMessage.set(`No 5m candles found in Firestore for ${setup.dateIst}.`);
          return;
        }
        this.loadedCandleCount.set(sliced.candles.length);
        this.loadedRangeLabel.set(
          sliced.dates.length > 1
            ? `${sliced.dates[0]} to ${sliced.dates[sliced.dates.length - 1]} (${sliced.dates.length}d)`
            : sliced.dates[0],
        );
        this.buildChart(sliced.candles, [setup], setup);
      },
      error: () => {
        this.isLoading.set(false);
        this.errorMessage.set(`Failed to load ${setup.symbol} 5m candles from Firestore.`);
      },
    });
  }

  private loadAllSuggestionsChart(): void {
    const sorted = this.sortedSetups();
    const bt = this.backtestSignal();
    if (sorted.length === 0) {
      this.isLoading.set(false);
      this.errorMessage.set('No liquidity sweep suggestions to plot.');
      return;
    }

    const indexKey = bt?.index || sorted[0].index;
    const symbol = bt?.symbol || sorted[0].symbol;

    let queryParams: { fromMonth?: string; toMonth?: string; fromEpoch?: number; toEpoch?: number; limit?: number };
    let rangeLabel = '';

    if (bt?.fromDate || bt?.toDate) {
      const earliestDate = sorted.reduce(
        (min, s) => {
          const d = s.referenceDateIst || s.dateIst;
          return d < min ? d : min;
        },
        bt.fromDate || sorted[0].dateIst,
      );
      const latestDate = sorted.reduce(
        (max, s) => {
          const d = s.entryDateIst || s.dateIst;
          return d > max ? d : max;
        },
        bt.toDate || sorted[sorted.length - 1].dateIst,
      );
      queryParams = {
        fromEpoch: istDateBoundaryEpoch(earliestDate, false) - 2 * 86400,
        toEpoch: istDateBoundaryEpoch(latestDate, true) + 2 * 86400,
        limit: 20000,
      };
      rangeLabel = `${earliestDate} → ${latestDate}`;
    } else {
      const months = bt?.monthsRead && bt.monthsRead.length > 0
        ? bt.monthsRead
        : [sorted[0].dateIst.slice(0, 7), sorted[sorted.length - 1].dateIst.slice(0, 7)];
      const fromMonth = months[0];
      const toMonth = months[months.length - 1];
      queryParams = { fromMonth, toMonth, limit: 20000 };
      rangeLabel = fromMonth === toMonth ? fromMonth : `${fromMonth} → ${toMonth}`;
    }

    const obs$ =
      indexKey === 'BANKNIFTY'
        ? this.historicalDataService.getBankNiftyCandles(queryParams)
        : this.historicalDataService.getCandles(queryParams);

    this.activeLoadSub = obs$.subscribe({
      next: (res) => {
        this.isLoading.set(false);
        const candles = [...(res?.candles || [])].sort((a, b) => a.epoch - b.epoch);
        if (candles.length === 0) {
          this.errorMessage.set(`No ${symbol} 5m candles found in Firestore for ${rangeLabel}.`);
          return;
        }
        this.loadedCandleCount.set(candles.length);
        this.loadedRangeLabel.set(rangeLabel);
        this.buildChart(candles, sorted, this.activeSetup());
      },
      error: () => {
        this.isLoading.set(false);
        this.errorMessage.set(`Failed to load ${symbol} 5m candles from Firestore.`);
      },
    });
  }

  private buildChart(
    candles: HistoricalCandle[],
    setupsToMark: HistoricalSweepSetup[],
    focusedSetup: HistoricalSweepSetup | null,
  ): void {
    this.cleanupChart();
    const container = this.chartContainerRef?.nativeElement;
    if (!container || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    try {
      const width = container.clientWidth || (this.isFullscreen() ? window.innerWidth : 960) || 960;
      const height = container.clientHeight || (this.isFullscreen() ? window.innerHeight : 520) || 520;

      const istDateTimeFmt = new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });

      this.chart = this.makeChart(container, {
        width,
        height,
        layout: {
          background: { color: '#0B0F19' },
          textColor: '#94A3B8',
          fontFamily: "'JetBrains Mono', 'Roboto Flex', sans-serif",
        },
        grid: {
          vertLines: { color: 'rgba(255, 255, 255, 0.04)' },
          horzLines: { color: 'rgba(255, 255, 255, 0.04)' },
        },
        localization: {
          timeFormatter: (time: number) => istDateTimeFmt.format(new Date(Number(time) * 1000)),
        },
        crosshair: {
          vertLine: { color: 'rgba(0, 210, 196, 0.45)', width: 1, style: LineStyle.Dashed },
          horzLine: { color: 'rgba(0, 210, 196, 0.45)', width: 1, style: LineStyle.Dashed },
        },
        timeScale: {
          timeVisible: true,
          secondsVisible: false,
          borderColor: 'rgba(255, 255, 255, 0.08)',
          tickMarkFormatter: (time: number) => istDateTimeFmt.format(new Date(Number(time) * 1000)),
        },
        rightPriceScale: {
          borderColor: 'rgba(255, 255, 255, 0.08)',
          autoScale: true,
        },
        handleScroll: {
          mouseWheel: true,
          pressedMouseMove: true,
          horzTouchDrag: true,
          vertTouchDrag: true,
        },
        handleScale: {
          mouseWheel: true,
          pinch: true,
          axisPressedMouseMove: {
            time: true,
            price: true,
          },
          axisDoubleClickReset: {
            time: true,
            price: true,
          },
        },
      });
      this.isAutoScale.set(true);

      this.candlestickSeries = this.chart.addSeries(CandlestickSeries, {
        upColor: '#10B981',
        downColor: '#F43F5E',
        borderUpColor: '#10B981',
        borderDownColor: '#F43F5E',
        wickUpColor: '#10B981',
        wickDownColor: '#F43F5E',
        priceLineVisible: false,
        lastValueVisible: true,
      });

      const barMap = new Map<number, HistoricalCandle>();
      candles.forEach((c) => barMap.set(c.epoch, c));
      this.loadedCandles = candles;

      this.candlestickSeries.setData(
        candles.map((c) => ({
          time: c.epoch as any,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        })),
      );

      this.obPrimitive = new OrderBlockRectanglePrimitive();
      this.refRayPrimitive = new ReferenceRayPrimitive();
      this.candlestickSeries.attachPrimitive(this.obPrimitive);
      this.candlestickSeries.attachPrimitive(this.refRayPrimitive);

      const markers = this.isAllMode()
        ? buildAllSetupsMarkers(candles, setupsToMark)
        : focusedSetup
          ? buildSweepChartMarkers(candles, focusedSetup)
          : [];
      if (markers.length > 0) {
        this.attachSeriesMarkers(this.candlestickSeries, markers);
      }

      this.renderSetupOverlays(focusedSetup);

      this.chart.subscribeCrosshairMove((param) => {
        if (!param?.time) {
          this.hoveredBar.set(null);
          return;
        }
        const bar = barMap.get(Number(param.time));
        if (bar) {
          this.hoveredBar.set({
            timeIst: `${bar.timestampIST.slice(0, 10)} ${bar.timestampIST.slice(11, 16)} IST`,
            open: bar.open,
            high: bar.high,
            low: bar.low,
            close: bar.close,
          });
        }
      });

      this.attachChartInteractionListeners(container);
      this.setupResizeObserver(container);
      this.chart.timeScale().fitContent();
    } catch {
      // Gracefully skip canvas rendering in non-canvas test environments (e.g. jsdom)
    }
  }

  private renderSetupOverlays(setup: HistoricalSweepSetup | null): void {
    if (!this.candlestickSeries) return;

    if (!setup) {
      this.obPrimitive?.setBox(null, this.loadedCandles);
      this.refRayPrimitive?.setRay(null, this.loadedCandles);
      return;
    }

    const refTitle =
      setup.referenceMode === 'PDH_PDL'
        ? `${setup.side === 'BUY' ? 'PDL' : 'PDH'} ${setup.referenceLevel.toFixed(2)}`
        : `LEVEL ${setup.referenceLevel.toFixed(2)}`;

    const extremeBar = findReferenceExtremeBar(this.loadedCandles, setup);
    const refStartEpoch = extremeBar
      ? extremeBar.epoch
      : setup.referenceMode === 'PDH_PDL' && this.loadedCandles.length > 0 && setup.referenceDateIst && setup.referenceDateIst < this.loadedCandles[0].timestampIST.slice(0, 10)
        ? this.loadedCandles[0].epoch
        : setup.sweepCandle.epoch;

    this.refRayPrimitive?.setRay(
      {
        startEpoch: refStartEpoch,
        price: setup.referenceLevel,
        color: '#F59E0B',
        label: refTitle,
        axisLabel: setup.referenceLevel.toFixed(2),
      },
      this.loadedCandles,
    );

    if (setup.orderBlockCandle) {
      this.obPrimitive?.setBox(
        {
          startEpoch: setup.orderBlockCandle.epoch,
          endEpoch: setup.entryCandle ? setup.entryCandle.epoch : null,
          high: setup.orderBlockCandle.high,
          low: setup.orderBlockCandle.low,
          side: setup.side,
        },
        this.loadedCandles,
      );
    } else {
      this.obPrimitive?.setBox(null, this.loadedCandles);
    }
  }

  private zoomToSetup(setup: HistoricalSweepSetup): void {
    if (!this.chart) return;
    const fromDate = setup.referenceDateIst || setup.dateIst;
    const toDate = setup.entryDateIst || setup.dateIst;
    const fromEpoch = Math.floor(Date.parse(`${fromDate}T09:15:00+05:30`) / 1000);
    const toEpoch = Math.floor(Date.parse(`${toDate}T15:30:00+05:30`) / 1000);
    try {
      this.chart.priceScale('right').applyOptions({ autoScale: true });
      this.isAutoScale.set(true);
      this.chart.timeScale().setVisibleRange({
        from: fromEpoch as any,
        to: toEpoch as any,
      });
    } catch {
      this.chart.timeScale().fitContent();
    }
  }

  private isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  private syncAutoScaleState(): void {
    if (!this.chart) return;
    this.isAutoScale.set(this.chart.priceScale('right').options().autoScale);
  }

  private refreshPrimitives(): void {
    this.obPrimitive?.refresh();
    this.refRayPrimitive?.refresh();
  }

  private panHorizontallyByPixels(pixelDelta: number): void {
    if (!this.chart || !this.chartContainerRef?.nativeElement) return;
    const container = this.chartContainerRef.nativeElement;
    const timeScale = this.chart.timeScale();
    const logicalRange = timeScale.getVisibleLogicalRange();
    if (!logicalRange || logicalRange.to <= logicalRange.from) return;

    const span = logicalRange.to - logicalRange.from;
    const plotWidth = Math.max(1, (container.clientWidth || 960) - this.chart.priceScale('right').width());
    const barsDelta = (pixelDelta * span) / plotWidth;

    timeScale.setVisibleLogicalRange({
      from: logicalRange.from + barsDelta,
      to: logicalRange.to + barsDelta,
    });
  }

  private panPriceVerticallyByPixels(pixelDelta: number): void {
    if (!this.chart || !this.chartContainerRef?.nativeElement) return;
    const priceScale = this.chart.priceScale('right');
    const priceRange = priceScale.getVisibleRange();
    if (!priceRange || priceRange.to <= priceRange.from) return;

    const rectHeight = this.chartContainerRef.nativeElement.clientHeight || 520;
    const paneHeight = Math.max(1, rectHeight - 28);
    const span = priceRange.to - priceRange.from;
    const priceDelta = (pixelDelta * span) / paneHeight;

    priceScale.setVisibleRange({
      from: priceRange.from + priceDelta,
      to: priceRange.to + priceDelta,
    });
    this.isAutoScale.set(false);
    this.refreshPrimitives();
  }

  private scalePriceAxisAroundCursor(deltaY: number, localY: number, rectHeight: number): void {
    if (!this.chart) return;
    const priceScale = this.chart.priceScale('right');
    const priceRange = priceScale.getVisibleRange();
    if (!priceRange || priceRange.to <= priceRange.from) return;

    const paneHeight = Math.max(1, rectHeight - 28);
    const relY = 1 - Math.max(0, Math.min(1, localY / paneHeight));
    const span = priceRange.to - priceRange.from;
    const clampedDelta = Math.max(-200, Math.min(200, deltaY));
    const zoomFactor = Math.exp(clampedDelta * 0.004);
    const newSpan = Math.max(0.5, span * zoomFactor);
    const anchor = priceRange.from + relY * span;

    priceScale.setVisibleRange({
      from: anchor - relY * newSpan,
      to: anchor + (1 - relY) * newSpan,
    });
    this.isAutoScale.set(false);
    this.refreshPrimitives();
  }

  private attachChartInteractionListeners(container: HTMLDivElement): void {
    this.detachChartInteractionListeners();

    const normalizeWheelDelta = (raw: number, deltaMode: number): number => {
      if (deltaMode === 2) return raw * 120;
      if (deltaMode === 1) return raw * 32;
      return raw;
    };

    const dragState = {
      active: false,
      startX: 0,
      startY: 0,
      lastY: 0,
      verticalUnlocked: false,
    };

    const isPointOverPriceAxis = (clientX: number, clientY: number): { over: boolean; localY: number; rectHeight: number } => {
      const rect = container.getBoundingClientRect();
      const priceScaleWidth = this.chart?.priceScale('right').width() ?? 0;
      const plotWidth = Math.max(1, rect.width - priceScaleWidth);
      const localX = clientX - rect.left;
      const localY = clientY - rect.top;
      return {
        over: priceScaleWidth > 0 && localX >= plotWidth && localY >= 0 && localY < rect.height - 28,
        localY,
        rectHeight: rect.height,
      };
    };

    const onWheelCapture = (event: WheelEvent): void => {
      if (!this.chart || !this.candlestickSeries) return;
      const deltaX = normalizeWheelDelta(event.deltaX, event.deltaMode);
      const deltaY = normalizeWheelDelta(event.deltaY, event.deltaMode);
      const axisHit = isPointOverPriceAxis(event.clientX, event.clientY);

      if (axisHit.over && deltaY !== 0) {
        if (event.cancelable) event.preventDefault();
        event.stopPropagation();
        this.scalePriceAxisAroundCursor(deltaY, axisHit.localY, axisHit.rectHeight);
        return;
      }

      if ((event.altKey || event.ctrlKey) && deltaY !== 0) {
        if (event.cancelable) event.preventDefault();
        event.stopPropagation();
        this.panPriceVerticallyByPixels(-deltaY);
        return;
      }

      if (event.shiftKey && deltaX === 0 && deltaY !== 0) {
        if (event.cancelable) event.preventDefault();
        event.stopPropagation();
        this.panHorizontallyByPixels(deltaY);
      }
    };

    const onMouseDown = (event: MouseEvent): void => {
      if (event.button !== 0 || !this.chart) return;
      if (isPointOverPriceAxis(event.clientX, event.clientY).over) return;
      dragState.active = true;
      dragState.startX = event.clientX;
      dragState.startY = event.clientY;
      dragState.lastY = event.clientY;
      dragState.verticalUnlocked = false;
    };

    const onMouseMove = (event: MouseEvent): void => {
      if (!dragState.active || !this.chart) return;
      if (dragState.verticalUnlocked) {
        const stepY = event.clientY - dragState.lastY;
        if (stepY !== 0) {
          this.panPriceVerticallyByPixels(stepY);
        }
        dragState.lastY = event.clientY;
        return;
      }

      if (this.isAutoScale()) {
        const dx = Math.abs(event.clientX - dragState.startX);
        const dy = Math.abs(event.clientY - dragState.startY);
        if (dy >= 10 && dy > dx * 1.35) {
          dragState.verticalUnlocked = true;
          this.panPriceVerticallyByPixels(event.clientY - dragState.lastY);
        }
      }
      dragState.lastY = event.clientY;
    };

    const onPointerSettle = (): void => {
      dragState.active = false;
      dragState.verticalUnlocked = false;
      setTimeout(() => this.syncAutoScaleState(), 0);
    };

    container.addEventListener('wheel', onWheelCapture, { capture: true, passive: false });
    container.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onPointerSettle);
    container.addEventListener('touchend', onPointerSettle, { passive: true });
    container.addEventListener('dblclick', onPointerSettle);

    this.detachInteractionListeners = () => {
      container.removeEventListener('wheel', onWheelCapture, { capture: true });
      container.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onPointerSettle);
      container.removeEventListener('touchend', onPointerSettle);
      container.removeEventListener('dblclick', onPointerSettle);
    };
  }

  private detachChartInteractionListeners(): void {
    if (this.detachInteractionListeners) {
      this.detachInteractionListeners();
      this.detachInteractionListeners = null;
    }
  }

  protected makeChart(container: HTMLElement, options: Parameters<typeof createChart>[1]): IChartApi {
    return createChart(container, options);
  }

  protected attachSeriesMarkers(series: ISeriesApi<'Candlestick'>, markers: any[]): void {
    createSeriesMarkers(series, markers);
  }

  private setupResizeObserver(container: HTMLElement): void {
    if (typeof ResizeObserver === 'undefined') return;
    this.resizeObserver?.disconnect();
    this.resizeObserver = new ResizeObserver(() => this.resizeChartToContainer());
    this.resizeObserver.observe(container);
  }

  private resizeChartToContainer(): void {
    const container = this.chartContainerRef?.nativeElement;
    if (!container || !this.chart) return;
    if (container.clientWidth > 0 && container.clientHeight > 0) {
      this.chart.applyOptions({ width: container.clientWidth, height: container.clientHeight });
    }
  }

  private cleanupChart(): void {
    this.detachChartInteractionListeners();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    if (this.candlestickSeries) {
      if (this.obPrimitive) {
        try {
          this.candlestickSeries.detachPrimitive(this.obPrimitive);
        } catch {
          // Ignore if series already disposed
        }
      }
      if (this.refRayPrimitive) {
        try {
          this.candlestickSeries.detachPrimitive(this.refRayPrimitive);
        } catch {
          // Ignore if series already disposed
        }
      }
    }
    this.obPrimitive = null;
    this.refRayPrimitive = null;
    this.loadedCandles = [];
    if (this.chart) {
      this.chart.remove();
      this.chart = null;
      this.candlestickSeries = null;
    }
  }
}
