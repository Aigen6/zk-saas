/**
 * 监听器存在性测试
 * 检查是否有监听器在监听我们的NATS消息
 */

const { connect } = require('nats');

class MonitorListenerTest {
  constructor() {
    this.nats = null;
  }

  async initialize() {
    console.log('🔧 初始化监听器检测...');
    
    // 连接NATS
    this.nats = await connect({ servers: 'nats://localhost:4222' });
    console.log('✅ NATS连接成功');
  }

  async testListenerExistence() {
    console.log('\n📋 测试: 检查NATS监听器存在性');
    
    try {
      // 发送测试消息并监控是否有响应
      const testTopics = [
        'zkpay.bsc.USDT.Transfer',
        'zkpay.bsc.*.Transfer',
        'zkpay.test.message'
      ];
      
      for (const topic of testTopics) {
        console.log(`\n📤 发送消息到主题: ${topic}`);
        
        const testEvent = {
          from: '0xtest123',
          to: '0xtest456', 
          value: '1000000000000000000',
          address: '0x337610d27c682E347C9cD60BD4b3b107C9d34dDd',
          txHash: `test_0x${Math.random().toString(16).substr(2, 62)}`,
          blockNumber: 12345678,
          logIndex: 0,
          timestamp: new Date().toISOString()
        };
        
        // 发送消息
        this.nats.publish(topic, JSON.stringify(testEvent));
        console.log(`📊 已发送消息，TxHash: ${testEvent.txHash}`);
        
        // 等待一下看是否有处理
        await this.sleep(1000);
      }
      
      console.log('\n✅ 消息发送完成');
      console.log('💡 如果有监听器在工作，应该在相关服务的日志中看到处理记录');
      
    } catch (error) {
      console.error('❌ 测试失败:', error.message);
    }
  }

  async monitorNatsActivity() {
    console.log('\n📋 测试: 监控NATS活动');
    
    try {
      // 检查NATS服务器统计信息
      const axios = require('axios');
      
      try {
        const response = await axios.get('http://localhost:8222/varz');
        const stats = response.data;
        
        console.log('📊 NATS服务器统计:');
        console.log(`  - 连接数: ${stats.connections || 0}`);
        console.log(`  - 订阅数: ${stats.subscriptions || 0}`);
        console.log(`  - 发送消息数: ${stats.out_msgs || 0}`);
        console.log(`  - 接收消息数: ${stats.in_msgs || 0}`);
        console.log(`  - 发送字节数: ${stats.out_bytes || 0}`);
        console.log(`  - 接收字节数: ${stats.in_bytes || 0}`);
        
        if (stats.subscriptions > 0) {
          console.log('✅ 发现有活跃的订阅者！');
        } else {
          console.log('⚠️  当前没有活跃的订阅者');
        }
        
      } catch (httpError) {
        console.log('⚠️  无法获取NATS监控信息 (可能监控端口未开启)');
      }
      
    } catch (error) {
      console.error('❌ 监控失败:', error.message);
    }
  }

  async runTests() {
    console.log('🚀 开始NATS监听器检测测试\n');
    
    try {
      await this.initialize();
      
      await this.testListenerExistence();
      await this.monitorNatsActivity();
      
      console.log('\n📋 测试建议:');
      console.log('1. 如果要验证完整的事件处理流程，需要启动SaaS服务');
      console.log('2. 检查SaaS服务日志是否有事件处理记录');
      console.log('3. 确认数据库中是否有新的记录被创建');
      
    } catch (error) {
      console.error('❌ 测试运行失败:', error.message);
    } finally {
      await this.cleanup();
    }
  }

  async cleanup() {
    try {
      if (this.nats) {
        await this.nats.close();
        console.log('🔌 NATS连接已关闭');
      }
    } catch (error) {
      console.warn('⚠️  清理资源时出错:', error.message);
    }
  }

  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// 运行测试
if (require.main === module) {
  const test = new MonitorListenerTest();
  test.runTests().catch(console.error);
}

module.exports = MonitorListenerTest;

