import type { Candle } from '../data/types';
import type { Indicator, IndicatorSignal } from './types';

/** 计算OBV */
function calculateOBV(candles: Candle[]): number[] {
  const obv: number[] = new Array(candles.length).fill(0);
  obv[0] = 0;

  for (let i = 1; i < candles.length; i++) {
    if (candles[i].close > candles[i - 1].close) {
      obv[i] = obv[i - 1] + candles[i].volume;
    } else if (candles[i].close < candles[i - 1].close) {
      obv[i] = obv[i - 1] - candles[i].volume;
    } else {
      obv[i] = obv[i - 1];
    }
  }

  return obv;
}

/** 计算简单移动平均 */
function sma(values: number[], period: number, index: number): number {
  const start = Math.max(0, index - period + 1);
  const slice = values.slice(start, index + 1);
  return slice.reduce((a, b) => a + b, 0) / slice.length;
}

/** 检测摆动低点 */
function findSwingLows(values: number[], lookback: number = 5): number[] {
  const swings: number[] = [];
  for (let i = lookback; i < values.length - lookback; i++) {
    let isLow = true;
    for (let j = 1; j <= lookback; j++) {
      if (values[i - j] <= values[i] || values[i + j] <= values[i]) {
        isLow = false;
        break;
      }
    }
    if (isLow) swings.push(i);
  }
  return swings;
}

/** 检测摆动高点 */
function findSwingHighs(values: number[], lookback: number = 5): number[] {
  const swings: number[] = [];
  for (let i = lookback; i < values.length - lookback; i++) {
    let isHigh = true;
    for (let j = 1; j <= lookback; j++) {
      if (values[i - j] >= values[i] || values[i + j] >= values[i]) {
        isHigh = false;
        break;
      }
    }
    if (isHigh) swings.push(i);
  }
  return swings;
}

export const obvDivergence: Indicator = {
  name: 'OBVDivergence',

  detect(candles: Candle[]): IndicatorSignal[] {
    const signals: IndicatorSignal[] = [];
    const obv = calculateOBV(candles);
    const closes = candles.map(c => c.close);

    // 对OBV做平滑处理（5周期SMA），减少噪声
    const obvSmooth = obv.map((_, i) => sma(obv, 5, i));

    const priceLows = findSwingLows(closes, 3);
    const priceHighs = findSwingHighs(closes, 3);
    const obvLows = findSwingLows(obvSmooth, 3);
    const obvHighs = findSwingHighs(obvSmooth, 3);

    // 看涨背离：价格创新低，但OBV没创新低
    for (let i = 1; i < priceLows.length; i++) {
      const prevIdx = priceLows[i - 1];
      const currIdx = priceLows[i];

      if (currIdx - prevIdx > 60 || currIdx - prevIdx < 8) continue;

      // 价格更低
      if (closes[currIdx] >= closes[prevIdx]) continue;

      // OBV更高（没跟着创新低）
      if (obvSmooth[currIdx] <= obvSmooth[prevIdx]) continue;

      const price = candles[currIdx].close;
      const recentLow = Math.min(...candles.slice(currIdx - 3, currIdx + 1).map(c => c.low));

      signals.push({
        indicator: 'OBVDivergence',
        direction: 'LONG',
        timestamp: candles[currIdx].closeTime,
        entryPrice: price,
        stopLoss: recentLow * 0.997,
        confidence: 0.65,
        details: `OBV看涨背离 | 价格新低但OBV未新低 | 区间${currIdx - prevIdx}根K线`,
      });
    }

    // 看跌背离：价格创新高，但OBV没创新高
    for (let i = 1; i < priceHighs.length; i++) {
      const prevIdx = priceHighs[i - 1];
      const currIdx = priceHighs[i];

      if (currIdx - prevIdx > 60 || currIdx - prevIdx < 8) continue;

      // 价格更高
      if (closes[currIdx] <= closes[prevIdx]) continue;

      // OBV更低
      if (obvSmooth[currIdx] >= obvSmooth[prevIdx]) continue;

      const price = candles[currIdx].close;
      const recentHigh = Math.max(...candles.slice(currIdx - 3, currIdx + 1).map(c => c.high));

      signals.push({
        indicator: 'OBVDivergence',
        direction: 'SHORT',
        timestamp: candles[currIdx].closeTime,
        entryPrice: price,
        stopLoss: recentHigh * 1.003,
        confidence: 0.65,
        details: `OBV看跌背离 | 价格新高但OBV未新高 | 区间${currIdx - prevIdx}根K线`,
      });
    }

    return signals;
  },
};
