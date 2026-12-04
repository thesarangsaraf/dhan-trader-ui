import {
  IChartApiBase,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  PrimitivePaneViewZOrder,
  SeriesAttachedParameter,
  SeriesType,
  Time,
} from 'lightweight-charts';
import { CanvasRenderingTarget2D } from 'fancy-canvas';
import { HistoricalCandle } from '../../../../core/models/historical-data.models';
import { LiquiditySweepSide } from '../../../../core/models/liquidity-sweep.models';

export interface OrderBlockBoxConfig {
  startEpoch: number;
  /** Epoch of the retest/entry candle; `null` when price has not retested so the box extends to the chart's right edge. */
  endEpoch: number | null;
  high: number;
  low: number;
  side: LiquiditySweepSide;
}

export interface OrderBlockRectPixels {
  rawLeft: number;
  rawRight: number;
  left: number;
  right: number;
  yTop: number;
  yBottom: number;
  drawLeftBorder: boolean;
  drawRightBorder: boolean;
  isExtendedToRight: boolean;
  side: LiquiditySweepSide;
}

/**
 * Resolve a bar timestamp to an X coordinate on the timeScale, falling back to the nearest loaded bar
 * when an exact epoch match is absent.
 */
export function resolveTimeCoordinate(
  timeScale: Pick<ReturnType<IChartApiBase<Time>['timeScale']>, 'timeToCoordinate'>,
  epoch: number,
  candles: HistoricalCandle[],
  edge: 'start' | 'end',
): number | null {
  const exact = timeScale.timeToCoordinate(epoch as Time);
  if (exact !== null) {
    return exact;
  }
  if (candles.length === 0) {
    return null;
  }

  if (edge === 'start') {
    if (epoch > candles[candles.length - 1].epoch) {
      return null;
    }
    const match = candles.find((c) => c.epoch >= epoch) ?? candles[0];
    return timeScale.timeToCoordinate(match.epoch as Time);
  }

  if (epoch > candles[candles.length - 1].epoch) {
    // Retest occurred beyond loaded bars -> extend to right edge.
    return null;
  }
  for (let i = candles.length - 1; i >= 0; i--) {
    if (candles[i].epoch <= epoch) {
      return timeScale.timeToCoordinate(candles[i].epoch as Time);
    }
  }
  return timeScale.timeToCoordinate(candles[0].epoch as Time);
}

/**
 * Pure geometry computation for clipping and positioning the Order Block rectangle in media coordinates.
 */
export function computeOrderBlockRectPixels(params: {
  rawX1: number | null;
  rawX2: number | null;
  hasRetest: boolean;
  rawYHigh: number | null;
  rawYLow: number | null;
  paneWidth: number;
  paneHeight: number;
  side: LiquiditySweepSide;
}): OrderBlockRectPixels | null {
  const { rawX1, rawX2, hasRetest, rawYHigh, rawYLow, paneWidth, paneHeight, side } = params;
  if (rawX1 === null || rawYHigh === null || rawYLow === null || paneWidth <= 0 || paneHeight <= 0) {
    return null;
  }

  const isExtendedToRight = !hasRetest || rawX2 === null;
  const rawRight = isExtendedToRight ? paneWidth : Math.max(rawX2, rawX1 + 2);

  const left = Math.max(0, rawX1);
  const right = Math.min(paneWidth, rawRight);
  if (right <= left) {
    return null;
  }

  const yTop = Math.min(rawYHigh, rawYLow);
  const yBottom = Math.max(rawYHigh, rawYLow, yTop + 2);
  if (yBottom < 0 || yTop > paneHeight) {
    return null;
  }

  return {
    rawLeft: rawX1,
    rawRight,
    left,
    right,
    yTop,
    yBottom,
    drawLeftBorder: rawX1 >= 0,
    drawRightBorder: !isExtendedToRight && rawRight <= paneWidth,
    isExtendedToRight,
    side,
  };
}

class OrderBlockPaneRenderer implements IPrimitivePaneRenderer {
  constructor(private readonly getRect: (paneWidth: number, paneHeight: number) => OrderBlockRectPixels | null) {}

