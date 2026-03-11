import { ProxyAgent, setGlobalDispatcher } from 'undici';
// 本地回测走代理
setGlobalDispatcher(new ProxyAgent(process.env.HTTPS_PROXY || 'http://127.0.0.1:7897'));

import { fetchHistoricalKlines, fetchFundingRates } from '../src/data/binance';
import type { Symbol } from '../src/data/types';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SYMBOLS: Symbol[] = ['BTCUSDT', 'ETHUSDT'];
const DATA_DIR = path.join(__dirname, '..', 'data');

async function download() {
  // 近2个月
  const endTime = Date.now();
  const startTime = endTime - 60 * 24 * 60 * 60 * 1000;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  for (const symbol of SYMBOLS) {
    console.log(`\n=== 下载 ${symbol} 15分钟K线数据 ===`);
    console.log(`时间范围: ${new Date(startTime).toISOString()} ~ ${new Date(endTime).toISOString()}`);

    const candles = await fetchHistoricalKlines(symbol, '15m', startTime, endTime);
    const filePath = path.join(DATA_DIR, `${symbol}_15m.json`);
    fs.writeFileSync(filePath, JSON.stringify(candles, null, 2));
    console.log(`已保存 ${candles.length} 根K线到 ${filePath}`);

    // 下载资金费率
    console.log(`下载 ${symbol} 资金费率数据...`);
    const fundingRates = await fetchFundingRates(symbol, { startTime, endTime, limit: 1000 });
    const frPath = path.join(DATA_DIR, `${symbol}_funding.json`);
    fs.writeFileSync(frPath, JSON.stringify(fundingRates, null, 2));
    console.log(`已保存 ${fundingRates.length} 条资金费率到 ${frPath}`);
  }

  console.log('\n下载完成！');
}

download().catch(console.error);
