import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { OrderService } from '../../../../core/api/order.service';
import { UserAuthService } from '../../../../core/api/user-auth.service';
import { DhanOrder } from '../../../../core/models/order.models';
import { ConfirmationDialogComponent } from '../../../../shared/components/confirmation-dialog/confirmation-dialog.component';
import { SectionErrorComponent } from '../../../../shared/components/section-error/section-error.component';
import { CurrencyInrPipe } from '../../../../shared/pipes/currency-inr.pipe';
import { IstDatePipe } from '../../../../shared/pipes/ist-date.pipe';

@Component({
  selector: 'app-order-book',
  standalone: true,
  imports: [
    CommonModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    SectionErrorComponent,
    CurrencyInrPipe,
    IstDatePipe,
  ],
  template: `
    <div class="order-book-container">
      <div class="orders-header">
        <span class="sub-label">
          Orders: {{ orderService.orders().length }} Total ({{ orderService.openOrders().length }} Open)
        </span>
        <div class="header-actions">
          <button mat-icon-button (click)="orderService.refreshOrders()" matTooltip="Refresh Orders Book">
            <span class="material-symbols-rounded">refresh</span>
          </button>
        </div>
      </div>

      <!-- Section Error State -->
      <app-section-error
        *ngIf="orderService.ordersError() as err"
        title="Failed to Load Order Book"
        [message]="err"
        (retry)="orderService.refreshOrders()"
      ></app-section-error>

      <!-- Orders List from Real Backend -->
      <div class="orders-scroll-area" *ngIf="!orderService.ordersError()">
        <div *ngIf="orderService.orders().length === 0" class="empty-state">
          <span class="material-symbols-rounded empty-icon">receipt_long</span>
          <p>No orders found in Dhan order book.</p>
        </div>

        <div *ngFor="let order of orderService.orders(); let isEven = even; let isOdd = odd" class="order-card" [ngClass]="{
          'complete': order.status === 'COMPLETE' || order.status === 'TRADED',
          'pending': order.status === 'PENDING',
          'rejected': order.status === 'REJECTED',
          'row-even': isEven,
          'row-odd': isOdd
        }">
          <div class="order-top">
            <div class="symbol-col">
              <div class="main-line">
                <span class="action-tag" [ngClass]="order.transactionType === 'BUY' ? 'buy' : 'sell'">
                  {{ order.transactionType }}
                </span>
                <span class="symbol-name">{{ order.customSymbol || order.symbol }}</span>
              </div>
              <span class="order-id mono-val">ID: {{ order.orderId }} &bull; {{ order.productType }} / {{ order.orderType }}</span>
            </div>

            <div class="status-col">
              <span class="status-badge" [ngClass]="{
                'complete': order.status === 'COMPLETE' || order.status === 'TRADED',
                'pending': order.status === 'PENDING',
                'rejected': order.status === 'REJECTED',
                'cancelled': order.status === 'CANCELLED'
              }">
                {{ order.status }}
              </span>
              <button
                *ngIf="order.status === 'PENDING' || order.status === 'TRANSIT'"
                class="cancel-btn"
                [disabled]="!userAuthService.isAdmin()"
                (click)="confirmCancel(order)"
                [matTooltip]="userAuthService.isAdmin() ? 'Cancel Open Order' : 'Order cancellation restricted to Admin users'"
              >
                <span class="material-symbols-rounded">cancel</span>
              </button>
            </div>
          </div>

          <div class="order-bottom mono-val">
            <span class="qty">{{ order.quantity }} Qty</span>
            <span class="price">
              &#64; {{ getDisplayPrice(order) > 0 ? (getDisplayPrice(order) | currencyInr : false) : 'MKT' }}
              <span
                class="limit-sub"
                *ngIf="(order.orderType === 'SL' || order.orderType === 'SL-M') && order.triggerPrice"
              >
                (Trig: {{ order.triggerPrice | currencyInr : false }})
              </span>
              <span
                class="limit-sub"
                *ngIf="order.limitPrice && order.averageTradedPrice && order.limitPrice !== order.averageTradedPrice"
                [matTooltip]="'Submitted Limit Price: ' + (order.limitPrice | currencyInr : false)"
              >
                (Limit: {{ order.limitPrice | currencyInr : false }})
              </span>
            </span>
            <span class="time">{{ order.createTime | istDate : 'timeOnly' }}</span>
          </div>
          <div class="rejection-reason" *ngIf="order.status === 'REJECTED' && order.rejectionReason">
            {{ order.rejectionReason }}
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [
    `
      .order-book-container {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .orders-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 4px;
      }
      .header-actions {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .sub-label {
        font-size: 0.75rem;
        color: var(--text-muted);
        font-weight: 600;
        text-transform: uppercase;
      }
      .orders-scroll-area {
        max-height: 400px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .order-card {
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        border-radius: 8px;
        padding: 8px 12px;
        transition: border-color 0.15s ease;
      }
      .order-card:hover {
        border-color: var(--border-medium);
      }
      .order-card.complete {
        border-left: 3px solid var(--color-profit);
      }
      .order-card.pending {
        border-left: 3px solid var(--color-pending);
      }
      .order-card.rejected {
        border-left: 3px solid var(--color-loss);
      }
      .order-top {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        margin-bottom: 6px;
      }
      .main-line {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .action-tag {
        font-size: 0.6875rem;
        font-weight: 700;
        padding: 1px 6px;
        border-radius: 3px;
      }
      .symbol-name {
        font-weight: 700;
        font-size: 0.875rem;
      }
      .order-id {
        font-size: 0.6875rem;
        color: var(--text-muted);
        display: block;
        margin-top: 2px;
      }
      .status-col {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .cancel-btn {
        background: transparent;
        border: none;
        color: var(--color-loss);
        cursor: pointer;
        padding: 2px;
        display: flex;
        align-items: center;
      }
      .cancel-btn span {
        font-size: 18px;
      }
      .cancel-btn[disabled] {
        opacity: 0.35;
        cursor: not-allowed;
        color: var(--text-muted);
      }
      .order-bottom {
        display: flex;
        justify-content: space-between;
        font-size: 0.75rem;
        color: var(--text-secondary);
        border-top: 1px dashed var(--border-subtle);
        padding-top: 4px;
      }
      .price {
        color: var(--dhan-cyan);
        font-weight: 600;
      }
      .limit-sub {
        color: var(--text-muted);
        font-weight: 400;
        font-size: 0.6875rem;
        margin-left: 4px;
      }
      .rejection-reason {
        margin-top: 4px;
        font-size: 0.6875rem;
        color: var(--color-loss);
      }

      /* Mobile Optimizations for Order Book */
      @media (max-width: 768px) {
        .orders-scroll-area {
          max-height: none;
          overflow-y: visible;
        }

        .order-card {
          padding: 10px 12px;
        }

        .cancel-btn {
          min-width: 36px;
          min-height: 36px;
          padding: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
        }
      }
    `,
  ],
})
export class OrderBookComponent {
  readonly orderService = inject(OrderService);
  readonly userAuthService = inject(UserAuthService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  getDisplayPrice(order: DhanOrder): number {
    if (order.averageTradedPrice && order.averageTradedPrice > 0) {
      return order.averageTradedPrice;
    }
    return order.price || 0;
  }

  confirmCancel(order: DhanOrder): void {
    if (!this.userAuthService.isAdmin()) {
      this.snackBar.open(
        'Order cancellation is restricted to users with the Admin role.',
        'Dismiss',
        { duration: 4000 }
      );
      return;
    }

    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      data: {
        title: 'Cancel Live Order',
        message: `Cancel ${order.transactionType} ${order.quantity}x ${order.customSymbol || order.symbol} (Order ID: ${order.orderId})?`,
        confirmText: 'Cancel Order',
        isDestructive: true,
      },
    });

    dialogRef.afterClosed().subscribe((confirmed) => {
      if (confirmed) {
        this.orderService.cancelOrder(order.orderId).subscribe();
      }
    });
  }
}
