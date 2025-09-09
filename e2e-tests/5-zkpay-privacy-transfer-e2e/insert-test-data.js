#!/usr/bin/env node

/**
 * 向数据库插入714链ID的TUSDT测试数据
 * 用于触发定时任务执行真实的ZKPay转账
 */

const { Client } = require('pg');

class TestDataInserter {
  constructor() {
    this.dbConfig = {
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '5432', 10),
      database: process.env.DB_NAME || 'zkpay',
      user: process.env.DB_USER || 'zkpay',
      password: process.env.DB_PASSWORD || 'zkpay'
    };
    
    // 使用714 (SLIP44 BSC链ID)
    this.testConfig = {
      tokenId: '65535',  // 0xFFFF  
      chainId: '714',    // SLIP44 BSC链ID
      tokenSymbol: 'TUSDT',
      transferThreshold: '10000000000', // 10,000 TUSDT (6位小数)
      minThreshold: '100000000',        // 100 TUSDT (6位小数)
      testAmount: '15000000000'         // 15,000 TUSDT (6位小数)
    };
    
    // 真实的operator配置
    this.operatorConfig = {
      privateKey: '0x9b01dbc6c0cd4615e3d7a2d587ea2a4a910b8f62a2e0b151cef45a9f32948c22',
      address: '0xaFc82D291399D2575B114eE48299c3e3f9Fb2230'
    };
    
