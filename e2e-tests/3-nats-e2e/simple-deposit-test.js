/**
 * 简单的充值事件测试
 * 模拟blockscanner发送Transfer事件到NATS，测试SaaS Backend处理
 */

const { connect } = require('nats');
const axios = require('axios');

async function testDepositFlow() {
  console.log('🚀 开始简单充值事件测试');
  
  let nats = null;
  
  try {
    // 1. 连接NATS
    console.log('📡 连接NATS服务器...');
    nats = await connect({ 
      servers: 'nats://localhost:4222',
      timeout: 5000
    });
    console.log('✅ NATS连接成功');

    // 2. 检查SaaS服务
    console.log('🔍 检查SaaS服务状态...');
    try {
      const healthResponse = await axios.get('http://localhost:3000/api/external/health', { timeout: 5000 });
      console.log('✅ SaaS服务正常:', healthResponse.data.data.status);
      console.log('🔧 区块链监听器状态:', healthResponse.data.data.services?.blockchainMonitor || 'unknown');
    } catch (error) {
      console.log('❌ SaaS服务连接失败:', error.message);
      console.log('💡 请确保SaaS服务已启动: ENABLE_BLOCKCHAIN_MONITOR=true pnpm run dev');
      return;
    }

    // 3. 模拟USDT Transfer事件 (blockscanner格式)
    console.log('\n📤 发送USDT Transfer事件...');
    
    const transferEvent = {
      from: '0x1234567890123456789012345678901234567890',
      to: '0x742d35Cc6565C42c2b50f2F3B96F67a92D4dE0D7', // 测试钱包地址
      value: '1000000000000000000', // 1 USDT
      address: '0x337610d27c682E347C9cD60BD4b3b107C9d34dDd', // USDT合约地址
      txHash: '0x' + Math.random().toString(16).substr(2, 64),
      blockNumber: Math.floor(Math.random() * 1000000) + 12000000,
      logIndex: 0,
      transactionIndex: 0,
      blockHash: '0x' + Math.random().toString(16).substr(2, 64)
    };

    console.log('事件数据:', {
      from: transferEvent.from,
      to: transferEvent.to,
      value: transferEvent.value,
      txHash: transferEvent.txHash
    });

    // 4. 发布到实际的blockscanner主题
    const subject = 'zkpay.bsc.USDT.Transfer';
    nats.publish(subject, JSON.stringify(transferEvent));
    console.log(`✅ 事件已发布到主题: ${subject}`);

    // 5. 等待处理
    console.log('⏳ 等待3秒，观察SaaS服务日志...');
    await new Promise(resolve => setTimeout(resolve, 3000));

    console.log('\n🎯 测试完成！');
    console.log('💡 请检查以下日志确认事件处理:');
    console.log('  - SaaS服务日志: 应该显示"收到代币Transfer事件"');
    console.log('  - 如果找到用户钱包，应该创建充值记录');
    console.log('  - 如果企业配置了Webhook，应该发送通知');

  } catch (error) {
    console.error('❌ 测试失败:', error.message);
  } finally {
    // 6. 清理
    if (nats) {
      await nats.close();
      console.log('🔌 NATS连接已关闭');
    }
  }
}

// 运行测试
testDepositFlow();

