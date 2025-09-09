/**
 * 查询操作示例
 * 展示如何查询各种业务数据，包括订单、提现、地址、统计等
 */
const colors = require('colors');
const { BSideClient } = require('../4-utilities/api-client');
const { ConfigManager } = require('../4-utilities/config-manager');
const { Logger } = require('../4-utilities/logger');
const { StateManager } = require('../4-utilities/state-manager');

class QueryOperationsExample {
  constructor() {
    this.config = ConfigManager.load();
    this.logger = new Logger('QueryOperations');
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
   * 完整的查询操作示例
   */
  async runExample() {
    this.logger.info('🔍 开始查询操作示例...\n');

    try {
      // 示例1: 企业信息查询
      await this.enterpriseInfoExample();
      
      // 示例2: 业务数据查询
      await this.businessDataExample();
      
      // 示例3: 统计数据查询
      await this.statisticsDataExample();
      
      // 示例4: 实时状态查询
      await this.realTimeStatusExample();
      
      // 示例5: 高级查询功能
      await this.advancedQueryExample();
      
      this.logger.success('🎉 查询操作示例完成！');

    } catch (error) {
      this.logger.error(`❌ 查询操作示例失败: ${error.message}`);
      throw error;
    }
  }

  /**
   * 示例1: 企业信息查询
   */
  async enterpriseInfoExample() {
    this.logger.info('🏢 示例1: 企业信息查询...');

    try {
      // 查询企业基本信息
      await this.queryEnterpriseBasicInfo();
      
      // 查询企业配置信息
      await this.queryEnterpriseConfig();
      
      // 查询企业状态
      await this.queryEnterpriseStatus();

    } catch (error) {
      this.logger.error(`❌ 企业信息查询失败: ${error.message}`);
    }
  }

  /**
   * 查询企业基本信息
   */
  async queryEnterpriseBasicInfo() {
    this.logger.info('📋 查询企业基本信息...');

    try {
      const result = await this.client.getEnterpriseInfo();

      if (result.success) {
        const info = result.data;
        
        this.logger.success('✅ 企业基本信息查询成功:');
        this.logger.info(`  企业名称: ${info.name}`);
        this.logger.info(`  企业ID: ${info.enterpriseId}`);
        this.logger.info(`  联系邮箱: ${info.contactEmail}`);
        this.logger.info(`  联系电话: ${info.contactPhone}`);
        this.logger.info(`  业务类型: ${info.businessType}`);
        this.logger.info(`  注册时间: ${info.createdAt}`);
        this.logger.info(`  状态: ${info.status}\n`);

        return info;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 企业基本信息查询失败: ${error.message}`);
    }
  }

  /**
   * 查询企业配置信息
   */
  async queryEnterpriseConfig() {
    this.logger.info('⚙️ 查询企业配置信息...');

    try {
      const result = await this.client.getEnterpriseConfig();

      if (result.success) {
        const config = result.data;
        
        this.logger.success('✅ 企业配置信息查询成功:');
        this.logger.info(`  支持链数: ${config.supportedChains?.length || 0}`);
        this.logger.info(`  Webhook URL: ${config.webhookUrl || '未配置'}`);
        this.logger.info(`  公钥状态: ${config.publicKeyStatus || '未配置'}`);
        this.logger.info(`  自动归集: ${config.autoCollectionEnabled ? '已启用' : '未启用'}`);
        this.logger.info(`  API调用限制: ${config.apiRateLimit || '无限制'}\n`);

        return config;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 企业配置信息查询失败: ${error.message}`);
    }
  }

  /**
   * 查询企业状态
   */
  async queryEnterpriseStatus() {
    this.logger.info('📊 查询企业状态...');

    try {
      const result = await this.client.getEnterpriseStatus();

      if (result.success) {
        const status = result.data;
        
        this.logger.success('✅ 企业状态查询成功:');
        this.logger.info(`  运行状态: ${status.operationalStatus}`);
        this.logger.info(`  服务状态: ${status.serviceStatus}`);
        this.logger.info(`  合约部署: ${status.contractsDeployed ? '已部署' : '未部署'}`);
        this.logger.info(`  最后活跃: ${status.lastActiveTime}`);
        this.logger.info(`  API调用次数: ${status.apiCallCount || 0}\n`);

        return status;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 企业状态查询失败: ${error.message}`);
    }
  }

  /**
   * 示例2: 业务数据查询
   */
  async businessDataExample() {
    this.logger.info('💼 示例2: 业务数据查询...');

    try {
      // 查询充值记录
      await this.queryDepositRecords();
      
      // 查询提现记录
      await this.queryWithdrawalRecords();
      
      // 查询订单记录
      await this.queryOrderRecords();
      
      // 查询归集记录
      await this.queryCollectionRecords();

    } catch (error) {
      this.logger.error(`❌ 业务数据查询失败: ${error.message}`);
    }
  }

  /**
   * 查询充值记录
   */
  async queryDepositRecords() {
    this.logger.info('💰 查询充值记录...');

    try {
      const queryParams = {
        page: 1,
        limit: 5,
        startDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
        endDate: new Date().toISOString(),
        status: 'all'
      };

      const result = await this.client.getDepositRecords(queryParams);

      if (result.success) {
        const records = result.data;
        
        this.logger.success('✅ 充值记录查询成功:');
        this.logger.info(`  总记录数: ${records.total || 0}`);
        this.logger.info(`  当前页: ${records.page || 1}/${Math.ceil((records.total || 0) / (records.limit || 5))}`);
        
        if (records.deposits && records.deposits.length > 0) {
          this.logger.info('  最近充值:');
          records.deposits.forEach((deposit, index) => {
            this.logger.info(`    ${index + 1}. ${deposit.txHash?.substring(0, 10)}... - ${deposit.amount} ${deposit.tokenSymbol} - ${deposit.status}`);
          });
        } else {
          this.logger.info('  暂无充值记录');
        }
        this.logger.info('');

        return records;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 充值记录查询失败: ${error.message}`);
    }
  }

  /**
   * 查询提现记录
   */
  async queryWithdrawalRecords() {
    this.logger.info('💸 查询提现记录...');

    try {
      const queryParams = {
        page: 1,
        limit: 5,
        status: 'all'
      };

      const result = await this.client.getWithdrawalRecords(queryParams);

      if (result.success) {
        const records = result.data;
        
        this.logger.success('✅ 提现记录查询成功:');
        this.logger.info(`  总记录数: ${records.total || 0}`);
        this.logger.info(`  当前页: ${records.page || 1}/${Math.ceil((records.total || 0) / (records.limit || 5))}`);
        
        if (records.withdrawals && records.withdrawals.length > 0) {
          this.logger.info('  最近提现:');
          records.withdrawals.forEach((withdrawal, index) => {
            this.logger.info(`    ${index + 1}. ${withdrawal.orderNo} - ${withdrawal.amount} ${withdrawal.tokenSymbol} - ${this.getStatusText(withdrawal.status)}`);
          });
        } else {
          this.logger.info('  暂无提现记录');
        }
        this.logger.info('');

        return records;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 提现记录查询失败: ${error.message}`);
    }
  }

  /**
   * 查询订单记录
   */
  async queryOrderRecords() {
    this.logger.info('📋 查询订单记录...');

    try {
      const queryParams = {
        page: 1,
        limit: 5,
        status: 'all'
      };

      const result = await this.client.getOrderRecords(queryParams);

      if (result.success) {
        const records = result.data;
        
        this.logger.success('✅ 订单记录查询成功:');
        this.logger.info(`  总记录数: ${records.total || 0}`);
        this.logger.info(`  当前页: ${records.page || 1}/${Math.ceil((records.total || 0) / (records.limit || 5))}`);
        
        if (records.orders && records.orders.length > 0) {
          this.logger.info('  最近订单:');
          records.orders.forEach((order, index) => {
            this.logger.info(`    ${index + 1}. ${order.orderId} - ${order.amount} ${order.tokenSymbol} - ${order.status}`);
          });
        } else {
          this.logger.info('  暂无订单记录');
        }
        this.logger.info('');

        return records;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 订单记录查询失败: ${error.message}`);
    }
  }

  /**
   * 查询归集记录
   */
  async queryCollectionRecords() {
    this.logger.info('🔄 查询归集记录...');

    try {
      const result = await this.client.getCollectionRecords();

      if (result.success) {
        const records = result.data;
        
        this.logger.success('✅ 归集记录查询成功:');
        this.logger.info(`  总记录数: ${records.total || 0}`);
        
        if (records.collections && records.collections.length > 0) {
          this.logger.info('  最近归集:');
          records.collections.slice(0, 5).forEach((collection, index) => {
            this.logger.info(`    ${index + 1}. ${collection.txHash?.substring(0, 10)}... - ${collection.amount} ${collection.tokenSymbol} - ${collection.status}`);
          });
        } else {
          this.logger.info('  暂无归集记录');
        }
        this.logger.info('');

        return records;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 归集记录查询失败: ${error.message}`);
    }
  }

  /**
   * 示例3: 统计数据查询
   */
  async statisticsDataExample() {
    this.logger.info('📊 示例3: 统计数据查询...');

    try {
      // 查询业务统计
      await this.queryBusinessStatistics();
      
      // 查询财务统计
      await this.queryFinancialStatistics();
      
      // 查询用户统计
      await this.queryUserStatistics();

    } catch (error) {
      this.logger.error(`❌ 统计数据查询失败: ${error.message}`);
    }
  }

  /**
   * 查询业务统计
   */
  async queryBusinessStatistics() {
    this.logger.info('📈 查询业务统计...');

    try {
      const result = await this.client.getBusinessStatistics();

      if (result.success) {
        const stats = result.data;
        
        this.logger.success('✅ 业务统计查询成功:');
        this.logger.info(`  今日订单: ${stats.todayOrders || 0} 笔`);
        this.logger.info(`  今日充值: ${stats.todayDeposits || 0} 笔`);
        this.logger.info(`  今日提现: ${stats.todayWithdrawals || 0} 笔`);
        this.logger.info(`  本月订单: ${stats.monthOrders || 0} 笔`);
        this.logger.info(`  订单成功率: ${stats.orderSuccessRate || '0'}%`);
        this.logger.info(`  提现成功率: ${stats.withdrawalSuccessRate || '0'}%\n`);

        return stats;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 业务统计查询失败: ${error.message}`);
    }
  }

  /**
   * 查询财务统计
   */
  async queryFinancialStatistics() {
    this.logger.info('💰 查询财务统计...');

    try {
      const result = await this.client.getFinancialStatistics();

      if (result.success) {
        const stats = result.data;
        
        this.logger.success('✅ 财务统计查询成功:');
        this.logger.info(`  今日收入: ${stats.todayRevenue || '0'} BNB`);
        this.logger.info(`  今日支出: ${stats.todayExpense || '0'} BNB`);
        this.logger.info(`  本月收入: ${stats.monthRevenue || '0'} BNB`);
        this.logger.info(`  本月支出: ${stats.monthExpense || '0'} BNB`);
        this.logger.info(`  总手续费: ${stats.totalFees || '0'} BNB`);
        this.logger.info(`  账户余额: ${stats.accountBalance || '0'} BNB\n`);

        return stats;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 财务统计查询失败: ${error.message}`);
    }
  }

  /**
   * 查询用户统计
   */
  async queryUserStatistics() {
    this.logger.info('👥 查询用户统计...');

    try {
      const result = await this.client.getUserStatistics();

      if (result.success) {
        const stats = result.data;
        
        this.logger.success('✅ 用户统计查询成功:');
        this.logger.info(`  总用户数: ${stats.totalUsers || 0}`);
        this.logger.info(`  活跃用户: ${stats.activeUsers || 0}`);
        this.logger.info(`  今日新增: ${stats.todayNewUsers || 0}`);
        this.logger.info(`  本月新增: ${stats.monthNewUsers || 0}`);
        this.logger.info(`  用户留存率: ${stats.userRetentionRate || '0'}%\n`);

        return stats;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 用户统计查询失败: ${error.message}`);
    }
  }

  /**
   * 示例4: 实时状态查询
   */
  async realTimeStatusExample() {
    this.logger.info('⚡ 示例4: 实时状态查询...');

    try {
      // 查询系统状态
      await this.querySystemStatus();
      
      // 查询地址池状态
      await this.queryAddressPoolStatus();
      
      // 查询区块链状态
      await this.queryBlockchainStatus();

    } catch (error) {
      this.logger.error(`❌ 实时状态查询失败: ${error.message}`);
    }
  }

  /**
   * 查询系统状态
   */
  async querySystemStatus() {
    this.logger.info('🖥️ 查询系统状态...');

    try {
      const result = await this.client.getSystemStatus();

      if (result.success) {
        const status = result.data;
        
        this.logger.success('✅ 系统状态查询成功:');
        this.logger.info(`  系统状态: ${status.systemStatus}`);
        this.logger.info(`  API状态: ${status.apiStatus}`);
        this.logger.info(`  数据库状态: ${status.databaseStatus}`);
        this.logger.info(`  区块链连接: ${status.blockchainStatus}`);
        this.logger.info(`  服务版本: ${status.version}`);
        this.logger.info(`  运行时间: ${status.uptime}\n`);

        return status;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 系统状态查询失败: ${error.message}`);
    }
  }

  /**
   * 查询地址池状态
   */
  async queryAddressPoolStatus() {
    this.logger.info('📍 查询地址池状态...');

    try {
      const chainId = '97'; // BSC测试网
      const result = await this.client.getAddressPools(chainId);

      if (result.success) {
        const pools = result.data;
        
        this.logger.success('✅ 地址池状态查询成功:');
        this.logger.info(`  链ID: ${chainId}`);
        this.logger.info(`  总地址数: ${pools.totalAddresses || 0}`);
        this.logger.info(`  已分配: ${pools.assignedAddresses || 0}`);
        this.logger.info(`  可用地址: ${pools.availableAddresses || 0}`);
        this.logger.info(`  活跃地址: ${pools.activeAddresses || 0}\n`);

        return pools;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 地址池状态查询失败: ${error.message}`);
    }
  }

  /**
   * 查询区块链状态
   */
  async queryBlockchainStatus() {
    this.logger.info('⛓️ 查询区块链状态...');

    try {
      const result = await this.client.getBlockchainStatus();

      if (result.success) {
        const status = result.data;
        
        this.logger.success('✅ 区块链状态查询成功:');
        this.logger.info(`  网络: ${status.network}`);
        this.logger.info(`  链ID: ${status.chainId}`);
        this.logger.info(`  当前区块: ${status.currentBlock}`);
        this.logger.info(`  Gas价格: ${status.gasPrice} Gwei`);
        this.logger.info(`  网络状态: ${status.networkStatus}`);
        this.logger.info(`  同步状态: ${status.syncStatus}\n`);

        return status;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 区块链状态查询失败: ${error.message}`);
    }
  }

  /**
   * 示例5: 高级查询功能
   */
  async advancedQueryExample() {
    this.logger.info('🔬 示例5: 高级查询功能...');

    try {
      // 条件查询示例
      await this.conditionalQueryExample();
      
      // 聚合查询示例
      await this.aggregationQueryExample();
      
      // 导出数据示例
      await this.dataExportExample();

    } catch (error) {
      this.logger.error(`❌ 高级查询功能失败: ${error.message}`);
    }
  }

  /**
   * 条件查询示例
   */
  async conditionalQueryExample() {
    this.logger.info('🔍 条件查询示例...');

    try {
      const conditions = {
        dateRange: {
          startDate: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(), // 24小时前
          endDate: new Date().toISOString()
        },
        amountRange: {
          minAmount: '0.01',
          maxAmount: '1.0'
        },
        status: ['completed', 'processing'],
        tokenId: '0x01',
        chainId: '97'
      };

      this.logger.info('查询条件:');
      this.logger.info(`  时间范围: 最近24小时`);
      this.logger.info(`  金额范围: 0.01 - 1.0 BNB`);
      this.logger.info(`  状态: 已完成, 处理中`);
      this.logger.info(`  代币: BNB (0x01)`);
      this.logger.info(`  链: BSC测试网 (97)\n`);

      const result = await this.client.advancedQuery('transactions', conditions);

      if (result.success) {
        const data = result.data;
        
        this.logger.success('✅ 条件查询成功:');
        this.logger.info(`  匹配记录: ${data.total || 0} 条`);
        this.logger.info(`  总金额: ${data.totalAmount || '0'} BNB`);
        this.logger.info(`  平均金额: ${data.averageAmount || '0'} BNB\n`);

        return data;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 条件查询失败: ${error.message}`);
    }
  }

  /**
   * 聚合查询示例
   */
  async aggregationQueryExample() {
    this.logger.info('📊 聚合查询示例...');

    try {
      const aggregationConfig = {
        groupBy: 'date',
        metrics: ['count', 'sum', 'avg'],
        period: 'daily',
        limit: 7 // 最近7天
      };

      const result = await this.client.aggregationQuery('deposits', aggregationConfig);

      if (result.success) {
        const data = result.data;
        
        this.logger.success('✅ 聚合查询成功:');
        this.logger.info(`  数据点: ${data.dataPoints?.length || 0} 个`);
        
        if (data.dataPoints && data.dataPoints.length > 0) {
          this.logger.info('  每日统计:');
          data.dataPoints.forEach((point, index) => {
            this.logger.info(`    ${point.date}: ${point.count} 笔, ${point.sum} BNB`);
          });
        }
        this.logger.info('');

        return data;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 聚合查询失败: ${error.message}`);
    }
  }

  /**
   * 导出数据示例
   */
  async dataExportExample() {
    this.logger.info('📤 导出数据示例...');

    try {
      const exportConfig = {
        type: 'transactions',
        format: 'csv',
        dateRange: {
          startDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
          endDate: new Date().toISOString()
        },
        fields: ['orderId', 'uid', 'amount', 'status', 'createdAt']
      };

      const result = await this.client.exportData(exportConfig);

      if (result.success) {
        const exportInfo = result.data;
        
        this.logger.success('✅ 数据导出请求成功:');
        this.logger.info(`  导出ID: ${exportInfo.exportId}`);
        this.logger.info(`  文件格式: ${exportConfig.format.toUpperCase()}`);
        this.logger.info(`  预计记录数: ${exportInfo.estimatedRecords || '计算中'}`);
        this.logger.info(`  下载链接: ${exportInfo.downloadUrl || '生成中'}\n`);

        return exportInfo;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 数据导出失败: ${error.message}`);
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
}

// 使用示例
async function runExample() {
  const example = new QueryOperationsExample();
  
  try {
    console.log(colors.cyan('🚀 查询操作集成示例\n'));
    
    // 运行完整示例
    await example.runExample();
    
    console.log(colors.green('✨ 示例执行完成！'));
    console.log(colors.gray('💡 提示: 您可以根据需要调整查询参数和条件\n'));
    
  } catch (error) {
    console.log(colors.red(`❌ 示例执行失败: ${error.message}`));
    process.exit(1);
  }
}

// 命令行执行
if (require.main === module) {
  runExample();
}

module.exports = { QueryOperationsExample };
