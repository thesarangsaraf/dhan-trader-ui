import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { OrderService } from '../../../../core/api/order.service';
import { ActivePositionStopLoss, DhanPosition } from '../../../../core/models/order.models';
import { CurrencyInrPipe } from '../../../../shared/pipes/currency-inr.pipe';

export interface StopLossDialogData {
  position: DhanPosition;
  entryPrice: number | null;
  existingOrder?: ActivePositionStopLoss;
}

@Component({
  selector: 'app-stop-loss-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatDialogModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatInputModule,
    CurrencyInrPipe,
  ],
  template: `
    <div class="sl-dialog">
      <div class="dialog-header">
        <div class="title-group">
          <span class="material-symbols-rounded shield-icon">shield</span>
          <div>
            <h2 mat-dialog-title class="dialog-title">
              {{ isModifyMode ? 'Modify Stop Loss' : 'Place F&O Stop Loss' }}
            </h2>
            <p class="dialog-sub">{{ data.position.customSymbol || data.position.symbol }}</p>
          </div>
        </div>
        <span class="side-pill" [ngClass]="isLong ? 'long' : 'short'">
          {{ isLong ? 'LONG' : 'SHORT' }} {{ absNetQty }} Qty
        </span>
      </div>

      <mat-dialog-content class="dialog-content">
        <!-- Position Snapshot -->
        <div class="snapshot-grid mono-val">
          <div class="snap-cell">
            <span class="snap-label">Exit Action</span>
            <span class="snap-val" [ngClass]="isLong ? 'sell-text' : 'buy-text'">
              {{ isLong ? 'SELL' : 'BUY' }} ({{ data.position.productType }})
            </span>
          </div>
          <div class="snap-cell">
            <span class="snap-label">Entry</span>
            <span class="snap-val">
              {{ data.entryPrice ? (data.entryPrice | currencyInr : false) : '--' }}
            </span>
          </div>
          <div class="snap-cell">
            <span class="snap-label">Current LTP</span>
            <span class="snap-val highlight">
              {{ data.position.ltp > 0 ? (data.position.ltp | currencyInr : false) : '--' }}
            </span>
          </div>
        </div>

        <!-- Order Type Toggle -->
        <div class="field-section">
          <label class="field-label">Stop Loss Order Type</label>
          <mat-button-toggle-group
            [(ngModel)]="orderType"
            (ngModelChange)="onOrderTypeChange()"
            class="type-toggle-group"
          >
            <mat-button-toggle value="SL">SL (Limit — Recommended)</mat-button-toggle>
            <mat-button-toggle value="SL-M">SL-M (Market)</mat-button-toggle>
          </mat-button-toggle-group>
        </div>

        <!-- Quick Presets -->
        <div class="field-section" *ngIf="data.position.ltp > 0">
          <label class="field-label">Quick Trigger Presets</label>
          <div class="presets-row">
            <button
              type="button"
              class="preset-chip"
              *ngFor="let pct of [5, 10, 20, 30]"
              (click)="applyPercentPreset(pct)"
            >
              {{ isLong ? '-' : '+' }}{{ pct }}% LTP
            </button>
            <button
              type="button"
              class="preset-chip cost-chip"
              *ngIf="canTrailToCost()"
              (click)="applyCostPreset()"
            >
              Cost (Breakeven)
            </button>
          </div>
        </div>

        <!-- Trigger & Quantity Inputs -->
        <div class="inputs-row">
          <mat-form-field appearance="outline" class="form-field">
            <mat-label>Trigger Price (₹)</mat-label>
            <input
              matInput
              type="number"
              step="0.05"
              min="0.05"
              [(ngModel)]="triggerPrice"
              (ngModelChange)="onTriggerPriceChange()"
            />
            <mat-hint>
              {{ isLong ? 'Must be below LTP' : 'Must be above LTP' }}
            </mat-hint>
          </mat-form-field>

          <mat-form-field appearance="outline" class="form-field">
            <mat-label>Quantity (Max {{ maxQty }})</mat-label>
            <input
              matInput
              type="number"
              step="1"
              min="1"
              [max]="maxQty"
              [(ngModel)]="quantity"
            />
          </mat-form-field>
        </div>

        <!-- Limit Price & Slippage Buffer (SL only) -->
        <div class="sl-limit-box" *ngIf="orderType === 'SL'">
          <div class="limit-header">
            <span class="field-label">Limit Protection Buffer</span>
            <div class="buffer-chips">
              <button
                type="button"
                class="buf-chip"
                *ngFor="let b of [1, 2, 3, 5]"
                [class.active]="!useCustomLimit && slippagePercent === b"
                (click)="setSlippagePercent(b)"
              >
                {{ b }}%
              </button>
              <button
                type="button"
                class="buf-chip"
                [class.active]="useCustomLimit"
                (click)="enableCustomLimit()"
              >
                Custom
              </button>
            </div>
          </div>

          <mat-form-field appearance="outline" class="form-field full-width">
            <mat-label>Limit Price (₹)</mat-label>
            <input
              matInput
              type="number"
              step="0.05"
              min="0.05"
              [(ngModel)]="limitPrice"
              (ngModelChange)="onManualLimitChange()"
            />
            <mat-hint>
              {{
                isLong
                  ? 'Must be <= Trigger Price to ensure fill on trigger'
                  : 'Must be >= Trigger Price to ensure fill on trigger'
              }}
            </mat-hint>
          </mat-form-field>
        </div>

        <!-- Risk Preview -->
        <div class="risk-preview mono-val" *ngIf="estimatedPnLAtTrigger() !== null">
          <span class="risk-label">Est. P&L if SL hits:</span>
          <span
            class="risk-val"
            [ngClass]="(estimatedPnLAtTrigger() || 0) >= 0 ? 'profit' : 'loss'"
          >
            {{ estimatedPnLAtTrigger()! | currencyInr : true }}
          </span>
        </div>

        <!-- Validation / API Error -->
        <div class="error-banner" *ngIf="validationError() || apiError()">
          <span class="material-symbols-rounded">error</span>
          <span>{{ apiError() || validationError() }}</span>
        </div>
      </mat-dialog-content>

      <mat-dialog-actions class="dialog-actions">
        <button
          *ngIf="isModifyMode"
          mat-stroked-button
          color="warn"
          type="button"
          [disabled]="isSubmitting()"
          (click)="cancelExistingSl()"
        >
          Cancel SL
        </button>
        <span class="spacer"></span>
        <button mat-button type="button" [disabled]="isSubmitting()" (click)="dialogRef.close(false)">
          Close
        </button>
        <button
          mat-flat-button
          color="primary"
          type="button"
          [disabled]="isSubmitting() || Boolean(validationError())"
          (click)="submit()"
        >
          {{
            isSubmitting()
              ? 'Submitting...'
              : (isModifyMode ? 'Update Stop Loss' : 'Place Stop Loss')
          }}
        </button>
      </mat-dialog-actions>
    </div>
  `,
  styles: [
    `
      .sl-dialog {
        width: 100%;
        max-width: 480px;
        padding: 4px;
        box-sizing: border-box;
      }
      .dialog-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 12px;
      }
      .title-group {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .shield-icon {
        font-size: 28px;
        color: var(--dhan-cyan);
      }
      .dialog-title {
        margin: 0;
        font-size: 1.125rem;
        font-weight: 700;
        color: var(--text-primary);
      }
      .dialog-sub {
        margin: 2px 0 0;
        font-size: 0.75rem;
        color: var(--text-muted);
      }
      .side-pill {
        font-size: 0.6875rem;
        font-weight: 700;
        padding: 4px 8px;
        border-radius: 6px;
        white-space: nowrap;
      }
      .side-pill.long {
        background: rgba(16, 185, 129, 0.14);
        color: var(--color-profit);
      }
      .side-pill.short {
        background: rgba(244, 63, 94, 0.14);
        color: var(--color-loss);
      }
      .dialog-content {
        display: flex;
        flex-direction: column;
        gap: 14px;
        padding: 4px 0 12px;
      }
      .snapshot-grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 8px;
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        border-radius: 8px;
        padding: 10px;
      }
      .snap-cell {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .snap-label {
        font-size: 0.625rem;
        text-transform: uppercase;
        color: var(--text-muted);
        font-weight: 600;
      }
      .snap-val {
        font-size: 0.8125rem;
        font-weight: 700;
        color: var(--text-primary);
      }
      .snap-val.highlight {
        color: var(--dhan-cyan);
      }
      .sell-text {
        color: var(--color-loss);
      }
      .buy-text {
        color: var(--color-profit);
      }
      .field-section {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .field-label {
        font-size: 0.75rem;
        font-weight: 600;
        color: var(--text-secondary);
      }
      .type-toggle-group {
        width: 100%;
        display: flex;
      }
      .type-toggle-group mat-button-toggle {
        flex: 1;
        font-size: 0.75rem;
      }
      .presets-row,
      .buffer-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .preset-chip,
      .buf-chip {
        background: var(--bg-surface);
        border: 1px solid var(--border-medium);
        color: var(--text-secondary);
        border-radius: 6px;
        padding: 4px 10px;
        font-size: 0.75rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .preset-chip:hover,
      .buf-chip:hover,
      .buf-chip.active {
        border-color: var(--dhan-cyan);
        color: var(--dhan-cyan);
        background: rgba(0, 210, 196, 0.1);
      }
      .cost-chip {
        border-color: rgba(16, 185, 129, 0.4);
        color: var(--color-profit);
      }
      .inputs-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
      }
      .form-field {
        width: 100%;
      }
      .sl-limit-box {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 10px;
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        border-radius: 8px;
      }
      .limit-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }
      .risk-preview {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 8px 12px;
        background: var(--bg-surface);
        border-radius: 8px;
        border: 1px dashed var(--border-medium);
        font-size: 0.8125rem;
      }
      .risk-label {
        color: var(--text-secondary);
      }
      .risk-val {
        font-weight: 700;
      }
      .risk-val.profit {
        color: var(--color-profit);
      }
      .risk-val.loss {
        color: var(--color-loss);
      }
      .error-banner {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 10px;
        border-radius: 8px;
        background: rgba(244, 63, 94, 0.12);
        border: 1px solid rgba(244, 63, 94, 0.35);
        color: var(--color-loss);
        font-size: 0.75rem;
        font-weight: 600;
      }
      .error-banner span.material-symbols-rounded {
        font-size: 18px;
      }
      .dialog-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 0 0;
      }
      .spacer {
        flex: 1;
      }
    `,
  ],
})
export class StopLossDialogComponent implements OnInit {
  readonly dialogRef = inject(MatDialogRef<StopLossDialogComponent>);
  readonly data = inject<StopLossDialogData>(MAT_DIALOG_DATA);
  private readonly orderService = inject(OrderService);

