/**
 * Blockscanner-NATS事件处理器E2E测试
 * 测试完整的事件处理流程：NATS消息 -> 事件处理器 -> 数据库存储 -> 去重验证
 */

const { connect } = require('nats');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

class BlockscannerEventProcessorE2ETest {
  constructor() {
    this.nats = null;
    this.dbClient = null;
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
    
    // 数据库配置
    this.dbConfig = {
      host: 'localhost',
      port: 5432,
      database: 'zk_saas',
      user: 'postgres',
      password: 'password'
    };
    
    // 测试用的链和代币配置
    this.testChainId = '97'; // BSC测试网
    this.testTokens = {
      USDT: '0x337610d27c682E347C9cD60BD4b3b107C9d34dDd',
      BNB: '0x0000000000000000000000000000000000000000' // 原生代币
    };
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

      // 2. 连接数据库
      this.dbClient = new Client(this.dbConfig);
      await this.dbClient.connect();
      console.log('✅ 数据库连接成功');

      // 3. 检查SaaS服务状态
      const healthResponse = await axios.get(`${this.saasApiUrl}/health`, { timeout: 5000 });
      console.log('✅ SaaS服务连接成功:', healthResponse.data.data.status);

      // 4. 清理测试数据
      await this.cleanupTestData();
      console.log('✅ 测试数据清理完成');

    } catch (error) {
      console.error('❌ 初始化失败:', error.message);
      throw error;
    }
  }

  /**
   * 清理测试数据
   */
  async cleanupTestData() {
    try {
      // 删除测试相关的事件记录
      await this.dbClient.query(`
        DELETE FROM asset_transfer_events 
        WHERE tx_hash LIKE 'test_%' OR from_address LIKE '0xtest%'
      `);
      
      await this.dbClient.query(`
        DELETE FROM wallet_funds_collected_events 
        WHERE tx_hash LIKE 'test_%' OR wallet_address LIKE '0xtest%'
      `);
      
      console.log('🧹 测试数据清理完成');
    } catch (error) {
      console.warn('⚠️  清理测试数据失败:', error.message);
    }
  }

  /**
   * 生成测试用的交易哈希
   */
  generateTestTxHash(prefix = 'test') {
    return `${prefix}_0x${Math.random().toString(16).substr(2, 62)}`;
  }

  /**
   * 生成测试用的地址
   */
  generateTestAddress(prefix = 'test') {
    return `0x${prefix}${Math.random().toString(16).substr(2, 32)}`;
  }

  /**
   * 测试1: Transfer事件处理
   */
  async testTransferEventProcessing() {
    const testName = 'Transfer事件处理';
    this.testResults.total++;
    
    try {
      console.log('\n📋 测试1:', testName);
      
      // 1. 生成测试Transfer事件
      const txHash = this.generateTestTxHash('transfer');
      const fromAddress = this.generateTestAddress('from');
      const toAddress = this.generateTestAddress('to');
      const blockNumber = Math.floor(Math.random() * 1000000) + 12000000;
      
      const transferEvent = {
        chainId: this.testChainId,
        blockNumber,
        logIndex: 0,
        txHash,
        tokenAddress: this.testTokens.USDT,
        fromAddress,
        toAddress,
        amount: '1500000000000000000', // 1.5 USDT
        gasPrice: '20000000000', // 20 Gwei
        gasUsed: '21000'
      };

      console.log('📤 发布Transfer事件到NATS:', {
        txHash: transferEvent.txHash,
        from: transferEvent.fromAddress,
        to: transferEvent.toAddress,
        amount: transferEvent.amount
      });

      // 2. 发布事件到NATS
      this.nats.publish('blockscanner.transfer.events', JSON.stringify([transferEvent]));
      
      // 3. 等待事件处理
      await this.sleep(3000);
      
      // 4. 验证数据库中的记录
      const result = await this.dbClient.query(
        'SELECT * FROM asset_transfer_events WHERE tx_hash = $1 AND log_index = $2',
        [txHash, 0]
      );
      
      if (result.rows.length === 0) {
        throw new Error('数据库中未找到Transfer事件记录');
      }
      
      const dbRecord = result.rows[0];
      
      // 验证关键字段
      if (dbRecord.chain_id !== this.testChainId) {
        throw new Error(`链ID不匹配: 期望${this.testChainId}, 实际${dbRecord.chain_id}`);
      }
      
      if (dbRecord.token_address.toLowerCase() !== this.testTokens.USDT.toLowerCase()) {
        throw new Error(`代币地址不匹配: 期望${this.testTokens.USDT}, 实际${dbRecord.token_address}`);
      }
      
      if (dbRecord.from_address.toLowerCase() !== fromAddress.toLowerCase()) {
        throw new Error(`发送地址不匹配: 期望${fromAddress}, 实际${dbRecord.from_address}`);
      }
      
      if (dbRecord.to_address.toLowerCase() !== toAddress.toLowerCase()) {
        throw new Error(`接收地址不匹配: 期望${toAddress}, 实际${dbRecord.to_address}`);
      }
      
      if (dbRecord.amount !== transferEvent.amount) {
        throw new Error(`金额不匹配: 期望${transferEvent.amount}, 实际${dbRecord.amount}`);
      }
      
      if (dbRecord.collected !== false) {
        throw new Error(`collected标志应该为false`);
      }
      
      if (dbRecord.collection_status !== 'pending') {
        throw new Error(`collection_status应该为pending`);
      }
      
      console.log('✅ Transfer事件处理验证成功');
      console.log('📊 数据库记录:', {
        id: dbRecord.id,
        txHash: dbRecord.tx_hash,
        tokenSymbol: dbRecord.token_symbol,
        amount: dbRecord.amount,
        amountFormatted: dbRecord.amount_formatted,
        collectionStatus: dbRecord.collection_status
      });
      
      this.testResults.passed++;
      this.testResults.details.push({ 
        test: testName, 
        status: 'PASSED', 
        txHash,
        dbRecordId: dbRecord.id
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

  /**
   * 测试2: WalletFundsCollected事件处理
   */
  async testWalletFundsCollectedEventProcessing() {
    const testName = 'WalletFundsCollected事件处理';
    this.testResults.total++;
    
    try {
      console.log('\n📋 测试2:', testName);
      
      // 1. 生成测试WalletFundsCollected事件
      const txHash = this.generateTestTxHash('collection');
      const walletAddress = this.generateTestAddress('wallet');
      const collectorAddress = this.generateTestAddress('collector');
      const blockNumber = Math.floor(Math.random() * 1000000) + 12000000;
      
      const collectionEvent = {
        chainId: this.testChainId,
        blockNumber,
        logIndex: 1,
        txHash,
        walletAddress,
        collectorAddress,
        tokenAddress: this.testTokens.USDT,
        amount: '5000000000000000000', // 5 USDT
        gasPrice: '25000000000', // 25 Gwei
        gasUsed: '85000'
      };

      console.log('📤 发布WalletFundsCollected事件到NATS:', {
        txHash: collectionEvent.txHash,
        walletAddress: collectionEvent.walletAddress,
        collectorAddress: collectionEvent.collectorAddress,
        amount: collectionEvent.amount
      });

      // 2. 发布事件到NATS
      this.nats.publish('blockscanner.wallet_funds_collected.events', JSON.stringify([collectionEvent]));
      
      // 3. 等待事件处理
      await this.sleep(3000);
      
      // 4. 验证数据库中的记录
      const result = await this.dbClient.query(
        'SELECT * FROM wallet_funds_collected_events WHERE tx_hash = $1 AND log_index = $2',
        [txHash, 1]
      );
      
      if (result.rows.length === 0) {
        throw new Error('数据库中未找到WalletFundsCollected事件记录');
      }
      
      const dbRecord = result.rows[0];
      
      // 验证关键字段
      if (dbRecord.chain_id !== this.testChainId) {
        throw new Error(`链ID不匹配: 期望${this.testChainId}, 实际${dbRecord.chain_id}`);
      }
      
      if (dbRecord.wallet_address.toLowerCase() !== walletAddress.toLowerCase()) {
        throw new Error(`钱包地址不匹配: 期望${walletAddress}, 实际${dbRecord.wallet_address}`);
      }
      
      if (dbRecord.collector_address.toLowerCase() !== collectorAddress.toLowerCase()) {
        throw new Error(`收集器地址不匹配: 期望${collectorAddress}, 实际${dbRecord.collector_address}`);
      }
      
      if (dbRecord.amount !== collectionEvent.amount) {
        throw new Error(`金额不匹配: 期望${collectionEvent.amount}, 实际${dbRecord.amount}`);
      }
      
      console.log('✅ WalletFundsCollected事件处理验证成功');
      console.log('📊 数据库记录:', {
        id: dbRecord.id,
        txHash: dbRecord.tx_hash,
        walletAddress: dbRecord.wallet_address,
        collectorAddress: dbRecord.collector_address,
        tokenSymbol: dbRecord.token_symbol,
        amount: dbRecord.amount,
        amountFormatted: dbRecord.amount_formatted
      });
      
      this.testResults.passed++;
      this.testResults.details.push({ 
        test: testName, 
        status: 'PASSED', 
        txHash,
        dbRecordId: dbRecord.id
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

  /**
   * 测试3: 事件去重机制
   */
  async testEventDeduplication() {
    const testName = '事件去重机制';
    this.testResults.total++;
    
    try {
      console.log('\n📋 测试3:', testName);
      
      // 1. 生成相同的Transfer事件（重复发送）
      const txHash = this.generateTestTxHash('dedup');
      const fromAddress = this.generateTestAddress('from');
      const toAddress = this.generateTestAddress('to');
      const blockNumber = Math.floor(Math.random() * 1000000) + 12000000;
      
      const transferEvent = {
        chainId: this.testChainId,
        blockNumber,
        logIndex: 0,
        txHash,
        tokenAddress: this.testTokens.BNB, // 使用BNB测试
        fromAddress,
        toAddress,
        amount: '1000000000000000000', // 1 BNB
        gasPrice: '20000000000',
        gasUsed: '21000'
      };

      console.log('📤 第一次发布Transfer事件:', {
        txHash: transferEvent.txHash,
        logIndex: transferEvent.logIndex
      });

      // 2. 第一次发布事件
      this.nats.publish('blockscanner.transfer.events', JSON.stringify([transferEvent]));
      await this.sleep(2000);
      
      // 3. 验证第一次记录
      let result = await this.dbClient.query(
        'SELECT COUNT(*) as count FROM asset_transfer_events WHERE tx_hash = $1 AND log_index = $2',
        [txHash, 0]
      );
      
      if (parseInt(result.rows[0].count) !== 1) {
        throw new Error(`第一次插入失败，记录数: ${result.rows[0].count}`);
      }
      
      console.log('✅ 第一次事件处理成功，数据库记录数: 1');

      // 4. 第二次发布相同事件（测试去重）
      console.log('📤 第二次发布相同Transfer事件（测试去重）');
      this.nats.publish('blockscanner.transfer.events', JSON.stringify([transferEvent]));
      await this.sleep(2000);
      
      // 5. 验证去重效果
      result = await this.dbClient.query(
        'SELECT COUNT(*) as count FROM asset_transfer_events WHERE tx_hash = $1 AND log_index = $2',
        [txHash, 0]
      );
      
      if (parseInt(result.rows[0].count) !== 1) {
        throw new Error(`去重失败，记录数应该为1，实际为: ${result.rows[0].count}`);
      }
      
      console.log('✅ 事件去重机制验证成功，重复事件被正确过滤');
      
      this.testResults.passed++;
      this.testResults.details.push({ 
        test: testName, 
        status: 'PASSED', 
        txHash,
        note: '重复事件被正确去重'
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

  /**
   * 测试4: 批量事件处理
   */
  async testBatchEventProcessing() {
    const testName = '批量事件处理';
    this.testResults.total++;
    
    try {
      console.log('\n📋 测试4:', testName);
      
      // 1. 生成多个Transfer事件
      const batchSize = 5;
      const batchEvents = [];
      const expectedTxHashes = [];
      
      for (let i = 0; i < batchSize; i++) {
        const txHash = this.generateTestTxHash(`batch_${i}`);
        expectedTxHashes.push(txHash);
        
        batchEvents.push({
          chainId: this.testChainId,
          blockNumber: Math.floor(Math.random() * 1000000) + 12000000,
          logIndex: i,
          txHash,
          tokenAddress: this.testTokens.USDT,
          fromAddress: this.generateTestAddress(`batch_from_${i}`),
          toAddress: this.generateTestAddress(`batch_to_${i}`),
          amount: `${(i + 1) * 100}000000000000000000`, // 100, 200, 300, 400, 500 USDT
          gasPrice: '20000000000',
          gasUsed: '21000'
        });
      }

      console.log(`📤 发布批量Transfer事件 (${batchSize}个):`);
      batchEvents.forEach((event, index) => {
        console.log(`  ${index + 1}. ${event.txHash} - ${event.amount} wei`);
      });

      // 2. 发布批量事件
      this.nats.publish('blockscanner.transfer.events', JSON.stringify(batchEvents));
      
      // 3. 等待批量处理完成
      await this.sleep(5000);
      
      // 4. 验证所有事件都被处理
      const result = await this.dbClient.query(
        `SELECT tx_hash, amount FROM asset_transfer_events 
         WHERE tx_hash = ANY($1) 
         ORDER BY tx_hash`,
        [expectedTxHashes]
      );
      
      if (result.rows.length !== batchSize) {
        throw new Error(`批量处理失败，期望${batchSize}个记录，实际${result.rows.length}个`);
      }
      
      // 5. 验证每个事件的数据正确性
      for (let i = 0; i < batchSize; i++) {
        const expectedEvent = batchEvents[i];
        const dbRecord = result.rows.find(row => row.tx_hash === expectedEvent.txHash);
        
        if (!dbRecord) {
          throw new Error(`未找到事件记录: ${expectedEvent.txHash}`);
        }
        
        if (dbRecord.amount !== expectedEvent.amount) {
          throw new Error(`金额不匹配 ${expectedEvent.txHash}: 期望${expectedEvent.amount}, 实际${dbRecord.amount}`);
        }
      }
      
      console.log(`✅ 批量事件处理验证成功，所有${batchSize}个事件都被正确处理`);
      console.log('📊 处理的事件:');
      result.rows.forEach((row, index) => {
        console.log(`  ${index + 1}. ${row.tx_hash} - ${row.amount} wei`);
      });
      
      this.testResults.passed++;
      this.testResults.details.push({ 
        test: testName, 
        status: 'PASSED', 
        note: `成功处理${batchSize}个批量事件`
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

  /**
   * 测试5: 事件处理统计信息
   */
  async testEventProcessingStats() {
    const testName = '事件处理统计信息';
    this.testResults.total++;
    
    try {
      console.log('\n📋 测试5:', testName);
      
      // 1. 调用统计信息API
      const response = await axios.get(
        `${this.saasApiUrl}/asset-scheduler/events/stats`,
        {
          headers: {
            'X-PAYMASTER-APIKEY': this.enterpriseConfig.apiKey
          },
          timeout: 5000
        }
      );
      
      if (!response.data.success) {
        throw new Error(`API调用失败: ${response.data.message}`);
      }
      
      const stats = response.data.data;
      
      // 2. 验证统计信息结构
      const requiredFields = [
        'totalTransferEvents',
        'totalWalletFundsEvents',
        'pendingTransferEvents',
        'pendingWalletFundsEvents',
        'completedTransferEvents',
        'completedWalletFundsEvents',
        'failedTransferEvents',
        'failedWalletFundsEvents'
      ];
      
      for (const field of requiredFields) {
        if (typeof stats[field] !== 'number') {
          throw new Error(`统计字段${field}缺失或类型错误`);
        }
      }
      
      // 3. 验证统计数据合理性
      if (stats.totalTransferEvents < 0 || stats.totalWalletFundsEvents < 0) {
        throw new Error('统计数据不能为负数');
      }
      
      if (stats.pendingTransferEvents + stats.completedTransferEvents + stats.failedTransferEvents > stats.totalTransferEvents) {
        throw new Error('Transfer事件状态统计数据不一致');
      }
      
      console.log('✅ 事件处理统计信息验证成功');
      console.log('📊 统计信息:', {
        totalTransferEvents: stats.totalTransferEvents,
        totalWalletFundsEvents: stats.totalWalletFundsEvents,
        pendingTransferEvents: stats.pendingTransferEvents,
        completedTransferEvents: stats.completedTransferEvents,
        failedTransferEvents: stats.failedTransferEvents
      });
      
      this.testResults.passed++;
      this.testResults.details.push({ 
        test: testName, 
        status: 'PASSED',
        stats: {
          totalTransfer: stats.totalTransferEvents,
          totalWalletFunds: stats.totalWalletFundsEvents
        }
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

  /**
   * 运行完整测试套件
   */
  async runTests() {
    console.log('🚀 开始Blockscanner-NATS事件处理器E2E测试\n');
    
    const startTime = Date.now();
    
    try {
      // 初始化
      await this.initialize();
      
      console.log('\n⏳ 等待5秒，确保所有服务就绪...');
      await this.sleep(5000);
      
      // 运行测试
      await this.testTransferEventProcessing();
      await this.testWalletFundsCollectedEventProcessing();
      await this.testEventDeduplication();
      await this.testBatchEventProcessing();
      await this.testEventProcessingStats();
      
      // 等待所有事件处理完成
      console.log('\n⏳ 等待最终事件处理完成...');
      await this.sleep(3000);
      
      // 输出测试结果
      this.printTestResults(startTime);
      
      // 生成测试报告
      await this.generateTestReport(startTime);
      
    } catch (error) {
      console.error('❌ 测试运行失败:', error.message);
    } finally {
      // 清理资源
      await this.cleanup();
    }
  }

  /**
   * 输出测试结果
   */
  printTestResults(startTime) {
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    
    console.log('\n📊 Blockscanner-NATS事件处理器E2E测试结果:');
    console.log('='.repeat(60));
    console.log(`总测试数: ${this.testResults.total}`);
    console.log(`通过: ${this.testResults.passed}`);
    console.log(`失败: ${this.testResults.failed}`);
    console.log(`成功率: ${((this.testResults.passed / this.testResults.total) * 100).toFixed(1)}%`);
    console.log(`总耗时: ${duration}秒`);
    
    console.log('\n📋 详细结果:');
    this.testResults.details.forEach((result, index) => {
      const status = result.status === 'PASSED' ? '✅' : '❌';
      console.log(`${index + 1}. ${status} ${result.test}`);
      if (result.txHash) {
        console.log(`   TxHash: ${result.txHash}`);
      }
      if (result.dbRecordId) {
        console.log(`   数据库记录ID: ${result.dbRecordId}`);
      }
      if (result.note) {
        console.log(`   备注: ${result.note}`);
      }
      if (result.error) {
        console.log(`   错误: ${result.error}`);
      }
    });
  }

  /**
   * 生成测试报告
   */
  async generateTestReport(startTime) {
    const report = {
      testType: 'blockscanner-nats-event-processor',
      timestamp: new Date().toISOString(),
      duration: ((Date.now() - startTime) / 1000).toFixed(2),
      environment: {
        saasApiUrl: this.saasApiUrl,
        natsServer: 'nats://localhost:4222',
        database: this.dbConfig.database,
        testChainId: this.testChainId
      },
      results: this.testResults,
      summary: {
        total: this.testResults.total,
        passed: this.testResults.passed,
        failed: this.testResults.failed,
        successRate: ((this.testResults.passed / this.testResults.total) * 100).toFixed(1)
      }
    };
    
    const reportPath = path.join(__dirname, `blockscanner-nats-e2e-report-${Date.now()}.json`);
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log(`\n📄 测试报告已生成: ${reportPath}`);
  }

  /**
   * 清理资源
   */
  async cleanup() {
    try {
      if (this.nats) {
        await this.nats.close();
        console.log('🔌 NATS连接已关闭');
      }
      
      if (this.dbClient) {
        await this.dbClient.end();
        console.log('🔌 数据库连接已关闭');
      }
    } catch (error) {
      console.warn('⚠️  清理资源时出错:', error.message);
    }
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
  const test = new BlockscannerEventProcessorE2ETest();
  test.runTests().catch(console.error);
}

module.exports = BlockscannerEventProcessorE2ETest;

