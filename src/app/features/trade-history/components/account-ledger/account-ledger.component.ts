import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LedgerService } from '../../../../core/api/ledger.service';
import { TradeService } from '../../../../core/api/trade.service';
import { LedgerEntryCategory } from '../../../../core/models/trade.models';
import { SectionErrorComponent } from '../../../../shared/components/section-error/section-error.component';
import { CurrencyInrPipe } from '../../../../shared/pipes/currency-inr.pipe';

@Component({
  selector: 'app-account-ledger',
  standalone: true,
  imports: [CommonModule, FormsModule, MatTooltipModule, SectionErrorComponent, CurrencyInrPipe],
  template: `
    <div class="ledger-root">
      <!-- Info Note clarifying Trade Charges vs Account Ledger -->
      <div class="ledger-info-banner">
        <span class="material-symbols-rounded info-ico">info</span>
        <div class="info-body">
          <strong>Account Ledger vs. Per-Trade Charges:</strong>
          <span>
            Dhan's Account Ledger records <strong>bank pay-ins, payouts, daily consolidated F&amp;O/Equity settlement bills</strong>,
            plus <strong>non-trade account charges</strong> (DP charges on demat sales, MTF/margin interest, AMC, auto-square-off fees).
            For exact per-trade <em>Brokerage, STT, GST, Stamp Duty &amp; SEBI fees</em>, view the <strong>Trade Book</strong> tab.
          </span>
        </div>
      </div>

      <!-- Filter & Date Range Toolbar -->
      <div class="ledger-toolbar">
        <div class="fy-group">
          <label for="ledgerFySelect" class="ctrl-lbl">Financial Year:</label>
          <select
            id="ledgerFySelect"
            class="ledger-select"
            [ngModel]="isCustomMode() ? 'CUSTOM' : ledgerService.selectedFinancialYear()"
            (ngModelChange)="onFyChange($event)"
          >
            <option
              *ngFor="let fy of ledgerService.financialYears().length ? ledgerService.financialYears() : tradeService.financialYears()"
              [value]="fy.value"
            >
              {{ fy.label }}
            </option>
            <option value="CUSTOM">Custom Date Range...</option>
          </select>
        </div>

        <div class="custom-dates" *ngIf="isCustomMode()">
          <input type="date" class="ledger-date" [(ngModel)]="customFrom" />
          <span class="date-sep">to</span>
          <input type="date" class="ledger-date" [(ngModel)]="customTo" />
          <button type="button" class="apply-btn" (click)="applyCustomRange()">Apply</button>
        </div>

        <div class="date-pill mono-val" *ngIf="ledgerService.fromDate() && ledgerService.toDate()">
          <span>{{ ledgerService.fromDate() }} &mdash; {{ ledgerService.toDate() }}</span>
        </div>

        <button
          type="button"
          class="refresh-ledger-btn"
          [disabled]="ledgerService.isLoading()"
          (click)="ledgerService.refresh()"
        >
          <span class="material-symbols-rounded" [class.spinning]="ledgerService.isLoading()">sync</span>
          <span>Refresh</span>
        </button>
      </div>

      <!-- Error State -->
      <app-section-error
        *ngIf="ledgerService.error() as err"
        title="Failed to Load Account Ledger"
        [message]="err"
        icon="account_balance"
        [showRetry]="true"
        (retry)="ledgerService.refresh()"
      ></app-section-error>

      <!-- Summary KPI Cards -->
      <div class="ledger-kpi-grid" *ngIf="ledgerService.summary() as sum">
        <div class="kpi-box">
          <span class="kpi-lbl">Closing Ledger Balance</span>
          <span class="kpi-val mono-val">
            {{ sum.closingBalance !== null ? (sum.closingBalance | currencyInr : false) : '--' }}
          </span>
          <span class="kpi-sub mono-val">
            Opening: {{ sum.openingBalance !== null ? (sum.openingBalance | currencyInr : false) : '--' }}
          </span>
        </div>

        <div class="kpi-box">
          <span class="kpi-lbl">Pay-Ins / Payouts</span>
          <span class="kpi-val mono-val profit">
            +{{ sum.totalPayins | currencyInr : false }}
          </span>
          <span class="kpi-sub mono-val">
            Payouts: -{{ sum.totalPayouts | currencyInr : false }}
          </span>
        </div>

        <div class="kpi-box">
          <span class="kpi-lbl">Daily Settlement Bills (Net)</span>
          <span
            class="kpi-val mono-val"
            [ngClass]="sum.totalSettlementNet >= 0 ? 'profit' : 'loss'"
          >
            {{ sum.totalSettlementNet | currencyInr : true }}
          </span>
          <span class="kpi-sub">Consolidated MTM &amp; obligations</span>
        </div>

        <div class="kpi-box">
          <span class="kpi-lbl">Account Fees &amp; DP Charges</span>
          <span class="kpi-val mono-val loss">
            {{ sum.totalAccountCharges | currencyInr : false }}
          </span>
          <span class="kpi-sub">DP charges, interest, AMC &amp; fees</span>
        </div>
      </div>

      <!-- Category Filter & Search Bar -->
      <div class="ledger-table-card">
        <div class="table-controls">
          <div class="search-wrap">
            <span class="material-symbols-rounded search-ico">search</span>
            <input
              type="text"
              class="search-input"
              placeholder="Search narration, voucher no., exchange..."
              [ngModel]="ledgerService.searchQuery()"
              (ngModelChange)="ledgerService.searchQuery.set($event)"
            />
          </div>

          <div class="cat-pills">
            <button
              type="button"
              class="cat-pill"
              [class.active]="ledgerService.selectedCategory() === 'ALL'"
              (click)="ledgerService.selectedCategory.set('ALL')"
            >
              All ({{ ledgerService.entries().length }})
            </button>
            <button
              type="button"
              class="cat-pill"
              [class.active]="ledgerService.selectedCategory() === 'SETTLEMENT_BILL'"
              (click)="ledgerService.selectedCategory.set('SETTLEMENT_BILL')"
            >
              Bills &amp; MTM
            </button>
            <button
              type="button"
              class="cat-pill"
              [class.active]="ledgerService.selectedCategory() === 'CHARGES_FEES'"
              (click)="ledgerService.selectedCategory.set('CHARGES_FEES')"
            >
              Account Charges
            </button>
            <button
              type="button"
              class="cat-pill"
              [class.active]="ledgerService.selectedCategory() === 'PAYIN'"
              (click)="ledgerService.selectedCategory.set('PAYIN')"
            >
              Pay-Ins
            </button>
            <button
              type="button"
              class="cat-pill"
              [class.active]="ledgerService.selectedCategory() === 'PAYOUT'"
              (click)="ledgerService.selectedCategory.set('PAYOUT')"
            >
              Payouts
            </button>
          </div>
        </div>

        <!-- Ledger Table -->
        <div class="table-scroll" *ngIf="!ledgerService.isLoading() && ledgerService.filteredEntries().length > 0">
          <table class="ledger-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Voucher</th>
                <th>Category</th>
                <th>Narration</th>
                <th>Exchange</th>
                <th class="num-col">Debit (₹)</th>
                <th class="num-col">Credit (₹)</th>
                <th class="num-col">Running Bal (₹)</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let row of ledgerService.filteredEntries()">
                <td class="mono-val date-cell">{{ row.voucherDate || '--' }}</td>
                <td class="voucher-cell">
                  <span class="v-desc">{{ row.voucherDesc || 'Entry' }}</span>
                  <span class="v-num mono-val">{{ row.voucherNumber }}</span>
                </td>
                <td>
                  <span class="cat-badge" [ngClass]="row.category.toLowerCase()">
                    {{ formatCategory(row.category) }}
                  </span>
                </td>
                <td class="narration-cell">{{ row.narration || '--' }}</td>
                <td class="mono-val">{{ row.exchange || '--' }}</td>
                <td class="num-col mono-val loss">
                  {{ row.debit > 0 ? (row.debit | currencyInr : false) : '--' }}
                </td>
                <td class="num-col mono-val profit">
                  {{ row.credit > 0 ? (row.credit | currencyInr : false) : '--' }}
                </td>
                <td class="num-col mono-val bal-cell">
                  {{ row.runbal | currencyInr : false }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Loading -->
        <div class="ledger-state" *ngIf="ledgerService.isLoading()">
          <span class="material-symbols-rounded spinning">sync</span>
          <span>Loading Dhan account ledger...</span>
        </div>

        <!-- Empty -->
        <div
          class="ledger-state"
          *ngIf="!ledgerService.isLoading() && !ledgerService.error() && ledgerService.filteredEntries().length === 0"
        >
          <span class="material-symbols-rounded">receipt_long</span>
          <span>No ledger entries found for the selected filter or period.</span>
        </div>
      </div>
    </div>
  `,
  styles: [
    `
      .ledger-root {
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .ledger-info-banner {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: 12px 14px;
        border-radius: 10px;
        background: rgba(0, 210, 196, 0.08);
        border: 1px solid rgba(0, 210, 196, 0.25);
        font-size: 0.8125rem;
      }
      .info-ico {
        color: var(--dhan-cyan);
        font-size: 20px;
        margin-top: 2px;
      }
      .info-body {
        display: flex;
        flex-direction: column;
        gap: 2px;
        color: var(--text-secondary);
      }
      .info-body strong {
        color: var(--text-primary);
      }
      .ledger-toolbar {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px;
        background: var(--bg-card);
        border: 1px solid var(--border-subtle);
        border-radius: 12px;
        padding: 12px 16px;
      }
      .fy-group {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .ctrl-lbl {
        font-size: 0.75rem;
        color: var(--text-muted);
        font-weight: 600;
      }
      .ledger-select,
      .ledger-date {
        background: var(--bg-surface);
        color: var(--text-primary);
        border: 1px solid var(--border-medium);
        border-radius: 8px;
        padding: 6px 10px;
        font-size: 0.8125rem;
      }
      .custom-dates {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .date-sep {
        font-size: 0.75rem;
        color: var(--text-muted);
      }
      .apply-btn,
      .refresh-ledger-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 6px 12px;
        border-radius: 8px;
        border: 1px solid var(--border-medium);
        background: var(--bg-surface);
        color: var(--text-primary);
        font-size: 0.8125rem;
        font-weight: 600;
        cursor: pointer;
      }
      .apply-btn {
        border-color: var(--dhan-cyan);
        color: var(--dhan-cyan);
      }
      .date-pill {
        margin-left: auto;
        font-size: 0.75rem;
        color: var(--text-muted);
        padding: 4px 10px;
        border-radius: 999px;
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
      }
      .ledger-kpi-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
        gap: 12px;
      }
      .kpi-box {
        background: var(--bg-card);
        border: 1px solid var(--border-subtle);
        border-radius: 12px;
        padding: 14px 16px;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .kpi-lbl {
        font-size: 0.6875rem;
        text-transform: uppercase;
        color: var(--text-muted);
        font-weight: 700;
      }
      .kpi-val {
        font-size: 1.15rem;
        font-weight: 800;
        color: var(--text-primary);
      }
      .kpi-sub {
        font-size: 0.75rem;
        color: var(--text-muted);
      }
      .profit {
        color: var(--color-profit);
      }
      .loss {
        color: var(--color-loss);
      }
      .ledger-table-card {
        background: var(--bg-card);
        border: 1px solid var(--border-subtle);
        border-radius: 12px;
        padding: 14px 16px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .table-controls {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 10px;
      }
      .search-wrap {
        position: relative;
        flex: 1;
        min-width: 220px;
      }
      .search-ico {
        position: absolute;
        left: 10px;
        top: 50%;
        transform: translateY(-50%);
        font-size: 18px;
        color: var(--text-muted);
      }
      .search-input {
        width: 100%;
        padding: 8px 12px 8px 34px;
        border-radius: 8px;
        border: 1px solid var(--border-medium);
        background: var(--bg-surface);
        color: var(--text-primary);
        font-size: 0.8125rem;
        box-sizing: border-box;
      }
      .cat-pills {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
      }
      .cat-pill {
        padding: 5px 10px;
        border-radius: 999px;
        border: 1px solid var(--border-medium);
        background: var(--bg-surface);
        color: var(--text-secondary);
        font-size: 0.75rem;
        font-weight: 600;
        cursor: pointer;
      }
      .cat-pill.active {
        border-color: var(--dhan-cyan);
        background: rgba(0, 210, 196, 0.14);
        color: var(--dhan-cyan);
      }
      .table-scroll {
        overflow-x: auto;
      }
      .ledger-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.8125rem;
      }
      .ledger-table th,
      .ledger-table td {
        padding: 10px 10px;
        border-bottom: 1px solid var(--border-subtle);
        text-align: left;
      }
      .ledger-table th {
        font-size: 0.6875rem;
        text-transform: uppercase;
        color: var(--text-muted);
        font-weight: 700;
      }
      .num-col {
        text-align: right !important;
        white-space: nowrap;
      }
      .date-cell {
        white-space: nowrap;
        color: var(--text-secondary);
      }
      .voucher-cell {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .v-desc {
        font-weight: 600;
      }
      .v-num {
        font-size: 0.6875rem;
        color: var(--text-muted);
      }
      .narration-cell {
        max-width: 340px;
        color: var(--text-secondary);
      }
      .bal-cell {
        font-weight: 700;
        color: var(--text-primary);
      }
      .cat-badge {
        display: inline-block;
        padding: 2px 7px;
        border-radius: 6px;
        font-size: 0.6875rem;
        font-weight: 700;
        white-space: nowrap;
        background: var(--bg-surface);
        color: var(--text-secondary);
      }
      .cat-badge.payin {
        background: rgba(16, 185, 129, 0.14);
        color: var(--color-profit);
      }
      .cat-badge.payout {
        background: rgba(245, 158, 11, 0.14);
        color: #f59e0b;
      }
      .cat-badge.charges_fees {
        background: rgba(244, 63, 94, 0.14);
        color: var(--color-loss);
      }
      .cat-badge.settlement_bill {
        background: rgba(0, 210, 196, 0.12);
        color: var(--dhan-cyan);
      }
      .ledger-state {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        padding: 28px;
        color: var(--text-muted);
        font-size: 0.875rem;
      }
      .spinning {
        animation: spin 0.9s linear infinite;
      }
      @keyframes spin {
        100% {
          transform: rotate(360deg);
        }
      }
    `,
  ],
})
export class AccountLedgerComponent implements OnInit {
  readonly ledgerService = inject(LedgerService);
  readonly tradeService = inject(TradeService);

