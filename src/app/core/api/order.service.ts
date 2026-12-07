import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, Observable, of, tap } from 'rxjs';
import {
  AccountFunds,
  ActivePositionStopLoss,
  DhanOrder,
  DhanPosition,
  ExitPositionDto,
  ExitPositionResponse,
  ModifyOrderDto,
  PlaceOrderDto,
  PlacePositionStopLossDto,
  PositionsResponse,
  PositionsSummary,
} from '../models/order.models';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class OrderService {
  private readonly http = inject(HttpClient);
  private readonly snackBar = inject(MatSnackBar);

  readonly orders = signal<DhanOrder[]>([]);
  readonly positions = signal<DhanPosition[]>([]);
  readonly funds = signal<AccountFunds | null>(null);
  readonly summary = signal<PositionsSummary | null>(null);

  readonly isLoadingOrders = signal<boolean>(false);
  readonly isLoadingPositions = signal<boolean>(false);
  readonly isRefreshingFunds = signal<boolean>(false);

  readonly ordersError = signal<string | null>(null);
  readonly positionsError = signal<string | null>(null);

  readonly openOrders = computed(() =>
    this.orders().filter((o) => o.status === 'PENDING' || o.status === 'TRANSIT')
  );
  readonly completedOrders = computed(() =>
    this.orders().filter((o) => o.status === 'COMPLETE' || o.status === 'TRADED')
  );

  constructor() {
    this.refreshAll();
  }

  refreshAll(): void {
    this.refreshOrders();
    this.refreshPositions();
    this.refreshFunds();
  }

  refreshOrders(): void {
    this.isLoadingOrders.set(true);
    this.http
      .get<DhanOrder[]>('/api/orders')
      .pipe(
        tap((data) => {
          this.isLoadingOrders.set(false);
          this.ordersError.set(null);
          if (Array.isArray(data)) {
            this.orders.set(data);
          }
        }),
        catchError((err) => {
          this.isLoadingOrders.set(false);
          const msg = err.error?.message || `Backend server not available (${environment.apiUrl})`;
          this.ordersError.set(`Failed to load order book: ${msg}`);
          return of([]);
        })
      )
      .subscribe();
  }

  refreshPositions(): void {
    this.isLoadingPositions.set(true);
    this.http
      .get<PositionsResponse>('/api/positions')
      .pipe(
        tap((res) => {
          this.isLoadingPositions.set(false);
          this.positionsError.set(null);
          if (res) {
            this.positions.set(res.positions || []);
            this.funds.set(res.funds || null);
            this.summary.set(res.summary || null);
          }
        }),
        catchError((err) => {
          this.isLoadingPositions.set(false);
          const msg = err.error?.message || `Backend server not available (${environment.apiUrl})`;
          this.positionsError.set(`Failed to load positions: ${msg}`);
          return of(null);
        })
      )
      .subscribe();
  }

  refreshFunds(): void {
    this.isRefreshingFunds.set(true);
    this.http
      .get<AccountFunds>('/api/funds')
      .pipe(
        tap((funds) => {
          this.isRefreshingFunds.set(false);
          if (funds) {
            this.funds.set(funds);
          }
        }),
        catchError(() => {
          this.isRefreshingFunds.set(false);
          return of(null);
        })
      )
      .subscribe();
  }

  placeOrder(dto: PlaceOrderDto) {
    return this.http
      .post<{ success: boolean; order: DhanOrder; source?: string }>('/api/orders', dto)
      .pipe(
        tap((res) => {
          this.refreshOrders();
          this.refreshPositions();
          const displaySymbol = dto.customSymbol || dto.symbol;
          this.snackBar.open(
            `Order Placed: ${dto.transactionType} ${dto.quantity}x ${displaySymbol} (ID: ${res.order.orderId})`,
            'OK',
            { duration: 4000 }
          );
        })
      );
  }

  isFnoPosition(pos: DhanPosition): boolean {
    const seg = String(pos.exchangeSegment || '').toUpperCase();
    return (
      seg === 'NSE_FNO' ||
      seg === 'BSE_FNO' ||
      seg === 'NSE_FO' ||
      seg === 'BSE_FO' ||
      seg === 'NFO' ||
      seg === 'BFO'
    );
  }

  getActiveStopLossOrders(pos: DhanPosition): ActivePositionStopLoss[] {
    if (pos.netQty === 0) return [];
    const exitAction = pos.netQty > 0 ? 'SELL' : 'BUY';
    const byId = new Map<string, ActivePositionStopLoss>();

    for (const sl of pos.activeStopLossOrders || []) {
      if (sl?.orderId) byId.set(sl.orderId, sl);
    }

    for (const ord of this.openOrders()) {
      if (
        String(ord.securityId) === String(pos.securityId) &&
        (ord.orderType === 'SL' || ord.orderType === 'SL-M') &&
        ord.transactionType === exitAction &&
        (!pos.productType || ord.productType === pos.productType)
      ) {
        if (!byId.has(ord.orderId)) {
          byId.set(ord.orderId, {
            orderId: ord.orderId,
            orderType: ord.orderType,
            transactionType: ord.transactionType,
            productType: ord.productType,
            quantity: ord.quantity,
            remainingQuantity: ord.remainingQuantity,
            triggerPrice: ord.triggerPrice || 0,
            limitPrice: ord.limitPrice,
            price: ord.price,
            status: ord.status,
          });
        }
      }
    }

    return Array.from(byId.values());
  }

  placePositionStopLoss(dto: PlacePositionStopLossDto) {
    return this.http
      .post<{ success: boolean; order: DhanOrder; source?: string }>('/api/positions/stop-loss', dto)
      .pipe(
        tap((res) => {
          this.refreshOrders();
          this.refreshPositions();
          this.snackBar.open(
            `Stop Loss Placed: ${res.order.transactionType} ${res.order.quantity}x ${res.order.symbol} @ Trig ₹${res.order.triggerPrice} (ID: ${res.order.orderId})`,
            'OK',
            { duration: 4500 }
          );
        })
      );
  }

  modifyOrder(orderId: string, dto: ModifyOrderDto) {
    return this.http
      .put<{ success: boolean; orderId: string; order: DhanOrder; message?: string }>(
        `/api/orders/${encodeURIComponent(orderId)}`,
        dto
      )
      .pipe(
        tap((res) => {
          this.refreshOrders();
          this.refreshPositions();
          this.snackBar.open(
            res.message || `Order ${orderId} updated successfully`,
            'OK',
            { duration: 4000 }
          );
        })
      );
  }

  cancelOrder(orderId: string) {
    return this.http
      .delete<{ success: boolean; message?: string }>(`/api/orders/${orderId}`)
      .pipe(
        tap((res) => {
          this.refreshOrders();
          this.refreshPositions();
          this.snackBar.open(res.message || `Order ${orderId} cancelled`, 'OK', {
            duration: 3000,
          });
        })
      );
  }

  exitPosition(position: DhanPosition): Observable<ExitPositionResponse | null> {
    if (position.netQty === 0) return of(null);

    const payload: ExitPositionDto = {
      securityId: position.securityId,
      exchangeSegment: position.exchangeSegment,
      productType: position.productType,
      cancelOpenStopLoss: true,
    };

    return this.http.post<ExitPositionResponse>('/api/positions/exit', payload).pipe(
      tap((res) => {
        this.refreshAll();
        const cancelledCount = res.cancelledStopLossOrderIds?.length || 0;
        const slNote =
          cancelledCount > 0
            ? ` (Cancelled ${cancelledCount} open SL order${cancelledCount === 1 ? '' : 's'})`
            : '';
        this.snackBar.open(
          `Position Exited: ${res.order.transactionType} ${res.order.quantity}x ${res.order.customSymbol || res.order.symbol}${slNote}`,
          'OK',
          { duration: 4500 }
        );
      })
    );
  }
}
