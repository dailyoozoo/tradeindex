import type { FundingRate, Candle } from '../data/types';
import type { IndicatorSignal, IndicatorName } from './types';

const INDICATOR_NAME: IndicatorName = 'FundingRateExtreme';

/** 资金费率极值检测（实时用，只检测最新一条） */
export function detectFundingRateSignals(
  fundingRates: FundingRate[],
  currentPrice: number
): IndicatorSignal[] {
  const signals: IndicatorSignal[] = [];
  if (fundingRates.length === 0) return signals;

  const latest = fundingRates[fundingRates.length - 1];
  return checkFundingRate(latest, currentPrice);
}

/** 资金费率极值检测（回测用，遍历所有历史费率） */
export function detectFundingRateSignalsForBacktest(
  fundingRates: FundingRate[],
  candles: Candle[]
): IndicatorSignal[] {
  const signals: IndicatorSignal[] = [];
  if (fundingRates.length === 0 || candles.length === 0) return signals;

  for (const fr of fundingRates) {
    // 找到资金费率结算时刻对应的K线
    const candleIdx = candles.findIndex(c => c.closeTime >= fr.fundingTime);
    if (candleIdx === -1) continue;

    const price = candles[candleIdx].close;
    const sigs = checkFundingRate(fr, price);
    signals.push(...sigs);
  }

  return signals;
}

/** 检测单条资金费率是否极端 */
function checkFundingRate(fr: FundingRate, currentPrice: number): IndicatorSignal[] {
  const signals: IndicatorSignal[] = [];
  const rate = fr.fundingRate;
  const riskAmount = currentPrice * 0.004;

  // 资金费率 > 0.05% = 市场偏多，> 0.1%更强
  if (rate > 0.0005) {
    const extremeLevel = Math.min((rate - 0.0005) / 0.002, 1);
    signals.push({
      indicator: INDICATOR_NAME,
      direction: 'SHORT',
      timestamp: fr.fundingTime,
      entryPrice: currentPrice,
      stopLoss: currentPrice + riskAmount,
      confidence: 0.55 + extremeLevel * 0.3,
      details: `资金费率 ${(rate * 100).toFixed(4)}% 偏高 | 市场过度做多`,
    });
  }

  // 资金费率 < -0.05%
  if (rate < -0.0005) {
    const extremeLevel = Math.min((Math.abs(rate) - 0.0005) / 0.002, 1);
    signals.push({
      indicator: INDICATOR_NAME,
      direction: 'LONG',
      timestamp: fr.fundingTime,
      entryPrice: currentPrice,
      stopLoss: currentPrice - riskAmount,
      confidence: 0.55 + extremeLevel * 0.3,
      details: `资金费率 ${(rate * 100).toFixed(4)}% 偏低 | 市场过度做空`,
    });
  }

  return signals;
}
