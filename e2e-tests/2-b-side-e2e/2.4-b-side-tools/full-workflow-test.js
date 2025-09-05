/**
 * B端用户完整工作流测试
 * 模拟从企业注册到完整业务流程的端到端测试
 */
const colors = require('colors');
const { SaaSApiClient } = require('../../utils/api-client');
const { BlockchainUtils } = require('../../utils/blockchain-utils');
const { getTestConfig } = require('../../config/test-config');
const cliProgress = require('cli-progress');

class FullWorkflowTest {
  constructor() {
    this.config = getTestConfig();
    this.apiClient = new SaaSApiClient();
    this.blockchain = new BlockchainUtils(this.config.blockchain);
    this.testResults = {
      startTime: Date.now(),
      steps: [],
      errors: [],
      summary: {}
    };
    
    // 读取RSA私钥
    const fs = require('fs');
    const path = require('path');
    const keyPath = path.join(__dirname, '../../test-enterprise-private-key.pem');
    this.privateKey = fs.readFileSync(keyPath, 'utf8');
  }

  /**
   * 记录测试步骤
   */
  recordStep(step, success, data = null, error = null) {
    const stepRecord = {
      step,
      success,
      timestamp: Date.now(),
      duration: Date.now() - this.currentStepStart,
      data,
      error: error?.message
    };
    
    this.testResults.steps.push(stepRecord);
    
    if (success) {
      console.log(colors.green(`✅ ${step}`));
      if (data) console.log(colors.gray(`   ${JSON.stringify(data)}`));
    } else {
      console.log(colors.red(`❌ ${step}: ${error?.message}`));
      this.testResults.errors.push(stepRecord);
    }
  }

  /**
   * 开始测试步骤
   */
  startStep(stepName) {
    console.log(colors.yellow(`🔄 ${stepName}...`));
    this.currentStepStart = Date.now();
  }

  /**
   * 执行完整工作流测试
   */
  async runFullWorkflow() {
    console.log(colors.cyan('🚀 开始B端用户完整工作流测试...\n'));

    try {
      // 步骤1: 企业注册
      await this.testEnterpriseRegistration();

      // 步骤2: 配置管理
      await this.testManagementConfiguration();

      // 步骤3: 业务流程测试
      await this.testBusinessWorkflow();

      // 步骤4: 查询功能测试
      await this.testQueryFunctions();

      // 步骤5: 生成测试报告
      await this.generateTestReport();

    } catch (error) {
      console.log(colors.red(`❌ 工作流测试失败: ${error.message}`));
      this.recordStep('完整工作流', false, null, error);
    } finally {
      this.testResults.endTime = Date.now();
      this.testResults.totalDuration = this.testResults.endTime - this.testResults.startTime;
    }
  }

  /**
   * 测试企业注册或使用现有企业
   */
  async testEnterpriseRegistration() {
    this.startStep('企业注册测试');

    try {
      // 使用已部署的企业（有完整合约部署）
      const existingEnterprise = {
        enterpriseId: '9ae7bd07-6832-4f92-8c66-df5e858aedd9',
        apiKey: 'ak_7426d8e7e489a9f2076cdef998c13e6b3bb4f115c17e55ce5fdc8c512e55d702',
        name: 'E2E测试企业_1757005025146'
      };

      console.log(`🔄 使用已部署的企业: ${existingEnterprise.name}`);
      
      this.enterpriseId = existingEnterprise.enterpriseId;
      this.apiKey = existingEnterprise.apiKey;
      this.apiSecret = 'existing_enterprise'; // 标记为现有企业
      
      // 设置认证信息
      this.apiClient.setEnterpriseAuth(this.apiKey, this.apiSecret);
      
      // 保存API密钥到共享配置，供模拟器使用
      const fs = require('fs');
      const path = require('path');
      const sharedConfig = {
        enterpriseId: this.enterpriseId,
        apiKey: this.apiKey,
        apiSecret: this.apiSecret,
        lastUpdated: new Date().toISOString()
      };
      const configPath = path.join(__dirname, '../../shared-enterprise-config.json');
      fs.writeFileSync(configPath, JSON.stringify(sharedConfig, null, 2));
      
      this.recordStep('企业注册', true, {
        type: 'existing',
        enterpriseId: this.enterpriseId,
        apiKey: this.apiKey.substring(0, 8) + '...'
      });

    } catch (error) {
      this.recordStep('企业注册', false, null, error);
      throw error;
    }
  }

