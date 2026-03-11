import type { Candle, FundingRate } from '../src/data/types';
import type { IndicatorSignal } from '../src/indicators/types';
import type { BacktestTrade, BacktestReport } from '../src/engine/types';
import { doubleLineReversal } from '../src/indicators/doubleLineReversal';
import { rsiDivergence } from '../src/indicators/rsiDivergence';
import { obvDivergence } from '../src/indicators/obvDivergence';
import { volumeClimax } from '../src/indicators/volumeClimax';
import { detectFundingRateSignalsForBacktest } from '../src/indicators/fundingRate';
import { printReport, printCombinationReport } from './report';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, '..', 'data');
const MAX_HOLD_BARS = 12; // 最多持有12根K线（3小时），给价格足够时间到目标
const TARGET_RR_RATIOS = [1, 1.5, 2]; // 测试三种止盈倍率

/**
 * 对单个信号进行回测
 * @param targetRR 止盈目标是风险的多少倍（1 = 1:1, 1.5 = 1:1.5, 2 = 1:2）
 */
function backtestSignal(
  signal: IndicatorSignal,
  candles: Candle[],
  signalIndex: number,
  targetRR: number
): BacktestTrade | null {
  const startIdx = signalIndex + 1;
  if (startIdx >= candles.length) return null;

  // 寻找入场点（3根K线内触及入场价）
  let entryIdx = -1;
  let actualEntryPrice = signal.entryPrice;

  for (let i = startIdx; i < Math.min(startIdx + 3, candles.length); i++) {
    if (signal.direction === 'LONG') {
      if (candles[i].high >= signal.entryPrice) {
        entryIdx = i;
        actualEntryPrice = signal.entryPrice;
        break;
      }
    } else {
      if (candles[i].low <= signal.entryPrice) {
        entryIdx = i;
        actualEntryPrice = signal.entryPrice;
        break;
      }
    }
  }

  // 3根K线内未触及入场价 → 放弃该信号
  if (entryIdx === -1) return null;

  // 计算止盈目标
  const risk = Math.abs(actualEntryPrice - signal.stopLoss);
  const takeProfit = signal.direction === 'LONG'
    ? actualEntryPrice + risk * targetRR
    : actualEntryPrice - risk * targetRR;

  // 逐根K线检查止盈/止损
  const maxIdx = Math.min(entryIdx + MAX_HOLD_BARS, candles.length - 1);
  let exitIdx = maxIdx;
  let exitPrice = candles[maxIdx].close;
  let exitReason: BacktestTrade['exitReason'] = 'timeout';

  for (let i = entryIdx; i <= maxIdx; i++) {
    if (signal.direction === 'LONG') {
      // 先检查止损（同一根K线内假设先触下方）
      if (candles[i].low <= signal.stopLoss) {
        exitIdx = i;
        exitPrice = signal.stopLoss;
        exitReason = 'stop_loss';
        break;
      }
      // 再检查止盈
      if (candles[i].high >= takeProfit) {
        exitIdx = i;
        exitPrice = takeProfit;
        exitReason = 'target';
        break;
      }
    } else {
      // 先检查止损
      if (candles[i].high >= signal.stopLoss) {
        exitIdx = i;
        exitPrice = signal.stopLoss;
        exitReason = 'stop_loss';
        break;
      }
      // 再检查止盈
      if (candles[i].low <= takeProfit) {
        exitIdx = i;
        exitPrice = takeProfit;
        exitReason = 'target';
        break;
      }
    }
  }

  const pnlPercent = signal.direction === 'LONG'
    ? (exitPrice - actualEntryPrice) / actualEntryPrice * 100
    : (actualEntryPrice - exitPrice) / actualEntryPrice * 100;

  return {
    signal,
    entryPrice: actualEntryPrice,
    exitPrice,
    stopLoss: signal.stopLoss,
    entryTime: candles[entryIdx].openTime,
    exitTime: candles[exitIdx].closeTime,
    pnlPercent,
    isWin: pnlPercent > 0,
    exitReason,
  };
}

/** 运行单个指标的回测 */
function runIndicatorBacktest(
  indicatorName: string,
  signals: IndicatorSignal[],
  candles: Candle[],
  targetRR: number
): BacktestReport {
  const trades: BacktestTrade[] = [];

  for (const signal of signals) {
    const idx = candles.findIndex(c => c.closeTime >= signal.timestamp);
    if (idx === -1) continue;

    const trade = backtestSignal(signal, candles, idx, targetRR);
    if (trade) trades.push(trade);
  }

  const wins = trades.filter(t => t.isWin).length;
  const losses = trades.length - wins;
  const winTrades = trades.filter(t => t.isWin);
  const lossTrades = trades.filter(t => !t.isWin);

  let maxConsecutiveLosses = 0;
  let currentLosses = 0;
  for (const t of trades) {
    if (!t.isWin) {
      currentLosses++;
      maxConsecutiveLosses = Math.max(maxConsecutiveLosses, currentLosses);
    } else {
      currentLosses = 0;
    }
  }

  const avgWin = winTrades.length > 0
    ? winTrades.reduce((s, t) => s + t.pnlPercent, 0) / winTrades.length
    : 0;
  const avgLoss = lossTrades.length > 0
    ? lossTrades.reduce((s, t) => s + t.pnlPercent, 0) / lossTrades.length
    : 0;

  return {
    indicatorName,
    symbol: '',
    totalSignals: trades.length,
    wins,
    losses,
    winRate: trades.length > 0 ? wins / trades.length : 0,
    avgWinPercent: avgWin,
    avgLossPercent: avgLoss,
    riskRewardRatio: avgLoss !== 0 ? Math.abs(avgWin / avgLoss) : 0,
    maxConsecutiveLosses,
    trades,
  };
}

