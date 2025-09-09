/**
 * 提现申请示例
 * 展示如何创建提现申请、监控提现状态、处理提现结果
 */
const colors = require('colors');
const { BSideClient } = require('../4-utilities/api-client');
const { ConfigManager } = require('../4-utilities/config-manager');
const { Logger } = require('../4-utilities/logger');
const { StateManager } = require('../4-utilities/state-manager');

class WithdrawalRequestExample {
  constructor() {
    this.config = ConfigManager.load();
    this.logger = new Logger('WithdrawalRequest');
    this.stateManager = new StateManager();
    
    // 为BSideClient准备正确的配置格式
    const clientConfig = {
      apiUrl: this.config.get('api.baseUrl'),
      timeout: this.config.get('api.timeout'),
      retryCount: this.config.get('api.retryCount'),
      retryDelay: this.config.get('api.retryDelay')
    };
    
    this.client = new BSideClient(clientConfig);
    
    // 从状态管理器或环境变量加载企业凭证
    this.loadEnterpriseCredentials();
  }

  /**
   * 加载企业凭证
   */
  loadEnterpriseCredentials() {
    // 优先使用状态管理器中的凭证
    const credentials = this.stateManager.getBestCredentials();
    
    if (!credentials) {
      throw new Error('请先运行企业注册示例或配置企业API凭证');
    }

    this.logger.info('🔑 使用最新注册的企业凭证');
    this.client.setCredentials(credentials.apiKey, credentials.apiSecret);
    
    if (credentials.privateKey) {
      this.client.setPrivateKey(credentials.privateKey);
    }
  }

  /**
   * 完整的提现申请示例
   */
  async runExample() {
    this.logger.info('💸 开始提现申请示例...\n');

    try {
      // 示例1: 基础提现申请
      const basicWithdrawal = await this.basicWithdrawalExample();
      
      // 批量提现功能已移除，避免重复调用和签名问题
      
      this.logger.success('🎉 提现申请示例完成！');
      this.logger.info('💡 提示: 只测试了核心功能，高级功能接口未实现');

    } catch (error) {
      this.logger.error(`❌ 提现申请示例失败: ${error.message}`);
      throw error;
    }
  }

  /**
   * 示例1: 基础提现申请
   */
  async basicWithdrawalExample() {
    this.logger.info('📝 示例1: 基础提现申请...');

    const withdrawalData = {
      uid: 'withdrawaluser001', // 修复：只包含字母和数字
      targetAddress: '0x742d35Cc6634C0532925a3b8D000000000000001', // 修复：使用有效的地址格式
      amount: '50000000000000000', // 0.05 BNB (18 decimals)
      tokenId: '0x01', // BNB
      chainId: '97', // BSC测试网
      orderId: 'ORDER' + Date.now() // 添加：订单号参数
    };

    try {
      this.logger.info('提现信息:');
      this.logger.info(`  用户ID: ${withdrawalData.uid}`);
      this.logger.info(`  目标地址: ${withdrawalData.targetAddress}`);
      this.logger.info(`  提现金额: 0.05 BNB`);
      this.logger.info(`  链ID: ${withdrawalData.chainId}\n`);

      const result = await this.client.createWithdrawalRequest(
        withdrawalData.uid,
        withdrawalData.targetAddress,
        withdrawalData.amount,
        withdrawalData.tokenId,
        withdrawalData.chainId,
        withdrawalData.orderId
      );

      if (result.success) {
        const withdrawal = result.data;
        
        this.logger.success('✅ 提现申请创建成功:');
        this.logger.info(`  提现ID: ${withdrawal.withdrawalId}`);
        this.logger.info(`  订单号: ${withdrawal.orderNo}`);
        this.logger.info(`  申请金额: ${withdrawal.requestAmount}`);
        this.logger.info(`  手续费: ${withdrawal.fee || '0'}`);
        this.logger.info(`  实际到账: ${withdrawal.actualAmount}`);
        this.logger.info(`  状态: ${withdrawal.status}`);
        this.logger.info(`  创建时间: ${withdrawal.createdAt}\n`);

        return withdrawal;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 基础提现申请失败: ${error.message}`);
      throw error;
    }
  }




  /**
   * 获取状态文本
   */
  getStatusText(status) {
    const statusMap = {
      0: '待处理',
      1: '处理中',
      2: '已完成',
      3: '已失败',
      'pending': '待处理',
      'processing': '处理中',
      'completed': '已完成',
      'failed': '已失败'
    };
    
    return statusMap[status] || `未知状态(${status})`;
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
  const example = new WithdrawalRequestExample();
  
  try {
    console.log(colors.cyan('🚀 提现申请集成示例\n'));
    
    // 运行完整示例
    await example.runExample();
    
    console.log(colors.green('✨ 示例执行完成！'));
    console.log(colors.gray('💡 提示: 提现申请已创建，请等待系统处理\n'));
    
  } catch (error) {
    console.log(colors.red(`❌ 示例执行失败: ${error.message}`));
    process.exit(1);
  }
}

// 命令行执行
if (require.main === module) {
  runExample();
}

module.exports = { WithdrawalRequestExample };
