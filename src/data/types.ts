/** K线数据 */
export interface Candle {
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  closeTime: number;
  quoteVolume: number;
  trades: number;
}

/** 资金费率 */
export interface FundingRate {
  symbol: string;
  fundingRate: number;
  fundingTime: number;
}

/** 交易对 */
export type Symbol = 'BTCUSDT' | 'ETHUSDT';

/** K线周期 */
export type Interval = '15m' | '1h' | '4h' | '1d';
