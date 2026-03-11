import { fetchLatestKlines } from './data/binance';
import { detectLatestSignals } from './engine/signalEngine';
import { notifySignals } from './notify/feishu';
import type { Symbol } from './data/types';

interface Env {
  FEISHU_WEBHOOK_URL: string;
  SIGNAL_CACHE: KVNamespace;
}

const SYMBOLS: Symbol[] = ['BTCUSDT', 'ETHUSDT'];

/** 生成信号去重key */
function signalKey(symbol: string, direction: string, timestamp: number): string {
  const window = Math.floor(timestamp / (15 * 60 * 1000));
  return `signal:${symbol}:${direction}:${window}`;
}

/** 检查当前是否在15分钟K线收盘附近（±2分钟） */
function isNearCandleClose(): boolean {
  const now = new Date();
  const minute = now.getMinutes();
  const remainder = minute % 15;
  return remainder >= 13 || remainder <= 1;
}

export default {
  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    if (!isNearCandleClose()) {
      console.log('未到K线收盘时间，跳过');
      return;
    }

    console.log(`[${new Date().toISOString()}] 开始检测信号...`);

    for (const symbol of SYMBOLS) {
      try {
        // 获取最新100根K线（指标计算需要足够的历史数据）
        const candles = await fetchLatestKlines(symbol, '15m', 100);

        // 检测信号（仅使用回测验证过的指标：OBV背离、RSI背离、双线反转）
        const signals = detectLatestSignals(candles, symbol);

        if (signals.length === 0) {
          console.log(`${symbol}: 无信号`);
          continue;
        }

        // 过滤已推送的信号
        const newSignals = [];
        for (const signal of signals) {
          const key = signalKey(signal.symbol, signal.direction, signal.timestamp);
          const sent = await env.SIGNAL_CACHE.get(key);
          if (!sent) {
            newSignals.push(signal);
          } else {
            console.log(`${symbol}: ${signal.direction} 信号已推送过，跳过`);
          }
        }

        if (newSignals.length > 0) {
          const sent = await notifySignals(env.FEISHU_WEBHOOK_URL, newSignals);
          console.log(`${symbol}: 推送了 ${sent} 条信号`);

          // 标记已推送（TTL 1小时）
          for (const signal of newSignals) {
            const key = signalKey(signal.symbol, signal.direction, signal.timestamp);
            ctx.waitUntil(
              env.SIGNAL_CACHE.put(key, '1', { expirationTtl: 3600 })
            );
          }
        }
      } catch (err) {
        console.error(`${symbol} 处理失败:`, err);
      }
    }
  },

  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/__scheduled') {
      await this.scheduled({} as ScheduledEvent, env, ctx);
      return new Response('Scheduled handler executed', { status: 200 });
    }

    if (url.pathname === '/health') {
      return new Response(JSON.stringify({
        status: 'ok',
        timestamp: new Date().toISOString(),
        symbols: SYMBOLS,
        indicators: ['OBVDivergence', 'RSIDivergence', 'DoubleLineReversal'],
        targetRR: '1:1.5',
      }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response('TradeIndex Monitor - BTC/ETH 15min Signal System', { status: 200 });
  },
};
