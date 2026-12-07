import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { signal } from '@angular/core';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PositionsPageComponent } from './positions-page.component';
import { OrderService } from '../../core/api/order.service';
import { AuthService } from '../../core/api/auth.service';

describe('PositionsPageComponent', () => {
  let component: PositionsPageComponent;
  let fixture: ComponentFixture<PositionsPageComponent>;

  const mockOrderService = {
    positions: signal<any[]>([]),
    orders: signal<any[]>([]),
    openOrders: signal<any[]>([{ orderId: 'ORD-1' }]),
    completedOrders: signal<any[]>([]),
    funds: signal({ availableBalance: 125000 }),
    summary: signal({ openPositionsCount: 2 }),
    isLoadingPositions: signal(false),
    isLoadingOrders: signal(false),
    isRefreshingFunds: signal(false),
    positionsError: signal(null),
    ordersError: signal(null),
    refreshPositions: vi.fn(),
    refreshOrders: vi.fn(),
    refreshFunds: vi.fn(),
  };

  const mockAuthService = {
    isBackendOnline: signal(true),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    await TestBed.configureTestingModule({
      imports: [PositionsPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        { provide: OrderService, useValue: mockOrderService },
        { provide: AuthService, useValue: mockAuthService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PositionsPageComponent);
    component = fixture.componentInstance;
  });

  it('should create PositionsPageComponent', () => {
    expect(component).toBeTruthy();
  });

  it('should render Order Book title, subtitle, and app-order-book without redundant Positions tab', () => {
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.page-title')?.textContent).toContain('Order Book');
    expect(compiled.querySelector('app-order-book')).toBeTruthy();
    expect(compiled.querySelector('app-positions-summary')).toBeNull();
  });

  it('should trigger refreshOrders and refreshFunds when refresh button is clicked', () => {
    fixture.detectChanges();
    const btn = fixture.nativeElement.querySelector('.refresh-btn') as HTMLButtonElement;
    btn.click();

    expect(mockOrderService.refreshOrders).toHaveBeenCalled();
    expect(mockOrderService.refreshFunds).toHaveBeenCalled();
  });
});
