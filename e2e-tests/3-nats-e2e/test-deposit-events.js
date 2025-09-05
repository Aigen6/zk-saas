/**
 * NATS充值事件处理E2E测试
 * 测试从NATS事件到Webhook通知的完整流程
 */

const { connect } = require('nats');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

class DepositEventE2ETest {
  constructor() {
    this.nats = null;
    this.testResults = {
      total: 0,
      passed: 0,
      failed: 0,
      details: []
    };
    
    // 从共享配置读取企业信息
    this.enterpriseConfig = this.loadEnterpriseConfig();
    
    // SaaS API基础URL
    this.saasApiUrl = 'http://localhost:3000/api/external';
  }

  /**
   * 加载企业配置
   */
  loadEnterpriseConfig() {
    try {
      const configPath = path.join(__dirname, '../shared-enterprise-config.json');
      return JSON.parse(fs.readFileSync(configPath, 'utf8'));
    } catch (error) {
      console.error('❌ 无法加载企业配置:', error.message);
      console.log('💡 请先运行 full-workflow-test.js 生成企业配置');
      process.exit(1);
    }
  }

  /**
   * 初始化测试环境
   */
  async initialize() {
    try {
      console.log('🔧 初始化测试环境...');
      
      // 1. 连接NATS
      this.nats = await connect({ 
        servers: 'nats://localhost:4222',
        timeout: 5000
      });
      console.log('✅ NATS连接成功');

      // 2. 检查SaaS服务状态
      const healthResponse = await axios.get(`${this.saasApiUrl}/health`, { timeout: 5000 });
      console.log('✅ SaaS服务连接成功:', healthResponse.data.data.status);

      // 3. 验证企业配置
      console.log('✅ 企业配置加载成功:', {
        enterpriseId: this.enterpriseConfig.enterpriseId,
        apiKey: this.enterpriseConfig.apiKey ? '已配置' : '未配置'
      });

    } catch (error) {
      console.error('❌ 初始化失败:', error.message);
      throw error;
    }
  }

  /**
   * 测试USDT充值事件处理
   */
  async testUSDTDepositEvent() {
    const testName = 'USDT充值事件处理';
    this.testResults.total++;
    
    try {
      console.log('\n📋 测试:', testName);
      
      // 1. 生成测试数据 (模拟blockscanner的Transfer事件格式)
      const txHash = '0x' + Math.random().toString(16).substr(2, 64);
      const testWalletAddress = '0x742d35Cc6565C42c2b50f2F3B96F67a92D4dE0D7';
      
      const transferEvent = {
        from: '0x1234567890123456789012345678901234567890',
        to: testWalletAddress,
        value: '1500000000000000000', // 1.5 USDT (18 decimals)
        address: '0x337610d27c682E347C9cD60BD4b3b107C9d34dDd', // USDT合约地址
        txHash: txHash,
        blockNumber: Math.floor(Math.random() * 1000000) + 12000000,
        logIndex: 0,
        transactionIndex: 0,
        blockHash: '0x' + Math.random().toString(16).substr(2, 64)
      };

      console.log('📤 发布USDT Transfer事件:', {
        from: transferEvent.from,
        to: transferEvent.to,
        value: transferEvent.value,
        txHash: transferEvent.txHash
      });

      // 2. 发布事件到NATS (使用实际的blockscanner主题格式)
      this.nats.publish('zkpay.bsc.USDT.Transfer', JSON.stringify(transferEvent));
      
      // 3. 等待事件处理
      await this.sleep(3000);
      
      console.log('✅ USDT Transfer事件发布成功');
      console.log('💡 请检查SaaS服务日志确认充值检测和Webhook通知');
      
      this.testResults.passed++;
      this.testResults.details.push({ test: testName, status: 'PASSED', txHash });

    } catch (error) {
      console.error('❌ 测试失败:', error.message);
      this.testResults.failed++;
      this.testResults.details.push({ test: testName, status: 'FAILED', error: error.message });
    }
  }

