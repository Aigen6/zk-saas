#!/usr/bin/env node

/**
 * ZKPay隐私转账完整流程测试
 * 
 * 测试流程：
 * 1. 往数据库写入模拟数据（充值记录、归集记录、企业余额等）
 * 2. 手动触发定时任务，执行转账流程
 * 3. 验证整个隐私转账过程
 * 
 * 使用配置：
 * - TokenID: 65535 (0xFFFF)  
 * - 链ID: 714 (BSC主网)
 */

const { Client } = require('pg');
const axios = require('axios');
const yaml = require('js-yaml');
const fs = require('fs');
const path = require('path');

class ZKPayPrivacyTransferTest {
  constructor() {
    this.dbConfig = {
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '5432', 10),
      database: process.env.DB_NAME || 'zkpay',
      user: process.env.DB_USER || 'zkpay',
      password: process.env.DB_PASSWORD || 'zkpay'
    };
    
    this.testConfig = {
      tokenId: '65535',  // 0xFFFF
      chainId: '714',    // BSC主网
      tokenSymbol: 'USDT',
      transferThreshold: '10000000000000000000000', // 10,000 USDT (18 decimals)
      minThreshold: '100000000000000000000',        // 100 USDT (18 decimals)
      testAmount: '15000000000000000000000'         // 15,000 USDT (18 decimals)
    };
    
