#!/usr/bin/env node

/**
 * 设置测试数据并启动ZKPay转账定时任务服务
 * 
 * 流程：
 * 1. 清理旧的测试数据
 * 2. 创建测试企业和配置
 * 3. 设置企业余额（超过转账阈值）
 * 4. 启动定时任务服务
 * 5. 监控转账执行过程
 */

const { Client } = require('pg');
const { spawn } = require('child_process');
const path = require('path');

class SchedulerTestSetup {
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
    this.schedulerProcess = null;
  }

  async initialize() {
    console.log('🚀 初始化定时任务测试环境...');
    
    this.dbClient = new Client(this.dbConfig);
    await this.dbClient.connect();
    console.log('✅ 数据库连接成功');
    
    console.log('🎯 测试配置:');
    console.log(`   - TokenID: ${this.testConfig.tokenId} (0xFFFF)`);
    console.log(`   - 链ID: ${this.testConfig.chainId} (BSC主网)`);
    console.log(`   - 转账阈值: ${this.formatAmount(this.testConfig.transferThreshold)} TUSDT`);
    console.log(`   - 测试金额: ${this.formatAmount(this.testConfig.testAmount)} TUSDT`);
    console.log(`   - Operator地址: ${this.operatorConfig.address}`);
  }

  async setupTestData() {
    console.log('\n📊 设置测试数据...');
    
    // 1. 清理旧数据
    await this.cleanupOldData();
    
    // 2. 创建测试企业（配置真实的operator私钥）
    const uniqueKey = `scheduler-test-${Date.now()}-${Math.random().toString(36).substr(2, 8)}`;
    const enterpriseResult = await this.dbClient.query(`
      INSERT INTO enterprises (
        id, name, "apiKey", "apiSecret", "systemPrivateKey", "systemPublicKey",
        "webhookUrl", "webhookEvents", status, "applicationStatus", 
        "createdAt", "updatedAt"
      ) 
      VALUES (
        gen_random_uuid(), 'ZKPay定时任务测试企业', $1, 'scheduler-test-secret', 
        $2, $3, 'http://localhost:8082/webhook', '{transfer}',
        'active', 'approved', NOW(), NOW()
      )
      RETURNING id, name
    `, [uniqueKey, this.operatorConfig.privateKey, this.operatorConfig.address]);
    
    this.testData.enterpriseId = enterpriseResult.rows[0].id;
    console.log(`✅ 创建测试企业: ${enterpriseResult.rows[0].name}`);
    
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
    
    console.log('✅ 创建收集配置 (目标地址: 0x6f3995e2e40ca58adcbd47A2EdAD192E43D98638)');
    
    // 4. 创建企业余额记录（超过转账阈值）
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
    
    console.log(`✅ 创建企业余额: ${this.formatAmount(this.testConfig.testAmount)} TUSDT`);
    console.log('📊 测试数据设置完成');
  }

  async cleanupOldData() {
    console.log('🧹 清理旧的测试数据...');
    
    try {
      // 清理测试相关的数据
      await this.dbClient.query(`DELETE FROM transfer_orders WHERE "enterpriseId" IN (
        SELECT id FROM enterprises WHERE name LIKE '%测试%' OR name LIKE '%test%'
      )`);
      
      await this.dbClient.query(`DELETE FROM enterprise_balances WHERE "enterpriseId" IN (
        SELECT id FROM enterprises WHERE name LIKE '%测试%' OR name LIKE '%test%'
      )`);
      
      await this.dbClient.query(`DELETE FROM auto_collection_configs WHERE "enterpriseId" IN (
        SELECT id FROM enterprises WHERE name LIKE '%测试%' OR name LIKE '%test%'
      )`);
      
      await this.dbClient.query(`DELETE FROM enterprises WHERE name LIKE '%测试%' OR name LIKE '%test%'`);
      
      console.log('✅ 旧数据清理完成');
    } catch (error) {
      console.warn('⚠️  清理旧数据时出现错误（可能没有旧数据）:', error.message);
    }
  }

  async startScheduler() {
    console.log('\n🚀 启动ZKPay转账定时任务服务...');
    
    const schedulerPath = path.join(__dirname, '../../saas/dist/transfer-scheduler-service.js');
    
    // 设置环境变量
    const env = {
      ...process.env,
      SCHEDULER_MANUAL_MODE: 'true', // 启用手动模式以便测试
      SCHEDULER_ENABLED: 'true'
    };
    
    this.schedulerProcess = spawn('node', [schedulerPath], {
      env: env,
      stdio: ['pipe', 'pipe', 'pipe']
    });
    
    // 监听输出
    this.schedulerProcess.stdout.on('data', (data) => {
      console.log(`[定时任务] ${data.toString().trim()}`);
    });
    
    this.schedulerProcess.stderr.on('data', (data) => {
      console.error(`[定时任务错误] ${data.toString().trim()}`);
    });
    
    this.schedulerProcess.on('close', (code) => {
      console.log(`[定时任务] 进程退出，代码: ${code}`);
    });
    
    // 等待服务启动
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    console.log('✅ 定时任务服务已启动');
    console.log('\n📋 可用命令:');
    console.log('   - 输入 "balance" 触发余额扫描');
    console.log('   - 输入 "transfer" 触发转账执行');
    console.log('   - 输入 "webhook" 触发Webhook重试');
    console.log('   - 输入 "status" 查看服务状态');
    console.log('   - 输入 "quit" 退出测试');
  }

  async startInteractiveMode() {
    console.log('\n🎯 进入交互模式...');
    
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', async (input) => {
      const command = input.toString().trim().toLowerCase();
      
      try {
        switch (command) {
          case 'balance':
            console.log('🔄 触发余额扫描...');
            this.schedulerProcess.stdin.write('balance\n');
            break;
            
          case 'transfer':
            console.log('🔄 触发转账执行...');
            this.schedulerProcess.stdin.write('transfer\n');
            break;
            
          case 'webhook':
            console.log('🔄 触发Webhook重试...');
            this.schedulerProcess.stdin.write('webhook\n');
            break;
            
          case 'status':
            console.log('📊 查看状态...');
            this.schedulerProcess.stdin.write('status\n');
            await this.showDatabaseStatus();
            break;
            
          case 'quit':
          case 'exit':
            console.log('👋 退出测试...');
            await this.cleanup();
            process.exit(0);
            break;
            
          default:
            if (command) {
              console.log(`未知命令: ${command}`);
              console.log('可用命令: balance, transfer, webhook, status, quit');
            }
            break;
        }
      } catch (error) {
        console.error(`执行命令失败 (${command}):`, error);
      }
    });
  }

  async showDatabaseStatus() {
    try {
      // 查询企业余额状态
      const balanceResult = await this.dbClient.query(`
        SELECT "totalBalance", "availableBalance", "lockedBalance"
        FROM enterprise_balances 
        WHERE "enterpriseId" = $1
      `, [this.testData.enterpriseId]);
      
      if (balanceResult.rows.length > 0) {
        const balance = balanceResult.rows[0];
        console.log('💰 企业余额状态:');
        console.log(`   - 总余额: ${this.formatAmount(balance.totalBalance)} TUSDT`);
        console.log(`   - 可用余额: ${this.formatAmount(balance.availableBalance)} TUSDT`);
        console.log(`   - 锁定余额: ${this.formatAmount(balance.lockedBalance)} TUSDT`);
      }
      
      // 查询转账订单状态
      const orderResult = await this.dbClient.query(`
        SELECT id, status, "transferAmount", "targetAddress", "zkpayCheckbookId", "webhookStatus"
        FROM transfer_orders 
        WHERE "enterpriseId" = $1
        ORDER BY "createdAt" DESC
        LIMIT 5
      `, [this.testData.enterpriseId]);
      
      if (orderResult.rows.length > 0) {
        console.log('📋 转账订单状态:');
        orderResult.rows.forEach(order => {
          console.log(`   - 订单 ${order.id.substring(0, 8)}: ${order.status}`);
          console.log(`     金额: ${this.formatAmount(order.transferAmount)} TUSDT`);
          console.log(`     目标: ${order.targetAddress}`);
          if (order.zkpayCheckbookId) {
            console.log(`     Checkbook: ${order.zkpayCheckbookId}`);
          }
          console.log(`     Webhook: ${order.webhookStatus}`);
        });
      } else {
        console.log('📋 暂无转账订单');
      }
    } catch (error) {
      console.error('查询数据库状态失败:', error);
    }
  }

  async cleanup() {
    console.log('🧹 清理测试环境...');
    
    // 停止定时任务进程
    if (this.schedulerProcess) {
      this.schedulerProcess.stdin.write('quit\n');
      this.schedulerProcess.kill('SIGTERM');
    }
    
    // 清理测试数据
    if (this.testData.enterpriseId) {
      try {
        await this.dbClient.query('DELETE FROM transfer_orders WHERE "enterpriseId" = $1', [this.testData.enterpriseId]);
        await this.dbClient.query('DELETE FROM enterprise_balances WHERE "enterpriseId" = $1', [this.testData.enterpriseId]);
        await this.dbClient.query('DELETE FROM auto_collection_configs WHERE "enterpriseId" = $1', [this.testData.enterpriseId]);
        await this.dbClient.query('DELETE FROM enterprises WHERE id = $1', [this.testData.enterpriseId]);
        console.log('✅ 测试数据清理完成');
      } catch (error) {
        console.error('清理测试数据失败:', error);
      }
    }
    
    // 关闭数据库连接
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
  const setup = new SchedulerTestSetup();
  
  try {
    await setup.initialize();
    await setup.setupTestData();
    await setup.startScheduler();
    await setup.startInteractiveMode();
    
    // 设置优雅关闭
    process.on('SIGINT', async () => {
      console.log('\n收到中断信号，正在清理...');
      await setup.cleanup();
      process.exit(0);
    });
    
  } catch (error) {
    console.error('❌ 测试设置失败:', error);
    await setup.cleanup();
    process.exit(1);
  }
}

if (require.main === module) {
  main().catch(console.error);
}

