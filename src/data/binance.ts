import type { Candle, FundingRate, Symbol, Interval } from './types';

const BASE_URL = 'https://fapi.binance.com';

/** 解析 Binance K线原始数据为 Candle 对象 */
function parseCandle(raw: any[]): Candle {
  return {
    openTime: raw[0],
    open: parseFloat(raw[1]),
    high: parseFloat(raw[2]),
    low: parseFloat(raw[3]),
    close: parseFloat(raw[4]),
    volume: parseFloat(raw[5]),
    closeTime: raw[6],
    quoteVolume: parseFloat(raw[7]),
    trades: raw[8],
  };
}

/** 获取K线数据（单次最多1500根） */
export async function fetchKlines(
  symbol: Symbol,
  interval: Interval = '15m',
  options: { limit?: number; startTime?: number; endTime?: number } = {}
): Promise<Candle[]> {
  const params = new URLSearchParams({
    symbol,
    interval,
    limit: String(options.limit ?? 1500),
  });
  if (options.startTime) params.set('startTime', String(options.startTime));
  if (options.endTime) params.set('endTime', String(options.endTime));

  const res = await fetch(`${BASE_URL}/fapi/v1/klines?${params}`);
  if (!res.ok) throw new Error(`Binance API error: ${res.status} ${await res.text()}`);
  const data: any[][] = await res.json() as any;
  return data.map(parseCandle);
}

/** 批量获取历史K线（自动分页） */
export async function fetchHistoricalKlines(
  symbol: Symbol,
  interval: Interval,
  startTime: number,
  endTime: number
): Promise<Candle[]> {
  const allCandles: Candle[] = [];
  let currentStart = startTime;

  while (currentStart < endTime) {
    const candles = await fetchKlines(symbol, interval, {
      startTime: currentStart,
      endTime,
      limit: 1500,
    });

    if (candles.length === 0) break;
    allCandles.push(...candles);
    currentStart = candles[candles.length - 1].closeTime + 1;

    console.log(`  已下载 ${allCandles.length} 根K线...`);
    await new Promise(r => setTimeout(r, 200));
  }

  return allCandles;
}

/** 获取资金费率历史 */
export async function fetchFundingRates(
  symbol: Symbol,
  options: { limit?: number; startTime?: number; endTime?: number } = {}
): Promise<FundingRate[]> {
  const params = new URLSearchParams({
    symbol,
    limit: String(options.limit ?? 1000),
  });
  if (options.startTime) params.set('startTime', String(options.startTime));
  if (options.endTime) params.set('endTime', String(options.endTime));

  const res = await fetch(`${BASE_URL}/fapi/v1/fundingRate?${params}`);
  if (!res.ok) throw new Error(`Binance API error: ${res.status} ${await res.text()}`);
  const data: any[] = await res.json() as any;
  return data.map(d => ({
    symbol: d.symbol,
    fundingRate: parseFloat(d.fundingRate),
    fundingTime: d.fundingTime,
  }));
}

/** 获取最新K线（用于Worker实时监控） */
export async function fetchLatestKlines(
  symbol: Symbol,
  interval: Interval = '15m',
  count: number = 100
): Promise<Candle[]> {
  return fetchKlines(symbol, interval, { limit: count });
}