    this.dbClient = null;
    this.saasApiUrl = process.env.SAAS_API_URL || 'http://localhost:3000/api/external';
    this.testData = {
      enterpriseId: null,
      userWalletId: null,
      collectionRecords: [],
      transferOrders: []
    };
  }

  async initialize() {
    console.log('🚀 初始化ZKPay隐私转账测试...');
    
    // 连接数据库
    this.dbClient = new Client(this.dbConfig);
    await this.dbClient.connect();
    console.log('✅ 数据库连接成功');
    
    // 检查SaaS API连接
    await this.checkSaasConnection();
    console.log('✅ SaaS API连接正常');
    
    console.log('🎯 测试配置:');
    console.log(`   - TokenID: ${this.testConfig.tokenId}`);
    console.log(`   - 链ID: ${this.testConfig.chainId}`);
    console.log(`   - 转账阈值: ${this.formatAmount(this.testConfig.transferThreshold)} USDT`);
    console.log(`   - 最小阈值: ${this.formatAmount(this.testConfig.minThreshold)} USDT`);
    console.log(`   - 测试金额: ${this.formatAmount(this.testConfig.testAmount)} USDT`);
  }

  async checkSaasConnection() {
    try {
      const response = await axios.get(`${this.saasApiUrl}/health`, {
        timeout: 5000
      });
      if (response.data.success) {
        return true;
      } else {
        throw new Error('SaaS API健康检查失败');
      }
    } catch (error) {
      throw new Error(`SaaS API连接失败: ${error.message}`);
    }
  }

  formatAmount(amountWei) {
    return (BigInt(amountWei) / BigInt('1000000000000000000')).toString();
  }

  async cleanup() {
    console.log('🧹 清理测试数据...');
    
    try {
      // 清理测试数据（按依赖关系逆序删除）
      await this.dbClient.query('DELETE FROM transfer_orders WHERE "enterpriseId" = $1', [this.testData.enterpriseId]);
      await this.dbClient.query('DELETE FROM enterprise_balances WHERE "enterpriseId" = $1', [this.testData.enterpriseId]);
      await this.dbClient.query('DELETE FROM collection_records WHERE "enterpriseId" = $1', [this.testData.enterpriseId]);
      await this.dbClient.query('DELETE FROM deposit_records WHERE "enterpriseId" = $1', [this.testData.enterpriseId]);
      await this.dbClient.query('DELETE FROM user_wallets WHERE "enterpriseId" = $1', [this.testData.enterpriseId]);
      await this.dbClient.query('DELETE FROM auto_collection_configs WHERE "enterpriseId" = $1', [this.testData.enterpriseId]);
      await this.dbClient.query('DELETE FROM enterprises WHERE id = $1', [this.testData.enterpriseId]);
      
      console.log('✅ 测试数据清理完成');
    } catch (error) {
      console.warn('⚠️  清理测试数据时出错:', error.message);
    }
    
    if (this.dbClient) {
      await this.dbClient.end();
    }
  }

  async setupTestData() {
    console.log('\n📊 设置测试数据...');
    
    // 1. 创建测试企业
    const enterpriseResult = await this.dbClient.query(`
      INSERT INTO enterprises (
        id, name, "apiKey", "apiSecret", "webhookUrl", "webhookEvents", 
        status, "applicationStatus", "createdAt", "updatedAt"
      ) 
      VALUES (
        gen_random_uuid(), 'ZKPay测试企业', 'zkpay-test-key', 'zkpay-test-secret', 
        'http://localhost:8082/webhook', '{deposit,transfer}',
        'active', 'approved', NOW(), NOW()
      )
      RETURNING id, name
    `);
    
    this.testData.enterpriseId = enterpriseResult.rows[0].id;
    console.log(`✅ 创建测试企业: ${enterpriseResult.rows[0].name} (${this.testData.enterpriseId})`);
    
    // 2. 创建用户钱包
    const walletResult = await this.dbClient.query(`
      INSERT INTO user_wallets (
        id, uid, "enterpriseId", "chainId", address, "privateKey", "publicKey", 
        status, balance, "createdAt", "updatedAt"
      )
      VALUES (
        gen_random_uuid(), 'zkpay-test-user', $1, $2, 
        '0x742d35cc6565c42c2b50f2f3b96f67a92d4de0d7', 
        'test-private-key', 'test-public-key',
        'active', '0', NOW(), NOW()
      )
      RETURNING id, address
    `, [this.testData.enterpriseId, this.testConfig.chainId]);
    
    this.testData.userWalletId = walletResult.rows[0].id;
    console.log(`✅ 创建用户钱包: ${walletResult.rows[0].address} (${this.testData.userWalletId})`);
    
    // 3. 创建收集配置
    const collectionConfigResult = await this.dbClient.query(`
      INSERT INTO auto_collection_configs (
        id, "enterpriseId", "targetAddress", "targetAddressStatus", 
        "adminSignature", "adminSignatureData", "approvedBy", "approvedAt",
        "createdAt", "updatedAt"
      )
      VALUES (
        gen_random_uuid(), $1, '0x1234567890123456789012345678901234567890',
        'approved', 'test-signature', 'test-signature-data',
        'test-admin', NOW(), NOW(), NOW()
      )
      RETURNING id, "targetAddress"
    `, [this.testData.enterpriseId]);
    
    console.log(`✅ 创建收集配置: ${collectionConfigResult.rows[0].targetAddress}`);
    
    // 4. 创建充值记录
    const depositResult = await this.dbClient.query(`
      INSERT INTO deposit_records (
        id, uid, "enterpriseId", "walletId", "chainId", "tokenId", "tokenSymbol",
        "fromAddress", "toAddress", amount, "txHash", status, "webhookSent",
        "createdAt", "updatedAt"
      )
      VALUES (
        gen_random_uuid(), 'zkpay-test-user', $1, $2, $3, $4, $5,
        '0x1111111111111111111111111111111111111111', 
        '0x742d35cc6565c42c2b50f2f3b96f67a92d4de0d7',
        $6, '0xtest123456789abcdef', 'confirmed', true,
        NOW(), NOW()
      )
      RETURNING id, amount
    `, [
      this.testData.enterpriseId, 
      this.testData.userWalletId, 
      this.testConfig.chainId, 
      this.testConfig.tokenId, 
      this.testConfig.tokenSymbol,
      this.testConfig.testAmount
    ]);
    
    console.log(`✅ 创建充值记录: ${this.formatAmount(depositResult.rows[0].amount)} USDT`);
    
    // 5. 创建归集记录
    const collectionResult = await this.dbClient.query(`
      INSERT INTO collection_records (
        id, "enterpriseId", "chainId", "tokenId", "fromAddress", "toAddress",
        "totalAmount", "feeAmount", "netAmount", "txHash", "blockNumber",
        "gasUsed", "gasPrice", status, "createdAt", "updatedAt"
      )
      VALUES (
        gen_random_uuid(), $1, $2, $3, 
        '0x742d35cc6565c42c2b50f2f3b96f67a92d4de0d7',
        '0x9999999999999999999999999999999999999999',
        $4, '100000000000000000', $5, '0xcollection123456789abcdef', 12345678,
        21000, '5000000000', 'completed', NOW(), NOW()
      )
      RETURNING id, "netAmount"
    `, [
      this.testData.enterpriseId,
      this.testConfig.chainId,
      this.testConfig.tokenId,
      this.testConfig.testAmount,
      (BigInt(this.testConfig.testAmount) - BigInt('100000000000000000')).toString() // 减去手续费
    ]);
    
    this.testData.collectionRecords.push(collectionResult.rows[0]);
    console.log(`✅ 创建归集记录: ${this.formatAmount(collectionResult.rows[0].netAmount)} USDT (净额)`);
    
    // 6. 创建企业余额记录
    const balanceResult = await this.dbClient.query(`
      INSERT INTO enterprise_balances (
        id, "enterpriseId", "chainId", "tokenId", "totalBalance", 
        "availableBalance", "lockedBalance", "transferThreshold", "minThreshold",
        "lastTransferAt", "createdAt", "updatedAt"
      )
      VALUES (
        gen_random_uuid(), $1, $2, $3, $4, $4, '0', $5, $6,
        NULL, NOW(), NOW()
      )
      RETURNING id, "availableBalance"
    `, [
      this.testData.enterpriseId,
      this.testConfig.chainId,
      this.testConfig.tokenId,
      (BigInt(this.testConfig.testAmount) - BigInt('100000000000000000')).toString(), // 净额
      this.testConfig.transferThreshold,
      this.testConfig.minThreshold
    ]);
    
    console.log(`✅ 创建企业余额: ${this.formatAmount(balanceResult.rows[0].availableBalance)} USDT`);
    
    console.log('📊 测试数据设置完成');
    return this.testData;
  }

  async simulateBalanceScannerTask() {
    console.log('\n⚙️  模拟余额扫描定时任务...');
    
    // 查询企业余额
    const balanceResult = await this.dbClient.query(`
      SELECT * FROM enterprise_balances 
      WHERE "enterpriseId" = $1 AND "chainId" = $2 AND "tokenId" = $3
    `, [this.testData.enterpriseId, this.testConfig.chainId, this.testConfig.tokenId]);
    
    if (balanceResult.rows.length === 0) {
      throw new Error('未找到企业余额记录');
    }
    
    const balance = balanceResult.rows[0];
    console.log(`📊 当前余额状态:`);
    console.log(`   - 总余额: ${this.formatAmount(balance.totalBalance)} USDT`);
    console.log(`   - 可用余额: ${this.formatAmount(balance.availableBalance)} USDT`);
    console.log(`   - 锁定余额: ${this.formatAmount(balance.lockedBalance)} USDT`);
    console.log(`   - 转账阈值: ${this.formatAmount(balance.transferThreshold)} USDT`);
    
    // 检查是否超过转账阈值
    if (BigInt(balance.availableBalance) >= BigInt(balance.transferThreshold)) {
      console.log('✅ 余额超过转账阈值，创建转账订单...');
      
      // 创建转账订单
      const transferOrderResult = await this.dbClient.query(`
        INSERT INTO transfer_orders (
          id, "enterpriseId", "chainId", "tokenId", "targetAddress", 
          "transferAmount", "zkpayCheckbookId", "zkpayCheckId", 
          status, "webhookStatus", "createdAt", "updatedAt"
        )
        VALUES (
          gen_random_uuid(), $1, $2, $3, 
          (SELECT "targetAddress" FROM auto_collection_configs WHERE "enterpriseId" = $1 LIMIT 1),
          $4, NULL, NULL, 'pending', 'pending', NOW(), NOW()
        )
        RETURNING id, "transferAmount", "targetAddress"
      `, [
        this.testData.enterpriseId,
        this.testConfig.chainId,
        this.testConfig.tokenId,
        balance.transferThreshold
      ]);
      
      const transferOrder = transferOrderResult.rows[0];
      this.testData.transferOrders.push(transferOrder);
      
      console.log(`✅ 创建转账订单:`);
      console.log(`   - 订单ID: ${transferOrder.id}`);
      console.log(`   - 转账金额: ${this.formatAmount(transferOrder.transferAmount)} USDT`);
      console.log(`   - 目标地址: ${transferOrder.targetAddress}`);
      
      // 更新企业余额（锁定转账金额）
      await this.dbClient.query(`
        UPDATE enterprise_balances 
        SET "availableBalance" = "availableBalance" - $1,
            "lockedBalance" = "lockedBalance" + $1,
            "updatedAt" = NOW()
        WHERE "enterpriseId" = $2 AND "chainId" = $3 AND "tokenId" = $4
      `, [
        balance.transferThreshold,
        this.testData.enterpriseId,
        this.testConfig.chainId,
        this.testConfig.tokenId
      ]);
      
      console.log('✅ 余额已更新（锁定转账金额）');
      
      return transferOrder;
    } else {
      console.log('ℹ️  余额未达到转账阈值，无需创建转账订单');
      return null;
    }
  }

  async simulateTransferExecutionTask() {
    console.log('\n🚀 模拟转账执行定时任务...');
    
    // 查询待处理的转账订单
    const pendingOrdersResult = await this.dbClient.query(`
      SELECT * FROM transfer_orders 
      WHERE "enterpriseId" = $1 AND status = 'pending'
      ORDER BY "createdAt" ASC
      LIMIT 5
    `, [this.testData.enterpriseId]);
    
    if (pendingOrdersResult.rows.length === 0) {
      console.log('ℹ️  没有待处理的转账订单');
      return [];
    }
    
    console.log(`📋 找到 ${pendingOrdersResult.rows.length} 个待处理转账订单`);
    
    const results = [];
    
    for (const order of pendingOrdersResult.rows) {
      console.log(`\n🔄 处理转账订单: ${order.id}`);
      console.log(`   - 金额: ${this.formatAmount(order.transferAmount)} USDT`);
      console.log(`   - 目标: ${order.targetAddress}`);
      
      try {
        // 1. 签名验证（模拟）
        console.log('🔐 验证转账授权签名...');
        const signatureValid = await this.verifyTransferSignature(order);
        if (!signatureValid) {
          throw new Error('签名验证失败');
        }
        console.log('✅ 签名验证通过');
        
        // 2. 执行ZKPay转账
        console.log('💸 执行ZKPay隐私转账...');
        const zkpayResult = await this.executeZKPayTransfer(order);
        console.log('✅ ZKPay转账成功');
        console.log(`   - Checkbook ID: ${zkpayResult.checkbookId}`);
        console.log(`   - Check ID: ${zkpayResult.checkId}`);
        
        // 3. 更新转账订单状态
        await this.dbClient.query(`
          UPDATE transfer_orders 
          SET status = 'processing',
              "zkpayCheckbookId" = $1,
              "zkpayCheckId" = $2,
              "updatedAt" = NOW()
          WHERE id = $3
        `, [zkpayResult.checkbookId, zkpayResult.checkId, order.id]);
        
        console.log('✅ 转账订单状态已更新');
        
        results.push({
          orderId: order.id,
          status: 'success',
          zkpayResult
        });
        
      } catch (error) {
        console.error(`❌ 转账订单处理失败: ${error.message}`);
        
        // 更新为失败状态
        await this.dbClient.query(`
          UPDATE transfer_orders 
          SET status = 'failed',
              "errorMessage" = $1,
              "updatedAt" = NOW()
          WHERE id = $2
        `, [error.message, order.id]);
        
        results.push({
          orderId: order.id,
          status: 'failed',
          error: error.message
        });
      }
    }
    
    return results;
  }

  async verifyTransferSignature(order) {
    // 模拟签名验证逻辑
    console.log('   🔍 查询自动收集配置...');
    
    const configResult = await this.dbClient.query(`
      SELECT * FROM auto_collection_configs 
      WHERE "enterpriseId" = $1 AND "targetAddress" = $2 AND "targetAddressStatus" = 'approved'
    `, [order.enterpriseId, order.targetAddress]);
    
    if (configResult.rows.length === 0) {
      throw new Error('未找到已批准的收集配置');
    }
    
    const config = configResult.rows[0];
    console.log(`   ✅ 找到收集配置: ${config.targetAddress}`);
    console.log(`   ✅ 批准者: ${config.approvedBy}`);
    
    // 在实际实现中，这里会验证签名
    return true;
  }

  async executeZKPayTransfer(order) {
    console.log('   🔄 准备ZKPay转账参数...');
    
    // 模拟ZKPay转账
    // 在实际实现中，这里会调用ZKPayClient进行真实的隐私转账
    const mockResult = {
      checkbookId: `ckb_${Date.now()}_${Math.random().toString(36).substr(2, 8)}`,
      checkId: `chk_${Date.now()}_${Math.random().toString(36).substr(2, 8)}`,
      txHash: `0x${Math.random().toString(16).substr(2, 64)}`,
      amount: order.transferAmount
    };
    
    console.log('   ⏳ 模拟ZKPay转账处理 (3秒)...');
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    return mockResult;
  }

  async simulateWebhookNotification() {
    console.log('\n📡 模拟Webhook通知任务...');
    
    // 查询需要发送Webhook的转账订单
    const webhookOrdersResult = await this.dbClient.query(`
      SELECT to.*, e."webhookUrl" 
      FROM transfer_orders to
      JOIN enterprises e ON to."enterpriseId" = e.id
      WHERE to."enterpriseId" = $1 AND to."webhookStatus" = 'pending'
    `, [this.testData.enterpriseId]);
    
    if (webhookOrdersResult.rows.length === 0) {
      console.log('ℹ️  没有需要发送Webhook的订单');
      return;
    }
    
    for (const order of webhookOrdersResult.rows) {
      console.log(`📤 发送转账Webhook: ${order.id}`);
      console.log(`   - URL: ${order.webhookUrl}`);
      console.log(`   - 金额: ${this.formatAmount(order.transferAmount)} USDT`);
      
      try {
        // 模拟Webhook发送
        console.log('   ⏳ 发送Webhook通知...');
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        // 更新Webhook状态
        await this.dbClient.query(`
          UPDATE transfer_orders 
          SET "webhookStatus" = 'sent',
              "webhookSentAt" = NOW(),
              "updatedAt" = NOW()
          WHERE id = $1
        `, [order.id]);
        
        console.log('   ✅ Webhook发送成功');
        
      } catch (error) {
        console.error(`   ❌ Webhook发送失败: ${error.message}`);
        
        await this.dbClient.query(`
          UPDATE transfer_orders 
          SET "webhookStatus" = 'failed',
              "webhookRetryCount" = "webhookRetryCount" + 1,
              "updatedAt" = NOW()
          WHERE id = $1
        `, [order.id]);
      }
    }
  }

  async runCompleteTest() {
    try {
      await this.initialize();
      
      // 设置测试数据
      await this.setupTestData();
      
      // 模拟定时任务执行
      console.log('\n🔄 开始模拟定时任务执行...');
      
      // 1. 余额扫描任务
      const transferOrder = await this.simulateBalanceScannerTask();
      
      if (transferOrder) {
        // 2. 转账执行任务
        const transferResults = await this.simulateTransferExecutionTask();
        
        // 3. Webhook通知任务
        await this.simulateWebhookNotification();
        
        // 4. 显示最终结果
        await this.showFinalResults();
        
        console.log('\n🎉 隐私转账测试完成！');
        console.log('✅ 所有定时任务模拟执行成功');
      } else {
        console.log('\n⚠️  余额未达到转账阈值，测试提前结束');
      }
      
    } catch (error) {
      console.error('\n❌ 测试执行失败:', error);
      throw error;
    } finally {
      await this.cleanup();
    }
  }

  async showFinalResults() {
    console.log('\n📊 最终结果汇总:');
    console.log('=====================================');
    
    // 查询企业余额
    const balanceResult = await this.dbClient.query(`
      SELECT * FROM enterprise_balances 
      WHERE "enterpriseId" = $1
    `, [this.testData.enterpriseId]);
    
    if (balanceResult.rows.length > 0) {
      const balance = balanceResult.rows[0];
      console.log('💰 企业余额状态:');
      console.log(`   - 总余额: ${this.formatAmount(balance.totalBalance)} USDT`);
      console.log(`   - 可用余额: ${this.formatAmount(balance.availableBalance)} USDT`);
      console.log(`   - 锁定余额: ${this.formatAmount(balance.lockedBalance)} USDT`);
    }
    
    // 查询转账订单
    const ordersResult = await this.dbClient.query(`
      SELECT * FROM transfer_orders 
      WHERE "enterpriseId" = $1
      ORDER BY "createdAt" DESC
    `, [this.testData.enterpriseId]);
    
    if (ordersResult.rows.length > 0) {
      console.log('\n📋 转账订单状态:');
      for (const order of ordersResult.rows) {
        console.log(`   - 订单 ${order.id.substr(0, 8)}: ${order.status}`);
        console.log(`     金额: ${this.formatAmount(order.transferAmount)} USDT`);
        console.log(`     目标: ${order.targetAddress}`);
        if (order.zkpayCheckbookId) {
          console.log(`     Checkbook: ${order.zkpayCheckbookId}`);
        }
        if (order.zkpayCheckId) {
          console.log(`     Check: ${order.zkpayCheckId}`);
        }
        console.log(`     Webhook: ${order.webhookStatus}`);
      }
    }
    
    console.log('=====================================');
  }

  // 手动触发定时任务的方法
  async runBalanceScannerTask() {
    await this.initialize();
    return await this.simulateBalanceScannerTask();
  }

  async runTransferExecutionTask() {
    await this.initialize();
    return await this.simulateTransferExecutionTask();
  }

  async runWebhookTask() {
    await this.initialize();
    return await this.simulateWebhookNotification();
  }
}

// 主程序
async function main() {
  const args = process.argv.slice(2);
  const test = new ZKPayPrivacyTransferTest();
  
  try {
    if (args.length === 0) {
      // 运行完整测试
      await test.runCompleteTest();
    } else {
      // 运行特定任务
      const task = args[0];
      switch (task) {
        case 'setup':
          await test.initialize();
          await test.setupTestData();
          console.log('✅ 测试数据设置完成');
          break;
          
        case 'balance-scan':
          await test.runBalanceScannerTask();
          break;
          
        case 'transfer-exec':
          await test.runTransferExecutionTask();
          break;
          
        case 'webhook':
          await test.runWebhookTask();
          break;
          
        case 'cleanup':
          await test.initialize();
          await test.cleanup();
          console.log('✅ 测试数据清理完成');
          break;
          
        default:
          console.log('❌ 未知任务:', task);
          console.log('可用任务: setup, balance-scan, transfer-exec, webhook, cleanup');
          process.exit(1);
      }
    }
  } catch (error) {
    console.error('❌ 执行失败:', error.message);
    process.exit(1);
  }
}

// 如果直接运行此脚本
if (require.main === module) {
  main().catch(console.error);
}

module.exports = ZKPayPrivacyTransferTest;
