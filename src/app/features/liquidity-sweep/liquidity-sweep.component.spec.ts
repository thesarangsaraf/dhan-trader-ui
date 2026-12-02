import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { signal } from '@angular/core';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { LiquiditySweepComponent } from './liquidity-sweep.component';
import { LiquiditySweepService } from '../../core/api/liquidity-sweep.service';
import { UserAuthService } from '../../core/api/user-auth.service';
import { MatSnackBar } from '@angular/material/snack-bar';

describe('LiquiditySweepComponent', () => {
  let fixture: ComponentFixture<LiquiditySweepComponent>;
  let component: LiquiditySweepComponent;

  const mockSweepService = {
    activeWatches: signal<any[]>([]),
    historyWatches: signal<any[]>([]),
    schedulerStatus: signal<any>({
      jobId: 'liquidity-sweep-monitor',
      exists: false,
      state: 'NOT_FOUND',
      schedule: '1-56/5 9-15 * * 1-5',
      timeZone: 'Asia/Kolkata',
    }),
    tradedInstruments: signal([
      { symbolName: 'NIFTY', displayName: 'Nifty 50', securityId: '13', yahooSymbol: '^NSEI' },
    ]),
    webhookEndpoints: signal({
      generic: 'https://example.run.app/api/webhooks/liquidity-sweep',
      perInstrument: [
        {
          instrument: 'NIFTY',
          displayName: 'Nifty 50',
          buyUrl: 'https://example.run.app/api/webhooks/liquidity-sweep/NIFTY/BUY',
          sellUrl: 'https://example.run.app/api/webhooks/liquidity-sweep/NIFTY/SELL',
        },
      ],
    }),
    isLoading: signal(false),
    isChecking: signal(false),
    isSimulating: signal(false),
    isStoppingAll: signal(false),
    errorMessage: signal<string | null>(null),
    loadStatus: vi.fn(),
    checkNow: vi.fn(),
    simulateWebhook: vi.fn(),
    cancelWatch: vi.fn(),
    stopAll: vi.fn(),
    deleteWatch: vi.fn(),
  };

  const mockUserAuthService = {
    isAdmin: signal(true),
  };

  const mockSnackBar = {
    open: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    mockSweepService.activeWatches.set([]);
    mockSweepService.historyWatches.set([]);

    await TestBed.configureTestingModule({
      imports: [LiquiditySweepComponent],
      providers: [
        provideNoopAnimations(),
        { provide: LiquiditySweepService, useValue: mockSweepService },
        { provide: UserAuthService, useValue: mockUserAuthService },
        { provide: MatSnackBar, useValue: mockSnackBar },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LiquiditySweepComponent);
    component = fixture.componentInstance;
  });

  it('should create and call loadStatus on init', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
    expect(mockSweepService.loadStatus).toHaveBeenCalled();
  });

  it('should render empty state when no active monitors exist', () => {
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('No active liquidity sweep monitors');
  });

  it('should render active BUY watch cards with 5m candle details', () => {
    mockSweepService.activeWatches.set([
      {
        id: 'LSW-1',
        dateIst: '2026-11-27',
        instrument: 'NIFTY',
        displayName: 'Nifty 50',
        yahooSymbol: '^NSEI',
        securityId: '13',
        side: 'BUY',
        sideSource: 'PAYLOAD',
        sweptLevel: 25400,
        spotPriceAtTrigger: 25402,
        status: 'MONITORING',
        triggeredAtIst: '10:12:00 IST',
        checksCount: 2,
        lastEvaluatedCandle: {
          time: 1795668300,
          timeIst: '10:15 am',
          open: 25410,
          high: 25420,
          low: 25395,
          close: 25405,
          isGreen: false,
          isRed: true,
        },
      },
    ]);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Nifty 50');
    expect(compiled.textContent).toContain('BUY');
    expect(compiled.textContent).toContain('25,400.00');
  });
});
