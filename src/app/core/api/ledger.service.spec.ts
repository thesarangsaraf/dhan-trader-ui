import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { LedgerService } from './ledger.service';

describe('LedgerService', () => {
  let service: LedgerService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [LedgerService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(LedgerService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('should load and filter ledger entries', () => {
    service.loadLedger({ financialYear: '2026-2027' });
    expect(service.isLoading()).toBe(true);

    const req = httpTesting.expectOne('/api/ledger?financialYear=2026-2027');
    expect(req.request.method).toBe('GET');
    req.flush({
      financialYear: '2026-2027',
      fromDate: '2026-04-01',
      toDate: '2026-12-02',
      isCurrent: true,
      availableFinancialYears: [],
      summary: {
        totalEntries: 2,
        totalCredits: 50000,
        totalDebits: 15.93,
        netFlow: 49984.07,
        totalPayins: 50000,
        totalPayouts: 0,
        totalSettlementNet: 0,
        totalAccountCharges: 15.93,
        openingBalance: 0,
        closingBalance: 49984.07,
      },
      entries: [
        {
          voucherNumber: 'DP-1',
          voucherDate: '2026-05-12',
          voucherDesc: 'DP Charge',
          narration: 'DP Charges for Equity Sale',
          exchange: 'NSE',
          debit: 15.93,
          credit: 0,
          runbal: 49984.07,
          netAmount: -15.93,
          category: 'CHARGES_FEES',
        },
        {
          voucherNumber: 'REC-1',
          voucherDate: '2026-05-01',
          voucherDesc: 'Receipt',
          narration: 'UPI Pay-In',
          exchange: 'NSE',
          debit: 0,
          credit: 50000,
          runbal: 50000,
          netAmount: 50000,
          category: 'PAYIN',
        },
      ],
    });

    expect(service.isLoading()).toBe(false);
    expect(service.entries().length).toBe(2);
    expect(service.summary()?.totalAccountCharges).toBe(15.93);

    service.selectedCategory.set('CHARGES_FEES');
    expect(service.filteredEntries().length).toBe(1);
    expect(service.filteredEntries()[0].voucherNumber).toBe('DP-1');
  });
});
