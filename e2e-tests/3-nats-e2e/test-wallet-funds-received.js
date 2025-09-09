/**
 * 测试GlobalWalletFactory的WalletFundsReceived事件
 * 模拟用户钱包接收资金时触发的集中化事件
 */

const { connect } = require('nats');

class WalletFundsReceivedTest {
  constructor() {
    this.nats = null;
    this.testResults = {
      total: 0,
      passed: 0,
      failed: 0,
      details: []
    };
  }

  async initialize() {
    try {
      console.log('🚀 初始化WalletFundsReceived事件测试');
      
      // 连接NATS
      this.nats = await connect({ 
        servers: 'nats://localhost:4222',
        timeout: 5000
      });
      
      console.log('✅ NATS连接成功');
      
      // 检查SaaS服务
      const axios = require('axios');
      const healthResponse = await axios.get('http://localhost:3000/api/external/health', { timeout: 5000 });
      console.log('✅ SaaS服务状态:', healthResponse.data.data.status);
      
    } catch (error) {
      console.error('❌ 初始化失败:', error.message);
      throw error;
    }
  }

  /**
   * 测试原生代币接收事件 (BNB)
   */
  async testNativeTokenReceived() {
    const testName = '原生代币接收事件';
    this.testResults.total++;
    
    try {
      console.log('\n📋 测试:', testName);
      
      // 模拟GlobalWalletFactory的WalletFundsReceived事件
      const walletFundsEvent = {
        enterpriseContract: '0x9579F641083c976B4628516d786D81082374353c', // 企业合约地址
        wallet: '0x742d35Cc6565C42c2b50f2F3B96F67a92D4dE0D7',           // 用户钱包地址
        token: '0x0000000000000000000000000000000000000000',           // 原生代币 (BNB)
        amount: '500000000000000000',                                  // 0.5 BNB
        from: '0x1234567890123456789012345678901234567890',            // 发送方
        txHash: '0x' + Math.random().toString(16).substr(2, 64),
        blockNumber: Math.floor(Math.random() * 1000000) + 12000000
      };

      console.log('📤 发布WalletFundsReceived事件 (BNB):', {
        wallet: walletFundsEvent.wallet,
        amount: walletFundsEvent.amount,
        from: walletFundsEvent.from,
        txHash: walletFundsEvent.txHash
      });

      // 发布到集中化事件主题 (需要实际的Factory地址)
      // 这里使用示例地址，实际应该从数据库获取
      const factoryAddress = '0x1234567890123456789012345678901234567890'; // 示例Factory地址
      const subject = `zkpay.bsc.${factoryAddress.toLowerCase()}.WalletFundsReceived`;
      
      this.nats.publish(subject, JSON.stringify(walletFundsEvent));
      
      await this.sleep(3000);
      
      console.log('✅ 原生代币接收事件发布成功');
      
      this.testResults.passed++;
      this.testResults.details.push({ 
        test: testName, 
        status: 'PASSED', 
        txHash: walletFundsEvent.txHash,
        subject 
      });

    } catch (error) {
      console.error('❌ 测试失败:', error.message);
      this.testResults.failed++;
      this.testResults.details.push({ test: testName, status: 'FAILED', error: error.message });
    }
  }

  /**
   * 测试ERC20代币接收事件 (USDT)
   */
  async testERC20TokenReceived() {
    const testName = 'ERC20代币接收事件';
    this.testResults.total++;
    
    try {
      console.log('\n📋 测试:', testName);
      
      // 模拟USDT接收事件
      const walletFundsEvent = {
        enterpriseContract: '0x9579F641083c976B4628516d786D81082374353c',
        wallet: '0x742d35Cc6565C42c2b50f2F3B96F67a92D4dE0D7',
        token: '0x337610d27c682E347C9cD60BD4b3b107C9d34dDd',           // USDT合约
        amount: '2000000000000000000',                                  // 2 USDT
        from: '0x1234567890123456789012345678901234567890',
        txHash: '0x' + Math.random().toString(16).substr(2, 64),
        blockNumber: Math.floor(Math.random() * 1000000) + 12000000
      };

      console.log('📤 发布WalletFundsReceived事件 (USDT):', {
        wallet: walletFundsEvent.wallet,
        token: 'USDT',
        amount: walletFundsEvent.amount,
        txHash: walletFundsEvent.txHash
      });

      const factoryAddress = '0x1234567890123456789012345678901234567890';
      const subject = `zkpay.bsc.${factoryAddress.toLowerCase()}.WalletFundsReceived`;
      
      this.nats.publish(subject, JSON.stringify(walletFundsEvent));
      
      await this.sleep(3000);
      
      console.log('✅ ERC20代币接收事件发布成功');
      
      this.testResults.passed++;
      this.testResults.details.push({ 
        test: testName, 
        status: 'PASSED', 
        txHash: walletFundsEvent.txHash,
        subject 
      });

    } catch (error) {
      console.error('❌ 测试失败:', error.message);
      this.testResults.failed++;
      this.testResults.details.push({ test: testName, status: 'FAILED', error: error.message });
    }
  }

  async sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 运行所有测试
   */
  async runTests() {
    try {
      console.log('\n🎯 开始WalletFundsReceived事件测试');
      
      await this.initialize();
      
      console.log('\n⏳ 等待5秒，确保服务就绪...');
      await this.sleep(5000);
      
      // 运行测试
      await this.testNativeTokenReceived();
      await this.testERC20TokenReceived();
      
      // 等待事件处理
      console.log('\n⏳ 等待事件处理完成...');
      await this.sleep(3000);
      
      // 输出结果
      this.printResults();
      
    } catch (error) {
      console.error('❌ 测试运行失败:', error.message);
    } finally {
      if (this.nats) {
        await this.nats.close();
        console.log('🔌 NATS连接已关闭');
      }
    }
  }

  printResults() {
    console.log('\n📊 测试结果:');
    console.log(`总计: ${this.testResults.total}`);
    console.log(`通过: ${this.testResults.passed}`);
    console.log(`失败: ${this.testResults.failed}`);
    
    if (this.testResults.details.length > 0) {
      console.log('\n📋 详细结果:');
      this.testResults.details.forEach(detail => {
        const status = detail.status === 'PASSED' ? '✅' : '❌';
        console.log(`${status} ${detail.test}`);
        if (detail.txHash) console.log(`   TxHash: ${detail.txHash}`);
        if (detail.subject) console.log(`   Subject: ${detail.subject}`);
        if (detail.error) console.log(`   Error: ${detail.error}`);
      });
    }
    
    console.log('\n💡 检查SaaS服务日志确认事件处理结果');
  }
}

// 运行测试
const test = new WalletFundsReceivedTest();
test.runTests().then(() => {
  process.exit(0);
}).catch(error => {
  console.error('测试异常退出:', error);
  process.exit(1);
});