/** 运行组合指标回测 */
function runCombinationBacktest(
  allSignals: Map<string, IndicatorSignal[]>,
  candles: Candle[],
  targetRR: number,
  minIndicators: number = 2
): BacktestReport {
  const timeWindow = 30 * 60 * 1000; // 30分钟窗口
  const allFlat: IndicatorSignal[] = [];
  for (const signals of allSignals.values()) {
    allFlat.push(...signals);
  }
  allFlat.sort((a, b) => a.timestamp - b.timestamp);

  const groups: IndicatorSignal[][] = [];
  const used = new Set<number>();

  for (let i = 0; i < allFlat.length; i++) {
    if (used.has(i)) continue;
    const group: IndicatorSignal[] = [allFlat[i]];
    used.add(i);

    for (let j = i + 1; j < allFlat.length; j++) {
      if (used.has(j)) continue;
      if (allFlat[j].direction !== allFlat[i].direction) continue;
      if (Math.abs(allFlat[j].timestamp - allFlat[i].timestamp) > timeWindow) continue;
      if (!group.some(g => g.indicator === allFlat[j].indicator)) {
        group.push(allFlat[j]);
        used.add(j);
      }
    }

    if (group.length >= minIndicators) {
      groups.push(group);
    }
  }

  const combinedSignals: IndicatorSignal[] = groups.map(group => {
    const direction = group[0].direction;
    return {
      indicator: group[0].indicator,
      direction,
      timestamp: group[0].timestamp,
      entryPrice: direction === 'LONG'
        ? Math.max(...group.map(s => s.entryPrice))
        : Math.min(...group.map(s => s.entryPrice)),
      stopLoss: direction === 'LONG'
        ? Math.min(...group.map(s => s.stopLoss))
        : Math.max(...group.map(s => s.stopLoss)),
      confidence: group.reduce((s, g) => s + g.confidence, 0) / group.length,
      details: `组合(${group.map(g => g.indicator).join(' + ')})`,
    };
  });

  return runIndicatorBacktest(
    `组合(≥${minIndicators}指标共振)`,
    combinedSignals,
    candles,
    targetRR
  );
}

async function main() {
  const symbols = ['BTCUSDT', 'ETHUSDT'] as const;

  for (const symbol of symbols) {
    const candleFile = path.join(DATA_DIR, `${symbol}_15m.json`);
    const fundingFile = path.join(DATA_DIR, `${symbol}_funding.json`);

    if (!fs.existsSync(candleFile)) {
      console.error(`数据文件不存在: ${candleFile}`);
      console.error('请先运行: npm run backtest:download');
      process.exit(1);
    }

    const candles: Candle[] = JSON.parse(fs.readFileSync(candleFile, 'utf-8'));
    const fundingRates: FundingRate[] = fs.existsSync(fundingFile)
      ? JSON.parse(fs.readFileSync(fundingFile, 'utf-8'))
      : [];

    console.log(`\n${'='.repeat(70)}`);
    console.log(`  ${symbol} 回测报告 (${candles.length} 根15分钟K线)`);
    console.log(`${'='.repeat(70)}`);

    // 检测所有指标信号
    const allIndicators = [
      { name: 'DoubleLineReversal', signals: doubleLineReversal.detect(candles) },
      { name: 'RSIDivergence', signals: rsiDivergence.detect(candles) },
      { name: 'OBVDivergence', signals: obvDivergence.detect(candles) },
      { name: 'VolumeClimax', signals: volumeClimax.detect(candles) },
      {
        name: 'FundingRateExtreme',
        signals: fundingRates.length > 0
          ? detectFundingRateSignalsForBacktest(fundingRates, candles)
          : [],
      },
    ];

    // 按不同R:R比率回测
    for (const rr of TARGET_RR_RATIOS) {
      console.log(`\n${'─'.repeat(70)}`);
      console.log(`  止盈止损比 1:${rr} (最多持有${MAX_HOLD_BARS}根K线=${MAX_HOLD_BARS * 15}分钟)`);
      console.log(`${'─'.repeat(70)}`);

      const signalMap = new Map<string, IndicatorSignal[]>();

      for (const ind of allIndicators) {
        signalMap.set(ind.name, ind.signals);
        const report = runIndicatorBacktest(ind.name, ind.signals, candles, rr);
        report.symbol = symbol;
        printReport(report);
      }

      // 组合回测
      const combo2 = runCombinationBacktest(signalMap, candles, rr, 2);
      combo2.symbol = symbol;
      printCombinationReport(combo2);
    }
  }
}

main().catch(console.error);
