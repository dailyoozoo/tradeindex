import type { Candle } from '../data/types';
import type { Indicator, IndicatorSignal } from './types';

export const volumeClimax: Indicator = {
  name: 'VolumeClimax',

  detect(candles: Candle[]): IndicatorSignal[] {
    const signals: IndicatorSignal[] = [];
    const lookback = 20;

    if (candles.length < lookback + 1) return signals;

    for (let i = lookback; i < candles.length; i++) {
      const c = candles[i];

      // 计算前20根K线的平均成交量
      let avgVolume = 0;
      for (let j = i - lookback; j < i; j++) {
        avgVolume += candles[j].volume;
      }
      avgVolume /= lookback;

      // 成交量 > 平均成交量的2.5倍（从2倍提高到2.5倍）
      if (c.volume <= avgVolume * 2.5) continue;

      const body = Math.abs(c.close - c.open);
      const upperWick = c.high - Math.max(c.open, c.close);
      const lowerWick = Math.min(c.open, c.close) - c.low;
      const range = c.high - c.low;
      if (range === 0) continue;

      const bodyOrMin = Math.max(body, range * 0.05); // 最小实体按振幅5%算
      const volumeRatio = c.volume / avgVolume;

      // 长下影线（> 实体2倍）且下影线 > 振幅40% = 看涨信号
      if (lowerWick > bodyOrMin * 2 && lowerWick / range > 0.4) {
        // 额外过滤：收盘价应该在上半部分（表示多方收复）
        if (c.close < c.low + range * 0.4) continue;

        signals.push({
          indicator: 'VolumeClimax',
          direction: 'LONG',
          timestamp: c.closeTime,
          entryPrice: c.close,
          stopLoss: c.low * 0.999,
          confidence: Math.min(0.6 + (volumeRatio - 2.5) * 0.08, 0.85),
          details: `放量长下影线 | 量比${volumeRatio.toFixed(1)}x | 下影占比${(lowerWick / range * 100).toFixed(0)}%`,
        });
      }

      // 长上影线（> 实体2倍）且上影线 > 振幅40% = 看跌信号
      if (upperWick > bodyOrMin * 2 && upperWick / range > 0.4) {
        // 收盘价应该在下半部分
        if (c.close > c.high - range * 0.4) continue;

        signals.push({
          indicator: 'VolumeClimax',
          direction: 'SHORT',
          timestamp: c.closeTime,
          entryPrice: c.close,
          stopLoss: c.high * 1.001,
          confidence: Math.min(0.6 + (volumeRatio - 2.5) * 0.08, 0.85),
          details: `放量长上影线 | 量比${volumeRatio.toFixed(1)}x | 上影占比${(upperWick / range * 100).toFixed(0)}%`,
        });
      }
    }

    return signals;
  },
};
