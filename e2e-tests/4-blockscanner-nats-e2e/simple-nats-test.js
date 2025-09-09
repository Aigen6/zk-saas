/**
 * 简化的NATS消息测试
 * 专门测试NATS消息的发送和接收，不依赖数据库
 */

const { connect } = require('nats');
const express = require('express');

class SimpleNatsTest {
  constructor() {
    this.nats = null;
    this.webhookServer = null;
    this.receivedWebhooks = [];
    this.receivedMessages = [];
    
    this.webhookPort = 8083;
    this.webhookUrl = `http://localhost:${this.webhookPort}/webhook`;
    
    this.testResults = {
      total: 0,
      passed: 0,
      failed: 0,
      details: []
    };
  }

  async startWebhookReceiver() {
    return new Promise((resolve) => {
      const app = express();
      app.use(express.json());
      
      app.post('/webhook', (req, res) => {
        const webhook = {
          timestamp: new Date().toISOString(),
          headers: req.headers,
          body: req.body
        };
        
        this.receivedWebhooks.push(webhook);
        console.log(`🔔 收到Webhook: ${webhook.body?.eventType || 'unknown'}`);
        
        res.json({ success: true });
      });
      
      this.webhookServer = app.listen(this.webhookPort, () => {
        console.log(`🎯 Webhook接收器启动: ${this.webhookUrl}`);
        resolve();
      });
    });
  }

  async initialize() {
    console.log('🔧 初始化NATS测试环境...');
    
    // 启动Webhook接收器
    await this.startWebhookReceiver();
    
    // 连接NATS
    this.nats = await connect({ servers: 'nats://localhost:4222' });
    console.log('✅ NATS连接成功');
  }

  async testNatsMessagePublish() {
    const testName = 'NATS消息发布测试';
    this.testResults.total++;
    
    try {
      console.log(`\n📋 测试: ${testName}`);
      
      const txHash = `test_0x${Math.random().toString(16).substr(2, 62)}`;
      const testEvent = {
        from: '0xtest123',
        to: '0xtest456',
        value: '1000000000000000000',
        address: '0x337610d27c682E347C9cD60BD4b3b107C9d34dDd',
        txHash: txHash,
        blockNumber: 12345678,
        logIndex: 0
      };

      console.log(`📤 发布NATS消息到主题: zkpay.bsc.USDT.Transfer`);
      console.log(`📊 消息内容:`, {
        txHash: testEvent.txHash,
        from: testEvent.from,
        to: testEvent.to,
        value: testEvent.value
      });
      
      // 发布消息
      this.nats.publish('zkpay.bsc.USDT.Transfer', JSON.stringify(testEvent));
      
      console.log('✅ NATS消息发布成功');
      
      this.testResults.passed++;
      this.testResults.details.push({ 
        test: testName, 
        status: 'PASSED', 
        txHash: testEvent.txHash
      });

    } catch (error) {
      console.error('❌ 测试失败:', error.message);
      this.testResults.failed++;
      this.testResults.details.push({ 
        test: testName, 
        status: 'FAILED', 
        error: error.message 
      });
    }
  }

  async testNatsMessageSubscription() {
    const testName = 'NATS消息订阅测试';
    this.testResults.total++;
    
    try {
      console.log(`\n📋 测试: ${testName}`);
      
      // 设置消息订阅
      const subscription = this.nats.subscribe('zkpay.test.message');
      
      // 处理接收到的消息
      const messagePromise = new Promise((resolve) => {
        (async () => {
          for await (const msg of subscription) {
            const data = JSON.parse(msg.data.toString());
            this.receivedMessages.push(data);
            console.log(`📥 收到订阅消息:`, data);
            resolve(data);
            break;
          }
        })();
      });
      
      // 发布测试消息
      const testMessage = {
        type: 'test',
        timestamp: new Date().toISOString(),
        data: 'Hello NATS!'
      };
      
      console.log(`📤 发布测试消息到: zkpay.test.message`);
      this.nats.publish('zkpay.test.message', JSON.stringify(testMessage));
      
      // 等待接收消息
      const receivedMessage = await Promise.race([
        messagePromise,
        new Promise((_, reject) => setTimeout(() => reject(new Error('消息接收超时')), 3000))
      ]);
      
      if (receivedMessage && receivedMessage.data === testMessage.data) {
        console.log('✅ NATS消息订阅和接收成功');
        
        this.testResults.passed++;
        this.testResults.details.push({ 
          test: testName, 
          status: 'PASSED',
          receivedData: receivedMessage.data
        });
      } else {
        throw new Error('接收到的消息内容不匹配');
      }
      
      await subscription.unsubscribe();

    } catch (error) {
      console.error('❌ 测试失败:', error.message);
      this.testResults.failed++;
      this.testResults.details.push({ 
        test: testName, 
        status: 'FAILED', 
        error: error.message 
      });
    }
  }