  draw(target: CanvasRenderingTarget2D): void {
    target.useBitmapCoordinateSpace((scope) => {
      const rect = this.getRect(scope.mediaSize.width, scope.mediaSize.height);
      if (!rect) return;

      const { context: ctx, horizontalPixelRatio: hpr, verticalPixelRatio: vpr } = scope;
      const bx1 = Math.round(rect.left * hpr);
      const bx2 = Math.round(rect.right * hpr);
      const by1 = Math.round(rect.yTop * vpr);
      const by2 = Math.round(rect.yBottom * vpr);
      const bw = Math.max(1, bx2 - bx1);
      const bh = Math.max(1, by2 - by1);

      ctx.save();

      // Semi-transparent Order Block zone fill behind candles
      ctx.fillStyle = 'rgba(167, 139, 250, 0.18)';
      ctx.fillRect(bx1, by1, bw, bh);

      const obStroke = 'rgba(167, 139, 250, 0.85)';
      const entryStroke = '#00D2C4';
      const standardWidth = Math.max(1, Math.round(1.5 * vpr));
      const entryWidth = Math.max(1, Math.round(2 * vpr));

      // Top edge (entry boundary for BUY)
      ctx.beginPath();
      ctx.strokeStyle = rect.side === 'BUY' ? entryStroke : obStroke;
      ctx.lineWidth = rect.side === 'BUY' ? entryWidth : standardWidth;
      ctx.moveTo(bx1, by1);
      ctx.lineTo(bx2, by1);
      ctx.stroke();

      // Bottom edge (entry boundary for SELL)
      ctx.beginPath();
      ctx.strokeStyle = rect.side === 'SELL' ? entryStroke : obStroke;
      ctx.lineWidth = rect.side === 'SELL' ? entryWidth : standardWidth;
      ctx.moveTo(bx1, by2);
      ctx.lineTo(bx2, by2);
      ctx.stroke();

      // Left edge (OB candle start)
      if (rect.drawLeftBorder) {
        ctx.beginPath();
        ctx.strokeStyle = obStroke;
        ctx.lineWidth = Math.max(1, Math.round(1.5 * hpr));
        ctx.moveTo(bx1, by1);
        ctx.lineTo(bx1, by2);
        ctx.stroke();
      }

      // Right edge (closed only when price retested the block)
      if (rect.drawRightBorder) {
        ctx.beginPath();
        ctx.strokeStyle = obStroke;
        ctx.lineWidth = Math.max(1, Math.round(1.5 * hpr));
        ctx.moveTo(bx2, by1);
        ctx.lineTo(bx2, by2);
        ctx.stroke();
      }

      // Subtle OB label when box is large enough not to clutter bars
      if (bw >= 34 * hpr && bh >= 16 * vpr) {
        const fontSize = Math.max(9, Math.round(10 * vpr));
        ctx.font = `600 ${fontSize}px 'JetBrains Mono', monospace`;
        ctx.fillStyle = 'rgba(226, 232, 240, 0.82)';
        const labelX = bx1 + Math.round(5 * hpr);
        const labelY = rect.side === 'BUY' ? by2 - Math.round(5 * vpr) : by1 + fontSize + Math.round(3 * vpr);
        ctx.fillText('OB', labelX, labelY);
      }

      ctx.restore();
    });
  }
}

class OrderBlockPaneView implements IPrimitivePaneView {
  private readonly paneRenderer: OrderBlockPaneRenderer;

  constructor(getRect: (paneWidth: number, paneHeight: number) => OrderBlockRectPixels | null) {
    this.paneRenderer = new OrderBlockPaneRenderer(getRect);
  }

  zOrder(): PrimitivePaneViewZOrder {
    return 'bottom';
  }

  renderer(): IPrimitivePaneRenderer | null {
    return this.paneRenderer;
  }
}

/**
 * Lightweight Charts series primitive that draws an Order Block high–low rectangle
 * starting at the OB candle, extending only to the right, and stopping at the retest candle when mitigated.
 */
export class OrderBlockRectanglePrimitive implements ISeriesPrimitive<Time> {
  private chart: IChartApiBase<Time> | null = null;
  private series: ISeriesApi<SeriesType, Time> | null = null;
  private requestUpdate?: () => void;

