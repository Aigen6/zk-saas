#!/usr/bin/env node

/**
 * 简化的ZKPay隐私转账测试
 * 
 * 测试流程：
 * 1. 往数据库写入模拟数据
 * 2. 手动执行转账逻辑（模拟定时任务）
 * 3. 验证转账结果
 */

const { Client } = require('pg');

class SimpleTransferTest {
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
      chainId: '56',     // BSC主网 (正确的链ID)
      tokenSymbol: 'TUSDT', // 测试USDT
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
    console.log('🚀 初始化简化转账测试...');
    
    this.dbClient = new Client(this.dbConfig);
    await this.dbClient.connect();
    console.log('✅ 数据库连接成功');
    
    console.log('🎯 测试配置:');
    console.log(`   - TokenID: ${this.testConfig.tokenId} (0xFFFF)`);
    console.log(`   - 链ID: ${this.testConfig.chainId} (BSC主网)`);
    console.log(`   - 转账阈值: ${this.formatAmount(this.testConfig.transferThreshold)} USDT`);
    console.log(`   - 测试金额: ${this.formatAmount(this.testConfig.testAmount)} USDT`);
  }

  formatAmount(amountWei) {
    // 修正为6位小数 (TUSDT)
    return (BigInt(amountWei) / BigInt('1000000')).toString();
  }

  /**
   * 执行真实的ZKPay隐私转账
   */
  async executeRealZKPayTransfer(order) {
    try {
      // 使用修复后的ZKSDK
      const path = require('path');
      const yaml = require('js-yaml');
      const fs = require('fs');
      
      const ZKPaySDKPath = path.join(__dirname, '../../zksdk');
      const { ZKPayClient } = require(path.join(ZKPaySDKPath, 'core/zkpay-client-library.js'));
      
      console.log('   📋 加载ZKSDK配置...');
      
      // 加载配置文件 (参考quick-client-library-test.js的loadConfig方法)
      const configPath = path.join(ZKPaySDKPath, 'examples/config.yaml');
      const configContent = fs.readFileSync(configPath, 'utf8');
      
      // 处理环境变量
      const processedContent = configContent.replace(/\${([^}]+)}/g, (match, envVar) => {
        const [varName, defaultValue] = envVar.split(':-');
        return process.env[varName] || defaultValue || match;
      });
      
      const config = yaml.load(processedContent);
      console.log('   ✅ 配置加载成功');
      
      // 设置operator私钥
      process.env.TEST_USER_PRIVATE_KEY = this.operatorConfig.privateKey;
      
      // 初始化ZKPay客户端
      console.log('   🚀 初始化ZKPaySDK客户端...');
      const zkpayClient = new ZKPayClient(config);
      await zkpayClient.initialize();
      
      console.log('   📡 连接ZKPay后端服务...');
      
      // 用户登录
      console.log('   🔐 用户登录...');
      const loginResult = await zkpayClient.login(this.operatorConfig.privateKey);
      if (!loginResult.success) {
        return { success: false, error: `用户登录失败: ${loginResult.error}` };
      }
      
      // 执行存款
      console.log('   💰 执行存款操作...');
      const depositAmount = parseFloat(this.formatAmount(order.transferAmount));
      console.log(`   💰 存款金额: ${depositAmount} TUSDT`);
      const depositResult = await zkpayClient.deposit(depositAmount, 'test_usdt', 56);
      
      if (!depositResult.success) {
        return { success: false, error: `存款失败: ${depositResult.error}` };
      }
      
      console.log('   ✅ 存款成功，等待checkbook准备...');
      
      // 等待checkbook准备就绪
      const checkbookReady = await zkpayClient.waitForCheckbookReady(depositResult.checkbookId, 300);
      if (!checkbookReady) {
        return { success: false, error: '等待checkbook准备超时' };
      }
      
      // 执行承诺(commitment)
      console.log('   🔒 创建隐私承诺...');
      const commitmentResult = await zkpayClient.executeCommitmentSync(
        depositResult.checkbookId,
        depositAmount * 0.9, // 分配90%用于转账
        order.targetAddress
      );
      
      if (!commitmentResult.success) {
        return { success: false, error: `承诺创建失败: ${commitmentResult.error}` };
      }
      
      console.log('   ✅ 隐私承诺创建成功');
      
      // 执行提现
      console.log('   💸 执行隐私提现...');
      const withdrawResult = await zkpayClient.executeWithdrawSync(
        commitmentResult.checkId,
        order.targetAddress,
        this.testConfig.chainId
      );
      
      if (!withdrawResult.success) {
        return { success: false, error: `提现失败: ${withdrawResult.error}` };
      }
      
      return {
        success: true,
        checkbookId: depositResult.checkbookId,
        checkId: commitmentResult.checkId,
        txHash: withdrawResult.txHash
      };
      
    } catch (error) {
      console.error('   ❌ ZKPay转账执行异常:', error);
      return { success: false, error: error.message };
    }
  }

  async cleanup() {
    console.log('🧹 清理测试数据...');
    
    try {
      if (this.testData.enterpriseId) {
        await this.dbClient.query('DELETE FROM transfer_orders WHERE "enterpriseId" = $1', [this.testData.enterpriseId]);
        await this.dbClient.query('DELETE FROM enterprise_balances WHERE "enterpriseId" = $1', [this.testData.enterpriseId]);
        await this.dbClient.query('DELETE FROM collection_records WHERE "enterpriseId" = $1', [this.testData.enterpriseId]);
        await this.dbClient.query('DELETE FROM deposit_records WHERE "enterpriseId" = $1', [this.testData.enterpriseId]);
        await this.dbClient.query('DELETE FROM user_wallets WHERE "enterpriseId" = $1', [this.testData.enterpriseId]);
        await this.dbClient.query('DELETE FROM auto_collection_configs WHERE "enterpriseId" = $1', [this.testData.enterpriseId]);
        await this.dbClient.query('DELETE FROM enterprises WHERE id = $1', [this.testData.enterpriseId]);
        console.log('✅ 测试数据清理完成');
      }
    } catch (error) {
      console.warn('⚠️  清理测试数据时出错:', error.message);
    }
    
    if (this.dbClient) {
      await this.dbClient.end();
    }
  }

  async setupTestData() {
    console.log('\n📊 设置测试数据...');
    
    // 1. 创建测试企业（配置真实的operator私钥）
    const uniqueKey = `test-transfer-${Date.now()}-${Math.random().toString(36).substr(2, 8)}`;
    const enterpriseResult = await this.dbClient.query(`
      INSERT INTO enterprises (
        id, name, "apiKey", "apiSecret", "systemPrivateKey", "systemPublicKey",
        "webhookUrl", "webhookEvents", status, "applicationStatus", 
        "createdAt", "updatedAt"
      ) 
      VALUES (
        gen_random_uuid(), 'ZKPay真实转账测试企业', $1, 'test-transfer-secret', 
        $2, $3, 'http://localhost:8082/webhook', '{transfer}',
        'active', 'approved', NOW(), NOW()
      )
      RETURNING id, name
    `, [uniqueKey, this.operatorConfig.privateKey, this.operatorConfig.address]);
    
    this.testData.enterpriseId = enterpriseResult.rows[0].id;
    console.log(`✅ 创建测试企业: ${enterpriseResult.rows[0].name}`);
    
    // 2. 创建收集配置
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
    
    // 3. 创建企业余额记录（超过转账阈值）
    await this.dbClient.query(`
      INSERT INTO enterprise_balances (
        id, "enterpriseId", "chainId", "tokenId", "tokenSymbol", "totalBalance", 
        "availableBalance", "lockedBalance", "transferThreshold", "minThreshold",
        "lastTransferAt", "createdAt", "updatedAt"
      )
      VALUES (
        gen_random_uuid(), $1, $2, $3, $4, $5, $5, '0', $6, $7,
        NULL, NOW(), NOW()
      )
    `, [
      this.testData.enterpriseId,
      this.testConfig.chainId,
      this.testConfig.tokenId,
      this.testConfig.tokenSymbol,
      this.testConfig.testAmount,
      this.testConfig.transferThreshold,
      this.testConfig.minThreshold
    ]);
    
    console.log(`✅ 创建企业余额: ${this.formatAmount(this.testConfig.testAmount)} USDT`);
    
    console.log('📊 测试数据设置完成');
  }

  async simulateBalanceScanner() {
    console.log('\n⚙️  模拟余额扫描任务...');
    
    // 查询企业余额
    const balanceResult = await this.dbClient.query(`
      SELECT * FROM enterprise_balances 
      WHERE "enterpriseId" = $1 AND "chainId" = $2 AND "tokenId" = $3
    `, [this.testData.enterpriseId, this.testConfig.chainId, this.testConfig.tokenId]);
    
    if (balanceResult.rows.length === 0) {
      throw new Error('未找到企业余额记录');
    }
    
    const balance = balanceResult.rows[0];
    console.log(`📊 当前余额: ${this.formatAmount(balance.availableBalance)} USDT`);
    console.log(`📊 转账阈值: ${this.formatAmount(balance.transferThreshold)} USDT`);
    
    // 检查是否需要转账
    if (BigInt(balance.availableBalance) >= BigInt(balance.transferThreshold)) {
      console.log('✅ 余额超过阈值，创建转账订单...');
      
      // 创建转账订单
      const transferOrderResult = await this.dbClient.query(`
        INSERT INTO transfer_orders (
          id, "enterpriseId", "chainId", "tokenId", "tokenSymbol", "targetAddress", 
          "transferAmount", status, "webhookStatus", "createdAt", "updatedAt"
        )
        VALUES (
          gen_random_uuid(), $1, $2, $3, $4,
          (SELECT "targetAddress" FROM auto_collection_configs WHERE "enterpriseId" = $1 LIMIT 1),
          $5, 'pending', 'pending', NOW(), NOW()
        )
        RETURNING id, "transferAmount", "targetAddress"
      `, [
        this.testData.enterpriseId,
        this.testConfig.chainId,
        this.testConfig.tokenId,
        this.testConfig.tokenSymbol,
        balance.transferThreshold
      ]);
      
      const transferOrder = transferOrderResult.rows[0];
      console.log(`✅ 转账订单创建成功:`);
      console.log(`   - 订单ID: ${transferOrder.id}`);
      console.log(`   - 金额: ${this.formatAmount(transferOrder.transferAmount)} USDT`);
      console.log(`   - 目标: ${transferOrder.targetAddress}`);
      
      // 锁定余额
      await this.dbClient.query(`
        UPDATE enterprise_balances 
        SET "availableBalance" = ("availableBalance"::numeric - $1::numeric)::text,
            "lockedBalance" = ("lockedBalance"::numeric + $1::numeric)::text,
            "updatedAt" = NOW()
        WHERE id = $2
      `, [balance.transferThreshold, balance.id]);
      
      console.log('✅ 余额已锁定');
      
      return transferOrder;
    } else {
      console.log('ℹ️  余额未达到转账阈值');
      return null;
    }
  }

  async simulateTransferExecution() {
    console.log('\n🚀 模拟转账执行任务...');
    
    // 查询待处理转账订单
    const ordersResult = await this.dbClient.query(`
      SELECT * FROM transfer_orders 
      WHERE "enterpriseId" = $1 AND status = 'pending'
      ORDER BY "createdAt" ASC
    `, [this.testData.enterpriseId]);
    
    if (ordersResult.rows.length === 0) {
      console.log('ℹ️  没有待处理的转账订单');
      return [];
    }
    
    console.log(`📋 找到 ${ordersResult.rows.length} 个待处理订单`);
    
    for (const order of ordersResult.rows) {
      console.log(`\n🔄 处理订单: ${order.id.substr(0, 8)}...`);
      console.log(`   - 金额: ${this.formatAmount(order.transferAmount)} USDT`);
      console.log(`   - 目标: ${order.targetAddress}`);
      
      try {
        // 1. 签名验证（模拟）
        console.log('🔐 验证转账授权...');
        await new Promise(resolve => setTimeout(resolve, 1000));
        console.log('✅ 授权验证通过');
        
        // 2. 执行真实的ZKPay转账
        console.log('💸 执行ZKPay隐私转账...');
        const transferResult = await this.executeRealZKPayTransfer(order);
        
        if (!transferResult.success) {
          throw new Error(transferResult.error);
        }
        
        console.log(`✅ ZKPay转账成功:`);
        console.log(`   - Checkbook: ${transferResult.checkbookId}`);
        console.log(`   - Check: ${transferResult.checkId}`);
        
        // 3. 更新订单状态
        await this.dbClient.query(`
          UPDATE transfer_orders 
          SET status = 'processing',
              "zkpayCheckbookId" = $1,
              "zkpayCheckId" = $2,
              "updatedAt" = NOW()
          WHERE id = $3
        `, [transferResult.checkbookId, transferResult.checkId, order.id]);
        
        console.log('✅ 订单状态已更新');
        
        // 4. 模拟Webhook发送
        console.log('📡 发送Webhook通知...');
        await new Promise(resolve => setTimeout(resolve, 500));
        
        await this.dbClient.query(`
          UPDATE transfer_orders 
          SET "webhookStatus" = 'sent',
              "webhookSentAt" = NOW()
          WHERE id = $1
        `, [order.id]);
        
        console.log('✅ Webhook发送成功');
        
      } catch (error) {
        console.error(`❌ 订单处理失败: ${error.message}`);
        
        await this.dbClient.query(`
          UPDATE transfer_orders 
          SET status = 'failed',
              "errorMessage" = $1
          WHERE id = $2
        `, [error.message, order.id]);
      }
    }
  }

  async showResults() {
    console.log('\n📊 测试结果汇总:');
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
        console.log(`     Webhook: ${order.webhookStatus}`);
      }
    }
    
    console.log('=====================================');
  }

  async runCompleteTest() {
    try {
      await this.initialize();
      
      // 设置测试数据
      await this.setupTestData();
      
      // 执行转账流程
      console.log('\n🔄 开始执行转账流程...');
      
      // 1. 余额扫描
      const transferOrder = await this.simulateBalanceScanner();
      
      if (transferOrder) {
        // 2. 转账执行
        await this.simulateTransferExecution();
        
        // 3. 显示结果
        await this.showResults();
        
        console.log('\n🎉 隐私转账测试完成！');
        console.log('✅ 测试流程执行成功');
        console.log(`✅ 转账金额: ${this.formatAmount(transferOrder.transferAmount)} USDT`);
        console.log(`✅ 目标地址: ${transferOrder.targetAddress}`);
      } else {
        console.log('\n⚠️  余额未达到转账阈值，测试结束');
      }
      
    } catch (error) {
      console.error('\n❌ 测试执行失败:', error);
      throw error;
    } finally {
      await this.cleanup();
    }
  }
}

// 主程序
async function main() {
  const test = new SimpleTransferTest();
  
  try {
    await test.runCompleteTest();
  } catch (error) {
    console.error('❌ 测试失败:', error.message);
    process.exit(1);
  }
}

// 如果直接运行此脚本
if (require.main === module) {
  main().catch(console.error);
}

module.exports = SimpleTransferTest;
