import type { Candle } from '../data/types';

/** 信号方向 */
export type SignalDirection = 'LONG' | 'SHORT';

/** 指标名称 */
export type IndicatorName =
  | 'DoubleLineReversal'
  | 'RSIDivergence'
  | 'OBVDivergence'
  | 'VolumeClimax'
  | 'FundingRateExtreme';

/** 单个指标产生的信号 */
export interface IndicatorSignal {
  indicator: IndicatorName;
  direction: SignalDirection;
  timestamp: number;
  entryPrice: number;
  stopLoss: number;
  confidence: number; // 0-1
  details: string;
}

/** 指标检测接口 */
export interface Indicator {
  name: IndicatorName;
  detect(candles: Candle[]): IndicatorSignal[];
}
