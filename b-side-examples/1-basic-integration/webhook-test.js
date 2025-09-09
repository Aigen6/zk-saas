/**
 * Webhook推送功能测试示例
 * 展示如何配置和测试Webhook通知功能
 */
const colors = require('colors');
const { BSideClient } = require('../4-utilities/api-client');
const { ConfigManager } = require('../4-utilities/config-manager');
const { StateManager } = require('../4-utilities/state-manager');
const { Logger } = require('../4-utilities/logger');
const http = require('http');

class WebhookTestExample {
  constructor() {
    this.config = ConfigManager.load();
    this.logger = new Logger('WebhookTest');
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
    
    // Webhook测试服务器
    this.webhookServer = null;
    this.webhookPort = 8888;
    this.receivedWebhooks = [];
  }

  /**
   * 加载企业凭证
   */
  loadEnterpriseCredentials() {
    // 优先从StateManager获取最新的企业凭证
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
   * 完整的Webhook测试示例
   */
  async runExample() {
    this.logger.info('🔗 开始Webhook推送功能测试...\n');

    try {
      // 示例1: 启动Webhook接收服务器
      await this.startWebhookServer();
      
      // 示例2: 配置Webhook地址
      await this.configureWebhookExample();
      
      // 示例3: 测试Webhook连接
      await this.testWebhookExample();
      
      // 示例4: 创建订单触发Webhook
      await this.createOrderForWebhookTest();
      
      // 示例5: 等待并显示接收到的Webhook
      await this.waitForWebhooks();
      
      this.logger.success('🎉 Webhook测试完成！');

    } catch (error) {
      this.logger.error(`❌ Webhook测试失败: ${error.message}`);
      throw error;
    } finally {
      // 清理资源
      await this.stopWebhookServer();
    }
  }

  /**
   * 示例1: 启动Webhook接收服务器
   */
  async startWebhookServer() {
    this.logger.info('🚀 示例1: 启动Webhook接收服务器...');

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
              this.logger.info(`  数据: ${JSON.stringify(webhook.data, null, 2)}`);
              this.logger.info(`  请求头: ${JSON.stringify(req.headers, null, 2)}\n`);
              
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
          // 处理GET请求（健康检查）
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ 
            status: 'ok', 
            message: 'Webhook server is running',
            receivedCount: this.receivedWebhooks.length
          }));
        }
      });

      this.webhookServer.listen(this.webhookPort, (error) => {
        if (error) {
          reject(error);
        } else {
          this.logger.success(`✅ Webhook服务器启动成功: http://localhost:${this.webhookPort}`);
          this.logger.info(`💡 服务器将接收所有POST请求并显示内容\n`);
          resolve();
        }
      });
    });
  }

  /**
   * 示例2: 配置Webhook地址
   */
  async configureWebhookExample() {
    this.logger.info('⚙️ 示例2: 配置Webhook地址...');

    // 使用webhook.site生成一个测试URL
    const testWebhookUrl = 'https://webhook.site/#!/c8f5e8b4-3b2a-4d5e-9f7a-1c2d3e4f5g6h';
    
    const webhookConfig = {
      webhookUrl: testWebhookUrl,
      events: ['deposit', 'order_payment'], // 监听充值和订单支付事件
      timeout: 30000,
      retryCount: 3
    };
    
    this.logger.info('💡 请访问以下URL查看接收到的Webhook:');
    this.logger.info(`   ${testWebhookUrl}`);

    try {
      this.logger.info('Webhook配置:');
      this.logger.info(`  URL: ${webhookConfig.webhookUrl}`);
      this.logger.info(`  事件: ${webhookConfig.events.join(', ')}`);
      this.logger.info(`  超时: ${webhookConfig.timeout}ms`);
      this.logger.info(`  重试次数: ${webhookConfig.retryCount}\n`);

      const result = await this.client.configureWebhook(webhookConfig);

      if (result.success) {
        this.logger.success('✅ Webhook配置成功');
        this.logger.info(`  配置ID: ${result.data?.configId || '已保存'}`);
        this.logger.info(`  状态: ${result.data?.status || '已启用'}\n`);
        return result.data;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ Webhook配置失败: ${error.message}`);
      throw error;
    }
  }

  /**
   * 示例3: 测试Webhook连接
   */
  async testWebhookExample() {
    this.logger.info('🔍 示例3: 测试Webhook连接...');

    try {
      const result = await this.client.testWebhook();

      if (result.success) {
        this.logger.success('✅ Webhook连接测试成功');
        this.logger.info(`  响应时间: ${result.data?.responseTime || 'N/A'}ms`);
        this.logger.info(`  状态码: ${result.data?.statusCode || 200}`);
        this.logger.info(`  测试消息: ${result.data?.message || '连接正常'}\n`);
        
        // 等待一下，看看是否收到测试Webhook
        await this.sleep(2000);
        
        if (this.receivedWebhooks.length > 0) {
          this.logger.success('✅ 已收到测试Webhook通知！');
        } else {
          this.logger.warn('⚠️  暂未收到测试Webhook，可能需要等待...');
        }
        
        return result.data;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ Webhook连接测试失败: ${error.message}`);
      throw error;
    }
  }

  /**
   * 示例4: 创建订单触发Webhook
   */
  async createOrderForWebhookTest() {
    this.logger.info('📦 示例4: 创建订单触发Webhook...');

    const testUid = `webhooktest${Date.now()}`;
    
    try {
      // 先为用户生成地址
      this.logger.info('🔍 为测试用户生成地址...');
      const addressResult = await this.client.generateDepositAddress(testUid, '714');
      
      if (!addressResult.success) {
        throw new Error(`地址生成失败: ${addressResult.message}`);
      }
      
      this.logger.info(`✅ 测试用户地址: ${addressResult.data.depositAddress}`);
      
      // 创建订单
      const orderData = {
        orderId: `WEBHOOK_TEST_${Date.now()}`,
        uid: testUid,
        orderDetails: {
          title: 'Webhook测试订单',
          productName: 'Webhook测试商品',
          quantity: 1,
          price: '0.001',
          description: '用于测试Webhook推送的订单'
        },
        requestAmount: '1000000000000000', // 0.001 BNB
        tokenId: '0x01',
        supportedChains: ['714'],
        timeoutMinutes: 30
      };

      this.logger.info('创建测试订单...');
      const result = await this.client.createPaymentOrder(
        orderData.orderId,
        orderData.uid,
        orderData.orderDetails,
        orderData.requestAmount,
        orderData.tokenId,
        orderData.supportedChains,
        orderData.timeoutMinutes
      );

      if (result.success) {
        const order = result.data;
        this.logger.success('✅ 测试订单创建成功:');
        this.logger.info(`  订单号: ${order.orderId}`);
        this.logger.info(`  金额: 0.001 BNB`);
        this.logger.info(`  状态: ${order.orderStatus}`);
        this.logger.info(`  💡 订单创建可能会触发Webhook通知\n`);
        
        return order;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 创建测试订单失败: ${error.message}`);
      throw error;
    }
  }

  /**
   * 示例5: 等待并显示接收到的Webhook
   */
  async waitForWebhooks() {
    this.logger.info('⏳ 示例5: 等待Webhook通知...');
    this.logger.info('💡 等待10秒，查看是否收到更多Webhook通知...\n');

    const initialCount = this.receivedWebhooks.length;
    
    // 等待10秒
    for (let i = 10; i > 0; i--) {
      process.stdout.write(`\r⏰ 等待中... ${i}秒`);
      await this.sleep(1000);
    }
    process.stdout.write('\r');

    const finalCount = this.receivedWebhooks.length;
    const newWebhooks = finalCount - initialCount;

    this.logger.info(`\n📊 Webhook接收统计:`);
    this.logger.info(`  总接收数量: ${finalCount}`);
    this.logger.info(`  本次新增: ${newWebhooks}`);

    if (finalCount > 0) {
      this.logger.success('\n✅ Webhook推送功能正常工作！');
      this.logger.info('📝 接收到的Webhook详情:');
      
      this.receivedWebhooks.forEach((webhook, index) => {
        this.logger.info(`\n  Webhook ${index + 1}:`);
        this.logger.info(`    时间: ${webhook.timestamp}`);
        this.logger.info(`    事件: ${webhook.body.eventType}`);
        this.logger.info(`    企业ID: ${webhook.headers['x-zkpay-enterprise'] || 'N/A'}`);
      });
    } else {
      this.logger.warn('\n⚠️  未收到任何Webhook通知');
      this.logger.info('💡 可能的原因:');
      this.logger.info('  - Webhook配置未生效');
      this.logger.info('  - 事件触发条件未满足');
      this.logger.info('  - 网络连接问题');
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
async function runExample() {
  const example = new WebhookTestExample();
  
  try {
    console.log(colors.cyan('🚀 Webhook推送功能测试示例\n'));
    
    // 运行完整示例
    await example.runExample();
    
    console.log(colors.green('✨ 示例执行完成！'));
    console.log(colors.gray('💡 提示: Webhook功能已配置，系统会在相关事件发生时推送通知\n'));
    
  } catch (error) {
    console.log(colors.red(`❌ 示例执行失败: ${error.message}`));
    process.exit(1);
  }
}

// 命令行执行
if (require.main === module) {
  runExample();
}

module.exports = { WebhookTestExample };
