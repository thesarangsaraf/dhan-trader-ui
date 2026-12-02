import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { OrderService } from '../../../../core/api/order.service';
import { UserAuthService } from '../../../../core/api/user-auth.service';
import { DhanPosition } from '../../../../core/models/order.models';
import { ConfirmationDialogComponent } from '../../../../shared/components/confirmation-dialog/confirmation-dialog.component';
import { PriceBadgeComponent } from '../../../../shared/components/price-badge/price-badge.component';
import { SectionErrorComponent } from '../../../../shared/components/section-error/section-error.component';
import { CurrencyInrPipe } from '../../../../shared/pipes/currency-inr.pipe';

@Component({
  selector: 'app-positions-summary',
  standalone: true,
  imports: [
    CommonModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    PriceBadgeComponent,
    SectionErrorComponent,
    CurrencyInrPipe,
  ],
  template: `
    <div class="positions-container">
      <!-- Section Error State when backend is unavailable -->
      <app-section-error
        *ngIf="orderService.positionsError() as err"
        title="Failed to Load Positions"
        [message]="err"
        (retry)="orderService.refreshPositions()"
      ></app-section-error>

      <ng-container *ngIf="!orderService.positionsError()">
        <!-- PnL Metrics Summary Header (Only from Real Backend Data) -->
        <div class="metrics-grid">
          <div class="metric-box">
            <span class="m-label">Net Total P&L</span>
            <app-price-badge
              *ngIf="orderService.summary() as sum"
              [value]="sum.netPnL"
              [pulse]="true"
              size="large"
            ></app-price-badge>
            <span *ngIf="!orderService.summary()" class="m-val mono-val muted">--</span>
          </div>

          <div class="metric-box">
            <span class="m-label">Unrealized P&L</span>
            <app-price-badge
              *ngIf="orderService.summary() as sum"
              [value]="sum.totalUnrealized"
              size="normal"
            ></app-price-badge>
            <span *ngIf="!orderService.summary()" class="m-val mono-val muted">--</span>
          </div>

          <div class="metric-box">
            <span class="m-label">Realized P&L</span>
            <app-price-badge
              *ngIf="orderService.summary() as sum"
              [value]="sum.totalRealized"
              size="normal"
            ></app-price-badge>
            <span *ngIf="!orderService.summary()" class="m-val mono-val muted">--</span>
          </div>

          <div class="metric-box">
            <span class="m-label">Available Balance</span>
            <span *ngIf="orderService.funds() as f" class="m-val mono-val">
              {{ f.availableBalance | currencyInr : false }}
            </span>
            <span *ngIf="!orderService.funds()" class="m-val mono-val muted">--</span>
          </div>
        </div>

        <!-- Emergency Square Off All Bar (Always visible; disabled when 0 open positions or non-admin) -->
        <div class="square-off-all-bar" [class.idle]="openPositionsCount() === 0">
          <span class="open-count-text">
            {{
              openPositionsCount() > 0
                ? openPositionsCount() + ' open ' + (openPositionsCount() === 1 ? 'position' : 'positions') + ' active'
                : 'No open positions active'
            }}
          </span>
          <button
            type="button"
            class="square-off-all-btn"
            [disabled]="!userAuthService.isAdmin() || orderService.isSquaringOffAll() || openPositionsCount() === 0"
            (click)="confirmSquareOffAll()"
            [matTooltip]="!userAuthService.isAdmin()
              ? 'Order placement restricted to Admin users'
              : (openPositionsCount() === 0
                ? 'No open positions to square off'
                : 'Exit all open positions & cancel pending day orders on Dhan')"
          >
            <span class="material-symbols-rounded btn-icon">dangerous</span>
            <span>{{ orderService.isSquaringOffAll() ? 'Squaring Off...' : 'Square Off All' }}</span>
          </button>
        </div>

        <!-- Real Positions List -->
        <div class="positions-list">
          <div *ngIf="orderService.positions().length === 0" class="empty-state">
            <span class="material-symbols-rounded empty-icon">analytics</span>
            <p>No open or closed positions found on your Dhan account.</p>
          </div>

          <div *ngFor="let pos of orderService.positions(); let isEven = even; let isOdd = odd" class="position-row" [ngClass]="{ 'closed': pos.netQty === 0, 'row-even': isEven, 'row-odd': isOdd }">
            <div class="pos-info">
              <div class="sym-row">
                <span class="sym-name">{{ pos.customSymbol || pos.symbol }}</span>
                <span class="qty-pill mono-val" [ngClass]="pos.netQty > 0 ? 'long' : (pos.netQty < 0 ? 'short' : '')">
                  {{ pos.netQty > 0 ? '+' : '' }}{{ pos.netQty }} Qty
                </span>
              </div>
              <div class="prices-sub mono-val">
                <span *ngIf="getEntryPrice(pos) as entry">Entry: {{ entry | currencyInr : false }}</span>
                <span *ngIf="getExitPrice(pos) as exit">Exit: {{ exit | currencyInr : false }}</span>
                <span>LTP: {{ pos.ltp | currencyInr : false }}</span>
              </div>
            </div>

            <div class="pos-pnl">
              <app-price-badge [value]="pos.unrealizedPnL + pos.realizedPnL" size="normal"></app-price-badge>

              <!-- 1-Click Square-off Action -->
              <button
                *ngIf="pos.netQty !== 0"
                class="exit-btn"
                [disabled]="!userAuthService.isAdmin()"
                (click)="confirmSquareOff(pos)"
                [matTooltip]="userAuthService.isAdmin() ? 'Square-off position immediately at Market' : 'Order placement restricted to Admin users'"
              >
                Exit
              </button>
            </div>
          </div>
        </div>
      </ng-container>
    </div>
  `,
  styles: [
    `
      .positions-container {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .metrics-grid {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 8px;
        background: var(--bg-surface);
        padding: 10px;
        border-radius: 10px;
        border: 1px solid var(--border-subtle);
      }
      .metric-box {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .m-label {
        font-size: 0.6875rem;
        color: var(--text-muted);
        text-transform: uppercase;
        font-weight: 600;
      }
      .m-val {
        font-size: 0.875rem;
        font-weight: 700;
        color: var(--text-primary);
      }
      .m-val.muted {
        color: var(--text-muted);
      }
      .positions-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
        max-height: 400px;
        overflow-y: auto;
      }
      .position-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 8px 12px;
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        border-radius: 8px;
        transition: background-color 0.15s ease;
      }
      .position-row.closed {
        opacity: 0.6;
      }
      .pos-info {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .sym-row {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .sym-name {
        font-weight: 700;
        font-size: 0.875rem;
      }
      .qty-pill {
        font-size: 0.6875rem;
        font-weight: 700;
        padding: 1px 6px;
        border-radius: 4px;
      }
      .qty-pill.long {
        color: var(--color-profit);
        background: var(--color-profit-bg);
      }
      .qty-pill.short {
        color: var(--color-loss);
        background: var(--color-loss-bg);
      }
      .prices-sub {
        font-size: 0.6875rem;
        color: var(--text-muted);
        display: flex;
        gap: 8px;
      }
      .pos-pnl {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .exit-btn {
        background: rgba(244, 63, 94, 0.15);
        color: var(--color-loss);
        border: 1px solid rgba(244, 63, 94, 0.3);
        padding: 4px 10px;
        border-radius: 6px;
        font-size: 0.75rem;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .exit-btn:hover {
        background: var(--color-loss);
        color: #FFFFFF;
      }
      .exit-btn[disabled] {
        opacity: 0.4;
        cursor: not-allowed;
        background: rgba(255, 255, 255, 0.05);
        color: var(--text-muted);
        border-color: var(--border-subtle);
      }
      .square-off-all-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 8px 12px;
        border-radius: 8px;
        background: rgba(244, 63, 94, 0.08);
        border: 1px solid rgba(244, 63, 94, 0.25);
      }
      .square-off-all-bar.idle {
        background: var(--bg-surface);
        border-color: var(--border-subtle);
      }
      .open-count-text {
        font-size: 0.75rem;
        font-weight: 600;
        color: var(--text-secondary);
      }
      .square-off-all-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        background: var(--color-loss);
        color: #FFFFFF;
        border: none;
        padding: 5px 12px;
        border-radius: 6px;
        font-size: 0.75rem;
        font-weight: 700;
        cursor: pointer;
        transition: opacity 0.15s ease;
      }
      .square-off-all-btn:hover:not([disabled]) {
        opacity: 0.9;
      }
      .square-off-all-btn[disabled] {
        opacity: 0.45;
        cursor: not-allowed;
      }
      .square-off-all-btn .btn-icon {
        font-size: 16px;
      }

      /* Mobile Optimizations for Positions */
      @media (max-width: 768px) {
        .positions-list {
          max-height: none;
          overflow-y: visible;
        }

        .metrics-grid {
          padding: 8px;
          gap: 6px;
        }

        .position-row {
          padding: 10px 12px;
        }

        .exit-btn {
          padding: 6px 12px;
          min-height: 36px;
        }
      }

      @media (max-width: 480px) {
        .sym-row {
          flex-wrap: wrap;
        }

        .position-row {
          flex-direction: column;
          align-items: stretch;
          gap: 10px;
        }

        .pos-pnl {
          display: flex;
          justify-content: space-between;
          align-items: center;
          width: 100%;
          border-top: 1px dashed var(--border-subtle);
          padding-top: 8px;
        }
      }
    `,
  ],
})
export class PositionsSummaryComponent {
  readonly orderService = inject(OrderService);
  readonly userAuthService = inject(UserAuthService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  getEntryPrice(pos: DhanPosition): number | null {
    if (pos.entryPrice && pos.entryPrice > 0) return pos.entryPrice;
    if (pos.netQty < 0) {
      if (pos.sellQty > 0 && pos.sellAvg > 0) return pos.sellAvg;
      if (pos.sellAvg > 0) return pos.sellAvg;
    } else {
      if (pos.buyQty > 0 && pos.buyAvg > 0) return pos.buyAvg;
      if (pos.buyAvg > 0) return pos.buyAvg;
      if (pos.costPrice && pos.costPrice > 0) return pos.costPrice;
    }
    return pos.buyAvg || pos.sellAvg || null;
  }

  getExitPrice(pos: DhanPosition): number | null {
    if (pos.exitPrice && pos.exitPrice > 0) return pos.exitPrice;
    if (pos.netQty > 0) {
      // Long position: exit occurs when sell shares > 0
      return pos.sellQty > 0 && pos.sellAvg > 0 ? pos.sellAvg : null;
    }
    if (pos.netQty < 0) {
      // Short position: exit occurs when buy to cover > 0
      return pos.buyQty > 0 && pos.buyAvg > 0 ? pos.buyAvg : null;
    }
    // Net qty === 0 (closed position)
    if (pos.sellAvg > 0) return pos.sellAvg;
    if (pos.buyAvg > 0) return pos.buyAvg;
    return null;
  }

  confirmSquareOff(pos: DhanPosition): void {
    if (!this.userAuthService.isAdmin()) {
      this.snackBar.open(
        'Order placement is restricted to users with the Admin role.',
        'Dismiss',
        { duration: 4000 }
      );
      return;
    }

    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      data: {
        title: 'Exit & Square Off Position',
        message: `Square off ${Math.abs(pos.netQty)} Qty of ${pos.customSymbol || pos.symbol} at current market price?`,
        confirmText: 'Square Off',
        isDestructive: true,
      },
    });

    dialogRef.afterClosed().subscribe((confirmed) => {
      if (confirmed) {
        this.orderService.exitPosition(pos)?.subscribe();
      }
    });
  }

  openPositionsCount(): number {
    return this.orderService.positions().filter((p) => p.netQty !== 0).length;
  }

  confirmSquareOffAll(): void {
    if (!this.userAuthService.isAdmin()) {
      this.snackBar.open(
        'Order placement is restricted to users with the Admin role.',
        'Dismiss',
        { duration: 4000 }
      );
      return;
    }

    const count = this.openPositionsCount();
    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      data: {
        title: 'Square Off All Open Positions',
        message: `This will immediately exit all ${count} open position${count === 1 ? '' : 's'} at market price AND cancel all pending day orders on your Dhan account. Proceed?`,
        confirmText: 'Square Off All',
        isDestructive: true,
      },
    });

    dialogRef.afterClosed().subscribe((confirmed) => {
      if (confirmed) {
        this.orderService.squareOffAllPositions().subscribe({
          error: (err) => {
            this.snackBar.open(
              err?.error?.message || 'Failed to square off all positions on Dhan.',
              'Dismiss',
              { duration: 5000 }
            );
          },
        });
      }
    });
  }
}