  readonly isCustomMode = signal<boolean>(false);
  customFrom = '';
  customTo = '';

  ngOnInit(): void {
    if (this.ledgerService.entries().length === 0 && !this.ledgerService.isLoading()) {
      const activeFy = this.tradeService.selectedFinancialYear();
      this.ledgerService.loadLedger(activeFy ? { financialYear: activeFy } : undefined);
    }
  }

  onFyChange(val: string): void {
    if (val === 'CUSTOM') {
      this.isCustomMode.set(true);
      if (!this.customFrom) this.customFrom = this.ledgerService.fromDate();
      if (!this.customTo) this.customTo = this.ledgerService.toDate();
    } else {
      this.isCustomMode.set(false);
      this.ledgerService.loadLedger({ financialYear: val });
    }
  }

  applyCustomRange(): void {
    if (this.customFrom && this.customTo) {
      this.ledgerService.loadLedger({ fromDate: this.customFrom, toDate: this.customTo });
    }
  }

  formatCategory(cat: LedgerEntryCategory): string {
    switch (cat) {
      case 'PAYIN':
        return 'Pay-In';
      case 'PAYOUT':
        return 'Payout';
      case 'CHARGES_FEES':
        return 'Fee / Charge';
      case 'SETTLEMENT_BILL':
        return 'Bill / MTM';
      default:
        return 'Other';
    }
  }
}