  async testWebhookReceiver() {
    const testName = 'Webhook接收器测试';
    this.testResults.total++;
    
    try {
      console.log(`\n📋 测试: ${testName}`);
      
      const initialCount = this.receivedWebhooks.length;
      
      // 模拟发送Webhook
      const axios = require('axios');
      const testWebhook = {
        eventType: 'test_event',
        timestamp: new Date().toISOString(),
        data: {
          message: 'Test webhook notification'
        }
      };
      
      console.log(`📤 发送测试Webhook到: ${this.webhookUrl}`);
      
      await axios.post(this.webhookUrl, testWebhook, {
        headers: { 'Content-Type': 'application/json' }
      });
      
      // 等待处理
      await this.sleep(1000);
      
      const currentCount = this.receivedWebhooks.length;
      const newWebhooks = currentCount - initialCount;
      
      if (newWebhooks > 0) {
        console.log(`✅ Webhook接收器工作正常，收到 ${newWebhooks} 个通知`);
        
        this.testResults.passed++;
        this.testResults.details.push({ 
          test: testName, 
          status: 'PASSED',
          webhooksReceived: newWebhooks
        });
      } else {
        throw new Error('未收到Webhook通知');
      }

    } catch (error) {
      console.error('❌ 测试失败:', error.message);
      this.testResults.failed++;
      this.testResults.details.push({ 
        test: testName, 
        status: 'FAILED', 
        error: error.message 
      });
    }
  }

  async runTests() {
    console.log('🚀 开始简化的NATS消息测试\n');
    
    const startTime = Date.now();
    
    try {
      await this.initialize();
      
      console.log('\n⏳ 等待2秒，确保服务就绪...');
      await this.sleep(2000);
      
      // 运行测试
      await this.testNatsMessagePublish();
      await this.testNatsMessageSubscription();
      await this.testWebhookReceiver();
      
      // 输出结果
      this.printResults(startTime);
      
    } catch (error) {
      console.error('❌ 测试运行失败:', error.message);
    } finally {
      await this.cleanup();
    }
  }

  printResults(startTime) {
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    
    console.log('\n📊 简化NATS测试结果汇总:');
    console.log('='.repeat(40));
    console.log(`总测试数: ${this.testResults.total}`);
    console.log(`通过: ${this.testResults.passed}`);
    console.log(`失败: ${this.testResults.failed}`);
    console.log(`成功率: ${((this.testResults.passed / this.testResults.total) * 100).toFixed(1)}%`);
    console.log(`总耗时: ${duration}秒`);
    console.log(`收到NATS消息: ${this.receivedMessages.length}个`);
    console.log(`收到Webhook: ${this.receivedWebhooks.length}个`);
    
    console.log('\n📋 详细结果:');
    this.testResults.details.forEach((result, index) => {
      const status = result.status === 'PASSED' ? '✅' : '❌';
      console.log(`${index + 1}. ${status} ${result.test}`);
      if (result.txHash) {
        console.log(`   TxHash: ${result.txHash}`);
      }
      if (result.receivedData) {
        console.log(`   接收数据: ${result.receivedData}`);
      }
      if (result.webhooksReceived) {
        console.log(`   Webhook数量: ${result.webhooksReceived}`);
      }
      if (result.error) {
        console.log(`   错误: ${result.error}`);
      }
    });
    
    if (this.testResults.passed === this.testResults.total) {
      console.log('\n🎉 所有测试通过! NATS消息系统工作正常');
    } else {
      console.log('\n⚠️  部分测试失败，请检查NATS服务配置');
    }
  }

  async cleanup() {
    try {
      if (this.nats) {
        await this.nats.close();
        console.log('🔌 NATS连接已关闭');
      }
      
      if (this.webhookServer) {
        this.webhookServer.close();
        console.log('🔌 Webhook接收器已关闭');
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
  const test = new SimpleNatsTest();
  test.runTests().catch(console.error);
}

module.exports = SimpleNatsTest;

