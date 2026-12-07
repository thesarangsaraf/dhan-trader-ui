import { Component, HostListener, OnInit, ViewChild, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { AlertService } from '../../core/api/alert.service';
import { OrderService } from '../../core/api/order.service';
import { Instrument } from '../../core/models/instrument.models';
import { AlertComposerComponent } from './components/alert-composer/alert-composer.component';
import { AlertListComponent } from './components/alert-list/alert-list.component';
import { PositionsSummaryComponent } from './components/positions-summary/positions-summary.component';
import { ScripSearcherModalComponent } from '../../shared/components/scrip-searcher-modal/scrip-searcher-modal.component';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    MatButtonModule,
    MatTooltipModule,
    AlertComposerComponent,
    AlertListComponent,
    PositionsSummaryComponent,
  ],
  template: `
    <div class="dashboard-root">
      <!-- MOBILE ZONE SWITCHER (Visible on Mobile/Tablet screens <= 1023px) -->
      <nav class="mobile-zone-nav" aria-label="Dashboard zones">
        <button
          type="button"
          class="zone-btn"
          [class.active]="activeMobileZone() === 'composer'"
          (click)="activeMobileZone.set('composer')"
        >
          <span class="material-symbols-rounded">edit_note</span>
          <span>Trade</span>
        </button>

        <button
          type="button"
          class="zone-btn"
          [class.active]="activeMobileZone() === 'alerts'"
          (click)="activeMobileZone.set('alerts')"
        >
          <span class="material-symbols-rounded">radar</span>
          <span>Alerts</span>
          <span class="zone-badge" *ngIf="alertService.alerts().length > 0">
            {{ alertService.alerts().length }}
          </span>
        </button>
      </nav>

      <!-- 2-PANEL DASHBOARD MAIN BODY -->
      <main class="dashboard-body">
        <!-- ZONE 1: CONDITIONAL ALERT COMPOSER -->
        <aside class="panel left-panel" [class.mobile-active]="activeMobileZone() === 'composer'">
          <app-alert-composer #composer></app-alert-composer>
        </aside>

        <!-- ZONE 2: LIVE POSITIONS & LIVE ALERT MONITOR -->
        <section class="panel center-panel flex-grow" [class.mobile-active]="activeMobileZone() === 'alerts'">
          <div class="positions-monitor-card m3-card">
            <div class="positions-card-header">
              <div class="header-left">
                <span class="material-symbols-rounded pos-icon">account_balance_wallet</span>
                <div>
                  <h3 class="card-title">Positions</h3>
                  <span class="sub-status" *ngIf="!orderService.positionsError()">
                    {{ orderService.summary()?.openPositionsCount || 0 }} Open &bull;
                    {{ orderService.summary()?.closedPositionsCount || 0 }} Closed
                  </span>
                  <span class="sub-status error-text" *ngIf="orderService.positionsError()">
                    Failed to Load Positions
                  </span>
                </div>
              </div>
              <div class="header-actions">
                <button
                  mat-icon-button
                  (click)="refreshPositionsAndOrders()"
                  [disabled]="orderService.isLoadingPositions() || orderService.isLoadingOrders()"
                  matTooltip="Refresh Positions & Orders"
                >
                  <span
                    class="material-symbols-rounded"
                    [class.spinning]="orderService.isLoadingPositions() || orderService.isLoadingOrders()"
                  >
                    refresh
                  </span>
                </button>
              </div>
            </div>
            <app-positions-summary></app-positions-summary>
          </div>

          <app-alert-list class="flex-grow"></app-alert-list>
        </section>
      </main>
    </div>
  `,
  styles: [
    `
      :host {
        display: flex;
        flex-direction: column;
        flex: 1;
        width: 100%;
      }

      .dashboard-root {
        display: flex;
        flex-direction: column;
        min-height: 100%;
        width: 100%;
        background-color: var(--bg-primary);
        color: var(--text-primary);
      }

      .mobile-zone-nav {
        display: none;
      }

      /* 2-PANEL MAIN LAYOUT (Desktop >= 1024px) */
      .dashboard-body {
        flex: 1;
        display: flex;
        align-items: flex-start;
        padding: 14px 18px;
        gap: 16px;
        min-height: auto;
      }

      .panel {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      .left-panel {
        flex: 0 0 62%;
        max-width: 920px;
        min-width: 560px;
        overflow: visible;
        height: auto;
      }

      .center-panel {
        flex: 1;
        min-width: 360px;
        overflow: visible;
        height: auto;
      }

      .flex-grow {
        flex: 1;
      }

      .positions-monitor-card {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 14px 16px;
        background: var(--bg-card);
        border: 1px solid var(--border-subtle);
        border-radius: 12px;
      }

      .positions-card-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }

      .positions-card-header .header-left {
        display: flex;
        align-items: center;
        gap: 10px;
      }

      .pos-icon {
        font-size: 22px;
        color: var(--dhan-cyan);
      }

      .positions-card-header .card-title {
        margin: 0;
        font-size: 0.9375rem;
        font-weight: 700;
        color: var(--text-primary);
      }

      .positions-card-header .sub-status {
        display: block;
        font-size: 0.75rem;
        color: var(--text-muted);
      }

      .positions-card-header .error-text {
        color: var(--color-loss);
      }

      .spinning {
        animation: spin 0.8s linear infinite;
      }

      @keyframes spin {
        100% {
          transform: rotate(360deg);
        }
      }

      @media (min-width: 1024px) and (max-width: 1280px) {
        .left-panel {
          flex: 0 0 58%;
          min-width: 540px;
        }
      }

      /* Mobile & Tablet Layout (<= 1023px) */
      @media (max-width: 1023px) {
        .dashboard-root {
          height: auto;
          min-height: 100%;
        }

        .mobile-zone-nav {
          display: flex;
          gap: 6px;
          padding: 8px 10px;
          background: rgba(21, 28, 44, 0.95);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          border-bottom: 1px solid var(--border-subtle);
          position: sticky;
          top: 0;
          z-index: 20;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
        }

        .zone-btn {
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 8px 6px;
          border-radius: 8px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-card);
          color: var(--text-secondary);
          font-size: 0.75rem;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.15s ease;
          min-height: 38px;
        }

        .zone-btn span.material-symbols-rounded {
          font-size: 18px;
        }

        .zone-btn:hover {
          color: var(--text-primary);
          border-color: var(--border-medium);
        }

        .zone-btn.active {
          background: var(--dhan-cyan);
          color: #0b0f19;
          border-color: var(--dhan-cyan);
          font-weight: 700;
        }

        .zone-badge {
          font-size: 0.625rem;
          background: #0b0f19;
          color: var(--dhan-cyan);
          font-weight: 800;
          padding: 1px 6px;
          border-radius: 999px;
        }

        .zone-btn.active .zone-badge {
          background: #0b0f19;
          color: var(--dhan-cyan);
        }

        .dashboard-body {
          flex-direction: column;
          padding: 8px;
          gap: 0;
          overflow: visible;
          min-height: auto;
        }

        .panel {
          display: none !important;
          flex: 1 0 auto;
          min-width: 0 !important;
          max-width: 100% !important;
          width: 100% !important;
          overflow: visible;
        }

        .left-panel,
        .center-panel {
          min-width: 0 !important;
          max-width: 100% !important;
          width: 100% !important;
        }

        .panel.mobile-active {
          display: flex !important;
        }
      }
    `,
  ],
})
export class DashboardComponent implements OnInit {
  @ViewChild('composer') composer!: AlertComposerComponent;
  readonly alertService = inject(AlertService);
  readonly orderService = inject(OrderService);
  private readonly dialog = inject(MatDialog);
  private readonly route = inject(ActivatedRoute);

  readonly activeMobileZone = signal<'alerts' | 'composer'>('alerts');

  refreshPositionsAndOrders(): void {
    this.orderService.refreshPositions();
    this.orderService.refreshOrders();
    this.orderService.refreshFunds();
  }

  ngOnInit(): void {
    this.route.queryParams.subscribe((params) => {
      if (params['symbol'] || params['targetPrice'] || params['strategy'] || params['zone'] === 'composer') {
        this.activeMobileZone.set('composer');
      }
    });
  }

  @HostListener('window:keydown', ['$event'])
  handleGlobalShortcuts(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.openScripSearcher();
    }
  }

  openScripSearcher(): void {
    const dialogRef = this.dialog.open(ScripSearcherModalComponent, {
      width: '640px',
      panelClass: 'dhan-spotlight-dialog',
    });
    dialogRef.afterClosed().subscribe((item?: Instrument) => {
      if (item && this.composer) {
        this.activeMobileZone.set('composer');
        this.composer.onInstrumentSelected(item);
      }
    });
  }
}
