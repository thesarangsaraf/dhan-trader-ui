import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LiquiditySweepService } from '../../core/api/liquidity-sweep.service';
import { UserAuthService } from '../../core/api/user-auth.service';
import { LiquiditySweepSide } from '../../core/models/liquidity-sweep.models';
import { SectionErrorComponent } from '../../shared/components/section-error/section-error.component';
import { IstDatePipe } from '../../shared/pipes/ist-date.pipe';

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
    IstDatePipe,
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
              <h1 class="page-title">Liquidity Sweep Monitor</h1>
              <p class="page-subtitle">
                Dhan webhook triggered &bull; Yahoo Finance 5m candle reversal checks &bull; Auto-deletes at 3:00 PM IST
              </p>
            </div>
          </div>

          <div class="header-actions">
            <!-- Cloud Scheduler Status Pill -->
            <div
              class="scheduler-pill"
              [class.active]="sweepService.schedulerStatus()?.exists"
              [matTooltip]="
                sweepService.schedulerStatus()?.exists
                  ? 'Temporary 5-min Cloud Scheduler active: ' + sweepService.schedulerStatus()?.schedule
                  : 'No temporary Cloud Scheduler running'
              "
            >
              <span class="dot"></span>
              <span>Scheduler: {{ schedulerLabel() }}</span>
            </div>

            <!-- Check Now (Admin) -->
            <button
              *ngIf="userAuthService.isAdmin()"
              mat-stroked-button
              class="action-btn check-btn"
              (click)="sweepService.checkNow(false)"
              [disabled]="sweepService.isChecking() || sweepService.activeWatches().length === 0"
              matTooltip="Evaluate active monitors now on fresh Yahoo 5m candles"
            >
              <span class="material-symbols-rounded" [class.spinning]="sweepService.isChecking()">play_arrow</span>
              <span>Check Now</span>
            </button>

            <!-- Stop All (Admin) -->
            <button
              *ngIf="userAuthService.isAdmin() && (sweepService.activeWatches().length > 0 || sweepService.schedulerStatus()?.exists)"
              mat-stroked-button
              class="action-btn stop-btn"
              (click)="sweepService.stopAll()"
              [disabled]="sweepService.isStoppingAll()"
              matTooltip="Cancel all active watches and delete temporary Cloud Scheduler job"
            >
              <span class="material-symbols-rounded">stop_circle</span>
              <span>Stop &amp; Delete</span>
            </button>

            <!-- Refresh -->
            <button
              mat-stroked-button
              class="action-btn refresh-btn"
              (click)="sweepService.loadStatus()"
              [disabled]="sweepService.isLoading()"
              matTooltip="Refresh Liquidity Sweep monitors"
            >
              <span class="material-symbols-rounded" [class.spinning]="sweepService.isLoading()">refresh</span>
              <span>Refresh</span>
            </button>
          </div>
        </header>

        <!-- Section Error -->
        <app-section-error
          *ngIf="sweepService.errorMessage() as errMsg"
          [message]="errMsg"
          (retry)="sweepService.loadStatus()"
        ></app-section-error>

        <!-- Active Monitors Section -->
        <section class="panel-card">
          <div class="panel-header">
            <div class="panel-title-wrap">
              <span class="material-symbols-rounded panel-icon active">radar</span>
              <h2>Active 5m Monitors</h2>
              <span class="count-badge">{{ sweepService.activeWatches().length }}</span>
            </div>
            <span class="cutoff-badge mono-val">Cutoff: 15:00 IST</span>
          </div>

          <div *ngIf="sweepService.activeWatches().length === 0" class="empty-state">
            <span class="material-symbols-rounded empty-icon">notifications_paused</span>
            <div class="empty-title">No active liquidity sweep monitors</div>
            <p class="empty-desc">
              Waiting for Dhan webhook invocation. Nothing is stored beforehand — monitoring and the 5-min Cloud Scheduler start automatically when Dhan calls your webhook before 3:00 PM IST.
            </p>
          </div>

          <div *ngIf="sweepService.activeWatches().length > 0" class="active-grid">
            <article *ngFor="let w of sweepService.activeWatches()" class="watch-card" [class.buy]="w.side === 'BUY'" [class.sell]="w.side === 'SELL'">
              <div class="watch-top">
                <div class="watch-id-group">
                  <span class="side-pill" [class.buy]="w.side === 'BUY'" [class.sell]="w.side === 'SELL'">
                    {{ w.side }}
                  </span>
                  <div>
                    <div class="watch-instrument">{{ w.displayName }} <span class="mono-val muted">({{ w.instrument }})</span></div>
                    <div class="watch-sub mono-val">{{ w.yahooSymbol }} &bull; Triggered {{ w.triggeredAtIst }}</div>
                  </div>
                </div>
                <button
                  *ngIf="userAuthService.isAdmin()"
                  class="icon-cancel-btn"
                  (click)="sweepService.cancelWatch(w.id)"
                  matTooltip="Cancel this monitor"
                >
                  <span class="material-symbols-rounded">close</span>
                </button>
              </div>

              <div class="watch-metrics">
                <div class="metric-item">
                  <span class="metric-label">Sweep Level</span>
                  <span class="metric-val mono-val">{{ w.sweptLevel ? (w.sweptLevel | number : '1.2-2') : '--' }}</span>
                </div>
                <div class="metric-item">
                  <span class="metric-label">Spot at Hit</span>
                  <span class="metric-val mono-val">{{ w.spotPriceAtTrigger ? (w.spotPriceAtTrigger | number : '1.2-2') : '--' }}</span>
                </div>
                <div class="metric-item">
                  <span class="metric-label">5m Checks</span>
                  <span class="metric-val mono-val">{{ w.checksCount }}</span>
                </div>
                <div class="metric-item">
                  <span class="metric-label">Side Source</span>
                  <span class="metric-val">{{ formatSideSource(w.sideSource) }}</span>
                </div>
              </div>

              <div class="candle-strip" *ngIf="w.lastEvaluatedCandle as c">
                <span class="candle-dot" [class.green]="c.isGreen" [class.red]="c.isRed"></span>
                <span class="candle-label">Last 5m ({{ c.timeIst }}):</span>
                <span class="mono-val candle-ohlc">
                  O {{ c.open | number : '1.2-2' }} &bull; H {{ c.high | number : '1.2-2' }} &bull; L {{ c.low | number : '1.2-2' }} &bull; C {{ c.close | number : '1.2-2' }}
                </span>
              </div>
            </article>
          </div>
        </section>

        <!-- Webhook Endpoints & Admin Simulator -->
        <section class="panel-card">
          <div class="panel-header clickable" (click)="showSetup.set(!showSetup())">
            <div class="panel-title-wrap">
              <span class="material-symbols-rounded panel-icon">webhook</span>
              <h2>Dhan Webhook Endpoints &amp; Simulator</h2>
            </div>
            <span class="material-symbols-rounded expand-icon">
              {{ showSetup() ? 'expand_less' : 'expand_more' }}
            </span>
          </div>

          <div *ngIf="showSetup()" class="setup-body">
            <div *ngIf="sweepService.webhookEndpoints() as endpoints" class="webhook-list">
              <div class="webhook-row primary">
                <div class="webhook-info">
                  <span class="webhook-title">Generic Dhan Webhook (Auto-parses payload &amp; Yahoo Day High/Low)</span>
                  <code class="webhook-url mono-val">POST {{ endpoints.generic }}</code>
                </div>
                <button mat-stroked-button class="copy-btn" (click)="copyUrl(endpoints.generic)">
                  <span class="material-symbols-rounded">content_copy</span>
                  <span>Copy</span>
                </button>
              </div>

              <div class="instrument-urls-grid">
                <div *ngFor="let item of endpoints.perInstrument" class="inst-url-card">
                  <div class="inst-name">{{ item.displayName }} <span class="mono-val muted">({{ item.instrument }})</span></div>
                  <div class="inst-actions">
                    <button mat-stroked-button class="copy-side-btn buy" (click)="copyUrl(item.buyUrl)">
                      <span class="material-symbols-rounded">content_copy</span>
                      <span>BUY URL</span>
                    </button>
                    <button mat-stroked-button class="copy-side-btn sell" (click)="copyUrl(item.sellUrl)">
                      <span class="material-symbols-rounded">content_copy</span>
                      <span>SELL URL</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Admin-only Webhook Simulation Form -->
            <div *ngIf="userAuthService.isAdmin()" class="simulator-box">
              <div class="sim-title">
                <span class="material-symbols-rounded">science</span>
                <span>Simulate Dhan Webhook (Admin Test)</span>
              </div>
              <div class="sim-controls">
                <select class="sim-select" [(ngModel)]="simInstrument">
                  <option *ngFor="let inst of sweepService.tradedInstruments()" [value]="inst.symbolName">
                    {{ inst.displayName }} ({{ inst.symbolName }})
                  </option>
                  <option *ngIf="sweepService.tradedInstruments().length === 0" value="NIFTY">Nifty 50 (NIFTY)</option>
                </select>

                <div class="sim-side-toggle">
                  <button
                    type="button"
                    class="side-btn buy"
                    [class.selected]="simSide() === 'BUY'"
                    (click)="simSide.set('BUY')"
                  >
                    BUY (Sweep Low)
                  </button>
                  <button
                    type="button"
                    class="side-btn sell"
                    [class.selected]="simSide() === 'SELL'"
                    (click)="simSide.set('SELL')"
                  >
                    SELL (Sweep High)
                  </button>
                </div>

                <input
                  type="number"
                  class="sim-input mono-val"
                  placeholder="Optional price level"
                  [(ngModel)]="simLevel"
                />

                <button
                  mat-flat-button
                  class="sim-submit-btn"
                  (click)="triggerSimulation()"
                  [disabled]="sweepService.isSimulating()"
                >
                  <span class="material-symbols-rounded">bolt</span>
                  <span>{{ sweepService.isSimulating() ? 'Simulating...' : 'Simulate Trigger' }}</span>
                </button>

                <button
                  mat-stroked-button
                  class="action-btn force-btn"
                  (click)="sweepService.checkNow(true)"
                  [disabled]="sweepService.isChecking() || sweepService.activeWatches().length === 0"
                  matTooltip="Run Yahoo 5m check bypassing 3:00 PM IST cutoff (for testing)"
                >
                  <span class="material-symbols-rounded">fast_forward</span>
                  <span>Force Check</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        <!-- Recommendation & Watch History -->
        <section class="panel-card">
          <div class="panel-header">
            <div class="panel-title-wrap">
              <span class="material-symbols-rounded panel-icon">history</span>
              <h2>Recommendation &amp; Watch History</h2>
              <span class="count-badge">{{ sweepService.historyWatches().length }}</span>
            </div>
          </div>

          <div *ngIf="sweepService.historyWatches().length === 0" class="empty-state compact">
            <p class="empty-desc">No completed or expired liquidity sweep watches yet.</p>
          </div>

          <!-- Desktop Table -->
          <div *ngIf="sweepService.historyWatches().length > 0" class="history-table-wrap">
            <table class="history-table">
              <thead>
                <tr>
                  <th>Instrument</th>
                  <th>Side</th>
                  <th>Status</th>
                  <th>Sweep Level</th>
                  <th>Triggered</th>
                  <th>Reversal Candle (5m)</th>
                  <th *ngIf="userAuthService.isAdmin()">Action</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let h of sweepService.historyWatches()">
                  <td>
                    <div class="td-inst">{{ h.displayName }}</div>
                    <div class="td-sub mono-val">{{ h.instrument }} &bull; {{ h.dateIst }}</div>
                  </td>
                  <td>
                    <span class="side-pill" [class.buy]="h.side === 'BUY'" [class.sell]="h.side === 'SELL'">
                      {{ h.side }}
                    </span>
                  </td>
                  <td>
                    <span class="status-pill" [ngClass]="statusClass(h.status)">
                      {{ formatStatus(h.status) }}
                    </span>
                  </td>
                  <td class="mono-val">{{ h.sweptLevel ? (h.sweptLevel | number : '1.2-2') : '--' }}</td>
                  <td class="mono-val">{{ h.triggeredAt | istDate : 'full' }}</td>
                  <td>
                    <span *ngIf="h.reversalCandle as rc" class="mono-val candle-inline" [class.green]="rc.isGreen" [class.red]="rc.isRed">
                      {{ rc.timeIst }} (O {{ rc.open | number : '1.2-2' }} &rarr; C {{ rc.close | number : '1.2-2' }})
                    </span>
                    <span *ngIf="!h.reversalCandle" class="muted">--</span>
                  </td>
                  <td *ngIf="userAuthService.isAdmin()">
                    <button class="icon-cancel-btn" (click)="sweepService.deleteWatch(h.id)" matTooltip="Delete entry">
                      <span class="material-symbols-rounded">delete</span>
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Mobile Responsive Cards -->
          <div *ngIf="sweepService.historyWatches().length > 0" class="history-mobile-list">
            <article *ngFor="let h of sweepService.historyWatches()" class="history-mobile-card">
              <div class="hm-top">
                <div class="hm-left">
                  <span class="side-pill" [class.buy]="h.side === 'BUY'" [class.sell]="h.side === 'SELL'">{{ h.side }}</span>
                  <span class="hm-inst">{{ h.displayName }}</span>
                </div>
                <span class="status-pill" [ngClass]="statusClass(h.status)">{{ formatStatus(h.status) }}</span>
              </div>
              <div class="hm-meta mono-val">
                <span>Level: {{ h.sweptLevel ? (h.sweptLevel | number : '1.2-2') : '--' }}</span>
                <span>{{ h.triggeredAt | istDate : 'full' }}</span>
              </div>
              <div *ngIf="h.reversalCandle as rc" class="hm-candle mono-val">
                Reversal {{ rc.timeIst }}: O {{ rc.open | number : '1.2-2' }} &rarr; C {{ rc.close | number : '1.2-2' }}
              </div>
              <div *ngIf="userAuthService.isAdmin()" class="hm-actions">
                <button mat-stroked-button class="hm-delete-btn" (click)="sweepService.deleteWatch(h.id)">
                  <span class="material-symbols-rounded">delete</span>
                  <span>Delete</span>
                </button>
              </div>
            </article>
          </div>
        </section>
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

      .header-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }

      .scheduler-pill {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 6px 12px;
        border-radius: 999px;
        background: rgba(148, 163, 184, 0.1);
        border: 1px solid var(--border-subtle);
        color: var(--text-secondary);
        font-size: 0.75rem;
        font-weight: 600;
      }

      .scheduler-pill .dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--text-muted);
      }

      .scheduler-pill.active {
        background: rgba(16, 185, 129, 0.12);
        border-color: rgba(16, 185, 129, 0.35);
        color: #10b981;
      }

      .scheduler-pill.active .dot {
        background: #10b981;
        box-shadow: 0 0 8px #10b981;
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

      .action-btn.check-btn {
        border-color: rgba(0, 210, 196, 0.4) !important;
        color: var(--dhan-cyan) !important;
      }

      .action-btn.stop-btn {
        border-color: rgba(244, 63, 94, 0.4) !important;
        color: #f43f5e !important;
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
      }

      .panel-header.clickable {
        cursor: pointer;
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

      .empty-state {
        text-align: center;
        padding: 28px 16px;
        border: 1px dashed var(--border-subtle);
        border-radius: 10px;
      }

      .empty-state.compact {
        padding: 18px 12px;
      }

      .empty-icon {
        font-size: 36px;
        color: var(--text-muted);
      }

      .empty-title {
        margin-top: 8px;
        font-weight: 700;
        color: var(--text-primary);
      }

      .empty-desc {
        margin: 6px auto 0;
        max-width: 560px;
        font-size: 0.8125rem;
        color: var(--text-muted);
        line-height: 1.5;
      }

      .active-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
        gap: 12px;
      }

      .watch-card {
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        border-radius: 10px;
        padding: 14px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      .watch-card.buy {
        border-left: 3px solid #10b981;
      }

      .watch-card.sell {
        border-left: 3px solid #f43f5e;
      }

      .watch-top {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 8px;
      }

      .watch-id-group {
        display: flex;
        align-items: center;
        gap: 10px;
      }

      .watch-instrument {
        font-weight: 700;
        color: var(--text-primary);
        font-size: 0.9375rem;
      }

      .watch-sub {
        font-size: 0.72rem;
        color: var(--text-muted);
        margin-top: 2px;
      }

      .side-pill {
        padding: 3px 9px;
        border-radius: 6px;
        font-size: 0.72rem;
        font-weight: 800;
        letter-spacing: 0.04em;
      }

      .side-pill.buy {
        background: rgba(16, 185, 129, 0.16);
        color: #10b981;
      }

      .side-pill.sell {
        background: rgba(244, 63, 94, 0.16);
        color: #f43f5e;
      }

      .watch-metrics {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 8px;
      }

      .metric-item {
        background: rgba(15, 23, 42, 0.55);
        border-radius: 6px;
        padding: 7px 10px;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }

      .metric-label {
        font-size: 0.7rem;
        color: var(--text-muted);
      }

      .metric-val {
        font-size: 0.8125rem;
        font-weight: 600;
        color: var(--text-primary);
      }

      .candle-strip {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        font-size: 0.75rem;
        padding: 8px 10px;
        border-radius: 8px;
        background: rgba(0, 0, 0, 0.25);
      }

      .candle-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--text-muted);
      }

      .candle-dot.green {
        background: #10b981;
      }

      .candle-dot.red {
        background: #f43f5e;
      }

      .candle-label {
        color: var(--text-muted);
      }

      .candle-ohlc {
        color: var(--text-primary);
      }

      .icon-cancel-btn {
        width: 32px;
        height: 32px;
        border-radius: 8px;
        border: 1px solid var(--border-subtle);
        background: transparent;
        color: var(--text-muted);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }

      .icon-cancel-btn:hover {
        color: #f43f5e;
        border-color: rgba(244, 63, 94, 0.4);
      }

      .setup-body {
        display: flex;
        flex-direction: column;
        gap: 14px;
      }

      .webhook-row.primary {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 12px;
        border-radius: 10px;
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
      }

      .webhook-info {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
      }

      .webhook-title {
        font-size: 0.8125rem;
        font-weight: 600;
        color: var(--text-primary);
      }

      .webhook-url {
        font-size: 0.75rem;
        color: var(--dhan-cyan);
        word-break: break-all;
      }

      .instrument-urls-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
        gap: 10px;
        margin-top: 10px;
      }

      .inst-url-card {
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        border-radius: 8px;
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      .inst-name {
        font-size: 0.8125rem;
        font-weight: 600;
        color: var(--text-primary);
      }

      .inst-actions {
        display: flex;
        gap: 8px;
      }

      .copy-side-btn {
        flex: 1;
        height: 32px !important;
        font-size: 0.75rem !important;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
      }

      .copy-side-btn.buy {
        border-color: rgba(16, 185, 129, 0.4) !important;
        color: #10b981 !important;
      }

      .copy-side-btn.sell {
        border-color: rgba(244, 63, 94, 0.4) !important;
        color: #f43f5e !important;
      }

      .simulator-box {
        background: rgba(99, 102, 241, 0.08);
        border: 1px solid rgba(99, 102, 241, 0.25);
        border-radius: 10px;
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }

      .sim-title {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 0.8125rem;
        font-weight: 700;
        color: var(--text-primary);
      }

      .sim-controls {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: center;
      }

      .sim-select,
      .sim-input {
        height: 36px;
        border-radius: 8px;
        border: 1px solid var(--border-medium);
        background: var(--bg-surface);
        color: var(--text-primary);
        padding: 0 10px;
        font-size: 0.8125rem;
      }

      .sim-side-toggle {
        display: flex;
        border: 1px solid var(--border-medium);
        border-radius: 8px;
        overflow: hidden;
      }

      .side-btn {
        height: 36px;
        padding: 0 12px;
        border: none;
        background: var(--bg-surface);
        color: var(--text-muted);
        font-size: 0.78rem;
        font-weight: 700;
        cursor: pointer;
      }

      .side-btn.buy.selected {
        background: rgba(16, 185, 129, 0.2);
        color: #10b981;
      }

      .side-btn.sell.selected {
        background: rgba(244, 63, 94, 0.2);
        color: #f43f5e;
      }

      .sim-submit-btn {
        height: 36px !important;
        background: var(--dhan-cyan) !important;
        color: #0b0f19 !important;
        font-weight: 700 !important;
        border-radius: 8px !important;
      }

      .history-table-wrap {
        width: 100%;
        overflow-x: auto;
      }

      .history-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.8125rem;
      }

      .history-table th {
        text-align: left;
        padding: 10px 8px;
        color: var(--text-muted);
        font-weight: 600;
        border-bottom: 1px solid var(--border-subtle);
      }

      .history-table td {
        padding: 10px 8px;
        border-bottom: 1px solid var(--border-subtle);
        color: var(--text-primary);
      }

      .td-inst {
        font-weight: 600;
      }

      .td-sub {
        font-size: 0.72rem;
        color: var(--text-muted);
      }

      .status-pill {
        padding: 3px 8px;
        border-radius: 999px;
        font-size: 0.72rem;
        font-weight: 700;
      }

      .status-pill.notified {
        background: rgba(16, 185, 129, 0.16);
        color: #10b981;
      }

      .status-pill.expired {
        background: rgba(245, 158, 11, 0.16);
        color: #f59e0b;
      }

      .status-pill.cancelled {
        background: rgba(148, 163, 184, 0.16);
        color: var(--text-muted);
      }

      .candle-inline.green {
        color: #10b981;
      }

      .candle-inline.red {
        color: #f43f5e;
      }

      .history-mobile-list {
        display: none;
      }

      .muted {
        color: var(--text-muted);
      }

      .mono-val {
        font-family: 'JetBrains Mono', monospace;
      }

      .spinning {
        animation: spin 1s linear infinite;
      }

      @keyframes spin {
        100% {
          transform: rotate(360deg);
        }
      }

      /* Mobile & Tablet Responsive Overrides (Rule 6) */
      @media (max-width: 768px) {
        .sweep-page-root {
          padding: 12px 12px 84px;
        }

        .page-header {
          padding: 12px;
        }

        .header-actions {
          width: 100%;
        }

        .active-grid {
          grid-template-columns: 1fr;
        }

        .webhook-row.primary {
          flex-direction: column;
          align-items: flex-start;
        }

        .sim-controls {
          flex-direction: column;
          align-items: stretch;
        }

        .sim-side-toggle {
          width: 100%;
        }

        .side-btn {
          flex: 1;
        }

        .history-table-wrap {
          display: none;
        }

        .history-mobile-list {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .history-mobile-card {
          background: var(--bg-surface);
          border: 1px solid var(--border-subtle);
          border-radius: 10px;
          padding: 12px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .hm-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 8px;
        }

        .hm-left {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .hm-inst {
          font-weight: 700;
          font-size: 0.875rem;
          color: var(--text-primary);
        }

        .hm-meta {
          display: flex;
          justify-content: space-between;
          font-size: 0.75rem;
          color: var(--text-muted);
        }

        .hm-candle {
          font-size: 0.75rem;
          color: var(--text-primary);
        }

        .hm-actions {
          display: flex;
          justify-content: flex-end;
        }

        .hm-delete-btn {
          height: 36px !important;
          color: #f43f5e !important;
          border-color: rgba(244, 63, 94, 0.35) !important;
        }
      }
    `,
  ],
})
export class LiquiditySweepComponent implements OnInit {
  readonly sweepService = inject(LiquiditySweepService);
  readonly userAuthService = inject(UserAuthService);
  private readonly snackBar = inject(MatSnackBar);

  readonly showSetup = signal<boolean>(false);
  readonly simSide = signal<LiquiditySweepSide>('BUY');
  simInstrument = 'NIFTY';
  simLevel: number | null = null;

  readonly schedulerLabel = computed(() => {
    const s = this.sweepService.schedulerStatus();
    if (!s) return 'Checking';
    if (s.exists) return `${s.state} (5m)`;
    return s.state === 'UNAVAILABLE' ? 'Offline' : 'Deleted / Idle';
  });

  ngOnInit(): void {
    this.sweepService.loadStatus();
  }

  copyUrl(url: string): void {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(() => {
        this.snackBar.open('Webhook URL copied to clipboard', 'OK', { duration: 2500 });
      });
    } else {
      this.snackBar.open(url, 'OK', { duration: 4000 });
    }
  }

  triggerSimulation(): void {
    this.sweepService.simulateWebhook({
      instrument: this.simInstrument,
      side: this.simSide(),
      level: this.simLevel,
      ignoreCutoff: true,
    });
  }

  formatSideSource(src: string): string {
    if (src === 'URL') return 'URL Path/Query';
    if (src === 'PAYLOAD') return 'Dhan Payload';
    return 'Auto (Yahoo H/L)';
  }

  formatStatus(status: string): string {
    if (status === 'NOTIFIED') return 'Notified';
    if (status === 'EXPIRED_3PM') return 'Expired 3 PM';
    if (status === 'CANCELLED') return 'Cancelled';
    return status;
  }

  statusClass(status: string): string {
    if (status === 'NOTIFIED') return 'notified';
    if (status === 'EXPIRED_3PM') return 'expired';
    return 'cancelled';
  }
}
