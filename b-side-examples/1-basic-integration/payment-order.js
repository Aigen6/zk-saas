/**
 * 支付订单创建示例
 * 展示如何创建支付订单、处理用户付款、订单状态管理
 */
const colors = require('colors');
const { BSideClient } = require('../4-utilities/api-client');
const { ConfigManager } = require('../4-utilities/config-manager');
const { StateManager } = require('../4-utilities/state-manager');
const { Logger } = require('../4-utilities/logger');

class PaymentOrderExample {
  constructor() {
    this.config = ConfigManager.load();
    this.logger = new Logger('PaymentOrder');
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

    // 回退到环境变量或配置文件
    const apiKey = process.env.ENTERPRISE_API_KEY || this.config.enterprise?.apiKey;
    const apiSecret = process.env.ENTERPRISE_API_SECRET || this.config.enterprise?.apiSecret;
    const privateKey = process.env.ENTERPRISE_PRIVATE_KEY || this.config.enterprise?.privateKey;

    if (!apiKey || !apiSecret) {
      throw new Error('请先配置企业API凭证或运行企业注册示例');
    }

    this.client.setCredentials(apiKey, apiSecret);
    if (privateKey) {
      this.client.setPrivateKey(privateKey);
    }
  }

  /**
   * 完整的支付订单示例 - 简化版（仅BSC主网714）
   */
  async runExample() {
    this.logger.info('💳 开始支付订单创建示例（BSC主网714）...\n');

    try {
      // 示例1: 基础订单创建
      const basicOrder = await this.basicOrderExample();
      
      // 示例2: 订单状态查询
      await this.orderStatusQueryExample(basicOrder);
      
      // 示例3: 订单查询和管理
      await this.orderManagementExample();
      
      this.logger.success('🎉 支付订单示例完成！');

    } catch (error) {
      this.logger.error(`❌ 支付订单示例失败: ${error.message}`);
      throw error;
    }
  }

