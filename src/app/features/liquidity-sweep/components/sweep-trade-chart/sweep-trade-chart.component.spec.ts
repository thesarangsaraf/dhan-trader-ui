import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  SweepTradeChartComponent,
  buildAllSetupsMarkers,
  buildSweepChartMarkers,
  selectTradeCandles,
} from './sweep-trade-chart.component';
import {
  OrderBlockRectanglePrimitive,
  ReferenceRayPrimitive,
  computeHorizontalRayPixels,
  computeOrderBlockRectPixels,
} from './order-block-rectangle.primitive';
import { HistoricalDataService } from '../../../../core/api/historical-data.service';
import { HistoricalCandle } from '../../../../core/models/historical-data.models';
import {
  HistoricalSweepBacktestResponse,
  HistoricalSweepSetup,
} from '../../../../core/models/liquidity-sweep.models';

function istEpoch(dateStr: string, hh: number, mm: number): number {
  const h = String(hh).padStart(2, '0');
  const m = String(mm).padStart(2, '0');
  return Math.floor(new Date(`${dateStr}T${h}:${m}:00+05:30`).getTime() / 1000);
}

function makeBar(dateStr: string, hh: number, mm: number, open: number, high: number, low: number, close: number): HistoricalCandle {
  const h = String(hh).padStart(2, '0');
  const m = String(mm).padStart(2, '0');
  return {
    epoch: istEpoch(dateStr, hh, mm),
    timestampIST: `${dateStr}T${h}:${m}:00`,
    open,
    high,
    low,
    close,
    volume: 100,
  };
}