    this.dbClient = null;
    this.testData = {};
  }

  async initialize() {
    console.log('🚀 初始化测试数据插入工具...');
    
    this.dbClient = new Client(this.dbConfig);
    await this.dbClient.connect();
    console.log('✅ 数据库连接成功');
    
    console.log('🎯 测试配置:');
    console.log(`   - TokenID: ${this.testConfig.tokenId} (0xFFFF)`);
    console.log(`   - 链ID: ${this.testConfig.chainId} (SLIP44 BSC)`);
    console.log(`   - 转账阈值: ${this.formatAmount(this.testConfig.transferThreshold)} TUSDT`);
    console.log(`   - 测试金额: ${this.formatAmount(this.testConfig.testAmount)} TUSDT`);
    console.log(`   - Operator地址: ${this.operatorConfig.address}`);
  }

  async insertTestData() {
    console.log('\n📊 插入测试数据...');
    
    // 1. 清理旧的测试数据
    await this.cleanupOldTestData();
    
    // 2. 创建测试企业（配置真实的operator私钥）
    const uniqueKey = `test-714-${Date.now()}-${Math.random().toString(36).substr(2, 8)}`;
    const enterpriseResult = await this.dbClient.query(`
      INSERT INTO enterprises (
        id, name, "apiKey", "apiSecret", "systemPrivateKey", "systemPublicKey",
        "webhookUrl", "webhookEvents", status, "applicationStatus", 
        "createdAt", "updatedAt"
      ) 
      VALUES (
        gen_random_uuid(), 'ZKPay-714测试企业', $1, 'test-714-secret', 
        $2, $3, 'http://localhost:8082/webhook', '{transfer}',
        'active', 'approved', NOW(), NOW()
      )
      RETURNING id, name
    `, [uniqueKey, this.operatorConfig.privateKey, this.operatorConfig.address]);
    
    this.testData.enterpriseId = enterpriseResult.rows[0].id;
    console.log(`✅ 创建测试企业: ${enterpriseResult.rows[0].name}`);
    console.log(`   企业ID: ${this.testData.enterpriseId}`);
    
    // 3. 创建收集配置（使用真实目标地址）
    await this.dbClient.query(`
      INSERT INTO auto_collection_configs (
        id, "enterpriseId", "targetAddress", "targetAddressStatus", 
        "salt", "blockchainSignature", "approvedBy", "approvedAt",
        "createdAt", "updatedAt"
      )
      VALUES (
        gen_random_uuid(), $1, '0x6f3995e2e40ca58adcbd47A2EdAD192E43D98638',
        'verified', 'test-salt', 'test-signature',
        NULL, NOW(), NOW(), NOW()
      )
    `, [this.testData.enterpriseId]);
    
    console.log('✅ 创建收集配置');
    console.log('   目标地址: 0x6f3995e2e40ca58adcbd47A2EdAD192E43D98638');
    
    // 4. 创建企业余额记录（超过转账阈值的714链TUSDT）
    const balanceResult = await this.dbClient.query(`
      INSERT INTO enterprise_balances (
        id, "enterpriseId", "chainId", "tokenId", "tokenSymbol", "totalBalance", 
        "availableBalance", "lockedBalance", "transferThreshold", "minThreshold",
        "lastTransferAt", "createdAt", "updatedAt"
      )
      VALUES (
        gen_random_uuid(), $1, $2, $3, $4, $5, $5, '0', $6, $7,
        NULL, NOW(), NOW()
      )
      RETURNING id
    `, [
      this.testData.enterpriseId,
      this.testConfig.chainId,
      this.testConfig.tokenId,
      this.testConfig.tokenSymbol,
      this.testConfig.testAmount,
      this.testConfig.transferThreshold,
      this.testConfig.minThreshold
    ]);
    
    this.testData.balanceId = balanceResult.rows[0].id;
    console.log(`✅ 创建企业余额记录:`);
    console.log(`   链ID: ${this.testConfig.chainId} (SLIP44 BSC)`);
    console.log(`   代币: ${this.testConfig.tokenSymbol} (TokenID: ${this.testConfig.tokenId})`);
    console.log(`   余额: ${this.formatAmount(this.testConfig.testAmount)} TUSDT`);
    console.log(`   转账阈值: ${this.formatAmount(this.testConfig.transferThreshold)} TUSDT`);
    
    console.log('\n🎉 测试数据插入完成！');
    console.log('💡 现在可以启动定时任务服务来处理这些数据');
  }

  async cleanupOldTestData() {
    console.log('🧹 清理旧的测试数据...');
    
    try {
      // 清理测试相关的数据
      await this.dbClient.query(`DELETE FROM transfer_orders WHERE "enterpriseId" IN (
        SELECT id FROM enterprises WHERE name LIKE '%714测试%' OR name LIKE '%test-714%'
      )`);
      
      await this.dbClient.query(`DELETE FROM enterprise_balances WHERE "enterpriseId" IN (
        SELECT id FROM enterprises WHERE name LIKE '%714测试%' OR name LIKE '%test-714%'
      )`);
      
      await this.dbClient.query(`DELETE FROM auto_collection_configs WHERE "enterpriseId" IN (
        SELECT id FROM enterprises WHERE name LIKE '%714测试%' OR name LIKE '%test-714%'
      )`);
      
      await this.dbClient.query(`DELETE FROM enterprises WHERE name LIKE '%714测试%' OR name LIKE '%test-714%'`);
      
      console.log('✅ 旧数据清理完成');
    } catch (error) {
      console.warn('⚠️  清理旧数据时出现错误（可能没有旧数据）:', error.message);
    }
  }

  async showCurrentData() {
    console.log('\n📊 当前测试数据状态:');
    
    try {
      // 查询企业余额
      const balanceResult = await this.dbClient.query(`
        SELECT eb.*, e.name as enterprise_name
        FROM enterprise_balances eb
        JOIN enterprises e ON eb."enterpriseId" = e.id
        WHERE e.name LIKE '%714测试%' OR e.name LIKE '%test-714%'
      `);
      
      if (balanceResult.rows.length > 0) {
        console.log('💰 企业余额:');
        balanceResult.rows.forEach(balance => {
          console.log(`   企业: ${balance.enterprise_name}`);
          console.log(`   链ID: ${balance.chainId}`);
          console.log(`   代币: ${balance.tokenSymbol}`);
          console.log(`   总余额: ${this.formatAmount(balance.totalBalance)} ${balance.tokenSymbol}`);
          console.log(`   可用余额: ${this.formatAmount(balance.availableBalance)} ${balance.tokenSymbol}`);
          console.log(`   锁定余额: ${this.formatAmount(balance.lockedBalance)} ${balance.tokenSymbol}`);
          console.log(`   转账阈值: ${this.formatAmount(balance.transferThreshold)} ${balance.tokenSymbol}`);
        });
      }
      
      // 查询转账订单
      const orderResult = await this.dbClient.query(`
        SELECT t.*, e.name as enterprise_name
        FROM transfer_orders t
        JOIN enterprises e ON t."enterpriseId" = e.id
        WHERE e.name LIKE '%714测试%' OR e.name LIKE '%test-714%'
        ORDER BY t."createdAt" DESC
      `);
      
      if (orderResult.rows.length > 0) {
        console.log('\n📋 转账订单:');
        orderResult.rows.forEach(order => {
          console.log(`   订单ID: ${order.id.substring(0, 8)}...`);
          console.log(`   状态: ${order.status}`);
          console.log(`   金额: ${this.formatAmount(order.transferAmount)} ${order.tokenSymbol}`);
          console.log(`   目标地址: ${order.targetAddress}`);
          if (order.zkpayCheckbookId) {
            console.log(`   Checkbook: ${order.zkpayCheckbookId}`);
          }
          if (order.zkpayCheckId) {
            console.log(`   Check: ${order.zkpayCheckId}`);
          }
          console.log(`   Webhook状态: ${order.webhookStatus}`);
          console.log(`   创建时间: ${order.createdAt}`);
          console.log('   ---');
        });
      } else {
        console.log('\n📋 暂无转账订单');
      }
      
    } catch (error) {
      console.error('查询数据失败:', error);
    }
  }

  async cleanup() {
    if (this.dbClient) {
      await this.dbClient.end();
    }
  }

  formatAmount(amountStr) {
    // TUSDT使用6位小数
    const amount = BigInt(amountStr);
    const divisor = BigInt('1000000');
    const integerPart = amount / divisor;
    const decimalPart = amount % divisor;
    
    if (decimalPart === 0n) {
      return integerPart.toString();
    } else {
      const decimalStr = decimalPart.toString().padStart(6, '0').replace(/0+$/, '');
      return `${integerPart}.${decimalStr}`;
    }
  }
}

async function main() {
  const inserter = new TestDataInserter();
  
  try {
    await inserter.initialize();
    
    const args = process.argv.slice(2);
    const command = args[0] || 'insert';
    
    switch (command) {
      case 'insert':
        await inserter.insertTestData();
        break;
        
      case 'show':
      case 'status':
        await inserter.showCurrentData();
        break;
        
      case 'clean':
      case 'cleanup':
        await inserter.cleanupOldTestData();
        console.log('✅ 清理完成');
        break;
        
      default:
        console.log('可用命令:');
        console.log('  insert  - 插入测试数据 (默认)');
        console.log('  show    - 显示当前数据状态');
        console.log('  clean   - 清理测试数据');
        break;
    }
    
  } catch (error) {
    console.error('❌ 操作失败:', error);
    process.exit(1);
  } finally {
    await inserter.cleanup();
  }
}

if (require.main === module) {
  main().catch(console.error);
}
