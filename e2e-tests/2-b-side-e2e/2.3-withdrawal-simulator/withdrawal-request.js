/**
 * 提现模拟器
 * 模拟B端用户的提现申请和执行流程
 */
const colors = require('colors');
const { BlockchainUtils } = require('../../utils/blockchain-utils');
const { SaaSApiClient } = require('../../utils/api-client');
const { getTestConfig } = require('../../config/test-config');
const cliProgress = require('cli-progress');

class WithdrawalSimulator {
  constructor() {
    this.config = getTestConfig();
    this.blockchain = new BlockchainUtils(this.config.blockchain);
    this.apiClient = new SaaSApiClient();
    this.pendingWithdrawals = [];
    this.completedWithdrawals = [];
  }

  /**
   * 初始化企业认证
   */
  async initializeAuth(apiKey, apiSecret) {
    this.apiClient.setEnterpriseAuth(apiKey, apiSecret);
    console.log(colors.green('✅ 企业认证已设置'));
  }

  /**
   * 创建提现申请
   */
  async createWithdrawalRequest(withdrawalData) {
    try {
      console.log(colors.yellow('💸 创建提现申请...'));
      console.log(`   用户ID: ${withdrawalData.uid}`);
      console.log(`   目标地址: ${withdrawalData.targetAddress}`);
      console.log(`   金额: ${withdrawalData.amount}`);
      console.log(`   代币: ${withdrawalData.tokenId}`);
      console.log(`   链: ${withdrawalData.chainId}\n`);

      const result = await this.apiClient.createWithdrawalRequest(
        withdrawalData.uid,
        withdrawalData.targetAddress,
        withdrawalData.amount,
        withdrawalData.tokenId,
        withdrawalData.chainId,
        this.privateKey
      );

      if (result.success) {
        const withdrawal = {
          ...result.data,
          ...withdrawalData,
          createdAt: new Date(),
          status: 'pending'
        };
        
        this.pendingWithdrawals.push(withdrawal);
        
        console.log(colors.green('✅ 提现申请创建成功:'));
        console.log(`   提现ID: ${result.data.withdrawalId}`);
        console.log(`   订单号: ${result.data.orderNo}`);
        console.log(`   手续费: ${result.data.fee}`);
        console.log(`   实际到账: ${result.data.actualAmount}\n`);

        return withdrawal;
      } else {
        throw new Error(result.message);
      }

    } catch (error) {
      console.log(colors.red(`❌ 创建提现申请失败: ${error.message}`));
      throw error;
    }
  }

  /**
   * 批量创建提现申请
   */
  async createBatchWithdrawals(withdrawalList) {
    console.log(colors.cyan(`📦 批量创建 ${withdrawalList.length} 个提现申请...\n`));

    const progressBar = new cliProgress.SingleBar({
      format: '提现申请 |{bar}| {percentage}% | {value}/{total}',
      barCompleteChar: '\u2588',
      barIncompleteChar: '\u2591',
      hideCursor: true
    });

    progressBar.start(withdrawalList.length, 0);

    const results = [];
    
    for (let i = 0; i < withdrawalList.length; i++) {
      try {
        const result = await this.createWithdrawalRequest(withdrawalList[i]);
        results.push({ success: true, data: result });
      } catch (error) {
        results.push({ success: false, error: error.message });
      }
      
      progressBar.update(i + 1);
      await this.sleep(1000); // 避免请求过快
    }

    progressBar.stop();

    const successCount = results.filter(r => r.success).length;
    console.log(colors.green(`\n✅ 批量提现申请完成: ${successCount}/${withdrawalList.length} 成功\n`));

    return results;
  }

  /**
   * 监控提现状态
   */
  async monitorWithdrawals() {
    if (this.pendingWithdrawals.length === 0) {
      console.log(colors.yellow('⚠️  无待监控的提现申请'));
      return;
    }

    console.log(colors.cyan(`👀 开始监控 ${this.pendingWithdrawals.length} 个提现申请...\n`));

    const checkInterval = setInterval(async () => {
      try {
        for (let i = this.pendingWithdrawals.length - 1; i >= 0; i--) {
          const withdrawal = this.pendingWithdrawals[i];
          
          // 查询提现状态
          const statusResult = await this.apiClient.client.get(`/withdrawal/status/${withdrawal.uid}/${withdrawal.withdrawalId}`);
          
          if (statusResult.data.success) {
            const currentStatus = statusResult.data.data.status;
            
            if (currentStatus !== withdrawal.status) {
              console.log(colors.blue(`📊 提现状态更新: ${withdrawal.orderNo}`));
              console.log(`   ${withdrawal.status} -> ${currentStatus}`);
              
              withdrawal.status = currentStatus;
              
              if (currentStatus === 2) { // 已完成
                console.log(colors.green(`✅ 提现完成: ${withdrawal.orderNo}`));
                console.log(`   交易哈希: ${statusResult.data.data.txHash}`);
                
                this.completedWithdrawals.push(withdrawal);
                this.pendingWithdrawals.splice(i, 1);
              } else if (currentStatus === 3) { // 失败
                console.log(colors.red(`❌ 提现失败: ${withdrawal.orderNo}`));
                console.log(`   失败原因: ${statusResult.data.data.errorMessage}`);
                
                this.pendingWithdrawals.splice(i, 1);
              }
            }
          }
        }

        // 显示监控状态
        if (this.pendingWithdrawals.length > 0) {
          console.log(colors.gray(`⏳ 待处理提现: ${this.pendingWithdrawals.length}, 已完成: ${this.completedWithdrawals.length}`));
        } else {
          console.log(colors.green('🎉 所有提现申请已处理完成'));
          clearInterval(checkInterval);
        }

      } catch (error) {
        console.log(colors.red(`❌ 监控提现状态失败: ${error.message}`));
      }
    }, 10000); // 10秒检查一次

    return checkInterval;
  }

