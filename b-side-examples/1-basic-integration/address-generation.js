/**
 * 充值地址生成与查询示例
 * 展示如何为用户生成专属充值地址，支持多链多币种
 * 同时演示如何查询特定UID的地址（复用生成接口）
 */
const colors = require('colors');
const { BSideClient } = require('../4-utilities/api-client');
const { ConfigManager } = require('../4-utilities/config-manager');
const { Logger } = require('../4-utilities/logger');
const { StateManager } = require('../4-utilities/state-manager');

class AddressGenerationExample {
  constructor() {
    this.config = ConfigManager.load();
    this.logger = new Logger('AddressGeneration');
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

    this.logger.info(`🔑 使用${credentials.source === 'state' ? '最新注册' : '环境变量'}的企业凭证`);
    
    this.client.setCredentials(credentials.apiKey, credentials.apiSecret);
    if (credentials.privateKey) {
      this.client.setPrivateKey(credentials.privateKey);
    }
  }

  /**
   * 完整的地址生成示例 - 简化版（仅BSC主网714）
   */
  async runExample() {
    this.logger.info('📍 开始充值地址生成示例（BSC主网714）...\n');

    try {
      // 示例1: 单个用户地址生成
      await this.singleAddressExample();
      
      // 示例2: UID地址查询
      await this.uidAddressQueryExample();
      
      // 示例3: 确定性地址预测演示
      await this.deterministicAddressExample();
      
      // 示例4: 查询地址池
      await this.queryAddressPoolExample();
      
      this.logger.success('🎉 地址生成示例完成！');

    } catch (error) {
      this.logger.error(`❌ 地址生成失败: ${error.message}`);
      throw error;
    }
  }