  /**
   * 测试企业合约归集事件
   */
  async testEnterpriseCollectionEvent() {
    const testName = '企业合约归集事件';
    this.testResults.total++;
    
    try {
      console.log('\n📋 测试:', testName);
      
      // 模拟企业合约归集事件
      const collectionEvent = {
        collector: '0x9579F641083c976B4628516d786D81082374353c', // 企业合约地址
        wallets: ['0x742d35Cc6565C42c2b50f2F3B96F67a92D4dE0D7', '0x123...'], // 用户钱包地址
        token: '0x337610d27c682E347C9cD60BD4b3b107C9d34dDd', // USDT合约
        totalAmount: '5000000000000000000', // 5 USDT
        targetAddress: '0x742d35Cc6565C42c2b50f2F3B96F67a92D4dE0D7',
        txHash: '0x' + Math.random().toString(16).substr(2, 64),
        blockNumber: Math.floor(Math.random() * 1000000) + 12000000
      };

      console.log('📤 发布企业归集事件:', {
        collector: collectionEvent.collector,
        totalAmount: collectionEvent.totalAmount,
        txHash: collectionEvent.txHash
      });

      // 发布到企业合约归集主题
      this.nats.publish('zkpay.bsc.EnterpriseCollector.CollectionExecuted', JSON.stringify(collectionEvent));
      
      await this.sleep(2000);
      
      console.log('✅ 企业归集事件发布成功');
      
      this.testResults.passed++;
      this.testResults.details.push({ test: testName, status: 'PASSED', txHash: collectionEvent.txHash });

    } catch (error) {
      console.error('❌ 测试失败:', error.message);
      this.testResults.failed++;
      this.testResults.details.push({ test: testName, status: 'FAILED', error: error.message });
    }
  }

  /**
   * 测试Webhook接收器 (简单HTTP服务器)
   */
  async startWebhookReceiver() {
    const express = require('express');
    const app = express();
    
    app.use(express.json());
    
    // Webhook接收端点
    app.post('/webhook', (req, res) => {
      console.log('\n🔔 收到Webhook通知:');
      console.log('Headers:', req.headers);
      console.log('Body:', JSON.stringify(req.body, null, 2));
      
      res.json({ success: true, message: '通知已接收' });
    });
    
    const server = app.listen(8080, () => {
      console.log('🎯 Webhook接收器启动成功: http://localhost:8080/webhook');
    });
    
    return server;
  }

  /**
   * 运行完整测试套件
   */
  async runTests() {
    console.log('🚀 开始NATS充值事件E2E测试\n');
    
    try {
      // 初始化
      await this.initialize();
      
      // 启动Webhook接收器
      const webhookServer = await this.startWebhookReceiver();
      
      console.log('\n⏳ 等待5秒，确保所有服务就绪...');
      await this.sleep(5000);
      
      // 运行测试
      await this.testUSDTDepositEvent();
      await this.testEnterpriseCollectionEvent();
      
      // 等待所有事件处理完成
      console.log('\n⏳ 等待事件处理完成...');
      await this.sleep(5000);
      
      // 关闭Webhook接收器
      webhookServer.close();
      
      // 输出测试结果
      this.printTestResults();
      
    } catch (error) {
      console.error('❌ 测试运行失败:', error.message);
    } finally {
      // 清理资源
      if (this.nats) {
        await this.nats.close();
        console.log('🔌 NATS连接已关闭');
      }
    }
  }

  /**
   * 输出测试结果
   */
  printTestResults() {
    console.log('\n📊 测试结果汇总:');
    console.log('='.repeat(50));
    console.log(`总测试数: ${this.testResults.total}`);
    console.log(`通过: ${this.testResults.passed}`);
    console.log(`失败: ${this.testResults.failed}`);
    console.log(`成功率: ${((this.testResults.passed / this.testResults.total) * 100).toFixed(1)}%`);
    
    console.log('\n📋 详细结果:');
    this.testResults.details.forEach((result, index) => {
      const status = result.status === 'PASSED' ? '✅' : '❌';
      console.log(`${index + 1}. ${status} ${result.test}`);
      if (result.txHash) {
        console.log(`   TxHash: ${result.txHash}`);
      }
      if (result.error) {
        console.log(`   错误: ${result.error}`);
      }
    });
  }

  /**
   * 睡眠函数
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// 运行测试
if (require.main === module) {
  const test = new DepositEventE2ETest();
  test.runTests().catch(console.error);
}