describe('SweepTradeChartComponent', () => {
  const sampleSetup: HistoricalSweepSetup = {
    id: 'HIST-20251103-NIFTY50-BUY',
    dateIst: '2025-11-03',
    index: 'NIFTY50',
    symbol: 'NIFTY 50',
    side: 'BUY',
    referenceMode: 'PDH_PDL',
    referenceDateIst: '2025-10-31',
    referenceLevel: 25711.2,
    sweepCandle: {
      epoch: istEpoch('2025-11-03', 9, 15),
      timeIst: '2025-11-03 09:15 IST',
      open: 25696.85,
      high: 25738.75,
      low: 25659.2,
      close: 25687.85,
      isGreen: false,
      isRed: true,
    },
    orderBlockCandle: {
      epoch: istEpoch('2025-11-03', 9, 30),
      timeIst: '2025-11-03 09:30 IST',
      open: 25677.7,
      high: 25677.7,
      low: 25645.5,
      close: 25666.95,
      isGreen: false,
      isRed: true,
    },
    impulseCandle: {
      epoch: istEpoch('2025-11-03', 9, 35),
      timeIst: '2025-11-03 09:35 IST',
      open: 25667.7,
      high: 25709.7,
      low: 25662.15,
      close: 25709.7,
      isGreen: true,
      isRed: false,
    },
    entryCandle: {
      epoch: istEpoch('2025-11-04', 10, 15),
      timeIst: '2025-11-04 10:15 IST',
      open: 25697.9,
      high: 25698.0,
      low: 25673.9,
      close: 25683.95,
      isGreen: false,
      isRed: true,
    },
    exitCandle: {
      epoch: istEpoch('2025-11-04', 11, 30),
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
  };

  const secondSetup: HistoricalSweepSetup = {
    id: 'HIST-20251106-NIFTY50-SELL',
    dateIst: '2025-11-06',
    index: 'NIFTY50',
    symbol: 'NIFTY 50',
    side: 'SELL',
    referenceMode: 'PDH_PDL',
    referenceDateIst: '2025-11-04',
    referenceLevel: 25787.4,
    sweepCandle: {
      epoch: istEpoch('2025-11-06', 9, 15),
      timeIst: '2025-11-06 09:15 IST',
      open: 25590,
      high: 25610,
      low: 25570,
      close: 25600,
      isGreen: true,
      isRed: false,
    },
    orderBlockCandle: null,
    impulseCandle: null,
    entryCandle: null,
    exitCandle: null,
    status: 'NO_RETEST',
    exitReason: null,
    entryPrice: null,
    stopLossPrice: null,
    exitPrice: null,
    entryDateIst: null,
    eodClosePrice: null,
    pnlPts: null,
    maxFavorableMovePts: null,
    maxAdverseMovePts: null,
    isWin: null,
  };

  const sampleCandles: HistoricalCandle[] = [
    makeBar('2025-10-30', 9, 15, 25950, 26000, 25900, 25960),
    makeBar('2025-10-31', 9, 15, 25900, 25953.75, 25750, 25800),
    makeBar('2025-10-31', 15, 15, 25715.65, 25728.4, 25711.2, 25713.35),
    makeBar('2025-11-03', 9, 15, 25696.85, 25738.75, 25659.2, 25687.85),
    makeBar('2025-11-03', 9, 30, 25677.7, 25677.7, 25645.5, 25666.95),
    makeBar('2025-11-03', 9, 35, 25667.7, 25709.7, 25662.15, 25709.7),
    makeBar('2025-11-04', 10, 15, 25697.9, 25698.0, 25673.9, 25683.95),
    makeBar('2025-11-04', 11, 30, 25681.4, 25683.65, 25653.15, 25655.45),
    makeBar('2025-11-06', 9, 15, 25590, 25610, 25570, 25600),
  ];

  const sampleBacktestResult: HistoricalSweepBacktestResponse = {
    success: true,
    index: 'NIFTY50',
    symbol: 'NIFTY 50',
    mode: 'PDH_PDL',
    sideFilter: 'BOTH',
    cutoffTimeIst: '15:00',
    maxRetestDays: 5,
    stopLossPts: 12,
    maxSweepDistancePts: 40,
    fromMonth: '2025-10',
    toMonth: '2025-11',
    fromDate: null,
    toDate: null,
    customLevel: null,
    monthsRead: ['2025-10', '2025-11'],
    summary: {
      totalDaysEvaluated: 3,
      totalCandlesAnalyzed: 225,
      totalSweepsTriggered: 2,
      impulsesConfirmed: 1,
      entriesFilled: 1,
      stopLossHits: 1,
      eodExits: 0,
      noRetestCount: 1,
      expiredAtCutoff: 0,
      buySetups: 1,
      sellSetups: 1,
      winCount: 0,
      winRatePct: 0,
      totalPnlPts: -12,
      avgMaxFavorablePts: 40.2,
      avgMaxAdversePts: 12,
    },
    setups: [sampleSetup, secondSetup],
  };

  it('selectTradeCandles shows only 2 days (ref + sweep) for same-day or no retest, and adds entry day only if retested later', () => {
    // 1. Later-day retest: reference day (2025-10-31) + sweep day (2025-11-03) + entry day (2025-11-04)
    const laterRetest = selectTradeCandles(sampleCandles, sampleSetup);
    expect(laterRetest.dates).toEqual(['2025-10-31', '2025-11-03', '2025-11-04']);
    expect(laterRetest.candles.length).toBe(7);
    expect(laterRetest.candles.some((c) => c.timestampIST.startsWith('2025-10-30'))).toBe(false);
    expect(laterRetest.candles.some((c) => c.timestampIST.startsWith('2025-11-06'))).toBe(false);

    // 2. Same-day retest: strictly 2 days (2025-10-31 and 2025-11-03), does not include 2025-11-04
    const sameDaySetup: HistoricalSweepSetup = {
      ...sampleSetup,
      entryDateIst: '2025-11-03',
    };
    const sameDayRes = selectTradeCandles(sampleCandles, sameDaySetup);
    expect(sameDayRes.dates).toEqual(['2025-10-31', '2025-11-03']);
    expect(sameDayRes.candles.some((c) => c.timestampIST.startsWith('2025-11-04'))).toBe(false);

    // 3. No retest: strictly 2 days (referenceDateIst + dateIst)
    const noRetestRes = selectTradeCandles(sampleCandles, secondSetup);
    expect(noRetestRes.dates).toEqual(['2025-11-04', '2025-11-06']);
  });

  it('buildSweepChartMarkers produces sorted markers for PDL, Sweep, OB, Impulse, Entry, and SL Hit', () => {
    const sliced = selectTradeCandles(sampleCandles, sampleSetup);
    const markers = buildSweepChartMarkers(sliced.candles, sampleSetup);

    expect(markers.map((m) => m.text)).toEqual([
      'PDL 25711.20',
      'SWEEP',
      'OB H 25677.70',
      'IMPULSE',
      'ENTRY 25677.70',
      'SL HIT 25665.70',
    ]);
    for (let i = 1; i < markers.length; i++) {
      expect(Number(markers[i].time)).toBeGreaterThanOrEqual(Number(markers[i - 1].time));
    }
  });

  it('buildSweepChartMarkers adds an EOD marker when exitReason is EOD_CLOSE', () => {
    const eodSetup: HistoricalSweepSetup = {
      ...sampleSetup,
      status: 'EOD_EXIT',
      exitReason: 'EOD_CLOSE',
      exitPrice: 25740.5,
      eodClosePrice: 25740.5,
      pnlPts: 62.8,
      isWin: true,
    };
    const sliced = selectTradeCandles(sampleCandles, eodSetup);
    const markers = buildSweepChartMarkers(sliced.candles, eodSetup);
    expect(markers.some((m) => m.text === 'EOD 25740.50')).toBe(true);
    expect(markers.some((m) => m.text.startsWith('SL HIT'))).toBe(false);
  });

  describe('OrderBlockRectangle geometry', () => {
    it('stops the OB rectangle at the retest candle when entryCandle exists', () => {
      const rect = computeOrderBlockRectPixels({
        rawX1: 240,
        rawX2: 360,
        hasRetest: true,
        rawYHigh: 120,
        rawYLow: 165,
        paneWidth: 960,
        paneHeight: 520,
        side: 'BUY',
      });

      expect(rect).not.toBeNull();
      expect(rect!.left).toBe(240);
      expect(rect!.right).toBe(360);
      expect(rect!.yTop).toBe(120);
      expect(rect!.yBottom).toBe(165);
      expect(rect!.drawLeftBorder).toBe(true);
      expect(rect!.drawRightBorder).toBe(true);
      expect(rect!.isExtendedToRight).toBe(false);
    });

    it('extends the OB rectangle only to the right edge of the chart when not retested', () => {
      const rect = computeOrderBlockRectPixels({
        rawX1: 420,
        rawX2: null,
        hasRetest: false,
        rawYHigh: 200,
        rawYLow: 245,
        paneWidth: 960,
        paneHeight: 520,
        side: 'SELL',
      });

      expect(rect).not.toBeNull();
      expect(rect!.left).toBe(420);
      expect(rect!.right).toBe(960);
      expect(rect!.drawLeftBorder).toBe(true);
      expect(rect!.drawRightBorder).toBe(false);
      expect(rect!.isExtendedToRight).toBe(true);
    });

    it('clips left edge without left border when panned past OB start and returns null if completely off-screen', () => {
      const clipped = computeOrderBlockRectPixels({
        rawX1: -80,
        rawX2: 180,
        hasRetest: true,
        rawYHigh: 100,
        rawYLow: 140,
        paneWidth: 960,
        paneHeight: 520,
        side: 'BUY',
      });

      expect(clipped).not.toBeNull();
      expect(clipped!.left).toBe(0);
      expect(clipped!.right).toBe(180);
      expect(clipped!.drawLeftBorder).toBe(false);
      expect(clipped!.drawRightBorder).toBe(true);

      const offscreen = computeOrderBlockRectPixels({
        rawX1: 980,
        rawX2: null,
        hasRetest: false,
        rawYHigh: 100,
        rawYLow: 140,
        paneWidth: 960,
        paneHeight: 520,
        side: 'BUY',
      });
      expect(offscreen).toBeNull();
    });
  });

  describe('ReferenceRay geometry', () => {
    it('starts at startEpoch and extends only to the right edge of the chart', () => {
      const ray = computeHorizontalRayPixels({
        rawX1: 210,
        rawY: 180,
        paneWidth: 960,
        paneHeight: 520,
        color: '#F59E0B',
        label: 'PDL 25711.20',
      });

      expect(ray).not.toBeNull();
      expect(ray!.left).toBe(210);
      expect(ray!.right).toBe(960);
      expect(ray!.y).toBe(180);
      expect(ray!.drawLabel).toBe(true);
    });

    it('clips at x=0 when panned past start and returns null when off-screen right', () => {
      const pannedLeft = computeHorizontalRayPixels({
        rawX1: -120,
        rawY: 200,
        paneWidth: 960,
        paneHeight: 520,
        color: '#F59E0B',
        label: 'PDL 25711.20',
      });
      expect(pannedLeft).not.toBeNull();
      expect(pannedLeft!.left).toBe(0);
      expect(pannedLeft!.right).toBe(960);
      expect(pannedLeft!.drawLabel).toBe(false);

      const offscreenRight = computeHorizontalRayPixels({
        rawX1: 980,
        rawY: 200,
        paneWidth: 960,
        paneHeight: 520,
        color: '#F59E0B',
        label: 'PDL 25711.20',
      });
      expect(offscreenRight).toBeNull();
    });
  });

  it('buildAllSetupsMarkers plots numbered entry, exit, and unfilled markers across full history', () => {
    const markers = buildAllSetupsMarkers(sampleCandles, [sampleSetup, secondSetup]);
    expect(markers.map((m) => m.text)).toEqual([
      '#1 BUY 25678',
      '#1 SL -12',
      '#2 NO RETEST',
    ]);
  });

  describe('component rendering', () => {
    let fixture: ComponentFixture<SweepTradeChartComponent>;
    let component: SweepTradeChartComponent;

    const mockHistoricalDataService = {
      getCandles: vi.fn(() =>
        of({
          success: true,
          symbol: 'NIFTY 50',
          timeframe: '5m',
          monthsRead: ['2025-10', '2025-11'],
          count: sampleCandles.length,
          candles: sampleCandles,
        }),
      ),
      getBankNiftyCandles: vi.fn(),
    };

    beforeEach(async () => {
      vi.clearAllMocks();
      await TestBed.configureTestingModule({
        imports: [SweepTradeChartComponent],
        providers: [
          provideNoopAnimations(),
          { provide: HistoricalDataService, useValue: mockHistoricalDataService },
        ],
      }).compileComponents();

      fixture = TestBed.createComponent(SweepTradeChartComponent);
      component = fixture.componentInstance;
    });

    it('opens in fullscreen by default, switches trades via left/right buttons & arrow keys in single mode', () => {
      component.setup = sampleSetup;
      component.setups = [sampleSetup, secondSetup];
      component.mode = 'single';
      component.backtestResult = sampleBacktestResult;
      component.ngOnChanges({
        setup: { currentValue: sampleSetup, previousValue: null, firstChange: true, isFirstChange: () => true },
        setups: { currentValue: [sampleSetup, secondSetup], previousValue: null, firstChange: true, isFirstChange: () => true },
        mode: { currentValue: 'single', previousValue: null, firstChange: true, isFirstChange: () => true },
        backtestResult: { currentValue: sampleBacktestResult, previousValue: null, firstChange: true, isFirstChange: () => true },
      });
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(component.isFullscreen()).toBe(true);
      expect(el.querySelector('.chart-modal-dialog.fullscreen')).toBeTruthy();

      expect(mockHistoricalDataService.getCandles).toHaveBeenCalled();
      expect(component.loadedCandleCount()).toBe(7);
      expect(component.loadedRangeLabel()).toContain('2025-10-31 to 2025-11-04 (3d)');
      expect(el.textContent).toContain('1 / 2');
      expect(el.textContent).toContain('25,711.20');
      expect(el.textContent).toContain('25,677.70');
      expect(el.textContent).toContain('25,665.70');

      const nextBtn = el.querySelector('button[aria-label="Next trade"]') as HTMLButtonElement | null;
      const prevBtn = el.querySelector('button[aria-label="Previous trade"]') as HTMLButtonElement | null;
      expect(nextBtn).toBeTruthy();
      expect(prevBtn).toBeTruthy();

      nextBtn!.click();
      fixture.detectChanges();
      expect(component.focusedSetupIndex()).toBe(1);
      expect(component.activeSetup()?.id).toBe(secondSetup.id);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
      fixture.detectChanges();
      expect(component.focusedSetupIndex()).toBe(0);
      expect(component.activeSetup()?.id).toBe(sampleSetup.id);

      component.switchMode('all');
      fixture.detectChanges();
      expect(component.isAllMode()).toBe(true);
      expect(component.loadedCandleCount()).toBe(9);
      expect(el.textContent).toContain('All Suggestions (2)');
      expect(el.textContent).toContain('Setups: 2');

      component.stepFocusedSetup(1);
      expect(component.focusedSetupIndex()).toBe(1);
    });

    it('attaches OrderBlockRectanglePrimitive + right-only ReferenceRayPrimitive and supports vertical price scroll', () => {
      const createdPriceLines: any[] = [];
      const attachedPrimitives: any[] = [];
      let seriesOptions: any = null;
      let priceScaleAutoScale = true;
      let priceRange = { from: 25600, to: 25800 };
      const setVisiblePriceRangeSpy = vi.fn((r: { from: number; to: number }) => {
        priceScaleAutoScale = false;
        priceRange = r;
      });
      const applyPriceScaleOptionsSpy = vi.fn((opts: any) => {
        if (typeof opts?.autoScale === 'boolean') {
          priceScaleAutoScale = opts.autoScale;
        }
      });

      const mockSeries = {
        setData: vi.fn(),
        createPriceLine: vi.fn((opts: any) => {
          createdPriceLines.push(opts);
          return { opts };
        }),
        removePriceLine: vi.fn(),
        attachPrimitive: vi.fn((p: any) => {
          attachedPrimitives.push(p);
          p.attached?.({
            chart: mockChart,
            series: mockSeries,
            requestUpdate: vi.fn(),
          });
        }),
        detachPrimitive: vi.fn(),
        priceToCoordinate: vi.fn((p: number) => 500 - (p - 25600)),
      };
      const mockChart = {
        addSeries: vi.fn((_type: any, opts: any) => {
          seriesOptions = opts;
          return mockSeries;
        }),
        subscribeCrosshairMove: vi.fn(),
        timeScale: vi.fn(() => ({
          fitContent: vi.fn(),
          setVisibleRange: vi.fn(),
          getVisibleLogicalRange: vi.fn(() => ({ from: 0, to: 10 })),
          setVisibleLogicalRange: vi.fn(),
          timeToCoordinate: vi.fn((t: number) => (t === sampleSetup.orderBlockCandle!.epoch ? 300 : 480)),
        })),
        priceScale: vi.fn(() => ({
          applyOptions: applyPriceScaleOptionsSpy,
          options: () => ({ autoScale: priceScaleAutoScale }),
          width: () => 70,
          getVisibleRange: () => priceRange,
          setVisibleRange: setVisiblePriceRangeSpy,
        })),
        applyOptions: vi.fn(),
        remove: vi.fn(),
      };

      const originalMatchMedia = window.matchMedia;
      window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as any;
      try {
        vi.spyOn(component as any, 'makeChart').mockReturnValue(mockChart);
        vi.spyOn(component as any, 'attachSeriesMarkers').mockImplementation(() => {});

        fixture.detectChanges();
        component.setup = sampleSetup;
        component.setups = [sampleSetup];
        component.mode = 'single';
        component.ngOnChanges({
          setup: { currentValue: sampleSetup, previousValue: null, firstChange: true, isFirstChange: () => true },
          setups: { currentValue: [sampleSetup], previousValue: null, firstChange: true, isFirstChange: () => true },
          mode: { currentValue: 'single', previousValue: null, firstChange: true, isFirstChange: () => true },
        });
        fixture.detectChanges();

        // Series priceLineVisible disabled so last-price dotted line does not extend left
        expect(seriesOptions?.priceLineVisible).toBe(false);
        expect(seriesOptions?.lastValueVisible).toBe(true);

        // Zero full-width createPriceLine lines (reference line uses right-only ReferenceRayPrimitive)
        expect(createdPriceLines.length).toBe(0);

        expect(attachedPrimitives.length).toBe(2);
        const obPrim = attachedPrimitives[0] as OrderBlockRectanglePrimitive;
        const rayPrim = attachedPrimitives[1] as ReferenceRayPrimitive;
        expect(obPrim).toBeInstanceOf(OrderBlockRectanglePrimitive);
        expect(rayPrim).toBeInstanceOf(ReferenceRayPrimitive);
        expect((obPrim as any).box).toEqual({
          startEpoch: sampleSetup.orderBlockCandle!.epoch,
          endEpoch: sampleSetup.entryCandle!.epoch,
          high: sampleSetup.orderBlockCandle!.high,
          low: sampleSetup.orderBlockCandle!.low,
          side: 'BUY',
        });
        expect((rayPrim as any).config).toMatchObject({
          price: sampleSetup.referenceLevel,
          label: 'PDL 25711.20',
        });

        // Wheel over right price axis scales price vertically and turns off autoScale
        const containerEl = (component as any).chartContainerRef.nativeElement as HTMLDivElement;
        vi.spyOn(containerEl, 'getBoundingClientRect').mockReturnValue({
          left: 0,
          top: 0,
          width: 1000,
          height: 600,
          right: 1000,
          bottom: 600,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        });
        containerEl.dispatchEvent(
          new WheelEvent('wheel', {
            clientX: 960,
            clientY: 300,
            deltaY: -100,
            cancelable: true,
          }),
        );
        expect(setVisiblePriceRangeSpy).toHaveBeenCalled();
        expect(component.isAutoScale()).toBe(false);

        // Auto toggle restores autoScale
        component.toggleAutoScale();
        expect(component.isAutoScale()).toBe(true);

        // Vertical mouse drag on chart canvas unlocks autoScale and pans price vertically
        setVisiblePriceRangeSpy.mockClear();
        containerEl.dispatchEvent(new MouseEvent('mousedown', { button: 0, clientX: 400, clientY: 300 }));
        window.dispatchEvent(new MouseEvent('mousemove', { clientX: 400, clientY: 340 }));
        window.dispatchEvent(new MouseEvent('mouseup'));
        expect(setVisiblePriceRangeSpy).toHaveBeenCalled();
        expect(component.isAutoScale()).toBe(false);
      } finally {
        window.matchMedia = originalMatchMedia;
      }
    });
  });
});
