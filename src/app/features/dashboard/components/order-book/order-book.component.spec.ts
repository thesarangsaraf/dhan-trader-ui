import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { OrderBookComponent } from './order-book.component';
import { OrderService } from '../../../../core/api/order.service';
import { DhanOrder } from '../../../../core/models/order.models';

describe('OrderBookComponent', () => {
  let component: OrderBookComponent;
  let fixture: ComponentFixture<OrderBookComponent>;

  const mockOrders = signal<DhanOrder[]>([]);
  const mockOrdersError = signal<string | null>(null);

  const mockOrderService = {
    orders: mockOrders,
    openOrders: signal<DhanOrder[]>([]),
    ordersError: mockOrdersError,
    refreshOrders: vi.fn(),
    cancelOrder: vi.fn().mockReturnValue({ subscribe: vi.fn() }),
  };

  const mockDialog = {
    open: vi.fn(),
  };

  beforeEach(async () => {
    mockDialog.open.mockClear();
    await TestBed.configureTestingModule({
      imports: [OrderBookComponent],
      providers: [
        { provide: OrderService, useValue: mockOrderService },
        { provide: MatDialog, useValue: mockDialog },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(OrderBookComponent);
    component = fixture.componentInstance;
  });

  it('should create OrderBookComponent', () => {
    expect(component).toBeTruthy();
  });

  it('should prevent non-admin users from cancelling orders', () => {
    component.userAuthService.currentUser.set({
      username: 'trader_bob',
      role: 'trader',
    });

    const testOrder: DhanOrder = {
      orderId: 'ORD-12345',
      symbol: 'NIFTY 24500 CE',
      securityId: '45021',
      exchangeSegment: 'NSE_FNO',
      transactionType: 'BUY',
      orderType: 'MARKET',
      productType: 'INTRADAY',
      quantity: 50,
      price: 130,
      triggerPrice: 0,
      status: 'PENDING',
      createTime: new Date().toISOString(),
      updateTime: new Date().toISOString(),
    };

    component.confirmCancel(testOrder);
    expect(mockDialog.open).not.toHaveBeenCalled();
  });

  it('should allow admin users to cancel orders via confirmation dialog', () => {
    component.userAuthService.currentUser.set({
      username: 'sarang',
      role: 'admin',
    });
    mockDialog.open.mockReturnValue({
      afterClosed: () => ({ subscribe: vi.fn() }),
    });

    const testOrder: DhanOrder = {
      orderId: 'ORD-12345',
      symbol: 'NIFTY 24500 CE',
      securityId: '45021',
      exchangeSegment: 'NSE_FNO',
      transactionType: 'BUY',
      orderType: 'MARKET',
      productType: 'INTRADAY',
      quantity: 50,
      price: 130,
      triggerPrice: 0,
      status: 'PENDING',
      createTime: new Date().toISOString(),
      updateTime: new Date().toISOString(),
    };

    component.confirmCancel(testOrder);
    expect(mockDialog.open).toHaveBeenCalled();
  });

  it('should display executed averageTradedPrice instead of limit price for traded orders', () => {
    mockOrders.set([
      {
        orderId: '242261202288513',
        symbol: 'NIFTY 08 DEC 25600 CALL',
        securityId: '45021',
        exchangeSegment: 'NSE_FNO',
        transactionType: 'BUY',
        orderType: 'LIMIT',
        productType: 'INTRADAY',
        quantity: 975,
        price: 218.05,
        limitPrice: 239.65,
        averageTradedPrice: 218.05,
        status: 'TRADED',
        createTime: new Date().toISOString(),
        updateTime: new Date().toISOString(),
      },
    ]);
    fixture.detectChanges();

    const priceText = fixture.nativeElement.querySelector('.price')?.textContent || '';
    expect(priceText).toContain('218.05');
    expect(priceText).toContain('Limit:');
    expect(priceText).toContain('239.65');
  });
});
