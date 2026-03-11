import type { Candle } from '../data/types';
import type { Indicator, IndicatorSignal } from './types';

/** 计算RSI */
function calculateRSI(candles: Candle[], period: number = 14): number[] {
  const rsi: number[] = new Array(candles.length).fill(0);
  if (candles.length < period + 1) return rsi;

  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 1; i <= period; i++) {
    const change = candles[i].close - candles[i - 1].close;
    if (change > 0) avgGain += change;
    else avgLoss += Math.abs(change);
  }
  avgGain /= period;
  avgLoss /= period;

  rsi[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < candles.length; i++) {
    const change = candles[i].close - candles[i - 1].close;
    const gain = change > 0 ? change : 0;
    const loss = change < 0 ? Math.abs(change) : 0;

    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;

    rsi[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }

  return rsi;
}

/** 检测摆动低点（左右各lookback根K线都比它高） */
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

export const rsiDivergence: Indicator = {
  name: 'RSIDivergence',

  detect(candles: Candle[]): IndicatorSignal[] {
    const signals: IndicatorSignal[] = [];
    const rsi = calculateRSI(candles, 14);
    const closes = candles.map(c => c.close);
    const swingLookback = 3; // 左右各3根K线

    const priceLows = findSwingLows(closes, swingLookback);
    const priceHighs = findSwingHighs(closes, swingLookback);
    const rsiLows = findSwingLows(rsi, swingLookback);
    const rsiHighs = findSwingHighs(rsi, swingLookback);

    // 看涨背离：两个价格摆动低点，第二个更低，但对应RSI更高
    for (let i = 1; i < priceLows.length; i++) {
      const prevIdx = priceLows[i - 1];
      const currIdx = priceLows[i];

      // 两个低点间距不能太远（最多60根K线=15小时）也不能太近（至少10根）
      if (currIdx - prevIdx > 60 || currIdx - prevIdx < 10) continue;

      // 价格创更低的低点
      if (closes[currIdx] >= closes[prevIdx]) continue;

      // RSI没有创更低的低点（形成更高的低点）
      if (rsi[currIdx] <= rsi[prevIdx]) continue;

      // RSI最好在超卖区附近
      if (rsi[currIdx] > 45) continue;

      const price = candles[currIdx].close;
      const recentLow = Math.min(...candles.slice(currIdx - 3, currIdx + 1).map(c => c.low));

      signals.push({
        indicator: 'RSIDivergence',
        direction: 'LONG',
        timestamp: candles[currIdx].closeTime,
        entryPrice: price,
        stopLoss: recentLow * 0.998, // 低点下方0.2%
        confidence: rsi[currIdx] < 30 ? 0.8 : 0.65,
        details: `RSI看涨背离 | 价格${closes[prevIdx].toFixed(1)}→${closes[currIdx].toFixed(1)}↓ | RSI ${rsi[prevIdx].toFixed(1)}→${rsi[currIdx].toFixed(1)}↑`,
      });
    }

    // 看跌背离：两个价格摆动高点，第二个更高，但对应RSI更低
    for (let i = 1; i < priceHighs.length; i++) {
      const prevIdx = priceHighs[i - 1];
      const currIdx = priceHighs[i];

      if (currIdx - prevIdx > 60 || currIdx - prevIdx < 10) continue;

      // 价格创更高的高点
      if (closes[currIdx] <= closes[prevIdx]) continue;

      // RSI没有创更高的高点
      if (rsi[currIdx] >= rsi[prevIdx]) continue;

      // RSI在超买区附近
      if (rsi[currIdx] < 55) continue;

      const price = candles[currIdx].close;
      const recentHigh = Math.max(...candles.slice(currIdx - 3, currIdx + 1).map(c => c.high));

      signals.push({
        indicator: 'RSIDivergence',
        direction: 'SHORT',
        timestamp: candles[currIdx].closeTime,
        entryPrice: price,
        stopLoss: recentHigh * 1.002,
        confidence: rsi[currIdx] > 70 ? 0.8 : 0.65,
        details: `RSI看跌背离 | 价格${closes[prevIdx].toFixed(1)}→${closes[currIdx].toFixed(1)}↑ | RSI ${rsi[prevIdx].toFixed(1)}→${rsi[currIdx].toFixed(1)}↓`,
      });
    }

    return signals;
  },
};
