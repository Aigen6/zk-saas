#!/usr/bin/env node

/**
 * 手动定时任务E2E测试
 * 
 * 测试流程：
 * 1. 检查SaaS服务状态
 * 2. 获取管理员Token
 * 3. 准备测试数据
 * 4. 手动触发余额扫描
 * 5. 手动触发转账执行
 * 6. 验证结果
 */

const { Client } = require('pg');
const axios = require('axios');

// 测试配置
const testConfig = {
  // 数据库配置 (Docker容器)
  database: {
    host: 'localhost',
    port: 5432,
    database: 'zkpay_saas',
    user: 'zkpay',
    password: 'zkpay'
  },
  
  // 测试企业配置
  testEnterprise: {
    id: '459e380c-0891-4a8f-8669-d1c5c69f6f18',
    name: 'ZKPay测试企业',
    chainId: '714',
    tokenId: '65535',
    tokenSymbol: 'TUSDT',
    // 使用真实的operator私钥
    operatorPrivateKey: '0x193a03384e2f9ca8724561e12b79c64667c33bd409e831735080b7ea787f430f2',
    collectionAddress: '0x6f3995e2e40ca58adcbd47A2EdAD192E43D98638' // 收集地址
  },
  
  // 转账测试配置
  transferTest: {
    initialBalance: '15000000000000000000000',    // 15,000 TUSDT
    transferThreshold: '10000000000000000000000', // 10,000 TUSDT
    minThreshold: '100000000000000000000'         // 100 TUSDT
  },
  
  // SaaS API配置
  saasApi: {
    baseURL: 'http://localhost:3000/api/external',
    timeout: 30000
  }
};

class ManualSchedulerTest {
  constructor() {
    this.dbClient = null;
    this.adminToken = null;
    this.apiClient = axios.create({
      baseURL: testConfig.saasApi.baseURL,
      timeout: testConfig.saasApi.timeout
    });
  }

  /**
   * 运行完整的E2E测试
   */
  async run() {
    try {
      console.log('🚀 开始手动定时任务E2E测试...\n');
      
      // 1. 初始化数据库连接
      await this.initDatabase();
      
      // 2. 检查SaaS服务状态
      await this.checkSaasService();
      
      // 3. 获取管理员Token
      await this.getAdminToken();
      
      // 4. 准备测试数据
      await this.prepareTestData();
      
      // 5. 手动触发余额扫描
      await this.triggerBalanceScan();
      
      // 6. 手动触发转账执行
      await this.triggerTransferExecution();
      
      // 7. 验证测试结果
      await this.verifyResults();
      
      console.log('\n🎉 手动定时任务E2E测试完成！');
      console.log('✅ 所有测试步骤执行成功');
      
    } catch (error) {
      console.error(`❌ 测试失败: ${error.message}`);
      console.error(`💥 测试失败: ${error.message}`);
      process.exit(1);
    } finally {
      // 清理资源
      if (this.dbClient) {
        await this.dbClient.end();
      }
    }
  }

  /**
   * 初始化数据库连接
   */
  async initDatabase() {
    console.log('📊 连接数据库...');
    
    this.dbClient = new Client(testConfig.database);
    await this.dbClient.connect();
    
    console.log('✅ 数据库连接成功\n');
  }

  /**
   * 检查SaaS服务状态
   */
  async checkSaasService() {
    console.log('🔍 检查SaaS服务状态...');
    
    try {
      const response = await this.apiClient.get('/health');
      
      if (response.data.success) {
        console.log('✅ SaaS服务运行正常');
        console.log(`   状态: ${response.data.data.status}`);
        console.log(`   时间: ${response.data.data.timestamp}\n`);
      } else {
        throw new Error('SaaS服务状态异常');
      }
    } catch (error) {
      if (error.response && error.response.status === 404) {
        throw new Error('SaaS服务不可用: 接口不存在');
      }
      throw new Error(`SaaS服务不可用: ${error.message}`);
    }
  }

  /**
   * 获取管理员认证Token
   */
  async getAdminToken() {
    console.log('🔐 使用最新生成的管理员Token...');
    
    // 使用现有管理员ID生成的Token
    this.adminToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJhZG1pbklkIjoiMTU2NWMxOTItYzI1Zi00NzNmLTgyMzktMDAxNWQ4ZDg1ZjEzIiwidXNlcm5hbWUiOiJzdXBlcl9hZG1pbiIsInJvbGUiOiJzdXBlcl9hZG1pbiIsInNlc3Npb25JZCI6IjNkNmU1M2ZiLTA2MmQtNDY0Mi04ZTA5LWRjZjRhMWE1N2Y5MyIsImlhdCI6MTc1NzA5NjI4MCwiZXhwIjoxNzU3MTI1MDgwfQ.ruIGV0QHDXDT-8HVh9avBLVCrXsHyK1WajQ0dNqfZQ8';
    
    console.log('✅ 管理员Token已设置');
    console.log(`   Token: ${this.adminToken.substring(0, 20)}...\n`);
    
    // 设置API请求头
    this.apiClient.defaults.headers['X-ADMIN-TOKEN'] = this.adminToken;
  }

