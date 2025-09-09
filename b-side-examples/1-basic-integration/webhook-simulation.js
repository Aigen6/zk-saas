/**
 * Webhook推送模拟测试
 * 模拟不同事件触发的Webhook通知，展示各种推送数据格式
 */
const colors = require('colors');
const { BSideClient } = require('../4-utilities/api-client');
const { ConfigManager } = require('../4-utilities/config-manager');
const { StateManager } = require('../4-utilities/state-manager');
const { Logger } = require('../4-utilities/logger');
const http = require('http');

class WebhookSimulation {
  constructor() {
    this.config = ConfigManager.load();
    this.logger = new Logger('WebhookSim');
    this.stateManager = new StateManager();
    
    // 为BSideClient准备正确的配置格式
    const clientConfig = {
      apiUrl: this.config.get('api.baseUrl'),
      timeout: this.config.get('api.timeout'),
      retryCount: this.config.get('api.retryCount'),
      retryDelay: this.config.get('api.retryDelay')
    };
    
    this.client = new BSideClient(clientConfig);
    
    // 加载企业凭证
    this.loadEnterpriseCredentials();
    
    // Webhook接收服务器
    this.webhookServer = null;
    this.webhookPort = 9999;
    this.receivedWebhooks = [];
  }

  /**
   * 加载企业凭证
   */
  loadEnterpriseCredentials() {
    const bestCredentials = this.stateManager.getBestCredentials();
    
    if (bestCredentials) {
      this.logger.info('🔑 使用最新注册的企业凭证');
      this.client.setCredentials(bestCredentials.apiKey, bestCredentials.apiSecret);
      if (bestCredentials.privateKey) {
        this.client.setPrivateKey(bestCredentials.privateKey);
      }
      return;
    }

    throw new Error('请先运行企业注册示例或配置企业API凭证');
  }

  /**
   * 运行Webhook模拟测试
   */
  async runSimulation() {
    this.logger.info('🎭 开始Webhook推送模拟测试...\n');

    try {
      // 启动本地Webhook接收服务器
      await this.startWebhookServer();
      
      // 配置Webhook到本地服务器（用于演示）
      await this.configureLocalWebhook();
      
      // 模拟1: 充值事件Webhook
      await this.simulateDepositWebhook();
      
      // 模拟2: 订单支付事件Webhook
      await this.simulateOrderPaymentWebhook();
      
      // 模拟3: 提现事件Webhook
      await this.simulateWithdrawalWebhook();
      
      // 模拟4: 归集事件Webhook
      await this.simulateCollectionWebhook();
      
      // 显示接收到的所有Webhook
      await this.displayReceivedWebhooks();
      
      this.logger.success('🎉 Webhook模拟测试完成！');

    } catch (error) {
      this.logger.error(`❌ 模拟测试失败: ${error.message}`);
      throw error;
    } finally {
      // 清理资源
      await this.stopWebhookServer();
    }
  }

