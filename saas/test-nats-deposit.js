/**
 * 测试NATS充值事件处理
 */
const { connect } = require('nats');

async function testDepositEvent() {
  try {
    // 连接NATS
    const nats = await connect({ servers: 'nats://localhost:4222' });
    console.log('✅ NATS连接成功');

    // 模拟充值事件数据
    const depositEvent = {
      eventType: 'deposit_detected',
      timestamp: new Date().toISOString(),
      chainId: '97',
      txHash: '0x' + Math.random().toString(16).substr(2, 64),
      blockNumber: 12345678,
      deposit: {
        uid: 'e2etestuser001',
        userWalletAddress: '0x742d35Cc6565C42c2b50f2F3B96F67a92D4dE0D7', // 测试地址
        tokenAddress: '0x337610d27c682E347C9cD60BD4b3b107C9d34dDd', // USDT
        tokenSymbol: 'USDT',
        amount: '1000000000000000000', // 1 USDT
        amountFormatted: '1.0',
        fromAddress: '0x1234567890123456789012345678901234567890',
        enterpriseId: '9ae7bd07-6832-4f92-8c66-df5e858aedd9' // 测试企业ID
      }
    };

    // 发布事件到NATS
    nats.publish('saas.events.deposit_detected', JSON.stringify(depositEvent));
    console.log('✅ 充值事件已发布:', {
      txHash: depositEvent.txHash,
      amount: depositEvent.deposit.amountFormatted,
      token: depositEvent.deposit.tokenSymbol
    });

    // 等待处理
    await new Promise(resolve => setTimeout(resolve, 2000));

    // 关闭连接
    await nats.close();
    console.log('✅ NATS连接已关闭');

  } catch (error) {
    console.error('❌ 测试失败:', error.message);
    process.exit(1);
  }
}

// 运行测试
testDepositEvent();