  readonly Boolean = Boolean;
  readonly isSubmitting = signal<boolean>(false);
  readonly apiError = signal<string | null>(null);

  orderType: 'SL' | 'SL-M' = 'SL';
  triggerPrice = 0;
  limitPrice = 0;
  quantity = 0;
  slippagePercent = 2;
  useCustomLimit = false;

  get isModifyMode(): boolean {
    return Boolean(this.data.existingOrder);
  }

  get isLong(): boolean {
    return this.data.position.netQty > 0;
  }

  get absNetQty(): number {
    return Math.abs(this.data.position.netQty);
  }

  get maxQty(): number {
    if (this.isModifyMode) {
      return this.absNetQty;
    }
    const existingCovered = (this.data.position.activeStopLossOrders || []).reduce(
      (sum, o) => sum + (o.remainingQuantity ?? o.quantity ?? 0),
      0
    );
    return Math.max(1, this.absNetQty - existingCovered);
  }

  ngOnInit(): void {
    const existing = this.data.existingOrder;
    if (existing) {
      this.orderType = existing.orderType === 'SL-M' ? 'SL-M' : 'SL';
      this.triggerPrice = existing.triggerPrice || 0;
      this.limitPrice = existing.limitPrice ?? existing.price ?? 0;
      this.quantity = existing.remainingQuantity ?? existing.quantity ?? this.absNetQty;
      this.useCustomLimit = this.orderType === 'SL' && this.limitPrice > 0;
      return;
    }

    this.quantity = this.maxQty;
    const baseLtp = this.data.position.ltp || this.data.entryPrice || 0;
    if (baseLtp > 0) {
      const initialTrigger = this.isLong ? baseLtp * 0.9 : baseLtp * 1.1;
      this.triggerPrice = this.roundToTick(Math.max(0.05, initialTrigger));
      this.recomputeLimitPrice();
    }
  }