  /**
   * 准备测试数据
   */
  async prepareTestData() {
    console.log('📝 准备测试数据...');
    
    // 1. 确保测试企业存在
    await this.ensureTestEnterprise();
    
    // 2. 设置企业余额
    await this.setupEnterpriseBalance();
    
    // 3. 设置收集配置
    await this.setupCollectionConfig();
    
    console.log('✅ 测试数据准备完成\n');
  }

  /**
   * 确保测试企业存在
   */
  async ensureTestEnterprise() {
    const enterprise = testConfig.testEnterprise;
    
    // 检查企业是否存在
    const checkResult = await this.dbClient.query(
      'SELECT id FROM enterprises WHERE id = $1',
      [enterprise.id]
    );
    
    if (checkResult.rows.length === 0) {
      // 创建测试企业
      await this.dbClient.query(`
        INSERT INTO enterprises (
          id, name, status, "systemPrivateKey", "apiKey", "apiSecret", "webhookEvents", "webhookRetryCount", "webhookTimeout", "supportedChains", "applicationStatus", "createdAt", "updatedAt"
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())
        ON CONFLICT (id) DO UPDATE SET
          name = $2,
          status = $3,
          "systemPrivateKey" = $4,
          "updatedAt" = NOW()
      `, [
        enterprise.id,
        enterprise.name,
        'active',
        enterprise.operatorPrivateKey,
        'test_api_key_' + Date.now(),
        'test_api_secret_' + Date.now(),
        '{}',
        3,
        30000,
        '{"714"}',
        'approved'
      ]);
      
      console.log(`   ✅ 创建测试企业: ${enterprise.name}`);
    } else {
      console.log(`   ✅ 测试企业已存在: ${enterprise.name}`);
    }
  }

  /**
   * 设置企业余额
   */
  async setupEnterpriseBalance() {
    const enterprise = testConfig.testEnterprise;
    const transfer = testConfig.transferTest;
    
    // 插入或更新企业余额
    await this.dbClient.query(`
      INSERT INTO enterprise_balances (
        "id", "enterpriseId", "chainId", "tokenId", "tokenSymbol",
        "totalBalance", "availableBalance", "lockedBalance",
        "transferThreshold", "minThreshold",
        "lastTransferAt", "createdAt", "updatedAt"
      ) VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, NULL, NOW(), NOW())
      ON CONFLICT ("enterpriseId", "chainId", "tokenId") DO UPDATE SET
        "totalBalance" = $5,
        "availableBalance" = $6,
        "lockedBalance" = '0',
        "transferThreshold" = $8,
        "minThreshold" = $9,
        "updatedAt" = NOW()
    `, [
      enterprise.id,
      enterprise.chainId,
      enterprise.tokenId,
      enterprise.tokenSymbol,
      transfer.initialBalance,    // totalBalance
      transfer.initialBalance,    // availableBalance (全部可用)
      '0',                       // lockedBalance
      transfer.transferThreshold, // transferThreshold
      transfer.minThreshold      // minThreshold
    ]);
    
    console.log(`   ✅ 设置企业余额: ${this.formatAmount(transfer.initialBalance)} ${enterprise.tokenSymbol}`);
    console.log(`   转账阈值: ${this.formatAmount(transfer.transferThreshold)} ${enterprise.tokenSymbol}`);
    console.log(`   最小阈值: ${this.formatAmount(transfer.minThreshold)} ${enterprise.tokenSymbol}`);
  }

  /**
   * 设置收集配置
   */
  async setupCollectionConfig() {
    const enterprise = testConfig.testEnterprise;
    
    // 插入或更新收集配置
    await this.dbClient.query(`
      INSERT INTO auto_collection_configs (
        "id", "enterpriseId", "targetAddress", "targetAddressStatus",
        "salt", "blockchainSignature", "createdAt", "updatedAt"
      ) VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, NOW(), NOW())
      ON CONFLICT ("enterpriseId") DO UPDATE SET
        "targetAddress" = $2,
        "targetAddressStatus" = $3,
        "updatedAt" = NOW()
    `, [
      enterprise.id,
      enterprise.collectionAddress,
      'verified',
      'test_salt_' + Date.now(),
      'test_signature_placeholder' // 占位符签名
    ]);
    
    console.log(`   ✅ 设置收集地址: ${enterprise.collectionAddress}`);
  }