  /**
   * 启动本地Webhook接收服务器
   */
  async startWebhookServer() {
    this.logger.info('🚀 启动本地Webhook接收服务器...');

    return new Promise((resolve, reject) => {
      this.webhookServer = http.createServer((req, res) => {
        if (req.method === 'POST') {
          let body = '';
          
          req.on('data', chunk => {
            body += chunk.toString();
          });
          
          req.on('end', () => {
            try {
              const webhook = JSON.parse(body);
              const timestamp = new Date().toISOString();
              
              this.logger.success('📨 收到Webhook通知:');
              this.logger.info(`  事件类型: ${webhook.eventType}`);
              this.logger.info(`  时间戳: ${webhook.timestamp}`);
              this.logger.info(`  企业ID: ${req.headers['x-zkpay-enterprise'] || 'N/A'}`);
              
              // 保存接收到的Webhook
              this.receivedWebhooks.push({
                timestamp,
                headers: req.headers,
                body: webhook
              });
              
              // 返回成功响应
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ success: true, message: 'Webhook received' }));
              
            } catch (error) {
              this.logger.error(`❌ 解析Webhook数据失败: ${error.message}`);
              res.writeHead(400, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ success: false, message: 'Invalid JSON' }));
            }
          });
        } else {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ status: 'ok', message: 'Webhook server running' }));
        }
      });

      this.webhookServer.listen(this.webhookPort, (error) => {
        if (error) {
          reject(error);
        } else {
          this.logger.success(`✅ 本地服务器启动: http://localhost:${this.webhookPort}`);
          resolve();
        }
      });
    });
  }

  /**
   * 配置本地Webhook（仅用于演示，实际生产环境需要公网地址）
   */
  async configureLocalWebhook() {
    this.logger.info('⚙️ 配置Webhook到本地服务器（演示用）...');
    
    // 注意：实际生产环境需要使用公网HTTPS地址
    // 这里我们先用httpbin.org作为示例，然后手动模拟推送
    const webhookConfig = {
      webhookUrl: 'https://httpbin.org/post',
      events: ['deposit', 'order_payment'],
      timeout: 30000,
      retryCount: 3
    };

    try {
      const result = await this.client.configureWebhook(webhookConfig);
      if (result.success) {
        this.logger.success('✅ Webhook配置成功（使用httpbin.org作为示例）');
        this.logger.info('💡 接下来将手动模拟各种Webhook推送\n');
      }
    } catch (error) {
      this.logger.warn(`⚠️ Webhook配置失败，继续模拟: ${error.message}\n`);
    }
  }

  /**
   * 模拟1: 充值事件Webhook
   */
  async simulateDepositWebhook() {
    this.logger.info('💰 模拟1: 充值事件Webhook推送...');

    const depositWebhook = {
      eventType: 'deposit',
      timestamp: new Date().toISOString(),
      data: {
        // 用户和交易信息
        uid: 'customer001',
        walletAddress: '0x750F33ebF80c494e448EFbA75Fb9c6ABe0CdF74b',
        
        // 充值信息
        amount: '50000000000000000', // 0.05 BNB (wei)
        formattedAmount: '0.05',
        tokenId: '0x01',
        tokenSymbol: 'BNB',
        chainId: '714',
        chainName: 'BSC主网',
        
        // 交易信息
        txHash: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
        blockHeight: 41234567,
        confirmations: 12,
        fromAddress: '0x9876543210987654321098765432109876543210',
        
        // 状态信息
        status: 'confirmed',
        confirmedAt: new Date().toISOString(),
        
        // 业务信息
        depositId: 'dep_' + Date.now(),
        addressId: '7bb667e5'
      }
    };

    await this.sendMockWebhook(depositWebhook);
    this.logger.success('✅ 充值事件Webhook模拟完成\n');
  }

  /**
   * 模拟2: 订单支付事件Webhook
   */
  async simulateOrderPaymentWebhook() {
    this.logger.info('📦 模拟2: 订单支付事件Webhook推送...');

    const orderPaymentWebhook = {
      eventType: 'order_payment',
      timestamp: new Date().toISOString(),
      data: {
        // 订单信息
        orderId: 'ORDER_1757155179147',
        uid: 'customer001',
        orderStatus: 'paid',
        
        // 订单详情
        orderDetails: {
          title: '商品购买订单',
          productName: '示例商品',
          quantity: 1,
          price: '0.05'
        },
        
        // 支付信息
        requestAmount: '50000000000000000',
        paidAmount: '50000000000000000',
        formattedPaidAmount: '0.05',
        tokenId: '0x01',
        tokenSymbol: 'BNB',
        chainId: '714',
        chainName: 'BSC主网',
        
        // 交易信息
        paymentTxHash: '0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
        paymentAddress: '0x750F33ebF80c494e448EFbA75Fb9c6ABe0CdF74b',
        blockHeight: 41234568,
        confirmations: 12,
        
        // 时间信息
        createdAt: '2025-09-06T10:39:39.176Z',
        paidAt: new Date().toISOString(),
        expiresAt: '2025-09-06T11:09:39.176Z'
      }
    };

    await this.sendMockWebhook(orderPaymentWebhook);
    this.logger.success('✅ 订单支付事件Webhook模拟完成\n');
  }

  /**
   * 模拟3: 提现事件Webhook
   */
  async simulateWithdrawalWebhook() {
    this.logger.info('💸 模拟3: 提现事件Webhook推送...');

    const withdrawalWebhook = {
      eventType: 'withdrawal',
      timestamp: new Date().toISOString(),
      data: {
        // 提现信息
        withdrawalId: 'wd_' + Date.now(),
        uid: 'customer001',
        status: 'completed',
        
        // 金额信息
        amount: '30000000000000000', // 0.03 BNB
        formattedAmount: '0.03',
        tokenId: '0x01',
        tokenSymbol: 'BNB',
        chainId: '714',
        chainName: 'BSC主网',
        
        // 地址信息
        fromAddress: '0x750F33ebF80c494e448EFbA75Fb9c6ABe0CdF74b',
        toAddress: '0x1111222233334444555566667777888899990000',
        
        // 交易信息
        txHash: '0xfedcba0987654321fedcba0987654321fedcba0987654321fedcba0987654321',
        blockHeight: 41234569,
        confirmations: 12,
        gasUsed: '21000',
        gasFee: '2100000000000000', // 0.0021 BNB
        
        // 时间信息
        requestedAt: new Date(Date.now() - 300000).toISOString(), // 5分钟前
        processedAt: new Date().toISOString(),
        
        // 业务信息
        remark: '用户提现申请'
      }
    };

    await this.sendMockWebhook(withdrawalWebhook);
    this.logger.success('✅ 提现事件Webhook模拟完成\n');
  }

  /**
   * 模拟4: 归集事件Webhook
   */
  async simulateCollectionWebhook() {
    this.logger.info('📦 模拟4: 归集事件Webhook推送...');

    const collectionWebhook = {
      eventType: 'collection',
      timestamp: new Date().toISOString(),
      data: {
        // 基础字段（按文档要求）
        uid: 'customer001',
        type: 'collection',
        amount: '15000000000000000000', // 15 USDT
        tokenId: '0x01',
        uuid: '0xghi789jkl012mno345pqr678stu901vwx234yzab567cdef890abc123def456',
        chainId: '714',
        timestamp: Date.now(),
        
        // 归集详细信息
        collectionInfo: {
          fromAddress: '0x750F33ebF80c494e448EFbA75Fb9c6ABe0CdF74b', // 用户专属钱包地址
          toAddress: '0x2222333344445555666677778888999900001111',   // 收款池地址
          triggerReason: 'amount_threshold', // 触发原因：金额阈值
          strategyId: 'strategy_001',
          blockHeight: 41234570,
          confirmations: 12,
          batchId: 'batch_20250906_001',
          
          // 归集策略信息
          amountThreshold: '10000000000000000000', // 10 USDT 阈值
          actualAmount: '15000000000000000000',    // 实际归集金额
          
          // 交易信息
          txHash: '0x9876543210fedcba9876543210fedcba9876543210fedcba9876543210fedcba',
          gasUsed: '65000',
          gasFee: '6500000000000000', // 0.0065 BNB
          
          // 时间信息
          triggeredAt: new Date(Date.now() - 120000).toISOString(), // 2分钟前触发
          executedAt: new Date().toISOString()
        },
        
        // 格式化显示信息
        formattedAmount: '15.0',
        tokenSymbol: 'USDT',
        chainName: 'BSC主网'
      }
    };

    await this.sendMockWebhook(collectionWebhook);
    this.logger.success('✅ 归集事件Webhook模拟完成\n');
  }


  /**
   * 发送模拟Webhook到本地服务器
   */
  async sendMockWebhook(webhookData) {
    try {
      const response = await fetch(`http://localhost:${this.webhookPort}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-ZKPay-Event': webhookData.eventType,
          'X-ZKPay-Timestamp': webhookData.timestamp,
          'X-ZKPay-Enterprise': '095d83be-179c-4be6-ac92-7030f6ed36f0'
        },
        body: JSON.stringify(webhookData)
      });

      if (response.ok) {
        this.logger.info(`  ✅ ${webhookData.eventType} Webhook推送成功`);
      } else {
        this.logger.warn(`  ⚠️ ${webhookData.eventType} Webhook推送失败: ${response.status}`);
      }
    } catch (error) {
      // 使用http模块直接发送
      const http = require('http');
      const postData = JSON.stringify(webhookData);
      
      const options = {
        hostname: 'localhost',
        port: this.webhookPort,
        path: '/',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData),
          'X-ZKPay-Event': webhookData.eventType,
          'X-ZKPay-Timestamp': webhookData.timestamp,
          'X-ZKPay-Enterprise': '095d83be-179c-4be6-ac92-7030f6ed36f0'
        }
      };

      return new Promise((resolve) => {
        const req = http.request(options, (res) => {
          this.logger.info(`  ✅ ${webhookData.eventType} Webhook推送成功 (${res.statusCode})`);
          resolve();
        });

        req.on('error', (err) => {
          this.logger.warn(`  ⚠️ ${webhookData.eventType} Webhook推送失败: ${err.message}`);
          resolve();
        });

        req.write(postData);
        req.end();
      });
    }
  }

  /**
   * 显示接收到的所有Webhook
   */
  async displayReceivedWebhooks() {
    this.logger.info('📊 Webhook接收统计报告:');
    this.logger.info(`  总接收数量: ${this.receivedWebhooks.length}`);
    
    if (this.receivedWebhooks.length > 0) {
      this.logger.info('\n📝 接收到的Webhook详情:');
      
      this.receivedWebhooks.forEach((webhook, index) => {
        this.logger.info(`\n  === Webhook ${index + 1} ===`);
        this.logger.info(`  事件类型: ${webhook.body.eventType}`);
        this.logger.info(`  接收时间: ${webhook.timestamp}`);
        this.logger.info(`  企业ID: ${webhook.headers['x-zkpay-enterprise'] || 'N/A'}`);
        
        // 显示关键数据
        const data = webhook.body.data;
        switch (webhook.body.eventType) {
          case 'deposit':
            this.logger.info(`  充值金额: ${data.formattedAmount} ${data.tokenSymbol}`);
            this.logger.info(`  用户ID: ${data.uid}`);
            this.logger.info(`  交易哈希: ${data.txHash}`);
            break;
          case 'order_payment':
            this.logger.info(`  订单ID: ${data.orderId}`);
            this.logger.info(`  支付金额: ${data.formattedPaidAmount} ${data.tokenSymbol}`);
            this.logger.info(`  商品名称: ${data.orderDetails.productName}`);
            break;
          case 'withdrawal':
            this.logger.info(`  提现金额: ${data.formattedAmount} ${data.tokenSymbol}`);
            this.logger.info(`  目标地址: ${data.toAddress}`);
            this.logger.info(`  状态: ${data.status}`);
            break;
          case 'collection':
            this.logger.info(`  归集金额: ${data.formattedAmount} ${data.tokenSymbol}`);
            this.logger.info(`  触发原因: ${data.collectionInfo.triggerReason}`);
            this.logger.info(`  从地址: ${data.collectionInfo.fromAddress}`);
            this.logger.info(`  到地址: ${data.collectionInfo.toAddress}`);
            this.logger.info(`  交易哈希: ${data.collectionInfo.txHash}`);
            break;
          default:
            this.logger.info(`  未知事件类型: ${webhook.eventType}`);
            break;
        }
      });
    } else {
      this.logger.warn('⚠️ 未接收到任何Webhook通知');
    }
  }

  /**
   * 停止Webhook服务器
   */
  async stopWebhookServer() {
    if (this.webhookServer) {
      this.logger.info('\n🛑 关闭Webhook服务器...');
      this.webhookServer.close();
      this.webhookServer = null;
      this.logger.info('✅ Webhook服务器已关闭');
    }
  }

  /**
   * 工具方法: 等待
   */
  async sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// 使用示例
async function runSimulation() {
  const simulation = new WebhookSimulation();
  
  try {
    console.log(colors.cyan('🎭 Webhook推送模拟测试\n'));
    
    // 运行模拟测试
    await simulation.runSimulation();
    
    console.log(colors.green('✨ 模拟测试完成！'));
    console.log(colors.gray('💡 以上展示了系统在不同事件下推送的Webhook数据格式\n'));
    
  } catch (error) {
    console.log(colors.red(`❌ 模拟测试失败: ${error.message}`));
    process.exit(1);
  }
}

// 命令行执行
if (require.main === module) {
  runSimulation();
}

module.exports = { WebhookSimulation };
