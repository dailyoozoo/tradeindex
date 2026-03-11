import type { Candle } from '../data/types';
import type { Indicator, IndicatorSignal } from './types';

/** 计算典型价格 (H+L+C)/3 */
function typicalPrice(c: Candle): number {
  return (c.high + c.low + c.close) / 3;
}

/** 计算实体占比：实体 / 整根K线振幅 */
function bodyRatio(c: Candle): number {
  const range = c.high - c.low;
  if (range === 0) return 0;
  return Math.abs(c.close - c.open) / range;
}

function isBullish(c: Candle): boolean {
  return c.close > c.open;
}

function isBearish(c: Candle): boolean {
  return c.close < c.open;
}

export const doubleLineReversal: Indicator = {
  name: 'DoubleLineReversal',

  detect(candles: Candle[]): IndicatorSignal[] {
    const signals: IndicatorSignal[] = [];

    for (let i = 2; i < candles.length; i++) {
      const a = candles[i - 2]; // 参考K线
      const b = candles[i - 1]; // K线B
      const c = candles[i];     // K线C

      const tpB = typicalPrice(b);
      const tpC = typicalPrice(c);

      // ① 强势推进：B和C的实体占比 > 50%
      if (bodyRatio(b) <= 0.5 || bodyRatio(c) <= 0.5) continue;

      // ② 大面积重合：B的典型价格在C的范围内，C的典型价格在B的范围内
      if (tpB < c.low || tpB > c.high) continue;
      if (tpC < b.low || tpC > b.high) continue;

      // ③ 量能确认：C的成交量 > B的成交量
      if (c.volume <= b.volume) continue;

      // 看涨反转：阴线B + 阳线C，B的典型价格突破A的低点
      if (isBearish(b) && isBullish(c) && tpB < a.low) {
        const entryPrice = Math.max(b.high, c.high);   // 突破较高的高点入场
        const stopLoss = Math.min(b.low, c.low);        // 止损在较低的低点

        signals.push({
          indicator: 'DoubleLineReversal',
          direction: 'LONG',
          timestamp: c.closeTime,
          entryPrice,
          stopLoss,
          confidence: 0.7,
          details: `看涨双线反转 | B实体${(bodyRatio(b) * 100).toFixed(0)}% C实体${(bodyRatio(c) * 100).toFixed(0)}% | 量比${(c.volume / b.volume).toFixed(2)}`,
        });
      }

      // 看跌反转：阳线B + 阴线C，B的典型价格突破A的高点
      if (isBullish(b) && isBearish(c) && tpB > a.high) {
        const entryPrice = Math.min(b.low, c.low);      // 跌破较低的低点入场
        const stopLoss = Math.max(b.high, c.high);       // 止损在较高的高点

        signals.push({
          indicator: 'DoubleLineReversal',
          direction: 'SHORT',
          timestamp: c.closeTime,
          entryPrice,
          stopLoss,
          confidence: 0.7,
          details: `看跌双线反转 | B实体${(bodyRatio(b) * 100).toFixed(0)}% C实体${(bodyRatio(c) * 100).toFixed(0)}% | 量比${(c.volume / b.volume).toFixed(2)}`,
        });
      }
    }

    return signals;
  },
};
