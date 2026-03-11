import type { CompositeSignal } from '../engine/types';

/** 根据币种决定价格小数位 */
function priceDecimals(symbol: string): number {
  return symbol.includes('BTC') ? 1 : 2;
}

/** 构建飞书卡片消息 */
function buildFeishuCard(signal: CompositeSignal): object {
  const isBull = signal.direction === 'LONG';
  const directionText = isBull ? '做多 LONG' : '做空 SHORT';
  const stars = '★'.repeat(signal.strength) + '☆'.repeat(5 - signal.strength);
  const time = new Date(signal.timestamp).toISOString().replace('T', ' ').slice(0, 19);
  const dec = priceDecimals(signal.symbol);

  const indicatorLines = signal.indicators.map(ind => {
    const conf = (ind.confidence * 100).toFixed(0);
    return `- **${ind.indicator}** (${conf}%): ${ind.details}`;
  });

  const content = [
    `**信号强度**: ${stars}`,
    `**时间**: ${time} UTC`,
    '',
    '---',
    '',
    `**入场价**: ${signal.entryPrice.toFixed(dec)}`,
    `**止盈价**: ${signal.takeProfit.toFixed(dec)}  (+${signal.rewardPercent.toFixed(2)}%)`,
    `**止损价**: ${signal.stopLoss.toFixed(dec)}  (-${signal.riskPercent.toFixed(2)}%)`,
    `**盈亏比**: 1 : 1.5`,
    '',
    '---',
    '',
    '**触发指标**:',
    ...indicatorLines,
  ].join('\n');

  return {
    msg_type: 'interactive',
    card: {
      header: {
        title: {
          tag: 'plain_text',
          content: `${signal.symbol} ${directionText}`,
        },
        template: isBull ? 'green' : 'red',
      },
      elements: [
        {
          tag: 'div',
          text: {
            tag: 'lark_md',
            content,
          },
        },
        {
          tag: 'note',
          elements: [
            {
              tag: 'plain_text',
              content: `TradeIndex 15min Monitor | ${signal.indicators.length} 个指标共振`,
            },
          ],
        },
      ],
    },
  };
}

/** 发送飞书通知 */
export async function sendFeishuNotification(
  webhookUrl: string,
  signal: CompositeSignal
): Promise<boolean> {
  if (!webhookUrl) return false;

  const body = buildFeishuCard(signal);

  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    console.error(`飞书通知发送失败: ${res.status} ${await res.text()}`);
    return false;
  }

  return true;
}

/** 批量发送信号通知 */
export async function notifySignals(
  webhookUrl: string,
  signals: CompositeSignal[]
): Promise<number> {
  let sent = 0;
  for (const signal of signals) {
    const ok = await sendFeishuNotification(webhookUrl, signal);
    if (ok) sent++;
  }
  return sent;
}