  /**
   * 测试管理配置
   */
  async testManagementConfiguration() {
    console.log(colors.cyan('\n⚙️  开始管理配置测试...\n'));

    // 2.1 上传公钥
    await this.testUploadPublicKey();

    // 2.2 配置Webhook
    await this.testWebhookConfiguration();

    // 2.3 配置自动归集
    await this.testAutoCollectionConfiguration();
  }

  /**
   * 测试上传公钥
   */
  async testUploadPublicKey() {
    this.startStep('上传B端用户公钥');

    try {
      // 先检查企业配置，看是否已有公钥
      const configResult = await this.apiClient.get('/management/enterprise-config', this.apiKey);
      
      if (configResult.success && configResult.data.publicKeyStatus === 'active') {
        this.recordStep('上传公钥', true, { 
          keyName: 'E2E测试公钥',
          status: 'already_configured'
        });
        return;
      }

      // 如果没有公钥，则上传
      const fs = require('fs');
      const path = require('path');
      const realPublicKey = fs.readFileSync(path.join(__dirname, '../../test-enterprise-public-key.pem'), 'utf8');

      const result = await this.apiClient.uploadPublicKey(realPublicKey, 'E2E测试公钥');
      
      if (result.success) {
        this.recordStep('上传公钥', true, { keyName: 'E2E测试公钥' });
      } else {
        throw new Error(result.message);
      }

    } catch (error) {
      this.recordStep('上传公钥', false, null, error);
    }
  }

  /**
   * 测试Webhook配置
   */
  async testWebhookConfiguration() {
    this.startStep('配置Webhook');

    try {
      const webhookUrl = 'https://webhook.site/test-e2e-webhook';
      const events = ['deposit', 'withdraw', 'collection']; // 使用标准的webhook事件名称
      
      const result = await this.apiClient.configWebhook(webhookUrl, events);
      
      if (result.success) {
        this.recordStep('Webhook配置', true, { url: webhookUrl, events });
        
        // 测试Webhook连接
        this.startStep('测试Webhook连接');
        const testResult = await this.apiClient.testWebhook();
        
        if (testResult.success) {
          this.recordStep('Webhook测试', true);
        } else {
          this.recordStep('Webhook测试', false, null, new Error(testResult.message));
        }
        
      } else {
        throw new Error(result.message);
      }

    } catch (error) {
      this.recordStep('Webhook配置', false, null, error);
    }
  }

  /**
   * 测试自动归集配置
   */
  async testAutoCollectionConfiguration() {
    this.startStep('配置自动归集策略');

    try {
      const collectionConfig = {
        enabled: true,
        targetAddress: '0x742d35Cc6565C42c2b50f2F3B96F67a92D4dE0D7',
        strategies: [
          {
            tokenId: '0x01',
            tokenSymbol: 'BNB',
            chainId: this.config.blockchain.chainId,
            threshold: '0.1',
            percentage: 80,
            enabled: true
          }
        ]
      };

      const result = await this.apiClient.configAutoCollection(collectionConfig, this.privateKey);
      
      if (result.success) {
        this.recordStep('自动归集配置', true, {
          status: result.data.status,
          strategiesCount: result.data.strategiesCount || 0
        });
      } else {
        throw new Error(result.message);
      }

    } catch (error) {
      this.recordStep('自动归集配置', false, null, error);
    }
  }

  /**
   * 测试业务工作流
   */
  async testBusinessWorkflow() {
    console.log(colors.cyan('\n💼 开始业务流程测试...\n'));

    // 3.1 生成充值地址
    await this.testGenerateDepositAddress();

    // 3.2 创建支付订单
    await this.testCreatePaymentOrder();

    // 3.3 提现申请
    await this.testWithdrawalRequest();
  }

  /**
   * 测试生成充值地址
   */
  async testGenerateDepositAddress() {
    this.startStep('生成充值地址');

    try {
      const addressData = {
        uid: 'e2etestuser001',
        chainId: this.config.blockchain.chainId,
        tokenId: '0x01'
      };

      const result = await this.apiClient.generateDepositAddress(
        addressData.uid,
        addressData.chainId,
        addressData.tokenId,
        this.privateKey
      );
      
      if (result.success) {
        this.testDepositAddress = result.data.address;
        this.recordStep('生成充值地址', true, {
          address: result.data.address,
          uid: addressData.uid
        });
      } else {
        throw new Error(result.message);
      }

    } catch (error) {
      this.recordStep('生成充值地址', false, null, error);
    }
  }

