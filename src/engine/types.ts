import type { IndicatorSignal, SignalDirection } from '../indicators/types';

/** 综合信号 */
export interface CompositeSignal {
  symbol: string;
  direction: SignalDirection;
  timestamp: number;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  riskPercent: number;   // 风险百分比
  rewardPercent: number; // 收益百分比
  strength: number;      // 1-5星
  indicators: IndicatorSignal[];
}

/** 回测交易记录 */
export interface BacktestTrade {
  signal: IndicatorSignal;
  entryPrice: number;
  exitPrice: number;
  stopLoss: number;
  entryTime: number;
  exitTime: number;
  pnlPercent: number;
  isWin: boolean;
  exitReason: 'target' | 'stop_loss' | 'timeout';
}

/** 回测报告 */
export interface BacktestReport {
  indicatorName: string;
  symbol: string;
  totalSignals: number;
  wins: number;
  losses: number;
  winRate: number;
  avgWinPercent: number;
  avgLossPercent: number;
  riskRewardRatio: number;
  maxConsecutiveLosses: number;
  trades: BacktestTrade[];
}