  /**
   * 示例1: 基础订单创建
   */
  async basicOrderExample() {
    this.logger.info('📝 示例1: 基础订单创建...');

    const orderData = {
      orderId: `ORDER_${Date.now()}`,
      uid: 'customer001', // 只包含字母和数字
      orderDetails: {
        title: '商品购买订单',
        productName: '示例商品',
        quantity: 1,
        price: '0.05',
        description: '这是一个示例商品订单'
      },
      requestAmount: '50000000000000000', // 0.05 BNB (18 decimals)
      tokenId: '0x01', // BNB
      supportedChains: ['714'], // BSC主网（SLIP44标准）
      timeoutMinutes: 30
    };

    try {
      // 首先确保用户有充值地址
      this.logger.info('🔍 检查用户充值地址...');
      const addressResult = await this.client.generateDepositAddress(
        orderData.uid,
        orderData.supportedChains[0]
      );

      if (!addressResult.success) {
        throw new Error(`用户地址生成失败: ${addressResult.message}`);
      }

      this.logger.info(`✅ 用户充值地址: ${addressResult.data.depositAddress}\n`);

      this.logger.info('订单信息:');
      this.logger.info(`  订单ID: ${orderData.orderId}`);
      this.logger.info(`  用户ID: ${orderData.uid}`);
      this.logger.info(`  商品: ${orderData.orderDetails.productName}`);
      this.logger.info(`  金额: ${orderData.orderDetails.price} BNB`);
      this.logger.info(`  超时: ${orderData.timeoutMinutes} 分钟\n`);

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
        
        this.logger.success('✅ 订单创建成功:');
        this.logger.info(`  订单号: ${order.orderId}`);
        
        // 从supportedChains中获取支付地址
        const paymentAddress = order.supportedChains && order.supportedChains.length > 0 
          ? order.supportedChains[0].walletAddress 
          : addressResult.data.depositAddress;
        
        this.logger.info(`  支付地址: ${paymentAddress}`);
        this.logger.info(`  状态: ${order.orderStatus}`);
        this.logger.info(`  创建时间: ${order.createdAt}`);
        this.logger.info(`  过期时间: ${order.expiresAt}\n`);

        // 为了后续查询，添加正确的字段
        order.orderNo = order.orderId;
        order.paymentAddress = paymentAddress;

        return order;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 基础订单创建失败: ${error.message}`);
      throw error;
    }
  }

  /**
   * 示例2: 订单状态查询
   */
  async orderStatusQueryExample(order) {
    this.logger.info('🔍 示例2: 订单状态查询...');

    if (!order || !order.orderNo) {
      this.logger.warn('⚠️  没有可查询的订单，跳过此示例\n');
      return;
    }

    const orderId = order.orderNo;
    this.logger.info(`查询订单: ${orderId}\n`);

    try {
      const result = await this.client.getOrderStatus(orderId);

      if (result.success) {
        const status = result.data;
        
        this.logger.success('✅ 订单状态查询成功:');
        this.logger.info(`  订单状态: ${status.status}`);
        this.logger.info(`  支付状态: ${status.paymentStatus || '未支付'}`);
        this.logger.info(`  已支付金额: ${status.paidAmount || '0'}`);
        this.logger.info(`  确认数: ${status.confirmations || 0}`);
        this.logger.info(`  创建时间: ${status.createdAt}`);
        this.logger.info(`  过期时间: ${status.expiresAt}\n`);
        
        return status;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 订单状态查询失败: ${error.message}`);
    }
  }

  /**
   * 示例3: 高级订单配置（已简化）
   */
  async advancedOrderExample() {
    this.logger.info('⚙️ 示例2: 高级订单配置...');

    const advancedOrderData = {
      orderId: `ADV_ORDER_${Date.now()}`,
      uid: 'vip_customer_001',
      orderDetails: {
        title: 'VIP商品订单',
        productName: '高级商品套餐',
        quantity: 2,
        price: '0.1',
        description: '包含多种高级功能的商品套餐',
        category: 'premium',
        metadata: {
          customerLevel: 'VIP',
          discountApplied: true,
          originalPrice: '0.12'
        }
      },
      requestAmount: '100000000000000000', // 0.1 BNB
      tokenId: '0x01',
      supportedChains: ['97'],
      timeoutMinutes: 60,
      // 高级配置
      advancedConfig: {
        allowPartialPayment: false,
        requireConfirmations: 3,
        autoComplete: true,
        notifyUrl: 'https://your-domain.com/payment-notify',
        returnUrl: 'https://your-domain.com/payment-success',
        cancelUrl: 'https://your-domain.com/payment-cancel'
      }
    };

    try {
      this.logger.info('高级订单信息:');
      this.logger.info(`  订单ID: ${advancedOrderData.orderId}`);
      this.logger.info(`  用户级别: ${advancedOrderData.orderDetails.metadata.customerLevel}`);
      this.logger.info(`  原价: ${advancedOrderData.orderDetails.metadata.originalPrice} BNB`);
      this.logger.info(`  折后价: ${advancedOrderData.orderDetails.price} BNB`);
      this.logger.info(`  确认数: ${advancedOrderData.advancedConfig.requireConfirmations}\n`);

      const result = await this.client.createAdvancedPaymentOrder(advancedOrderData);

      if (result.success) {
        const order = result.data;
        
        this.logger.success('✅ 高级订单创建成功:');
        this.logger.info(`  订单号: ${order.orderNo}`);
        this.logger.info(`  支付地址: ${order.paymentAddress}`);
        this.logger.info(`  QR码: ${order.qrCode || '已生成'}`);
        this.logger.info(`  深度链接: ${order.deepLink || '已生成'}\n`);

        return order;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 高级订单创建失败: ${error.message}`);
      // 如果高级接口不存在，使用基础接口
      this.logger.warn('⚠️  尝试使用基础接口创建订单...');
      
      return await this.client.createPaymentOrder(
        advancedOrderData.orderId,
        advancedOrderData.uid,
        advancedOrderData.orderDetails,
        advancedOrderData.requestAmount,
        advancedOrderData.tokenId,
        advancedOrderData.supportedChains,
        advancedOrderData.timeoutMinutes
      );
    }
  }


  /**
   * 示例3: 订单查询和管理
   */
  async orderManagementExample() {
    this.logger.info('📊 示例3: 订单查询和管理...');
    this.logger.info('💡 提示: 订单创建成功后，用户可以向支付地址转账');
    this.logger.info('💡 系统会自动监听到账并更新订单状态为已支付\n');
  }

  /**
   * 查询订单列表
   */
  async queryOrderListExample() {
    this.logger.info('📋 查询订单列表...');

    try {
      const queryParams = {
        page: 1,
        limit: 10,
        status: 'all', // all, pending, completed, failed
        startDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(), // 7天前
        endDate: new Date().toISOString()
      };

      const result = await this.client.getOrderList(queryParams);

      if (result.success) {
        const orders = result.data;
        
        this.logger.success('✅ 订单列表查询成功:');
        this.logger.info(`  总数量: ${orders.total || 0}`);
        this.logger.info(`  当前页: ${orders.page || 1}`);
        this.logger.info(`  每页数量: ${orders.limit || 10}`);
        
        if (orders.orders && orders.orders.length > 0) {
          this.logger.info('  最近订单:');
          orders.orders.slice(0, 3).forEach((order, index) => {
            this.logger.info(`    ${index + 1}. ${order.orderId} - ${order.status} - ${order.amount}`);
          });
        }
        this.logger.info('');

        return orders;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 订单列表查询失败: ${error.message}`);
    }
  }

  /**
   * 查询订单统计
   */
  async queryOrderStatisticsExample() {
    this.logger.info('📈 查询订单统计...');

    try {
      const result = await this.client.getOrderStatistics();

      if (result.success) {
        const stats = result.data;
        
        this.logger.success('✅ 订单统计查询成功:');
        this.logger.info(`  今日订单: ${stats.todayOrders || 0}`);
        this.logger.info(`  今日金额: ${stats.todayAmount || '0'} BNB`);
        this.logger.info(`  本月订单: ${stats.monthOrders || 0}`);
        this.logger.info(`  本月金额: ${stats.monthAmount || '0'} BNB`);
        this.logger.info(`  成功率: ${stats.successRate || '0'}%\n`);

        return stats;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 订单统计查询失败: ${error.message}`);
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
  const example = new PaymentOrderExample();
  
  try {
    console.log(colors.cyan('🚀 支付订单创建集成示例\n'));
    
    // 运行完整示例
    await example.runExample();
    
    console.log(colors.green('✨ 示例执行完成！'));
    console.log(colors.gray('💡 提示: 您可以使用生成的支付地址进行测试转账\n'));
    
  } catch (error) {
    console.log(colors.red(`❌ 示例执行失败: ${error.message}`));
    process.exit(1);
  }
}

// 命令行执行
if (require.main === module) {
  runExample();
}

module.exports = { PaymentOrderExample };
