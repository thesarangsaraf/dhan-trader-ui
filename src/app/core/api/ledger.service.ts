import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { catchError, of, tap } from 'rxjs';
import {
  FinancialYearOption,
  LedgerEntry,
  LedgerEntryCategory,
  LedgerQuery,
  LedgerReportResponse,
  LedgerSummary,
} from '../models/trade.models';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class LedgerService {
  private readonly http = inject(HttpClient);

  readonly entries = signal<LedgerEntry[]>([]);
  readonly summary = signal<LedgerSummary | null>(null);
  readonly financialYears = signal<FinancialYearOption[]>([]);
  readonly selectedFinancialYear = signal<string>('');
  readonly fromDate = signal<string>('');
  readonly toDate = signal<string>('');
  readonly isCurrent = signal<boolean>(true);

  readonly isLoading = signal<boolean>(false);
  readonly error = signal<string | null>(null);

  readonly searchQuery = signal<string>('');
  readonly selectedCategory = signal<'ALL' | LedgerEntryCategory>('ALL');

  readonly filteredEntries = computed(() => {
    let list = this.entries();
    const query = this.searchQuery().trim().toLowerCase();
    const cat = this.selectedCategory();

    if (cat !== 'ALL') {
      list = list.filter((e) => e.category === cat);
    }

    if (query) {
      list = list.filter(
        (e) =>
          (e.narration || '').toLowerCase().includes(query) ||
          (e.voucherDesc || '').toLowerCase().includes(query) ||
          (e.voucherNumber || '').toLowerCase().includes(query) ||
          (e.exchange || '').toLowerCase().includes(query)
      );
    }

    return list;
  });

  loadLedger(query?: LedgerQuery): void {
    this.isLoading.set(true);
    this.error.set(null);

    let params = new HttpParams();
    if (query?.financialYear) {
      params = params.set('financialYear', query.financialYear);
    }
    if (query?.fromDate) {
      params = params.set('fromDate', query.fromDate);
    }
    if (query?.toDate) {
      params = params.set('toDate', query.toDate);
    }

    this.http
      .get<LedgerReportResponse>('/api/ledger', { params })
      .pipe(
        tap((res) => {
          this.isLoading.set(false);
          this.error.set(null);
          if (res) {
            this.entries.set(res.entries || []);
            this.summary.set(res.summary || null);
            if (res.availableFinancialYears?.length) {
              this.financialYears.set(res.availableFinancialYears);
            }
            if (res.financialYear) {
              this.selectedFinancialYear.set(res.financialYear);
            }
            if (res.fromDate) this.fromDate.set(res.fromDate);
            if (res.toDate) this.toDate.set(res.toDate);
            this.isCurrent.set(Boolean(res.isCurrent));
          }
        }),
        catchError((err) => {
          this.isLoading.set(false);
          const msg =
            err.error?.message ||
            `Failed to load account ledger (${environment.apiUrl})`;
          this.error.set(msg);
          return of(null);
        })
      )
      .subscribe();
  }

  refresh(): void {
    const fy = this.selectedFinancialYear();
    this.loadLedger(fy ? { financialYear: fy } : undefined);
  }
}