  roundToTick(val: number): number {
    return Math.round(Math.round(val / 0.05) * 0.05 * 100) / 100;
  }

  applyPercentPreset(pct: number): void {
    const ltp = this.data.position.ltp;
    if (!ltp || ltp <= 0) return;
    const raw = this.isLong ? ltp * (1 - pct / 100) : ltp * (1 + pct / 100);
    this.triggerPrice = this.roundToTick(Math.max(0.05, raw));
    this.onTriggerPriceChange();
  }

  canTrailToCost(): boolean {
    const entry = this.data.entryPrice;
    const ltp = this.data.position.ltp;
    if (!entry || entry <= 0 || !ltp || ltp <= 0) return false;
    return this.isLong ? entry < ltp : entry > ltp;
  }

  applyCostPreset(): void {
    if (!this.canTrailToCost() || !this.data.entryPrice) return;
    this.triggerPrice = this.roundToTick(this.data.entryPrice);
    this.onTriggerPriceChange();
  }

  onOrderTypeChange(): void {
    if (this.orderType === 'SL' && !this.useCustomLimit) {
      this.recomputeLimitPrice();
    }
  }

  onTriggerPriceChange(): void {
    this.apiError.set(null);
    if (this.orderType === 'SL' && !this.useCustomLimit) {
      this.recomputeLimitPrice();
    }
  }

