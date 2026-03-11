import type { BacktestReport } from '../src/engine/types';

/** 打印单个指标回测报告 */
export function printReport(report: BacktestReport): void {
  const winRatePct = (report.winRate * 100).toFixed(1);
  const passed = report.winRate >= 0.6 ? '✅' : '❌';

  console.log(`\n${passed} ${report.indicatorName}`);
  console.log(`  信号数量: ${report.totalSignals}`);
  console.log(`  胜率: ${winRatePct}% (${report.wins}胜/${report.losses}负)`);
  console.log(`  平均盈利: ${report.avgWinPercent.toFixed(3)}%`);
  console.log(`  平均亏损: ${report.avgLossPercent.toFixed(3)}%`);
  console.log(`  盈亏比: ${report.riskRewardRatio.toFixed(2)}`);
  console.log(`  最大连续亏损: ${report.maxConsecutiveLosses}次`);
}

/** 打印组合指标回测报告 */
export function printCombinationReport(report: BacktestReport): void {
  const winRatePct = (report.winRate * 100).toFixed(1);
  const passed = report.winRate >= 0.7 ? '✅✅' : report.winRate >= 0.6 ? '✅' : '❌';

  console.log(`\n${passed} ${report.indicatorName}`);
  console.log(`  组合信号数量: ${report.totalSignals}`);
  console.log(`  胜率: ${winRatePct}% (${report.wins}胜/${report.losses}负)`);
  console.log(`  平均盈利: ${report.avgWinPercent.toFixed(3)}%`);
  console.log(`  平均亏损: ${report.avgLossPercent.toFixed(3)}%`);
  console.log(`  盈亏比: ${report.riskRewardRatio.toFixed(2)}`);
  console.log(`  最大连续亏损: ${report.maxConsecutiveLosses}次`);

  if (report.winRate >= 0.7) {
    console.log(`  >>> 达标！胜率>70%，可用于实盘监控 <<<`);
  }
}