  /**
   * 手动触发余额扫描任务
   */
  async triggerBalanceScan() {
    console.log('🔄 手动触发余额扫描任务...');
    
    try {
      const response = await this.apiClient.post('/admin/scheduler/balance-scan');
      
      if (response.data.success) {
        console.log('✅ 余额扫描任务触发成功');
        console.log(`   消息: ${response.data.message}`);
        
        // 等待任务执行
        await this.sleep(5000);
        console.log('   ⏳ 等待任务执行完成...\n');
      } else {
        throw new Error(`余额扫描任务触发失败: ${response.data.message}`);
      }
    } catch (error) {
      if (error.response) {
        throw new Error(`余额扫描任务触发失败: ${error.response.data.message || error.response.statusText}`);
      }
      throw new Error(`余额扫描任务触发失败: ${error.message}`);
    }
  }

  /**
   * 手动触发转账执行任务
   */
  async triggerTransferExecution() {
    console.log('💸 手动触发转账执行任务...');
    
    try {
      const response = await this.apiClient.post('/admin/scheduler/transfer-execution');
      
      if (response.data.success) {
        console.log('✅ 转账执行任务触发成功');
        console.log(`   消息: ${response.data.message}`);
        
        // 等待任务执行
        await this.sleep(10000);
        console.log('   ⏳ 等待任务执行完成...\n');
      } else {
        throw new Error(`转账执行任务触发失败: ${response.data.message}`);
      }
    } catch (error) {
      if (error.response) {
        throw new Error(`转账执行任务触发失败: ${error.response.data.message || error.response.statusText}`);
      }
      throw new Error(`转账执行任务触发失败: ${error.message}`);
    }
  }

  /**
   * 验证测试结果
   */
  async verifyResults() {
    console.log('🔍 验证测试结果...');
    
    const enterprise = testConfig.testEnterprise;
    
    // 检查企业余额状态
    const balanceResult = await this.dbClient.query(`
      SELECT 
        "totalBalance", "availableBalance", "lockedBalance",
        "transferThreshold", "minThreshold", "lastTransferAt"
      FROM enterprise_balances 
      WHERE "enterpriseId" = $1 AND "chainId" = $2 AND "tokenId" = $3
    `, [enterprise.id, enterprise.chainId, enterprise.tokenId]);
    
    if (balanceResult.rows.length === 0) {
      throw new Error('未找到企业余额记录');
    }
    
    const balance = balanceResult.rows[0];
    
    // 检查转账订单状态
    const orderResult = await this.dbClient.query(`
      SELECT 
        id, "transferAmount", "targetAddress", status, "createdAt", "updatedAt"
      FROM transfer_orders 
      WHERE "enterpriseId" = $1 
      ORDER BY "createdAt" DESC
      LIMIT 5
    `, [enterprise.id]);
    
    console.log('\n📊 测试结果汇总:');
    console.log('=====================================');
    console.log('💰 企业余额状态:');
    console.log(`   - 总余额: ${this.formatAmount(balance.totalBalance)} ${enterprise.tokenSymbol}`);
    console.log(`   - 可用余额: ${this.formatAmount(balance.availableBalance)} ${enterprise.tokenSymbol}`);
    console.log(`   - 锁定余额: ${this.formatAmount(balance.lockedBalance)} ${enterprise.tokenSymbol}`);
    console.log(`   - 最后转账: ${balance.lastTransferAt || '无'}`);
    
    console.log('\n📋 转账订单状态:');
    if (orderResult.rows.length === 0) {
      console.log('   - 无转账订单');
    } else {
      orderResult.rows.forEach((order, index) => {
        console.log(`   - 订单 ${order.id.substring(0, 8)}: ${order.status}`);
        console.log(`     金额: ${this.formatAmount(order.transferAmount)} ${enterprise.tokenSymbol}`);
        console.log(`     目标: ${order.targetAddress}`);
        console.log(`     创建时间: ${order.createdAt}`);
        console.log(`     更新时间: ${order.updatedAt}`);
      });
    }
    console.log('=====================================\n');
  }

  /**
   * 格式化金额显示
   */
  formatAmount(amountWei) {
    if (!amountWei) return '0';
    
    const amount = BigInt(amountWei);
    const decimals = BigInt(10 ** 18);
    const integerPart = amount / decimals;
    const fractionalPart = amount % decimals;
    
    if (fractionalPart === 0n) {
      return integerPart.toString();
    } else {
      const fractionalStr = fractionalPart.toString().padStart(18, '0').replace(/0+$/, '');
      return `${integerPart}.${fractionalStr}`;
    }
  }

  /**
   * 休眠函数
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// 运行测试
if (require.main === module) {
  const test = new ManualSchedulerTest();
  test.run().catch(error => {
    console.error('测试执行异常:', error);
    process.exit(1);
  });
}

module.exports = ManualSchedulerTest;