  /**
   * 模拟执行提现
   */
  async executeWithdrawal(withdrawalId) {
    try {
      console.log(colors.yellow(`🔧 执行提现: ${withdrawalId}`));
      
      const result = await this.apiClient.client.post(`/withdrawal/execute/${withdrawalId}`);
      
      if (result.data.success) {
        console.log(colors.green('✅ 提现执行成功:'));
        console.log(`   交易哈希: ${result.data.data.txHash}`);
        console.log(`   状态: ${result.data.data.status}\n`);
        return result.data;
      } else {
        throw new Error(result.data.message);
      }

    } catch (error) {
      console.log(colors.red(`❌ 执行提现失败: ${error.message}`));
      throw error;
    }
  }

  /**
   * 压力测试：大量提现申请
   */
  async stressTestWithdrawals(count = 10) {
    console.log(colors.cyan(`⚡ 开始提现压力测试: ${count} 个申请...\n`));

    const withdrawalList = [];
    
    for (let i = 0; i < count; i++) {
      withdrawalList.push({
        uid: `stress_test_user_${i.toString().padStart(3, '0')}`,
        targetAddress: '0x9b47DBEFa97CaAd35aa21294F1412B90f38c16C5',
        amount: (Math.random() * 0.1 + 0.01).toFixed(6), // 0.01-0.11 BNB
        tokenId: '0x01',
        chainId: this.config.blockchain.chainId
      });
    }

    const startTime = Date.now();
    const results = await this.createBatchWithdrawals(withdrawalList);
    const endTime = Date.now();

    const successCount = results.filter(r => r.success).length;
    const avgTime = (endTime - startTime) / count;

    console.log(colors.cyan('📊 压力测试结果:'));
    console.log(`   总申请数: ${count}`);
    console.log(`   成功数: ${successCount}`);
    console.log(`   成功率: ${(successCount / count * 100).toFixed(2)}%`);
    console.log(`   总耗时: ${(endTime - startTime)}ms`);
    console.log(`   平均耗时: ${avgTime.toFixed(2)}ms/申请\n`);

    return {
      total: count,
      success: successCount,
      successRate: successCount / count,
      totalTime: endTime - startTime,
      avgTime
    };
  }

  /**
   * 获取提现统计
   */
  getWithdrawalStats() {
    return {
      pending: this.pendingWithdrawals.length,
      completed: this.completedWithdrawals.length,
      total: this.pendingWithdrawals.length + this.completedWithdrawals.length,
      completionRate: this.completedWithdrawals.length / (this.pendingWithdrawals.length + this.completedWithdrawals.length)
    };
  }

  async sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// 命令行执行
if (require.main === module) {
  const simulator = new WithdrawalSimulator();

  async function runWithdrawalTest() {
    try {
      // 从共享配置读取API密钥
      const fs = require('fs');
      let apiKey, apiSecret;
      try {
        const sharedConfig = JSON.parse(fs.readFileSync('../../shared-enterprise-config.json', 'utf8'));
        apiKey = sharedConfig.apiKey;
        apiSecret = sharedConfig.apiSecret;
        console.log(`🔑 使用共享配置中的API密钥: ${apiKey.substring(0, 8)}...`);
      } catch (error) {
        console.log('⚠️  无法读取共享配置，使用默认测试密钥');
        apiKey = 'test';
        apiSecret = 'test_secret';
      }
      
      // 读取RSA私钥并设置到模拟器
      const path = require('path');
      const keyPath = path.join(__dirname, '../../test-enterprise-private-key.pem');
      const privateKey = fs.readFileSync(keyPath, 'utf8');
      simulator.privateKey = privateKey;
      
      // 初始化
      await simulator.initializeAuth(apiKey, apiSecret);

      // 创建单个提现申请
      await simulator.createWithdrawalRequest({
        uid: 'test_user_001',
        targetAddress: '0x9b47DBEFa97CaAd35aa21294F1412B90f38c16C5',
        amount: '0.1',
        tokenId: '0x01',
        chainId: '97'
      });

      // 开始监控
      await simulator.monitorWithdrawals();

      // 优雅退出
      process.on('SIGINT', () => {
        console.log(colors.yellow('\n📊 提现统计:'));
        console.log(JSON.stringify(simulator.getWithdrawalStats(), null, 2));
        process.exit(0);
      });

      console.log(colors.blue('按 Ctrl+C 停止监控'));

    } catch (error) {
      console.log(colors.red(`❌ 提现测试失败: ${error.message}`));
      process.exit(1);
    }
  }

  runWithdrawalTest();
}

module.exports = { WithdrawalSimulator };