  /**
   * 测试创建支付订单
   */
  async testCreatePaymentOrder() {
    this.startStep('创建支付订单');

    try {
      const orderData = {
        orderId: `e2e_order_${Date.now()}`,
        uid: 'e2etestuser001',
        orderDetails: {
          title: 'E2E测试商品',
          productName: 'E2E测试商品',
          quantity: 1,
          price: '0.05'
        },
        requestAmount: '50000000000000000', // 0.05 BNB
        tokenId: '0x01',
        supportedChains: [this.config.blockchain.chainId],
        timeoutMinutes: 30
      };

      const result = await this.apiClient.createPaymentOrder(
        orderData.orderId,
        orderData.uid,
        orderData.orderDetails,
        orderData.requestAmount,
        orderData.tokenId,
        orderData.supportedChains,
        orderData.timeoutMinutes,
        this.privateKey
      );
      
      if (result.success) {
        this.testOrderId = orderData.orderId;
        this.recordStep('创建支付订单', true, {
          orderId: orderData.orderId,
          amount: orderData.requestAmount
        });
      } else {
        throw new Error(result.message);
      }

    } catch (error) {
      this.recordStep('创建支付订单', false, null, error);
    }
  }

  /**
   * 测试提现申请
   */
  async testWithdrawalRequest() {
    this.startStep('创建提现申请');

    try {
      const withdrawalData = {
        uid: 'e2etestuser001',
        targetAddress: '0x742d35Cc6565C42c2b50f2F3B96F67a92D4dE0D7', // 使用有效的以太坊地址格式
        amount: '30000000000000000', // 0.03 BNB
        tokenId: '0x01',
        chainId: this.config.blockchain.chainId
      };

      const result = await this.apiClient.createWithdrawalRequest(
        withdrawalData.uid,
        withdrawalData.targetAddress,
        withdrawalData.amount,
        withdrawalData.tokenId,
        withdrawalData.chainId,
        this.privateKey
      );
      
      if (result.success) {
        this.testWithdrawalId = result.data.withdrawalId;
        this.recordStep('创建提现申请', true, {
          withdrawalId: result.data.withdrawalId,
          orderNo: result.data.orderNo
        });
      } else {
        throw new Error(result.message);
      }

    } catch (error) {
      this.recordStep('创建提现申请', false, null, error);
    }
  }

  /**
   * 测试查询功能
   */
  async testQueryFunctions() {
    console.log(colors.cyan('\n🔍 开始查询功能测试...\n'));

    const queryTests = [
      { name: '查询企业配置', fn: () => this.apiClient.getEnterpriseConfig() },
      { name: '查询地址池', fn: () => this.apiClient.getAddressPools(this.config.blockchain.chainId) },
      { name: '查询订单状态', fn: () => this.testOrderId ? this.apiClient.getOrderStatus(this.testOrderId) : null },
      { name: '查询充值记录', fn: () => this.apiClient.client.get('/management/deposit-records') },
      { name: '查询提现记录', fn: () => this.apiClient.client.get('/management/withdrawal-records') },
      { name: '查询归集记录', fn: () => this.apiClient.getCollectionRecords() }
    ];

    for (const test of queryTests) {
      if (!test.fn) continue;
      
      this.startStep(test.name);
      
      try {
        const result = await test.fn();
        
        if (result.success || result.data?.success) {
          this.recordStep(test.name, true);
        } else {
          throw new Error(result.message || '查询失败');
        }
        
      } catch (error) {
        this.recordStep(test.name, false, null, error);
      }
    }
  }

  /**
   * 生成测试报告
   */
  async generateTestReport() {
    console.log(colors.cyan('\n📊 生成测试报告...\n'));

    const totalSteps = this.testResults.steps.length;
    const successSteps = this.testResults.steps.filter(s => s.success).length;
    const failedSteps = this.testResults.steps.filter(s => !s.success).length;
    const successRate = (successSteps / totalSteps * 100).toFixed(2);

    this.testResults.summary = {
      totalSteps,
      successSteps,
      failedSteps,
      successRate: `${successRate}%`,
      totalDuration: this.testResults.totalDuration,
      avgStepDuration: (this.testResults.totalDuration / totalSteps).toFixed(2)
    };

    console.log(colors.cyan('📋 测试报告:'));
    console.log(`   测试网络: ${this.config.blockchain.network}`);
    console.log(`   Chain ID: ${this.config.blockchain.chainId}`);
    console.log(`   总步骤数: ${totalSteps}`);
    console.log(`   成功步骤: ${colors.green(successSteps)}`);
    console.log(`   失败步骤: ${colors.red(failedSteps)}`);
    console.log(`   成功率: ${successRate >= 80 ? colors.green(successRate + '%') : colors.red(successRate + '%')}`);
    console.log(`   总耗时: ${this.testResults.totalDuration}ms`);
    console.log(`   平均耗时: ${this.testResults.summary.avgStepDuration}ms/步骤\n`);

    if (this.testResults.errors.length > 0) {
      console.log(colors.red('❌ 失败步骤详情:'));
      this.testResults.errors.forEach(error => {
        console.log(`   - ${error.step}: ${error.error}`);
      });
      console.log();
    }

    // 保存测试报告
    const reportPath = require('path').join(__dirname, `test-report-${Date.now()}.json`);
    require('fs').writeFileSync(reportPath, JSON.stringify(this.testResults, null, 2));
    
    console.log(colors.green(`✅ 测试报告已保存: ${reportPath}`));

    return this.testResults;
  }