  private box: OrderBlockBoxConfig | null = null;
  private candles: HistoricalCandle[] = [];
  private cachedRawX1: number | null = null;
  private cachedRawX2: number | null = null;
  private cachedRawYHigh: number | null = null;
  private cachedRawYLow: number | null = null;

  private readonly view = new OrderBlockPaneView((w, h) => this.buildRect(w, h));
  private readonly views: readonly IPrimitivePaneView[] = [this.view];

  attached(param: SeriesAttachedParameter<Time>): void {
    this.chart = param.chart;
    this.series = param.series;
    this.requestUpdate = param.requestUpdate;
    this.updateAllViews();
  }

  detached(): void {
    this.chart = null;
    this.series = null;
    this.requestUpdate = undefined;
  }

  setBox(box: OrderBlockBoxConfig | null, candles: HistoricalCandle[]): void {
    this.box = box;
    this.candles = candles;
    this.updateAllViews();
    this.requestUpdate?.();
  }

  refresh(): void {
    this.updateAllViews();
    this.requestUpdate?.();
  }

  updateAllViews(): void {
    if (!this.chart || !this.series || !this.box) {
      this.cachedRawX1 = null;
      this.cachedRawX2 = null;
      this.cachedRawYHigh = null;
      this.cachedRawYLow = null;
      return;
    }

    const timeScale = this.chart.timeScale();
    this.cachedRawX1 = resolveTimeCoordinate(timeScale, this.box.startEpoch, this.candles, 'start');
    this.cachedRawX2 =
      this.box.endEpoch !== null
        ? resolveTimeCoordinate(timeScale, this.box.endEpoch, this.candles, 'end')
        : null;

    const topPrice = Math.max(this.box.high, this.box.low);
    const bottomPrice = Math.min(this.box.high, this.box.low);
    this.cachedRawYHigh = this.series.priceToCoordinate(topPrice);
    this.cachedRawYLow = this.series.priceToCoordinate(bottomPrice);
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this.box ? this.views : [];
  }

  private buildRect(paneWidth: number, paneHeight: number): OrderBlockRectPixels | null {
    if (!this.box) return null;
    return computeOrderBlockRectPixels({
      rawX1: this.cachedRawX1,
      rawX2: this.cachedRawX2,
      hasRetest: this.box.endEpoch !== null,
      rawYHigh: this.cachedRawYHigh,
      rawYLow: this.cachedRawYLow,
      paneWidth,
      paneHeight,
      side: this.box.side,
    });
  }
}

export interface ReferenceRayConfig {
  startEpoch: number;
  price: number;
  color: string;
  label: string;
  axisLabel: string;
}

export interface ReferenceRayPixels {
  rawLeft: number;
  left: number;
  right: number;
  y: number;
  drawLabel: boolean;
  color: string;
  label: string;
}

/**
 * Pure geometry computation for a horizontal ray extending only from `startEpoch` to the right edge of the pane.
 */
export function computeHorizontalRayPixels(params: {
  rawX1: number | null;
  rawY: number | null;
  paneWidth: number;
  paneHeight: number;
  color: string;
  label: string;
}): ReferenceRayPixels | null {
  const { rawX1, rawY, paneWidth, paneHeight, color, label } = params;
  if (rawX1 === null || rawY === null || paneWidth <= 0 || paneHeight <= 0) {
    return null;
  }
  if (rawY < -2 || rawY > paneHeight + 2) {
    return null;
  }
  const left = Math.max(0, rawX1);
  const right = paneWidth;
  if (right <= left) {
    return null;
  }
  return {
    rawLeft: rawX1,
    left,
    right,
    y: rawY,
    drawLabel: rawX1 >= -20 && right - left >= 72,
    color,
    label,
  };
}

class ReferenceRayPaneRenderer implements IPrimitivePaneRenderer {
  constructor(private readonly getRay: (paneWidth: number, paneHeight: number) => ReferenceRayPixels | null) {}