  setSlippagePercent(pct: number): void {
    this.slippagePercent = pct;
    this.useCustomLimit = false;
    this.recomputeLimitPrice();
  }

  enableCustomLimit(): void {
    this.useCustomLimit = true;
  }

  onManualLimitChange(): void {
    this.apiError.set(null);
    this.useCustomLimit = true;
  }

  private recomputeLimitPrice(): void {
    if (!this.triggerPrice || this.triggerPrice <= 0) {
      this.limitPrice = 0;
      return;
    }
    const buf = this.triggerPrice * (this.slippagePercent / 100);
    const raw = this.isLong
      ? Math.max(0.05, this.triggerPrice - buf)
      : this.triggerPrice + buf;
    this.limitPrice = this.roundToTick(raw);
  }

  estimatedPnLAtTrigger(): number | null {
    const entry = this.data.entryPrice;
    if (!entry || entry <= 0 || !this.triggerPrice || this.triggerPrice <= 0 || !this.quantity) {
      return null;
    }
    const diff = this.isLong ? this.triggerPrice - entry : entry - this.triggerPrice;
    return Math.round(diff * this.quantity * 100) / 100;
  }

  validationError(): string | null {
    if (!this.triggerPrice || this.triggerPrice <= 0) {
      return 'Trigger price must be greater than 0.';
    }
    if (!this.quantity || this.quantity < 1 || this.quantity > this.maxQty) {
      return `Quantity must be between 1 and ${this.maxQty}.`;
    }
    const ltp = this.data.position.ltp;
    if (ltp > 0) {
      if (this.isLong && this.triggerPrice >= ltp) {
        return `Trigger price (₹${this.triggerPrice}) must be below LTP (₹${ltp}) for a LONG position.`;
      }
      if (!this.isLong && this.triggerPrice <= ltp) {
        return `Trigger price (₹${this.triggerPrice}) must be above LTP (₹${ltp}) for a SHORT position.`;
      }
    }
    if (this.orderType === 'SL') {
      if (!this.limitPrice || this.limitPrice <= 0) {
        return 'Limit price must be greater than 0 for SL limit orders.';
      }
      if (this.isLong && this.limitPrice > this.triggerPrice) {
        return 'For a SELL SL order, limit price cannot exceed trigger price.';
      }
      if (!this.isLong && this.limitPrice < this.triggerPrice) {
        return 'For a BUY SL order, limit price cannot be below trigger price.';
      }
    }
    return null;
  }

  submit(): void {
    const err = this.validationError();
    if (err) {
      this.apiError.set(err);
      return;
    }

    this.isSubmitting.set(true);
    this.apiError.set(null);

    const trigger = this.roundToTick(this.triggerPrice);
    const limit = this.orderType === 'SL' ? this.roundToTick(this.limitPrice) : 0;

    if (this.isModifyMode && this.data.existingOrder) {
      this.orderService
        .modifyOrder(this.data.existingOrder.orderId, {
          orderType: this.orderType,
          quantity: Math.floor(this.quantity),
          triggerPrice: trigger,
          price: limit,
          validity: 'DAY',
        })
        .subscribe({
          next: () => {
            this.isSubmitting.set(false);
            this.dialogRef.close(true);
          },
          error: (httpErr) => {
            this.isSubmitting.set(false);
            this.apiError.set(httpErr?.error?.message || 'Failed to update Stop Loss order.');
          },
        });
      return;
    }

    this.orderService
      .placePositionStopLoss({
        securityId: this.data.position.securityId,
        exchangeSegment: this.data.position.exchangeSegment,
        productType: this.data.position.productType,
        orderType: this.orderType,
        triggerPrice: trigger,
        price: this.orderType === 'SL' ? limit : undefined,
        slippagePercent: this.orderType === 'SL' && !this.useCustomLimit ? this.slippagePercent : undefined,
        quantity: Math.floor(this.quantity),
        validity: 'DAY',
      })
      .subscribe({
        next: () => {
          this.isSubmitting.set(false);
          this.dialogRef.close(true);
        },
        error: (httpErr) => {
          this.isSubmitting.set(false);
          this.apiError.set(httpErr?.error?.message || 'Failed to place Stop Loss order.');
        },
      });
  }

  cancelExistingSl(): void {
    if (!this.data.existingOrder) return;
    this.isSubmitting.set(true);
    this.apiError.set(null);

    this.orderService.cancelOrder(this.data.existingOrder.orderId).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.dialogRef.close(true);
      },
      error: (httpErr) => {
        this.isSubmitting.set(false);
        this.apiError.set(httpErr?.error?.message || 'Failed to cancel Stop Loss order.');
      },
    });
  }
}
