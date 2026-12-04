import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { LiquiditySweepComponent } from './liquidity-sweep.component';
import { LiquiditySweepService } from '../../core/api/liquidity-sweep.service';
import { HistoricalDataService } from '../../core/api/historical-data.service';
import {
  AvailableHistoricalDataset,
  HistoricalSweepBacktestResponse,
} from '../../core/models/liquidity-sweep.models';

describe('LiquiditySweepComponent (Historic Data Test)', () => {
  let fixture: ComponentFixture<LiquiditySweepComponent>;
  let component: LiquiditySweepComponent;

  const mockSweepService = {
    datasets: signal<AvailableHistoricalDataset[]>([
      {
        index: 'NIFTY50',
        symbol: 'NIFTY 50',
        storedInFirestore: true,
        totalCandles: 1500,
        firstMonth: '2025-10',
        lastMonth: '2025-11',
        months: ['2025-10', '2025-11'],
        updatedAt: '2025-11-30T10:00:00.000Z',
      },
    ]),
    backtestResult: signal<HistoricalSweepBacktestResponse | null>(null),
    isLoadingDatasets: signal(false),
    isRunningBacktest: signal(false),
    errorMessage: signal<string | null>(null),
    loadAvailableDatasets: vi.fn(),
    runBacktest: vi.fn(),
  };

  const mockHistoricalDataService = {
    getCandles: vi.fn(() => of({ success: true, symbol: 'NIFTY 50', timeframe: '5m', monthsRead: ['2025-11'], count: 0, candles: [] })),
    getBankNiftyCandles: vi.fn(() => of({ success: true, symbol: 'BANK NIFTY', timeframe: '5m', monthsRead: ['2025-11'], count: 0, candles: [] })),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    mockSweepService.backtestResult.set(null);

    await TestBed.configureTestingModule({
      imports: [LiquiditySweepComponent],
      providers: [
        provideNoopAnimations(),
        { provide: LiquiditySweepService, useValue: mockSweepService },
        { provide: HistoricalDataService, useValue: mockHistoricalDataService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LiquiditySweepComponent);
    component = fixture.componentInstance;
  });

  it('should create and call loadAvailableDatasets on init', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
    expect(mockSweepService.loadAvailableDatasets).toHaveBeenCalled();
  });

  it('should call runBacktest with selected parameters including 12-pt stopLossPts', () => {
    fixture.detectChanges();
    component.fromDate = '2025-11-03';
    component.toDate = '2025-11-06';
    component.maxRetestDays = 5;
    component.stopLossPts = 12;
    component.runTest();
    expect(mockSweepService.runBacktest).toHaveBeenCalledWith({
      index: 'NIFTY50',
      mode: 'PDH_PDL',
      side: 'BOTH',
      fromDate: '2025-11-03',
      toDate: '2025-11-06',
      cutoffTimeIst: '15:00',
      maxRetestDays: 5,
      stopLossPts: 12,
      maxSweepDistancePts: 40,
    });
  });

  it('should update default maxSweepDistancePts when switching to BANKNIFTY', () => {
    fixture.detectChanges();
    component.selectDataset('BANKNIFTY');
    expect(component.selectedIndex()).toBe('BANKNIFTY');
    expect(component.maxSweepDistancePts).toBe(100);
  });

  it('should render Order Block entry, 12-pt SL, and open trade chart on button click', () => {
    mockSweepService.backtestResult.set({
      success: true,
      index: 'NIFTY50',
      symbol: 'NIFTY 50',
      mode: 'PDH_PDL',
      sideFilter: 'BOTH',
      cutoffTimeIst: '15:00',
      maxRetestDays: 5,
      stopLossPts: 12,
      maxSweepDistancePts: 40,
      fromMonth: '2025-11',
      toMonth: '2025-11',
      fromDate: '2025-11-03',
      toDate: '2025-11-03',
      customLevel: null,
      monthsRead: ['2025-10', '2025-11'],
      summary: {
        totalDaysEvaluated: 1,
        totalCandlesAnalyzed: 75,
        totalSweepsTriggered: 1,
        impulsesConfirmed: 1,
        entriesFilled: 1,
        stopLossHits: 1,
        eodExits: 0,
        noRetestCount: 0,
        expiredAtCutoff: 0,
        buySetups: 1,
        sellSetups: 0,
        winCount: 0,
        winRatePct: 0,
        totalPnlPts: -12,
        avgMaxFavorablePts: 40.2,
        avgMaxAdversePts: 12,
      },
      setups: [
        {
          id: 'HIST-20251103-NIFTY50-BUY',
          dateIst: '2025-11-03',
          index: 'NIFTY50',
          symbol: 'NIFTY 50',
          side: 'BUY',
          referenceMode: 'PDH_PDL',
          referenceDateIst: '2025-10-31',
          referenceLevel: 25711.2,
          sweepCandle: {
            epoch: 1762141500,
            timeIst: '2025-11-03 09:15 IST',
            open: 25696.85,
            high: 25738.75,
            low: 25659.2,
            close: 25687.85,
            isGreen: false,
            isRed: true,
          },
          orderBlockCandle: {
            epoch: 1762142400,
            timeIst: '2025-11-03 09:30 IST',
            open: 25677.7,
            high: 25677.7,
            low: 25645.5,
            close: 25666.95,
            isGreen: false,
            isRed: true,
          },
          impulseCandle: {
            epoch: 1762142700,
            timeIst: '2025-11-03 09:35 IST',
            open: 25667.7,
            high: 25709.7,
            low: 25662.15,
            close: 25709.7,
            isGreen: true,
            isRed: false,
          },
          entryCandle: {
            epoch: 1762231500,
            timeIst: '2025-11-04 10:15 IST',
            open: 25697.9,
            high: 25698.0,
            low: 25673.9,
            close: 25683.95,
            isGreen: false,
            isRed: true,
          },
          exitCandle: {
            epoch: 1762236000,
            timeIst: '2025-11-04 11:30 IST',
            open: 25681.4,
            high: 25683.65,
            low: 25653.15,
            close: 25655.45,
            isGreen: false,
            isRed: true,
          },
          status: 'STOP_LOSS_HIT',
          exitReason: 'STOP_LOSS',
          entryPrice: 25677.7,
          stopLossPrice: 25665.7,
          exitPrice: 25665.7,
          entryDateIst: '2025-11-04',
          eodClosePrice: 25586.25,
          pnlPts: -12,
          maxFavorableMovePts: 40.2,
          maxAdverseMovePts: 12,
          isWin: false,
        },
      ],
    });

    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Backtest Results');
    expect(compiled.textContent).toContain('25,677.70');
    expect(compiled.textContent).toContain('25,665.70');
    expect(compiled.textContent).toContain('-12.00');

    const chartBtn = compiled.querySelector('.row-chart-btn') as HTMLButtonElement | null;
    expect(chartBtn).toBeTruthy();
    chartBtn?.click();
    fixture.detectChanges();
    expect(component.selectedSetup()?.id).toBe('HIST-20251103-NIFTY50-BUY');
    expect(component.chartMode()).toBe('single');
    expect(compiled.querySelector('app-sweep-trade-chart')).toBeTruthy();

    component.closeChart();
    fixture.detectChanges();
    const overallBtn = compiled.querySelector('.overall-chart-btn') as HTMLButtonElement | null;
    expect(overallBtn).toBeTruthy();
    overallBtn?.click();
    fixture.detectChanges();
    expect(component.chartMode()).toBe('all');
    expect(component.isChartOpen()).toBe(true);
    expect(compiled.querySelector('app-sweep-trade-chart')).toBeTruthy();
  });
});
