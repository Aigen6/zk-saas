/**
 * 简单的NATS消息发送测试
 * 发送Transfer事件消息，查看SaaS服务日志是否有反应
 */

const { connect } = require('nats');

async function sendTestMessage() {
  console.log('🚀 开始NATS消息发送测试');
  
  try {
    // 连接NATS
    const nc = await connect({ servers: 'localhost:4222' });
    console.log('✅ NATS连接成功');
    
    // 构造测试Transfer事件
    const transferEvent = {
      from: '0x1234567890123456789012345678901234567890',
      to: '0x6302A773aD151472bdc2340412716a883cFfe434', // 测试钱包地址
      value: '2000000000000000000', // 2.0 USDT (18 decimals)
      address: '0x337610d27c682E347C9cD60BD4b3b107C9d34dDd', // USDT合约地址
      txHash: `0x${Math.random().toString(16).substr(2, 64)}`,
      blockNumber: 12345678,
      logIndex: 0,
      transactionIndex: 0,
      blockHash: `0x${Math.random().toString(16).substr(2, 64)}`
    };
    
    console.log('📤 发送Transfer事件到 zkpay.bsc.USDT.Transfer');
    console.log('事件数据:', JSON.stringify(transferEvent, null, 2));
    
    // 发送到SaaS监听的主题
    nc.publish('zkpay.bsc.USDT.Transfer', JSON.stringify(transferEvent));
    
    // 也尝试发送到通用Transfer主题
    nc.publish('zkpay.bsc.*.Transfer', JSON.stringify(transferEvent));
    
    console.log('✅ 消息发送完成');
    console.log('💡 请检查SaaS服务日志: tail -f /Users/qizhongzhu/zk_saas/saas/saas-service.log');
    
    // 等待一下让消息传递
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    await nc.close();
    console.log('🔌 NATS连接已关闭');
    
  } catch (error) {
    console.error('❌ 测试失败:', error.message);
  }
}

// 运行测试
sendTestMessage();

