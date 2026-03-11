import type { Candle, FundingRate } from '../data/types';
import type { IndicatorSignal, SignalDirection } from '../indicators/types';
import type { CompositeSignal } from './types';
import { rsiDivergence } from '../indicators/rsiDivergence';
import { obvDivergence } from '../indicators/obvDivergence';
import { doubleLineReversal } from '../indicators/doubleLineReversal';

/** 回测验证通过的指标（按胜率排序） */
const ACTIVE_INDICATORS = [
  obvDivergence,    // BTC 88.6%, ETH 81.8% @1:1
  rsiDivergence,    // BTC 81.8%, ETH 81.3% @1:1
  doubleLineReversal, // 辅助指标，正期望值，组合增强
];

/** 止盈止损比 */
const TARGET_RR = 1.5;

/** 检测所有活跃指标的信号 */
export function detectAllSignals(candles: Candle[]): IndicatorSignal[] {
  const signals: IndicatorSignal[] = [];
  for (const indicator of ACTIVE_INDICATORS) {
    signals.push(...indicator.detect(candles));
  }
  return signals;
}

/** 在时间窗口内聚合同方向信号，生成综合交易信号 */
export function aggregateSignals(
  signals: IndicatorSignal[],
  symbol: string,
  timeWindow: number = 30 * 60 * 1000 // 30分钟
): CompositeSignal[] {
  if (signals.length === 0) return [];

  const sorted = [...signals].sort((a, b) => a.timestamp - b.timestamp);
  const composites: CompositeSignal[] = [];
  const used = new Set<number>();

  for (let i = 0; i < sorted.length; i++) {
    if (used.has(i)) continue;

    const group: IndicatorSignal[] = [sorted[i]];
    used.add(i);
    const direction = sorted[i].direction;
    const baseTime = sorted[i].timestamp;

    // 找时间窗口内同方向的不同指标信号
    for (let j = i + 1; j < sorted.length; j++) {
      if (used.has(j)) continue;
      if (sorted[j].direction !== direction) continue;
      if (Math.abs(sorted[j].timestamp - baseTime) > timeWindow) continue;
      if (group.some(g => g.indicator === sorted[j].indicator)) continue;
      group.push(sorted[j]);
      used.add(j);
    }

    // 每个指标只保留置信度最高的
    const bestByIndicator = new Map<string, IndicatorSignal>();
    for (const sig of group) {
      const existing = bestByIndicator.get(sig.indicator);
      if (!existing || sig.confidence > existing.confidence) {
        bestByIndicator.set(sig.indicator, sig);
      }
    }
    const uniqueSignals = Array.from(bestByIndicator.values());

    // 计算信号强度（1-5星）
    const indicatorCount = uniqueSignals.length;
    const avgConfidence = uniqueSignals.reduce((s, sig) => s + sig.confidence, 0) / indicatorCount;

    let strength: number;
    if (indicatorCount >= 3) strength = 5;
    else if (indicatorCount === 2) strength = 4;
    else if (avgConfidence >= 0.75) strength = 3;
    else if (avgConfidence >= 0.6) strength = 2;
    else strength = 1;

    // 综合入场价和止损价
    const entryPrice = direction === 'LONG'
      ? Math.max(...uniqueSignals.map(s => s.entryPrice))
      : Math.min(...uniqueSignals.map(s => s.entryPrice));
    const stopLoss = direction === 'LONG'
      ? Math.min(...uniqueSignals.map(s => s.stopLoss))
      : Math.max(...uniqueSignals.map(s => s.stopLoss));

    // 计算止盈目标（1:1.5 R:R）
    const risk = Math.abs(entryPrice - stopLoss);
    const takeProfit = direction === 'LONG'
      ? entryPrice + risk * TARGET_RR
      : entryPrice - risk * TARGET_RR;

    const riskPercent = (risk / entryPrice) * 100;
    const rewardPercent = riskPercent * TARGET_RR;

    composites.push({
      symbol,
      direction,
      timestamp: baseTime,
      entryPrice,
      stopLoss,
      takeProfit,
      riskPercent,
      rewardPercent,
      strength,
      indicators: uniqueSignals,
    });
  }

  // 只推送2星及以上的信号
  return composites.filter(c => c.strength >= 2);
}

/** 只检测最新K线的信号（Worker实时用） */
export function detectLatestSignals(
  candles: Candle[],
  symbol: string
): CompositeSignal[] {
  const allSignals = detectAllSignals(candles);

  // 只保留最后2根K线触发的信号
  const lastCandle = candles[candles.length - 1];
  const recentSignals = allSignals.filter(
    s => Math.abs(s.timestamp - lastCandle.closeTime) <= 30 * 60 * 1000
  );

  return aggregateSignals(recentSignals, symbol);
}
