import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DashboardComponent } from './dashboard.component';
import { OrderService } from '../../core/api/order.service';
import { AuthService } from '../../core/api/auth.service';
import { AlertService } from '../../core/api/alert.service';

describe('DashboardComponent', () => {
  let component: DashboardComponent;
  let fixture: ComponentFixture<DashboardComponent>;

  const mockFunds = signal<any>(null);
  const mockSummary = signal<any>({ openPositionsCount: 3 });

  const mockOrderService = {
    funds: mockFunds,
    summary: mockSummary,
    isRefreshingFunds: signal(false),
    isLoadingPositions: signal(false),
    refreshFunds: vi.fn(),
    refreshPositions: vi.fn(),
    orders: signal([]),
    positions: signal([]),
    openOrders: signal([{ orderId: 'O-1' }]),
    completedOrders: signal([]),
    isLoadingOrders: signal(false),
    ordersError: signal(null),
    positionsError: signal(null),
    refreshOrders: vi.fn(),
    exitPosition: vi.fn(),
    isFnoPosition: (p: any) =>
      ['NSE_FNO', 'BSE_FNO', 'NSE_FO', 'BSE_FO', 'NFO', 'BFO'].includes(
        String(p?.exchangeSegment || '').toUpperCase()
      ),
    getActiveStopLossOrders: (p: any) => p?.activeStopLossOrders || [],
  };

  const mockAuthService = {
    isBackendOnline: signal(true),
    statusColor: signal('green'),
    timeRemainingFormatted: signal('23h 50m'),
    tokenStatus: signal({ clientId: '1106885516', configured: true }),
    isRenewing: signal(false),
    renewToken: vi.fn(),
    refreshOrders: vi.fn(),
    exitPosition: vi.fn(),
    isFnoPosition: (p: any) =>
      ['NSE_FNO', 'BSE_FNO', 'NSE_FO', 'BSE_FO', 'NFO', 'BFO'].includes(
        String(p?.exchangeSegment || '').toUpperCase()
      ),
    getActiveStopLossOrders: (p: any) => p?.activeStopLossOrders || [],
  };

  const mockAlertService = {
    alerts: signal([]),
    alertsError: signal(null),
    lastPollTime: signal(new Date()),
    isLoading: signal(false),
    error: signal(null),
    loadAlerts: vi.fn(),
    refreshAlerts: vi.fn(),
    refreshOrders: vi.fn(),
    exitPosition: vi.fn(),
    isFnoPosition: (p: any) =>
      ['NSE_FNO', 'BSE_FNO', 'NSE_FO', 'BSE_FO', 'NFO', 'BFO'].includes(
        String(p?.exchangeSegment || '').toUpperCase()
      ),
    getActiveStopLossOrders: (p: any) => p?.activeStopLossOrders || [],
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        provideRouter([]),
        { provide: OrderService, useValue: mockOrderService },
        { provide: AuthService, useValue: mockAuthService },
        { provide: AlertService, useValue: mockAlertService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(DashboardComponent);
    component = fixture.componentInstance;
  });

  it('should create the dashboard component', () => {
    expect(component).toBeTruthy();
  });

  it('should render conditional alert composer, positions section on top of live alert monitor, and no order book on the front page', () => {
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.dashboard-body')).toBeTruthy();
    expect(compiled.querySelector('.left-panel app-alert-composer')).toBeTruthy();
    expect(compiled.querySelector('.center-panel app-positions-summary')).toBeTruthy();
    expect(compiled.querySelector('.center-panel app-alert-list')).toBeTruthy();
    const centerChildren = Array.from(
      compiled.querySelectorAll('.center-panel > *')
    ).map((el) => el.tagName.toLowerCase());
    expect(centerChildren[0]).toBe('div'); // .positions-monitor-card
    expect(centerChildren[1]).toBe('app-alert-list');
    expect(compiled.querySelector('.right-panel')).toBeNull();
    expect(compiled.querySelector('app-order-book')).toBeNull();
  });

  it('should not render the bottom dock bar', () => {
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.bottom-dock')).toBeNull();
  });

  it('should not contain the top app bar inside dashboard component (moved to shared header)', () => {
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.top-app-bar')).toBeNull();
    expect(compiled.querySelector('.header-brand')).toBeNull();
  });

  it('should toggle mobile zones between composer and alerts', () => {
    fixture.detectChanges();
    expect(component.activeMobileZone()).toBe('alerts');

    // Click trade zone button
    const compiled = fixture.nativeElement as HTMLElement;
    const buttons = compiled.querySelectorAll('.mobile-zone-nav .zone-btn');
    expect(buttons.length).toBe(2);

    (buttons[0] as HTMLButtonElement).click();
    expect(component.activeMobileZone()).toBe('composer');

    (buttons[1] as HTMLButtonElement).click();
    expect(component.activeMobileZone()).toBe('alerts');
  });
});
