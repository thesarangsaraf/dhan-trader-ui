import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { OrderService } from '../../../../core/api/order.service';
import { UserAuthService } from '../../../../core/api/user-auth.service';
import { ActivePositionStopLoss, DhanPosition } from '../../../../core/models/order.models';
import { ConfirmationDialogComponent } from '../../../../shared/components/confirmation-dialog/confirmation-dialog.component';
import { StopLossDialogComponent } from '../../../positions/components/stop-loss-dialog/stop-loss-dialog.component';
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
                <ng-container *ngIf="pos.netQty !== 0 && isFnoPosition(pos)">
                  <span
                    *ngIf="getPrimaryStopLoss(pos) as slOrder; else noSlBadge"
                    class="sl-pill active mono-val"
                    [matTooltip]="'Active ' + slOrder.orderType + ' Stop Loss Order #' + slOrder.orderId + ' (' + slOrder.quantity + ' Qty)'"
                  >
                    SL &#64; {{ slOrder.triggerPrice | currencyInr : false }}
                  </span>
                  <ng-template #noSlBadge>
                    <span class="sl-pill unprotected mono-val" matTooltip="No open Stop Loss order protecting this F&O position">
                      No SL
                    </span>
                  </ng-template>
                </ng-container>
              </div>
              <div class="prices-sub mono-val">
                <span *ngIf="getEntryPrice(pos) as entry">Entry: {{ entry | currencyInr : false }}</span>
                <span *ngIf="getExitPrice(pos) as exit">Exit: {{ exit | currencyInr : false }}</span>
                <span>LTP: {{ pos.ltp | currencyInr : false }}</span>
              </div>
            </div>

            <div class="pos-pnl">
              <app-price-badge [value]="pos.unrealizedPnL + pos.realizedPnL" size="normal"></app-price-badge>

              <!-- Set / Modify F&O Stop Loss Action -->
              <button
                *ngIf="pos.netQty !== 0 && isFnoPosition(pos)"
                class="sl-btn"
                [class.has-sl]="Boolean(getPrimaryStopLoss(pos))"
                [disabled]="!userAuthService.isAdmin()"
                (click)="openStopLossDialog(pos)"
                [matTooltip]="!userAuthService.isAdmin()
                  ? 'Order placement restricted to Admin users'
                  : (getPrimaryStopLoss(pos)
                    ? 'Modify or cancel active Stop Loss order'
                    : 'Place Stop Loss order for this F&O position')"
              >
                {{ getPrimaryStopLoss(pos) ? 'Edit SL' : '+ SL' }}
              </button>

              <!-- 1-Click Square-off Action -->
              <button
                *ngIf="pos.netQty !== 0"
                class="exit-btn"
                [disabled]="!userAuthService.isAdmin()"
                (click)="confirmSquareOff(pos)"
                [matTooltip]="userAuthService.isAdmin() ? 'Square-off position at Market & cancel open SL orders' : 'Order placement restricted to Admin users'"
              >
                Square Off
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
      .sl-pill {
        font-size: 0.625rem;
        font-weight: 700;
        padding: 2px 6px;
        border-radius: 4px;
      }
      .sl-pill.active {
        background: rgba(0, 210, 196, 0.14);
        color: var(--dhan-cyan);
        border: 1px solid rgba(0, 210, 196, 0.3);
      }
      .sl-pill.unprotected {
        background: rgba(245, 158, 11, 0.12);
        color: #f59e0b;
        border: 1px solid rgba(245, 158, 11, 0.25);
      }
      .sl-btn {
        background: rgba(0, 210, 196, 0.12);
        color: var(--dhan-cyan);
        border: 1px solid rgba(0, 210, 196, 0.32);
        padding: 4px 10px;
        border-radius: 6px;
        font-size: 0.75rem;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.15s ease;
        white-space: nowrap;
      }
      .sl-btn:hover:not([disabled]) {
        background: var(--dhan-cyan);
        color: #0b1116;
      }
      .sl-btn[disabled] {
        opacity: 0.4;
        cursor: not-allowed;
        background: rgba(255, 255, 255, 0.05);
        color: var(--text-muted);
        border-color: var(--border-subtle);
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

        .sl-pill {
        font-size: 0.625rem;
        font-weight: 700;
        padding: 2px 6px;
        border-radius: 4px;
      }
      .sl-pill.active {
        background: rgba(0, 210, 196, 0.14);
        color: var(--dhan-cyan);
        border: 1px solid rgba(0, 210, 196, 0.3);
      }
      .sl-pill.unprotected {
        background: rgba(245, 158, 11, 0.12);
        color: #f59e0b;
        border: 1px solid rgba(245, 158, 11, 0.25);
      }
      .sl-btn {
        background: rgba(0, 210, 196, 0.12);
        color: var(--dhan-cyan);
        border: 1px solid rgba(0, 210, 196, 0.32);
        padding: 4px 10px;
        border-radius: 6px;
        font-size: 0.75rem;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.15s ease;
        white-space: nowrap;
      }
      .sl-btn:hover:not([disabled]) {
        background: var(--dhan-cyan);
        color: #0b1116;
      }
      .sl-btn[disabled] {
        opacity: 0.4;
        cursor: not-allowed;
        background: rgba(255, 255, 255, 0.05);
        color: var(--text-muted);
        border-color: var(--border-subtle);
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

  readonly Boolean = Boolean;

  isFnoPosition(pos: DhanPosition): boolean {
    return this.orderService.isFnoPosition(pos);
  }

  getActiveStopLossOrders(pos: DhanPosition): ActivePositionStopLoss[] {
    return this.orderService.getActiveStopLossOrders(pos);
  }

  getPrimaryStopLoss(pos: DhanPosition): ActivePositionStopLoss | null {
    const list = this.getActiveStopLossOrders(pos);
    return list.length > 0 ? list[0] : null;
  }

  openStopLossDialog(pos: DhanPosition): void {
    if (!this.userAuthService.isAdmin()) {
      this.snackBar.open(
        'Order placement is restricted to users with the Admin role.',
        'Dismiss',
        { duration: 4000 }
      );
      return;
    }

    const existingOrder = this.getPrimaryStopLoss(pos) || undefined;
    this.dialog.open(StopLossDialogComponent, {
      width: '480px',
      maxWidth: '95vw',
      data: {
        position: pos,
        entryPrice: this.getEntryPrice(pos),
        existingOrder,
      },
    });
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

    const activeSls = this.getActiveStopLossOrders(pos);
    const slNote =
      activeSls.length > 0
        ? ` This will also automatically cancel ${activeSls.length} open Stop Loss order${activeSls.length === 1 ? '' : 's'}.`
        : '';

    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      data: {
        title: 'Exit & Square Off Position',
        message: `Square off ${Math.abs(pos.netQty)} Qty of ${pos.customSymbol || pos.symbol} at current market price?${slNote}`,
        confirmText: 'Square Off',
        isDestructive: true,
      },
    });

    dialogRef.afterClosed().subscribe((confirmed) => {
      if (confirmed) {
        this.orderService.exitPosition(pos)?.subscribe({
          error: (err) => {
            this.snackBar.open(
              err?.error?.message || 'Failed to exit position on Dhan.',
              'Dismiss',
              { duration: 5000 }
            );
          },
        });
      }
    });
  }

  openPositionsCount(): number {
    return this.orderService.positions().filter((p) => p.netQty !== 0).length;
  }
}