  /**
   * 示例1: 单个用户地址生成
   */
  async singleAddressExample() {
    this.logger.info('👤 示例1: 单个用户地址生成...');

    const userData = {
      uid: 'exampleuser001', // 只包含字母和数字
      chainId: '714', // BSC主网（SLIP44标准）
      tokenId: '0x01' // BNB
    };

    try {
      this.logger.info('用户信息:');
      this.logger.info(`  用户ID: ${userData.uid}`);
      this.logger.info(`  链ID: ${userData.chainId}`);
      this.logger.info(`  代币ID: ${userData.tokenId}\n`);

      const result = await this.client.generateDepositAddress(
        userData.uid,
        userData.chainId
      );

      if (result.success) {
        const addressData = result.data;
        
        this.logger.success('✅ 地址生成成功:');
        this.logger.info(`  充值地址: ${addressData.depositAddress}`);
        this.logger.info(`  地址类型: ${addressData.addressType || 'HD钱包'}`);
        this.logger.info(`  创建时间: ${addressData.createdAt}`);
        this.logger.info(`  状态: ${addressData.status}\n`);

        // 验证地址格式
        await this.validateAddress(addressData.depositAddress, userData.chainId);
        
        return addressData;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 单个地址生成失败: ${error.message}`);
      throw error;
    }
  }



  /**
   * 示例2: UID地址查询
   * 演示如何查询特定UID的地址（复用生成接口）
   */
  async uidAddressQueryExample() {
    this.logger.info('🔍 示例2: UID地址查询...');
    this.logger.info('💡 使用生成接口查询已存在的地址\n');

    try {
      // 查询已存在的用户地址
      const existingUsers = [
        { uid: 'exampleuser001', chainId: '714', description: '查询单个用户地址' }
      ];

      this.logger.info('🔄 查询已存在的用户地址...');
      
      for (const user of existingUsers) {
        this.logger.info(`\n📋 ${user.description}:`);
        this.logger.info(`  用户ID: ${user.uid}`);
        this.logger.info(`  链ID: ${user.chainId}`);

        try {
          const result = await this.client.generateDepositAddress(
            user.uid,
            user.chainId
          );

          if (result.success) {
            const addressData = result.data;
            this.logger.success(`  ✅ 地址: ${addressData.depositAddress}`);
            this.logger.info(`  地址ID: ${addressData.addressId}`);
            this.logger.info(`  创建时间: ${addressData.createdAt || '未知'}`);
            
            // 检查是否为已存在地址
            if (result.message && result.message.includes('返回现有')) {
              this.logger.info(`  📌 状态: 已存在地址（查询成功）`);
            } else if (result.message && result.message.includes('生成新的')) {
              this.logger.warn(`  ⚠️  状态: 新创建地址（该UID之前无地址）`);
            } else {
              this.logger.info(`  📌 状态: 地址获取成功`);
            }
          } else {
            this.logger.error(`  ❌ 查询失败: ${result.message}`);
          }
        } catch (error) {
          this.logger.error(`  ❌ 查询异常: ${error.message}`);
        }

        // 添加延迟避免请求过快
        await new Promise(resolve => setTimeout(resolve, 500));
      }

      // 演示查询不存在的用户（会自动创建）
      this.logger.info('\n🆕 查询不存在的用户（演示自动创建）:');
      const newUser = {
        uid: `querytest${Date.now()}`,
        chainId: '714'
      };

      this.logger.info(`  用户ID: ${newUser.uid}`);
      this.logger.info(`  链ID: ${newUser.chainId}`);

      const newResult = await this.client.generateDepositAddress(
        newUser.uid,
        newUser.chainId
      );
      
      if (newResult.success) {
        const newAddressData = newResult.data;
        this.logger.success(`  ✅ 新地址: ${newAddressData.depositAddress}`);
        this.logger.info(`  地址ID: ${newAddressData.addressId}`);
        this.logger.info(`  📌 状态: 自动创建新地址`);
      }

      this.logger.success('\n✅ UID地址查询示例完成');
      this.logger.info('💡 提示: 同一个接口既可以生成新地址，也可以查询已存在的地址\n');

    } catch (error) {
      this.logger.error(`❌ UID地址查询失败: ${error.message}`);
      throw error;
    }
  }

  /**
   * 示例3: 确定性地址预测演示（仅BSC主网714）
   */
  async deterministicAddressExample() {
    this.logger.info('🔮 示例3: 确定性地址预测演示（BSC主网714）...');

    try {
      const testUser = {
        uid: 'crosschainuser001',
        chainId: '714' // 仅BSC主网
      };

      this.logger.info('📋 测试用户信息:');
      this.logger.info(`  用户ID: ${testUser.uid}`);
      this.logger.info(`  测试链: ${testUser.chainId} (BSC主网)\n`);

      // 预测BSC主网上的地址
      this.logger.info(`🔍 预测链 ${testUser.chainId} 上的地址...`);
      
      let prediction;
      try {
        const result = await this.client.predictDepositAddress(testUser.uid, testUser.chainId);
        
        if (result.success) {
          prediction = result.data;
          this.logger.success(`✅ 预测成功:`);
          this.logger.info(`  预测地址: ${result.data.predictedAddress}`);
          this.logger.info(`  已部署: ${result.data.isDeployed ? '是' : '否'}`);
          this.logger.info('');
        } else {
          throw new Error(result.message);
        }
      } catch (error) {
        this.logger.error(`  ❌ 预测失败: ${error.message}`);
        return;
      }

      // 如果地址未部署，演示实际生成
      if (!prediction.isDeployed) {
        this.logger.info(`🚀 地址未部署，演示实际生成地址...`);
        this.logger.info(`📍 在链 ${testUser.chainId} 上生成地址...`);
        
        try {
          const result = await this.client.generateDepositAddress(testUser.uid, testUser.chainId);
          
          if (result.success) {
            const actualAddress = result.data.depositAddress;
            const predictedAddress = prediction.predictedAddress;
            
            this.logger.success(`✅ 地址生成成功:`);
            this.logger.info(`  实际地址: ${actualAddress}`);
            this.logger.info(`  预测地址: ${predictedAddress}`);
            
            if (actualAddress === predictedAddress) {
              this.logger.success(`🎯 完美匹配! 预测地址与实际生成地址一致`);
            } else {
              this.logger.error(`❌ 地址不匹配! 这表示预测逻辑有问题`);
            }
          } else {
            throw new Error(result.message);
          }
        } catch (error) {
          this.logger.error(`  ❌ 生成失败: ${error.message}`);
        }
      } else {
        this.logger.info(`✅ 地址已部署，无需重新生成`);
      }

      this.logger.info('');
      return prediction;

    } catch (error) {
      this.logger.error(`❌ 确定性地址演示失败: ${error.message}`);
      throw error;
    }
  }

  /**
   * 示例4: 查询地址池
   */
  async queryAddressPoolExample() {
    this.logger.info('🔍 示例4: 查询地址池...');

    try {
      const chainId = '714';
      const result = await this.client.getAddressPools(chainId);

      if (result.success) {
        const pools = result.data;
        
        this.logger.success('✅ 地址池查询成功:');
        this.logger.info(`  链ID: ${chainId}`);
        this.logger.info(`  总地址数: ${pools.addresses?.length || 0}`);
        this.logger.info(`  活跃地址: ${pools.activeCount || 0}`);
        this.logger.info(`  可用地址: ${pools.availableCount || 0}\n`);

        // 显示前5个地址作为示例
        if (pools.addresses && pools.addresses.length > 0) {
          this.logger.info('地址示例 (前5个):');
          pools.addresses.slice(0, 5).forEach((addr, index) => {
            this.logger.info(`  ${index + 1}. ${addr.address} (${addr.uid || '未分配'})`);
          });
          this.logger.info('');
        }

        return pools;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      if (error.message && error.message.includes('接口不存在')) {
        this.logger.warn(`⚠️  地址池查询接口暂未实现: ${error.message}`);
        this.logger.info('💡 提示: 地址池查询功能可能在后续版本中提供\n');
        return null; // 返回null而不是抛出异常
      } else {
        this.logger.error(`❌ 地址池查询失败: ${error.message}`);
        throw error;
      }
    }
  }

  /**
   * 验证地址格式
   */
  async validateAddress(address, chainId) {
    try {
      // 基础格式验证
      if (!address.startsWith('0x') || address.length !== 42) {
        throw new Error('地址格式不正确');
      }

      // 可以添加更多验证逻辑，如校验和验证
      this.logger.info(`  ✅ 地址格式验证通过`);
      
      return true;
    } catch (error) {
      this.logger.warn(`  ⚠️  地址验证警告: ${error.message}`);
      return false;
    }
  }

  /**
   * 地址使用统计示例
   */
  async addressStatisticsExample() {
    this.logger.info('📊 地址使用统计示例...');

    try {
      const result = await this.client.getAddressStatistics();

      if (result.success) {
        const stats = result.data;
        
        this.logger.success('✅ 地址统计查询成功:');
        this.logger.info(`  总生成地址: ${stats.totalGenerated || 0}`);
        this.logger.info(`  活跃地址: ${stats.activeAddresses || 0}`);
        this.logger.info(`  今日新增: ${stats.todayGenerated || 0}`);
        this.logger.info(`  本月新增: ${stats.monthGenerated || 0}\n`);

        return stats;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 地址统计查询失败: ${error.message}`);
      throw error;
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
  const example = new AddressGenerationExample();
  
  try {
    console.log(colors.cyan('🚀 充值地址生成集成示例\n'));
    
    // 运行完整示例
    await example.runExample();
    
    // 可选: 显示地址统计
    if (process.argv.includes('--stats')) {
      await example.addressStatisticsExample();
    }
    
    console.log(colors.green('✨ 示例执行完成！'));
    console.log(colors.gray('💡 提示: 使用 --stats 参数查看地址统计信息\n'));
    
  } catch (error) {
    console.log(colors.red(`❌ 示例执行失败: ${error.message}`));
    process.exit(1);
  }
}

// 命令行执行
if (require.main === module) {
  runExample();
}

module.exports = { AddressGenerationExample };