  draw(target: CanvasRenderingTarget2D): void {
    target.useBitmapCoordinateSpace((scope) => {
      const ray = this.getRay(scope.mediaSize.width, scope.mediaSize.height);
      if (!ray) return;

      const { context: ctx, horizontalPixelRatio: hpr, verticalPixelRatio: vpr } = scope;
      const bx1 = Math.round(ray.left * hpr);
      const bx2 = Math.round(ray.right * hpr);
      const by = Math.round(ray.y * vpr);

      ctx.save();
      ctx.beginPath();
      ctx.strokeStyle = ray.color;
      ctx.lineWidth = Math.max(1, Math.round(1.5 * vpr));
      ctx.setLineDash([Math.round(6 * hpr), Math.round(4 * hpr)]);
      ctx.moveTo(bx1, by);
      ctx.lineTo(bx2, by);
      ctx.stroke();

      if (ray.drawLabel && ray.label) {
        const fontSize = Math.max(10, Math.round(11 * vpr));
        ctx.setLineDash([]);
        ctx.font = `600 ${fontSize}px 'JetBrains Mono', monospace`;
        ctx.fillStyle = ray.color;
        const textY = by > fontSize + 6 * vpr ? by - Math.round(5 * vpr) : by + fontSize + Math.round(4 * vpr);
        ctx.fillText(ray.label, bx1 + Math.round(6 * hpr), textY);
      }

      ctx.restore();
    });
  }
}

class ReferenceRayPaneView implements IPrimitivePaneView {
  private readonly paneRenderer: ReferenceRayPaneRenderer;

  constructor(getRay: (paneWidth: number, paneHeight: number) => ReferenceRayPixels | null) {
    this.paneRenderer = new ReferenceRayPaneRenderer(getRay);
  }

  zOrder(): PrimitivePaneViewZOrder {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer | null {
    return this.paneRenderer;
  }
}

/**
 * Series primitive that draws a dashed horizontal reference line (PDH/PDL/Custom Level)
 * starting at the reference candle and extending ONLY to the right edge of the chart.
 */
export class ReferenceRayPrimitive implements ISeriesPrimitive<Time> {
  private chart: IChartApiBase<Time> | null = null;
  private series: ISeriesApi<SeriesType, Time> | null = null;
  private requestUpdate?: () => void;

  private config: ReferenceRayConfig | null = null;
  private candles: HistoricalCandle[] = [];
  private cachedRawX1: number | null = null;
  private cachedRawY: number | null = null;

  private readonly view = new ReferenceRayPaneView((w, h) => this.buildRay(w, h));
  private readonly views: readonly IPrimitivePaneView[] = [this.view];
  private readonly axisViews = [
    {
      coordinate: () => this.cachedRawY ?? -1000,
      text: () => this.config?.axisLabel ?? '',
      textColor: () => '#0B0F19',
      backColor: () => this.config?.color ?? '#F59E0B',
      visible: () => this.config !== null && this.cachedRawY !== null,
      tickVisible: () => this.config !== null && this.cachedRawY !== null,
    },
  ];

  attached(param: SeriesAttachedParameter<Time>): void {
    this.chart = param.chart;
    this.series = param.series;
    this.requestUpdate = param.requestUpdate;
    this.updateAllViews();
  }

  detached(): void {
    this.chart = null;
    this.series = null;
    this.requestUpdate = undefined;
  }

  setRay(config: ReferenceRayConfig | null, candles: HistoricalCandle[]): void {
    this.config = config;
    this.candles = candles;
    this.updateAllViews();
    this.requestUpdate?.();
  }

  refresh(): void {
    this.updateAllViews();
    this.requestUpdate?.();
  }

  updateAllViews(): void {
    if (!this.chart || !this.series || !this.config) {
      this.cachedRawX1 = null;
      this.cachedRawY = null;
      return;
    }

    this.cachedRawX1 = resolveTimeCoordinate(
      this.chart.timeScale(),
      this.config.startEpoch,
      this.candles,
      'start',
    );
    this.cachedRawY = this.series.priceToCoordinate(this.config.price);
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this.config ? this.views : [];
  }

  priceAxisViews() {
    return this.config ? this.axisViews : [];
  }

  private buildRay(paneWidth: number, paneHeight: number): ReferenceRayPixels | null {
    if (!this.config) return null;
    return computeHorizontalRayPixels({
      rawX1: this.cachedRawX1,
      rawY: this.cachedRawY,
      paneWidth,
      paneHeight,
      color: this.config.color,
      label: this.config.label,
    });
  }
}