  /**
   * 并发测试
   */
  async runConcurrencyTest(concurrentUsers = 5) {
    console.log(colors.cyan(`⚡ 开始并发测试: ${concurrentUsers} 个并发用户...\n`));

    const progressBar = new cliProgress.SingleBar({
      format: '并发测试 |{bar}| {percentage}% | {value}/{total} 用户',
      barCompleteChar: '\u2588',
      barIncompleteChar: '\u2591',
      hideCursor: true
    });

    progressBar.start(concurrentUsers, 0);

    const concurrentPromises = [];
    
    for (let i = 0; i < concurrentUsers; i++) {
      const userPromise = this.runSingleUserWorkflow(`concurrent_user_${i.toString().padStart(3, '0')}`);
      concurrentPromises.push(userPromise);
    }

    const startTime = Date.now();
    const results = await Promise.allSettled(concurrentPromises);
    const endTime = Date.now();

    progressBar.update(concurrentUsers);
    progressBar.stop();

    const successCount = results.filter(r => r.status === 'fulfilled').length;
    const failureCount = results.filter(r => r.status === 'rejected').length;

    console.log(colors.cyan('\n📊 并发测试结果:'));
    console.log(`   并发用户数: ${concurrentUsers}`);
    console.log(`   成功用户: ${colors.green(successCount)}`);
    console.log(`   失败用户: ${colors.red(failureCount)}`);
    console.log(`   成功率: ${(successCount / concurrentUsers * 100).toFixed(2)}%`);
    console.log(`   总耗时: ${endTime - startTime}ms`);
    console.log(`   平均耗时: ${((endTime - startTime) / concurrentUsers).toFixed(2)}ms/用户\n`);

    return {
      total: concurrentUsers,
      success: successCount,
      failure: failureCount,
      successRate: successCount / concurrentUsers,
      totalTime: endTime - startTime
    };
  }

  /**
   * 单用户工作流
   */
  async runSingleUserWorkflow(uid) {
    try {
      // 生成充值地址
      const addressResult = await this.apiClient.generateDepositAddress(
        uid,
        this.config.blockchain.chainId,
        '0x01',
        'mock_signature'
      );

      if (!addressResult.success) {
        throw new Error(`生成地址失败: ${addressResult.message}`);
      }

      // 创建提现申请
      const withdrawalResult = await this.apiClient.createWithdrawalRequest(
        uid,
        '0x742d35Cc6634C0532925a3b8D0000000000000000',
        '10000000000000000', // 0.01 BNB
        '0x01',
        this.config.blockchain.chainId,
        'mock_signature'
      );

      return {
        uid,
        address: addressResult.data.address,
        withdrawal: withdrawalResult.success ? withdrawalResult.data.withdrawalId : null
      };

    } catch (error) {
      throw new Error(`用户 ${uid} 工作流失败: ${error.message}`);
    }
  }

  async sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// 命令行执行
if (require.main === module) {
  const workflowTest = new FullWorkflowTest();

  async function runTest() {
    try {
      console.log(colors.cyan('🎯 选择测试模式:'));
      console.log('1. 完整工作流测试');
      console.log('2. 并发性能测试');
      console.log('3. 两者都运行\n');

      const mode = process.argv[2] || '1';
      
      switch (mode) {
        case '1':
          await workflowTest.runFullWorkflow();
          break;
        case '2':
          // 先注册企业
          await workflowTest.testEnterpriseRegistration();
          await workflowTest.runConcurrencyTest(5);
          break;
        case '3':
          await workflowTest.runFullWorkflow();
          await workflowTest.runConcurrencyTest(5);
          break;
        default:
          console.log(colors.red('❌ 无效的测试模式'));
          process.exit(1);
      }

      console.log(colors.green('🎉 B端用户E2E测试完成！'));

    } catch (error) {
      console.log(colors.red(`❌ E2E测试失败: ${error.message}`));
      process.exit(1);
    }
  }

  runTest();
}

module.exports = { FullWorkflowTest };
