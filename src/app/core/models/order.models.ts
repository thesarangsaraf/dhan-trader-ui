export type TransactionType = 'BUY' | 'SELL';
export type OrderType = 'MARKET' | 'LIMIT' | 'SL' | 'SL-M';
export type ProductType = 'INTRADAY' | 'CNC' | 'MARGIN';
export type OrderStatus = 'COMPLETE' | 'TRADED' | 'PENDING' | 'REJECTED' | 'CANCELLED' | 'TRANSIT';

export interface DhanOrder {
  orderId: string;
  dhanClientId?: string;
  symbol: string;
  customSymbol?: string;
  tradingSymbol?: string;
  securityId: string;
  exchangeSegment: string;
  transactionType: TransactionType;
  orderType: OrderType;
  productType: ProductType;
  quantity: number;
  filledQty?: number;
  remainingQuantity?: number;
  price: number;
  limitPrice?: number;
  averageTradedPrice?: number;
  triggerPrice?: number;
  status: OrderStatus;
  createTime: string;
  updateTime?: string;
  rejectionReason?: string;
}

export interface PlaceOrderDto {
  symbol: string;
  customSymbol?: string;
  tradingSymbol?: string;
  securityId?: string;
  exchangeSegment?: string;
  transactionType: TransactionType;
  orderType?: OrderType;
  productType?: ProductType;
  quantity: number;
  price?: number;
  triggerPrice?: number;
}

export interface ActivePositionStopLoss {
  orderId: string;
  orderType: OrderType;
  transactionType: TransactionType;
  productType: string;
  quantity: number;
  remainingQuantity?: number;
  triggerPrice: number;
  limitPrice?: number;
  price: number;
  status: OrderStatus;
}

export interface DhanPosition {
  positionId: string;
  symbol: string;
  customSymbol?: string;
  tradingSymbol?: string;
  securityId: string;
  exchangeSegment: string;
  productType: string;
  netQty: number;
  buyQty: number;
  sellQty: number;
  buyAvg: number;
  sellAvg: number;
  costPrice?: number;
  entryPrice?: number;
  exitPrice?: number;
  ltp: number;
  realizedPnL: number;
  unrealizedPnL: number;
  activeStopLossOrders?: ActivePositionStopLoss[];
}

export interface PlacePositionStopLossDto {
  securityId: string;
  exchangeSegment?: string;
  productType?: string;
  orderType?: 'SL' | 'SL-M';
  triggerPrice: number;
  price?: number;
  slippagePercent?: number;
  slippagePoints?: number;
  quantity?: number;
  validity?: 'DAY' | 'IOC';
}

export interface ModifyOrderDto {
  orderType?: OrderType;
  quantity?: number;
  price?: number;
  triggerPrice?: number;
  validity?: 'DAY' | 'IOC';
}

export interface ExitPositionDto {
  securityId: string;
  exchangeSegment?: string;
  productType?: string;
  cancelOpenStopLoss?: boolean;
}

export interface ExitPositionResponse {
  success: boolean;
  source?: string;
  order: DhanOrder;
  cancelledStopLossOrderIds: string[];
}

export interface AccountFunds {
  availableBalance: number;
  utilizedMargin: number;
  collateralAmount: number;
  withdrawableBalance?: number;
  dematHoldingsValue?: number;
  holdingsCount?: number;
  totalAccountValue?: number;
  dhanClientId?: string;
}

export interface PositionsSummary {
  totalRealized: number;
  totalUnrealized: number;
  netPnL: number;
  openPositionsCount: number;
  closedPositionsCount: number;
}

export interface PositionsResponse {
  positions: DhanPosition[];
  funds: AccountFunds;
  summary: PositionsSummary;
}

export interface SquareOffAllResponse {
  success: boolean;
  source?: string;
  status: string;
  message: string;
  data?: unknown;
}
